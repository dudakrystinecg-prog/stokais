import mongoose from 'mongoose';

const varianteSchema = new mongoose.Schema({
  nome: { type: String, required: true, trim: true, maxlength: 100 },
  sku: { type: String, default: '', trim: true, uppercase: true, maxlength: 60 },
  codigoBarras: { type: String, default: '', trim: true, maxlength: 80 },
  fotoUrl: { type: String, default: '' },
  precoCusto: { type: Number, required: true, min: 0 },
  precoVenda: { type: Number, required: true, min: 0 },
  quantidadeEstoque: { type: Number, default: 0, min: 0 },
  quantidadeVendida: { type: Number, default: 0, min: 0 },
}, { _id: true });

/**
 * FICHA DO PRODUTO (funcionalidade 2)
 * Cada produto pertence a UM usuário (campo "dono").
 */
const productSchema = new mongoose.Schema(
  {
    dono: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true, // deixa a busca por dono mais rápida
    },

    nome: { type: String, required: [true, 'O nome do produto é obrigatório'], trim: true },
    legenda: { type: String, default: '', trim: true }, // descrição / texto de marketing
    sku: { type: String, default: '', trim: true, uppercase: true, maxlength: 60 },
    codigoBarras: { type: String, default: '', trim: true, maxlength: 80 },
    marca: { type: String, default: '', trim: true, maxlength: 80 },
    fotoUrl: { type: String, default: '' },
    fotoId: { type: String, default: '', select: false }, // imagekit:<fileId> ou local:<caminho>
    fotos: { type: [{ url: { type: String, required: true }, arquivoId: { type: String, required: true } }], default: [] },
    variantes: { type: [varianteSchema], default: [] },

    precoCusto: { type: Number, required: true, min: 0, default: 0 },   // SIGILOSO
    precoVenda: { type: Number, required: true, min: 0, default: 0 },   // público
    quantidadeEstoque: { type: Number, default: 0, min: 0 },
    estoqueMinimo: { type: Number, default: 5, min: 0 },
    quantidadeVendida: { type: Number, default: 0, min: 0 },
    unidade: { type: String, default: 'un', trim: true, maxlength: 20 },
    localizacao: { type: String, default: '', trim: true, maxlength: 100 },

    categoria: { type: String, default: 'Geral', trim: true },
    fornecedor: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null, index: true },
    nomeFornecedor: { type: String, default: '', trim: true, maxlength: 100 },
    visivelNoCatalogo: { type: Boolean, default: true },
    arquivado: { type: Boolean, default: false, index: true },

    // Quantas vezes o produto entrou num pedido feito pelo catálogo (Bloco B, item 2).
    pedidosCatalogo: { type: Number, default: 0 },

    // Marca registros criados pelo script de demonstração (npm run demo).
    demo: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// CAMPOS CALCULADOS - não ficam salvos no banco, são calculados na hora.
productSchema.index(
  { dono: 1, sku: 1 },
  { unique: true, partialFilterExpression: { sku: { $gt: '' } } }
);
productSchema.index(
  { dono: 1, codigoBarras: 1 },
  { unique: true, partialFilterExpression: { codigoBarras: { $gt: '' } } }
);

// O saldo e o preço de referência nunca podem divergir das variações.
productSchema.pre('save', function () {
  if (!this.variantes?.length) return;
  this.quantidadeEstoque = this.variantes.reduce((total, item) => total + item.quantidadeEstoque, 0);
  const disponiveis = this.variantes.filter((item) => item.quantidadeEstoque > 0);
  const menorPreco = [...(disponiveis.length ? disponiveis : this.variantes)].sort((a, b) => a.precoVenda - b.precoVenda)[0];
  this.precoVenda = menorPreco.precoVenda;
  this.precoCusto = menorPreco.precoCusto;
});

productSchema.virtual('lucroUnitario').get(function () {
  return this.precoVenda - this.precoCusto;
});

productSchema.virtual('lucroTotalPotencial').get(function () {
  return (this.precoVenda - this.precoCusto) * this.quantidadeEstoque;
});

productSchema.virtual('lucroRealizado').get(function () {
  return (this.precoVenda - this.precoCusto) * this.quantidadeVendida;
});

productSchema.virtual('margemPercentual').get(function () {
  if (!this.precoVenda) return 0;
  return Number((((this.precoVenda - this.precoCusto) / this.precoVenda) * 100).toFixed(1));
});

export default mongoose.model('Product', productSchema);
