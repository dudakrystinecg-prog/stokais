import mongoose from 'mongoose';

const salesChannelSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  nome: { type: String, required: [true, 'Informe o nome do canal.'], trim: true, maxlength: 80 },
  nomeNormalizado: { type: String, required: true, trim: true },
  tipo: { type: String, enum: ['online', 'fisico', 'outro'], default: 'outro' },
  ativo: { type: Boolean, default: true },
}, { timestamps: true });

salesChannelSchema.index({ dono: 1, nomeNormalizado: 1 }, { unique: true });

export default mongoose.model('SalesChannel', salesChannelSchema);
