import mongoose from 'mongoose';

const catalogSchema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  nome: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, unique: true, index: true, maxlength: 60 },
  descricao: { type: String, default: '', trim: true, maxlength: 1000 },
  mensagemDestaque: { type: String, default: '', trim: true, maxlength: 120 },
  estiloCapa: { type: String, enum: ['essencial', 'ofertas', 'novidades'], default: 'essencial' },
  capaUrl: { type: String, default: '', maxlength: 2048 },
  capaId: { type: String, default: '', select: false },
  corTema: { type: String, default: '#00D4FF', match: /^#[0-9A-Fa-f]{6}$/ },
  ativo: { type: Boolean, default: true, index: true },
  padrao: { type: Boolean, default: false },
  modoProdutos: { type: String, enum: ['todos', 'selecionados'], default: 'todos' },
  produtos: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
}, { timestamps: true });

catalogSchema.index({ dono: 1, createdAt: 1 });
catalogSchema.index({ dono: 1, padrao: 1 });

export default mongoose.model('Catalog', catalogSchema);
