import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Supplier from '../models/Supplier.js';
import StockMovement from '../models/StockMovement.js';
import StockPurchase from '../models/StockPurchase.js';
import { lerPeriodo } from '../utils/periodo.js';
import { valorEmCentavos, precoEmCentavos, reaisDeCentavos } from '../utils/valoresVenda.js';
import { textoSeguro } from '../utils/normalizacao.js';

const erro = (mensagem, status = 400) => Object.assign(new Error(mensagem), { status });

const validarItens = (entrada) => {
  if (!Array.isArray(entrada) || entrada.length < 1 || entrada.length > 50) throw erro('Adicione entre 1 e 50 itens à compra.');
  const chaves = new Set();
  return entrada.map((item) => {
    const produtoId = String(item?.produtoId || '');
    const varianteId = item?.varianteId ? String(item.varianteId) : null;
    const quantidade = Number(item?.quantidade);
    if (!mongoose.isValidObjectId(produtoId) || (varianteId && !mongoose.isValidObjectId(varianteId))) throw erro('Há um produto ou uma variação inválida na compra.');
    if (!Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > 100000) throw erro('Cada quantidade precisa ser um número inteiro válido.');
    const custo = valorEmCentavos(item?.custoUnitario, 'Custo unitário');
    const chave = `${produtoId}:${varianteId || ''}`;
    if (chaves.has(chave)) throw erro('O mesmo produto e variação aparecem duas vezes na compra.');
    chaves.add(chave);
    return { produtoId, varianteId, quantidade, custo };
  });
};

export const listarCompras = async (req, res, next) => {
  try {
    const { inicio, fim } = lerPeriodo(req.query);
    const compras = await StockPurchase.find({ dono: req.user._id, data: { $gte: inicio, $lt: fim } }).sort('-data').lean();
    res.json({ compras });
  } catch (e) { next(e); }
};

export const criarCompra = async (req, res, next) => {
  let sessao;
  try {
    const entrada = validarItens(req.body.itens);
    const data = req.body.data ? new Date(req.body.data) : new Date();
    if (Number.isNaN(data.getTime()) || data.getTime() > Date.now() + 60000) throw erro('Data da compra inválida.');
    const situacao = req.body.situacaoPagamento === 'pago' ? 'pago' : 'a_pagar';
    const vencimento = req.body.vencimento ? new Date(req.body.vencimento) : null;
    if (situacao === 'a_pagar' && (!vencimento || Number.isNaN(vencimento.getTime()))) throw erro('Informe um vencimento válido.');
    if (situacao === 'a_pagar' && vencimento < data) throw erro('O vencimento não pode ser anterior à compra.');
    if (req.body.fornecedorId && !mongoose.isValidObjectId(req.body.fornecedorId)) throw erro('Fornecedor inválido.');

    sessao = await mongoose.startSession();
    let compra;
    await sessao.withTransaction(async () => {
      const ids = [...new Set(entrada.map((item) => item.produtoId))];
      const produtos = await Product.find({ _id: { $in: ids }, dono: req.user._id, arquivado: { $ne: true } }).session(sessao);
      if (produtos.length !== ids.length) throw erro('Um produto da compra não existe mais ou está arquivado.');
      const porId = new Map(produtos.map((produto) => [String(produto._id), produto]));
      const fornecedor = req.body.fornecedorId
        ? await Supplier.findOne({ _id: req.body.fornecedorId, dono: req.user._id }).session(sessao).lean()
        : null;
      if (req.body.fornecedorId && !fornecedor) throw erro('Fornecedor não encontrado.');

      const itens = [];
      const movimentos = [];
      let total = 0;
      for (const item of entrada) {
        const produto = porId.get(item.produtoId);
        const variante = produto.variantes.length ? produto.variantes.id(item.varianteId) : null;
        if (produto.variantes.length && !variante) throw erro(`Escolha uma variação válida para ${produto.nome}.`);
        if (!produto.variantes.length && item.varianteId) throw erro(`${produto.nome} não possui variações.`);
        const subtotal = item.custo * item.quantidade;
        if (!Number.isSafeInteger(subtotal)) throw erro('O valor da compra é grande demais.');
        total += subtotal;
        const saldoAnterior = produto.quantidadeEstoque;
        const custoAnterior = variante ? variante.precoCusto : produto.precoCusto;
        if (variante) {
          variante.quantidadeEstoque += item.quantidade;
          variante.precoCusto = reaisDeCentavos(item.custo);
        } else {
          produto.precoCusto = reaisDeCentavos(item.custo);
        }
        produto.quantidadeEstoque += item.quantidade;
        itens.push({
          produto: produto._id, varianteId: variante?._id || null,
          nomeProduto: produto.nome, nomeVariante: variante?.nome || '',
          quantidade: item.quantidade, custoUnitario: reaisDeCentavos(item.custo), custoAnterior,
          subtotal: reaisDeCentavos(subtotal),
        });
        movimentos.push({
          dono: req.user._id, produto: produto._id, tipo: 'entrada', quantidade: item.quantidade,
          varianteId: variante?._id || null, nomeVariante: variante?.nome || '',
          saldoAnterior, saldoAtual: produto.quantidadeEstoque,
          custoUnitario: reaisDeCentavos(item.custo), motivo: 'Compra de estoque', data,
        });
      }
      if (!Number.isSafeInteger(total) || total < 1) throw erro('O total da compra precisa ser maior que zero.');
      const totalReais = reaisDeCentavos(total);
      [compra] = await StockPurchase.create([{
        dono: req.user._id, fornecedor: fornecedor?._id || null, nomeFornecedor: fornecedor?.nome || '', itens,
        total: totalReais, valorPago: situacao === 'pago' ? totalReais : 0,
        valorPendente: situacao === 'pago' ? 0 : totalReais,
        pagamentos: situacao === 'pago' ? [{ valor: totalReais, data, formaPagamento: textoSeguro(req.body.formaPagamento, 80) || 'Outro' }] : [],
        vencimento: situacao === 'a_pagar' ? vencimento : null, data,
        observacao: textoSeguro(req.body.observacao, 500), status: situacao === 'pago' ? 'paga' : 'aberta',
      }], { session: sessao });
      movimentos.forEach((movimento) => { movimento.compra = compra._id; });
      for (const produto of produtos) await produto.save({ session: sessao });
      await StockMovement.create(movimentos, { session: sessao, ordered: true });
    });
    res.status(201).json({ compra, mensagem: 'Compra registrada e estoque atualizado!' });
  } catch (e) { next(e); }
  finally { if (sessao) await sessao.endSession(); }
};

