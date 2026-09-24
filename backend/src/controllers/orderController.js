import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Sale from '../models/Sale.js';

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
    if (req.query.status && STATUS_VALIDOS.includes(req.query.status)) {
      filtro.status = req.query.status;
    }

    const [pedidos, contagem] = await Promise.all([
      Order.find(filtro).sort('-createdAt').limit(200).lean(),
      Order.aggregate([
        { $match: { dono: new mongoose.Types.ObjectId(dono) } },
        { $group: { _id: '$status', total: { $sum: 1 } } },
      ]),
    ]);

    const porStatus = { novo: 0, atendido: 0, convertido: 0, cancelado: 0 };
    for (const linha of contagem) if (linha._id in porStatus) porStatus[linha._id] = linha.total;

    res.json({ pedidos, porStatus, total: pedidos.length });
  } catch (erro) {
    next(erro);
  }
};

/**
 * MUDAR O STATUS DE UM PEDIDO
 * PUT /api/pedidos/:id/status   body: { status, vendaId? }
 * "convertido" aceita o id da venda gerada, para ligar pedido ↔ venda.
 */
export const atualizarStatusPedido = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ erro: 'Pedido inválido.' });
    }
    const { status, vendaId } = req.body;
    if (!STATUS_VALIDOS.includes(status)) {
      return res.status(400).json({ erro: 'Situação de pedido inválida.' });
    }

    const pedido = await Order.findOne({ _id: req.params.id, dono: req.user._id });
    if (!pedido) return res.status(404).json({ erro: 'Pedido não encontrado.' });

    if (status === 'convertido') {
      if (!mongoose.isValidObjectId(vendaId)) {
        return res.status(400).json({ erro: 'Informe a venda gerada para converter o pedido.' });
      }
      const venda = await Sale.findOne({ _id: vendaId, dono: req.user._id }).select('_id').lean();
      if (!venda) return res.status(404).json({ erro: 'Venda não encontrada.' });
      pedido.venda = venda._id;
    } else {
      pedido.venda = null;
    }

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
