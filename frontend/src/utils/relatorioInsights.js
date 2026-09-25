/**
 * CÁLCULOS DOS RELATÓRIOS AVANÇADOS (funções puras, testáveis)
 *
 * - estoque investido (custo parado em estoque);
 * - enriquecimento dos produtos "sem giro";
 * - sugestões práticas com regras determinísticas (sem IA).
 *
 * Trabalha em centavos onde há soma de dinheiro, para não acumular erro de
 * ponto flutuante. Nunca expõe custo no catálogo público (estes dados só vêm
 * de endpoints autenticados).
 */

const emCentavos = (valor) => Math.round((Number(valor) || 0) * 100);
const emReais = (centavos) => centavos / 100;

/**
 * Custo total parado em um produto.
 * Usa o custo de cada variação quando houver; senão, o custo do produto.
 */
export const custoInvestidoProduto = (produto) => {
  if (!produto) return 0;
  const opcoes = produto.variantes?.length ? produto.variantes : [produto];
  const centavos = opcoes.reduce(
    (soma, opcao) => soma + emCentavos(opcao.precoCusto) * (Number(opcao.quantidadeEstoque) || 0),
    0
  );
  return emReais(centavos);
};

/** Soma o custo investido de todos os produtos (em centavos, para fechar certo). */
export const estoqueInvestidoTotal = (produtos = []) => {
  const centavos = produtos.reduce((soma, produto) => soma + emCentavos(custoInvestidoProduto(produto)), 0);
  return emReais(centavos);
};

/**
 * Enriquece a lista de "produtos parados" (vinda de /estatisticas) com o custo
 * investido de cada um e um rótulo claro. Distingue "nunca vendido" de
 * "não vende há N dias".
 */
export const enriquecerSemGiro = (produtosParados = [], produtos = []) => {
  const porId = new Map(produtos.map((p) => [String(p._id), p]));
  return produtosParados.map((item) => {
    const completo = porId.get(String(item.id));
    return {
      ...item,
      custoInvestido: completo ? custoInvestidoProduto(completo) : null,
      rotuloGiro: item.nuncaVendido
        ? 'Nunca vendido'
        : `Sem vender há ${item.diasSemVender} ${item.diasSemVender === 1 ? 'dia' : 'dias'}`,
    };
  });
};

/**
 * MARGEM LÍQUIDA DA VENDA (após descontos e taxas de pagamento).
 *
 * Usa números já calculados pelo backend: `faturamento` já vem líquido de
 * desconto, e `lucroBruto` já desconta o custo dos produtos, o frete e as
 * TAXAS de pagamento. Não recalcula taxa nenhuma aqui. Atenção: isto é a
 * margem da VENDA — os gastos operacionais do negócio ficam de fora (eles
 * entram no lucro líquido do mês, não na margem por venda).
 *
 * @returns {{ percentual: number, valor: number }} percentual (%) e valor (lucro das vendas)
 */
export const margemLiquida = (resumo = {}) => {
  const faturamento = resumo.faturamento || 0;
  const lucroBruto = resumo.lucroBruto || 0;
  const percentual = faturamento > 0 ? (lucroBruto / faturamento) * 100 : 0;
  return { percentual: Number(percentual.toFixed(1)), valor: lucroBruto };
};

/**
 * SUGESTÕES PRÁTICAS — regras determinísticas.
 *
 * Só sugere quando há dados suficientes (nada de alarme sem base):
 * - concentração e margem exigem pelo menos `minVendas` vendas no período;
 * - cada sugestão tem um texto claro e um nível ('info' | 'atencao').
 *
 * @param {Object} dados
 * @param {Object} dados.relatorio      resposta de /vendas/relatorio (resumo, produtos)
 * @param {Object} dados.estatisticas   resposta de /estatisticas (estoqueBaixo, produtosParados)
 * @param {Object} [dados.financeiro]   resposta de /financeiro (aReceber) — opcional
 * @param {number} [dados.minVendas=5]  mínimo de vendas para sugestões sensíveis a volume
 */
export const gerarSugestoes = ({ relatorio, estatisticas, financeiro, minVendas = 5 } = {}) => {
  const sugestoes = [];
  const resumo = relatorio?.resumo || {};
  const numeroVendas = resumo.numeroVendas || 0;
  const faturamento = resumo.faturamento || 0;

  // 1) Estoque abaixo do mínimo
  const baixo = estatisticas?.estoqueBaixo?.length || 0;
  if (baixo > 0) {
    sugestoes.push({
      tipo: 'estoque-baixo',
      nivel: 'atencao',
      texto: `${baixo} ${baixo === 1 ? 'produto está' : 'produtos estão'} no estoque mínimo ou abaixo. Reponha antes de perder vendas.`,
    });
  }

  // 2) Estoque parado
  const parados = estatisticas?.produtosParados?.length || 0;
  if (parados > 0) {
    sugestoes.push({
      tipo: 'estoque-parado',
      nivel: 'info',
      texto: `${parados} ${parados === 1 ? 'produto está parado' : 'produtos estão parados'} (com estoque, sem vender). Considere divulgar ou fazer promoção.`,
    });
  }

  // 3) Concentração excessiva em um produto (só com volume suficiente)
  const produtos = relatorio?.produtos || [];
  if (numeroVendas >= minVendas && faturamento > 0 && produtos.length > 1) {
    const topo = [...produtos].sort((a, b) => b.faturamento - a.faturamento)[0];
    const participacao = topo.faturamento / faturamento;
    if (participacao >= 0.5) {
      sugestoes.push({
        tipo: 'concentracao',
        nivel: 'info',
        texto: `"${topo.nome}" representa ${Math.round(participacao * 100)}% do faturamento do mês. Diversificar reduz o risco.`,
      });
    }
  }

  // 4) Margem baixa (só com volume suficiente)
  if (numeroVendas >= minVendas && faturamento > 0) {
    const margem = (resumo.lucroBruto || 0) / faturamento;
    if (margem < 0.15) {
      sugestoes.push({
        tipo: 'margem-baixa',
        nivel: 'atencao',
        texto: `Sua margem no mês foi de ${(margem * 100).toFixed(1)}%. Reveja preços ou custos para lucrar mais.`,
      });
    }
  }

  // 5) Contas a receber atrasadas (só se o financeiro trouxe o dado)
  const atrasado = financeiro?.aReceber?.atrasado || 0;
  if (atrasado > 0) {
    sugestoes.push({
      tipo: 'atrasados',
      nivel: 'atencao',
      texto: `Você tem ${atrasado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} em contas a receber atrasadas. Vale cobrar os clientes.`,
    });
  }

  return sugestoes;
};
