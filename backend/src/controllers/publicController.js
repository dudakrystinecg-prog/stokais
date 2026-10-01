import mongoose from 'mongoose';
import { situacaoCadastro } from '../config/cadastro.js';
import Product from '../models/Product.js';
import CatalogStat from '../models/CatalogStat.js';
import CatalogStatDetail from '../models/CatalogStatDetail.js';
import Order from '../models/Order.js';
import { montarMetaTags, imagemDoCatalogo } from '../utils/metaCatalogo.js';
import { montarItensPedido, validarEntradaPedido } from '../utils/pedidoCatalogo.js';
import { resolverCatalogoPublico } from '../utils/catalogoPublico.js';

/** Dia de hoje no horário de Brasília (UTC-3), como 'AAAA-MM-DD'. */
export const diaBRT = (quando = Date.now()) => new Date(quando - 3 * 3600 * 1000).toISOString().slice(0, 10);

/**
 * CATÁLOGO PÚBLICO (funcionalidade 4)
 * GET /api/publico/catalogo/:slug
 *
 * ATENÇÃO: esta rota NÃO exige login e e vista pelos clientes.
 * O ".select()" abaixo escolhe a dedo os campos enviados -
 * precoCusto e lucro NUNCA saem daqui.
 */
export const catalogoPublico = async (req, res, next) => {
  try {
    const contexto = await resolverCatalogoPublico(req.params.slug);
    if (!contexto) {
      return res.status(404).json({ erro: 'Catálogo não encontrado ou desativado.' });
    }
    const { dono, catalogo, loja, filtroProdutos } = contexto;

    const produtos = await Product.find(filtroProdutos)
      .select('nome legenda fotoUrl fotos.url precoVenda categoria variantes.nome variantes.fotoUrl variantes.precoVenda variantes.quantidadeEstoque')
      .sort('categoria nome')
      .lean(); // "lean" impede que os campos calculados (lucro) sejam anexados

    res.json({
      catalogo: catalogo ? { id: catalogo._id, slug: catalogo.slug, padrao: catalogo.padrao } : { id: null, slug: dono.slug, padrao: true },
      loja,
      total: produtos.length,
      produtos: produtos.map((produto) => ({
        _id: produto._id, nome: produto.nome, legenda: produto.legenda,
        fotoUrl: produto.fotoUrl, fotos: (produto.fotos || []).map((foto) => ({ url: foto.url })),
        precoVenda: produto.precoVenda, categoria: produto.categoria,
        variantes: (produto.variantes || [])
          .filter((variante) => variante.quantidadeEstoque > 0)
          .map((variante) => ({ _id: variante._id, nome: variante.nome, fotoUrl: variante.fotoUrl,
            precoVenda: variante.precoVenda, quantidadeEstoque: variante.quantidadeEstoque })),
      })),
    });
  } catch (erro) {
    next(erro);
  }
};

/**
 * META TAGS DO CATÁLOGO (pré-visualização no WhatsApp)
 * GET /api/publico/catalogo/:slug/meta
 * Devolve o bloco de <meta> pronto. Usado pelo servidor do frontend
 * para inserir no HTML antes de entregar a página.
 */
export const metaTagsCatalogo = async (req, res, next) => {
  try {
    const tags = await montarMetaTags(req.params.slug);
    if (!tags) return res.status(404).type('text/plain').send('');
    res.set('Cache-Control', 'public, max-age=300').type('text/html; charset=utf-8').send(tags);
  } catch (erro) {
    next(erro);
  }
};

/**
 * IMAGEM DE PRÉVIA DO LINK
 * GET /api/publico/catalogo/:slug/og.jpg
 * JPEG 1200x630, abaixo de 300 KB, com a foto do produto mais vendido.
 */
export const imagemPreviaCatalogo = async (req, res, next) => {
  try {
    const imagem = await imagemDoCatalogo(req.params.slug);
    if (!imagem) return res.status(404).end();
    res
      .set('Content-Type', 'image/jpeg')
      .set('Content-Length', String(imagem.length))
      .set('Cache-Control', 'public, max-age=86400')
      .send(imagem);
  } catch (erro) {
    next(erro);
  }
};

