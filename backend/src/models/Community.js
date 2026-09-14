import mongoose from 'mongoose';

/**
 * COMUNIDADE — grupos de WhatsApp em dois níveis (C2):
 * - parceiro = null  -> grupo OFICIAL do Stokais (admin cadastra, todos veem).
 * - parceiro = <id>  -> grupo de um Parceiro (só quem foi indicado por ele vê).
 */
const communitySchema = new mongoose.Schema(
  {
    // Dono do grupo: null = oficial do Stokais; senão, o Parceiro.
    parceiro: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },

    titulo: { type: String, required: true, trim: true },
    descricao: { type: String, default: '', trim: true },
    link: { type: String, required: true, trim: true },
    tipo: {
      type: String,
      enum: ['ofertas', 'networking', 'dicas', 'suporte', 'outro'],
      default: 'outro',
    },
    icone: { type: String, default: '💬' },
    ordem: { type: Number, default: 0 },
    ativo: { type: Boolean, default: true },

    // Marca registros criados pelo script de demonstração (npm run demo).
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('Community', communitySchema);
