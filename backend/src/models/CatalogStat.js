import mongoose from 'mongoose';

/**
 * ESTATÍSTICA DIÁRIA DO CATÁLOGO
 * Uma linha por loja por dia, só com contagens (sem nada pessoal do visitante):
 * quantas vezes o catálogo foi aberto e quantos pedidos foram iniciados.
 */
const catalogStatSchema = new mongoose.Schema(
  {
    dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    dia: { type: String, required: true }, // 'AAAA-MM-DD' (horário de Brasília)
    visitas: { type: Number, default: 0 },
    pedidos: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Uma linha única por loja/dia (e busca rápida por período).
catalogStatSchema.index({ dono: 1, dia: 1 }, { unique: true });

export default mongoose.model('CatalogStat', catalogStatSchema);
