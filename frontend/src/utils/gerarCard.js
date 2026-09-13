import html2canvas from 'html2canvas';
import { urlImagem, dinheiro } from '../api/client.js';
import { temaDoCatalogo, hexParaRgb } from './cores.js';

/* ==========================================================
   CARD DE PRODUTO (1080 x 1080)
   Para mandar no WhatsApp, Status ou Instagram quando o
   cliente pergunta de UM item.

   Cuidados com o html2canvas:
   - Ele NÃO entende object-fit: a foto é recortada aqui mesmo,
     no tamanho exato do espaço, antes da captura.
   - Foto de outro endereço "contamina" o canvas e bloqueia a
     exportação: a foto é baixada e convertida para dados locais.
   - Ele NÃO entende corte de texto por CSS (line-clamp): o texto
     é medido de verdade e encurtado quando precisa.

   Só entram dados públicos: foto, nome, preço de VENDA,
   legenda, nome da loja e contato. Nunca custo ou lucro.
   ========================================================== */

const LADO = 1080;
const MARGEM = 64;
const FONTE = "'Inter', -apple-system, 'Segoe UI', Roboto, sans-serif";

/** Espera as fontes usadas no card, para a medição e a captura saírem certas. */
const carregarFontes = async () => {
  if (!document.fonts?.load) return;
  await Promise.allSettled(
    ['400 30px Inter', '600 26px Inter', '700 56px Inter', '800 96px Inter'].map((f) => document.fonts.load(f))
  );
  await document.fonts.ready;
};

/**
 * Baixa a foto como dados locais (evita o canvas "contaminado").
 * cache: 'no-store' impede o navegador de reaproveitar uma cópia
 * guardada sem permissão de uso em canvas.
 */
