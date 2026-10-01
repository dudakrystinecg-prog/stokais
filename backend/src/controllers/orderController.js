import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Catalog from '../models/Catalog.js';

const STATUS_VALIDOS = ['novo', 'atendido', 'convertido', 'cancelado'];

/**
 * LISTA DE PEDIDOS DO CATÁLOGO
 * GET /api/pedidos?status=
 * Devolve os pedidos (mais recentes primeiro) e a contagem por status,
 * para a tela mostrar filtros e o aviso de "novos".
 */
export const listarPedidos = async (req, res, next) => {
  try {
    const dono = req.user._id;
    const filtro = { dono };
    const filtroContagem = { dono: new mongoose.Types.ObjectId(dono) };
    if (req.query.status && STATUS_VALIDOS.includes(req.query.status)) {
      filtro.status = req.query.status;
    }
    const catalogoId = String(req.query.catalogoId || '').trim();
    if (catalogoId) {
      if (catalogoId === 'legado') {
        filtro.catalogo = null;
        filtroContagem.catalogo = null;
      } else {
        if (!mongoose.isValidObjectId(catalogoId)) {
          return res.status(400).json({ erro: 'Catálogo inválido.' });
        }
        const pertenceAoUsuario = await Catalog.exists({ _id: catalogoId, dono });
        if (!pertenceAoUsuario) return res.status(404).json({ erro: 'Catálogo não encontrado.' });
        filtro.catalogo = new mongoose.Types.ObjectId(catalogoId);
        filtroContagem.catalogo = new mongoose.Types.ObjectId(catalogoId);
      }
    }

    const [pedidos, contagem, catalogos] = await Promise.all([
      Order.find(filtro).sort('-createdAt').limit(200).lean(),
      Order.aggregate([
        { $match: filtroContagem },
        { $group: { _id: '$status', total: { $sum: 1 } } },
      ]),
      Catalog.find({ dono }).select('nome slug padrao').lean(),
    ]);

    const porId = new Map(catalogos.map((catalogo) => [String(catalogo._id), catalogo]));
    const pedidosComCatalogo = pedidos.map((pedido) => {
      const catalogo = pedido.catalogo ? porId.get(String(pedido.catalogo)) : null;
      const catalogoInfo = catalogo
        ? { id: catalogo._id, nome: catalogo.nome, slug: catalogo.slug, padrao: catalogo.padrao }
        : pedido.catalogo
          ? { id: pedido.catalogo, nome: 'Catálogo removido', slug: '', padrao: false, removido: true }
          : { id: null, nome: 'Catálogo principal (legado)', slug: '', padrao: true, legado: true };
      return {
        ...pedido,
        catalogoInfo,
      };
    });

    const porStatus = { novo: 0, atendido: 0, convertido: 0, cancelado: 0 };
    for (const linha of contagem) if (linha._id in porStatus) porStatus[linha._id] = linha.total;

    res.json({ pedidos: pedidosComCatalogo, porStatus, total: pedidosComCatalogo.length });
  } catch (erro) {
    next(erro);
  }
};

/**
 * MUDAR O STATUS DE UM PEDIDO
 * PUT /api/pedidos/:id/status   body: { status }
 * A conversão acontece exclusivamente junto da criação da venda, na mesma transação.
 */
export const atualizarStatusPedido = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ erro: 'Pedido inválido.' });
    }
    const { status } = req.body;
    if (!STATUS_VALIDOS.includes(status)) {
      return res.status(400).json({ erro: 'Situação de pedido inválida.' });
    }
    if (status === 'convertido') {
      return res.status(400).json({ erro: 'Converta o pedido pela tela de nova venda.' });
    }

    const pedido = await Order.findOne({ _id: req.params.id, dono: req.user._id });
    if (!pedido) return res.status(404).json({ erro: 'Pedido não encontrado.' });
    if (pedido.status === 'convertido') {
      return res.status(409).json({ erro: 'Um pedido convertido não pode voltar para outro estado.' });
    }

    pedido.venda = null;
    pedido.status = status;
    await pedido.save();
    res.json({ pedido, mensagem: 'Pedido atualizado!' });
  } catch (erro) {
    next(erro);
  }
};

/**
 * EXCLUIR UM PEDIDO
 * DELETE /api/pedidos/:id
 */
export const excluirPedido = async (req, res, next) => {
  try {
    const pedido = await Order.findOneAndDelete({ _id: req.params.id, dono: req.user._id });
    if (!pedido) return res.status(404).json({ erro: 'Pedido não encontrado.' });
    res.json({ mensagem: 'Pedido removido.' });
  } catch (erro) {
    next(erro);
  }
};