/** Acha o dono do catálogo pelo slug (loja ativa). Devolve o id ou null. */
const contextoDoCatalogo = (slug) => resolverCatalogoPublico(slug);

/**
 * REGISTRAR VISITA (Bloco B, item 2)
 * POST /api/publico/catalogo/:slug/visita
 * Só conta. A repetição no mesmo dia é evitada no navegador do cliente.
 */
export const registrarVisita = async (req, res, next) => {
  try {
    const contexto = await contextoDoCatalogo(req.params.slug);
    if (!contexto) return res.status(404).json({ erro: 'Catálogo não encontrado.' });
    const donoId = contexto.dono._id;

    await CatalogStat.updateOne(
      { dono: donoId, dia: diaBRT() },
      { $inc: { visitas: 1 } },
      { upsert: true }
    );
    if (contexto.catalogo) await CatalogStatDetail.updateOne(
      { catalogo: contexto.catalogo._id, dia: diaBRT() },
      { $setOnInsert: { dono: donoId }, $inc: { visitas: 1 } },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch (erro) {
    next(erro);
  }
};

/**
 * REGISTRAR PEDIDO INICIADO
 * POST /api/publico/catalogo/:slug/pedido   body: { itens: [{ id, qtd }] }
 * Conta o pedido e soma o interesse em cada produto (para "mais pedidos").
 */
export const registrarPedido = async (req, res, next) => {
  try {
    const contexto = await contextoDoCatalogo(req.params.slug);
    if (!contexto) return res.status(404).json({ erro: 'Catálogo não encontrado.' });
    const donoId = contexto.dono._id;

    if (req.body.aceiteTermos !== true) {
      const falha = new Error('Confirme as condições do pedido antes de continuar.');
      falha.status = 400;
      throw falha;
    }

    const { nomeCliente, itens, ids } = validarEntradaPedido(req.body);
    const sessao = await mongoose.startSession();
    let pedido;
    try {
      await sessao.withTransaction(async () => {
        const filtroPedido = { ...contexto.filtroProdutos };
        const selecaoCatalogo = filtroPedido._id;
        delete filtroPedido._id;
        filtroPedido.$and = [{ _id: { $in: ids } }, ...(selecaoCatalogo ? [{ _id: selecaoCatalogo }] : [])];
        const produtos = await Product.find(filtroPedido)
          .select('nome precoVenda quantidadeEstoque variantes').session(sessao).lean();
        const itensPedido = montarItensPedido(itens, produtos);
        const total = Number(itensPedido.reduce((soma, item) => soma + item.subtotal, 0).toFixed(2));
        [pedido] = await Order.create([{
          dono: donoId, catalogo: contexto.catalogo?._id || null, nomeCliente, itens: itensPedido, total,
          aceiteTermos: true, aceiteTermosEm: new Date(), versaoTermos: 'catalogo-v1',
        }], { session: sessao });
        await CatalogStat.updateOne(
          { dono: donoId, dia: diaBRT() }, { $inc: { pedidos: 1 } }, { upsert: true, session: sessao }
        );
        if (contexto.catalogo) await CatalogStatDetail.updateOne(
          { catalogo: contexto.catalogo._id, dia: diaBRT() },
          { $setOnInsert: { dono: donoId }, $inc: { pedidos: 1 } },
          { upsert: true, session: sessao }
        );
        await Product.updateMany(
          { _id: { $in: ids }, dono: donoId }, { $inc: { pedidosCatalogo: 1 } }, { session: sessao }
        );
      });
    } finally {
      await sessao.endSession();
    }
    res.status(201).json({ ok: true, pedidoId: pedido._id });
  } catch (erro) {
    next(erro);
  }
};

/**
 * GET /api/publico/cadastro
 * Diz à tela de cadastro se precisa pedir o código de convite.
 * Nunca devolve o código em si.
 */
export const situacaoDoCadastro = (req, res) => {
  res.json({ situacao: situacaoCadastro() });
};
