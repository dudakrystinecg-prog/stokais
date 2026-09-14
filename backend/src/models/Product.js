import mongoose from 'mongoose';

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
    fotoUrl: { type: String, default: '' },
    fotoId: { type: String, default: '', select: false }, // para apagar a foto (Cloudinary ou pasta local)

    precoCusto: { type: Number, required: true, min: 0, default: 0 },   // SIGILOSO
    precoVenda: { type: Number, required: true, min: 0, default: 0 },   // público
    quantidadeEstoque: { type: Number, default: 0, min: 0 },
    quantidadeVendida: { type: Number, default: 0, min: 0 },

    categoria: { type: String, default: 'Geral', trim: true },
    visivelNoCatalogo: { type: Boolean, default: true },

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
