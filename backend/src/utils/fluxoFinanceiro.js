import { precoEmCentavos, reaisDeCentavos } from './valoresVenda.js';

export const resumirLancamentos = (lancamentos = []) => {
  let entradasCent = 0; let saidasCent = 0; let impactoCent = 0;
  for (const item of lancamentos) {
    const valor = precoEmCentavos(item.valor || 0);
    if (item.tipo === 'entrada') { entradasCent += valor; if (item.impactaLucro) impactoCent += valor; }
    else if (item.tipo === 'saida') { saidasCent += valor; if (item.impactaLucro) impactoCent -= valor; }
  }
  return { entradas: reaisDeCentavos(entradasCent), saidas: reaisDeCentavos(saidasCent), impactoLiquido: reaisDeCentavos(impactoCent) };
};

export const aplicarAjuste = (lucro, resumo, considerar) =>
  reaisDeCentavos(precoEmCentavos(lucro || 0) + (considerar ? precoEmCentavos(resumo?.impactoLiquido || 0) : 0));
