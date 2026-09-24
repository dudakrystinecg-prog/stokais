import { situacaoCadastro } from '../config/cadastro.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import CatalogStat from '../models/CatalogStat.js';
import Order from '../models/Order.js';
import { montarMetaTags, imagemDoCatalogo } from '../utils/metaCatalogo.js';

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
    const dono = await User.findOne({ slug: req.params.slug });

    if (!dono || !dono.catalogoAtivo) {
      return res.status(404).json({ erro: 'Catálogo não encontrado ou desativado.' });
    }

    const produtos = await Product.find({
      dono: dono._id,
      visivelNoCatalogo: true,
      quantidadeEstoque: { $gt: 0 },
      arquivado: { $ne: true },
    })
      .select('nome legenda fotoUrl fotos.url precoVenda categoria variantes.nome variantes.fotoUrl variantes.precoVenda variantes.quantidadeEstoque')
      .sort('categoria nome')
      .lean(); // "lean" impede que os campos calculados (lucro) sejam anexados

    res.json({
      loja: {
        nome: dono.loja.nome || dono.nome,
        whatsapp: dono.loja.whatsapp,
        telefone: dono.loja.telefone,
        instagram: dono.loja.instagram,
        descricao: dono.loja.descricao,
        corTema: dono.loja.corTema,
        logoUrl: dono.loja.logoUrl,
      },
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
const donoDoCatalogo = async (slug) => {
  const dono = await User.findOne({ slug, catalogoAtivo: true }).select('_id').lean();
  return dono?._id || null;
};

/**
 * REGISTRAR VISITA (Bloco B, item 2)
 * POST /api/publico/catalogo/:slug/visita
 * Só conta. A repetição no mesmo dia é evitada no navegador do cliente.
 */
export const registrarVisita = async (req, res, next) => {
  try {
    const donoId = await donoDoCatalogo(req.params.slug);
    if (!donoId) return res.status(404).json({ erro: 'Catálogo não encontrado.' });

    await CatalogStat.updateOne(
      { dono: donoId, dia: diaBRT() },
      { $inc: { visitas: 1 } },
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
    const donoId = await donoDoCatalogo(req.params.slug);
    if (!donoId) return res.status(404).json({ erro: 'Catálogo não encontrado.' });

    await CatalogStat.updateOne(
      { dono: donoId, dia: diaBRT() },
      { $inc: { pedidos: 1 } },
      { upsert: true }
    );

    // Soma o interesse por produto (no máximo 50 itens, só os desta loja).
    const itens = Array.isArray(req.body.itens) ? req.body.itens.slice(0, 50) : [];
    const ids = itens.map((i) => i.id).filter((id) => /^[a-f0-9]{24}$/i.test(String(id)));
    if (ids.length) {
      await Product.updateMany({ _id: { $in: ids }, dono: donoId }, { $inc: { pedidosCatalogo: 1 } });
    }

    // Guarda o pedido para a loja acompanhar (só quando há nome + itens válidos).
    const nomeCliente = String(req.body.nomeCliente || '').trim().slice(0, 100);
    if (nomeCliente && ids.length) {
      const produtos = await Product.find({ _id: { $in: ids }, dono: donoId })
        .select('nome precoVenda variantes')
        .lean();
      const porId = new Map(produtos.map((produto) => [String(produto._id), produto]));

      const itensPedido = [];
      for (const item of itens) {
        const produto = porId.get(String(item.id));
        if (!produto) continue;
        const qtd = Math.min(100000, Math.max(1, parseInt(item.qtd, 10) || 1));
        let varianteId = null;
        let nomeVariante = '';
        let preco = produto.precoVenda;
        if (item.varianteId && Array.isArray(produto.variantes)) {
          const variante = produto.variantes.find((v) => String(v._id) === String(item.varianteId));
          if (variante) {
            varianteId = variante._id;
            nomeVariante = variante.nome;
            preco = variante.precoVenda ?? produto.precoVenda;
          }
        }
        itensPedido.push({
          produto: produto._id, varianteId, nomeProduto: produto.nome, nomeVariante,
          precoVenda: preco, quantidade: qtd, subtotal: Number((preco * qtd).toFixed(2)),
        });
      }

      if (itensPedido.length) {
        const total = Number(itensPedido.reduce((soma, item) => soma + item.subtotal, 0).toFixed(2));
        await Order.create({ dono: donoId, nomeCliente, itens: itensPedido, total });
      }
    }
    res.json({ ok: true });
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
