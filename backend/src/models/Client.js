import mongoose from 'mongoose';

/**
 * FICHA DO CLIENTE
 * Cada cliente pertence a UM usuário (a revendedora).
 * Nome é o único obrigatório; o resto é opcional.
 */
const clientSchema = new mongoose.Schema(
  {
    dono: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    nome: { type: String, required: [true, 'O nome do cliente é obrigatório'], trim: true },
    whatsapp: { type: String, default: '', trim: true },
    endereco: { type: String, default: '', trim: true },
    observacoes: { type: String, default: '', trim: true },

    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Busca rápida dos clientes de um usuário, em ordem alfabética.
clientSchema.index({ dono: 1, nome: 1 });

export default mongoose.model('Client', clientSchema);
