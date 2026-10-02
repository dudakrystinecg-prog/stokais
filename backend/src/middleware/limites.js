import rateLimit from 'express-rate-limit';

/* ==========================================================
   LIMITE DE TENTATIVAS
   ----------------------------------------------------------
   Sem isto, alguém poderia testar milhares de senhas ou de
   códigos de convite seguidos até acertar.

   Só as tentativas que DÃO ERRADO contam: quem digita certo
   nunca é bloqueado. O limite é por conexão (IP) e zera sozinho.
   ========================================================== */

const MINUTO = 60 * 1000;

const criarLimite = ({ janelaMin, maximo, mensagem, soErros = true }) =>
  rateLimit({
    windowMs: janelaMin * MINUTO,
    limit: maximo,
    skipSuccessfulRequests: soErros,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ erro: mensagem, codigo: 'MUITAS_TENTATIVAS' }),
  });

/** Login: 10 senhas erradas em 15 minutos. */
export const limiteLogin = criarLimite({
  janelaMin: 15,
  maximo: 10,
  mensagem: 'Muitas tentativas de login. Aguarde 15 minutos e tente de novo.',
});

/** Cadastro: 10 tentativas recusadas (ex.: código de convite errado) por hora. */
export const limiteCadastro = criarLimite({
  janelaMin: 60,
  maximo: 10,
  mensagem: 'Muitas tentativas de cadastro. Aguarde uma hora e tente de novo.',
});

/** Troca de senha logada: 10 senhas atuais erradas em 15 minutos. */
export const limiteTrocaSenha = criarLimite({
  janelaMin: 15,
  maximo: 10,
  mensagem: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.',
});

/** Segundo fator: limita códigos errados e desafios automatizados. */
export const limite2FA = criarLimite({
  janelaMin: 15,
  maximo: 10,
  mensagem: 'Muitas tentativas de verificação. Aguarde 15 minutos e tente novamente.',
});

/** Checkout: evita criação automática de preferências e pagamentos pendentes em massa. */
export const limiteCheckout = criarLimite({
  janelaMin: 10,
  maximo: 10,
  mensagem: 'Muitas tentativas de pagamento. Aguarde alguns minutos e tente novamente.',
  soErros: false,
});

/**
 * Contadores públicos do catálogo (visitas e pedidos): conta tudo, não só erros,
 * para ninguém inflar as estatísticas da loja de outra pessoa com um robô.
 */
export const limiteContadores = criarLimite({
  janelaMin: 10,
  maximo: 60,
  mensagem: 'Muitas requisições. Tente de novo em alguns minutos.',
  soErros: false,
});
