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

export const usaNuvem = () => Boolean(IMAGEKIT_PRIVATE_KEY && IMAGEKIT_URL_ENDPOINT);
const imagekit = usaNuvem() ? new ImageKit({ privateKey: IMAGEKIT_PRIVATE_KEY }) : null;

export const descricaoDoArmazenamento = () =>
  usaNuvem() ? `ImageKit (${IMAGEKIT_URL_ENDPOINT})` : 'pasta uploads/ no computador';

const FORMATOS = { jpeg: '.jpg', png: '.png', webp: '.webp', gif: '.gif' };

const conferirImagem = async (conteudo) => {
  const erroFormato = Object.assign(new Error('Arquivo invalido. Envie uma foto jpg, png, webp ou gif.'), { status: 400 });
  const info = await sharp(conteudo).metadata().catch(() => null);
  if (!info || !FORMATOS[info.format]) throw erroFormato;
  if (info.width * info.height > 60_000_000) {
    throw Object.assign(new Error('A imagem tem resolucao grande demais.'), { status: 400 });
  }
  return info.format;
};

const urlDeEntrega = (urlOriginal, pasta) => {
  if (pasta !== 'produtos') return `${urlOriginal}?tr=w-${LADO_MAXIMO},c-at_max,q-auto,f-auto`;
  return `${urlOriginal}?tr=w-${LADO_PRODUTO},h-${LADO_PRODUTO},c-maintain_ratio,fo-center,q-auto,f-auto`;
};

export const salvarImagem = async (conteudo, pasta) => {
  if (!['produtos', 'galeria'].includes(pasta)) throw new Error(`Pasta de imagem invalida: ${pasta}`);
  const formato = await conferirImagem(conteudo);

  if (usaNuvem()) {
    const nome = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${FORMATOS[formato]}`;
    const resultado = await imagekit.files.upload({
      file: await toFile(conteudo, nome),
      fileName: nome,
      folder: `${PASTA_NUVEM}/${pasta}`,
      useUniqueFileName: true,
    });
    return { url: urlDeEntrega(resultado.url, pasta), id: `imagekit:${resultado.fileId}` };
  }

  const nome = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${FORMATOS[formato]}`;
  const destino = path.join(PASTA_UPLOADS, pasta);
  await fs.promises.mkdir(destino, { recursive: true });
  await fs.promises.writeFile(path.join(destino, nome), conteudo);
  return { url: `/uploads/${pasta}/${nome}`, id: `local:${pasta}/${nome}` };
};

export const apagarImagem = async ({ id, url } = {}) => {
  try {
    if (id?.startsWith('imagekit:')) {
      if (!usaNuvem()) return;
      await imagekit.files.delete(id.slice('imagekit:'.length));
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
