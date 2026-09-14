import { MARCOS_INDICACAO } from '../config/programaIndicacao.js';

/** Soma dias grátis ao plano do usuário (estende o fim do teste). */
export const adicionarDiasGratis = (usuario, dias) => {
  const agora = Date.now();
  const atual = usuario.plano?.fimTeste ? new Date(usuario.plano.fimTeste).getTime() : agora;
  const base = atual > agora ? atual : agora; // nunca encurta um prazo já maior
  if (usuario.plano) usuario.plano.fimTeste = new Date(base + dias * 86400000);
  usuario.diasBonus = (usuario.diasBonus || 0) + dias;
};

/**
 * Concede os marcos de indicação recém-alcançados (idempotente).
 * Chame depois de incrementar usuario.totalIndicacoes.
 * Devolve a lista de marcos concedidos agora (para mensagem/registro).
 */
export const aplicarMarcosIndicacao = (usuario) => {
  if (!Array.isArray(usuario.marcosResgatados)) usuario.marcosResgatados = [];
  const jaResgatados = new Set(usuario.marcosResgatados);
  const concedidos = [];

  for (const marco of MARCOS_INDICACAO) {
    if (usuario.totalIndicacoes >= marco.indicados && !jaResgatados.has(marco.indicados)) {
      if (marco.tipo === 'dias') {
        adicionarDiasGratis(usuario, marco.valor);
      } else if (marco.tipo === 'upgrade') {
        // Guardado como crédito; vira upgrade real quando os planos entrarem (Bloco E).
        usuario.bonusUpgradeMeses = (usuario.bonusUpgradeMeses || 0) + marco.valor;
      }
      usuario.marcosResgatados.push(marco.indicados);
      concedidos.push(marco);
    }
  }
  return concedidos;
};
