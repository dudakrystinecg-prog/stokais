/* ==========================================================
   NÍVEIS DE PLANO
   Fonte de verdade do servidor para preços, limites, cobrança e
   permissões. O frontend mantém a apresentação correspondente.
   ========================================================== */

export const PLANOS = [
  { id: 'gratis', nome: 'Grátis', preco: 0, limites: { produtos: 5, imagens: true, catalogos: 0 } },
  { id: 'essencial', nome: 'Essencial', preco: 13.9, limites: { produtos: 100, imagens: true, catalogos: 1 } },
  { id: 'profissional', nome: 'Profissional', preco: 29.9, trimestral: 75.9, limites: { produtos: 500, imagens: true, catalogos: 2 } },
  { id: 'plus', nome: 'Plus', preco: 49.9, trimestral: 127, limites: { produtos: 1500, imagens: true, catalogos: 4 } },
];

/** Nível necessário para participar do programa Parceiro. */
export const NIVEL_PARCEIRO = 'profissional';

/** Recursos comerciais. O teste e o acesso vitalício conhecem tudo. */
const RECURSOS_POR_NIVEL = {
  gratis: ['operacao_basica'],
  essencial: ['operacao_basica', 'organizacao', 'catalogo', 'cards', 'servicos'],
  profissional: ['operacao_basica', 'organizacao', 'catalogo', 'cards', 'servicos', 'analises', 'parceiro'],
  plus: ['operacao_basica', 'organizacao', 'catalogo', 'cards', 'servicos', 'analises', 'parceiro', 'importacao'],
};

export const ehNivelValido = (id) => PLANOS.some((p) => p.id === id);

// "crescer" foi o plano Empresa temporário. Quem o tiver continuará no Plus
// até uma futura oferta empresarial existir, sem perder o acesso aos dados.
export const acharPlano = (id) => PLANOS.find((plano) => plano.id === (id === 'crescer' ? 'plus' : id)) || PLANOS[0];

/** Durante o teste a pessoa conhece o produto completo. `null` é ilimitado. */
export const limiteProdutosDoUsuario = (usuario) => {
  if (usuario?.plano?.tipo === 'teste') return null;
  return acharPlano(usuario?.plano?.nivel).limites.produtos;
};

export const podeEnviarImagens = (usuario) =>
  usuario?.plano?.tipo === 'teste' || Boolean(acharPlano(usuario?.plano?.nivel).limites.imagens);

export const limiteCatalogosDoUsuario = (usuario) => {
  if (usuario?.plano?.tipo === 'teste' || usuario?.plano?.tipo === 'vitalicio') return 4;
  return acharPlano(usuario?.plano?.nivel).limites.catalogos || 0;
};

export const temRecurso = (usuario, recurso) => {
  if (usuario?.plano?.tipo === 'teste' || usuario?.plano?.tipo === 'vitalicio') return true;
  if (usuario?.plano?.tipo === 'gratuito') return RECURSOS_POR_NIVEL.gratis.includes(recurso);
  if (usuario?.plano?.tipo !== 'ativo') return false;
  const nivel = usuario?.plano?.nivel === 'crescer' ? 'plus' : usuario?.plano?.nivel;
  return Boolean(RECURSOS_POR_NIVEL[nivel]?.includes(recurso));
};

export const opcaoDeCobranca = (nivel, periodo = 'mensal') => {
  if (!ehNivelValido(nivel)) return null;
  const plano = acharPlano(nivel);
  if (plano.id === 'gratis') return null;
  if (periodo === 'trimestral' && plano.trimestral) return { plano, valor: plano.trimestral, meses: 3, periodo };
  if (periodo === 'mensal') return { plano, valor: plano.preco, meses: 1, periodo };
  return null;
};
