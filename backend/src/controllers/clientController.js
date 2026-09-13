import Client from '../models/Client.js';
import Sale from '../models/Sale.js';
import { regexDeBusca } from '../utils/helpers.js';

/**
 * CADASTRO DE CLIENTES (Bloco A, item 2)
 * Todas as rotas filtram por { dono: req.user._id }:
 * cada revendedora só enxerga os próprios clientes.
 */

/** GET /api/clientes?busca= */
export const listarClientes = async (req, res, next) => {
  try {
    const filtro = { dono: req.user._id };
    if (req.query.busca) filtro.nome = regexDeBusca(req.query.busca);

    const clientes = await Client.find(filtro).sort('nome').lean();
    res.json({ total: clientes.length, clientes });
  } catch (erro) {
    next(erro);
  }
};

/** POST /api/clientes */
export const criarCliente = async (req, res, next) => {
  try {
    const { nome, whatsapp, endereco, observacoes } = req.body;
    if (!nome?.trim()) return res.status(400).json({ erro: 'Informe o nome do cliente.' });

    const cliente = await Client.create({
      dono: req.user._id,
      nome: nome.trim(),
      whatsapp: whatsapp?.trim() || '',
      endereco: endereco?.trim() || '',
      observacoes: observacoes?.trim() || '',
    });
    res.status(201).json({ cliente, mensagem: 'Cliente cadastrado!' });
  } catch (erro) {
    next(erro);
  }
};

/** PUT /api/clientes/:id */
export const atualizarCliente = async (req, res, next) => {
  try {
    const cliente = await Client.findOne({ _id: req.params.id, dono: req.user._id });
    if (!cliente) return res.status(404).json({ erro: 'Cliente não encontrado.' });

    const { nome, whatsapp, endereco, observacoes } = req.body;
    if (nome !== undefined) {
      if (!nome.trim()) return res.status(400).json({ erro: 'O nome não pode ficar vazio.' });
      cliente.nome = nome.trim();
    }
    if (whatsapp !== undefined) cliente.whatsapp = whatsapp.trim();
    if (endereco !== undefined) cliente.endereco = endereco.trim();
    if (observacoes !== undefined) cliente.observacoes = observacoes.trim();

    await cliente.save();

    // Mantém o nome copiado nas vendas em dia, caso tenha sido corrigido.
    await Sale.updateMany({ dono: req.user._id, cliente: cliente._id }, { nomeCliente: cliente.nome });

    res.json({ cliente, mensagem: 'Cliente atualizado!' });
  } catch (erro) {
    next(erro);
  }
};

/** DELETE /api/clientes/:id — o histórico de vendas fica preservado (guarda o nome). */
export const excluirCliente = async (req, res, next) => {
  try {
    const cliente = await Client.findOneAndDelete({ _id: req.params.id, dono: req.user._id });
    if (!cliente) return res.status(404).json({ erro: 'Cliente não encontrado.' });

    // Desliga o vínculo nas vendas, mas mantém o nome já registrado nelas.
    await Sale.updateMany({ dono: req.user._id, cliente: cliente._id }, { cliente: null });

    res.json({ mensagem: 'Cliente removido.' });
  } catch (erro) {
    next(erro);
  }
};

/** GET /api/clientes/:id — dados do cliente + resumo das compras dele. */
export const buscarCliente = async (req, res, next) => {
  try {
    const cliente = await Client.findOne({ _id: req.params.id, dono: req.user._id }).lean();
    if (!cliente) return res.status(404).json({ erro: 'Cliente não encontrado.' });

    const vendas = await Sale.find({ dono: req.user._id, cliente: cliente._id }).sort('-data').lean();
    const totalGasto = vendas.reduce((s, v) => s + v.faturamento, 0);

    res.json({
      cliente,
      resumo: {
        compras: vendas.length,
        totalGasto: Number(totalGasto.toFixed(2)),
        ultimaCompra: vendas[0]?.data || null,
      },
      vendas: vendas.slice(0, 20),
    });
  } catch (erro) {
    next(erro);
  }
};
