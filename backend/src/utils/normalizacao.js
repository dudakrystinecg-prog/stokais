export const normalizarNome = (valor) => String(valor ?? '')
  .trim()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('pt-BR');

export const textoSeguro = (valor, limite = 80) => String(valor ?? '').trim().slice(0, limite);
