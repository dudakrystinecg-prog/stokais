import mongoose from 'mongoose';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';

/**
 * FICHA DA VENDA
 *
 * Cada vez que você clica em "Vender", nasce uma linha destas.
 * E o que permite saber "quanto vendi em setembro" ou "quanto lucrei ontem".
 *
 * IMPORTANTE: os preços são COPIADOS para ca no momento da venda.
 * Se mês que vem você aumentar o preço do batom, o histórico de hoje
 * continua mostrando o valor certo daquele dia.
 */
const saleSchema = new mongoose.Schema(
  {
    dono: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    produto: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },

    // Cliente da venda (opcional). O nome é copiado para o histórico sobreviver à exclusão.
    cliente: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null, index: true },
    nomeCliente: { type: String, default: '' },

    // Copia do produto no momento da venda (sobrevive a edicoes e exclusoes).
    nomeProduto: { type: String, required: true },
    fotoProduto: { type: String, default: '' },
    categoria: { type: String, default: 'Geral' },

    quantidade: { type: Number, required: true, min: 1 },
    precoCustoUnitario: { type: Number, required: true, min: 0 },
    precoVendaUnitario: { type: Number, required: true, min: 0 },

    // Como e por onde a venda aconteceu (alimenta os relatórios do Bloco A).
    canalVenda: { type: String, enum: CANAIS_VENDA, default: 'Outro' },
    formaPagamento: { type: String, enum: FORMAS_PAGAMENTO, default: 'Outro' },

    // Valores já calculados, para o balanço ficar rápido.
    faturamento: { type: Number, required: true }, // venda x quantidade
    custoTotal: { type: Number, required: true },  // custo x quantidade
    lucro: { type: Number, required: true },       // faturamento - custoTotal

    // A data da venda. Fica separada do createdAt porque um dia
    // você pode querer lancar uma venda de ontem que esqueceu de registrar.
    data: { type: Date, default: Date.now, index: true },

    observacao: { type: String, default: '', trim: true },

    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Busca por "minhas vendas dentro deste periodo" - a consulta mais usada.
saleSchema.index({ dono: 1, data: -1 });

export default mongoose.model('Sale', saleSchema);
