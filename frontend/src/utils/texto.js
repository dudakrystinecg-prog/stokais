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
