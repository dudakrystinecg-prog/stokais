import mongoose from 'mongoose';
import Sale from '../models/Sale.js';
import Product from '../models/Product.js';
import StockMovement from '../models/StockMovement.js';
import Expense from '../models/Expense.js';
import CashEntry from '../models/CashEntry.js';
import User from '../models/User.js';
import ServiceOrder from '../models/ServiceOrder.js';
import { plural, regexDeBusca } from '../utils/helpers.js';
import { valorEmCentavos, precoEmCentavos, reaisDeCentavos, repartirCentavos } from '../utils/valoresVenda.js';
import { lerPeriodo } from '../utils/periodo.js';
import { acumularVendas, comporLucroVenda, construirEficiencia, totaisDoPeriodo, variacao, chaveDiaBRT, arred2 } from '../utils/relatorioFinanceiro.js';
import { resumirLancamentos, aplicarAjuste } from '../utils/fluxoFinanceiro.js';

/** Um valor de filtro "vale"? (não vazio e diferente de "todos"). */
const filtroValido = (valor) => {
  const texto = String(valor ?? '').trim();
  return texto && texto.toLowerCase() !== 'todos' ? texto : '';
};

/**
 * Monta as cláusulas de filtro do histórico de vendas (busca/canal/pagamento/categoria).
 * Retorna { clausula, aplicados } — a mesma cláusula vale para lista, resumo, gráfico,
 * top produtos e comparação anterior (só o período muda).
 */
const filtrosDeVendas = (query) => {
  const busca = String(query.busca ?? '').trim();
  const canal = filtroValido(query.canal);
  const pagamento = filtroValido(query.pagamento);
  const categoria = filtroValido(query.categoria);

  const clausulas = [];
  if (busca) {
    const rx = regexDeBusca(busca);
    clausulas.push({ $or: [
      { nomeProduto: rx },
      { 'itens.nomeProduto': rx },
      { nomeCliente: rx },
      { observacao: rx },
    ] });
  }
  if (canal) clausulas.push({ canalVenda: canal });
  if (pagamento) {
    clausulas.push({ $or: [
      { formaPagamento: pagamento },
      { 'pagamentos.formaPagamento': pagamento },
      { 'pagamentos.recebimentos.formaPagamento': pagamento },
    ] });
  }
  if (categoria) {
    clausulas.push({ $or: [
      { categoria },
      { 'itens.categoria': categoria },
    ] });
  }

  return {
    clausula: clausulas.length ? { $and: clausulas } : {},
    aplicados: { busca, canal, pagamento, categoria },
  };
};

/** Arredonda para centavos. */
const arred = (n) => Number((n || 0).toFixed(2));

/** Reparte um total em centavos por pesos, preservando o sinal (lucro pode ser negativo). */
const ratearComSinal = (totalCentavos, pesos) => {
  const sinal = totalCentavos < 0 ? -1 : 1;
  return repartirCentavos(Math.abs(totalCentavos), pesos).map((parte) => parte * sinal);
};

/** Soma os totais de uma lista de vendas. */
const somar = (vendas) =>
  vendas.reduce(
    (acc, v) => {
      acc.faturamento += v.faturamento;
      acc.custo += v.custoTotal;
      acc.lucro += v.lucro;
      acc.unidades += v.quantidade;
      acc.numeroVendas += 1;
      return acc;
    },
    { faturamento: 0, custo: 0, lucro: 0, unidades: 0, numeroVendas: 0 }
  );

/**
 * BALANÇO DO MÊS
 * GET /api/vendas/balanco?inicio=...&fim=...
 */
