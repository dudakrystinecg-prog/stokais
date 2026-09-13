import Expense from '../models/Expense.js';
import { CATEGORIAS_GASTO, normalizarOpcao } from '../utils/opcoesVenda.js';

const arred = (n) => Number((n || 0).toFixed(2));

/** Converte "19,90" ou "19.90" em número. */
const paraNumero = (valor) => {
  const n = Number(String(valor ?? '').replace(',', '.'));
  return Number.isNaN(n) ? 0 : n;
};

/** Período pedido; sem nada, assume o mês atual do servidor. */
const lerPeriodo = (query) => {
  if (query.inicio && query.fim) return { inicio: new Date(query.inicio), fim: new Date(query.fim) };
  const agora = new Date();
  return {
    inicio: new Date(agora.getFullYear(), agora.getMonth(), 1),
    fim: new Date(agora.getFullYear(), agora.getMonth() + 1, 1),
  };
};

/**
 * GASTOS DO PERÍODO
 * GET /api/gastos?inicio=&fim=
 * Devolve a lista, o total e a divisão por categoria.
 */
export const listarGastos = async (req, res, next) => {
  try {
    const { inicio, fim } = lerPeriodo(req.query);
    const gastos = await Expense.find({ dono: req.user._id, data: { $gte: inicio, $lt: fim } })
      .sort('-data')
      .lean();

    const total = gastos.reduce((s, g) => s + g.valor, 0);

    const porCategoriaMapa = new Map();
    for (const g of gastos) porCategoriaMapa.set(g.categoria, (porCategoriaMapa.get(g.categoria) || 0) + g.valor);
    const porCategoria = [...porCategoriaMapa.entries()]
      .map(([categoria, valor]) => ({ categoria, valor: arred(valor) }))
      .sort((a, b) => b.valor - a.valor);

    res.json({ periodo: { inicio, fim }, total: arred(total), quantidade: gastos.length, porCategoria, gastos });
  } catch (erro) {
    next(erro);
  }
};

/** POST /api/gastos */
export const criarGasto = async (req, res, next) => {
  try {
    const { descricao, valor, categoria, data } = req.body;
    if (!descricao?.trim()) return res.status(400).json({ erro: 'Descreva o gasto.' });
    const v = paraNumero(valor);
    if (v <= 0) return res.status(400).json({ erro: 'Informe um valor maior que zero.' });

    const gasto = await Expense.create({
      dono: req.user._id,
      descricao: descricao.trim(),
      valor: v,
      categoria: normalizarOpcao(categoria, CATEGORIAS_GASTO),
      data: data ? new Date(data) : new Date(),
    });
    res.status(201).json({ gasto, mensagem: 'Gasto registrado!' });
  } catch (erro) {
    next(erro);
  }
};

/** PUT /api/gastos/:id */
export const atualizarGasto = async (req, res, next) => {
  try {
    const gasto = await Expense.findOne({ _id: req.params.id, dono: req.user._id });
    if (!gasto) return res.status(404).json({ erro: 'Gasto não encontrado.' });

    const { descricao, valor, categoria, data } = req.body;
    if (descricao !== undefined) {
      if (!descricao.trim()) return res.status(400).json({ erro: 'A descrição não pode ficar vazia.' });
      gasto.descricao = descricao.trim();
    }
    if (valor !== undefined) {
      const v = paraNumero(valor);
      if (v <= 0) return res.status(400).json({ erro: 'Informe um valor maior que zero.' });
      gasto.valor = v;
    }
    if (categoria !== undefined) gasto.categoria = normalizarOpcao(categoria, CATEGORIAS_GASTO);
    if (data !== undefined) gasto.data = new Date(data);

    await gasto.save();
    res.json({ gasto, mensagem: 'Gasto atualizado!' });
  } catch (erro) {
    next(erro);
  }
};

/** DELETE /api/gastos/:id */
export const excluirGasto = async (req, res, next) => {
  try {
    const gasto = await Expense.findOneAndDelete({ _id: req.params.id, dono: req.user._id });
    if (!gasto) return res.status(404).json({ erro: 'Gasto não encontrado.' });
    res.json({ mensagem: 'Gasto removido.' });
  } catch (erro) {
    next(erro);
  }
};
