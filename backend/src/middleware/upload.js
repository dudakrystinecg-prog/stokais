import multer from 'multer';

/* ==========================================================
   RECEBIMENTO DE FOTOS
   A foto chega e fica na memória só até ser guardada pelo
   módulo de armazenamento (ImageKit ou pasta uploads/).
   Veja src/utils/armazenamento.js.
   ========================================================== */

const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const filtroImagem = (req, file, cb) => {
  if (TIPOS_PERMITIDOS.includes(file.mimetype)) return cb(null, true);
  cb(new Error('Envie apenas imagens (jpg, png, webp ou gif).'));
};

const receberImagem = multer({
  storage: multer.memoryStorage(),
  fileFilter: filtroImagem,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 }, // máximo 5 MB, uma foto por vez
});

export const uploadProduto = receberImagem;
export const uploadGaleria = receberImagem;
export const uploadCapaCatalogo = receberImagem;
export const uploadFotosProduto = multer({
  storage: multer.memoryStorage(), fileFilter: filtroImagem,
  limits: { fileSize: 5 * 1024 * 1024, files: 4 },
});
