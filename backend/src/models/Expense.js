import mongoose from 'mongoose';
import { CATEGORIAS_GASTO } from '../utils/opcoesVenda.js';

/**
 * FICHA DO GASTO OPERACIONAL
 * Despesas do negócio (mercadoria, embalagem, frete, anúncios...).
 * Servem para calcular o LUCRO LÍQUIDO do mês: lucro das vendas − gastos.
 * Não mexem no lucro por produto, que continua simples (venda − custo).
 */
const expenseSchema = new mongoose.Schema(
  {
    dono: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    descricao: { type: String, required: [true, 'Descreva o gasto'], trim: true },
    valor: { type: Number, required: true, min: 0 },
    categoria: { type: String, enum: CATEGORIAS_GASTO, default: 'Outro' },

    // Data do gasto (separada do createdAt: pode lançar um gasto de outro dia).
    data: { type: Date, default: Date.now, index: true },

    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Consulta mais usada: "meus gastos deste período".
expenseSchema.index({ dono: 1, data: -1 });

export default mongoose.model('Expense', expenseSchema);
