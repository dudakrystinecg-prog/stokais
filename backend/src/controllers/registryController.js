import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Supplier from '../models/Supplier.js';
import SalesChannel from '../models/SalesChannel.js';
import PaymentMethod from '../models/PaymentMethod.js';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import StockPurchase from '../models/StockPurchase.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';
import { normalizarNome, textoSeguro } from '../utils/normalizacao.js';

const configuracoes = {
  categorias: { Model: Category, campos: [] },
  fornecedores: { Model: Supplier, campos: ['contato', 'whatsapp', 'email', 'observacoes'] },
  canais: { Model: SalesChannel, campos: ['tipo'] },
  pagamentos: { Model: PaymentMethod, campos: ['taxaPercentual', 'taxaFixa', 'prazoRecebimento'] },
};

const erro400 = (mensagem) => Object.assign(new Error(mensagem), { status: 400 });
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const paraNumero = (valor) => Number(String(valor ?? '').replace(',', '.'));
const paraAtivo = (valor, padrao = true) => {
  if (valor === undefined) return padrao;
  if (valor === true || valor === 'true' || valor === 1 || valor === '1') return true;
  if (valor === false || valor === 'false' || valor === 0 || valor === '0') return false;
  throw erro400('Situação ativa inválida.');
};

const garantirItem = (Model, dono, nome, extras = {}) => Model.updateOne(
  { dono, nomeNormalizado: normalizarNome(nome) },
  { $setOnInsert: { dono, nome, nomeNormalizado: normalizarNome(nome), ativo: true, ...extras } },
  { upsert: true }
);

const garantirPadroes = async (dono) => {
  const [totalCategorias, totalPagamentos] = await Promise.all([
    Category.countDocuments({ dono }),
    PaymentMethod.countDocuments({ dono }),
  ]);
  const categoriasExistentes = totalCategorias === 0 ? await Product.distinct('categoria', { dono }) : [];
  const categoriasUnicas = [...new Map(categoriasExistentes
    .filter(Boolean)
    .map((nome) => [normalizarNome(nome), textoSeguro(nome)])).values()];
  await Promise.all([
    ...categoriasUnicas.map((nome) => garantirItem(Category, dono, nome)),
    // Novos canais padrão também chegam às contas antigas, sem reativar nem
    // alterar itens que a pessoa já personalizou.
    ...CANAIS_VENDA.map((nome) => garantirItem(SalesChannel, dono, nome, {
      tipo: ['WhatsApp', 'Instagram', 'Facebook'].includes(nome) ? 'online' : nome === 'Outro' ? 'outro' : 'fisico',
    })),
    ...(totalPagamentos === 0 ? FORMAS_PAGAMENTO : []).map((nome) => garantirItem(PaymentMethod, dono, nome)),
  ]);
};

const obterConfig = (tipo) => configuracoes[tipo];

/**
 * Valida e limpa os campos extras de cada tipo. Lança erro 400 quando algo é
 * inválido. Só retorna as chaves realmente enviadas (para o PUT ser parcial).
 */
const sanitizarCampos = (tipo, body) => {
  const dados = {};
  if (tipo === 'fornecedores') {
    if (body.contato !== undefined) dados.contato = textoSeguro(body.contato, 100);
    if (body.whatsapp !== undefined) dados.whatsapp = textoSeguro(body.whatsapp, 30);
    if (body.email !== undefined) {
      const email = textoSeguro(body.email, 160);
      if (email && !REGEX_EMAIL.test(email)) throw erro400('Informe um e-mail válido.');
      dados.email = email;
    }
    if (body.observacoes !== undefined) dados.observacoes = textoSeguro(body.observacoes, 800);
  }
  if (tipo === 'canais' && body.tipo !== undefined) {
    const tipoCanal = textoSeguro(body.tipo, 20).toLowerCase();
    if (!['online', 'fisico', 'outro'].includes(tipoCanal)) throw erro400('Tipo de canal inválido.');
    dados.tipo = tipoCanal;
  }
  if (tipo === 'pagamentos') {
    if (body.taxaPercentual !== undefined) {
      const n = paraNumero(body.taxaPercentual);
      if (!Number.isFinite(n) || n < 0 || n > 100) throw erro400('A taxa percentual deve ficar entre 0 e 100.');
      dados.taxaPercentual = n;
    }
    if (body.taxaFixa !== undefined) {
      const n = paraNumero(body.taxaFixa);
      if (!Number.isFinite(n) || n < 0) throw erro400('A taxa fixa deve ser zero ou mais.');
      dados.taxaFixa = n;
    }
    if (body.prazoRecebimento !== undefined) {
      const n = paraNumero(body.prazoRecebimento);
      if (!Number.isInteger(n) || n < 0 || n > 3650) throw erro400('O prazo de recebimento deve ser um número de dias entre 0 e 3650.');
      dados.prazoRecebimento = n;
    }
  }
  return dados;
};

