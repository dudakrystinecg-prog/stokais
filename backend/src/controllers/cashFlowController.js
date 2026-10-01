import mongoose from 'mongoose';
import CashEntry from '../models/CashEntry.js';
import Sale from '../models/Sale.js';
import Expense from '../models/Expense.js';
import StockPurchase from '../models/StockPurchase.js';
import User from '../models/User.js';
import { lerPeriodo } from '../utils/periodo.js';
import { valorEmCentavos, precoEmCentavos, reaisDeCentavos } from '../utils/valoresVenda.js';
import { textoSeguro } from '../utils/normalizacao.js';
import { regexDeBusca } from '../utils/helpers.js';

const erro400 = (mensagem) => Object.assign(new Error(mensagem), { status: 400 });

/** Lê e valida uma data que não pode estar no futuro (lançamento já realizado). */
const lerDataPassada = (valor) => {
  const data = valor ? new Date(valor) : new Date();
  if (Number.isNaN(data.getTime())) throw erro400('Data inválida.');
  if (data.getTime() > Date.now() + 60000) throw erro400('A data não pode estar no futuro.');
  return data;
};

/* ============================================================
   PREFERÊNCIA — considerar lançamentos manuais no lucro
   PATCH /api/financeiro/preferencias
   ============================================================ */
export const atualizarPreferencias = async (req, res, next) => {
  try {
    const valor = req.body.incluirLancamentosManuaisNoLucro;
    if (typeof valor !== 'boolean') {
      return res.status(400).json({ erro: 'incluirLancamentosManuaisNoLucro deve ser true ou false.' });
    }
    await User.updateOne({ _id: req.user._id }, { $set: { incluirLancamentosManuaisNoLucro: valor } });
    res.json({ incluirLancamentosManuaisNoLucro: valor, mensagem: 'Preferência atualizada!' });
  } catch (erro) { next(erro); }
};

/* ============================================================
   CRUD DE LANÇAMENTOS MANUAIS  (/api/financeiro/lancamentos)
   ============================================================ */

/** Valida e monta os campos de um lançamento (whitelist). `parcial` no PUT. */
const montarLancamento = (body, { parcial = false } = {}) => {
  const dados = {};

  if (body.tipo !== undefined || !parcial) {
    if (body.tipo !== 'entrada' && body.tipo !== 'saida') throw erro400('O tipo deve ser "entrada" ou "saida".');
    dados.tipo = body.tipo;
  }
  if (body.valor !== undefined || !parcial) {
    const centavos = valorEmCentavos(body.valor, 'Valor');
    if (centavos < 1) throw erro400('Informe um valor maior que zero.');
    dados.valor = reaisDeCentavos(centavos);
  }
  if (body.data !== undefined || !parcial) {
    dados.data = lerDataPassada(body.data);
  }
  if (body.descricao !== undefined || !parcial) {
    const descricao = textoSeguro(body.descricao, 200);
    if (!descricao) throw erro400('Informe a descrição.');
    dados.descricao = descricao;
  }
  if (body.categoria !== undefined) dados.categoria = textoSeguro(body.categoria, 80) || 'Outro';
  if (body.formaPagamento !== undefined) dados.formaPagamento = textoSeguro(body.formaPagamento, 80);
  if (body.impactaLucro !== undefined) {
    if (typeof body.impactaLucro !== 'boolean') throw erro400('impactaLucro deve ser true ou false.');
    dados.impactaLucro = body.impactaLucro;
  }
  return dados;
};

/** GET /api/financeiro/lancamentos?inicio=&fim= */
export const listarLancamentos = async (req, res, next) => {
  try {
    const { inicio, fim } = lerPeriodo(req.query);
    const lancamentos = await CashEntry.find({ dono: req.user._id, data: { $gte: inicio, $lt: fim } })
      .sort('-data')
      .lean();
    res.json({ periodo: { inicio, fim }, lancamentos });
  } catch (erro) { next(erro); }
};

