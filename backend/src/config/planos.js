/* ==========================================================
   NÍVEIS DE PLANO
   Estrutura mínima criada no C2 (o catálogo completo e os preços
   finais entram no Bloco E). O que importa aqui: existe um nível
   mais alto, e ser Parceiro exige estar nele.

   O pagamento ainda não está ativo — por enquanto o admin marca
   o nível do usuário à mão (Administração).
   ========================================================== */

export const PLANOS = [
  { id: 'gratis', nome: 'Grátis', preco: 0, limites: { produtos: 5, imagens: true } },
  { id: 'essencial', nome: 'Essencial', preco: 13.9, limites: { produtos: 100, imagens: true } },
  { id: 'profissional', nome: 'Profissional', preco: 29.9, trimestral: 75.9, limites: { produtos: 500, imagens: true } },
  { id: 'plus', nome: 'Plus', preco: 49.9, trimestral: 127, limites: { produtos: 1500, imagens: true } },
];

/** Nível necessário para participar do programa Parceiro. */
export const NIVEL_PARCEIRO = 'profissional';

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

export const opcaoDeCobranca = (nivel, periodo = 'mensal') => {
  const plano = acharPlano(nivel);
  if (plano.id === 'gratis') return null;
  if (periodo === 'trimestral' && plano.trimestral) return { plano, valor: plano.trimestral, meses: 3, periodo };
  if (periodo === 'mensal') return { plano, valor: plano.preco, meses: 1, periodo };
  return null;
};