export const balancoMensal = async (req, res, next) => {
  try {
    const { inicio, fim } = lerPeriodo(req.query);

    // Mesmo intervalo, mas no mês anterior - para comparar.
    const duracao = fim - inicio;
    const inicioAnterior = new Date(inicio.getFullYear(), inicio.getMonth() - 1, inicio.getDate());
    const fimAnterior = new Date(inicio);

    // Filtros opcionais (valem para lista, resumo, gráfico, top produtos e período anterior).
    const { clausula, aplicados } = filtrosDeVendas(req.query);

    const [vendas, vendasAnteriores] = await Promise.all([
      Sale.find({ dono: req.user._id, data: { $gte: inicio, $lt: fim }, ...clausula }).sort('-data'),
      Sale.find({ dono: req.user._id, data: { $gte: inicioAnterior, $lt: fimAnterior }, ...clausula }),
    ]);

    const atual = somar(vendas);
    const anterior = somar(vendasAnteriores);
    const composicaoPeriodo = vendas.reduce((acc, venda) => {
      const composicao = comporLucroVenda(venda);
      for (const campo of Object.keys(acc)) acc[campo] += composicao[campo] || 0;
      return acc;
    }, {
      subtotalProdutos: 0, custoProdutos: 0, margemProdutos: 0, lucroProdutos: 0, desconto: 0, acrescimo: 0,
      freteCobrado: 0, custoFrete: 0, outrosCustos: 0, taxaPagamento: 0,
      faturamento: 0, lucroFinal: 0, divergencia: 0,
    });

    /* --- Variação em relacao ao mês passado --- */
    const variacao = (agora, antes) => {
      if (antes === 0) return agora > 0 ? 100 : 0;
      return Number((((agora - antes) / Math.abs(antes)) * 100).toFixed(1));
    };

    /* --- Lucro dia a dia, para o mini gráfico --- */
    const diasNoPeriodo = Math.max(1, Math.round(duracao / 86400000));
    const porDia = Array.from({ length: diasNoPeriodo }, (_, i) => {
      const dia = new Date(inicio);
      dia.setDate(inicio.getDate() + i);
      return { dia: dia.getDate(), data: dia.toISOString(), lucro: 0, faturamento: 0, unidades: 0 };
    });

    vendas.forEach((v) => {
      const indice = Math.floor((new Date(v.data) - inicio) / 86400000);
      if (porDia[indice]) {
        porDia[indice].lucro += v.lucro;
        porDia[indice].faturamento += v.faturamento;
        porDia[indice].unidades += v.quantidade;
      }
    });
    porDia.forEach((d) => {
      d.lucro = arred(d.lucro);
      d.faturamento = arred(d.faturamento);
    });

    /* --- Produtos que mais venderam no período --- */
    const agrupado = new Map();
    vendas.forEach((v) => {
      const linhas = v.itens?.length ? v.itens : [v];
      linhas.forEach((linha) => {
      const chave = String(linha.produto || linha.nomeProduto);
      const item = agrupado.get(chave) || {
        nome: linha.nomeProduto,
        foto: linha.fotoProduto,
        unidades: 0,
        lucro: 0,
        faturamento: 0,
      };
      item.unidades += linha.quantidade;
      item.lucro += linha.lucro;
      item.faturamento += linha.faturamento;
      agrupado.set(chave, item);
      });
    });

    const topProdutos = [...agrupado.values()]
      .map((p) => ({ ...p, lucro: arred(p.lucro), faturamento: arred(p.faturamento) }))
      .sort((a, b) => b.lucro - a.lucro)
      .slice(0, 5);

    /* --- Melhor dia do período --- */
    const melhorDia = porDia.reduce((a, b) => (b.lucro > a.lucro ? b : a), porDia[0]);

    res.json({
      periodo: { inicio, fim },
      resumo: {
        lucro: arred(atual.lucro),
        faturamento: arred(atual.faturamento),
        custo: arred(atual.custo),
        unidades: atual.unidades,
        numeroVendas: atual.numeroVendas,
        ticketMedio: atual.numeroVendas ? arred(atual.faturamento / atual.numeroVendas) : 0,
        lucroMedio: atual.numeroVendas ? arred(atual.lucro / atual.numeroVendas) : 0,
        composicaoLucro: Object.fromEntries(
          Object.entries(composicaoPeriodo).map(([campo, valor]) => [campo, arred(valor)])
        ),
      },
      mesAnterior: {
        lucro: arred(anterior.lucro),
        faturamento: arred(anterior.faturamento),
        unidades: anterior.unidades,
        variacaoLucro: variacao(atual.lucro, anterior.lucro),
        variacaoFaturamento: variacao(atual.faturamento, anterior.faturamento),
      },
      porDia,
      melhorDia: melhorDia && melhorDia.lucro > 0 ? melhorDia : null,
      topProdutos,
      vendas: vendas.slice(0, 100).map((venda) => ({
        ...venda.toObject(),
        composicaoLucro: comporLucroVenda(venda),
      })),
      filtrosAplicados: aplicados,
    });
  } catch (erro) {
    next(erro);
  }
};

/**
 * RELATÓRIO DO MÊS (Bloco A, item 5)
 * GET /api/vendas/relatorio?inicio=&fim=
 * Lucro por canal, por forma de pagamento, e o lucro líquido (bruto − gastos).
 */
