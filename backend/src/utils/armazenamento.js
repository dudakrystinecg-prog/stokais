import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import ImageKit, { toFile } from '@imagekit/nodejs';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PASTA_UPLOADS = path.join(__dirname, '..', '..', 'uploads');

const IMAGEKIT_ID = (process.env.IMAGEKIT_ID || '').trim();
const IMAGEKIT_PRIVATE_KEY = (process.env.IMAGEKIT_PRIVATE_KEY || '').trim();
const IMAGEKIT_URL_ENDPOINT = (process.env.IMAGEKIT_URL_ENDPOINT || (IMAGEKIT_ID ? `https://ik.imagekit.io/${IMAGEKIT_ID}` : '')).replace(/\/$/, '');
const PASTA_NUVEM = `/${(process.env.IMAGEKIT_PASTA || 'stokais').replace(/^\/+|\/+$/g, '')}`;
const LADO_MAXIMO = 1600;
const LADO_PRODUTO = 1200;
const PIXELS_MAXIMOS_ORIGINAL = 36_000_000;

export const usaNuvem = () => Boolean(IMAGEKIT_PRIVATE_KEY && IMAGEKIT_URL_ENDPOINT);
const imagekit = usaNuvem() ? new ImageKit({ privateKey: IMAGEKIT_PRIVATE_KEY }) : null;

export const descricaoDoArmazenamento = () =>
  usaNuvem() ? `ImageKit (${IMAGEKIT_URL_ENDPOINT})` : 'pasta uploads/ no computador';

const FORMATOS = new Set(['jpeg', 'png', 'webp', 'gif']);

const conferirImagem = async (conteudo) => {
  const erroFormato = Object.assign(new Error('Arquivo invalido. Envie uma foto jpg, png, webp ou gif.'), { status: 400 });
  const info = await sharp(conteudo).metadata().catch(() => null);
  if (!info || !FORMATOS.has(info.format)) throw erroFormato;
  if (info.width * info.height > PIXELS_MAXIMOS_ORIGINAL) {
    throw Object.assign(new Error('A imagem tem resolucao grande demais. Escolha outra foto ou atualize a pagina para o app reduzi-la automaticamente.'), { status: 400 });
  }
  return info;
};

const otimizarImagem = async (conteudo, pasta) => {
  await conferirImagem(conteudo);
  const imagem = sharp(conteudo, { limitInputPixels: PIXELS_MAXIMOS_ORIGINAL, sequentialRead: true }).rotate();

  if (pasta === 'produtos') {
    return imagem
      .resize(LADO_PRODUTO, LADO_PRODUTO, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82, effort: 4, smartSubsample: true })
      .toBuffer();
  }

  return imagem
    .resize(LADO_MAXIMO, LADO_MAXIMO, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, effort: 4, smartSubsample: true })
    .toBuffer();
};

const urlDeEntrega = (urlOriginal, pasta) => {
  if (pasta !== 'produtos') return `${urlOriginal}?tr=w-${LADO_MAXIMO},c-at_max,q-auto,f-auto`;
  return `${urlOriginal}?tr=w-${LADO_PRODUTO},h-${LADO_PRODUTO},c-maintain_ratio,fo-center,q-auto,f-auto`;
};

export const salvarImagem = async (conteudo, pasta) => {
  if (!['produtos', 'galeria', 'capas'].includes(pasta)) throw new Error(`Pasta de imagem invalida: ${pasta}`);
  const otimizada = await otimizarImagem(conteudo, pasta);
  const nome = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.webp`;

  if (usaNuvem()) {
    const resultado = await imagekit.files.upload({
      file: await toFile(otimizada, nome),
      fileName: nome,
      folder: `${PASTA_NUVEM}/${pasta}`,
      useUniqueFileName: true,
    });
    return { url: urlDeEntrega(resultado.url, pasta), id: `imagekit:webp:${resultado.fileId}` };
  }

  const destino = path.join(PASTA_UPLOADS, pasta);
  await fs.promises.mkdir(destino, { recursive: true });
  await fs.promises.writeFile(path.join(destino, nome), otimizada);
  return { url: `/uploads/${pasta}/${nome}`, id: `local:${pasta}/${nome}` };
};

export const apagarImagem = async ({ id, url } = {}) => {
  try {
    if (id?.startsWith('imagekit:')) {
      if (!usaNuvem()) return;
      await imagekit.files.delete(id.replace(/^imagekit:(?:webp:)?/, ''));
      return;
    }

    const relativo = id?.startsWith('local:') ? id.slice('local:'.length) : url?.startsWith('/uploads/') ? url.slice('/uploads/'.length) : null;
    if (!relativo) return;
    const arquivo = path.join(PASTA_UPLOADS, relativo);
    if (!arquivo.startsWith(PASTA_UPLOADS + path.sep)) return;
    await fs.promises.unlink(arquivo);
  } catch (erro) {
    if (erro?.code !== 'ENOENT') console.warn('Nao foi possivel apagar a imagem:', erro?.message || erro);
  }
};

export const lerImagem = async (url) => {
  if (!url) return null;
  if (url.startsWith('/uploads/')) {
    const arquivo = path.join(PASTA_UPLOADS, url.slice('/uploads/'.length));
    if (!arquivo.startsWith(PASTA_UPLOADS + path.sep)) return null;
    return fs.promises.readFile(arquivo).catch(() => null);
  }

  if (!/^https:\/\/(?:res\.cloudinary\.com|ik\.imagekit\.io)\//.test(url)) return null;
  const resposta = await fetch(url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!resposta?.ok) return null;
  return Buffer.from(await resposta.arrayBuffer());
};
