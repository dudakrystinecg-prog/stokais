/**
 * CÁLCULOS FINANCEIROS DO RELATÓRIO (funções puras, testáveis)
 *
 * Trabalha em centavos para não acumular erro de ponto flutuante e para nunca
 * contar o mesmo custo duas vezes. O CMV é o custo puro do produto vendido
 * (precoCustoUnitario × quantidade) — nunca derivado de Sale.custoTotal, que já
 * inclui frete, outros custos e taxa de pagamento.
 */
import { precoEmCentavos, reaisDeCentavos } from './valoresVenda.js';

export const arred2 = (n) => Number((Number.isFinite(n) ? n : 0).toFixed(2));
/** Percentual seguro (0 quando a base é zero). Aceita valores em centavos. */
export const pct = (parte, base) => (base > 0 ? arred2((parte / base) * 100) : 0);

/** Dia no fuso de Brasília (UTC-3), como 'AAAA-MM-DD' — evita deslocamento por UTC. */
export const chaveDiaBRT = (data) => new Date(new Date(data).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);

/**
 * Soma as métricas de uma lista de vendas, em centavos.
 * Funciona para vendas antigas (1 produto) e vendas novas (com itens).
 */
export const acumularVendas = (vendas = []) => {
  const acc = {
    receitaCent: 0, cmvCent: 0, taxasCent: 0, custoFreteCent: 0, outrosCustosCent: 0,
    descontosCent: 0, acrescimosCent: 0, subtotalCent: 0, lucroCent: 0, unidades: 0, numeroVendas: 0,
  };
  for (const v of vendas) {
    acc.receitaCent += precoEmCentavos(v.faturamento || 0);
    acc.lucroCent += precoEmCentavos(v.lucro || 0);
    acc.taxasCent += precoEmCentavos(v.taxaPagamento || 0);
    acc.custoFreteCent += precoEmCentavos(v.custoFrete || 0);
    acc.outrosCustosCent += precoEmCentavos(v.outrosCustos || 0);
    acc.descontosCent += precoEmCentavos(v.desconto || 0);
    acc.acrescimosCent += precoEmCentavos(v.acrescimo || 0);
    const subtotal = v.subtotalProdutos || ((v.faturamento || 0) + (v.desconto || 0) - (v.acrescimo || 0) - (v.freteCobrado || 0));
    acc.subtotalCent += precoEmCentavos(subtotal);
    acc.numeroVendas += 1;
    if (v.itens?.length) {
      for (const it of v.itens) {
        acc.cmvCent += precoEmCentavos(it.precoCustoUnitario || 0) * (it.quantidade || 0);
        acc.unidades += it.quantidade || 0;
      }
    } else {
      acc.cmvCent += precoEmCentavos(v.precoCustoUnitario || 0) * (v.quantidade || 0);
      acc.unidades += v.quantidade || 0;
    }
  }
  return acc;
};

/** Explica, em valores reconciliaveis, como o lucro final da venda foi formado. */
export const comporLucroVenda = (venda = {}) => {
  const itens = venda.itens?.length ? venda.itens : [venda];
  const cmvCent = itens.reduce(
    (total, item) => total + precoEmCentavos(item.precoCustoUnitario || 0) * (item.quantidade || 0),
    0
  );
  const receitaCent = precoEmCentavos(venda.faturamento || 0);
  const descontoCent = precoEmCentavos(venda.desconto || 0);
  const acrescimoCent = precoEmCentavos(venda.acrescimo || 0);
  const freteCobradoCent = precoEmCentavos(venda.freteCobrado || 0);
  const custoFreteCent = precoEmCentavos(venda.custoFrete || 0);
  const outrosCustosCent = precoEmCentavos(venda.outrosCustos || 0);
  const taxaPagamentoCent = precoEmCentavos(venda.taxaPagamento || 0);
  const subtotalInformadoCent = precoEmCentavos(venda.subtotalProdutos || 0);
  const subtotalCent = subtotalInformadoCent || (receitaCent + descontoCent - acrescimoCent - freteCobradoCent);
  const lucroCalculadoCent = receitaCent - cmvCent - custoFreteCent - outrosCustosCent - taxaPagamentoCent;
  const lucroRegistradoCent = precoEmCentavos(venda.lucro || 0);

  return {
    subtotalProdutos: reaisDeCentavos(subtotalCent),
    custoProdutos: reaisDeCentavos(cmvCent),
    margemProdutos: reaisDeCentavos(subtotalCent - cmvCent),
    lucroProdutos: reaisDeCentavos(subtotalCent - descontoCent + acrescimoCent - cmvCent),
    desconto: reaisDeCentavos(descontoCent),
    acrescimo: reaisDeCentavos(acrescimoCent),
    freteCobrado: reaisDeCentavos(freteCobradoCent),
    custoFrete: reaisDeCentavos(custoFreteCent),
    outrosCustos: reaisDeCentavos(outrosCustosCent),
    taxaPagamento: reaisDeCentavos(taxaPagamentoCent),
    faturamento: reaisDeCentavos(receitaCent),
    lucroFinal: reaisDeCentavos(lucroCalculadoCent),
    divergencia: reaisDeCentavos(lucroRegistradoCent - lucroCalculadoCent),
  };
};

