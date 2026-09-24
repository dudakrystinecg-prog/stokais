import mongoose from 'mongoose';

const paymentMethodSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  nome: { type: String, required: [true, 'Informe o nome da forma de pagamento.'], trim: true, maxlength: 80 },
  nomeNormalizado: { type: String, required: true, trim: true },
  taxaPercentual: { type: Number, default: 0, min: 0, max: 100 },
  taxaFixa: { type: Number, default: 0, min: 0 },
  prazoRecebimento: { type: Number, default: 0, min: 0, max: 3650 },
  ativo: { type: Boolean, default: true },
}, { timestamps: true });

paymentMethodSchema.index({ dono: 1, nomeNormalizado: 1 }, { unique: true });

export default mongoose.model('PaymentMethod', paymentMethodSchema);
