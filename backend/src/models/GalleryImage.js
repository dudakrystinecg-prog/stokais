import mongoose from 'mongoose';

/**
 * GALERIA COMPARTILHADA (funcionalidade 8)
 * Banco de fotos e legendas de marketing que TODOS os usuários podem ver e copiar.
 */
const galleryImageSchema = new mongoose.Schema(
  {
    titulo: { type: String, required: true, trim: true },
    legenda: { type: String, default: '', trim: true }, // texto pronto para copiar
    imagemUrl: { type: String, default: '' },
    imagemId: { type: String, default: '', select: false }, // para apagar a imagem (Cloudinary ou pasta local)
    categoria: { type: String, default: 'Geral', trim: true },
    tags: [{ type: String, trim: true }],

    enviadoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    aprovado: { type: Boolean, default: true },
    copias: { type: Number, default: 0 }, // quantas vezes a legenda foi copiada

    // Marca registros criados pelo script de demonstração (npm run demo).
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('GalleryImage', galleryImageSchema);
