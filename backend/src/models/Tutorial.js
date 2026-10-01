import mongoose from 'mongoose';

/** Categorias fixas dos tutoriais (validadas na criação/edição). */
export const CATEGORIAS_TUTORIAL = [
  'primeiros-passos',
  'produtos-estoque',
  'vendas',
  'financeiro',
  'catalogo-marketing',
  'seguranca',
];

/**
 * TUTORIAL — conteúdo de ajuda administrado pelo painel (somente admin escreve).
 * Conteúdo em Markdown. Vídeo/imagem opcionais.
 */
const tutorialSchema = new mongoose.Schema(
  {
    titulo: { type: String, required: [true, 'Informe o título.'], trim: true, maxlength: 160 },
    resumo: { type: String, required: [true, 'Informe o resumo.'], trim: true, maxlength: 400 },
    conteudo: { type: String, required: [true, 'Informe o conteúdo.'] },
    categoria: { type: String, enum: CATEGORIAS_TUTORIAL, required: [true, 'Informe a categoria.'] },
    tempoLeitura: { type: Number, required: true, min: 1 }, // minutos
    videoUrl: { type: String, default: '', trim: true, maxlength: 500 },
    imagemUrl: { type: String, default: '', trim: true, maxlength: 500 },
    publicado: { type: Boolean, default: false, index: true },
    destaque: { type: Boolean, default: false },
    ordem: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Ordenação padrão: destaques primeiro, depois ordem e mais recentes.
tutorialSchema.index({ publicado: 1, destaque: -1, ordem: 1, createdAt: -1 });

export default mongoose.model('Tutorial', tutorialSchema);