/** Conta o uso de UM item (usado no DELETE e para pagamentos na listagem). */
const contarUsoPagamento = async (dono, nome) => {
  const [vendas, compras] = await Promise.all([
    Sale.countDocuments({
      dono,
      $or: [
        { formaPagamento: nome },
        { 'pagamentos.formaPagamento': nome },
        { 'pagamentos.recebimentos.formaPagamento': nome },
      ],
    }),
    StockPurchase.countDocuments({ dono, 'pagamentos.formaPagamento': nome }),
  ]);
  return { total: vendas + compras, vendas, compras };
};

const contarUsoDeItem = async (tipo, item, dono) => {
  switch (tipo) {
    case 'categorias': {
      const produtos = await Product.countDocuments({ dono, categoria: item.nome });
      return { total: produtos, produtos };
    }
    case 'fornecedores': {
      const [produtos, compras] = await Promise.all([
        Product.countDocuments({ dono, fornecedor: item._id }),
        StockPurchase.countDocuments({ dono, fornecedor: item._id }),
      ]);
      return { total: produtos + compras, produtos, compras };
    }
    case 'canais': {
      const vendas = await Sale.countDocuments({ dono, canalVenda: item.nome });
      return { total: vendas, vendas };
    }
    case 'pagamentos':
      return contarUsoPagamento(dono, item.nome);
    default:
      return { total: 0 };
  }
};

/**
 * GET /api/cadastros
 * Mantém o contrato atual { categorias, fornecedores, canais, pagamentos } e
 * acrescenta `uso` a cada item: { total, produtos?, vendas?, compras? }.
 */
export const listarCadastros = async (req, res, next) => {
  try {
    await garantirPadroes(req.user._id);
    const dono = req.user._id;
    const [categorias, fornecedores, canais, pagamentos] = await Promise.all([
      Category.find({ dono }).sort({ ativo: -1, nome: 1 }).lean(),
      Supplier.find({ dono }).sort({ ativo: -1, nome: 1 }).lean(),
      SalesChannel.find({ dono }).sort({ ativo: -1, nome: 1 }).lean(),
      PaymentMethod.find({ dono }).sort({ ativo: -1, nome: 1 }).lean(),
    ]);

    // Mapas de uso em poucas consultas (evita N+1) para categorias, canais e fornecedores.
    const [prodPorCategoria, vendaPorCanal, prodPorFornecedor, compraPorFornecedor] = await Promise.all([
      Product.aggregate([{ $match: { dono } }, { $group: { _id: '$categoria', n: { $sum: 1 } } }]),
      Sale.aggregate([{ $match: { dono } }, { $group: { _id: '$canalVenda', n: { $sum: 1 } } }]),
      Product.aggregate([{ $match: { dono, fornecedor: { $ne: null } } }, { $group: { _id: '$fornecedor', n: { $sum: 1 } } }]),
      StockPurchase.aggregate([{ $match: { dono, fornecedor: { $ne: null } } }, { $group: { _id: '$fornecedor', n: { $sum: 1 } } }]),
    ]);
    const mapaCategoria = new Map(prodPorCategoria.map((x) => [x._id, x.n]));
    const mapaCanal = new Map(vendaPorCanal.map((x) => [x._id, x.n]));
    const mapaProdForn = new Map(prodPorFornecedor.map((x) => [String(x._id), x.n]));
    const mapaCompraForn = new Map(compraPorFornecedor.map((x) => [String(x._id), x.n]));

    for (const item of categorias) {
      const produtos = mapaCategoria.get(item.nome) || 0;
      item.uso = { total: produtos, produtos };
    }
    for (const item of canais) {
      const vendas = mapaCanal.get(item.nome) || 0;
      item.uso = { total: vendas, vendas };
    }
    for (const item of fornecedores) {
      const produtos = mapaProdForn.get(String(item._id)) || 0;
      const compras = mapaCompraForn.get(String(item._id)) || 0;
      item.uso = { total: produtos + compras, produtos, compras };
    }
    // Pagamentos: o nome pode aparecer em 3 lugares da venda + nas compras — conta por item.
    await Promise.all(pagamentos.map(async (item) => { item.uso = await contarUsoPagamento(dono, item.nome); }));

    res.json({ categorias, fornecedores, canais, pagamentos });
  } catch (erro) { next(erro); }
};

