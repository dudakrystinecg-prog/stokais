import mongoose from 'mongoose';

const itemCompraSchema = new mongoose.Schema({
  produto: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  varianteId: { type: mongoose.Schema.Types.ObjectId, default: null },
  nomeProduto: { type: String, required: true },
  nomeVariante: { type: String, default: '' },
  quantidade: { type: Number, required: true, min: 1 },
  custoUnitario: { type: Number, required: true, min: 0 },
  custoAnterior: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 },
}, { _id: false });

const pagamentoCompraSchema = new mongoose.Schema({
  valor: { type: Number, required: true, min: 0.01 },
  data: { type: Date, required: true },
  formaPagamento: { type: String, required: true, trim: true, maxlength: 80 },
}, { _id: true });

const stockPurchaseSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  fornecedor: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
  nomeFornecedor: { type: String, default: '', trim: true, maxlength: 100 },
  itens: { type: [itemCompraSchema], required: true },
  total: { type: Number, required: true, min: 0 },
  valorPago: { type: Number, default: 0, min: 0 },
  valorPendente: { type: Number, required: true, min: 0 },
  pagamentos: { type: [pagamentoCompraSchema], default: [] },
  vencimento: { type: Date, default: null },
  data: { type: Date, default: Date.now, index: true },
  observacao: { type: String, default: '', trim: true, maxlength: 500 },
  status: { type: String, enum: ['aberta', 'paga', 'cancelada'], default: 'aberta', index: true },
}, { timestamps: true });

stockPurchaseSchema.index({ dono: 1, data: -1 });
stockPurchaseSchema.index({ dono: 1, status: 1, vencimento: 1 });

export default mongoose.model('StockPurchase', stockPurchaseSchema);