/** POST /api/financeiro/lancamentos */
export const criarLancamento = async (req, res, next) => {
  try {
    const dados = montarLancamento(req.body, { parcial: false });
    const lancamento = await CashEntry.create({ ...dados, dono: req.user._id });
    res.status(201).json({ lancamento, mensagem: 'Lançamento registrado!' });
  } catch (erro) { next(erro); }
};

/** PUT /api/financeiro/lancamentos/:id (parcial) */
export const atualizarLancamento = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ erro: 'Lançamento inválido.' });
    const dados = montarLancamento(req.body, { parcial: true });
    const lancamento = await CashEntry.findOneAndUpdate(
      { _id: req.params.id, dono: req.user._id },
      dados,
      { new: true, runValidators: true }
    );
    if (!lancamento) return res.status(404).json({ erro: 'Lançamento não encontrado.' });
    res.json({ lancamento, mensagem: 'Lançamento atualizado!' });
  } catch (erro) { next(erro); }
};

/** DELETE /api/financeiro/lancamentos/:id */
export const excluirLancamento = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ erro: 'Lançamento inválido.' });
    const lancamento = await CashEntry.findOneAndDelete({ _id: req.params.id, dono: req.user._id });
    if (!lancamento) return res.status(404).json({ erro: 'Lançamento não encontrado.' });
    res.json({ mensagem: 'Lançamento removido.' });
  } catch (erro) { next(erro); }
};

/* ============================================================
   EXTRATO CONSOLIDADO  GET /api/financeiro/extrato
   Combina, SEM duplicar: recebimentos de vendas novas, vendas antigas à vista,
   gastos, pagamentos de compras e lançamentos manuais.
   ============================================================ */

const noPeriodo = (data, inicio, fim) => {
  const t = new Date(data).getTime();
  return t >= inicio.getTime() && t < fim.getTime();
};

