/**
 * Deixa o texto pronto para comparação em buscas:
 * sem acentos e em minúsculas. Assim "cilios" encontra "Cílios".
 */
export const normalizar = (texto) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();

/** Diz se "busca" aparece dentro de "texto", ignorando acentos e maiúsculas. */
export const contem = (texto, busca) => normalizar(texto).includes(normalizar(busca));

/**
 * Número com a palavra no singular ou plural certo.
 * plural(1, 'unidade', 'unidades') -> "1 unidade"
 * plural(3, 'unidade', 'unidades') -> "3 unidades"
 */
export const plural = (n, singular, formaPlural) =>
  `${n} ${Number(n) === 1 ? singular : formaPlural}`;
