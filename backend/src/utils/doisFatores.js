import crypto from 'crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PASSO_SEGUNDOS = 30;

export const codificarBase32 = (entrada) => {
  const bytes = Buffer.from(entrada);
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  let saida = '';
  for (let i = 0; i < bits.length; i += 5) {
    saida += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  }
  return saida;
};

const decodificarBase32 = (texto) => {
  const limpo = String(texto || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const caractere of limpo) {
    const indice = BASE32.indexOf(caractere);
    if (indice < 0) return Buffer.alloc(0);
    bits += indice.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
};

export const gerarSegredo2FA = () => codificarBase32(crypto.randomBytes(20));

const chaveDeCriptografia = () => crypto
  .createHash('sha256')
  .update(`${process.env.JWT_SECRET}:stokais:2fa`)
  .digest();

export const criptografarSegredo2FA = (segredo) => {
  const iv = crypto.randomBytes(12);
  const cifra = crypto.createCipheriv('aes-256-gcm', chaveDeCriptografia(), iv);
  const conteudo = Buffer.concat([cifra.update(String(segredo), 'utf8'), cifra.final()]);
  const tag = cifra.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${conteudo.toString('base64url')}`;
};

export const descriptografarSegredo2FA = (valor) => {
  const partes = String(valor || '').split(':');
  // Compatibilidade defensiva com configurações anteriores à criptografia.
  if (partes.length !== 4 || partes[0] !== 'v1') return String(valor || '');
  const decifra = crypto.createDecipheriv('aes-256-gcm', chaveDeCriptografia(), Buffer.from(partes[1], 'base64url'));
  decifra.setAuthTag(Buffer.from(partes[2], 'base64url'));
  return Buffer.concat([
    decifra.update(Buffer.from(partes[3], 'base64url')),
    decifra.final(),
  ]).toString('utf8');
};

export const gerarCodigoTotp = (segredo, instante = Date.now()) => {
  const contador = BigInt(Math.floor(Number(instante) / 1000 / PASSO_SEGUNDOS));
  const mensagem = Buffer.alloc(8);
  mensagem.writeBigUInt64BE(contador);
  const hash = crypto.createHmac('sha1', decodificarBase32(segredo)).update(mensagem).digest();
  const deslocamento = hash[hash.length - 1] & 0x0f;
  const numero = (hash.readUInt32BE(deslocamento) & 0x7fffffff) % 1_000_000;
  return String(numero).padStart(6, '0');
};

const iguais = (a, b) => {
  const primeiro = Buffer.from(String(a));
  const segundo = Buffer.from(String(b));
  return primeiro.length === segundo.length && crypto.timingSafeEqual(primeiro, segundo);
};

export const validarCodigoTotp = (segredo, codigo, instante = Date.now()) => {
  const limpo = String(codigo || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(limpo)) return false;
  return [-1, 0, 1].some((janela) =>
    iguais(gerarCodigoTotp(segredo, Number(instante) + janela * PASSO_SEGUNDOS * 1000), limpo));
};

export const uriTotp = ({ segredo, email }) => {
  const emissor = 'Stokais';
  const conta = encodeURIComponent(`${emissor}:${email}`);
  return `otpauth://totp/${conta}?secret=${segredo}&issuer=${encodeURIComponent(emissor)}&algorithm=SHA1&digits=6&period=30`;
};

export const normalizarCodigoRecuperacao = (codigo) =>
  String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export const gerarCodigosRecuperacao = (quantidade = 8) => Array.from({ length: quantidade }, () => {
  const codigo = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `${codigo.slice(0, 5)}-${codigo.slice(5)}`;
});
