const CHAVES_PROIBIDAS = new Set(['__proto__', 'prototype', 'constructor']);
const PROFUNDIDADE_MAXIMA = 20;

/** Bloqueia operadores de banco e chaves de prototype pollution. */
export const encontrarChavePerigosa = (valor, profundidade = 0, visitados = new WeakSet()) => {
  if (!valor || typeof valor !== 'object') return '';
  if (profundidade > PROFUNDIDADE_MAXIMA) return '[estrutura profunda demais]';
  if (visitados.has(valor)) return '';
  visitados.add(valor);

  for (const chave of Object.keys(valor)) {
    const normalizada = chave.toLowerCase();
    if (
      chave.startsWith('$')
      || chave.includes('.')
      || chave.includes('[')
      || chave.includes(']')
      || CHAVES_PROIBIDAS.has(normalizada)
      || chave.includes('\0')
    ) {
      return chave;
    }
    const encontrada = encontrarChavePerigosa(valor[chave], profundidade + 1, visitados);
    if (encontrada) return encontrada;
  }
  return '';
};

export const bloquearEntradasPerigosas = (req, res, next) => {
  const chave = encontrarChavePerigosa(req.body) || encontrarChavePerigosa(req.query);
  if (chave) return res.status(400).json({ erro: 'Dados enviados em formato inválido.' });
  next();
};
