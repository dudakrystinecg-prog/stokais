import mongoose from 'mongoose';
import Catalog from '../models/Catalog.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import { criarSlug, gerarCodigo } from '../utils/helpers.js';
import { textoSeguro } from '../utils/normalizacao.js';
import { limiteCatalogosDoUsuario } from '../config/planos.js';
import { salvarImagem, apagarImagem } from '../utils/armazenamento.js';

const erro400 = (mensagem) => Object.assign(new Error(mensagem), { status: 400 });

const slugUnico = async (texto, ignorarId = null) => {
  const base = criarSlug(texto) || 'catalogo';
  let slug = base;
  while (await Catalog.exists({ slug, ...(ignorarId ? { _id: { $ne: ignorarId } } : {}) })) slug = `${base}-${gerarCodigo().slice(0, 4)}`;
  return slug;
};

export const garantirCatalogoPadrao = async (usuario) => {
  const existente = await Catalog.findOne({ dono: usuario._id, padrao: true });
  if (existente) return existente;
  const conflito = await Catalog.exists({ slug: usuario.slug });
  return Catalog.create({
    dono: usuario._id, padrao: true, modoProdutos: 'todos', ativo: usuario.catalogoAtivo !== false,
    slug: conflito ? await slugUnico(usuario.slug) : usuario.slug,
    nome: usuario.loja?.nome || usuario.nome,
    descricao: usuario.loja?.descricao || '', mensagemDestaque: usuario.loja?.mensagemDestaque || '',
    estiloCapa: usuario.loja?.estiloCapa || 'essencial', capaUrl: usuario.loja?.capaUrl || '', corTema: usuario.loja?.corTema || '#00D4FF',
  });
};

const produtosValidos = async (ids, dono) => {
  if (!Array.isArray(ids)) throw erro400('A lista de produtos é inválida.');
  const unicos = [...new Set(ids.map(String))];
  if (unicos.some((id) => !mongoose.isValidObjectId(id))) throw erro400('Existe um produto inválido na seleção.');
  const quantidade = await Product.countDocuments({ _id: { $in: unicos }, dono, arquivado: { $ne: true } });
  if (quantidade !== unicos.length) throw erro400('Um ou mais produtos não pertencem à sua loja.');
  return unicos;
};

const montarDados = async (body, dono, parcial = false) => {
  const dados = {};
  if (!parcial || body.nome !== undefined) {
    const nome = textoSeguro(body.nome, 120); if (!nome) throw erro400('Informe o nome do catálogo.'); dados.nome = nome;
  }
  for (const [campo, limite] of [['descricao', 1000], ['mensagemDestaque', 120]]) if (body[campo] !== undefined) dados[campo] = textoSeguro(body[campo], limite);
  if (body.estiloCapa !== undefined) { if (!['essencial', 'ofertas', 'novidades'].includes(body.estiloCapa)) throw erro400('Estilo de capa inválido.'); dados.estiloCapa = body.estiloCapa; }
  if (body.corTema !== undefined) { if (!/^#[0-9A-Fa-f]{6}$/.test(body.corTema)) throw erro400('Cor inválida.'); dados.corTema = body.corTema.toUpperCase(); }
  if (body.ativo !== undefined) { if (typeof body.ativo !== 'boolean') throw erro400('Status inválido.'); dados.ativo = body.ativo; }
  if (body.modoProdutos !== undefined) { if (!['todos', 'selecionados'].includes(body.modoProdutos)) throw erro400('Seleção de produtos inválida.'); dados.modoProdutos = body.modoProdutos; }
  if (body.produtos !== undefined) dados.produtos = await produtosValidos(body.produtos, dono);
  return dados;
};

export const listarCatalogos = async (req, res, next) => {
  try {
    await garantirCatalogoPadrao(req.user);
    const catalogos = await Catalog.find({ dono: req.user._id }).sort({ padrao: -1, createdAt: 1 }).lean();
    res.json({ catalogos, limite: limiteCatalogosDoUsuario(req.user) });
  } catch (erro) { next(erro); }
};

export const criarCatalogo = async (req, res, next) => {
  try {
    await garantirCatalogoPadrao(req.user);
    const limite = limiteCatalogosDoUsuario(req.user);
    if (await Catalog.countDocuments({ dono: req.user._id }) >= limite) return res.status(403).json({ erro: `Seu plano permite até ${limite} catálogo(s).` });
    const dados = await montarDados(req.body, req.user._id);
    const catalogo = await Catalog.create({ ...dados, dono: req.user._id, slug: await slugUnico(req.body.slug || dados.nome), padrao: false });
    res.status(201).json({ catalogo, mensagem: 'Catálogo criado!' });
  } catch (erro) { next(erro); }
};

export const atualizarCatalogo = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ erro: 'Catálogo não encontrado.' });
    const catalogo = await Catalog.findOne({ _id: req.params.id, dono: req.user._id });
    if (!catalogo) return res.status(404).json({ erro: 'Catálogo não encontrado.' });
    const dados = await montarDados(req.body, req.user._id, true);
    if (req.body.slug !== undefined && !catalogo.padrao) dados.slug = await slugUnico(req.body.slug, catalogo._id);
    Object.assign(catalogo, dados); await catalogo.save();
    if (catalogo.padrao) {
      const atualizacao = {};
      if (dados.ativo !== undefined) atualizacao.catalogoAtivo = dados.ativo;
      const mapaLoja = ['nome', 'descricao', 'mensagemDestaque', 'estiloCapa', 'corTema'];
      for (const campo of mapaLoja) if (dados[campo] !== undefined) atualizacao[`loja.${campo}`] = dados[campo];
      if (Object.keys(atualizacao).length) await User.updateOne({ _id: req.user._id }, { $set: atualizacao });
    }
    res.json({ catalogo, mensagem: 'Catálogo atualizado!' });
  } catch (erro) { next(erro); }
};

