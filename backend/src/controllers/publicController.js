import User from '../models/User.js';
import Product from '../models/Product.js';
import { montarMetaTags, imagemDoCatalogo } from '../utils/metaCatalogo.js';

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
    })
      .select('nome legenda fotoUrl precoVenda categoria') // <- so estes campos saem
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
      produtos,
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