export const relatorioMensal = async (req, res, next) => {
  try {
    const { inicio, fim } = lerPeriodo(req.query);
    const dono = req.user._id;

    // Período imediatamente anterior de mesma duração (para comparação).
    const duracao = fim.getTime() - inicio.getTime();
    const inicioAnterior = new Date(inicio.getTime() - duracao);

    const [vendas, gastos, vendasAnteriores, gastosAnteriores, produtosAtivos, ajustesAtuais, ajustesAnteriores, usuario] = await Promise.all([
      Sale.find({ dono, data: { $gte: inicio, $lt: fim } }).lean(),
      Expense.find({ dono, data: { $gte: inicio, $lt: fim } }).select('valor categoria data').lean(),
      Sale.find({ dono, data: { $gte: inicioAnterior, $lt: inicio } }).lean(),
      Expense.find({ dono, data: { $gte: inicioAnterior, $lt: inicio } }).select('valor data').lean(),
      Product.find({ dono, arquivado: { $ne: true } }).select('quantidadeEstoque').lean(),
      CashEntry.find({ dono, impactaLucro: true, data: { $gte: inicio, $lt: fim } }).lean(),
      CashEntry.find({ dono, impactaLucro: true, data: { $gte: inicioAnterior, $lt: inicio } }).lean(),
      User.findById(dono).select('incluirLancamentosManuaisNoLucro').lean(),
    ]);
    const considerarAjustes = Boolean(usuario?.incluirLancamentosManuaisNoLucro);
    const resumoAjustes = resumirLancamentos(ajustesAtuais);
    const resumoAjustesAnterior = resumirLancamentos(ajustesAnteriores);

    const faturamento = vendas.reduce((s, v) => s + v.faturamento, 0);
    const totalGastos = gastos.reduce((s, g) => s + g.valor, 0);

    // Agrupa lucro e faturamento por um campo (canal ou forma de pagamento).
    const agrupar = (campo) => {
      const mapa = new Map();
      for (const v of vendas) {
        const chave = v[campo] || 'Outro';
        const item = mapa.get(chave) || { rotulo: chave, lucro: 0, faturamento: 0, vendas: 0 };
        item.lucro += v.lucro;
        item.faturamento += v.faturamento;
        item.vendas += 1;
        mapa.set(chave, item);
      }
      return [...mapa.values()]
        .map((i) => ({ ...i, lucro: arred(i.lucro), faturamento: arred(i.faturamento) }))
        .sort((a, b) => b.lucro - a.lucro);
    };

    const gastosPorCategoria = (() => {
      const mapa = new Map();
      for (const g of gastos) mapa.set(g.categoria, (mapa.get(g.categoria) || 0) + g.valor);
      return [...mapa.entries()]
        .map(([rotulo, valor]) => ({ rotulo, valor: arred(valor) }))
        .sort((a, b) => b.valor - a.valor);
    })();

    /**
     * POR FORMA DE PAGAMENTO — com rateio para vendas divididas.
     *
     * Regra determinística (em centavos):
     * - Venda SEM `pagamentos` (histórico antigo): todo o faturamento e o lucro
     *   vão para `formaPagamento`.
     * - Venda COM `pagamentos`: faturamento e lucro são repartidos entre as
     *   partes usando `parte.valor` como peso (repartirCentavos garante que a
     *   soma feche exatamente com o total, sem duplicar nem perder centavos).
     *   O lucro já vem líquido das taxas de pagamento (a taxa entra no custo da
     *   venda), então é rateado proporcionalmente junto com o resto.
     * - `vendas`: número de vendas que tocaram aquela forma. Uma venda dividida
     *   em duas formas conta 1 em CADA forma (por isso a soma de `vendas` por
     *   forma pode ser maior que o total de vendas do período).
     */
    const porPagamento = (() => {
      const mapa = new Map();
      const acrescentar = (forma, faturamentoCent, lucroCent) => {
        const chave = forma || 'Outro';
        const item = mapa.get(chave) || { rotulo: chave, faturamentoCent: 0, lucroCent: 0, vendas: 0 };
        item.faturamentoCent += faturamentoCent;
        item.lucroCent += lucroCent;
        mapa.set(chave, item);
        return item;
      };
      for (const v of vendas) {
        const faturamentoCent = precoEmCentavos(v.faturamento);
        const lucroCent = precoEmCentavos(v.lucro);
        if (v.pagamentos?.length) {
          const pesos = v.pagamentos.map((parte) => Math.max(0, precoEmCentavos(parte.valor)));
          const fatRateado = repartirCentavos(faturamentoCent, pesos);
          const lucroRateado = ratearComSinal(lucroCent, pesos);
          const formasContadas = new Set();
          v.pagamentos.forEach((parte, indice) => {
            const item = acrescentar(parte.formaPagamento, fatRateado[indice], lucroRateado[indice]);
            if (!formasContadas.has(item.rotulo)) { item.vendas += 1; formasContadas.add(item.rotulo); }
          });
        } else {
          acrescentar(v.formaPagamento, faturamentoCent, lucroCent).vendas += 1;
        }
      }
      return [...mapa.values()]
        .map((i) => ({ rotulo: i.rotulo, lucro: reaisDeCentavos(i.lucroCent), faturamento: reaisDeCentavos(i.faturamentoCent), vendas: i.vendas }))
        .sort((a, b) => b.lucro - a.lucro);
    })();

    // Ranking de produtos DO MÊS (soma itens do carrinho e vendas antigas de 1 produto).
    const porProduto = new Map();
    const somarProduto = (chave, nome, quantidade, fatura, lucroItem) => {
      if (!chave) return;
      const item = porProduto.get(chave) || { id: chave, nome, quantidade: 0, faturamento: 0, lucro: 0 };
      item.quantidade += quantidade || 0;
      item.faturamento += fatura || 0;
      item.lucro += lucroItem || 0;
      porProduto.set(chave, item);
    };
    for (const v of vendas) {
      if (v.itens?.length) {
        for (const it of v.itens) {
          somarProduto(it.produto ? String(it.produto) : it.nomeProduto, it.nomeProduto, it.quantidade, it.faturamento, it.lucro);
        }
      } else {
        somarProduto(v.produto ? String(v.produto) : v.nomeProduto, v.nomeProduto, v.quantidade, v.faturamento, v.lucro);
      }
    }
    const produtos = [...porProduto.values()].map((i) => ({
      ...i, faturamento: arred(i.faturamento), lucro: arred(i.lucro),
    }));

    /* ===================== BLOCOS NOVOS (aditivos) ===================== */

    const gastosCent = gastos.reduce((s, g) => s + precoEmCentavos(g.valor || 0), 0);
    const gastosAnterioresCent = gastosAnteriores.reduce((s, g) => s + precoEmCentavos(g.valor || 0), 0);

    // Objetivo 1 — composição financeira (CMV puro; sem contar taxa/frete duas vezes).
    const accAtual = acumularVendas(vendas);
    const eficiencia = construirEficiencia(accAtual, gastosCent);
    const lucroAntesAjustes = eficiencia.lucroLiquido.valor;
    eficiencia.lucroLiquido.valor = aplicarAjuste(lucroAntesAjustes, resumoAjustes, considerarAjustes);
    eficiencia.lucroLiquido.percentual = eficiencia.receita > 0 ? arred2((eficiencia.lucroLiquido.valor / eficiencia.receita) * 100) : 0;

    // Objetivo 2 — comparação com o período anterior (mesmas regras, só muda o período).
    const accAnterior = acumularVendas(vendasAnteriores);
    const eficienciaAnterior = construirEficiencia(accAnterior, gastosAnterioresCent);
    eficienciaAnterior.lucroLiquido.valor = aplicarAjuste(eficienciaAnterior.lucroLiquido.valor, resumoAjustesAnterior, considerarAjustes);
    eficienciaAnterior.lucroLiquido.percentual = eficienciaAnterior.receita > 0 ? arred2((eficienciaAnterior.lucroLiquido.valor / eficienciaAnterior.receita) * 100) : 0;
    const totaisAtual = totaisDoPeriodo(accAtual, eficiencia);
    const totaisAnterior = totaisDoPeriodo(accAnterior, eficienciaAnterior);
    const comparacaoAnterior = {
      periodo: { inicio: inicioAnterior, fim: inicio },
      atual: totaisAtual,
      anterior: totaisAnterior,
      variacoes: {
        faturamento: variacao(totaisAtual.faturamento, totaisAnterior.faturamento),
        lucroLiquido: variacao(totaisAtual.lucroLiquido, totaisAnterior.lucroLiquido),
        numeroVendas: variacao(totaisAtual.numeroVendas, totaisAnterior.numeroVendas),
        unidades: variacao(totaisAtual.unidades, totaisAnterior.unidades),
        ticketMedio: variacao(totaisAtual.ticketMedio, totaisAnterior.ticketMedio),
      },
    };

    // Objetivo 3 — resultado por categoria (lucro líquido rateado reconcilia com resumo).
    const categoriaMapa = new Map();
    const acrescentarCategoria = (rotulo, fatCent, cmvCent, lucroCent, unidades) => {
      const chave = rotulo || 'Sem categoria';
      const item = categoriaMapa.get(chave) || { rotulo: chave, fatCent: 0, cmvCent: 0, lucroCent: 0, unidades: 0, vendas: 0 };
      item.fatCent += fatCent; item.cmvCent += cmvCent; item.lucroCent += lucroCent; item.unidades += unidades;
      categoriaMapa.set(chave, item);
      return item.rotulo;
    };
    for (const v of vendas) {
      if (v.itens?.length) {
        const categoriasDaVenda = new Set();
        for (const it of v.itens) {
          const rotulo = acrescentarCategoria(it.categoria, precoEmCentavos(it.faturamento || 0), precoEmCentavos(it.precoCustoUnitario || 0) * (it.quantidade || 0), precoEmCentavos(it.lucro || 0), it.quantidade || 0);
          categoriasDaVenda.add(rotulo);
        }
        for (const rotulo of categoriasDaVenda) categoriaMapa.get(rotulo).vendas += 1;
      } else {
        const rotulo = acrescentarCategoria(v.categoria, precoEmCentavos(v.faturamento || 0), precoEmCentavos(v.precoCustoUnitario || 0) * (v.quantidade || 0), precoEmCentavos(v.lucro || 0), v.quantidade || 0);
        categoriaMapa.get(rotulo).vendas += 1;
      }
    }
    const porCategoria = [...categoriaMapa.values()].map((c) => ({
      rotulo: c.rotulo,
      faturamento: reaisDeCentavos(c.fatCent),
      cmv: reaisDeCentavos(c.cmvCent),
      lucro: reaisDeCentavos(c.lucroCent),
      unidades: c.unidades,
      vendas: c.vendas,
      margem: c.fatCent > 0 ? arred2((c.lucroCent / c.fatCent) * 100) : 0,
    })).sort((a, b) => b.lucro - a.lucro);

    // Objetivo 4 — evolução diária (todos os dias, inclusive zerados; fuso BRT).
    const baldesDia = [];
    const mapaDia = new Map();
    for (let t = inicio.getTime(); t < fim.getTime(); t += 86400000) {
      const chave = chaveDiaBRT(new Date(t));
      const balde = { data: chave, faturamentoCent: 0, lucroVendasCent: 0, gastosCent: 0, vendas: 0, unidades: 0 };
      baldesDia.push(balde);
      mapaDia.set(chave, balde);
    }
    for (const v of vendas) {
      const balde = mapaDia.get(chaveDiaBRT(v.data));
      if (!balde) continue;
      balde.faturamentoCent += precoEmCentavos(v.faturamento || 0);
      balde.lucroVendasCent += precoEmCentavos(v.lucro || 0);
      balde.vendas += 1;
      balde.unidades += v.itens?.length ? v.itens.reduce((s, it) => s + (it.quantidade || 0), 0) : (v.quantidade || 0);
    }
    for (const g of gastos) {
      const balde = mapaDia.get(chaveDiaBRT(g.data));
      if (balde) balde.gastosCent += precoEmCentavos(g.valor || 0);
    }
    if (considerarAjustes) for (const ajuste of ajustesAtuais) {
      const balde = mapaDia.get(chaveDiaBRT(ajuste.data));
      if (balde) balde.gastosCent -= ajuste.tipo === 'entrada' ? precoEmCentavos(ajuste.valor) : -precoEmCentavos(ajuste.valor);
    }
    const porDia = baldesDia.map((b) => ({
      data: b.data,
      faturamento: reaisDeCentavos(b.faturamentoCent),
      lucroLiquido: reaisDeCentavos(b.lucroVendasCent - b.gastosCent),
      vendas: b.vendas,
      unidades: b.unidades,
    }));

    // Objetivo 5 — giro e cobertura do estoque (estimativa pelo ritmo do período).
    const diasPeriodo = Math.max(1, Math.round(duracao / 86400000));
    const estoqueAtualUnidades = produtosAtivos.reduce((s, p) => s + (Number(p.quantidadeEstoque) || 0), 0);
    const unidadesVendidas = accAtual.unidades;
    const mediaVendidaPorDia = arred2(unidadesVendidas / diasPeriodo);
    const vendidosNoPeriodo = new Set();
    for (const v of vendas) {
      if (v.itens?.length) v.itens.forEach((it) => { if (it.produto) vendidosNoPeriodo.add(String(it.produto)); });
      else if (v.produto) vendidosNoPeriodo.add(String(v.produto));
    }
    const produtosSemGiro = produtosAtivos.filter((p) => (Number(p.quantidadeEstoque) || 0) > 0 && !vendidosNoPeriodo.has(String(p._id))).length;
    const giro = {
      unidadesVendidas,
      estoqueAtualUnidades,
      mediaVendidaPorDia,
      coberturaEstoqueDias: unidadesVendidas > 0 && mediaVendidaPorDia > 0 ? arred2(estoqueAtualUnidades / mediaVendidaPorDia) : null,
      produtosSemGiro,
      metodologia: 'Estimativa baseada no ritmo de vendas do período (unidades vendidas ÷ dias). Não é previsão garantida.',
    };

    // Objetivo 6 — prazo de recebimento (ponderado pelo valor de cada parte).
    let pesoRecebimentoCent = 0;
    let prazoPonderado = 0;
    let valorPendenteCent = 0;
    let vendasComPendencia = 0;
    for (const v of vendas) {
      if (v.pagamentos?.length) {
        let pendenteVendaCent = 0;
        for (const parte of v.pagamentos) {
          const valorCent = precoEmCentavos(parte.valor || 0);
          const pendente = valorCent - precoEmCentavos(parte.recebido || 0);
          if (pendente > 0) pendenteVendaCent += pendente;
          const dias = parte.vencimento ? Math.max(0, Math.round((new Date(parte.vencimento) - new Date(v.data)) / 86400000)) : 0;
          pesoRecebimentoCent += valorCent;
          prazoPonderado += dias * valorCent;
        }
        if (pendenteVendaCent > 0) { valorPendenteCent += pendenteVendaCent; vendasComPendencia += 1; }
      } else {
        const pendenteCent = precoEmCentavos(v.valorPendente || 0);
        if (pendenteCent > 0) {
          valorPendenteCent += pendenteCent;
          vendasComPendencia += 1; // sem detalhe de prazo: não inventamos prazo
        } else {
          pesoRecebimentoCent += precoEmCentavos(v.faturamento || 0); // venda antiga quitada = imediata (0 dias)
        }
      }
    }
    const recebimentos = {
      prazoMedioDias: pesoRecebimentoCent > 0 ? arred2(prazoPonderado / pesoRecebimentoCent) : null,
      valorPendente: reaisDeCentavos(valorPendenteCent),
      vendasComPendencia,
      metodologia: 'Prazo médio ponderado pelo valor de cada parte; pagamento imediato conta como zero dias. Vendas antigas sem detalhe de pagamento e ainda pendentes ficam de fora do prazo.',
    };

    res.json({
      periodo: { inicio, fim },
      resumo: {
        faturamento: arred(faturamento),
        custo: eficiencia.cmv.valor,
        lucroBruto: eficiencia.lucroBruto.valor,
        gastos: arred(totalGastos),
        lucroLiquidoAntesDosAjustes: arred(lucroAntesAjustes),
        ajustesManuais: { ...resumoAjustes, considerado: considerarAjustes },
        lucroLiquido: eficiencia.lucroLiquido.valor,
        numeroVendas: vendas.length,
      },
      porCanal: agrupar('canalVenda'),
      porPagamento,
      gastosPorCategoria,
      produtos,
      eficiencia,
      comparacaoAnterior,
      porCategoria,
      porDia,
      giro,
      recebimentos,
    });
  } catch (erro) {
    next(erro);
  }
};

