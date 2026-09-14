import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import Client from '../models/Client.js';
import { regexDeBusca, plural, reais } from '../utils/helpers.js';
import { salvarImagem, apagarImagem } from '../utils/armazenamento.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO, normalizarOpcao } from '../utils/opcoesVenda.js';


/** Converte "19,90" ou "19.90" em número. */
const paraNumero = (valor, padrao = 0) => {
  if (valor === undefined || valor === null || valor === '') return padrao;
  const n = Number(String(valor).replace(',', '.'));
  return Number.isNaN(n) ? padrao : n;
};

/**
 * LISTAR MEUS PRODUTOS (privado)
 * GET /api/produtos
 */
export const listarProdutos = async (req, res, next) => {
  try {
    const { busca, categoria, ordenar = '-createdAt' } = req.query;

    const filtro = { dono: req.user._id }; // <- so os produtos DESTE usuário
    if (busca) filtro.nome = regexDeBusca(busca);
    if (categoria && categoria !== 'todas') filtro.categoria = categoria;

    const produtos = await Product.find(filtro).sort(ordenar);
    res.json({ total: produtos.length, produtos });
  } catch (erro) {
    next(erro);
  }
};

/** GET /api/produtos/:id */
export const buscarProduto = async (req, res, next) => {
  try {
    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id });
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
    res.json({ produto });
  } catch (erro) {
    next(erro);
  }
};

/**
 * CRIAR PRODUTO (funcionalidade 2)
 * POST /api/produtos   (envia como formulário, porque tem foto junto)
 */
export const criarProduto = async (req, res, next) => {
  let foto = null;
  try {
    const { nome, legenda, precoCusto, precoVenda, quantidadeEstoque, categoria, visivelNoCatalogo } = req.body;

    if (!nome?.trim()) {
      return res.status(400).json({ erro: 'Informe o nome do produto.' });
    }

    // Guarda a foto primeiro; se o cadastro falhar depois, ela é apagada (veja o catch).
    foto = req.file ? await salvarImagem(req.file.buffer, 'produtos') : null;

    const produto = await Product.create({
      dono: req.user._id,
      nome: nome.trim(),
      legenda: legenda || '',
      precoCusto: paraNumero(precoCusto),
      precoVenda: paraNumero(precoVenda),
      quantidadeEstoque: paraNumero(quantidadeEstoque),
      categoria: categoria?.trim() || 'Geral',
      visivelNoCatalogo: visivelNoCatalogo !== 'false' && visivelNoCatalogo !== false,
      fotoUrl: foto?.url || '',
      fotoId: foto?.id || '',
    });

    produto.fotoId = undefined;
    res.status(201).json({ produto, mensagem: 'Produto cadastrado!' });
  } catch (erro) {
    if (foto) await apagarImagem(foto); // não deixa foto órfã se o cadastro falhou
    next(erro);
  }
};

/** PUT /api/produtos/:id */
export const atualizarProduto = async (req, res, next) => {
  let fotoNova = null;
  try {
    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id }).select('+fotoId');
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });

    const b = req.body;
    if (b.nome !== undefined) produto.nome = b.nome.trim();
    if (b.legenda !== undefined) produto.legenda = b.legenda;
    if (b.categoria !== undefined) produto.categoria = b.categoria.trim() || 'Geral';
    if (b.precoCusto !== undefined) produto.precoCusto = paraNumero(b.precoCusto, produto.precoCusto);
    if (b.precoVenda !== undefined) produto.precoVenda = paraNumero(b.precoVenda, produto.precoVenda);
    if (b.quantidadeEstoque !== undefined) produto.quantidadeEstoque = paraNumero(b.quantidadeEstoque, produto.quantidadeEstoque);
    if (b.visivelNoCatalogo !== undefined) {
      produto.visivelNoCatalogo = b.visivelNoCatalogo !== 'false' && b.visivelNoCatalogo !== false;
    }

    let fotoAntiga = null;
    if (req.file) {
      fotoNova = await salvarImagem(req.file.buffer, 'produtos');
      fotoAntiga = { id: produto.fotoId, url: produto.fotoUrl };
      produto.fotoUrl = fotoNova.url;
      produto.fotoId = fotoNova.id;
    }

    await produto.save();
    fotoNova = null; // salvou: a nova foto agora pertence ao produto
    // Só apaga a foto antiga depois de salvar a nova com sucesso.
    if (fotoAntiga) await apagarImagem(fotoAntiga);
    produto.fotoId = undefined;
    res.json({ produto, mensagem: 'Produto atualizado!' });
  } catch (erro) {
    if (fotoNova) await apagarImagem(fotoNova); // não deixa foto órfã se a edição falhou
    next(erro);
  }
};

