import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Product;
let Sale;
let salesController;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  Product = (await import('../src/models/Product.js')).default;
  Sale = (await import('../src/models/Sale.js')).default;
  salesController = await import('../src/controllers/salesController.js');
});

after(async () => {
  await mongoose.disconnect();
  await repl?.stop();
});

/** Chama um controller (req,res,next) e captura resposta OU erro. */
const chamar = async (fn, req) => {
  let saida;
  let erro;
  const res = {
    json: (x) => { saida = x; },
    status: (codigo) => ({ json: (x) => { saida = { _status: codigo, ...x }; } }),
  };
  await fn(req, res, (e) => { erro = e; });
  return { saida, erro };
};

/* ============================================================
   TAREFA 1 — estorno seguro com variações
   ============================================================ */

test('estorno de venda SEM variação devolve ao estoque do produto', async () => {
  const dono = new mongoose.Types.ObjectId();
  const produto = await Product.create({ dono, nome: 'Sabonete', precoCusto: 40, precoVenda: 100, quantidadeEstoque: 5 });
  const venda = await Sale.create({
    dono, produto: produto._id, nomeProduto: 'Sabonete', quantidade: 2,
    precoCustoUnitario: 40, precoVendaUnitario: 100, faturamento: 200, custoTotal: 80, lucro: 120, data: new Date(),
  });

  const { erro } = await chamar(salesController.excluirVenda, { user: { _id: dono }, params: { id: String(venda._id) } });
  assert.equal(erro, undefined);
  const atualizado = await Product.findById(produto._id).lean();
  assert.equal(atualizado.quantidadeEstoque, 7); // 5 + 2
  assert.equal(await Sale.countDocuments({ _id: venda._id }), 0);
});

test('estorno de venda nova COM varianteId devolve à variação certa', async () => {
  const dono = new mongoose.Types.ObjectId();
  const produto = await Product.create({
    dono, nome: 'Camiseta', precoCusto: 40, precoVenda: 100,
    variantes: [{ nome: 'M', precoCusto: 40, precoVenda: 100, quantidadeEstoque: 3 }],
  });
  const varianteId = produto.variantes[0]._id;
  const venda = await Sale.create({
    dono, produto: produto._id, varianteId, nomeProduto: 'Camiseta', nomeVariante: 'M', quantidade: 1,
    precoCustoUnitario: 40, precoVendaUnitario: 100, faturamento: 100, custoTotal: 40, lucro: 60, data: new Date(),
  });

  const { erro } = await chamar(salesController.excluirVenda, { user: { _id: dono }, params: { id: String(venda._id) } });
  assert.equal(erro, undefined);
  const atualizado = await Product.findById(produto._id).lean();
  assert.equal(atualizado.variantes[0].quantidadeEstoque, 4); // 3 + 1
  assert.equal(atualizado.quantidadeEstoque, 4);
});

test('estorno de venda ANTIGA (sem variação) em produto que passou a ter variações é bloqueado (409) sem mexer no estoque', async () => {
  const dono = new mongoose.Types.ObjectId();
  const produto = await Product.create({
    dono, nome: 'Tênis', precoCusto: 40, precoVenda: 100,
    variantes: [{ nome: '38', precoCusto: 40, precoVenda: 100, quantidadeEstoque: 3 }],
  });
  const venda = await Sale.create({
    dono, produto: produto._id, nomeProduto: 'Tênis', quantidade: 2, // SEM varianteId
    precoCustoUnitario: 40, precoVendaUnitario: 100, faturamento: 200, custoTotal: 80, lucro: 120, data: new Date(),
  });

  const { erro } = await chamar(salesController.excluirVenda, { user: { _id: dono }, params: { id: String(venda._id) } });
  assert.ok(erro, 'deveria falhar');
  assert.equal(erro.status, 409);
  assert.equal(erro.codigo, 'ESTORNO_ESTOQUE_INDEFINIDO');
  // Nada mudou: estoque intacto e venda preservada.
  const atualizado = await Product.findById(produto._id).lean();
  assert.equal(atualizado.variantes[0].quantidadeEstoque, 3);
  assert.equal(await Sale.countDocuments({ _id: venda._id }), 1);

  // Após o ajuste manual, a confirmação explícita remove somente a venda.
  const confirmado = await chamar(salesController.excluirVenda, {
    user: { _id: dono }, params: { id: String(venda._id) }, query: { semReporEstoque: 'true' },
  });
  assert.equal(confirmado.erro, undefined);
  const aposRemocao = await Product.findById(produto._id).lean();
  assert.equal(aposRemocao.variantes[0].quantidadeEstoque, 3);
  assert.equal(await Sale.countDocuments({ _id: venda._id }), 0);
});

