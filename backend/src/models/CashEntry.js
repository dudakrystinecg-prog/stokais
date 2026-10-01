import mongoose from 'mongoose';

/**
 * LANÇAMENTO MANUAL DE CAIXA
 *
 * Todo CashEntry é um ajuste manual do caixa (entrada ou saída) feito pela
 * pessoa. Não representa venda, gasto operacional (Expense) nem compra de
 * estoque — esses já entram no caixa/lucro por seus próprios fluxos.
 *
 * `impactaLucro` só afeta o resultado quando a preferência do usuário
 * (incluirLancamentosManuaisNoLucro) estiver ativada.
 */
const cashEntrySchema = new mongoose.Schema(
  {
    dono: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tipo: { type: String, enum: ['entrada', 'saida'], required: true },
    valor: { type: Number, required: true, min: 0.01 },
    data: { type: Date, required: true, index: true },
    descricao: { type: String, required: [true, 'Informe a descrição.'], trim: true, maxlength: 200 },
    categoria: { type: String, trim: true, maxlength: 80, default: 'Outro' },
    formaPagamento: { type: String, trim: true, maxlength: 80, default: '' },
    impactaLucro: { type: Boolean, default: false },
  },
  { timestamps: true }
);

cashEntrySchema.index({ dono: 1, data: -1 });

export default mongoose.model('CashEntry', cashEntrySchema);
