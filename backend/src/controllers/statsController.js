import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import CatalogStat from '../models/CatalogStat.js';
import CatalogStatDetail from '../models/CatalogStatDetail.js';
import Catalog from '../models/Catalog.js';

/**
 * DASHBOARD PRIVADO (funcionalidade 3)
 * GET /api/estatisticas?inicioMes=&fimMes=&inicioSemana=
 * As datas vêm do frontend, calculadas no fuso de quem usa (mês/semana
 * não "viram" na hora errada). Sem elas, o servidor calcula por conta própria.
 * Somente o dono vê estes números - o filtro { dono: req.user._id } garante isso.
 */
export const estatisticas = async (req, res, next) => {
  try {
    const donoId = req.user._id;
    const [produtos, vendasHistoricas, totaisHistoricos] = await Promise.all([
      Product.find({ dono: donoId, arquivado: { $ne: true } }),
      Sale.aggregate([
        { $match: { dono: donoId } },
        { $project: { linhas: { $cond: [
          { $gt: [{ $size: { $ifNull: ['$itens', []] } }, 0] }, '$itens',
          [{ produto: '$produto', quantidade: '$quantidade', lucro: '$lucro', faturamento: '$faturamento' }],
        ] } } },
        { $unwind: '$linhas' },
        { $group: { _id: '$linhas.produto', unidades: { $sum: '$linhas.quantidade' }, lucro: { $sum: '$linhas.lucro' }, faturamento: { $sum: '$linhas.faturamento' } } },
      ]),
      Sale.aggregate([{ $match: { dono: donoId } }, { $group: {
        _id: null, unidades: { $sum: '$quantidade' }, lucro: { $sum: '$lucro' }, faturamento: { $sum: '$faturamento' },
      } }]),
    ]);
    const vendasPorProduto = new Map(vendasHistoricas.map((item) => [String(item._id), item]));

    const inicio = {
      totalProdutos: 0,
      totalUnidadesEstoque: 0,
      totalUnidadesVendidas: 0,
      lucroRealizado: 0,
      lucroPotencial: 0,
      investidoEmEstoque: 0,
      faturamentoRealizado: 0,
    };

    const r = produtos.reduce((acc, p) => {
      const opcoes = p.variantes?.length ? p.variantes : [p];
      acc.totalProdutos += 1;
      acc.totalUnidadesEstoque += p.quantidadeEstoque;
      acc.lucroPotencial += opcoes.reduce((s, item) => s + (item.precoVenda - item.precoCusto) * item.quantidadeEstoque, 0);
      acc.investidoEmEstoque += opcoes.reduce((s, item) => s + item.precoCusto * item.quantidadeEstoque, 0);
      return acc;
    }, inicio);
    r.totalUnidadesVendidas = totaisHistoricos[0]?.unidades || 0;
    r.lucroRealizado = totaisHistoricos[0]?.lucro || 0;
    r.faturamentoRealizado = totaisHistoricos[0]?.faturamento || 0;

    // Lucro médio por unidade vendida.
    const lucroMedio = r.totalUnidadesVendidas > 0 ? r.lucroRealizado / r.totalUnidadesVendidas : 0;

    // Lucro médio por produto cadastrado (margem média do catálogo).
    const margemMedia =
      produtos.length > 0
        ? produtos.reduce((s, p) => s + (p.precoVenda - p.precoCusto), 0) / produtos.length
        : 0;

    // Produtos que estão acabando (5 ou menos).
    const estoqueBaixo = produtos
      .filter((p) => p.quantidadeEstoque <= (p.estoqueMinimo ?? 5))
      .map((p) => ({ id: p._id, nome: p.nome, quantidadeEstoque: p.quantidadeEstoque, estoqueMinimo: p.estoqueMinimo ?? 5 }));

    // Top 5 produtos que mais deram lucro.
    const maisLucrativos = [...produtos]
      .map((p) => ({
        id: p._id,
        nome: p.nome,
        fotoUrl: p.fotoUrl,
        quantidadeVendida: vendasPorProduto.get(String(p._id))?.unidades || 0,
        lucro: vendasPorProduto.get(String(p._id))?.lucro || 0,
      }))
      .sort((a, b) => b.lucro - a.lucro)
      .slice(0, 5);

    const arred = (n) => Number(n.toFixed(2));

    /* ---------- Datas (do frontend, no fuso do usuário; senão, do servidor) ---------- */
    const agora = new Date();
    const inicioMes = req.query.inicioMes
      ? new Date(req.query.inicioMes)
      : new Date(agora.getFullYear(), agora.getMonth(), 1);
    const fimMes = req.query.fimMes
      ? new Date(req.query.fimMes)
      : new Date(agora.getFullYear(), agora.getMonth() + 1, 1);
    const inicioSemana = req.query.inicioSemana
      ? new Date(req.query.inicioSemana)
      : new Date(agora.getTime() - 7 * 86400000);

    /* ---------- Meta do mês (em lucro) e resumo da semana ---------- */
    const [vendasMes, vendasSemana] = await Promise.all([
      Sale.find({ dono: donoId, data: { $gte: inicioMes, $lt: fimMes } }).select('lucro').lean(),
      Sale.find({ dono: donoId, data: { $gte: inicioSemana } }).select('lucro quantidade').lean(),
    ]);

    const lucroMes = vendasMes.reduce((s, v) => s + v.lucro, 0);
    const alvo = req.user.metaLucroMensal || 0;
    const meta = {
      alvo: arred(alvo),
      lucroMes: arred(lucroMes),
      percentual: alvo > 0 ? Math.min(999, Math.round((lucroMes / alvo) * 100)) : null,
    };

    const semana = {
      desde: inicioSemana,
      lucro: arred(vendasSemana.reduce((s, v) => s + v.lucro, 0)),
      vendas: vendasSemana.length,
      unidades: vendasSemana.reduce((s, v) => s + v.quantidade, 0),
    };

    /* ---------- Produtos parados (com estoque, sem vender há N dias) ---------- */
    const diasParado = req.user.diasProdutoParado || 30;
    const limite = new Date(agora.getTime() - diasParado * 86400000);

    const comEstoque = produtos.filter((p) => p.quantidadeEstoque > 0);
    const ultimasVendas = await Sale.aggregate([
      { $match: { dono: donoId, $or: [
        { produto: { $in: comEstoque.map((p) => p._id) } },
        { 'itens.produto': { $in: comEstoque.map((p) => p._id) } },
      ] } },
      { $project: { data: 1, produtos: { $cond: [
        { $gt: [{ $size: { $ifNull: ['$itens', []] } }, 0] }, '$itens.produto', ['$produto'],
      ] } } },
      { $unwind: '$produtos' },
      { $group: { _id: '$produtos', ultima: { $max: '$data' } } },
    ]);
    const mapaUltima = new Map(ultimasVendas.map((u) => [String(u._id), u.ultima]));

    const produtosParados = comEstoque
      .map((p) => {
        const ultima = mapaUltima.get(String(p._id));
        const referencia = ultima || p.createdAt; // nunca vendido: conta do cadastro
        return {
          id: p._id,
          nome: p.nome,
          fotoUrl: p.fotoUrl,
          quantidadeEstoque: p.quantidadeEstoque,
          nuncaVendido: !ultima,
          diasSemVender: Math.floor((agora - new Date(referencia)) / 86400000),
          referencia,
        };
      })
      .filter((p) => new Date(p.referencia) < limite)
      .sort((a, b) => b.diasSemVender - a.diasSemVender)
      .slice(0, 10)
      .map(({ referencia, ...resto }) => resto);

    res.json({
      resumo: {
        lucroTotal: arred(r.lucroRealizado),
        lucroPotencial: arred(r.lucroPotencial),
        totalProdutos: r.totalProdutos,
        unidadesEmEstoque: r.totalUnidadesEstoque,
        unidadesVendidas: r.totalUnidadesVendidas,
        lucroMedioPorVenda: arred(lucroMedio),
        margemMediaPorProduto: arred(margemMedia),
        investidoEmEstoque: arred(r.investidoEmEstoque),
        faturamento: arred(r.faturamentoRealizado),
      },
      estoqueBaixo,
      maisLucrativos,
      meta,
      semana,
      produtosParados,
      diasProdutoParado: diasParado,
    });
  } catch (erro) {
    next(erro);
  }
};

