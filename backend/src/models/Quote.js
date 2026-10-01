import mongoose from 'mongoose';

const itemDocumentoSchema = new mongoose.Schema({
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

const quoteSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  numero: { type: Number, required: true },
  cliente: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
  nomeCliente: { type: String, required: true, trim: true, maxlength: 120 },
  itens: { type: [itemDocumentoSchema], required: true },
  subtotal: { type: Number, required: true, min: 0 },
  desconto: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['rascunho', 'enviado', 'aprovado', 'recusado', 'expirado', 'convertido'], default: 'rascunho', index: true },
  validade: { type: Date, default: null },
  equipamento: { type: String, default: '', trim: true, maxlength: 200 },
  observacao: { type: String, default: '', trim: true, maxlength: 1000 },
  ordemServico: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceOrder', default: null },
  linkPublicoAtivo: { type: Boolean, default: true },
  linkVersao: { type: Number, default: 1, min: 1, select: false },
  respondidoEm: { type: Date, default: null },
}, { timestamps: true });

quoteSchema.index({ dono: 1, numero: 1 }, { unique: true });
quoteSchema.index({ dono: 1, createdAt: -1 });

export default mongoose.model('Quote', quoteSchema);
