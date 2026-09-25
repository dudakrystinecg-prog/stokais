import mongoose from 'mongoose';

const stockMovementSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  produto: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  varianteId: { type: mongoose.Schema.Types.ObjectId, default: null },
  nomeVariante: { type: String, default: '' },
  tipo: { type: String, enum: ['entrada', 'saida', 'ajuste', 'venda', 'estorno'], required: true },
  quantidade: { type: Number, required: true },
  saldoAnterior: { type: Number, required: true, min: 0 },
  saldoAtual: { type: Number, required: true, min: 0 },
  motivo: { type: String, default: '', trim: true, maxlength: 300 },
  venda: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
  compra: { type: mongoose.Schema.Types.ObjectId, ref: 'StockPurchase', default: null },
  custoUnitario: { type: Number, default: null, min: 0 },
  data: { type: Date, default: Date.now, index: true },
}, { timestamps: true });

stockMovementSchema.index({ dono: 1, produto: 1, data: -1 });

export default mongoose.model('StockMovement', stockMovementSchema);
