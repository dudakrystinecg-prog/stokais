import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import CatalogStat from '../models/CatalogStat.js';
import Order from '../models/Order.js';
import StockPurchase from '../models/StockPurchase.js';
import Quote from '../models/Quote.js';

const arred = (numero) => Number((numero || 0).toFixed(2));
const diaBRT = (quando = Date.now()) => new Date(quando - 3 * 3600 * 1000).toISOString().slice(0, 10);

const periodoHoje = (query) => {
  const inicioInformado = new Date(query.inicioHoje);
  const fimInformado = new Date(query.fimHoje);
  if (!Number.isNaN(inicioInformado.getTime()) && !Number.isNaN(fimInformado.getTime()) && fimInformado > inicioInformado) {
    return { inicio: inicioInformado, fim: fimInformado };
  }
  const inicio = new Date();
  inicio.setHours(0, 0, 0, 0);
  const fim = new Date(inicio);
  fim.setDate(fim.getDate() + 1);
  return { inicio, fim };
};

const periodoMes = (query) => {
  const inicioInformado = new Date(query.inicioMes);
  const fimInformado = new Date(query.fimMes);
  if (!Number.isNaN(inicioInformado.getTime()) && !Number.isNaN(fimInformado.getTime()) && fimInformado > inicioInformado) {
    return { inicio: inicioInformado, fim: fimInformado };
  }
  const agora = new Date();
  return {
    inicio: new Date(agora.getFullYear(), agora.getMonth(), 1),
    fim: new Date(agora.getFullYear(), agora.getMonth() + 1, 1),
  };
};

const resumirVendas = (vendas) => vendas.reduce(
  (resumo, venda) => {
    resumo.faturamento += venda.faturamento;
    resumo.lucro += venda.lucro;
    resumo.unidades += venda.quantidade;
    resumo.numeroVendas += 1;
    return resumo;
  },
  { faturamento: 0, lucro: 0, unidades: 0, numeroVendas: 0 }
);

const arredondarResumo = (resumo) => ({
  ...resumo,
  faturamento: arred(resumo.faturamento),
  lucro: arred(resumo.lucro),
});

/**
 * GET /api/inicio
 * Entrega em uma chamada somente o que a central de ações precisa.
 * As consultas continuam independentes no banco e rodam em paralelo.
 */