export const extratoConsolidado = async (req, res, next) => {
  try {
    const dono = req.user._id;
    const { inicio, fim } = lerPeriodo(req.query);
    if (req.query.tipo && !['todos', 'entrada', 'saida'].includes(req.query.tipo)) throw erro400('Tipo de filtro inválido.');
    const tipoFiltro = ['entrada', 'saida'].includes(req.query.tipo) ? req.query.tipo : 'todos';
    const origensValidas = ['venda', 'gasto', 'compra', 'manual'];
    if (req.query.origem && !['todas', ...origensValidas].includes(req.query.origem)) throw erro400('Origem de filtro inválida.');
    const origemFiltro = origensValidas.includes(req.query.origem) ? req.query.origem : 'todas';
    const categoriaFiltro = textoSeguro(req.query.categoria, 80);
    const buscaTexto = String(req.query.busca ?? '').trim();
    const rxBusca = buscaTexto ? regexDeBusca(buscaTexto) : null;

    const querUma = (origem) => origemFiltro === 'todas' || origemFiltro === origem;

    const [vendasRecebimento, vendasAntigas, gastos, comprasPagas, manuais] = await Promise.all([
      querUma('venda') ? Sale.find({ dono, 'pagamentos.recebimentos.data': { $gte: inicio, $lt: fim } })
        .select('pagamentos nomeCliente nomeProduto').lean() : [],
      querUma('venda') ? Sale.find({ dono, data: { $gte: inicio, $lt: fim }, pagamentos: { $size: 0 } })
        .select('faturamento formaPagamento nomeCliente nomeProduto data').lean() : [],
      querUma('gasto') ? Expense.find({ dono, data: { $gte: inicio, $lt: fim } }).select('valor categoria descricao data').lean() : [],
      querUma('compra') ? StockPurchase.find({ dono, status: { $ne: 'cancelada' }, 'pagamentos.data': { $gte: inicio, $lt: fim } })
        .select('pagamentos nomeFornecedor').lean() : [],
      querUma('manual') ? CashEntry.find({ dono, data: { $gte: inicio, $lt: fim } }).lean() : [],
    ]);

    const itens = [];

    for (const venda of vendasRecebimento) {
      for (const parte of venda.pagamentos || []) {
        for (const recebimento of parte.recebimentos || []) {
          if (!noPeriodo(recebimento.data, inicio, fim)) continue;
          itens.push({
            id: String(recebimento._id || `${venda._id}-${parte._id}`),
            tipo: 'entrada', origem: 'venda', data: recebimento.data,
            valor: precoEmCentavos(recebimento.valor || 0),
            descricao: `Recebimento — ${venda.nomeCliente || venda.nomeProduto || 'venda'}`,
            categoria: recebimento.formaPagamento || parte.formaPagamento || 'Venda',
            formaPagamento: recebimento.formaPagamento || parte.formaPagamento || '',
          });
        }
      }
    }
    for (const venda of vendasAntigas) {
      itens.push({
        id: String(venda._id), tipo: 'entrada', origem: 'venda', data: venda.data,
        valor: precoEmCentavos(venda.faturamento || 0),
        descricao: `Venda — ${venda.nomeCliente || venda.nomeProduto || 'à vista'}`,
        categoria: venda.formaPagamento || 'Venda', formaPagamento: venda.formaPagamento || '',
      });
    }
    for (const gasto of gastos) {
      itens.push({
        id: String(gasto._id), tipo: 'saida', origem: 'gasto', data: gasto.data,
        valor: precoEmCentavos(gasto.valor || 0),
        descricao: gasto.descricao || 'Gasto', categoria: gasto.categoria || 'Gasto', formaPagamento: '',
      });
    }
    for (const compra of comprasPagas) {
      for (const pagamento of compra.pagamentos || []) {
        if (!noPeriodo(pagamento.data, inicio, fim)) continue;
        itens.push({
          id: String(pagamento._id || compra._id), tipo: 'saida', origem: 'compra', data: pagamento.data,
          valor: precoEmCentavos(pagamento.valor || 0),
          descricao: `Compra — ${compra.nomeFornecedor || 'estoque'}`,
          categoria: 'Compra de estoque', formaPagamento: pagamento.formaPagamento || '',
        });
      }
    }
    for (const m of manuais) {
      itens.push({
        id: String(m._id), tipo: m.tipo, origem: 'manual', data: m.data,
        valor: precoEmCentavos(m.valor || 0),
        descricao: m.descricao, categoria: m.categoria || 'Outro',
        formaPagamento: m.formaPagamento || '', impactaLucro: Boolean(m.impactaLucro),
      });
    }

    // Filtros (tipo/origem já aplicados na busca; aqui tipo/categoria/busca finais).
    const filtrados = itens.filter((item) => {
      if (tipoFiltro !== 'todos' && item.tipo !== tipoFiltro) return false;
      if (categoriaFiltro && (item.categoria || '') !== categoriaFiltro) return false;
      if (rxBusca && !(rxBusca.test(item.descricao || '') || rxBusca.test(item.categoria || '') || rxBusca.test(item.formaPagamento || ''))) return false;
      return true;
    });

    filtrados.sort((a, b) => new Date(b.data) - new Date(a.data));

    let entradasCent = 0;
    let saidasCent = 0;
    for (const item of filtrados) {
      if (item.tipo === 'entrada') entradasCent += item.valor;
      else saidasCent += item.valor;
    }

    res.json({
      periodo: { inicio, fim },
      resumo: {
        entradas: reaisDeCentavos(entradasCent),
        saidas: reaisDeCentavos(saidasCent),
        saldo: reaisDeCentavos(entradasCent - saidasCent),
        quantidade: filtrados.length,
      },
      itens: filtrados.map((item) => ({ ...item, valor: reaisDeCentavos(item.valor), editavel: item.origem === 'manual', impactaLucro: item.origem === 'manual' ? Boolean(item.impactaLucro) : false })),
    });
  } catch (erro) { next(erro); }
};
