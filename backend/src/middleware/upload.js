import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_UPLOADS = path.join(__dirname, '..', '..', 'uploads');

/** Cria um "armario" de upload para a pasta escolhida (produtos ou galeria). */
const criarStorage = (subpasta) =>
  multer.diskStorage({
    destination: (req, file, cb) => {
      const destino = path.join(RAIZ_UPLOADS, subpasta);
      fs.mkdirSync(destino, { recursive: true });
      cb(null, destino);
    },
    filename: (req, file, cb) => {
      // Nome único para nunca sobrescrever outra foto.
      const unico = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${unico}${path.extname(file.originalname).toLowerCase()}`);
    },
  });

const filtroImagem = (req, file, cb) => {
  const permitidos = /jpeg|jpg|png|webp|gif/;
  const extOk = permitidos.test(path.extname(file.originalname).toLowerCase());
  const tipoOk = permitidos.test(file.mimetype);
  if (extOk && tipoOk) return cb(null, true);
  cb(new Error('Envie apenas imagens (jpg, png, webp ou gif).'));
};

export const uploadProduto = multer({
  storage: criarStorage('produtos'),
  fileFilter: filtroImagem,
  limits: { fileSize: 5 * 1024 * 1024 }, // máximo 5 MB por foto
});

export const uploadGaleria = multer({
  storage: criarStorage('galeria'),
  fileFilter: filtroImagem,
  limits: { fileSize: 5 * 1024 * 1024 },
});
