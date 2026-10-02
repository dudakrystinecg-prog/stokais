import jwt from 'jsonwebtoken';
import { customAlphabet } from 'nanoid';

const alfabeto = 'abcdefghijkmnopqrstuvwxyz23456789';
export const gerarCodigo = customAlphabet(alfabeto, 8);

export const COOKIE_SESSAO = 'stokais_session';
const DURACAO_COOKIE = 30 * 24 * 60 * 60 * 1000;

export const opcoesCookieSessao = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: DURACAO_COOKIE,
});

export const definirCookieSessao = (res, token) =>
  res.cookie(COOKIE_SESSAO, token, opcoesCookieSessao());

export const limparCookieSessao = (res) =>
  res.clearCookie(COOKIE_SESSAO, { ...opcoesCookieSessao(), maxAge: undefined });

/** Cria o "cracha" digital que prova quem e a pessoa. */
export const gerarToken = (usuario) => {
  const id = usuario?._id || usuario;
  const versaoSessao = Number(usuario?.versaoSessao || 0);
  return jwt.sign(
    { tipo: 'sessao', id, versaoSessao },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES || '30d' }
  );
};

export const gerarDesafio2FA = (usuario) => jwt.sign(
  {
    tipo: 'login_2fa',
    id: usuario._id,
    versaoSessao: Number(usuario.versaoSessao || 0),
  },
  process.env.JWT_SECRET,
  { algorithm: 'HS256', expiresIn: '5m' }
);

/** Transforma "Loja da Duda" em "loja-da-duda" para usar no link público. */
export const criarSlug = (texto) =>
  (texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 40);

/**
 * Transforma o que a pessoa digitou numa busca segura e sem acento.
 * - Escapa caracteres especiais: "(" ou "*" nao quebram nem travam a busca.
 * - Cada vogal aceita suas versoes acentuadas: "cilios" encontra "Cílios".
 * - Limita o tamanho para evitar buscas abusivas.
 */
const VARIANTES = { a: 'aáàâãä', e: 'eéèêë', i: 'iíìîï', o: 'oóòôõö', u: 'uúùûü', c: 'cç' };

export const regexDeBusca = (termo) => {
  const base = String(termo ?? '')
    .slice(0, 60)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
  const escapado = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const padrao = escapado.replace(/[aeiouc]/g, (letra) => `[${VARIANTES[letra]}]`);
  return new RegExp(padrao, 'i');
};

/** Remove campos sigilosos antes de mandar o usuário para o frontend. */
export const usuarioPublico = (u) => ({
  id: u._id,
  nome: u.nome,
  email: u.email,
  slug: u.slug,
  loja: u.loja,
  plano: u.plano,
  catalogoAtivo: u.catalogoAtivo,
  metaLucroMensal: u.metaLucroMensal || 0,
  diasProdutoParado: u.diasProdutoParado || 30,
  codigoIndicacao: u.codigoIndicacao,
  totalIndicacoes: u.totalIndicacoes,
  diasBonus: u.diasBonus,
  bonusUpgradeMeses: u.bonusUpgradeMeses || 0,
  parceiroStatus: u.parceiro?.status || 'nenhum',
  doisFatoresAtivo: Boolean(u.doisFatores?.ativo),
  isAdmin: u.isAdmin,
  temAcesso: u.temAcesso(),
});

/** Número com a palavra no singular ou plural certo: plural(3, 'unidade', 'unidades') -> "3 unidades". */
export const plural = (n, singular, formaPlural) => `${n} ${Number(n) === 1 ? singular : formaPlural}`;

/** Valor em reais no formato brasileiro: 37.8 -> "R$ 37,80". */
export const reais = (valor) =>
  (Number(valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
