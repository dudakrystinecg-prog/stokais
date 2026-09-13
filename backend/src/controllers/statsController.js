import Product from '../models/Product.js';

/**
 * DASHBOARD PRIVADO (funcionalidade 3)
 * GET /api/estatisticas
 * Somente o dono ve estes números - o filtro { dono: req.user._id } garante isso.
 */
export const estatisticas = async (req, res, next) => {
  try {
    const produtos = await Product.find({ dono: req.user._id });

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
    });
  } catch (erro) {
    next(erro);
  }
};
