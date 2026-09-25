import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl; let Product; let controller;
before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais-lotes'));
  Product = (await import('../src/models/Product.js')).default;
  controller = await import('../src/controllers/productBatchController.js');
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => {
  let saida; let erro;
  const res = { json: (x) => { saida = x; }, status: (codigo) => ({ json: (x) => { saida = { _status: codigo, ...x }; } }) };
  await fn(req, res, (e) => { erro = e; });
  return { saida, erro };
};

test('pré-validação distingue linha nova, conflito e inválida', async () => {
  const dono = new mongoose.Types.ObjectId();
  await Product.create({ dono, nome: 'Existente', sku: 'EX-1', precoCusto: 1, precoVenda: 2 });
  const resposta = await chamar(controller.validarImportacao, { user: { _id: dono }, body: { itens: [
    { linha: 2, nome: 'Novo', sku: 'NOVO', precoVenda: '10' },
    { linha: 3, nome: 'Atualizar', sku: 'EX-1', precoVenda: '12' },
    { linha: 4, nome: '', precoVenda: 'x' },
  ] } });
  assert.equal(resposta.erro, undefined);
  assert.deepEqual(resposta.saida.resumo, { total: 3, validas: 1, conflitos: 1, invalidas: 1 });
});

test('importa novas linhas, ignora conflito e registra estoque inicial', async () => {
  const dono = new mongoose.Types.ObjectId();
  await Product.create({ dono, nome: 'Existente', sku: 'IGNORAR', precoCusto: 1, precoVenda: 2 });
  const resposta = await chamar(controller.importarProdutos, { user: { _id: dono }, body: { modo: 'ignorar', itens: [
    { linha: 2, nome: 'Novo', categoria: 'Importados', sku: 'NOVO-2', precoCusto: '4,50', precoVenda: '9,90', quantidadeEstoque: 7 },
    { linha: 3, nome: 'Outro nome', sku: 'IGNORAR', precoVenda: '12' },
  ] } });
  assert.equal(resposta.erro, undefined);
  assert.equal(resposta.saida._status, 201);
  assert.deepEqual(resposta.saida.resultado, { criadas: 1, atualizadas: 0, ignoradas: 1, erros: 0 });
  const novo = await Product.findOne({ dono, sku: 'NOVO-2' });
  assert.equal(novo.quantidadeEstoque, 7);
  assert.equal(novo.precoCusto, 4.5);
});

test('modo atualizar altera produto simples e recusa produto com variações', async () => {
  const dono = new mongoose.Types.ObjectId();
  const simples = await Product.create({ dono, nome: 'Simples', sku: 'UP-1', precoCusto: 1, precoVenda: 2, quantidadeEstoque: 1 });
  await Product.create({ dono, nome: 'Variado', precoCusto: 1, precoVenda: 2, variantes: [{ nome: 'M', sku: 'VAR-M', precoCusto: 1, precoVenda: 2, quantidadeEstoque: 1 }] });
  const resposta = await chamar(controller.importarProdutos, { user: { _id: dono }, body: { modo: 'atualizar', itens: [
    { linha: 2, nome: 'Simples novo', sku: 'UP-1', precoCusto: '3', precoVenda: '8', quantidadeEstoque: 5 },
    { linha: 3, nome: 'Não alterar', sku: 'VAR-M', precoVenda: '10' },
  ] } });
  assert.equal(resposta.erro, undefined);
  assert.equal(resposta.saida.resultado.atualizadas, 1);
  assert.equal(resposta.saida.resultado.erros, 1);
  const atualizado = await Product.findById(simples._id);
  assert.equal(atualizado.nome, 'Simples novo');
  assert.equal(atualizado.quantidadeEstoque, 5);
});

test('edição em lote respeita proprietário e aplica somente campos permitidos', async () => {
  const dono = new mongoose.Types.ObjectId();
  const outro = new mongoose.Types.ObjectId();
  const [a, b, c] = await Product.create([
    { dono, nome: 'A', precoCusto: 1, precoVenda: 2 },
    { dono, nome: 'B', precoCusto: 1, precoVenda: 2 },
    { dono: outro, nome: 'C', precoCusto: 1, precoVenda: 2 },
  ]);
  const ok = await chamar(controller.atualizarProdutosEmLote, { user: { _id: dono }, body: {
    ids: [String(a._id), String(b._id)], alteracoes: { categoria: 'Promoção', estoqueMinimo: 9, visivelNoCatalogo: false },
  } });
  assert.equal(ok.erro, undefined);
  assert.equal((await Product.findById(a._id)).estoqueMinimo, 9);
  const proibido = await chamar(controller.atualizarProdutosEmLote, { user: { _id: dono }, body: {
    ids: [String(a._id), String(c._id)], alteracoes: { estoqueMinimo: 1 },
  } });
  assert.equal(proibido.erro.status, 404);
  assert.equal((await Product.findById(a._id)).estoqueMinimo, 9);
});

test('duas importações simultâneas não duplicam o mesmo SKU', async () => {
  const dono = new mongoose.Types.ObjectId();
  await Product.syncIndexes();
  const requisicao = () => chamar(controller.importarProdutos, { user: { _id: dono }, body: {
    modo: 'ignorar', itens: [{ linha: 2, nome: 'Concorrente', sku: 'UNICO-1', precoVenda: '10' }],
  } });
  const [a, b] = await Promise.all([requisicao(), requisicao()]);
  assert.equal(await Product.countDocuments({ dono, sku: 'UNICO-1' }), 1);
  assert.equal([a, b].filter((r) => !r.erro).length, 2);
  assert.equal(a.saida.resultado.criadas + b.saida.resultado.criadas, 1);
  assert.equal(a.saida.resultado.ignoradas + b.saida.resultado.ignoradas, 1);
});
