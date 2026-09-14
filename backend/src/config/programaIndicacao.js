/* ==========================================================
   PROGRAMA DE INDICAÇÃO — NÍVEL 1 (todos os usuários)
   ----------------------------------------------------------
   ESTE É O ÚNICO LUGAR para ajustar os marcos de indicação.
   Mude os números aqui e todo o app acompanha.

   Recompensas são SÓ digitais (dias grátis ou upgrade de plano).
   Nunca dinheiro — dinheiro é só do programa Parceiro (Nível 2).

   Cada marco é concedido UMA vez, quando a pessoa alcança
   aquele número de indicados.
   - tipo 'dias'    -> soma dias grátis ao plano
   - tipo 'upgrade' -> guarda meses de upgrade de plano (aplicado
                       quando os planos entrarem, no Bloco E)
   ========================================================== */

export const MARCOS_INDICACAO = [
  { indicados: 3, tipo: 'dias', valor: 15, rotulo: '15 dias grátis' },
  { indicados: 5, tipo: 'dias', valor: 30, rotulo: '1 mês grátis' },
  { indicados: 10, tipo: 'upgrade', valor: 1, rotulo: '1 mês de upgrade de plano' },
];