/* ============================================================
   TAREFA 2 — relatório por forma de pagamento (com rateio)
   ============================================================ */

test('relatório distribui faturamento e lucro por forma de pagamento sem duplicar', async () => {
  const dono = new mongoose.Types.ObjectId();
  const data = new Date('2026-09-15T12:00:00.000Z');
  await Sale.create([
    // 1) Imediato: tudo em Pix
    { dono, nomeProduto: 'A', quantidade: 1, precoCustoUnitario: 60, precoVendaUnitario: 100,
      faturamento: 100, custoTotal: 60, lucro: 40, data, formaPagamento: 'Pix',
      pagamentos: [{ formaPagamento: 'Pix', valor: 100, recebido: 100 }] },
    // 2) Dividido: Pix 60 + Dinheiro 40
    { dono, nomeProduto: 'B', quantidade: 1, precoCustoUnitario: 60, precoVendaUnitario: 100,
      faturamento: 100, custoTotal: 60, lucro: 40, data, formaPagamento: 'Pix', modoPagamento: 'dividido',
      pagamentos: [{ formaPagamento: 'Pix', valor: 60, recebido: 60 }, { formaPagamento: 'Dinheiro', valor: 40, recebido: 40 }] },
    // 3) Antiga: sem pagamentos, forma Cartão
    { dono, nomeProduto: 'C', quantidade: 1, precoCustoUnitario: 30, precoVendaUnitario: 50,
      faturamento: 50, custoTotal: 30, lucro: 20, data, formaPagamento: 'Cartão' },
  ]);

  const req = { user: { _id: dono }, query: {
    inicio: '2026-09-01T00:00:00.000Z', fim: '2026-10-01T00:00:00.000Z',
  } };
  const { saida, erro } = await chamar(salesController.relatorioMensal, req);
  assert.equal(erro, undefined);

  const porForma = Object.fromEntries(saida.porPagamento.map((p) => [p.rotulo, p]));
  // Pix: 100 (imediato) + 60 (rateio dividido) = 160 ; lucro 40 + 24 = 64 ; vendas 2
  assert.equal(porForma.Pix.faturamento, 160);
  assert.equal(porForma.Pix.lucro, 64);
  assert.equal(porForma.Pix.vendas, 2);
  // Dinheiro: 40 ; lucro rateado 16 ; vendas 1
  assert.equal(porForma.Dinheiro.faturamento, 40);
  assert.equal(porForma.Dinheiro.lucro, 16);
  assert.equal(porForma.Dinheiro.vendas, 1);
  // Cartão (venda antiga): 50 ; lucro 20 ; vendas 1
  assert.equal(porForma.Cartão.faturamento, 50);
  assert.equal(porForma.Cartão.lucro, 20);
  assert.equal(porForma.Cartão.vendas, 1);

  // A soma por forma fecha exatamente com o total do período (sem duplicar).
  const somaFat = saida.porPagamento.reduce((s, p) => s + p.faturamento, 0);
  const somaLucro = saida.porPagamento.reduce((s, p) => s + p.lucro, 0);
  assert.equal(Number(somaFat.toFixed(2)), saida.resumo.faturamento); // 250
  assert.equal(Number(somaLucro.toFixed(2)), saida.resumo.lucroBruto); // 100
});
