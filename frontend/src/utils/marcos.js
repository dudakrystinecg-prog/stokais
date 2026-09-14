/* ==========================================================
   MARCOS DE INDICAÇÃO (cópia do backend, só para exibição)
   Fonte da verdade: backend/src/config/programaIndicacao.js.
   Se mudar lá, mude aqui também.
   ========================================================== */

export const MARCOS_INDICACAO = [
  { indicados: 3, tipo: 'dias', valor: 15, rotulo: '15 dias grátis' },
  { indicados: 5, tipo: 'dias', valor: 30, rotulo: '1 mês grátis' },
  { indicados: 10, tipo: 'upgrade', valor: 1, rotulo: '1 mês de upgrade de plano' },
];

/** Próximo marco ainda não alcançado (ou null se já pegou todos). */
export const proximoMarco = (totalIndicacoes) =>
  MARCOS_INDICACAO.find((m) => totalIndicacoes < m.indicados) || null;
