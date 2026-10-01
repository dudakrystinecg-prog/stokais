/**
 * Validações de links usadas em Tutoriais e Comunidade.
 */

/** URL http(s) válida (para vídeo/imagem de tutorial). */
export const urlHttpValida = (url) => {
  const texto = String(url ?? '').trim();
  if (!texto) return false;
  try {
    const u = new URL(texto);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Convite válido de grupo OU canal do WhatsApp:
 *   https://chat.whatsapp.com/<codigo>
 *   https://whatsapp.com/channel/<codigo>  (aceita www.)
 */
const PADROES_WHATSAPP = [
  /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{4,}$/,
  /^https:\/\/(www\.)?whatsapp\.com\/channel\/[A-Za-z0-9_-]{4,}$/,
];

export const linkWhatsappValido = (url) => {
  const texto = String(url ?? '').trim();
  return PADROES_WHATSAPP.some((re) => re.test(texto));
};
