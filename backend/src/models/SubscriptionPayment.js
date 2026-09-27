import mongoose from 'mongoose';

const subscriptionPaymentSchema = new mongoose.Schema({
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  referenciaExterna: { type: String, required: true, unique: true, index: true },
  plano: { type: String, required: true },
  periodo: { type: String, enum: ['mensal', 'trimestral'], required: true },
  meses: { type: Number, required: true, min: 1, max: 12 },
  valor: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['criado', 'pendente', 'aprovado', 'recusado', 'cancelado', 'reembolsado'], default: 'criado' },
  preferenciaId: { type: String, default: '', index: true },
  pagamentoId: { type: String, default: '', sparse: true, index: true },
  aprovadoEm: { type: Date },
  acessoAte: { type: Date },
}, { timestamps: true });

export default mongoose.model('SubscriptionPayment', subscriptionPaymentSchema);
