import Category from '../models/Category.js';
import Supplier from '../models/Supplier.js';
import SalesChannel from '../models/SalesChannel.js';
import PaymentMethod from '../models/PaymentMethod.js';
import Product from '../models/Product.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';
import { normalizarNome, textoSeguro } from '../utils/normalizacao.js';

const configuracoes = {
  categorias: { Model: Category, campos: [] },
  fornecedores: { Model: Supplier, campos: ['contato', 'whatsapp', 'email', 'observacoes'] },
  canais: { Model: SalesChannel, campos: ['tipo'] },
  pagamentos: { Model: PaymentMethod, campos: ['taxaPercentual', 'taxaFixa', 'prazoRecebimento'] },
};

const garantirItem = (Model, dono, nome, extras = {}) => Model.updateOne(
  { dono, nomeNormalizado: normalizarNome(nome) },
  { $setOnInsert: { dono, nome, nomeNormalizado: normalizarNome(nome), ativo: true, ...extras } },
  { upsert: true }
);

const garantirPadroes = async (dono) => {
  const [totalCategorias, totalCanais, totalPagamentos] = await Promise.all([
    Category.countDocuments({ dono }),
    SalesChannel.countDocuments({ dono }),
    PaymentMethod.countDocuments({ dono }),
  ]);
  const categoriasExistentes = totalCategorias === 0 ? await Product.distinct('categoria', { dono }) : [];
  const categoriasUnicas = [...new Map(categoriasExistentes
    .filter(Boolean)
    .map((nome) => [normalizarNome(nome), textoSeguro(nome)])).values()];
  await Promise.all([
    ...categoriasUnicas.map((nome) => garantirItem(Category, dono, nome)),
    ...(totalCanais === 0 ? CANAIS_VENDA : []).map((nome) => garantirItem(SalesChannel, dono, nome, {
      tipo: ['WhatsApp', 'Instagram'].includes(nome) ? 'online' : nome === 'Outro' ? 'outro' : 'fisico',
    })),
    ...(totalPagamentos === 0 ? FORMAS_PAGAMENTO : []).map((nome) => garantirItem(PaymentMethod, dono, nome)),
  ]);
};

const obterConfig = (tipo) => configuracoes[tipo];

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
    res.json({ categorias, fornecedores, canais, pagamentos });
  } catch (erro) { next(erro); }
};

export const criarCadastro = async (req, res, next) => {
  try {
    const config = obterConfig(req.params.tipo);
    if (!config) return res.status(404).json({ erro: 'Tipo de cadastro inválido.' });
    const nome = textoSeguro(req.body.nome, 100);
    if (!nome) return res.status(400).json({ erro: 'Informe um nome.' });
    const repetido = await config.Model.exists({ dono: req.user._id, nomeNormalizado: normalizarNome(nome) });
    if (repetido) return res.status(400).json({ erro: `“${nome}” já está cadastrado.` });
    const dados = { dono: req.user._id, nome, nomeNormalizado: normalizarNome(nome), ativo: req.body.ativo !== false };
    for (const campo of config.campos) dados[campo] = req.body[campo];
    const item = await config.Model.create(dados);
    res.status(201).json({ item, mensagem: 'Cadastro criado!' });
  } catch (erro) { next(erro); }
};

export const atualizarCadastro = async (req, res, next) => {
  try {
    const config = obterConfig(req.params.tipo);
    if (!config) return res.status(404).json({ erro: 'Tipo de cadastro inválido.' });
    const item = await config.Model.findOne({ _id: req.params.id, dono: req.user._id });
    if (!item) return res.status(404).json({ erro: 'Cadastro não encontrado.' });
    if (req.body.nome !== undefined) {
      const nome = textoSeguro(req.body.nome, 100);
      if (!nome) return res.status(400).json({ erro: 'Informe um nome.' });
      const repetido = await config.Model.exists({
        dono: req.user._id,
        nomeNormalizado: normalizarNome(nome),
        _id: { $ne: item._id },
      });
      if (repetido) return res.status(400).json({ erro: `“${nome}” já está cadastrado.` });
      item.nome = nome;
      item.nomeNormalizado = normalizarNome(nome);
    }
    if (req.body.ativo !== undefined) item.ativo = Boolean(req.body.ativo);
    for (const campo of config.campos) {
      if (req.body[campo] !== undefined) item[campo] = req.body[campo];
    }
    await item.save();
    res.json({ item, mensagem: 'Cadastro atualizado!' });
  } catch (erro) { next(erro); }
};

export const excluirCadastro = async (req, res, next) => {
  try {
    const config = obterConfig(req.params.tipo);
    if (!config) return res.status(404).json({ erro: 'Tipo de cadastro inválido.' });
    const item = await config.Model.findOneAndDelete({ _id: req.params.id, dono: req.user._id });
    if (!item) return res.status(404).json({ erro: 'Cadastro não encontrado.' });
    res.json({ mensagem: 'Cadastro removido. O histórico anterior foi preservado.' });
  } catch (erro) { next(erro); }
};
