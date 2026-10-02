export const normalizarNome = (valor) => String(valor ?? '')
  .trim()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('pt-BR');

// Mantem texto normal, mas remove controles invisiveis que podem adulterar
// registros, nomes ou a interface. O React escapa HTML ao exibir esse texto.
export const textoSeguro = (valor, limite = 80) => String(valor ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
  .trim()
  .slice(0, limite);
