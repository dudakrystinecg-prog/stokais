import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  nome: { type: String, required: [true, 'Informe o nome da categoria.'], trim: true, maxlength: 80 },
  nomeNormalizado: { type: String, required: true, trim: true },
  ativo: { type: Boolean, default: true },
}, { timestamps: true });

categorySchema.index({ dono: 1, nomeNormalizado: 1 }, { unique: true });

export default mongoose.model('Category', categorySchema);
