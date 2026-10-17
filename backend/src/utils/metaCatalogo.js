import sharp from 'sharp';
import Product from '../models/Product.js';
import { lerImagem } from './armazenamento.js';
import { resolverCatalogoPublico } from './catalogoPublico.js';

/* ==========================================================
   PRÉ-VISUALIZAÇÃO DO LINK (Open Graph)

   O WhatsApp NÃO executa JavaScript: ele lê só o HTML cru da
   página. Por isso as meta tags são montadas aqui, no servidor,
   e inseridas no HTML antes de ele sair.
   ========================================================== */

export const OG_LARGURA = 1200;
export const OG_ALTURA = 630;
const OG_LIMITE_BYTES = 280 * 1024; // o WhatsApp costuma ignorar imagens acima de ~300 KB

/** Endereço público do app (páginas) e da API (imagens). Sem barra no final. */
const urlApp = () => (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');
const urlApi = () =>
  (
    process.env.URL_PUBLICA_API ||
    // Em produção o mesmo servidor entrega site e API: a imagem usa o endereço público do site.
    (process.env.NODE_ENV === 'production' ? process.env.CLIENT_URL : null) ||
    `http://localhost:${process.env.PORT || 5000}`
  ).replace(/\/+$/, '');

/** Nome e descrição vêm do usuário: precisam ser escapados antes de ir para o HTML. */
export const escapar = (texto) =>
  String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const encurtar = (texto, max) => {
  const t = String(texto ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

/**
 * Busca a loja e escolhe a foto de capa:
 * o produto com foto, visível e em estoque que MAIS vendeu.
 */
export const dadosDoCatalogo = async (slug) => {
  const contexto = await resolverCatalogoPublico(slug);
  if (!contexto) return null;
  const { dono, catalogo, loja, filtroProdutos: filtro } = contexto;
  const [total, produtoCapa] = await Promise.all([
    Product.countDocuments(filtro),
    Product.findOne({ ...filtro, fotoUrl: { $ne: '' } })
      .sort({ quantidadeVendida: -1, updatedAt: -1 })
      .select('nome fotoUrl updatedAt')
      .lean(),
  ]);

  // A capa escolhida pela loja sempre tem prioridade. A foto de um produto
  // serve apenas como fallback quando nenhuma capa personalizada foi enviada.
  const capa = loja.capaUrl ? {
    _id: catalogo?._id || dono._id,
    nome: loja.nome || 'Catálogo',
    fotoUrl: loja.capaUrl,
    updatedAt: catalogo?.updatedAt || dono.updatedAt,
    origem: 'loja',
  } : produtoCapa;

  return { dono, catalogo, loja, total, capa };
};

/** Monta o bloco de meta tags (já escapado) para o catálogo. */
export const montarMetaTags = async (slug) => {
  const dados = await dadosDoCatalogo(slug);
  if (!dados) return null;

  const { loja, total, capa } = dados;
  const nomeLoja = loja.nome || 'Catálogo';
  const qtd = total === 1 ? '1 produto disponível' : `${total} produtos disponíveis`;
  const descricao = encurtar(
    loja.descricao ? `${loja.descricao} · ${qtd}` : `${qtd}. Faça seu pedido pelo WhatsApp.`,
    180
  );

  // A versão muda quando a capa ou a cor mudam: força o WhatsApp a buscar a imagem nova.
  const versao = [capa?._id, capa?.updatedAt && new Date(capa.updatedAt).getTime(), loja.corTema]
    .filter(Boolean)
    .join('-')
    .replace(/[^a-zA-Z0-9-]/g, '');

  const url = `${urlApp()}/catalogo/${encodeURIComponent(slug)}`;
  const imagem = `${urlApi()}/api/publico/catalogo/${encodeURIComponent(slug)}/og.jpg?v=${versao || '0'}`;
  const titulo = `${nomeLoja} · Catálogo`;
  const alt = capa ? `${capa.nome} — ${nomeLoja}` : nomeLoja;

  const tags = [
    `<title>${escapar(titulo)}</title>`,
    `<meta name="description" content="${escapar(descricao)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Stokais" />`,
    `<meta property="og:locale" content="pt_BR" />`,
    `<meta property="og:title" content="${escapar(titulo)}" />`,
    `<meta property="og:description" content="${escapar(descricao)}" />`,
    `<meta property="og:url" content="${escapar(url)}" />`,
    `<meta property="og:image" content="${escapar(imagem)}" />`,
    imagem.startsWith('https://') ? `<meta property="og:image:secure_url" content="${escapar(imagem)}" />` : '',
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="${OG_LARGURA}" />`,
    `<meta property="og:image:height" content="${OG_ALTURA}" />`,
    `<meta property="og:image:alt" content="${escapar(alt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<link rel="canonical" href="${escapar(url)}" />`,
  ].filter(Boolean);

  return tags.join('\n    ');
};

/** Troca o bloco padrão do index.html pelas meta tags do catálogo. */
export const inserirMetaTags = (html, tags) =>
  tags ? html.replace(/<!-- meta:inicio[\s\S]*?<!-- meta:fim -->/, () => `<!-- meta:inicio -->\n    ${tags}\n    <!-- meta:fim -->`) : html;

/* ---------------- Imagem de prévia ---------------- */

const cache = new Map(); // chave -> Buffer (poucas lojas por vez; limpo ao reiniciar)

/** Converte a imagem para JPEG 1200x630 abaixo do limite do WhatsApp. */
export const comprimir = async (pipeline) => {
  for (const qualidade of [82, 74, 66, 58, 50]) {
    const buffer = await pipeline.clone().jpeg({ quality: qualidade, progressive: true, mozjpeg: true }).toBuffer();
    if (buffer.length <= OG_LIMITE_BYTES) return buffer;
  }
  return pipeline.clone().jpeg({ quality: 45, progressive: true, mozjpeg: true }).toBuffer();
};

/** Capa sem foto: fundo escuro, faixa na cor da loja e o símbolo de barras. Sem texto (não depende de fontes). */
const capaSemFoto = (cor) => {
  const hex = /^#[0-9a-f]{6}$/i.test(cor || '') ? cor : '#00D4FF';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_LARGURA}" height="${OG_ALTURA}">
    <rect width="100%" height="100%" fill="#121212"/>
    <rect y="${OG_ALTURA - 24}" width="100%" height="24" fill="${hex}"/>
    <g transform="translate(${OG_LARGURA / 2 - 90} ${OG_ALTURA / 2 - 100})">
      <rect width="180" height="180" rx="44" fill="${hex}"/>
      <rect x="45" y="96" width="22" height="40" rx="6" fill="#121212"/>
      <rect x="79" y="70" width="22" height="66" rx="6" fill="#121212"/>
      <rect x="113" y="44" width="22" height="92" rx="6" fill="#121212"/>
    </g>
  </svg>`;
  return sharp(Buffer.from(svg));
};

export const imagemDoCatalogo = async (slug) => {
  const dados = await dadosDoCatalogo(slug);
  if (!dados) return null;

  const { loja, capa } = dados;
  const chave = `${slug}|${capa?._id}|${capa?.updatedAt}|${capa?.fotoUrl}|${loja.corTema}`;
  if (cache.has(chave)) return cache.get(chave);

  let pipeline = null;
  // A foto pode estar na pasta local, no ImageKit ou no Cloudinary durante a migracao.
  const original = await lerImagem(capa?.fotoUrl);
  if (original) {
    pipeline = sharp(original)
      .rotate() // respeita a orientação de fotos tiradas no celular
      .resize(OG_LARGURA, OG_ALTURA, { fit: 'cover', position: 'attention' })
      .flatten({ background: '#121212' });
  }
  if (!pipeline) pipeline = capaSemFoto(loja.corTema).resize(OG_LARGURA, OG_ALTURA);

  const buffer = await comprimir(pipeline);
  if (cache.size > 200) cache.clear();
  cache.set(chave, buffer);
  return buffer;
};
