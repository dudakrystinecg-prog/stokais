import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { v2 as cloudinary } from 'cloudinary';
import sharp from 'sharp';

/* ==========================================================
   ARMAZENAMENTO DE FOTOS
   Um único lugar decide onde as fotos ficam:

   - NUVEM (Cloudinary): quando CLOUDINARY_URL está no .env.
     Obrigatório em produção: hospedagens como o Render apagam
     os arquivos do servidor a cada atualização do app.
   - COMPUTADOR (pasta uploads/): quando CLOUDINARY_URL não existe.
     Prático para desenvolver sem internet.

   O resto do app não sabe (nem precisa saber) qual está em uso.
   ========================================================== */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PASTA_UPLOADS = path.join(__dirname, '..', '..', 'uploads');

// Pasta no Cloudinary. Em produção use outra (ex.: stokais-producao) para não misturar
// as fotos de teste do computador com as fotos reais das usuárias.
const PASTA_NUVEM = (process.env.CLOUDINARY_PASTA || 'stokais').trim();
const LADO_MAXIMO = 1600; // fotos de celular chegam com 4000px+; 1600 sobra para catálogo, card e PDF

export const usaNuvem = () => Boolean(process.env.CLOUDINARY_URL);

if (usaNuvem()) {
  // A biblioteca lê CLOUDINARY_URL sozinha; aqui só garantimos HTTPS.
  cloudinary.config({ secure: true });
}

export const descricaoDoArmazenamento = () =>
  usaNuvem()
    ? `Cloudinary (conta ${cloudinary.config().cloud_name})`
    : 'pasta uploads/ no computador';

const FORMATOS = { jpeg: '.jpg', png: '.png', webp: '.webp', gif: '.gif' };

/**
 * Confere se os bytes são MESMO uma imagem.
 * O tipo informado pelo navegador pode ser falsificado; o conteúdo, não.
 */
const conferirImagem = async (conteudo) => {
  const erroFormato = Object.assign(new Error('Arquivo inválido. Envie uma foto jpg, png, webp ou gif.'), { status: 400 });
  const info = await sharp(conteudo).metadata().catch(() => null);
  if (!info || !FORMATOS[info.format]) throw erroFormato;
  if (info.width * info.height > 60_000_000) {
    throw Object.assign(new Error('A imagem tem resolução grande demais.'), { status: 400 });
  }
  return info.format;
};

/**
 * Guarda a imagem e devolve { url, id }.
 * - url: o que vai para o banco e para a tela.
 * - id:  o que é preciso para apagar depois.
 *
 * @param {Buffer} conteudo  bytes da imagem
 * @param {'produtos'|'galeria'} pasta
 */
export const salvarImagem = async (conteudo, pasta) => {
  if (!['produtos', 'galeria'].includes(pasta)) throw new Error(`Pasta de imagem inválida: ${pasta}`);
  const formato = await conferirImagem(conteudo);

  if (usaNuvem()) {
    const resultado = await new Promise((resolve, reject) => {
      const envio = cloudinary.uploader.upload_stream(
        {
          folder: `${PASTA_NUVEM}/${pasta}`,
          resource_type: 'image',
          // Reduz fotos gigantes já na chegada (economiza a cota grátis).
          transformation: [{ width: LADO_MAXIMO, height: LADO_MAXIMO, crop: 'limit' }],
          overwrite: false,
        },
        (erro, dados) => (erro ? reject(erro) : resolve(dados))
      );
      envio.end(conteudo);
    });
    return { url: resultado.secure_url, id: resultado.public_id };
  }

  const nome = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${FORMATOS[formato]}`;
  const destino = path.join(PASTA_UPLOADS, pasta);
  await fs.promises.mkdir(destino, { recursive: true });
  await fs.promises.writeFile(path.join(destino, nome), conteudo);
  return { url: `/uploads/${pasta}/${nome}`, id: `local:${pasta}/${nome}` };
};

/**
 * Apaga a imagem. Nunca derruba a operação principal:
 * se falhar, só registra no terminal.
 * Aceita o id salvo ou, para fotos antigas sem id, a própria url local.
 */
export const apagarImagem = async ({ id, url } = {}) => {
  try {
    if (id && !id.startsWith('local:')) {
      if (!usaNuvem()) return; // foto na nuvem, mas este servidor não tem a chave: não mexe
      await cloudinary.uploader.destroy(id, { resource_type: 'image', invalidate: true });
      return;
    }

    const relativo = id?.startsWith('local:') ? id.slice('local:'.length) : url?.startsWith('/uploads/') ? url.slice('/uploads/'.length) : null;
    if (!relativo) return;

    const arquivo = path.join(PASTA_UPLOADS, relativo);
    // Garante que o caminho não escapa da pasta de uploads.
    if (!arquivo.startsWith(PASTA_UPLOADS + path.sep)) return;
    await fs.promises.unlink(arquivo);
  } catch (erro) {
    if (erro?.code !== 'ENOENT') console.warn('⚠️  Não foi possível apagar a imagem:', erro?.message || erro);
  }
};

/**
 * Lê os bytes de uma imagem já guardada (local ou nuvem).
 * Usado para montar a imagem de prévia do link no WhatsApp.
 */
export const lerImagem = async (url) => {
  if (!url) return null;

  if (url.startsWith('/uploads/')) {
    const arquivo = path.join(PASTA_UPLOADS, url.slice('/uploads/'.length));
    if (!arquivo.startsWith(PASTA_UPLOADS + path.sep)) return null;
    return fs.promises.readFile(arquivo).catch(() => null);
  }

  // Só busca imagens do próprio Cloudinary (evita o servidor baixar endereços arbitrários).
  if (/^https:\/\/res\.cloudinary\.com\//.test(url)) {
    const resposta = await fetch(url, { signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (!resposta?.ok) return null;
    return Buffer.from(await resposta.arrayBuffer());
  }

  return null;
};
