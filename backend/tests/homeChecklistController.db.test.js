import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Product;
let Sale;
let Quote;
let ctrl;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  Product = (await import('../src/models/Product.js')).default;
  Sale = (await import('../src/models/Sale.js')).default;
  Quote = (await import('../src/models/Quote.js')).default;
  ctrl = await import('../src/controllers/homeController.js');
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const inicio = async (user) => {
  let saida;
  const res = { json: (x) => { saida = x; } };
  await ctrl.resumoInicio({ user, query: {} }, res, (e) => { throw e; });
  return saida;
};
const novoProduto = (dono, extra = {}) => Product.create({ dono, nome: 'P', precoCusto: 1, precoVenda: 2, quantidadeEstoque: 1, ...extra });
const novaVenda = (dono) => Sale.create({ dono, nomeProduto: 'X', quantidade: 1, precoCustoUnitario: 1, precoVendaUnitario: 2, faturamento: 2, custoTotal: 1, lucro: 1, data: new Date() });
const novoOrcamento = (dono, numero, status = 'aprovado') => Quote.create({
  dono, numero, nomeCliente: `Cliente ${numero}`, status,
  itens: [{ tipo: 'avulso', descricao: 'Serviço', quantidade: 1, precoUnitario: 50, subtotal: 50 }],
  subtotal: 50, total: 50, respondidoEm: new Date(),
});

test('checklist totalmente vazio', async () => {
  const dono = new mongoose.Types.ObjectId();
  const r = await inicio({ _id: dono, catalogoAtivo: false });
  const pp = r.primeirosPassos;
  assert.equal(pp.total, 3);
  assert.equal(pp.concluidos, 0);
  assert.equal(pp.produto.concluido, false);
  assert.equal(pp.produto.total, 0);
  assert.equal(pp.venda.concluido, false);
  assert.equal(pp.catalogo.concluido, false);
  assert.equal(pp.catalogo.ativo, false);
});

test('produto cadastrado conclui a etapa de produto', async () => {
  const dono = new mongoose.Types.ObjectId();
  await novoProduto(dono, { visivelNoCatalogo: false });
  const pp = (await inicio({ _id: dono, catalogoAtivo: false })).primeirosPassos;
  assert.equal(pp.produto.concluido, true);
  assert.equal(pp.produto.total, 1);
  assert.equal(pp.concluidos, 1);
});

test('venda registrada conclui a etapa de venda', async () => {
  const dono = new mongoose.Types.ObjectId();
  await novaVenda(dono);
  const pp = (await inicio({ _id: dono, catalogoAtivo: false })).primeirosPassos;
  assert.equal(pp.venda.concluido, true);
  assert.equal(pp.venda.total, 1);
});

test('catálogo ativo com produto visível conclui a etapa de catálogo', async () => {
  const dono = new mongoose.Types.ObjectId();
  await novoProduto(dono, { visivelNoCatalogo: true });
  const pp = (await inicio({ _id: dono, catalogoAtivo: true })).primeirosPassos;
  assert.equal(pp.catalogo.ativo, true);
  assert.equal(pp.catalogo.produtosVisiveis, 1);
  assert.equal(pp.catalogo.concluido, true);
});

test('catálogo ativo sem produto visível NÃO conclui', async () => {
  const dono = new mongoose.Types.ObjectId();
  await novoProduto(dono, { visivelNoCatalogo: false });
  const pp = (await inicio({ _id: dono, catalogoAtivo: true })).primeirosPassos;
  assert.equal(pp.catalogo.ativo, true);
  assert.equal(pp.catalogo.produtosVisiveis, 0);
  assert.equal(pp.catalogo.concluido, false);
});

test('checklist é isolado por usuário', async () => {
  const a = new mongoose.Types.ObjectId();
  const b = new mongoose.Types.ObjectId();
  await novoProduto(a, { visivelNoCatalogo: true });
  await novaVenda(a);
  const ppB = (await inicio({ _id: b, catalogoAtivo: true })).primeirosPassos;
  assert.equal(ppB.produto.total, 0);
  assert.equal(ppB.venda.total, 0);
  assert.equal(ppB.catalogo.produtosVisiveis, 0);
});

test('primeirosPassos é aditivo (não remove campos existentes)', async () => {
  const dono = new mongoose.Types.ObjectId();
  const r = await inicio({ _id: dono, catalogoAtivo: false });
  for (const chave of ['resumoHoje', 'resumoMes', 'produtos', 'atencao', 'catalogo', 'vendasRecentes', 'primeirosPassos']) {
    assert.ok(chave in r, `resposta deve conter ${chave}`);
  }
});

test('resumo do mês soma somente vendas do período mensal', async () => {
  const dono = new mongoose.Types.ObjectId();
  await novaVenda(dono);
  await Sale.create({
    dono, nomeProduto: 'Venda antiga', quantidade: 3,
    precoCustoUnitario: 1, precoVendaUnitario: 2,
    faturamento: 6, custoTotal: 3, lucro: 3,
    data: new Date(2020, 0, 15),
  });
  const r = await inicio({ _id: dono, catalogoAtivo: false });
  assert.equal(r.resumoMes.faturamento, 2);
  assert.equal(r.resumoMes.lucro, 1);
  assert.equal(r.resumoMes.numeroVendas, 1);
  assert.equal(r.resumoMes.unidades, 1);
});

test('início mostra somente orçamentos aprovados que aguardam uma OS', async () => {
  const dono = new mongoose.Types.ObjectId();
  await novoOrcamento(dono, 1, 'aprovado');
  await novoOrcamento(dono, 2, 'enviado');
  const r = await inicio({ _id: dono, catalogoAtivo: false });
  assert.equal(r.atencao.orcamentosAprovados, 1);
  assert.equal(r.orcamentosAprovados.length, 1);
  assert.equal(r.orcamentosAprovados[0].numero, 1);
});

test('alerta de orçamento aprovado é isolado por loja', async () => {
  const lojaA = new mongoose.Types.ObjectId();
  const lojaB = new mongoose.Types.ObjectId();
  await novoOrcamento(lojaA, 1);
  const r = await inicio({ _id: lojaB, catalogoAtivo: false });
  assert.equal(r.atencao.orcamentosAprovados, 0);
  assert.deepEqual(r.orcamentosAprovados, []);
});
