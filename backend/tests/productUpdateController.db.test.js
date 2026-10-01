import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl; let Product; let StockMovement; let controller;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais-produto-edicao'));
  Product = (await import('../src/models/Product.js')).default;
  StockMovement = (await import('../src/models/StockMovement.js')).default;
  controller = await import('../src/controllers/productController.js');
});

beforeEach(async () => {
  await Promise.all([Product.deleteMany({}), StockMovement.deleteMany({})]);
});

after(async () => {
  await mongoose.disconnect();
  await repl?.stop();
});

const chamar = async (fn, req) => {
  let saida; let erro;
  const res = {
    json: (valor) => { saida = valor; },
    status: (codigo) => ({ json: (valor) => { saida = { _status: codigo, ...valor }; } }),
  };
  await fn(req, res, (falha) => { erro = falha; });
  return { saida, erro };
};

test('edição direta altera o estoque e registra a diferença no histórico', async () => {
  const dono = new mongoose.Types.ObjectId();
  const produto = await Product.create({
    dono, nome: 'Produto simples', precoCusto: 10, precoVenda: 20, quantidadeEstoque: 3,
  });

  const resposta = await chamar(controller.atualizarProduto, {
    user: { _id: dono },
    params: { id: String(produto._id) },
    body: { quantidadeEstoque: '8' },
  });

  assert.equal(resposta.erro, undefined);
  assert.equal(resposta.saida.produto.quantidadeEstoque, 8);
  const movimento = await StockMovement.findOne({ produto: produto._id });
  assert.equal(movimento.tipo, 'ajuste');
  assert.equal(movimento.quantidade, 5);
  assert.equal(movimento.saldoAnterior, 3);
  assert.equal(movimento.saldoAtual, 8);
});

test('edição recusa estoque negativo ou fracionado', async () => {
  const dono = new mongoose.Types.ObjectId();
  const produto = await Product.create({
    dono, nome: 'Produto validado', precoCusto: 10, precoVenda: 20, quantidadeEstoque: 3,
  });

  for (const quantidadeEstoque of ['-1', '2.5']) {
    const resposta = await chamar(controller.atualizarProduto, {
      user: { _id: dono },
      params: { id: String(produto._id) },
      body: { quantidadeEstoque },
    });
    assert.equal(resposta.erro?.status, 400);
  }

  assert.equal((await Product.findById(produto._id)).quantidadeEstoque, 3);
  assert.equal(await StockMovement.countDocuments({ produto: produto._id }), 0);
});