export const registrarPagamentoCompra = async (req, res, next) => {
  let sessao;
  try {
    const valor = valorEmCentavos(req.body.valor, 'Valor pago');
    if (valor < 1) throw erro('Informe um valor maior que zero.');
    const data = req.body.data ? new Date(req.body.data) : new Date();
    if (Number.isNaN(data.getTime()) || data.getTime() > Date.now() + 60000) throw erro('Data do pagamento inválida.');
    sessao = await mongoose.startSession();
    let compra;
    await sessao.withTransaction(async () => {
      compra = await StockPurchase.findOne({ _id: req.params.id, dono: req.user._id, status: { $ne: 'cancelada' } }).session(sessao);
      if (!compra) throw erro('Compra não encontrada.', 404);
      if (data < compra.data) throw erro('O pagamento não pode ser anterior à compra.');
      const pendente = precoEmCentavos(compra.valorPendente);
      if (valor > pendente) throw erro(`O saldo desta compra é ${reaisDeCentavos(pendente).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`);
      compra.pagamentos.push({ valor: reaisDeCentavos(valor), data, formaPagamento: textoSeguro(req.body.formaPagamento, 80) || 'Outro' });
      compra.valorPago = reaisDeCentavos(precoEmCentavos(compra.valorPago) + valor);
      compra.valorPendente = reaisDeCentavos(pendente - valor);
      compra.status = compra.valorPendente === 0 ? 'paga' : 'aberta';
      await compra.save({ session: sessao });
    });
    res.json({ compra, mensagem: 'Pagamento da compra registrado!' });
  } catch (e) { next(e); }
  finally { if (sessao) await sessao.endSession(); }
};

export const cancelarCompra = async (req, res, next) => {
  let sessao;
  try {
    sessao = await mongoose.startSession();
    await sessao.withTransaction(async () => {
      const compra = await StockPurchase.findOne({ _id: req.params.id, dono: req.user._id }).session(sessao);
      if (!compra) throw erro('Compra não encontrada.', 404);
      if (compra.status === 'cancelada') throw erro('Esta compra já foi cancelada.', 409);
      if (compra.pagamentos.length) throw erro('Esta compra possui pagamentos. Registre a devolução do dinheiro antes de cancelá-la.', 409);
      const ids = [...new Set(compra.itens.map((item) => String(item.produto)))];
      const produtos = await Product.find({ _id: { $in: ids }, dono: req.user._id }).session(sessao);
      if (produtos.length !== ids.length) throw erro('Um produto da compra não existe mais. Não foi possível devolver o estoque.', 409);
      const porId = new Map(produtos.map((produto) => [String(produto._id), produto]));
      const movimentos = [];
      for (const item of compra.itens) {
        const produto = porId.get(String(item.produto));
        const variante = item.varianteId ? produto.variantes.id(item.varianteId) : null;
        if (item.varianteId && !variante) throw erro('Uma variação desta compra não existe mais.', 409);
        const saldoDisponivel = variante ? variante.quantidadeEstoque : produto.quantidadeEstoque;
        if (saldoDisponivel < item.quantidade) throw erro(`Não há estoque suficiente de ${item.nomeProduto} para cancelar esta compra.`, 409);
        const saldoAnterior = produto.quantidadeEstoque;
        if (variante) variante.quantidadeEstoque -= item.quantidade;
        produto.quantidadeEstoque -= item.quantidade;
        const custoAtual = variante ? variante.precoCusto : produto.precoCusto;
        if (precoEmCentavos(custoAtual) === precoEmCentavos(item.custoUnitario)) {
          if (variante) variante.precoCusto = item.custoAnterior;
          else produto.precoCusto = item.custoAnterior;
        }
        movimentos.push({
          dono: req.user._id, produto: produto._id, tipo: 'saida', quantidade: -item.quantidade,
          varianteId: variante?._id || null, nomeVariante: variante?.nome || '', saldoAnterior,
          saldoAtual: produto.quantidadeEstoque, custoUnitario: item.custoUnitario,
          motivo: 'Cancelamento de compra de estoque', compra: compra._id,
        });
      }
      for (const produto of produtos) await produto.save({ session: sessao });
      await StockMovement.create(movimentos, { session: sessao, ordered: true });
      compra.status = 'cancelada';
      compra.valorPendente = 0;
      await compra.save({ session: sessao });
    });
    res.json({ mensagem: 'Compra cancelada e estoque devolvido.' });
  } catch (e) { next(e); }
  finally { if (sessao) await sessao.endSession(); }
};
