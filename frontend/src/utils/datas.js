/* ==========================================================
   FUNÇÕES DE DATA
   Tudo calculado no fuso horário de quem esta usando o app,
   para o mês nunca "virar" na hora errada.
   ========================================================== */

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const MESES_CURTOS = [
  'jan', 'fev', 'mar', 'abr', 'mai', 'jun',
  'jul', 'ago', 'set', 'out', 'nov', 'dez',
];

/** Primeiro instante do mês. Ex: (2026, 8) -> 01/09/2026 00:00 */
export const inicioDoMes = (ano, mes) => new Date(ano, mes, 1, 0, 0, 0, 0);

/** Primeiro instante do mês SEGUINTE (usado como limite superior). */
export const fimDoMes = (ano, mes) => new Date(ano, mes + 1, 1, 0, 0, 0, 0);

/** "Setembro de 2026" */
export const rotuloMes = (ano, mes) => `${MESES[mes]} de ${ano}`;

/** "set/26" */
export const rotuloMesCurto = (ano, mes) => `${MESES_CURTOS[mes]}/${String(ano).slice(2)}`;

/** O mês de hoje, como { ano, mês }. */
export const mesAtual = () => {
  const hoje = new Date();
  return { ano: hoje.getFullYear(), mes: hoje.getMonth() };
};

/** Anda para frente ou para tras nos meses. */
export const moverMes = ({ ano, mes }, passos) => {
  const d = new Date(ano, mes + passos, 1);
  return { ano: d.getFullYear(), mes: d.getMonth() };
};

/** Diz se { ano, mês } e o mês corrente. */
export const ehMesAtual = ({ ano, mes }) => {
  const atual = mesAtual();
  return atual.ano === ano && atual.mes === mes;
};

/** Diz se { ano, mês } esta no futuro (para bloquear a seta). */
export const ehFuturo = ({ ano, mes }) => {
  const atual = mesAtual();
  return ano > atual.ano || (ano === atual.ano && mes > atual.mes);
};

/** "13 de setembro" */
export const diaEMes = (data) => {
  const d = new Date(data);
  return `${d.getDate()} de ${MESES[d.getMonth()].toLowerCase()}`;
};

/** "13/09 as 14:32" */
export const dataHora = (data) => {
  const d = new Date(data);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} às ${hh}:${mi}`;
};

/** Data de hoje por extenso: "sabado, 13 de setembro" */
export const hojePorExtenso = () => {
  const hoje = new Date();
  const dias = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const frase = `${dias[hoje.getDay()]}, ${hoje.getDate()} de ${MESES[hoje.getMonth()].toLowerCase()}`;
  // Maiúscula so na primeira letra - o "de" do meio continua minúsculo.
  return frase.charAt(0).toUpperCase() + frase.slice(1);
};

/** Quantos dias já se passaram do mês (para o texto "ate agora"). */
export const diaDoMes = () => new Date().getDate();

export { MESES, MESES_CURTOS };
