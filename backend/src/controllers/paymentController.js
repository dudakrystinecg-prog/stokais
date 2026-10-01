import crypto from 'crypto';
import mongoose from 'mongoose';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import User from '../models/User.js';
import { opcaoDeCobranca } from '../config/planos.js';

const erro = (mensagem, status = 400) => Object.assign(new Error(mensagem), { status });
const urlPublica = () => (process.env.URL_PUBLICA_API || process.env.CLIENT_URL || '').replace(/\/$/, '');

const adicionarMeses = (data, meses) => {
  const resultado = new Date(data);
  const dia = resultado.getUTCDate();
  resultado.setUTCDate(1);
  resultado.setUTCMonth(resultado.getUTCMonth() + meses);
  const ultimoDia = new Date(Date.UTC(resultado.getUTCFullYear(), resultado.getUTCMonth() + 1, 0)).getUTCDate();
  resultado.setUTCDate(Math.min(dia, ultimoDia));
  return resultado;
};

const consultarPagamento = async (id) => {
  const resposta = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}` },
  });
  if (!resposta.ok) throw erro('Não foi possível confirmar o pagamento.', 502);
  return resposta.json();
};

const assinaturaValida = (req) => {
  const segredo = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!segredo) return false;
  const assinatura = req.get('x-signature') || '';
  const campos = Object.fromEntries(assinatura.split(',').map((item) => item.trim().split('=')));
  const id = String(req.body?.data?.id || req.query['data.id'] || '');
  const ts = campos.ts;
  if (!id || !ts || !campos.v1) return false;
  const manifesto = `id:${id};request-id:${req.get('x-request-id') || ''};ts:${ts};`;
  const esperado = crypto.createHmac('sha256', segredo).update(manifesto).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(campos.v1)); } catch { return false; }
};

export const criarCheckout = async (req, res, next) => {
  try {
    if (!process.env.MERCADOPAGO_ACCESS_TOKEN || !process.env.MERCADOPAGO_WEBHOOK_SECRET) {
      throw erro('Pagamento ainda está sendo configurado. Tente novamente em instantes.', 503);
    }
    if (!urlPublica().startsWith('https://')) throw erro('Endereço público de pagamento não está configurado.', 503);
    if (req.user.plano?.tipo === 'vitalicio') throw erro('Seu acesso vitalício já está ativo.');
    const opcao = opcaoDeCobranca(req.body.plano, req.body.periodo);
    if (!opcao) throw erro('Escolha uma opção de pagamento disponível.');
    const referenciaExterna = `stk_${req.user._id}_${crypto.randomUUID()}`;
    const pagamento = await SubscriptionPayment.create({
      usuario: req.user._id, referenciaExterna, plano: opcao.plano.id, periodo: opcao.periodo,
      meses: opcao.meses, valor: opcao.valor, status: 'pendente',
    });
    const retorno = `${(process.env.CLIENT_URL || '').replace(/\/$/, '')}/planos`;
    const resposta = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{ title: `Stokais ${opcao.plano.nome} — ${opcao.meses} ${opcao.meses === 1 ? 'mês' : 'meses'}`, quantity: 1, currency_id: 'BRL', unit_price: opcao.valor }],
        payer: { email: req.user.email }, external_reference: referenciaExterna,
        back_urls: { success: `${retorno}?pagamento=sucesso`, pending: `${retorno}?pagamento=pendente`, failure: `${retorno}?pagamento=falhou` },
        auto_return: 'approved', notification_url: `${urlPublica()}/api/pagamentos/webhook`,
        metadata: { referenciaExterna, plano: opcao.plano.id, meses: opcao.meses },
      }),
    });
    const preferencia = await resposta.json();
    if (!resposta.ok || !preferencia.init_point) throw erro('Não foi possível iniciar o checkout.', 502);
    pagamento.preferenciaId = preferencia.id || '';
    await pagamento.save();
    res.status(201).json({ checkoutUrl: preferencia.init_point });
  } catch (e) { next(e); }
};

export const receberWebhook = async (req, res, next) => {
  try {
    if (!assinaturaValida(req)) return res.status(401).json({ erro: 'Assinatura do webhook inválida.' });
    const id = req.body?.data?.id || req.query['data.id'];
    if (!id) return res.sendStatus(200);
    const dados = await consultarPagamento(id);
    const mapa = { approved: 'aprovado', rejected: 'recusado', cancelled: 'cancelado', refunded: 'reembolsado' };
    const pagamentoInicial = await SubscriptionPayment.findOne({ referenciaExterna: dados.external_reference }).lean();
    if (!pagamentoInicial || Number(dados.transaction_amount) !== Number(pagamentoInicial.valor)) return res.sendStatus(200);

    if (dados.status !== 'approved') {
      await SubscriptionPayment.updateOne(
        { _id: pagamentoInicial._id },
        { $set: { pagamentoId: String(dados.id), status: mapa[dados.status] || 'pendente' } }
      );
      return res.sendStatus(200);
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const pagamento = await SubscriptionPayment.findById(pagamentoInicial._id).session(session);
        if (!pagamento || pagamento.aprovadoEm) return;
        const usuario = await User.findById(pagamento.usuario).session(session);
        if (usuario && usuario.plano.tipo !== 'vitalicio') {
          const agora = new Date();
          const base = usuario.plano.pagoAte && usuario.plano.pagoAte > agora ? usuario.plano.pagoAte : agora;
          usuario.plano.tipo = 'ativo';
          usuario.plano.nivel = pagamento.plano;
          usuario.plano.pagoAte = adicionarMeses(base, pagamento.meses);
          usuario.catalogoAtivo = true;
          await usuario.save({ session });
          pagamento.acessoAte = usuario.plano.pagoAte;
        }
        pagamento.pagamentoId = String(dados.id);
        pagamento.status = 'aprovado';
        pagamento.aprovadoEm = new Date();
        await pagamento.save({ session });
      });
    } finally {
      await session.endSession();
    }
    res.sendStatus(200);
  } catch (e) { next(e); }
};

export const meusPagamentos = async (req, res, next) => {
  try {
    const pagamentos = await SubscriptionPayment.find({ usuario: req.user._id }).sort('-createdAt').limit(30).lean();
    res.json({ pagamentos });
  } catch (e) { next(e); }
};