const carregarFoto = async (fotoUrl) => {
  if (!fotoUrl) return null;
  try {
    const resposta = await fetch(urlImagem(fotoUrl), { mode: 'cors', cache: 'no-store' });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const blob = await resposta.blob();
    if ('createImageBitmap' in window) {
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    }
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

/**
 * Recorta a foto no formato "cover" (preenche sem distorcer), no tamanho exato,
 * e já aplica o degradê que funde a foto com o fundo. O degradê é desenhado
 * aqui, e não por CSS, porque o html2canvas o renderiza com uma linha marcada.
 */
const recortarFoto = (foto, largura, altura, corFundo) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(largura);
  canvas.height = Math.round(altura);
  const ctx = canvas.getContext('2d');
  const escala = Math.max(canvas.width / foto.width, canvas.height / foto.height);
  const w = foto.width * escala;
  const h = foto.height * escala;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(foto, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);

  const [r, g, b] = hexParaRgb(corFundo);
  const alturaDegrade = Math.min(220, canvas.height * 0.4);
  const degrade = ctx.createLinearGradient(0, canvas.height - alturaDegrade, 0, canvas.height);
  degrade.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
  degrade.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.55)`);
  degrade.addColorStop(1, `rgba(${r}, ${g}, ${b}, 1)`);
  ctx.fillStyle = degrade;
  ctx.fillRect(0, canvas.height - alturaDegrade, canvas.width, alturaDegrade);

  return canvas.toDataURL('image/jpeg', 0.95);
};

const el = (tag, estilo, texto) => {
  const n = document.createElement(tag);
  Object.assign(n.style, estilo);
  if (texto !== undefined) n.textContent = texto;
  return n;
};

const alturaDaLinha = (n) => parseFloat(getComputedStyle(n).lineHeight);
const linhas = (n) => Math.round(n.getBoundingClientRect().height / alturaDaLinha(n));

/** Encurta palavra por palavra até caber no número de linhas. */
const caberEmLinhas = (n, maxLinhas) => {
  const original = n.textContent;
  if (linhas(n) <= maxLinhas) return;
  const palavras = original.split(/\s+/);
  while (palavras.length > 1 && linhas(n) > maxLinhas) {
    palavras.pop();
    n.textContent = `${palavras.join(' ').replace(/[.,;:!?–-]+$/, '')}…`;
  }
};

/** Reduz a fonte (até um mínimo) antes de precisar encurtar. */
const ajustarFonte = (n, tamanhos, maxLinhas) => {
  for (const t of tamanhos) {
    n.style.fontSize = `${t}px`;
    if (linhas(n) <= maxLinhas) return;
  }
  caberEmLinhas(n, maxLinhas);
};

/**
 * Faz um texto de linha única caber na largura (reduz e, se preciso, encurta).
 * Obs.: sem overflow:hidden no elemento — o html2canvas desenha o texto alguns
 * pixels abaixo da caixa e o corte escondia a metade de baixo das letras.
 */
const caberNaLargura = (n, tamanhos) => {
  for (const t of tamanhos) {
    n.style.fontSize = `${t}px`;
    if (n.scrollWidth <= n.clientWidth + 1) return;
  }
  let texto = n.textContent;
  while (texto.length > 4 && n.scrollWidth > n.clientWidth + 1) {
    texto = texto.slice(0, -1);
    n.textContent = `${texto.trimEnd()}…`;
  }
};

export const contatoDaLoja = (loja) => {
  if (loja?.whatsapp) return { rotulo: 'Peça pelo WhatsApp', valor: loja.whatsapp };
  if (loja?.telefone) return { rotulo: 'Peça pelo telefone', valor: loja.telefone };
  if (loja?.instagram) return { rotulo: 'Instagram', valor: `@${String(loja.instagram).replace('@', '')}` };
  return null;
};

export const nomeDoArquivo = (produto) =>
  `card-${String(produto?.nome || 'produto')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50)}.jpg`;

/**
 * Gera o card e devolve { blob, url, arquivo, fotoCarregou, legendaExibida }.
 * Lembre de chamar URL.revokeObjectURL(url) quando não precisar mais.
 */
export async function gerarCardProduto(produto, loja) {
  const tema = temaDoCatalogo(loja?.corTema);
  const [, foto] = await Promise.all([carregarFontes(), carregarFoto(produto.fotoUrl)]);

  const legenda = String(produto.legenda || '').trim();
  const contato = contatoDaLoja(loja);

  /* ---------- Estrutura ---------- */
  // Fora da tela: o html2canvas captura mesmo assim, e a pessoa não vê nada piscar.
  const palco = el('div', { position: 'fixed', left: '-20000px', top: '0', pointerEvents: 'none' });
  const card = el('div', {
    width: `${LADO}px`,
    height: `${LADO}px`,
    display: 'flex',
    flexDirection: 'column',
    background: tema.fundo,
    fontFamily: FONTE,
    color: tema.texto,
    overflow: 'hidden',
    boxSizing: 'border-box',
  });

  // A foto ocupa todo o espaço que sobrar: sem legenda, ela cresce.
  const areaFoto = el('div', {
    flex: '1 1 auto',
    minHeight: '0',
    position: 'relative',
    overflow: 'hidden',
    background: tema.fotoVazia,
  });
  const imagem = el('img', { display: 'block', position: 'absolute', left: '0', top: '0' });
  areaFoto.append(imagem);

  if (!foto) {
    // Sem foto: painel na cor da loja com a inicial do produto (nada de "caixa vazia").
    areaFoto.style.background = tema.destaqueSuave;
    const inicial = el(
      'div',
      {
        position: 'absolute',
        inset: '0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        font: `800 340px/1.2 ${FONTE}`,
        letterSpacing: '-0.04em',
        color: tema.destaqueComoTexto,
        opacity: '0.9',
      },
      (String(produto.nome || '?').trim()[0] || '?').toUpperCase()
    );
    areaFoto.append(inicial);
  }

  const conteudo = el('div', {
    padding: `4px ${MARGEM}px 64px`,
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    position: 'relative',
  });

  const nome = el(
    'div',
    { font: `700 60px/1.16 ${FONTE}`, letterSpacing: '-0.02em', color: tema.texto, wordBreak: 'break-word' },
    produto.nome
  );
  conteudo.append(nome);

  let elLegenda = null;
  if (legenda) {
    elLegenda = el(
      'div',
      { font: `400 30px/1.38 ${FONTE}`, color: tema.textoSecundario, wordBreak: 'break-word' },
      legenda
    );
    conteudo.append(elLegenda);
  }

  const preco = el(
    'div',
    {
      font: `800 104px/1.18 ${FONTE}`,
      letterSpacing: '-0.035em',
      color: tema.destaqueComoTexto,
      marginTop: legenda ? '10px' : '6px',
      whiteSpace: 'nowrap',
    },
    dinheiro(produto.precoVenda)
  );
  conteudo.append(preco);

  const rodape = el('div', {
    height: '128px',
    flex: '0 0 auto',
    background: tema.destaque,
    color: tema.textoSobreDestaque,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '32px',
    padding: `0 ${MARGEM}px`,
  });
  const nomeLoja = el(
    'div',
    { font: `800 38px/1.3 ${FONTE}`, letterSpacing: '-0.02em', whiteSpace: 'nowrap', minWidth: '0', flex: '1 1 auto' },
    loja?.nome || 'Minha loja'
  );
  rodape.append(nomeLoja);

  let valorContato = null;
  if (contato) {
    const blocoContato = el('div', { textAlign: 'right', flex: '0 0 auto', maxWidth: '520px' });
    blocoContato.append(el('div', { font: `600 24px/1.3 ${FONTE}`, opacity: '0.8', whiteSpace: 'nowrap' }, contato.rotulo));
    valorContato = el(
      'div',
      { font: `800 36px/1.3 ${FONTE}`, whiteSpace: 'nowrap', letterSpacing: '-0.01em' },
      contato.valor
    );
    blocoContato.append(valorContato);
    rodape.append(blocoContato);
  }

  card.append(areaFoto, conteudo, rodape);
  palco.append(card);
  document.body.append(palco);

  try {
    /* ---------- Textos cabendo no espaço ---------- */
    ajustarFonte(nome, [60, 54, 48, 44], 2);
    if (elLegenda) caberEmLinhas(elLegenda, 3);
    ajustarFonte(preco, [104], 1);
    if (preco.scrollWidth > LADO - MARGEM * 2) caberNaLargura(preco, [96, 88, 80, 72]);
    caberNaLargura(nomeLoja, [38, 34, 30, 28]);
    if (valorContato) caberNaLargura(valorContato, [36, 32, 28]);

    /* ---------- Foto recortada no tamanho exato ---------- */
    const { width, height } = areaFoto.getBoundingClientRect();
    if (foto) {
      imagem.width = Math.round(width);
      imagem.height = Math.round(height);
      imagem.style.width = `${Math.round(width)}px`;
      imagem.style.height = `${Math.round(height)}px`;
      imagem.src = recortarFoto(foto, width, height, tema.fundo);
      await imagem.decode();
    } else {
      imagem.remove();
    }

    /* ---------- Captura ---------- */
    const canvas = await html2canvas(card, {
      width: LADO,
      height: LADO,
      scale: 1, // exatamente 1080x1080, mesmo em telas de alta densidade
      backgroundColor: tema.fundo,
      useCORS: true,
      logging: false,
    });

    const blob = await new Promise((ok, falha) =>
      canvas.toBlob((b) => (b ? ok(b) : falha(new Error('Não foi possível exportar a imagem.'))), 'image/jpeg', 0.92)
    );
    const arquivo = new File([blob], nomeDoArquivo(produto), { type: 'image/jpeg' });

    return {
      blob,
      arquivo,
      url: URL.createObjectURL(blob),
      largura: canvas.width,
      altura: canvas.height,
      fotoCarregou: !!foto,
      legendaExibida: !!elLegenda,
      alturaFoto: Math.round(height),
    };
  } finally {
    palco.remove();
    if (foto && 'close' in foto) foto.close();
  }
}