/**
 * EVOLUÇÃO DOS ÚLTIMOS MESES
 * GET /api/vendas/evolucao?meses=6
 * Fatura, lucro e gastos mês a mês, para ver a tendência do negócio.
 * Os meses são separados no horário de Brasília (mesma regra do resto do app).
 */
export const evolucaoMensal = async (req, res, next) => {
  try {
    const meses = Math.min(12, Math.max(2, parseInt(req.query.meses, 10) || 6));
    const HORA_BRT = 3 * 3600 * 1000;
    const paraBRT = (data) => new Date(new Date(data).getTime() - HORA_BRT);

    // Monta os baldes (mês a mês), do mais antigo para o mais novo, em BRT.
    const agoraBRT = paraBRT(Date.now());
    const anoBase = agoraBRT.getUTCFullYear();
    const mesBase = agoraBRT.getUTCMonth();
    const baldes = [];
    const porChave = new Map();
    for (let i = meses - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(anoBase, mesBase - i, 1));
      const balde = { ano: d.getUTCFullYear(), mes: d.getUTCMonth(), faturamento: 0, lucro: 0, gastos: 0, ajustes: 0, numeroVendas: 0 };
      baldes.push(balde);
      porChave.set(`${balde.ano}-${balde.mes}`, balde);
    }

    // Instante UTC correspondente à meia-noite BRT do primeiro mês.
    const primeiro = baldes[0];
    const inicioUTC = new Date(Date.UTC(primeiro.ano, primeiro.mes, 1) + HORA_BRT);

    const [vendas, gastos, ajustes, usuario] = await Promise.all([
      Sale.find({ dono: req.user._id, data: { $gte: inicioUTC } }).select('faturamento lucro data').lean(),
      Expense.find({ dono: req.user._id, data: { $gte: inicioUTC } }).select('valor data').lean(),
      CashEntry.find({ dono: req.user._id, impactaLucro: true, data: { $gte: inicioUTC } }).select('tipo valor data').lean(),
      User.findById(req.user._id).select('incluirLancamentosManuaisNoLucro').lean(),
    ]);

    for (const v of vendas) {
      const d = paraBRT(v.data);
      const balde = porChave.get(`${d.getUTCFullYear()}-${d.getUTCMonth()}`);
      if (balde) { balde.faturamento += v.faturamento; balde.lucro += v.lucro; balde.numeroVendas += 1; }
    }
    for (const g of gastos) {
      const d = paraBRT(g.data);
      const balde = porChave.get(`${d.getUTCFullYear()}-${d.getUTCMonth()}`);
      if (balde) balde.gastos += g.valor;
    }
    if (usuario?.incluirLancamentosManuaisNoLucro) for (const ajuste of ajustes) {
      const d = paraBRT(ajuste.data);
      const balde = porChave.get(`${d.getUTCFullYear()}-${d.getUTCMonth()}`);
      if (balde) balde.ajustes += ajuste.tipo === 'entrada' ? ajuste.valor : -ajuste.valor;
    }

    res.json({
      meses: baldes.map((b) => ({
        ano: b.ano, mes: b.mes,
        faturamento: arred(b.faturamento),
        lucro: arred(b.lucro),
        gastos: arred(b.gastos),
        ajustesManuais: arred(b.ajustes),
        lucroLiquidoAntesDosAjustes: arred(b.lucro - b.gastos),
        lucroLiquido: arred(b.lucro - b.gastos + b.ajustes),
        numeroVendas: b.numeroVendas,
      })),
    });
  } catch (erro) {
    next(erro);
  }
};