export const resumoInicio = async (req, res, next) => {
  try {
    const dono = req.user._id;
    const { inicio, fim } = periodoHoje(req.query);
    const mes = periodoMes(req.query);
    const hoje = diaBRT();
    const inicioHojeBRT = new Date(`${hoje}T03:00:00.000Z`);
    const ha30Dias = diaBRT(Date.now() - 29 * 86400000);

    const [produtos, vendasHoje, vendasMes, vendasRecentes, diasCatalogo, pedidosNovos, vendasPendentes, comprasPendentes, totalVendas, orcamentosAprovados, totalOrcamentosAprovados] = await Promise.all([
      Product.find({ dono, arquivado: { $ne: true } })
        .select('nome fotoUrl quantidadeEstoque estoqueMinimo visivelNoCatalogo createdAt')
        .sort('nome')
        .lean(),
      Sale.find({ dono, data: { $gte: inicio, $lt: fim } })
        .select('faturamento lucro quantidade')
        .lean(),
      Sale.find({ dono, data: { $gte: mes.inicio, $lt: mes.fim } })
        .select('faturamento lucro quantidade')
        .lean(),
      Sale.find({ dono })
        .sort('-data')
        .limit(4)
        .select('nomeProduto fotoProduto quantidade faturamento data')
        .lean(),
      CatalogStat.find({ dono, dia: { $gte: ha30Dias, $lte: hoje } })
        .select('dia visitas pedidos')
        .lean(),
      Order.countDocuments({ dono, status: 'novo' }),
      Sale.find({ dono, valorPendente: { $gt: 0 } }).select('pagamentos').lean(),
      StockPurchase.find({ dono, status: 'aberta', valorPendente: { $gt: 0 } }).select('valorPendente vencimento').lean(),
      Sale.countDocuments({ dono }),
      Quote.find({ dono, status: 'aprovado' })
        .sort('-respondidoEm -updatedAt')
        .limit(3)
        .select('numero nomeCliente equipamento total respondidoEm updatedAt')
        .lean(),
      Quote.countDocuments({ dono, status: 'aprovado' }),
    ]);

    const produtosComEstoque = produtos.filter((produto) => produto.quantidadeEstoque > 0);
    const ultimasVendas = produtosComEstoque.length
      ? await Sale.aggregate([
          { $match: { dono, produto: { $in: produtosComEstoque.map((produto) => produto._id) } } },
          { $group: { _id: '$produto', ultima: { $max: '$data' } } },
        ])
      : [];

    const mapaUltimaVenda = new Map(ultimasVendas.map((venda) => [String(venda._id), venda.ultima]));
    const diasProdutoParado = req.user.diasProdutoParado || 30;
    const limiteParado = new Date(Date.now() - diasProdutoParado * 86400000);
    const produtosParados = produtosComEstoque.filter((produto) => {
      const referencia = mapaUltimaVenda.get(String(produto._id)) || produto.createdAt;
      return new Date(referencia) < limiteParado;
    }).length;

    const resumoHoje = resumirVendas(vendasHoje);
    const resumoMes = resumirVendas(vendasMes);
    const receberAtrasado = vendasPendentes.reduce((total, venda) => total + (venda.pagamentos || []).reduce((soma, parte) => {
      const pendente = Number(parte.valor || 0) - Number(parte.recebido || 0);
      return pendente > 0 && parte.vencimento && new Date(parte.vencimento) < inicioHojeBRT ? soma + pendente : soma;
    }, 0), 0);
    const pagarAtrasado = comprasPendentes.reduce((total, compra) =>
      compra.vencimento && new Date(compra.vencimento) < inicioHojeBRT ? total + compra.valorPendente : total, 0);

    // Checklist de primeiros passos (aditivo). Reaproveita consultas já feitas.
    const produtosVisiveis = produtos.filter((produto) => produto.visivelNoCatalogo !== false).length;
    const catalogoAtivo = Boolean(req.user.catalogoAtivo);
    const primeirosPassos = {
      produto: { concluido: produtos.length > 0, total: produtos.length },
      venda: { concluido: totalVendas > 0, total: totalVendas },
      catalogo: { concluido: catalogoAtivo && produtosVisiveis > 0, ativo: catalogoAtivo, produtosVisiveis },
      total: 3,
    };
    primeirosPassos.concluidos = [
      primeirosPassos.produto.concluido,
      primeirosPassos.venda.concluido,
      primeirosPassos.catalogo.concluido,
    ].filter(Boolean).length;

    res.json({
      primeirosPassos,
      resumoHoje: arredondarResumo(resumoHoje),
      resumoMes: arredondarResumo(resumoMes),
      produtos: produtos.map((produto) => ({
        _id: produto._id,
        nome: produto.nome,
        fotoUrl: produto.fotoUrl,
        quantidadeEstoque: produto.quantidadeEstoque,
      })),
      atencao: {
        estoqueBaixo: produtos.filter((produto) => produto.quantidadeEstoque <= (produto.estoqueMinimo ?? 5)).length,
        produtosParados,
        semFoto: produtos.filter((produto) => !produto.fotoUrl).length,
        pedidosNovos,
        receberAtrasado: arred(receberAtrasado),
        pagarAtrasado: arred(pagarAtrasado),
        orcamentosAprovados: totalOrcamentosAprovados,
        diasProdutoParado,
      },
      catalogo: {
        visitas30: diasCatalogo.reduce((total, dia) => total + dia.visitas, 0),
        pedidos30: diasCatalogo.reduce((total, dia) => total + dia.pedidos, 0),
        visitasHoje: diasCatalogo.find((dia) => dia.dia === hoje)?.visitas || 0,
      },
      vendasRecentes,
      orcamentosAprovados,
    });
  } catch (erro) {
    next(erro);
  }
};
