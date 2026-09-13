import mongoose from 'mongoose';

/**
 * COMUNIDADE (funcionalidade 7)
 * Links dos grupos de WhatsApp. O admin cadastra, todos os usuários veem.
 */
const communitySchema = new mongoose.Schema(
  {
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
