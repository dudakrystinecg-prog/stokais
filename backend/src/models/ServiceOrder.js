import mongoose from 'mongoose';

const itemOrdemSchema = new mongoose.Schema({
  tipo: { type: String, enum: ['produto', 'servico', 'avulso'], required: true },
  produto: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
  servico: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', default: null },
  varianteId: { type: mongoose.Schema.Types.ObjectId, default: null },
  descricao: { type: String, required: true, trim: true, maxlength: 200 },
  quantidade: { type: Number, required: true, min: 1 },
  precoUnitario: { type: Number, required: true, min: 0 },
  custoUnitario: { type: Number, default: 0, min: 0 },
  subtotal: { type: Number, required: true, min: 0 },
}, { _id: true });

const serviceOrderSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  numero: { type: Number, required: true },
  orcamento: { type: mongoose.Schema.Types.ObjectId, ref: 'Quote', default: null },
  cliente: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
  nomeCliente: { type: String, required: true, trim: true, maxlength: 120 },
  itens: { type: [itemOrdemSchema], required: true },
  subtotal: { type: Number, required: true, min: 0 },
  desconto: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 },
  equipamento: { type: String, default: '', trim: true, maxlength: 200 },
  defeito: { type: String, default: '', trim: true, maxlength: 1000 },
  diagnostico: { type: String, default: '', trim: true, maxlength: 1000 },
  observacao: { type: String, default: '', trim: true, maxlength: 1000 },
  status: { type: String, enum: ['aguardando', 'em_andamento', 'concluida', 'cancelada'], default: 'aguardando', index: true },
  iniciadaEm: { type: Date, default: null },
  concluidaEm: { type: Date, default: null },
  venda: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
}, { timestamps: true });

serviceOrderSchema.index({ dono: 1, numero: 1 }, { unique: true });
serviceOrderSchema.index({ dono: 1, createdAt: -1 });

export default mongoose.model('ServiceOrder', serviceOrderSchema);
