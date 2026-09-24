import { urlImagem, dinheiro } from '../api/client.js';
import { temaDoCatalogo, hexParaRgb } from './cores.js';

const FONTE = "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif";

const carregarFontes = async () => {
  if (!document.fonts?.load) return;
  await Promise.allSettled(['400 34px Inter', '700 72px Inter', '800 112px Inter'].map((f) => document.fonts.load(f)));
  await document.fonts.ready;
};

const carregarFoto = async (fotoUrl) => {
  if (!fotoUrl) return null;
  try {
    // Reutiliza a foto já baixada ao alternar formatos ou gerar o card novamente.
    // O card é montado localmente; ele nunca é enviado para o ImageKit.
    const resposta = await fetch(urlImagem(fotoUrl), { mode: 'cors', cache: 'force-cache' });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const blob = await resposta.blob();
    if ('createImageBitmap' in window) return createImageBitmap(blob, { imageOrientation: 'from-image' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.src = url;
    await img.decode();
    URL.revokeObjectURL(url);
    return img;
  } catch (erro) {
    console.warn('[card] foto não carregou:', erro);
    return null;
  }
};

const caminhoArredondado = (ctx, x, y, w, h, raio) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, raio);
};

const desenharFotoCover = (ctx, foto, x, y, w, h, raio, fundo, inicial) => {
  ctx.save();
  caminhoArredondado(ctx, x, y, w, h, raio);
  ctx.clip();
  ctx.fillStyle = fundo;
  ctx.fillRect(x, y, w, h);
  if (foto) {
    const escala = Math.max(w / foto.width, h / foto.height);
    const fw = foto.width * escala;
    const fh = foto.height * escala;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(foto, x + (w - fw) / 2, y + (h - fh) / 2, fw, fh);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,.72)';
    ctx.font = `800 ${Math.round(w * 0.3)}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(inicial, x + w / 2, y + h / 2);
  }
  ctx.restore();
};

const linhasDoTexto = (ctx, texto, largura, maxLinhas) => {
  const palavras = String(texto || '').trim().split(/\s+/).filter(Boolean);
  const resultado = [];
  let linha = '';
  let indice = 0;
  for (; indice < palavras.length; indice += 1) {
    const teste = linha ? `${linha} ${palavras[indice]}` : palavras[indice];
    if (ctx.measureText(teste).width <= largura || !linha) linha = teste;
    else {
      resultado.push(linha);
      linha = palavras[indice];
      if (resultado.length === maxLinhas) break;
    }
  }
  if (resultado.length < maxLinhas && linha) resultado.push(linha);
  if (indice < palavras.length && resultado.length) {
    let ultima = resultado.at(-1);
    while (ultima.length > 1 && ctx.measureText(`${ultima}…`).width > largura) ultima = ultima.slice(0, -1);
    resultado[resultado.length - 1] = `${ultima.replace(/[.,;:!?–-]+$/, '')}…`;
  }
  return resultado;
};

const desenharTexto = (ctx, texto, x, y, largura, { fonte, cor, alturaLinha, maxLinhas }) => {
  ctx.font = fonte;
  ctx.fillStyle = cor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const linhas = linhasDoTexto(ctx, texto, largura, maxLinhas);
  linhas.forEach((linha, i) => ctx.fillText(linha, x, y + i * alturaLinha));
  return y + linhas.length * alturaLinha;
};

const desenharQuadrado = (ctx, produto, loja, tema, foto) => {
  ctx.fillStyle = tema.fundo;
  ctx.fillRect(0, 0, 1080, 1080);
  desenharFotoCover(ctx, foto, 32, 32, 1016, 610, 28, tema.fotoVazia, (produto.nome || '?')[0].toUpperCase());
  const [r, g, b] = hexParaRgb(tema.fundo);
  const degrade = ctx.createLinearGradient(0, 480, 0, 660);
  degrade.addColorStop(0, `rgba(${r},${g},${b},0)`);
  degrade.addColorStop(1, `rgba(${r},${g},${b},1)`);
  ctx.fillStyle = degrade;
  ctx.fillRect(32, 460, 1016, 200);

  let y = desenharTexto(ctx, produto.nome, 60, 624, 960, {
    fonte: `700 58px ${FONTE}`, cor: tema.texto, alturaLinha: 66, maxLinhas: 2,
  });
  const legenda = String(produto.legenda || '').trim();
  if (legenda) y = desenharTexto(ctx, legenda, 60, y + 8, 960, {
    fonte: `400 28px ${FONTE}`, cor: tema.textoSecundario, alturaLinha: 38, maxLinhas: 2,
  });
  ctx.font = `800 88px ${FONTE}`;
  ctx.fillStyle = tema.destaqueComoTexto;
  ctx.textBaseline = 'bottom';
  ctx.fillText(dinheiro(produto.precoVenda), 60, 974);

  ctx.fillStyle = tema.destaque;
  ctx.fillRect(0, 988, 1080, 92);
  ctx.font = `800 32px ${FONTE}`;
  ctx.fillStyle = tema.textoSobreDestaque;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(loja?.nome || 'Minha loja', 60, 1034, 470);
  const contato = contatoDaLoja(loja);
  if (contato) {
    ctx.font = `600 22px ${FONTE}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${contato.rotulo}: ${contato.valor}`, 1020, 1034, 480);
  }
};

const desenharStory = (ctx, produto, loja, tema, foto) => {
  ctx.fillStyle = tema.fundo;
  ctx.fillRect(0, 0, 1080, 1920);
  const [r, g, b] = hexParaRgb(tema.escolhida);
  const brilho = ctx.createRadialGradient(540, 700, 0, 540, 700, 1100);
  brilho.addColorStop(0, `rgba(${r},${g},${b},.28)`);
  brilho.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = brilho;
  ctx.fillRect(0, 0, 1080, 1920);

  // Área segura do Instagram: conteúdo principal entre y=250 e y=1580.
  // O topo e o rodapé ficam livres para os controles e adesivos do Story.
  ctx.font = `800 36px ${FONTE}`;
  ctx.fillStyle = tema.texto;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(loja?.nome || 'Minha loja', 540, 278, 850);

  // Composição inspirada no compartilhamento do Spotify: arte central e informações enxutas.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.42)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  desenharFotoCover(ctx, foto, 110, 330, 860, 860, 36, tema.fotoVazia, (produto.nome || '?')[0].toUpperCase());
  ctx.restore();

  desenharTexto(ctx, produto.nome, 110, 1236, 860, {
    fonte: `700 62px ${FONTE}`, cor: tema.texto, alturaLinha: 72, maxLinhas: 2,
  });

  ctx.font = `800 96px ${FONTE}`;
  ctx.fillStyle = tema.destaqueComoTexto;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillText(dinheiro(produto.precoVenda), 110, 1530);
};

export const contatoDaLoja = (loja) => {
  if (loja?.whatsapp) return { rotulo: 'WhatsApp', valor: loja.whatsapp };
  if (loja?.telefone) return { rotulo: 'Telefone', valor: loja.telefone };
  if (loja?.instagram) return { rotulo: 'Instagram', valor: `@${String(loja.instagram).replace('@', '')}` };
  return null;
};

export const nomeDoArquivo = (produto, formato = 'quadrado') =>
  `card-${formato}-${String(produto?.nome || 'produto').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50)}.jpg`;

export async function gerarCardProduto(produto, loja, formato = 'quadrado') {
  const story = formato === 'story';
  const largura = 1080;
  const altura = story ? 1920 : 1080;
  const tema = temaDoCatalogo(loja?.corTema);
  const [, foto] = await Promise.all([carregarFontes(), carregarFoto(produto.fotoUrl)]);
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d');
  try {
    if (story) desenharStory(ctx, produto, loja, tema, foto);
    else desenharQuadrado(ctx, produto, loja, tema, foto);
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob((valor) => (valor ? resolve(valor) : reject(new Error('Não foi possível exportar a imagem.'))), 'image/jpeg', 0.96)
    );
    const arquivo = new File([blob], nomeDoArquivo(produto, formato), { type: 'image/jpeg' });
    return { blob, arquivo, url: URL.createObjectURL(blob), largura, altura, fotoCarregou: !!foto, formato };
  } finally {
    if (foto && 'close' in foto) foto.close();
  }
}