/** Dia no horário de Brasília (UTC-3), como 'AAAA-MM-DD'. */
const diaBRT = (quando = Date.now()) => new Date(quando - 3 * 3600 * 1000).toISOString().slice(0, 10);

/**
 * DESEMPENHO DO CATÁLOGO (Bloco B, item 2)
 * GET /api/catalogo/estatisticas
 * Visitas e pedidos dos últimos 30 dias + produtos mais pedidos.
 */
export const estatisticasCatalogo = async (req, res, next) => {
  try {
    const donoId = req.user._id;
    const hoje = diaBRT();
    const ha30 = diaBRT(Date.now() - 29 * 86400000);

    const [dias, catalogos, detalhes] = await Promise.all([
      CatalogStat.find({ dono: donoId, dia: { $gte: ha30, $lte: hoje } }).sort('dia').lean(),
      Catalog.find({ dono: donoId }).select('nome slug ativo padrao').sort({ padrao: -1, createdAt: 1 }).lean(),
      CatalogStatDetail.find({ dono: donoId, dia: { $gte: ha30, $lte: hoje } }).lean(),
    ]);

    const visitas30 = dias.reduce((s, d) => s + d.visitas, 0);
    const pedidos30 = dias.reduce((s, d) => s + d.pedidos, 0);
    const visitasHoje = dias.find((d) => d.dia === hoje)?.visitas || 0;

    const maisPedidos = await Product.find({ dono: donoId, arquivado: { $ne: true }, pedidosCatalogo: { $gt: 0 } })
      .sort('-pedidosCatalogo')
      .limit(5)
      .select('nome fotoUrl pedidosCatalogo')
      .lean();

    res.json({
      visitas30,
      pedidos30,
      visitasHoje,
      // taxa de conversão: quantos % das visitas viraram pedido iniciado
      conversao: visitas30 > 0 ? Number(((pedidos30 / visitas30) * 100).toFixed(1)) : null,
      porDia: dias.map((d) => ({ dia: d.dia, visitas: d.visitas, pedidos: d.pedidos })),
      maisPedidos: maisPedidos.map((p) => ({ id: p._id, nome: p.nome, fotoUrl: p.fotoUrl, pedidos: p.pedidosCatalogo })),
      porCatalogo: catalogos.map((catalogo) => {
        const diasCatalogo = detalhes.filter((item) => String(item.catalogo) === String(catalogo._id));
        const visitas = diasCatalogo.reduce((s, item) => s + item.visitas, 0);
        const pedidos = diasCatalogo.reduce((s, item) => s + item.pedidos, 0);
        return { id: catalogo._id, nome: catalogo.nome, slug: catalogo.slug, ativo: catalogo.ativo, padrao: catalogo.padrao,
          visitas30: visitas, pedidos30: pedidos, conversao: visitas > 0 ? Number(((pedidos / visitas) * 100).toFixed(1)) : null };
      }),
    });
  } catch (erro) {
    next(erro);
  }
};