/**
 * Monta o bloco `eficiencia` (em reais) a partir das métricas acumuladas e das
 * despesas operacionais (em centavos). Nunca gera NaN/Infinity.
 */
export const construirEficiencia = (acc, despesasCent = 0) => {
  const receita = acc.receitaCent;
  const cmv = acc.cmvCent;
  const taxas = acc.taxasCent;
  const custosVenda = acc.custoFreteCent + acc.outrosCustosCent;
  const descontos = acc.descontosCent;
  const lucroBruto = receita - cmv;
  const lucroAposTaxas = lucroBruto - taxas;
  const lucroOperacional = receita - cmv - taxas - custosVenda - despesasCent;
  const lucroLiquido = lucroOperacional; // ainda não há impostos/juros cadastrados
  return {
    receita: reaisDeCentavos(receita),
    cmv: { valor: reaisDeCentavos(cmv), percentual: pct(cmv, receita) },
    taxasPagamento: { valor: reaisDeCentavos(taxas), percentual: pct(taxas, receita) },
    custosDaVenda: { valor: reaisDeCentavos(custosVenda), percentual: pct(custosVenda, receita) },
    despesasOperacionais: { valor: reaisDeCentavos(despesasCent), percentual: pct(despesasCent, receita) },
    descontos: { valor: reaisDeCentavos(descontos), percentualSobreSubtotal: pct(descontos, acc.subtotalCent) },
    lucroBruto: { valor: reaisDeCentavos(lucroBruto), percentual: pct(lucroBruto, receita) },
    lucroAposTaxas: { valor: reaisDeCentavos(lucroAposTaxas), percentual: pct(lucroAposTaxas, receita) },
    lucroOperacional: { valor: reaisDeCentavos(lucroOperacional), percentual: pct(lucroOperacional, receita) },
    lucroLiquido: { valor: reaisDeCentavos(lucroLiquido), percentual: pct(lucroLiquido, receita) },
    metodologia: {
      lucroLiquidoInclui: ['CMV', 'taxas de pagamento', 'frete pago', 'outros custos da venda', 'gastos operacionais'],
      naoInclui: ['impostos não cadastrados', 'juros não cadastrados'],
    },
  };
};

/** Variação percentual com as regras de base zero (0 / 100 / -100). */
export const variacao = (atual, anterior) => {
  if (anterior === 0) return atual === 0 ? 0 : (atual > 0 ? 100 : -100);
  return Number((((atual - anterior) / Math.abs(anterior)) * 100).toFixed(1));
};

/** Totais de um período para a comparação (usa métricas + eficiência já calculadas). */
export const totaisDoPeriodo = (acc, eficiencia) => ({
  faturamento: reaisDeCentavos(acc.receitaCent),
  lucroLiquido: eficiencia.lucroLiquido.valor,
  numeroVendas: acc.numeroVendas,
  unidades: acc.unidades,
  ticketMedio: acc.numeroVendas > 0 ? arred2(acc.receitaCent / acc.numeroVendas / 100) : 0,
});