/** DELETE /api/produtos/:id */
export const excluirProduto = async (req, res, next) => {
  try {
    const produto = await Product.findOneAndDelete({ _id: req.params.id, dono: req.user._id }).select('+fotoId');
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
    await apagarImagem({ id: produto.fotoId, url: produto.fotoUrl });
    res.json({ mensagem: 'Produto excluído.' });
  } catch (erro) {
    next(erro);
  }
};

/**
 * REGISTRAR VENDA - tira do estoque e soma nas vendas.
 * POST /api/produtos/:id/vender   body: { quantidade: 2 }
 */
export const registrarVenda = async (req, res, next) => {
  try {
    const quantidade = paraNumero(req.body.quantidade, 1);
    if (quantidade <= 0) return res.status(400).json({ erro: 'Informe uma quantidade maior que zero.' });

    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id });
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });

    if (produto.quantidadeEstoque < quantidade) {
      return res.status(400).json({
        erro: `Estoque insuficiente. Você tem apenas ${plural(produto.quantidadeEstoque, 'unidade', 'unidades')}.`,
      });
    }

    // Cliente é opcional; se veio um id, confirma que é um cliente desta usuária.
    let cliente = null;
    if (req.body.clienteId) {
      cliente = await Client.findOne({ _id: req.body.clienteId, dono: req.user._id }).lean();
      if (!cliente) return res.status(400).json({ erro: 'Cliente não encontrado.' });
    }

    produto.quantidadeEstoque -= quantidade;
    produto.quantidadeVendida += quantidade;
    await produto.save();

    // Grava a linha no histórico - e daqui que sai o balanço do mês.
    const faturamento = produto.precoVenda * quantidade;
    const custoTotal = produto.precoCusto * quantidade;

    const venda = await Sale.create({
      dono: req.user._id,
      produto: produto._id,
      nomeProduto: produto.nome,
      fotoProduto: produto.fotoUrl,
      categoria: produto.categoria,
      quantidade,
      precoCustoUnitario: produto.precoCusto,
      precoVendaUnitario: produto.precoVenda,
      faturamento,
      custoTotal,
      lucro: faturamento - custoTotal,
      canalVenda: normalizarOpcao(req.body.canalVenda, CANAIS_VENDA),
      formaPagamento: normalizarOpcao(req.body.formaPagamento, FORMAS_PAGAMENTO),
      cliente: cliente?._id || null,
      nomeCliente: cliente?.nome || '',
      // Permite lancar uma venda de outro dia, se vier a data no pedido.
      data: req.body.data ? new Date(req.body.data) : new Date(),
      observacao: req.body.observacao || '',
    });

    res.json({
      produto,
      venda,
      mensagem: `Venda registrada! Lucro desta venda: ${reais(faturamento - custoTotal)}`,
    });
  } catch (erro) {
    next(erro);
  }
};

/** POST /api/produtos/:id/repor  body: { quantidade: 10 } */
export const reporEstoque = async (req, res, next) => {
  try {
    const quantidade = paraNumero(req.body.quantidade, 0);
    if (quantidade <= 0) return res.status(400).json({ erro: 'Informe uma quantidade maior que zero.' });

    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id });
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });

    produto.quantidadeEstoque += quantidade;
    await produto.save();
    res.json({ produto, mensagem: 'Estoque reposto!' });
  } catch (erro) {
    next(erro);
  }
};
