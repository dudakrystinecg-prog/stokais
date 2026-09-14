import Sale from '../models/Sale.js';
import Product from '../models/Product.js';
import Expense from '../models/Expense.js';
import { plural } from '../utils/helpers.js';

/** Arredonda para centavos. */
const arred = (n) => Number((n || 0).toFixed(2));

/**
 * Le o período pedido. O frontend manda as datas já calculadas no fuso
 * horário de quem esta usando, então o mês nunca "vira" errado.
 * Se não vier nada, assume o mês atual do servidor.
 */
const lerPeriodo = (query) => {
  if (query.inicio && query.fim) {
    return { inicio: new Date(query.inicio), fim: new Date(query.fim) };
  }
  const agora = new Date();
  return {
    inicio: new Date(agora.getFullYear(), agora.getMonth(), 1),
    fim: new Date(agora.getFullYear(), agora.getMonth() + 1, 1),
  };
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

    const [vendas, vendasAnteriores] = await Promise.all([
      Sale.find({ dono: req.user._id, data: { $gte: inicio, $lt: fim } }).sort('-data'),
      Sale.find({ dono: req.user._id, data: { $gte: inicioAnterior, $lt: fimAnterior } }),
    ]);

    const atual = somar(vendas);
    const anterior = somar(vendasAnteriores);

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
      const chave = String(v.produto || v.nomeProduto);
      const item = agrupado.get(chave) || {
        nome: v.nomeProduto,
        foto: v.fotoProduto,
        unidades: 0,
        lucro: 0,
        faturamento: 0,
      };
      item.unidades += v.quantidade;
      item.lucro += v.lucro;
      item.faturamento += v.faturamento;
      agrupado.set(chave, item);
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
      vendas: vendas.slice(0, 100),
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

    const [vendas, gastos] = await Promise.all([
      Sale.find({ dono: req.user._id, data: { $gte: inicio, $lt: fim } })
        .select('faturamento custoTotal lucro canalVenda formaPagamento')
        .lean(),
      Expense.find({ dono: req.user._id, data: { $gte: inicio, $lt: fim } }).select('valor categoria').lean(),
    ]);

    const faturamento = vendas.reduce((s, v) => s + v.faturamento, 0);
    const custo = vendas.reduce((s, v) => s + v.custoTotal, 0);
    const lucroBruto = vendas.reduce((s, v) => s + v.lucro, 0);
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

    res.json({
      periodo: { inicio, fim },
      resumo: {
        faturamento: arred(faturamento),
        custo: arred(custo),
        lucroBruto: arred(lucroBruto),
        gastos: arred(totalGastos),
        lucroLiquido: arred(lucroBruto - totalGastos),
        numeroVendas: vendas.length,
      },
      porCanal: agrupar('canalVenda'),
      porPagamento: agrupar('formaPagamento'),
      gastosPorCategoria,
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

/**
 * DESFAZER UMA VENDA
 * DELETE /api/vendas/:id
 * Devolve as unidades para o estoque - para quando você clicar errado.
 */
export const excluirVenda = async (req, res, next) => {
  try {
    const venda = await Sale.findOne({ _id: req.params.id, dono: req.user._id });
    if (!venda) return res.status(404).json({ erro: 'Venda não encontrada.' });

    const produto = await Product.findOne({ _id: venda.produto, dono: req.user._id });
    if (produto) {
      produto.quantidadeEstoque += venda.quantidade;
      produto.quantidadeVendida = Math.max(0, produto.quantidadeVendida - venda.quantidade);
      await produto.save();
    }

    await venda.deleteOne();
    res.json({
      mensagem: produto
        ? `Venda desfeita. ${plural(venda.quantidade, 'unidade voltou', 'unidades voltaram')} para o estoque.`
        : 'Venda desfeita.',
    });
  } catch (erro) {
    next(erro);
  }
};
