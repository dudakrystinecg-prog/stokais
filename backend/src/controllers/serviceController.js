import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import Service from '../models/Service.js';
import Quote from '../models/Quote.js';
import ServiceOrder from '../models/ServiceOrder.js';
import DocumentSequence from '../models/DocumentSequence.js';
import Product from '../models/Product.js';
import Client from '../models/Client.js';
import Sale from '../models/Sale.js';
import StockMovement from '../models/StockMovement.js';
import SalesChannel from '../models/SalesChannel.js';
import PaymentMethod from '../models/PaymentMethod.js';
import User from '../models/User.js';
import { regexDeBusca } from '../utils/helpers.js';
import { normalizarNome, textoSeguro } from '../utils/normalizacao.js';
import { valorEmCentavos, precoEmCentavos, reaisDeCentavos, repartirCentavos } from '../utils/valoresVenda.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';

const erro = (mensagem, status = 400) => Object.assign(new Error(mensagem), { status });
const idValido = (id, rotulo = 'Registro') => {
  if (!mongoose.isValidObjectId(id)) throw erro(`${rotulo} inválido.`);
};
const duracaoValida = (valor) => {
  const duracao = Number(valor || 0);
  if (!Number.isFinite(duracao) || duracao < 0 || duracao > 525600) throw erro('Duração inválida.');
  return Math.round(duracao);
};
const validadeDocumento = (valor) => {
  if (!valor) return null;
  const texto = String(valor);
  // Datas escolhidas no calendário valem até o fim daquele dia no Brasil.
  const data = /^\d{4}-\d{2}-\d{2}$/.test(texto)
    ? new Date(`${texto}T23:59:59.999-03:00`)
    : new Date(texto);
  if (Number.isNaN(data.getTime())) throw erro('Validade inválida.');
  return data;
};
const tokenPublico = (orcamento) => jwt.sign(
  { tipo: 'orcamento_publico', id: String(orcamento._id), versao: orcamento.linkVersao },
  process.env.JWT_SECRET,
  { algorithm: 'HS256' }
);
const lerTokenPublico = (token) => {
  try {
    const dados = jwt.verify(String(token || ''), process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return dados.tipo === 'orcamento_publico' && mongoose.isValidObjectId(dados.id) ? dados : null;
  } catch { return null; }
};

const proximoNumero = async (dono, tipo, session) => {
  const sequencia = await DocumentSequence.findOneAndUpdate(
    { dono, tipo }, { $inc: { valor: 1 } }, { upsert: true, new: true, setDefaultsOnInsert: true, session }
  );
  return sequencia.valor;
};

const dadosCliente = async (dono, body, session = null) => {
  if (body.clienteId) {
    idValido(body.clienteId, 'Cliente');
    const cliente = await Client.findOne({ _id: body.clienteId, dono }).session(session).lean();
    if (!cliente) throw erro('Cliente não encontrado.');
    return { cliente: cliente._id, nomeCliente: cliente.nome };
  }
  const nomeCliente = textoSeguro(body.nomeCliente, 120);
  if (!nomeCliente) throw erro('Informe o nome do cliente.');
  return { cliente: null, nomeCliente };
};

const montarItens = async (dono, entrada, session = null) => {
  if (!Array.isArray(entrada) || entrada.length < 1 || entrada.length > 50) throw erro('Adicione entre 1 e 50 itens.');
  const produtoIds = entrada.filter((item) => item.tipo === 'produto').map((item) => String(item.id || ''));
  const servicoIds = entrada.filter((item) => item.tipo === 'servico').map((item) => String(item.id || ''));
  if ([...produtoIds, ...servicoIds].some((id) => !mongoose.isValidObjectId(id))) throw erro('Existe um item inválido.');
  const [produtos, servicos] = await Promise.all([
    Product.find({ _id: { $in: produtoIds }, dono, arquivado: { $ne: true } }).session(session),
    Service.find({ _id: { $in: servicoIds }, dono, ativo: true }).session(session).lean(),
  ]);
  const porProduto = new Map(produtos.map((item) => [String(item._id), item]));
  const porServico = new Map(servicos.map((item) => [String(item._id), item]));
  const itens = entrada.map((item) => {
    const tipo = ['produto', 'servico', 'avulso'].includes(item.tipo) ? item.tipo : 'avulso';
    const quantidade = Number(item.quantidade);
    if (!Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > 100000) throw erro('Informe quantidades inteiras válidas.');
    let descricao; let custoBase = 0; let precoBase = 0; let produto = null; let servico = null; let varianteId = null;
    if (tipo === 'produto') {
      const registro = porProduto.get(String(item.id));
      if (!registro) throw erro('Um produto não existe mais ou está arquivado.');
      const variante = registro.variantes?.length ? registro.variantes.id(item.varianteId) : null;
      if (registro.variantes?.length && !variante) throw erro(`Escolha uma opção válida para ${registro.nome}.`);
      descricao = `${registro.nome}${variante ? ` · ${variante.nome}` : ''}`;
      custoBase = variante?.precoCusto ?? registro.precoCusto;
      precoBase = variante?.precoVenda ?? registro.precoVenda;
      produto = registro._id; varianteId = variante?._id || null;
    } else if (tipo === 'servico') {
      const registro = porServico.get(String(item.id));
      if (!registro) throw erro('Um serviço não existe mais ou está inativo.');
      descricao = registro.nome; custoBase = registro.custo; precoBase = registro.preco; servico = registro._id;
    } else {
      descricao = textoSeguro(item.descricao, 200);
      if (!descricao) throw erro('Descreva o item avulso.');
      custoBase = item.custoUnitario ?? 0; precoBase = item.precoUnitario ?? 0;
    }
    const precoCent = valorEmCentavos(item.precoUnitario ?? precoBase, 'Preço do item');
    const custoCent = valorEmCentavos(custoBase, 'Custo do item');
    const subtotalCent = precoCent * quantidade;
    if (!Number.isSafeInteger(subtotalCent)) throw erro('O total do documento é grande demais.');
    return { tipo, produto, servico, varianteId, descricao, quantidade, precoUnitario: reaisDeCentavos(precoCent), custoUnitario: reaisDeCentavos(custoCent), subtotal: reaisDeCentavos(subtotalCent) };
  });
  const subtotalCent = itens.reduce((soma, item) => soma + Math.round(item.subtotal * 100), 0);
  return { itens, subtotalCent };
};

const montarDocumento = async (dono, body, session = null) => {
  const [{ itens, subtotalCent }, cliente] = await Promise.all([
    montarItens(dono, body.itens, session), dadosCliente(dono, body, session),
  ]);
  const descontoCent = valorEmCentavos(body.desconto ?? 0, 'Desconto');
  if (descontoCent > subtotalCent) throw erro('O desconto não pode ser maior que o subtotal.');
  return {
    ...cliente, itens, subtotal: reaisDeCentavos(subtotalCent), desconto: reaisDeCentavos(descontoCent),
    total: reaisDeCentavos(subtotalCent - descontoCent), equipamento: textoSeguro(body.equipamento, 200),
    observacao: textoSeguro(body.observacao, 1000),
  };
};

export const listarServicos = async (req, res, next) => {
  try {
    const filtro = { dono: req.user._id };
    if (req.query.ativo === 'true') filtro.ativo = true;
    if (req.query.ativo === 'false') filtro.ativo = false;
    if (req.query.busca) filtro.$or = [{ nome: regexDeBusca(req.query.busca) }, { descricao: regexDeBusca(req.query.busca) }];
    const servicos = await Service.find(filtro).sort({ ativo: -1, nome: 1 }).lean();
    res.json({ servicos, total: servicos.length });
  } catch (e) { next(e); }
};

export const criarServico = async (req, res, next) => {
  try {
    const nome = textoSeguro(req.body.nome, 120); if (!nome) throw erro('Informe o nome do serviço.');
    const servico = await Service.create({ dono: req.user._id, nome, descricao: textoSeguro(req.body.descricao, 1000), categoria: textoSeguro(req.body.categoria, 80) || 'Serviços', preco: reaisDeCentavos(valorEmCentavos(req.body.preco, 'Preço')), custo: reaisDeCentavos(valorEmCentavos(req.body.custo ?? 0, 'Custo')), duracaoMinutos: duracaoValida(req.body.duracaoMinutos) });
    res.status(201).json({ servico, mensagem: 'Serviço criado!' });
  } catch (e) { next(e); }
};

export const atualizarServico = async (req, res, next) => {
  try {
    idValido(req.params.id, 'Serviço');
    const servico = await Service.findOne({ _id: req.params.id, dono: req.user._id });
    if (!servico) return res.status(404).json({ erro: 'Serviço não encontrado.' });
    if (req.body.nome !== undefined) { const nome = textoSeguro(req.body.nome, 120); if (!nome) throw erro('Informe o nome do serviço.'); servico.nome = nome; }
    if (req.body.descricao !== undefined) servico.descricao = textoSeguro(req.body.descricao, 1000);
    if (req.body.categoria !== undefined) servico.categoria = textoSeguro(req.body.categoria, 80) || 'Serviços';
    if (req.body.preco !== undefined) servico.preco = reaisDeCentavos(valorEmCentavos(req.body.preco, 'Preço'));
    if (req.body.custo !== undefined) servico.custo = reaisDeCentavos(valorEmCentavos(req.body.custo, 'Custo'));
    if (req.body.duracaoMinutos !== undefined) servico.duracaoMinutos = duracaoValida(req.body.duracaoMinutos);
    if (req.body.ativo !== undefined) { if (typeof req.body.ativo !== 'boolean') throw erro('Status inválido.'); servico.ativo = req.body.ativo; }
    await servico.save(); res.json({ servico, mensagem: 'Serviço atualizado!' });
  } catch (e) { next(e); }
};

export const excluirServico = async (req, res, next) => {
  try {
    idValido(req.params.id, 'Serviço');
    const emUso = await Promise.all([Quote.exists({ dono: req.user._id, 'itens.servico': req.params.id }), ServiceOrder.exists({ dono: req.user._id, 'itens.servico': req.params.id })]);
    if (emUso.some(Boolean)) return res.status(409).json({ erro: 'Este serviço já está em um orçamento ou ordem. Inative-o para preservar o histórico.' });
    const servico = await Service.findOneAndDelete({ _id: req.params.id, dono: req.user._id });
    if (!servico) return res.status(404).json({ erro: 'Serviço não encontrado.' });
    res.json({ mensagem: 'Serviço removido.' });
  } catch (e) { next(e); }
};

export const listarOrcamentos = async (req, res, next) => {
  try {
    await Quote.updateMany({ dono: req.user._id, validade: { $lt: new Date() }, status: { $in: ['rascunho', 'enviado'] } }, { $set: { status: 'expirado' } });
    const filtro = { dono: req.user._id };
    if (req.query.status) filtro.status = req.query.status;
    if (req.query.busca) filtro.$or = [{ nomeCliente: regexDeBusca(req.query.busca) }, { equipamento: regexDeBusca(req.query.busca) }, ...(Number(req.query.busca) ? [{ numero: Number(req.query.busca) }] : [])];
    const orcamentos = await Quote.find(filtro).sort('-createdAt').limit(300).lean();
    res.json({ orcamentos, total: orcamentos.length });
  } catch (e) { next(e); }
};

export const criarOrcamento = async (req, res, next) => {
  let session;
  try {
    session = await mongoose.startSession(); let orcamento;
    await session.withTransaction(async () => {
      const dados = await montarDocumento(req.user._id, req.body, session);
      const validade = validadeDocumento(req.body.validade);
      [orcamento] = await Quote.create([{ ...dados, dono: req.user._id, numero: await proximoNumero(req.user._id, 'orcamento', session), validade }], { session });
    });
    res.status(201).json({ orcamento, mensagem: 'Orçamento criado!' });
  } catch (e) { next(e); } finally { if (session) await session.endSession(); }
};

export const atualizarOrcamento = async (req, res, next) => {
  try {
    idValido(req.params.id, 'Orçamento');
    const orcamento = await Quote.findOne({ _id: req.params.id, dono: req.user._id }).select('+linkVersao');
    if (!orcamento) return res.status(404).json({ erro: 'Orçamento não encontrado.' });
    if (['convertido', 'recusado'].includes(orcamento.status)) return res.status(409).json({ erro: 'Este orçamento não pode mais ser editado.' });
    Object.assign(orcamento, await montarDocumento(req.user._id, req.body));
    if (req.body.validade !== undefined) {
      const validade = validadeDocumento(req.body.validade);
      orcamento.validade = validade;
      if (orcamento.status === 'expirado' && (!validade || validade > new Date())) {
        orcamento.status = 'rascunho';
        orcamento.respondidoEm = null;
        orcamento.linkPublicoAtivo = false;
        orcamento.linkVersao += 1;
      }
    }
    await orcamento.save(); res.json({ orcamento, mensagem: 'Orçamento atualizado!' });
  } catch (e) { next(e); }
};

const TRANSICOES_ORCAMENTO = { rascunho: ['enviado', 'aprovado', 'recusado'], enviado: ['aprovado', 'recusado'], aprovado: ['recusado'], expirado: ['enviado', 'recusado'], recusado: [], convertido: [] };
export const atualizarStatusOrcamento = async (req, res, next) => {
  try {
    const orcamento = await Quote.findOne({ _id: req.params.id, dono: req.user._id });
    if (!orcamento) return res.status(404).json({ erro: 'Orçamento não encontrado.' });
    if (!TRANSICOES_ORCAMENTO[orcamento.status]?.includes(req.body.status)) return res.status(409).json({ erro: 'Mudança de situação não permitida.' });
    orcamento.status = req.body.status; await orcamento.save(); res.json({ orcamento, mensagem: 'Situação atualizada!' });
  } catch (e) { next(e); }
};

export const excluirOrcamento = async (req, res, next) => {
  try {
    const orcamento = await Quote.findOne({ _id: req.params.id, dono: req.user._id });
    if (!orcamento) return res.status(404).json({ erro: 'Orçamento não encontrado.' });
    if (orcamento.ordemServico) return res.status(409).json({ erro: 'Este orçamento originou uma ordem de serviço e deve ser preservado.' });
    await orcamento.deleteOne(); res.json({ mensagem: 'Orçamento removido.' });
  } catch (e) { next(e); }
};

export const criarLinkOrcamento = async (req, res, next) => {
  try {
    idValido(req.params.id, 'Orçamento');
    const orcamento = await Quote.findOne({ _id: req.params.id, dono: req.user._id }).select('+linkVersao');
    if (!orcamento) return res.status(404).json({ erro: 'Orçamento não encontrado.' });
    if (['convertido', 'recusado'].includes(orcamento.status)) return res.status(409).json({ erro: 'Este orçamento já está encerrado.' });
    if (orcamento.validade && orcamento.validade < new Date()) { orcamento.status = 'expirado'; await orcamento.save(); return res.status(410).json({ erro: 'Este orçamento venceu. Atualize a validade antes de compartilhar.' }); }
    orcamento.linkPublicoAtivo = true;
    if (['rascunho', 'expirado'].includes(orcamento.status)) orcamento.status = 'enviado';
    await orcamento.save();
    res.json({ token: tokenPublico(orcamento), mensagem: 'Link seguro preparado.' });
  } catch (e) { next(e); }
};

export const revogarLinkOrcamento = async (req, res, next) => {
  try {
    const orcamento = await Quote.findOne({ _id: req.params.id, dono: req.user._id }).select('+linkVersao');
    if (!orcamento) return res.status(404).json({ erro: 'Orçamento não encontrado.' });
    orcamento.linkPublicoAtivo = false; orcamento.linkVersao += 1; await orcamento.save();
    res.json({ mensagem: 'Link público desativado.' });
  } catch (e) { next(e); }
};

export const verOrcamentoPublico = async (req, res, next) => {
  try {
    const dados = lerTokenPublico(req.params.token);
    if (!dados) return res.status(404).json({ erro: 'Link inválido ou desativado.' });
    const orcamento = await Quote.findById(dados.id).select('+linkVersao').lean();
    if (!orcamento || !orcamento.linkPublicoAtivo || orcamento.linkVersao !== dados.versao) return res.status(404).json({ erro: 'Link inválido ou desativado.' });
    if (orcamento.validade && new Date(orcamento.validade) < new Date() && ['rascunho', 'enviado'].includes(orcamento.status)) {
      await Quote.updateOne({ _id: orcamento._id, status: { $in: ['rascunho', 'enviado'] } }, { $set: { status: 'expirado' } });
      orcamento.status = 'expirado';
    }
    const dono = await User.findById(orcamento.dono).select('nome loja.nome loja.whatsapp loja.instagram loja.corTema loja.logoUrl').lean();
    if (!dono) return res.status(404).json({ erro: 'Orçamento não encontrado.' });
    res.json({
      loja: { nome: dono.loja?.nome || dono.nome, whatsapp: dono.loja?.whatsapp || '', instagram: dono.loja?.instagram || '', corTema: dono.loja?.corTema || '#00D4FF', logoUrl: dono.loja?.logoUrl || '' },
      orcamento: { numero: orcamento.numero, nomeCliente: orcamento.nomeCliente, itens: orcamento.itens.map((item) => ({ descricao: item.descricao, quantidade: item.quantidade, precoUnitario: item.precoUnitario, subtotal: item.subtotal })), subtotal: orcamento.subtotal, desconto: orcamento.desconto, total: orcamento.total, status: orcamento.status, validade: orcamento.validade, equipamento: orcamento.equipamento, observacao: orcamento.observacao, createdAt: orcamento.createdAt, respondidoEm: orcamento.respondidoEm },
    });
  } catch (e) { next(e); }
};

export const responderOrcamentoPublico = async (req, res, next) => {
  try {
    const dados = lerTokenPublico(req.params.token);
    const resposta = req.body.resposta;
    if (!dados || !['aprovado', 'recusado'].includes(resposta)) return res.status(400).json({ erro: 'Resposta inválida.' });
    const atual = await Quote.findById(dados.id).select('+linkVersao');
    if (!atual || !atual.linkPublicoAtivo || atual.linkVersao !== dados.versao) return res.status(404).json({ erro: 'Link inválido ou desativado.' });
    if (atual.validade && atual.validade < new Date()) { if (['rascunho', 'enviado'].includes(atual.status)) { atual.status = 'expirado'; await atual.save(); } return res.status(410).json({ erro: 'Este orçamento expirou. Solicite uma nova validade à loja.' }); }
    const orcamento = await Quote.findOneAndUpdate(
      { _id: atual._id, linkPublicoAtivo: true, status: { $in: ['rascunho', 'enviado'] } },
      { $set: { status: resposta, respondidoEm: new Date() } }, { new: true }
    );
    if (!orcamento) return res.status(409).json({ erro: 'Este orçamento já recebeu uma resposta.' });
    res.json({ status: orcamento.status, respondidoEm: orcamento.respondidoEm, mensagem: resposta === 'aprovado' ? 'Orçamento aprovado!' : 'Orçamento recusado.' });
  } catch (e) { next(e); }
};

export const criarOrdemDoOrcamento = async (req, res, next) => {
  let session;
  try {
    session = await mongoose.startSession(); let ordem;
    await session.withTransaction(async () => {
      const orcamento = await Quote.findOne({ _id: req.params.id, dono: req.user._id }).session(session);
      if (!orcamento) throw erro('Orçamento não encontrado.', 404);
      if (orcamento.status !== 'aprovado') throw erro('Apenas um orçamento aprovado pode virar ordem de serviço.', 409);
      if (orcamento.ordemServico) throw erro('Este orçamento já possui uma ordem de serviço.', 409);
      [ordem] = await ServiceOrder.create([{
        dono: req.user._id, numero: await proximoNumero(req.user._id, 'ordem_servico', session), orcamento: orcamento._id,
        cliente: orcamento.cliente, nomeCliente: orcamento.nomeCliente, itens: orcamento.itens.map((item) => item.toObject()),
        subtotal: orcamento.subtotal, desconto: orcamento.desconto, total: orcamento.total,
        equipamento: orcamento.equipamento, defeito: textoSeguro(req.body.defeito, 1000), observacao: orcamento.observacao,
      }], { session });
      orcamento.status = 'convertido'; orcamento.ordemServico = ordem._id; await orcamento.save({ session });
    });
    res.status(201).json({ ordem, mensagem: 'Ordem de serviço criada!' });
  } catch (e) { next(e); } finally { if (session) await session.endSession(); }
};

export const listarOrdens = async (req, res, next) => {
  try {
    const filtro = { dono: req.user._id };
    if (req.query.status) filtro.status = req.query.status;
    if (req.query.busca) filtro.$or = [{ nomeCliente: regexDeBusca(req.query.busca) }, { equipamento: regexDeBusca(req.query.busca) }, ...(Number(req.query.busca) ? [{ numero: Number(req.query.busca) }] : [])];
    const ordens = await ServiceOrder.find(filtro).sort('-createdAt').limit(300).lean();
    res.json({ ordens, total: ordens.length });
  } catch (e) { next(e); }
};

export const atualizarOrdem = async (req, res, next) => {
  try {
    const ordem = await ServiceOrder.findOne({ _id: req.params.id, dono: req.user._id });
    if (!ordem) return res.status(404).json({ erro: 'Ordem de serviço não encontrada.' });
    if (['concluida', 'cancelada'].includes(ordem.status)) return res.status(409).json({ erro: 'Esta ordem está encerrada.' });
    for (const [campo, limite] of [['equipamento', 200], ['defeito', 1000], ['diagnostico', 1000], ['observacao', 1000]]) if (req.body[campo] !== undefined) ordem[campo] = textoSeguro(req.body[campo], limite);
    await ordem.save(); res.json({ ordem, mensagem: 'Ordem atualizada!' });
  } catch (e) { next(e); }
};

const TRANSICOES_ORDEM = { aguardando: ['em_andamento', 'cancelada'], em_andamento: ['concluida', 'cancelada'], concluida: [], cancelada: [] };
export const atualizarStatusOrdem = async (req, res, next) => {
  try {
    const ordem = await ServiceOrder.findOne({ _id: req.params.id, dono: req.user._id });
    if (!ordem) return res.status(404).json({ erro: 'Ordem de serviço não encontrada.' });
    if (!TRANSICOES_ORDEM[ordem.status]?.includes(req.body.status)) return res.status(409).json({ erro: 'Mudança de situação não permitida.' });
    ordem.status = req.body.status;
    if (req.body.status === 'em_andamento') ordem.iniciadaEm = ordem.iniciadaEm || new Date();
    if (req.body.status === 'concluida') ordem.concluidaEm = new Date();
    await ordem.save(); res.json({ ordem, mensagem: 'Situação atualizada!' });
  } catch (e) { next(e); }
};

export const converterOrdemEmVenda = async (req, res, next) => {
  let session;
  try {
    idValido(req.params.id, 'Ordem de serviço');
    const data = req.body.data ? new Date(req.body.data) : new Date();
    if (Number.isNaN(data.getTime()) || data.getTime() > Date.now() + 60000) throw erro('Data da venda inválida.');
    session = await mongoose.startSession(); let venda;
    await session.withTransaction(async () => {
      const ordem = await ServiceOrder.findOne({ _id: req.params.id, dono: req.user._id }).session(session);
      if (!ordem) throw erro('Ordem de serviço não encontrada.', 404);
      if (ordem.status !== 'concluida') throw erro('Conclua a ordem de serviço antes de registrar a venda.', 409);
      if (ordem.venda) throw erro('Esta ordem já foi registrada como venda.', 409);

      const linhasProduto = ordem.itens.filter((item) => item.tipo === 'produto' && item.produto);
      const ids = [...new Set(linhasProduto.map((item) => String(item.produto)))];
      const produtos = await Product.find({ _id: { $in: ids }, dono: req.user._id, arquivado: { $ne: true } }).session(session);
      const porId = new Map(produtos.map((produto) => [String(produto._id), produto]));
      if (porId.size !== ids.length) throw erro('Um produto da ordem não existe mais ou está arquivado.', 409);

      const canalDigitado = textoSeguro(req.body.canalVenda, 80) || 'Outro';
      const pagamentoDigitado = textoSeguro(req.body.formaPagamento, 80) || 'Outro';
      const [canalSalvo, pagamentoSalvo] = await Promise.all([
        SalesChannel.findOne({ dono: req.user._id, nomeNormalizado: normalizarNome(canalDigitado), ativo: true }).session(session).lean(),
        PaymentMethod.findOne({ dono: req.user._id, nomeNormalizado: normalizarNome(pagamentoDigitado), ativo: true }).session(session).lean(),
      ]);
      const canalVenda = canalSalvo?.nome || CANAIS_VENDA.find((nome) => normalizarNome(nome) === normalizarNome(canalDigitado)) || 'Outro';
      const formaPagamento = pagamentoSalvo?.nome || FORMAS_PAGAMENTO.find((nome) => normalizarNome(nome) === normalizarNome(pagamentoDigitado)) || 'Outro';
      const totalCent = precoEmCentavos(ordem.total);
      const taxaCent = pagamentoSalvo ? Math.round(totalCent * (pagamentoSalvo.taxaPercentual || 0) / 100) + precoEmCentavos(pagamentoSalvo.taxaFixa || 0) : 0;
      const pesos = ordem.itens.map((item) => precoEmCentavos(item.subtotal));
      const descontos = repartirCentavos(precoEmCentavos(ordem.desconto), pesos);
      const taxas = repartirCentavos(taxaCent, pesos);
      const movimentos = [];

      const itens = ordem.itens.map((item, indice) => {
        if (item.tipo === 'produto') {
          const produto = porId.get(String(item.produto));
          const variante = produto.variantes?.length ? produto.variantes.id(item.varianteId) : null;
          if (produto.variantes?.length && !variante) throw erro(`A variação de ${produto.nome} não existe mais.`, 409);
          const saldo = variante ? variante.quantidadeEstoque : produto.quantidadeEstoque;
          if (saldo < item.quantidade) throw erro(`Estoque insuficiente para ${item.descricao}. Há ${saldo} disponível.`, 409);
          const saldoAnterior = produto.quantidadeEstoque;
          if (variante) { variante.quantidadeEstoque -= item.quantidade; variante.quantidadeVendida += item.quantidade; }
          produto.quantidadeEstoque -= item.quantidade; produto.quantidadeVendida += item.quantidade;
          movimentos.push({ dono: req.user._id, produto: produto._id, tipo: 'venda', quantidade: -item.quantidade, varianteId: variante?._id || null, nomeVariante: variante?.nome || '', saldoAnterior, saldoAtual: produto.quantidadeEstoque, motivo: `Venda da OS #${ordem.numero}`, data });
        }
        const faturamentoCent = precoEmCentavos(item.subtotal) - descontos[indice];
        const custoCent = precoEmCentavos(item.custoUnitario) * item.quantidade + taxas[indice];
        return { tipo: item.tipo, produto: item.produto || null, servico: item.servico || null, varianteId: item.varianteId || null, nomeProduto: item.descricao, nomeVariante: '', fotoProduto: '', categoria: item.tipo === 'produto' ? 'Produtos' : 'Serviços', quantidade: item.quantidade, precoCustoUnitario: item.custoUnitario, precoVendaUnitario: item.precoUnitario, subtotal: item.subtotal, desconto: reaisDeCentavos(descontos[indice]), taxaPagamento: reaisDeCentavos(taxas[indice]), faturamento: reaisDeCentavos(faturamentoCent), custoTotal: reaisDeCentavos(custoCent), lucro: reaisDeCentavos(faturamentoCent - custoCent) };
      });
      for (const produto of produtos) await produto.save({ session });
      const custoTotalCent = itens.reduce((soma, item) => soma + precoEmCentavos(item.custoTotal), 0);
      const recebido = pagamentoSalvo?.prazoRecebimento > 0 ? 0 : totalCent;
      const vencimento = pagamentoSalvo?.prazoRecebimento > 0 ? new Date(data.getTime() + pagamentoSalvo.prazoRecebimento * 86400000) : null;
      const primeiro = itens[0];
      [venda] = await Sale.create([{ dono: req.user._id, ordemServico: ordem._id, cliente: ordem.cliente, nomeCliente: ordem.nomeCliente, produto: itens.length === 1 ? primeiro.produto : null, varianteId: itens.length === 1 ? primeiro.varianteId : null, itens, nomeProduto: itens.length === 1 ? primeiro.nomeProduto : `OS #${ordem.numero} · ${itens.length} itens`, fotoProduto: '', categoria: itens.length === 1 ? primeiro.categoria : 'Serviços', quantidade: itens.reduce((soma, item) => soma + item.quantidade, 0), precoCustoUnitario: itens.length === 1 ? primeiro.precoCustoUnitario : 0, precoVendaUnitario: itens.length === 1 ? primeiro.precoVendaUnitario : 0, subtotalProdutos: ordem.subtotal, desconto: ordem.desconto, taxaPagamento: reaisDeCentavos(taxaCent), faturamento: ordem.total, custoTotal: reaisDeCentavos(custoTotalCent), lucro: reaisDeCentavos(totalCent - custoTotalCent), canalVenda, formaPagamento, modoPagamento: 'imediato', pagamentos: totalCent > 0 ? [{ formaPagamento, valor: ordem.total, recebido: reaisDeCentavos(recebido), vencimento, recebimentos: recebido ? [{ valor: reaisDeCentavos(recebido), data, formaPagamento, origem: 'venda' }] : [] }] : [], valorRecebido: reaisDeCentavos(recebido), valorPendente: reaisDeCentavos(totalCent - recebido), data, observacao: `Ordem de serviço #${ordem.numero}${ordem.observacao ? ` · ${ordem.observacao}` : ''}` }], { session });
      if (movimentos.length) await StockMovement.create(movimentos.map((movimento) => ({ ...movimento, venda: venda._id })), { session, ordered: true });
      ordem.venda = venda._id; await ordem.save({ session });
    });
    res.status(201).json({ venda, mensagem: 'Ordem registrada como venda!' });
  } catch (e) { next(e); } finally { if (session) await session.endSession(); }
};