/**
 * MESES QUE TEM MOVIMENTO
 * GET /api/vendas/meses
 * Serve para o app saber até onde deixar você navegar para tras.
 */
export const mesesComVendas = async (req, res, next) => {
  try {
    const meses = await Sale.aggregate([
      { $match: { dono: req.user._id } },
      {
        $group: {
          _id: { ano: { $year: '$data' }, mes: { $month: '$data' } },
          lucro: { $sum: '$lucro' },
          faturamento: { $sum: '$faturamento' },
          unidades: { $sum: '$quantidade' },
        },
      },
      { $sort: { '_id.ano': -1, '_id.mes': -1 } },
      { $limit: 36 },
    ]);

    res.json({
      meses: meses.map((m) => ({
        ano: m._id.ano,
        mes: m._id.mes,
        lucro: arred(m.lucro),
        faturamento: arred(m.faturamento),
        unidades: m.unidades,
      })),
    });
  } catch (erro) {
    next(erro);
  }
};

/** Registra um recebimento parcial ou total em uma parcela pendente. */
export const registrarRecebimento = async (req, res, next) => {
  let sessao;
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.parteId)) {
      return res.status(400).json({ erro: 'Venda ou parcela inválida.' });
    }
    const valor = valorEmCentavos(req.body.valor, 'Valor recebido');
    if (valor < 1) return res.status(400).json({ erro: 'Informe um valor recebido maior que zero.' });
    const data = req.body.data ? new Date(req.body.data) : new Date();
    if (Number.isNaN(data.getTime())) return res.status(400).json({ erro: 'Data do recebimento inválida.' });
    if (data.getTime() > Date.now() + 60000) return res.status(400).json({ erro: 'O recebimento não pode ter data futura.' });
    sessao = await mongoose.startSession();
    let venda;
    await sessao.withTransaction(async () => {
      venda = await Sale.findOne({ _id: req.params.id, dono: req.user._id }).session(sessao);
      if (!venda) throw Object.assign(new Error('Venda não encontrada.'), { status: 404 });
      if (data < venda.data) throw Object.assign(new Error('O recebimento não pode ser anterior à venda.'), { status: 400 });
      const parte = venda.pagamentos.id(req.params.parteId);
      if (!parte) throw Object.assign(new Error('Parcela não encontrada.'), { status: 404 });
      const pendente = precoEmCentavos(parte.valor) - precoEmCentavos(parte.recebido);
      if (valor > pendente) throw Object.assign(new Error(`O saldo desta parcela é ${reaisDeCentavos(pendente).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`), { status: 400 });
      parte.recebido = reaisDeCentavos(precoEmCentavos(parte.recebido) + valor);
      parte.recebimentos.push({ valor: reaisDeCentavos(valor), data, formaPagamento: parte.formaPagamento, origem: 'manual' });
      const recebido = venda.pagamentos.reduce((soma, item) => soma + precoEmCentavos(item.recebido), 0);
      venda.valorRecebido = reaisDeCentavos(recebido);
      venda.valorPendente = reaisDeCentavos(precoEmCentavos(venda.faturamento) - recebido);
      await venda.save({ session: sessao });
    });
    res.json({ venda, mensagem: 'Recebimento registrado!' });
  } catch (erro) { next(erro); }
  finally { if (sessao) await sessao.endSession(); }
};

