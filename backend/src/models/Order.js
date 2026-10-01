import mongoose from 'mongoose';

/**
 * ITEM DO PEDIDO
 * Copia nome e preço no momento do pedido — o histórico sobrevive a
 * mudanças de preço ou à exclusão do produto.
 */
const itemPedidoSchema = new mongoose.Schema({
  produto: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  varianteId: { type: mongoose.Schema.Types.ObjectId, default: null },
  nomeProduto: { type: String, required: true },
  nomeVariante: { type: String, default: '' },
  precoVenda: { type: Number, required: true, min: 0 },
  quantidade: { type: Number, required: true, min: 1 },
  subtotal: { type: Number, required: true, min: 0 },
}, { _id: false });

/**
 * PEDIDO DO CATÁLOGO
 *
 * Quando um cliente finaliza o carrinho no catálogo público, o pedido fica
 * guardado aqui para a loja acompanhar (Novo → Atendido → Convertido em venda).
 * NÃO mexe no estoque nem nas vendas: só vira venda quando a loja confirma.
 */
const orderSchema = new mongoose.Schema(
  {
    dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    catalogo: { type: mongoose.Schema.Types.ObjectId, ref: 'Catalog', default: null, index: true },
    nomeCliente: { type: String, required: true, trim: true, maxlength: 100 },
    itens: { type: [itemPedidoSchema], default: [] },
    total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['novo', 'atendido', 'convertido', 'cancelado'],
      default: 'novo',
      index: true,
    },
    // Preenchido quando o pedido vira uma venda de verdade.
    venda: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
    origem: { type: String, default: 'catalogo', maxlength: 40 },
    observacao: { type: String, default: '', trim: true, maxlength: 500 },
    aceiteTermos: { type: Boolean, default: false },
    aceiteTermosEm: { type: Date, default: null },
    versaoTermos: { type: String, default: '', maxlength: 30 },
  },
  { timestamps: true }
);

// "meus pedidos, mais recentes primeiro" — a consulta da tela de pedidos.
orderSchema.index({ dono: 1, createdAt: -1 });

export default mongoose.model('Order', orderSchema);
