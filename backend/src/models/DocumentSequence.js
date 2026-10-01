import mongoose from 'mongoose';

const documentSequenceSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  tipo: { type: String, enum: ['orcamento', 'ordem_servico'], required: true },
  valor: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

documentSequenceSchema.index({ dono: 1, tipo: 1 }, { unique: true });

export default mongoose.model('DocumentSequence', documentSequenceSchema);
