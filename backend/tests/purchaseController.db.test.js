import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Product;
let StockPurchase;
let compras;
let financeiro;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais-compras'));
  Product = (await import('../src/models/Product.js')).default;
  StockPurchase = (await import('../src/models/StockPurchase.js')).default;
  compras = await import('../src/controllers/purchaseController.js');
  financeiro = await import('../src/controllers/financeController.js');
});

after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => {
  let saida; let erro;
  const res = { json: (x) => { saida = x; }, status: (codigo) => ({ json: (x) => { saida = { _status: codigo, ...x }; } }) };
  await fn(req, res, (e) => { erro = e; });
  return { saida, erro };
};

test('compra paga aumenta estoque e aparece como saída de caixa', async () => {
  const dono = new mongoose.Types.ObjectId();
  const produto = await Product.create({ dono, nome: 'Creme', precoCusto: 10, precoVenda: 20, quantidadeEstoque: 2 });
  const data = '2026-09-10T12:00:00.000Z';
  const criada = await chamar(compras.criarCompra, { user: { _id: dono }, body: {
    itens: [{ produtoId: String(produto._id), quantidade: 3, custoUnitario: '8,50' }],
    data, situacaoPagamento: 'pago', formaPagamento: 'Pix',
  } });
  assert.equal(criada.erro, undefined);
  assert.equal(criada.saida._status, 201);
  assert.equal((await Product.findById(produto._id)).quantidadeEstoque, 5);
  assert.equal((await Product.findById(produto._id)).precoCusto, 8.5);
  assert.equal(criada.saida.compra.total, 25.5);

  const resumo = await chamar(financeiro.resumoFinanceiro, { user: { _id: dono }, query: {
    inicio: '2026-09-01T00:00:00.000Z', fim: '2026-10-01T00:00:00.000Z',
  } });
  assert.equal(resumo.erro, undefined);
  assert.equal(resumo.saida.caixa.saiuCompras, 25.5);
  assert.equal(resumo.saida.caixa.saiu, 25.5);
});

test('compra a prazo entra em contas a pagar e aceita pagamento parcial', async () => {
  const dono = new mongoose.Types.ObjectId();
  const produto = await Product.create({ dono, nome: 'Shampoo', precoCusto: 10, precoVenda: 20, quantidadeEstoque: 0 });
  const criada = await chamar(compras.criarCompra, { user: { _id: dono }, body: {
    itens: [{ produtoId: String(produto._id), quantidade: 10, custoUnitario: '5' }],
    data: '2026-09-10T12:00:00.000Z', situacaoPagamento: 'a_pagar', vencimento: '2026-09-20T12:00:00.000Z',
  } });
  assert.equal(criada.erro, undefined);
  const compraId = String(criada.saida.compra._id);
  const pago = await chamar(compras.registrarPagamentoCompra, { user: { _id: dono }, params: { id: compraId }, body: {
    valor: '20', data: '2026-09-15T12:00:00.000Z', formaPagamento: 'Pix',
  } });
  assert.equal(pago.erro, undefined);
  assert.equal(pago.saida.compra.valorPendente, 30);
  assert.equal(pago.saida.compra.status, 'aberta');

  const resumo = await chamar(financeiro.resumoFinanceiro, { user: { _id: dono }, query: {
    inicio: '2026-09-01T00:00:00.000Z', fim: '2026-10-01T00:00:00.000Z',
  } });
  assert.equal(resumo.saida.caixa.saiuCompras, 20);
  assert.equal(resumo.saida.aPagar.total, 30);
  assert.equal(resumo.saida.aPagar.quantidade, 1);
});

test('cancelamento sem pagamento reverte estoque; com pagamento é bloqueado', async () => {
  const dono = new mongoose.Types.ObjectId();
  const produto = await Product.create({ dono, nome: 'Sabonete', precoCusto: 2, precoVenda: 5, quantidadeEstoque: 1 });
  const base = { user: { _id: dono }, body: {
    itens: [{ produtoId: String(produto._id), quantidade: 4, custoUnitario: '3' }],
    data: '2026-09-10T12:00:00.000Z', situacaoPagamento: 'a_pagar', vencimento: '2026-10-10T12:00:00.000Z',
  } };
  const primeira = await chamar(compras.criarCompra, base);
  const cancelada = await chamar(compras.cancelarCompra, { user: { _id: dono }, params: { id: String(primeira.saida.compra._id) } });
  assert.equal(cancelada.erro, undefined);
  assert.equal((await Product.findById(produto._id)).quantidadeEstoque, 1);
  assert.equal((await Product.findById(produto._id)).precoCusto, 2);
  assert.equal((await StockPurchase.findById(primeira.saida.compra._id)).status, 'cancelada');

  const segunda = await chamar(compras.criarCompra, base);
  await chamar(compras.registrarPagamentoCompra, { user: { _id: dono }, params: { id: String(segunda.saida.compra._id) }, body: { valor: '1', data: '2026-09-11T12:00:00.000Z' } });
  const bloqueada = await chamar(compras.cancelarCompra, { user: { _id: dono }, params: { id: String(segunda.saida.compra._id) } });
  assert.equal(bloqueada.erro.status, 409);
});
