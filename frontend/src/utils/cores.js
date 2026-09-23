/* ==========================================================
   FUNÇÕES DE COR E CONTRASTE
   Usadas no catálogo público e no PDF, onde o usuário escolhe
   a cor de destaque. Garantem que o texto sempre fique legível.
   Formulas: WCAG 2.1 (luminância relativa e razão de contraste).
   ========================================================== */

/** Cores prontas oferecidas no Perfil. Todas testadas sobre fundo escuro. */
export const PALETA_DESTAQUE = [
  { nome: 'Azul elétrico', hex: '#00D4FF' },
  { nome: 'Esmeralda', hex: '#00FA9A' },
  { nome: 'Violeta', hex: '#976CF7' },
  { nome: 'Magenta', hex: '#FF2E88' },
  { nome: 'Coral', hex: '#FF6B5B' },
  { nome: 'Laranja', hex: '#FF8A00' },
  { nome: 'Dourado', hex: '#F5C542' },
  { nome: 'Lima', hex: '#B4F000' },
  { nome: 'Pérola', hex: '#EDEDED' },
  { nome: 'Cobre', hex: '#C8773E' },
];

export const COR_PADRAO = '#00D4FF';

/** Fundo neutro do material compartilhado (catálogo e PDF). */
export const FUNDO_CATALOGO = '#121212';
export const SUPERFICIE_CATALOGO = '#1A1A24';
export const TEXTO_CLARO = '#F5F5F5';
export const TEXTO_ESCURO = '#121212';

/** Aceita "#abc", "#aabbcc" (com ou sem #). Devolve "#AABBCC" ou null. */
export const normalizarHex = (valor) => {
  if (typeof valor !== 'string') return null;
  let h = valor.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return `#${h.toUpperCase()}`;
};

export const hexParaRgb = (hex) => {
  const h = (normalizarHex(hex) || COR_PADRAO).slice(1);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const rgbParaHex = ([r, g, b]) =>
  `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** Luminância relativa (0 = preto, 1 = branco). */
export const luminancia = (hex) => {
  const [r, g, b] = hexParaRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Razão de contraste entre duas cores (1 a 21). */
export const contraste = (a, b) => {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/**
 * TEXTO SOBRE A COR
 * Cor clara -> texto escuro. Cor escura -> texto claro.
 * Escolhe quem tiver o MAIOR contraste, em vez de um limite fixo.
 */
export const textoSobre = (fundo) =>
  contraste(fundo, TEXTO_ESCURO) >= contraste(fundo, TEXTO_CLARO) ? TEXTO_ESCURO : TEXTO_CLARO;

/**
 * COR DE DESTAQUE LEGÍVEL SOBRE O FUNDO
 * Usada quando a própria cor vira texto (ex: o preço).
 * Se a cor escolhida for escura demais para o fundo escuro,
 * ela e clareada aos poucos até atingir o contraste mínimo.
 */
export const destaqueLegivel = (cor, fundo = SUPERFICIE_CATALOGO, minimo = 4.5) => {
  const base = normalizarHex(cor) || COR_PADRAO;
  if (contraste(base, fundo) >= minimo) return base;

  const [r, g, b] = hexParaRgb(base);
  for (let t = 0.05; t <= 1; t += 0.05) {
    const clareada = rgbParaHex([r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t]);
    if (contraste(clareada, fundo) >= minimo) return clareada;
  }
  return TEXTO_CLARO;
};

/**
 * COR DE DESTAQUE COMO FUNDO (faixa do cabeçalho, botões)
 * Cores de tom médio são o pior caso: nem texto claro nem escuro
 * contrastam bem. Aqui a cor e empurrada levemente para longe do
 * texto (clareia se o texto e escuro, escurece se e claro) até o
 * texto ficar legível. Cores que já funcionam não são alteradas.
 */
export const destaqueComoFundo = (cor, minimo = 4.5) => {
  const base = normalizarHex(cor) || COR_PADRAO;
  const texto = textoSobre(base);
  if (contraste(base, texto) >= minimo) return base;

  const [r, g, b] = hexParaRgb(base);
  const alvo = texto === TEXTO_ESCURO ? 255 : 0;
  for (let t = 0.03; t <= 1; t += 0.03) {
    const ajustada = rgbParaHex([r + (alvo - r) * t, g + (alvo - g) * t, b + (alvo - b) * t]);
    if (contraste(ajustada, texto) >= minimo) return ajustada;
  }
  return base;
};

/** Mistura a cor com o fundo (para fundos suaves de etiquetas). */
export const suavizar = (cor, fundo = SUPERFICIE_CATALOGO, forca = 0.16) => {
  const a = hexParaRgb(cor);
  const b = hexParaRgb(fundo);
  return rgbParaHex(a.map((v, i) => b[i] + (v - b[i]) * forca));
};

/**
 * Pacote completo de cores para o material compartilhado.
 * Catálogo e PDF usam exatamente o mesmo resultado.
 */
export const temaDoCatalogo = (corEscolhida) => {
  const escolhida = normalizarHex(corEscolhida) || COR_PADRAO;
  const destaque = destaqueComoFundo(escolhida);
  return {
    escolhida,                                     // o que o usuário escolheu
    destaque,                                      // faixas e botões (já com contraste garantido)
    textoSobreDestaque: textoSobre(destaque),      // texto em cima da faixa
    destaqueComoTexto: destaqueLegivel(escolhida), // preços
    destaqueSuave: suavizar(escolhida),            // fundos de etiqueta
    fundo: FUNDO_CATALOGO,
    superficie: SUPERFICIE_CATALOGO,
    texto: TEXTO_CLARO,
    textoSecundario: '#A0A0A0',
    textoTerciario: '#8A8A94',
    fotoVazia: '#22222E',
  };
};
