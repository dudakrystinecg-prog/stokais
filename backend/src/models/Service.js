import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  nome: { type: String, required: true, trim: true, maxlength: 120 },
  descricao: { type: String, default: '', trim: true, maxlength: 1000 },
  categoria: { type: String, default: 'Serviços', trim: true, maxlength: 80 },
  preco: { type: Number, required: true, min: 0 },
  custo: { type: Number, default: 0, min: 0 },
  duracaoMinutos: { type: Number, default: 0, min: 0, max: 525600 },
  ativo: { type: Boolean, default: true, index: true },
}, { timestamps: true });

serviceSchema.index({ dono: 1, nome: 1 });

export default mongoose.model('Service', serviceSchema);
