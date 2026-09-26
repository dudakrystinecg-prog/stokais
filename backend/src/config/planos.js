/* ==========================================================
   NÍVEIS DE PLANO
   Estrutura mínima criada no C2 (o catálogo completo e os preços
   finais entram no Bloco E). O que importa aqui: existe um nível
   mais alto, e ser Parceiro exige estar nele.

   O pagamento ainda não está ativo — por enquanto o admin marca
   o nível do usuário à mão (Administração).
   ========================================================== */

export const PLANOS = [
  { id: 'essencial', nome: 'Essencial', preco: 10, limites: { produtos: 100 } },
  { id: 'profissional', nome: 'Profissional', preco: 29, limites: { produtos: null } },
  { id: 'crescer', nome: 'Crescer', preco: 49.9, limites: { produtos: null } },
];

/** Nível necessário para participar do programa Parceiro. */
export const NIVEL_PARCEIRO = 'profissional';

export const ehNivelValido = (id) => PLANOS.some((p) => p.id === id);

export const acharPlano = (id) => PLANOS.find((plano) => plano.id === id) || PLANOS[0];

/** Durante o teste a pessoa conhece o produto completo. `null` é ilimitado. */
export const limiteProdutosDoUsuario = (usuario) => {
  if (usuario?.plano?.tipo === 'teste') return null;
  return acharPlano(usuario?.plano?.nivel).limites.produtos;
};
