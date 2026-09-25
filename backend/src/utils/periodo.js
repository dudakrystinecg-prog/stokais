/**
 * LEITURA E VALIDAÇÃO DE PERÍODO
 *
 * Usado pelos relatórios, balanço e financeiro. O frontend manda `inicio` e
 * `fim` como ISO já calculados no fuso de quem usa o app (para o mês não
 * "virar" na hora errada). Aqui só validamos e devolvemos objetos Date.
 *
 * Regras:
 * - nenhuma data enviada  -> assume o mês atual do servidor (compatível com o
 *   comportamento antigo);
 * - só uma das duas datas -> erro 400;
 * - datas inválidas       -> erro 400;
 * - início >= fim         -> erro 400;
 * - intervalo maior que o máximo permitido -> erro 400.
 */

const DIA = 86400000;
/** Teto de segurança: 2 anos. Evita varreduras gigantes por engano ou abuso. */
export const MAX_INTERVALO_DIAS = 731;

const erro400 = (mensagem) => Object.assign(new Error(mensagem), { status: 400 });

/** Existe valor "de verdade" (não é undefined, null ou string vazia)? */
const informado = (valor) => valor !== undefined && valor !== null && String(valor).trim() !== '';

export const lerPeriodo = (query = {}) => {
  const temInicio = informado(query.inicio);
  const temFim = informado(query.fim);

  // Nada enviado: mês atual (comportamento padrão).
  if (!temInicio && !temFim) {
    const agora = new Date();
    return {
      inicio: new Date(agora.getFullYear(), agora.getMonth(), 1),
      fim: new Date(agora.getFullYear(), agora.getMonth() + 1, 1),
    };
  }

  // Só uma das duas datas.
  if (temInicio !== temFim) {
    throw erro400('Período incompleto: envie a data inicial e a final, ou nenhuma das duas.');
  }

  const inicio = new Date(query.inicio);
  const fim = new Date(query.fim);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) {
    throw erro400('Período inválido: as datas enviadas não são válidas.');
  }
  if (inicio.getTime() >= fim.getTime()) {
    throw erro400('Período inválido: a data inicial precisa ser anterior à data final.');
  }
  if (fim.getTime() - inicio.getTime() > MAX_INTERVALO_DIAS * DIA) {
    throw erro400('Período muito grande. Escolha um intervalo de até 2 anos.');
  }

  return { inicio, fim };
};
