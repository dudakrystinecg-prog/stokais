/** Dinheiro em centavos para evitar diferenças de arredondamento entre itens. */
export const valorEmCentavos = (valor, rotulo) => {
  const texto = String(valor ?? '0').trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(texto)) {
    const erro = new Error(`${rotulo} deve ser um valor não negativo com até duas casas decimais.`);
    erro.status = 400;
    throw erro;
  }
  const centavos = Math.round(Number(texto) * 100);
  if (!Number.isSafeInteger(centavos)) {
    const erro = new Error(`${rotulo} é grande demais.`);
    erro.status = 400;
    throw erro;
  }
  return centavos;
};

export const precoEmCentavos = (valor) => Math.round(Number(valor) * 100);
export const reaisDeCentavos = (valor) => valor / 100;

/** Reparte centavos pelo peso, sem jogar resíduos numa linha de valor zero. */
export const repartirCentavos = (total, pesos) => {
  const soma = pesos.reduce((acumulado, peso) => acumulado + peso, 0);
  const quotas = pesos.map((peso) => total * (soma ? peso / soma : 1 / pesos.length));
  const partes = quotas.map(Math.floor);
  let restante = total - partes.reduce((acumulado, parte) => acumulado + parte, 0);
  const ordem = pesos.map((_, indice) => indice)
    .filter((indice) => !soma || pesos[indice] > 0)
    .sort((a, b) => (quotas[b] - partes[b]) - (quotas[a] - partes[a]) || b - a);
  for (let indice = 0; restante > 0; indice += 1, restante -= 1) partes[ordem[indice % ordem.length]] += 1;
  return partes;
};
