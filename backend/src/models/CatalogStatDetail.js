import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  catalogo: { type: mongoose.Schema.Types.ObjectId, ref: 'Catalog', required: true, index: true },
  dia: { type: String, required: true },
  visitas: { type: Number, default: 0 },
  pedidos: { type: Number, default: 0 },
}, { timestamps: true });

schema.index({ catalogo: 1, dia: 1 }, { unique: true });
schema.index({ dono: 1, dia: 1 });

export default mongoose.model('CatalogStatDetail', schema);