export const criarCadastro = async (req, res, next) => {
  try {
    const config = obterConfig(req.params.tipo);
    if (!config) return res.status(404).json({ erro: 'Tipo de cadastro inválido.' });
    const nome = textoSeguro(req.body.nome, 100);
    if (!nome) return res.status(400).json({ erro: 'Informe um nome.' });
    const extras = sanitizarCampos(req.params.tipo, req.body);
    const repetido = await config.Model.exists({ dono: req.user._id, nomeNormalizado: normalizarNome(nome) });
    if (repetido) return res.status(400).json({ erro: `“${nome}” já está cadastrado.` });
    const dados = { dono: req.user._id, nome, nomeNormalizado: normalizarNome(nome), ativo: paraAtivo(req.body.ativo), ...extras };
    try {
      const item = await config.Model.create(dados);
      res.status(201).json({ item, mensagem: 'Cadastro criado!' });
    } catch (e) {
      if (e?.code === 11000) return res.status(400).json({ erro: `“${nome}” já está cadastrado.` });
      throw e;
    }
  } catch (erro) { next(erro); }
};

export const atualizarCadastro = async (req, res, next) => {
  try {
    const config = obterConfig(req.params.tipo);
    if (!config) return res.status(404).json({ erro: 'Tipo de cadastro inválido.' });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ erro: 'Cadastro inválido.' });
    const item = await config.Model.findOne({ _id: req.params.id, dono: req.user._id });
    if (!item) return res.status(404).json({ erro: 'Cadastro não encontrado.' });

    const extras = sanitizarCampos(req.params.tipo, req.body);

    if (req.body.nome !== undefined) {
      const nome = textoSeguro(req.body.nome, 100);
      if (!nome) return res.status(400).json({ erro: 'Informe um nome.' });
      const repetido = await config.Model.exists({
        dono: req.user._id,
        nomeNormalizado: normalizarNome(nome),
        _id: { $ne: item._id },
      });
      if (repetido) return res.status(400).json({ erro: `“${nome}” já está cadastrado.` });

      // Categoria, canal e forma de pagamento são copiados como texto para os
      // registros históricos. Renomear um item já usado quebraria esse vínculo
      // e permitiria uma exclusão posterior sem detectar o histórico antigo.
      if (nome !== item.nome && ['categorias', 'canais', 'pagamentos'].includes(req.params.tipo)) {
        const uso = await contarUsoDeItem(req.params.tipo, item, req.user._id);
        if (uso.total > 0) {
          return res.status(409).json({
            erro: 'Este cadastro já possui histórico. Crie um novo nome e inative o atual.',
            codigo: 'CADASTRO_EM_USO',
            uso,
          });
        }
      }
      item.nome = nome;
      item.nomeNormalizado = normalizarNome(nome);
    }
    if (req.body.ativo !== undefined) item.ativo = paraAtivo(req.body.ativo, item.ativo);
    for (const [campo, valor] of Object.entries(extras)) item[campo] = valor;

    try {
      await item.save();
      res.json({ item, mensagem: 'Cadastro atualizado!' });
    } catch (e) {
      if (e?.code === 11000) return res.status(400).json({ erro: `“${item.nome}” já está cadastrado.` });
      throw e;
    }
  } catch (erro) { next(erro); }
};

/**
 * DELETE /api/cadastros/:tipo/:id
 * Só exclui fisicamente quando NÃO há uso. Em uso -> 409 (inative por PUT ativo=false).
 * Nunca altera produtos, vendas ou compras para permitir a exclusão.
 */
export const excluirCadastro = async (req, res, next) => {
  try {
    const config = obterConfig(req.params.tipo);
    if (!config) return res.status(404).json({ erro: 'Tipo de cadastro inválido.' });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ erro: 'Cadastro inválido.' });
    const item = await config.Model.findOne({ _id: req.params.id, dono: req.user._id });
    if (!item) return res.status(404).json({ erro: 'Cadastro não encontrado.' });

    const uso = await contarUsoDeItem(req.params.tipo, item, req.user._id);
    if (uso.total > 0) {
      return res.status(409).json({
        erro: 'Este cadastro está em uso. Inative-o para preservar o histórico.',
        codigo: 'CADASTRO_EM_USO',
        uso,
      });
    }

    await config.Model.deleteOne({ _id: item._id, dono: req.user._id });
    res.json({ mensagem: 'Cadastro removido. O histórico anterior foi preservado.' });
  } catch (erro) { next(erro); }
};
