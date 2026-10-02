import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { temRecurso } from '../config/planos.js';
import { COOKIE_SESSAO, definirCookieSessao, gerarToken } from '../utils/helpers.js';

const lerCookie = (req, nome) => {
  const prefixo = `${nome}=`;
  const item = String(req.headers.cookie || '')
    .split(';')
    .map((parte) => parte.trim())
    .find((parte) => parte.startsWith(prefixo));
  if (!item) return '';
  try { return decodeURIComponent(item.slice(prefixo.length)); } catch { return ''; }
};

const origemConfiavel = (req) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return true;
  if (req.get('sec-fetch-site') === 'cross-site') return false;
  const origem = req.get('origin');
  if (!origem) return true;
  try {
    return origem === new URL(process.env.CLIENT_URL).origin;
  } catch {
    return process.env.NODE_ENV !== 'production';
  }
};

/**
 * PORTEIRO: confere o "cracha" (token) antes de deixar entrar.
 * Se estiver tudo certo, coloca os dados do usuário em req.user.
 */
export const protegido = async (req, res, next) => {
  try {
    const cabecalho = req.headers.authorization || '';
    const tokenCookie = lerCookie(req, COOKIE_SESSAO);
    const tokenBearer = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : '';
    const token = tokenCookie || tokenBearer;
    if (!token) {
      return res.status(401).json({ erro: 'Você precisa estar logado para acessar isso.' });
    }

    if (tokenCookie && !origemConfiavel(req)) {
      return res.status(403).json({ erro: 'Origem da requisição não permitida.' });
    }

    const dados = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    // Tokens públicos de orçamento usam a mesma chave, mas nunca são sessões.
    // Tokens antigos não tinham o campo `tipo` e continuam válidos durante a migração.
    if (dados.tipo && dados.tipo !== 'sessao') {
      return res.status(401).json({ erro: 'Sessão inválida ou expirada. Faça login novamente.' });
    }

    const usuario = await User.findById(dados.id).select('+versaoSessao');
    if (!usuario) {
      return res.status(401).json({ erro: 'Usuário não encontrado.' });
    }
    if (Number(dados.versaoSessao || 0) !== Number(usuario.versaoSessao || 0)) {
      return res.status(401).json({ erro: 'Sessão encerrada. Faça login novamente.' });
    }

    if (usuario.plano?.tipo === 'teste' && usuario.plano.fimTeste && usuario.plano.fimTeste <= new Date()) {
      usuario.plano.tipo = 'gratuito';
      usuario.plano.nivel = 'gratis';
      usuario.catalogoAtivo = false;
      await usuario.save();
    }

    if (usuario.plano?.tipo === 'ativo' && usuario.plano.pagoAte && usuario.plano.pagoAte <= new Date()) {
      usuario.plano.tipo = 'expirado';
      usuario.catalogoAtivo = false;
      await usuario.save();
    }

    req.user = usuario;
    // Converte silenciosamente o antigo Bearer salvo no navegador em cookie seguro.
    if (!tokenCookie && tokenBearer) definirCookieSessao(res, gerarToken(usuario));
    next();
  } catch {
    return res.status(401).json({ erro: 'Sessão inválida ou expirada. Faça login novamente.' });
  }
};

/** So deixa passar quem for administrador. */
export const somenteAdmin = (req, res, next) => {
  if (!req.user?.isAdmin) {
    return res.status(403).json({ erro: 'Acesso restrito ao administrador.' });
  }
  next();
};

/** Bloqueia quem esta com o teste vencido e não pagou. */
export const assinaturaAtiva = (req, res, next) => {
  if (!req.user.temAcesso()) {
    return res.status(402).json({
      erro: 'Seu período de teste terminou. Assine para continuar usando.',
      codigo: 'ASSINATURA_NECESSARIA',
    });
  }
  next();
};

/** Exige um recurso do plano, depois que o middleware `protegido` carregou o usuário. */
export const requerRecurso = (recurso) => (req, res, next) => {
  if (!temRecurso(req.user, recurso)) {
    return res.status(403).json({
      erro: 'Este recurso não está incluído no seu plano atual.',
      codigo: 'RECURSO_DO_PLANO',
      recurso,
    });
  }
  next();
};
