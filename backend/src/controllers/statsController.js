import Product from '../models/Product.js';
import Sale from '../models/Sale.js';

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
    const produtos = await Product.find({ dono: donoId });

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
      const lucroUnit = p.precoVenda - p.precoCusto;
      acc.totalProdutos += 1;
      acc.totalUnidadesEstoque += p.quantidadeEstoque;
      acc.totalUnidadesVendidas += p.quantidadeVendida;
      acc.lucroRealizado += lucroUnit * p.quantidadeVendida;
      acc.lucroPotencial += lucroUnit * p.quantidadeEstoque;
      acc.investidoEmEstoque += p.precoCusto * p.quantidadeEstoque;
      acc.faturamentoRealizado += p.precoVenda * p.quantidadeVendida;
      return acc;
    }, inicio);

    // Lucro médio por unidade vendida.
    const lucroMedio = r.totalUnidadesVendidas > 0 ? r.lucroRealizado / r.totalUnidadesVendidas : 0;

    // Lucro médio por produto cadastrado (margem média do catálogo).
    const margemMedia =
      produtos.length > 0
        ? produtos.reduce((s, p) => s + (p.precoVenda - p.precoCusto), 0) / produtos.length
        : 0;

    // Produtos que estão acabando (5 ou menos).
    const estoqueBaixo = produtos
      .filter((p) => p.quantidadeEstoque <= 5)
      .map((p) => ({ id: p._id, nome: p.nome, quantidadeEstoque: p.quantidadeEstoque }));

    // Top 5 produtos que mais deram lucro.
    const maisLucrativos = [...produtos]
      .map((p) => ({
        id: p._id,
        nome: p.nome,
        fotoUrl: p.fotoUrl,
        quantidadeVendida: p.quantidadeVendida,
        lucro: (p.precoVenda - p.precoCusto) * p.quantidadeVendida,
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
      { $match: { dono: donoId, produto: { $in: comEstoque.map((p) => p._id) } } },
      { $group: { _id: '$produto', ultima: { $max: '$data' } } },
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
