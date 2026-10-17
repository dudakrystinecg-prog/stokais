import mongoose from 'mongoose';

const itemVendaSchema = new mongoose.Schema({
  tipo: { type: String, enum: ['produto', 'servico', 'avulso'], default: 'produto' },
  produto: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
  servico: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', default: null },
  varianteId: { type: mongoose.Schema.Types.ObjectId, default: null },
  nomeProduto: { type: String, required: true },
  nomeVariante: { type: String, default: '' },
  fotoProduto: { type: String, default: '' },
  categoria: { type: String, default: 'Geral' },
  quantidade: { type: Number, required: true, min: 1 },
  precoCustoUnitario: { type: Number, required: true, min: 0 },
  precoVendaUnitario: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 },
  desconto: { type: Number, default: 0, min: 0 },
  acrescimo: { type: Number, default: 0, min: 0 },
  freteCobrado: { type: Number, default: 0, min: 0 },
  custoFrete: { type: Number, default: 0, min: 0 },
  outrosCustos: { type: Number, default: 0, min: 0 },
  taxaPagamento: { type: Number, default: 0, min: 0 },
  faturamento: { type: Number, required: true },
  custoTotal: { type: Number, required: true },
  lucro: { type: Number, required: true },
}, { _id: false });

const recebimentoSchema = new mongoose.Schema({
  valor: { type: Number, required: true, min: 0.01 },
  data: { type: Date, required: true },
  formaPagamento: { type: String, required: true, maxlength: 80 },
  origem: { type: String, enum: ['venda', 'manual'], default: 'manual' },
}, { _id: true });

const partePagamentoSchema = new mongoose.Schema({
  formaPagamento: { type: String, required: true, maxlength: 80 },
  valor: { type: Number, required: true, min: 0 },
  recebido: { type: Number, required: true, min: 0 },
  vencimento: { type: Date, default: null },
  recebimentos: { type: [recebimentoSchema], default: [] },
}, { _id: true });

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
    varianteId: { type: mongoose.Schema.Types.ObjectId, default: null },
    nomeVariante: { type: String, default: '' },
    itens: { type: [itemVendaSchema], default: [] },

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
    canalVenda: { type: String, default: 'Outro', trim: true, maxlength: 80 },
    formaPagamento: { type: String, default: 'Outro', trim: true, maxlength: 80 },
    modoPagamento: { type: String, enum: ['imediato', 'dividido', 'fiado', 'parcelado'], default: 'imediato' },
    pagamentos: { type: [partePagamentoSchema], default: [] },
    taxaPagamento: { type: Number, default: 0, min: 0 },
    valorRecebido: { type: Number, default: null, min: 0 },
    valorPendente: { type: Number, default: null, min: 0 },

    // Valores já calculados, para o balanço ficar rápido.
    faturamento: { type: Number, required: true }, // venda x quantidade
    custoTotal: { type: Number, required: true },  // custo x quantidade
    lucro: { type: Number, required: true },       // faturamento - custoTotal
    subtotalProdutos: { type: Number, default: 0, min: 0 },
    desconto: { type: Number, default: 0, min: 0 },
    acrescimo: { type: Number, default: 0, min: 0 },
    freteCobrado: { type: Number, default: 0, min: 0 },
    custoFrete: { type: Number, default: 0, min: 0 },
    outrosCustos: { type: Number, default: 0, min: 0 },

    // A data da venda. Fica separada do createdAt porque um dia
    // você pode querer lancar uma venda de ontem que esqueceu de registrar.
    data: { type: Date, default: Date.now, index: true },

    observacao: { type: String, default: '', trim: true },

    // Origem opcional em uma ordem de serviço. A venda continua usando o mesmo
    // fluxo financeiro e os produtos da OS baixam estoque normalmente.
    ordemServico: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceOrder', default: null, index: true },

    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Busca por "minhas vendas dentro deste periodo" - a consulta mais usada.
saleSchema.index({ dono: 1, data: -1 });

export default mongoose.model('Sale', saleSchema);
