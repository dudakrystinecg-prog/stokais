import Sale from '../models/Sale.js';
import Expense from '../models/Expense.js';

/** Arredonda para centavos. */
const arred = (n) => Number((n || 0).toFixed(2));

/**
 * Le o período pedido (mesmo padrão dos outros controllers).
 * O frontend manda inicio/fim já calculados no fuso de quem usa o app.
 * Sem nada, assume o mês atual do servidor.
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

/** Início do dia de hoje (no fuso do servidor), para separar "atrasado" de "a vencer". */
const inicioDeHoje = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/** O mesmo dia do calendário? */
const mesmoDia = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * FINANCEIRO — fluxo de caixa do período + contas a receber em aberto.
 * GET /api/financeiro?inicio=&fim=
 *
 * DINHEIRO x LUCRO: aqui olhamos o dinheiro que REALMENTE entrou e saiu no caixa,
 * não o lucro contábil. Uma venda fiado só vira "entrou" quando é recebida.
 *
 * Compatível com o histórico antigo: vendas antigas (sem "pagamentos") eram
 * pagas à vista, então contam como entrada na data da própria venda.
 */
export const resumoFinanceiro = async (req, res, next) => {
  try {
    const dono = req.user._id;
    const { inicio, fim } = lerPeriodo(req.query);

    // 1) ENTROU — recebimentos registrados dentro do período (vendas novas).
    const vendasComRecebimento = await Sale.find({
      dono,
      'pagamentos.recebimentos.data': { $gte: inicio, $lt: fim },
    })
      .select('pagamentos')
      .lean();

    let entrou = 0;
    const porFormaMapa = new Map();
    for (const venda of vendasComRecebimento) {
      for (const parte of venda.pagamentos || []) {
        for (const recebimento of parte.recebimentos || []) {
          const quando = new Date(recebimento.data);
          if (quando >= inicio && quando < fim) {
            entrou += recebimento.valor;
            const forma = recebimento.formaPagamento || parte.formaPagamento || 'Outro';
            porFormaMapa.set(forma, (porFormaMapa.get(forma) || 0) + recebimento.valor);
          }
        }
      }
    }

    // 1b) ENTROU (histórico antigo) — vendas sem "pagamentos" eram à vista.
    const vendasAntigas = await Sale.find({
      dono,
      data: { $gte: inicio, $lt: fim },
      pagamentos: { $size: 0 },
    })
      .select('faturamento formaPagamento')
      .lean();

    for (const venda of vendasAntigas) {
      entrou += venda.faturamento;
      const forma = venda.formaPagamento || 'Outro';
      porFormaMapa.set(forma, (porFormaMapa.get(forma) || 0) + venda.faturamento);
    }

    // 2) SAIU — gastos operacionais do período (por decisão do produto, só gastos).
    const gastos = await Expense.find({ dono, data: { $gte: inicio, $lt: fim } })
      .select('valor')
      .lean();
    const saiu = gastos.reduce((soma, gasto) => soma + gasto.valor, 0);

    // 3) A RECEBER — retrato ATUAL do que ainda falta receber (não depende do mês).
    const vendasPendentes = await Sale.find({ dono, valorPendente: { $gt: 0 } })
      .select('nomeProduto nomeCliente pagamentos data')
      .sort('data')
      .lean();

    const hoje = inicioDeHoje();
    const agora = new Date();
    const itensReceber = [];
    for (const venda of vendasPendentes) {
      for (const parte of venda.pagamentos || []) {
        const pendente = arred(parte.valor - parte.recebido);
        if (pendente <= 0.005) continue;
        const vencimento = parte.vencimento ? new Date(parte.vencimento) : null;
        let status = 'aberto';
        if (vencimento) {
          if (mesmoDia(vencimento, agora)) status = 'hoje';
          else if (vencimento < hoje) status = 'atrasado';
          else status = 'aVencer';
        }
        itensReceber.push({
          vendaId: venda._id,
          parteId: parte._id,
          cliente: venda.nomeCliente || '',
          nomeProduto: venda.nomeProduto || '',
          forma: parte.formaPagamento || 'Outro',
          valor: arred(parte.valor),
          recebido: arred(parte.recebido),
          pendente,
          vencimento,
          status,
          dataVenda: venda.data,
        });
      }
    }

    // Ordena: primeiro os que têm vencimento (mais próximo antes), depois os sem data.
    itensReceber.sort((a, b) => {
      if (!a.vencimento && !b.vencimento) return 0;
      if (!a.vencimento) return 1;
      if (!b.vencimento) return -1;
      return new Date(a.vencimento) - new Date(b.vencimento);
    });

    const totalReceber = itensReceber.reduce((soma, item) => soma + item.pendente, 0);
    const totalAtrasado = itensReceber
      .filter((item) => item.status === 'atrasado')
      .reduce((soma, item) => soma + item.pendente, 0);

    const recebimentosPorForma = [...porFormaMapa.entries()]
      .map(([forma, valor]) => ({ forma, valor: arred(valor) }))
      .sort((a, b) => b.valor - a.valor);

    res.json({
      periodo: { inicio, fim },
      caixa: {
        entrou: arred(entrou),
        saiu: arred(saiu),
        saldo: arred(entrou - saiu),
      },
      recebimentosPorForma,
      aReceber: {
        total: arred(totalReceber),
        atrasado: arred(totalAtrasado),
        aVencer: arred(totalReceber - totalAtrasado),
        quantidade: itensReceber.length,
        itens: itensReceber,
      },
    });
  } catch (erro) {
    next(erro);
  }
};
