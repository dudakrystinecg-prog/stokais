import crypto from 'crypto';

/* ==========================================================
   QUEM PODE CRIAR CONTA
   ----------------------------------------------------------
   Tudo controlado por variáveis de ambiente (no Render: aba
   "Environment"). Não precisa mexer no código para trocar.

   CADASTRO_ABERTO=sim   -> qualquer pessoa cria conta (público)
   CADASTRO_ABERTO=nao   -> só cria conta quem tiver o código  (padrão)
   CODIGO_CONVITE=...    -> o código que você passa para as testadoras

   Por segurança, a trava falha FECHADA: se o cadastro não
   estiver aberto e o código não estiver configurado, ninguém
   consegue criar conta (em vez de liberar geral por engano).

   Para abrir ao público um dia: CADASTRO_ABERTO=sim.
   ========================================================== */

export const cadastroAberto = () => /^(sim|true|1)$/i.test((process.env.CADASTRO_ABERTO || '').trim());

const codigoConfigurado = () => (process.env.CODIGO_CONVITE || '').trim();

/** Situação atual do cadastro, para o servidor e para a tela de cadastro. */
export const situacaoCadastro = () => {
  if (cadastroAberto()) return 'aberto';
  return codigoConfigurado() ? 'convite' : 'fechado';
};

/**
 * Confere o código digitado. Maiúsculas e minúsculas tanto faz
 * (o teclado do celular costuma pôr a primeira letra maiúscula).
 * A comparação leva sempre o mesmo tempo, para não dar pistas do código.
 */
export const conviteValido = (digitado) => {
  const esperado = codigoConfigurado();
  if (!esperado) return false;
  const resumo = (texto) =>
    crypto.createHash('sha256').update(String(texto ?? '').trim().toLowerCase()).digest();
  return crypto.timingSafeEqual(resumo(digitado), resumo(esperado));
};

/** O e-mail de ADMIN_EMAIL vira administrador (só promove; nunca rebaixa ninguém). */
export const ehEmailAdmin = (email) => {
  const admin = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  return Boolean(admin) && String(email || '').trim().toLowerCase() === admin;
};
