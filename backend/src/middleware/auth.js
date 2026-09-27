import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { temRecurso } from '../config/planos.js';

/**
 * PORTEIRO: confere o "cracha" (token) antes de deixar entrar.
 * Se estiver tudo certo, coloca os dados do usuário em req.user.
 */
export const protegido = async (req, res, next) => {
  try {
    const cabecalho = req.headers.authorization || '';
    if (!cabecalho.startsWith('Bearer ')) {
      return res.status(401).json({ erro: 'Você precisa estar logado para acessar isso.' });
    }

    const token = cabecalho.split(' ')[1];
    const dados = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

    const usuario = await User.findById(dados.id);
    if (!usuario) {
      return res.status(401).json({ erro: 'Usuário não encontrado.' });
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
