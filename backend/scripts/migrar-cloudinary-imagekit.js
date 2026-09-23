import 'dotenv/config';
import mongoose from 'mongoose';
import Product from '../src/models/Product.js';
import GalleryImage from '../src/models/GalleryImage.js';
import { salvarImagem, apagarImagem } from '../src/utils/armazenamento.js';

const cloudinary = /^https:\/\/res\.cloudinary\.com\//;

const baixar = async (url) => {
  const resposta = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!resposta.ok) throw new Error(`download HTTP ${resposta.status}`);
  return Buffer.from(await resposta.arrayBuffer());
};

const migrarColecao = async ({ nome, Model, campoUrl, campoId, pasta }) => {
  const registros = await Model.find({
    $or: [
      { [campoUrl]: cloudinary },
      { [campoId]: /^imagekit:(?!webp:)/ },
    ],
  }).select(`+${campoId}`);
  console.log(`${nome}: ${registros.length} imagem(ns) para migrar ou otimizar.`);
  let migradas = 0;
  for (const registro of registros) {
    let nova = null;
    try {
      const antiga = { id: registro[campoId], url: registro[campoUrl] };
      nova = await salvarImagem(await baixar(registro[campoUrl]), pasta);
      registro[campoUrl] = nova.url;
      registro[campoId] = nova.id;
      await registro.save();
      nova = null;
      if (antiga.id?.startsWith('imagekit:')) await apagarImagem(antiga);
      migradas += 1;
      console.log(`  OK ${registro._id}`);
    } catch (erro) {
      if (nova) await apagarImagem(nova);
      console.error(`  ERRO ${registro._id}: ${erro.message}`);
    }
  }
  return { total: registros.length, migradas };
};

if (!process.env.MONGO_URI || !process.env.IMAGEKIT_PRIVATE_KEY || !process.env.IMAGEKIT_URL_ENDPOINT) {
  console.error('Configure MONGO_URI, IMAGEKIT_PRIVATE_KEY e IMAGEKIT_URL_ENDPOINT antes de migrar.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);
try {
  const produtos = await migrarColecao({ nome: 'Produtos', Model: Product, campoUrl: 'fotoUrl', campoId: 'fotoId', pasta: 'produtos' });
  const galeria = await migrarColecao({ nome: 'Galeria', Model: GalleryImage, campoUrl: 'imagemUrl', campoId: 'imagemId', pasta: 'galeria' });
  console.log(`Concluido: ${produtos.migradas + galeria.migradas}/${produtos.total + galeria.total} imagem(ns).`);
  if (produtos.migradas !== produtos.total || galeria.migradas !== galeria.total) process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
