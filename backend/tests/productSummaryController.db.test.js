import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Product;
let ctrl;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  Product = (await import('../src/models/Product.js')).default;
  ctrl = await import('../src/controllers/productController.js');
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => {
  let saida; let erro;
  const res = { json: (x) => { saida = x; }, status: (c) => ({ json: (x) => { saida = { _status: c, ...x }; } }) };
  await fn(req, res, (e) => { erro = e; });
  return { saida, erro };
};
const statusDe = (r) => r.saida?._status ?? (r.erro ? (r.erro.status || 500) : 200);

/* ---------- função pura ---------- */

test('calcularResumoProdutos: produto simples', () => {
  const r = ctrl.calcularResumoProdutos([{ quantidadeEstoque: 5, precoCusto: 10, precoVenda: 20 }]);
  assert.equal(r.valorInvestido, 50);
  assert.equal(r.valorVendaPotencial, 100);
  assert.equal(r.lucroPotencial, 50);
  assert.equal(r.margemPotencial, 50);
  assert.equal(r.unidadesEmEstoque, 5);
  assert.equal(r.produtosAtivos, 1);
});

test('calcularResumoProdutos: produto com variações usa cada variação', () => {
  const r = ctrl.calcularResumoProdutos([{ variantes: [
    { quantidadeEstoque: 2, precoCusto: 5, precoVenda: 10 },
    { quantidadeEstoque: 3, precoCusto: 8, precoVenda: 20 },
  ] }]);
  assert.equal(r.valorInvestido, 34); // 5*2 + 8*3
  assert.equal(r.valorVendaPotencial, 80); // 10*2 + 20*3
  assert.equal(r.lucroPotencial, 46);
  assert.equal(r.unidadesEmEstoque, 5);
});

test('calcularResumoProdutos: sem venda potencial não gera NaN/Infinity', () => {
  const r = ctrl.calcularResumoProdutos([{ quantidadeEstoque: 0, precoCusto: 10, precoVenda: 20 }]);
  assert.equal(r.margemPotencial, 0);
  for (const v of Object.values(r)) assert.ok(Number.isFinite(v), 'todos os números são finitos');
});

/* ---------- GET /api/produtos/resumo ---------- */

const seedProdutos = async (dono) => {
  await Product.create([
    { dono, nome: 'P1', precoCusto: 10, precoVenda: 20, quantidadeEstoque: 5, estoqueMinimo: 2, quantidadeVendida: 3, categoria: 'A' },
    { dono, nome: 'P2', estoqueMinimo: 1, quantidadeVendida: 0, categoria: 'A', variantes: [
      { nome: 'v1', precoCusto: 5, precoVenda: 10, quantidadeEstoque: 2 },
      { nome: 'v2', precoCusto: 8, precoVenda: 20, quantidadeEstoque: 3 },
    ] },
    { dono, nome: 'P3', precoCusto: 10, precoVenda: 20, quantidadeEstoque: 0, estoqueMinimo: 5, quantidadeVendida: 1, categoria: 'A' },
    { dono, nome: 'P4', precoCusto: 3, precoVenda: 6, quantidadeEstoque: 2, estoqueMinimo: 5, quantidadeVendida: 2, categoria: 'A' },
    { dono, nome: 'P5', precoCusto: 100, precoVenda: 200, quantidadeEstoque: 10, estoqueMinimo: 1, quantidadeVendida: 0, categoria: 'A', arquivado: true },
  ]);
};

test('resumo ignora arquivados e calcula atalhos', async () => {
  const dono = new mongoose.Types.ObjectId();
  await seedProdutos(dono);
  const r = await chamar(ctrl.resumoProdutos, { user: { _id: dono }, query: {} });
  const { resumo, atalhos } = r.saida;
  assert.equal(resumo.produtosAtivos, 4);
  assert.equal(resumo.unidadesEmEstoque, 12); // 5 + 5 + 0 + 2
  assert.equal(resumo.valorInvestido, 90); // 50 + 34 + 0 + 6
  assert.equal(resumo.valorVendaPotencial, 192); // 100 + 80 + 0 + 12
  assert.equal(resumo.lucroPotencial, 102);
  assert.equal(atalhos.semEstoque, 1); // P3
  assert.equal(atalhos.estoqueBaixo, 1); // P4
  assert.equal(atalhos.nuncaVendidos, 1); // P2
  assert.equal(atalhos.arquivados, 1); // P5
  for (const v of Object.values(resumo)) assert.ok(Number.isFinite(v));
});

test('resumo é isolado por dono', async () => {
  const a = new mongoose.Types.ObjectId();
  const b = new mongoose.Types.ObjectId();
  await Product.create({ dono: a, nome: 'Só da A', precoCusto: 1, precoVenda: 2, quantidadeEstoque: 1 });
  const r = await chamar(ctrl.resumoProdutos, { user: { _id: b }, query: {} });
  assert.equal(r.saida.resumo.produtosAtivos, 0);
});

/* ---------- filtros de situação em GET /api/produtos ---------- */

test('filtros de situação retornam os produtos certos', async () => {
  const dono = new mongoose.Types.ObjectId();
  await seedProdutos(dono);
  const nomes = async (situacao) => {
    const r = await chamar(ctrl.listarProdutos, { user: { _id: dono }, query: { situacao } });
    return r.saida.produtos.map((p) => p.nome).sort();
  };
  assert.deepEqual(await nomes('sem_estoque'), ['P3']);
  assert.deepEqual(await nomes('estoque_baixo'), ['P4']);
  assert.deepEqual(await nomes('nunca_vendido'), ['P2']);
  assert.deepEqual(await nomes('arquivados'), ['P5']);
});

test('situação inválida retorna 400', async () => {
  const dono = new mongoose.Types.ObjectId();
  const r = await chamar(ctrl.listarProdutos, { user: { _id: dono }, query: { situacao: 'foo' } });
  assert.equal(statusDe(r), 400);
});

test('listar sem situação preserva contrato { total, produtos }', async () => {
  const dono = new mongoose.Types.ObjectId();
  await seedProdutos(dono);
  const r = await chamar(ctrl.listarProdutos, { user: { _id: dono }, query: {} });
  assert.equal(typeof r.saida.total, 'number');
  assert.ok(Array.isArray(r.saida.produtos));
  assert.equal(r.saida.total, 4); // arquivado fora por padrão
});