/**
 * DESFAZER UMA VENDA
 * DELETE /api/vendas/:id
 * Devolve as unidades para o estoque - para quando você clicar errado.
 */
/** Desfaz venda e devolve estoque na mesma transação. */
export const excluirVenda = async (req, res, next) => {
  let sessao;
  try {
    const semReporEstoque = req.query?.semReporEstoque === 'true';
    sessao = await mongoose.startSession();
    let quantidade = 0;
    let quantidadeReposta = 0;
    await sessao.withTransaction(async () => {
      const venda = await Sale.findOne({ _id: req.params.id, dono: req.user._id }).session(sessao);
      if (!venda) { const erro = new Error('Venda não encontrada.'); erro.status = 404; throw erro; }
      if (venda.pagamentos.some((parte) => parte.recebimentos.some((recebimento) => recebimento.origem === 'manual'))) {
        throw Object.assign(new Error('Esta venda já tem recebimentos registrados. Não é possível apagá-la sem registrar antes a devolução do dinheiro.'), { status: 409 });
      }
      quantidade = venda.quantidade;
      const linhas = venda.itens?.length ? venda.itens : [venda];
      const linhasComEstoque = linhas.filter((item) => item.produto);
      const ids = [...new Set(linhasComEstoque.map((item) => String(item.produto)))];
      const produtos = await Product.find({ _id: { $in: ids }, dono: req.user._id }).session(sessao);
      const porId = new Map(produtos.map((produto) => [String(produto._id), produto]));
      if (produtos.length !== ids.length) {
        const erro = new Error('Um produto desta venda não existe mais. Não foi possível estornar o estoque.');
        erro.status = 409;
        throw erro;
      }
      const movimentos = [];
      for (const linha of linhasComEstoque) {
        const produto = porId.get(String(linha.produto));
        const saldoAnterior = produto.quantidadeEstoque;
        let reporEstoque = true;

        // Para qual variação devolver o estoque?
        let variante = null;
        if (linha.varianteId) {
          // Venda que registrou a variação: só devolve se ela ainda existir.
          variante = produto.variantes.id(linha.varianteId);
          if (!variante) {
            if (!semReporEstoque) {
              const erro = new Error('A variação desta venda não existe mais. Ajuste o estoque manualmente e confirme a remoção sem reposição automática.');
              erro.status = 409;
              erro.codigo = 'ESTORNO_ESTOQUE_INDEFINIDO';
              throw erro;
            }
            reporEstoque = false;
          }
        } else if (produto.variantes.length) {
          // Venda antiga (sem variação) de um produto que HOJE tem variações:
          // não dá para saber a qual variação o estoque pertence. Nunca escolher
          // a primeira de forma arbitrária — bloqueia e explica.
          if (!semReporEstoque) {
            const erro = new Error(`"${produto.nome}" passou a ter variações depois desta venda, então não é possível saber para qual variação devolver o estoque. Ajuste a variação certa manualmente e confirme a remoção sem reposição automática.`);
            erro.status = 409;
            erro.codigo = 'ESTORNO_ESTOQUE_INDEFINIDO';
            throw erro;
          }
          reporEstoque = false;
        }
        // Sem variações: devolve no estoque do próprio produto (comportamento normal).
        if (variante && reporEstoque) {
          variante.quantidadeEstoque += linha.quantidade;
          variante.quantidadeVendida = Math.max(0, variante.quantidadeVendida - linha.quantidade);
        }
        if (reporEstoque) {
          produto.quantidadeEstoque += linha.quantidade;
          quantidadeReposta += linha.quantidade;
        }
        produto.quantidadeVendida = Math.max(0, produto.quantidadeVendida - linha.quantidade);
        if (reporEstoque) {
          movimentos.push({
            dono: req.user._id, produto: produto._id, tipo: 'estorno', quantidade: linha.quantidade,
            varianteId: variante?._id || null, nomeVariante: variante?.nome || '',
            saldoAnterior, saldoAtual: produto.quantidadeEstoque,
            motivo: 'Venda desfeita', venda: venda._id,
          });
        }
      }
      for (const produto of produtos) await produto.save({ session: sessao });
      if (movimentos.length) await StockMovement.create(movimentos, { session: sessao, ordered: true });
      await venda.deleteOne({ session: sessao });
      if (venda.ordemServico) {
        await ServiceOrder.updateOne(
          { _id: venda.ordemServico, dono: req.user._id, venda: venda._id },
          { $set: { venda: null } },
          { session: sessao }
        );
      }
    });
    res.json({
      mensagem: quantidadeReposta
        ? `Venda desfeita. ${plural(quantidadeReposta, 'unidade voltou', 'unidades voltaram')} para o estoque.`
        : 'Venda removida sem alterar o estoque, conforme confirmado.',
    });
  } catch (erro) { next(erro); }
  finally { if (sessao) await sessao.endSession(); }
};
