import mongoose from 'mongoose';

const supplierSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  nome: { type: String, required: [true, 'Informe o nome do fornecedor.'], trim: true, maxlength: 100 },
  nomeNormalizado: { type: String, required: true, trim: true },
  contato: { type: String, default: '', trim: true, maxlength: 100 },
  whatsapp: { type: String, default: '', trim: true, maxlength: 30 },
  email: { type: String, default: '', trim: true, maxlength: 160 },
  observacoes: { type: String, default: '', trim: true, maxlength: 800 },
  ativo: { type: Boolean, default: true },
}, { timestamps: true });

supplierSchema.index({ dono: 1, nomeNormalizado: 1 }, { unique: true });

export default mongoose.model('Supplier', supplierSchema);
