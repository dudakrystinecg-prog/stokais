/* ==========================================================
   NÍVEIS DE PLANO
   Estrutura mínima criada no C2 (o catálogo completo e os preços
   finais entram no Bloco E). O que importa aqui: existe um nível
   mais alto, e ser Parceiro exige estar nele.

   O pagamento ainda não está ativo — por enquanto o admin marca
   o nível do usuário à mão (Administração).
   ========================================================== */

export const PLANOS = [
  { id: 'essencial', nome: 'Essencial', preco: 10 },
  { id: 'profissional', nome: 'Profissional', preco: 29 },
  { id: 'crescer', nome: 'Crescer', preco: 49.9 },
];

/** Nível necessário para participar do programa Parceiro. */
export const NIVEL_PARCEIRO = 'profissional';

export const ehNivelValido = (id) => PLANOS.some((p) => p.id === id);