export const excluirCatalogo = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ erro: 'Catálogo não encontrado.' });
    const catalogo = await Catalog.findOne({ _id: req.params.id, dono: req.user._id });
    if (!catalogo) return res.status(404).json({ erro: 'Catálogo não encontrado.' });
    if (catalogo.padrao) return res.status(409).json({ erro: 'O catálogo principal não pode ser excluído.' });
    const completo = await Catalog.findById(catalogo._id).select('+capaId');
    await catalogo.deleteOne();
    await apagarImagem({ id: completo?.capaId, url: completo?.capaUrl });
    res.json({ mensagem: 'Catálogo removido.' });
  } catch (erro) { next(erro); }
};

export const atualizarCapa = async (req, res, next) => {
  let nova;
  try {
    if (!req.file) return res.status(400).json({ erro: 'Escolha uma imagem para a capa.' });
    const catalogo = await Catalog.findOne({ _id: req.params.id, dono: req.user._id }).select('+capaId');
    if (!catalogo) return res.status(404).json({ erro: 'Catálogo não encontrado.' });
    nova = await salvarImagem(req.file.buffer, 'capas');
    const anterior = { id: catalogo.capaId, url: catalogo.capaUrl };
    catalogo.capaUrl = nova.url; catalogo.capaId = nova.id; await catalogo.save();
    if (catalogo.padrao) {
      await User.updateOne(
        { _id: req.user._id },
        { $set: { 'loja.capaUrl': nova.url, 'loja.capaId': nova.id } }
      );
    }
    await apagarImagem(anterior);
    res.json({ catalogo, mensagem: 'Capa atualizada!' });
  } catch (erro) { if (nova) await apagarImagem(nova); next(erro); }
};

export const removerCapa = async (req, res, next) => {
  try {
    const catalogo = await Catalog.findOne({ _id: req.params.id, dono: req.user._id }).select('+capaId');
    if (!catalogo) return res.status(404).json({ erro: 'Catálogo não encontrado.' });
    const anterior = { id: catalogo.capaId, url: catalogo.capaUrl };
    catalogo.capaUrl = ''; catalogo.capaId = ''; await catalogo.save();
    if (catalogo.padrao) {
      await User.updateOne(
        { _id: req.user._id },
        { $set: { 'loja.capaUrl': '', 'loja.capaId': '' } }
      );
    }
    await apagarImagem(anterior);
    res.json({ catalogo, mensagem: 'Capa removida.' });
  } catch (erro) { next(erro); }
};
