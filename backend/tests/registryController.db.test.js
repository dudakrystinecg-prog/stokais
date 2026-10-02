import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Category;
let Supplier;
let SalesChannel;
let PaymentMethod;
let Product;
let Sale;
let StockPurchase;
let ctrl;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  Category = (await import('../src/models/Category.js')).default;
  Supplier = (await import('../src/models/Supplier.js')).default;
  SalesChannel = (await import('../src/models/SalesChannel.js')).default;
  PaymentMethod = (await import('../src/models/PaymentMethod.js')).default;
  Product = (await import('../src/models/Product.js')).default;
  Sale = (await import('../src/models/Sale.js')).default;
  StockPurchase = (await import('../src/models/StockPurchase.js')).default;
  ctrl = await import('../src/controllers/registryController.js');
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
const statusDe = (r) => r.saida?._status ?? (r.erro ? (r.erro.status || 500) : 200);

const criar = (tipo, dono, body) => chamar(ctrl.criarCadastro, { params: { tipo }, user: { _id: dono }, body });
const atualizar = (tipo, dono, id, body) => chamar(ctrl.atualizarCadastro, { params: { tipo, id }, user: { _id: dono }, body });
const excluir = (tipo, dono, id) => chamar(ctrl.excluirCadastro, { params: { tipo, id }, user: { _id: dono }, body: {} });
const listar = (dono) => chamar(ctrl.listarCadastros, { user: { _id: dono }, body: {} });

const novoProduto = (dono, extra = {}) => Product.create({
  dono, nome: 'Produto ' + Math.random().toString(36).slice(2, 7),
  precoCusto: 10, precoVenda: 20, quantidadeEstoque: 5, categoria: 'Geral', ...extra,
});
const novaVenda = (dono, extra = {}) => Sale.create({
  dono, nomeProduto: 'X', quantidade: 1, precoCustoUnitario: 10, precoVendaUnitario: 20,
  faturamento: 20, custoTotal: 10, lucro: 10, data: new Date(), ...extra,
});
const novaCompra = (dono, extra = {}) => StockPurchase.create({
  dono, itens: [{ produto: new mongoose.Types.ObjectId(), nomeProduto: 'X', quantidade: 1, custoUnitario: 10, custoAnterior: 10, subtotal: 10 }],
  total: 10, valorPendente: 10, ...extra,
});

test('isolamento entre dois donos', async () => {
  const a = new mongoose.Types.ObjectId();
  const b = new mongoose.Types.ObjectId();
  await criar('categorias', a, { nome: 'Só da A' });
  const lista = await listar(b);
  const nomes = lista.saida.categorias.map((c) => c.nome);
  assert.ok(!nomes.includes('Só da A'), 'categoria da A não pode aparecer para B');
});

test('adiciona novos canais padrão a contas existentes sem apagar personalizados', async () => {
  const dono = new mongoose.Types.ObjectId();
  await criar('canais', dono, { nome: 'Meu site', tipo: 'online' });
  const lista = await listar(dono);
  const nomes = lista.saida.canais.map((canal) => canal.nome);
  assert.ok(nomes.includes('Facebook'));
  assert.ok(nomes.includes('Meu site'));
});

test('criação e atualização de categoria', async () => {
  const dono = new mongoose.Types.ObjectId();
  const criado = await criar('categorias', dono, { nome: 'Perfumes' });
  assert.equal(statusDe(criado), 201);
  const id = criado.saida.item._id;
  const atualizado = await atualizar('categorias', dono, id, { nome: 'Perfumaria' });
  assert.equal(atualizado.saida.item.nome, 'Perfumaria');
});

test('nome duplicado (normalizado) é rejeitado', async () => {
  const dono = new mongoose.Types.ObjectId();
  await criar('categorias', dono, { nome: 'Perfumes' });
  const dup = await criar('categorias', dono, { nome: '  perfumés ' }); // mesmo nome normalizado
  assert.equal(statusDe(dup), 400);
});

test('validações de campos', async () => {
  const dono = new mongoose.Types.ObjectId();
  const taxaRuim = await criar('pagamentos', dono, { nome: 'Cartão', taxaPercentual: 150 });
  assert.equal(statusDe(taxaRuim), 400);
  const emailRuim = await criar('fornecedores', dono, { nome: 'Forn', email: 'nao-e-email' });
  assert.equal(statusDe(emailRuim), 400);
  const canalRuim = await criar('canais', dono, { nome: 'Canal', tipo: 'espacial' });
  assert.equal(statusDe(canalRuim), 400);
  const prazoRuim = await criar('pagamentos', dono, { nome: 'Boleto', prazoRecebimento: 2.5 });
  assert.equal(statusDe(prazoRuim), 400);
  const ativoRuim = await criar('categorias', dono, { nome: 'Situação estranha', ativo: 'talvez' });
  assert.equal(statusDe(ativoRuim), 400);
  // válido passa e grava os campos
  const ok = await criar('pagamentos', dono, { nome: 'Pix', taxaPercentual: 0, taxaFixa: 1.5, prazoRecebimento: 1 });
  assert.equal(statusDe(ok), 201);
  assert.equal(ok.saida.item.taxaFixa, 1.5);
  const inativa = await criar('categorias', dono, { nome: 'Inativa', ativo: 'false' });
  assert.equal(inativa.saida.item.ativo, false);
});

test('tipo de cadastro inválido é rejeitado', async () => {
  const dono = new mongoose.Types.ObjectId();
  const r = await criar('coisas', dono, { nome: 'X' });
  assert.equal(statusDe(r), 404);
});

test('contagem de uso: categoria, fornecedor, canal e pagamento', async () => {
  const dono = new mongoose.Types.ObjectId();
  // Categoria usada por 1 produto
  await criar('categorias', dono, { nome: 'Cosméticos' });
  await novoProduto(dono, { categoria: 'Cosméticos' });
  // Fornecedor usado por produto + compra
  const forn = await criar('fornecedores', dono, { nome: 'Distribuidora' });
  const fornId = forn.saida.item._id;
  await novoProduto(dono, { fornecedor: fornId });
  await novaCompra(dono, { fornecedor: fornId });
  // Canal usado por 1 venda
  await criar('canais', dono, { nome: 'Feira Livre' });
  await novaVenda(dono, { canalVenda: 'Feira Livre' });
  // Pagamento usado em: venda principal, parte, recebimento e compra
  await criar('pagamentos', dono, { nome: 'CartãoTeste' });
  await novaVenda(dono, { formaPagamento: 'CartãoTeste' });
  await novaVenda(dono, { formaPagamento: 'Outro', pagamentos: [{ formaPagamento: 'CartãoTeste', valor: 10, recebido: 0 }] });
  await novaVenda(dono, { formaPagamento: 'Outro', pagamentos: [{ formaPagamento: 'Outro', valor: 10, recebido: 10, recebimentos: [{ valor: 10, data: new Date(), formaPagamento: 'CartãoTeste', origem: 'manual' }] }] });
  await novaCompra(dono, { pagamentos: [{ valor: 10, data: new Date(), formaPagamento: 'CartãoTeste' }] });

  const lista = await listar(dono);
  const cat = lista.saida.categorias.find((c) => c.nome === 'Cosméticos');
  assert.equal(cat.uso.total, 1);
  assert.equal(cat.uso.produtos, 1);
  const f = lista.saida.fornecedores.find((x) => String(x._id) === String(fornId));
  assert.equal(f.uso.produtos, 1);
  assert.equal(f.uso.compras, 1);
  assert.equal(f.uso.total, 2);
  const canal = lista.saida.canais.find((c) => c.nome === 'Feira Livre');
  assert.equal(canal.uso.total, 1);
  const pag = lista.saida.pagamentos.find((p) => p.nome === 'CartãoTeste');
  assert.equal(pag.uso.vendas, 3); // principal + parte + recebimento (3 vendas distintas)
  assert.equal(pag.uso.compras, 1);
  assert.equal(pag.uso.total, 4);
});

test('exclusão de item SEM uso funciona', async () => {
  const dono = new mongoose.Types.ObjectId();
  const c = await criar('categorias', dono, { nome: 'Temporária' });
  const id = c.saida.item._id;
  const r = await excluir('categorias', dono, id);
  assert.equal(r.saida.mensagem?.length > 0, true);
  assert.equal(await Category.countDocuments({ _id: id }), 0);
});

test('exclusão de item EM USO retorna 409 e não apaga', async () => {
  const dono = new mongoose.Types.ObjectId();
  const c = await criar('categorias', dono, { nome: 'Roupas' });
  const id = c.saida.item._id;
  const prod = await novoProduto(dono, { categoria: 'Roupas' });

  const r = await excluir('categorias', dono, id);
  assert.equal(statusDe(r), 409);
  assert.equal(r.saida.codigo, 'CADASTRO_EM_USO');
  assert.equal(r.saida.uso.total, 1);
  // não apagou o cadastro nem alterou o produto (histórico intacto)
  assert.equal(await Category.countDocuments({ _id: id }), 1);
  const prodDepois = await Product.findById(prod._id).lean();
  assert.equal(prodDepois.categoria, 'Roupas');
});

test('item em uso pode ser inativado por PUT ativo=false', async () => {
  const dono = new mongoose.Types.ObjectId();
  const c = await criar('categorias', dono, { nome: 'Acessórios' });
  const id = c.saida.item._id;
  await novoProduto(dono, { categoria: 'Acessórios' });
  const r = await atualizar('categorias', dono, id, { ativo: false });
  assert.equal(r.saida.item.ativo, false);
  assert.equal(await Category.countDocuments({ _id: id }), 1);
});

test('cadastro textual em uso não pode ser renomeado e perder o vínculo histórico', async () => {
  const dono = new mongoose.Types.ObjectId();
  const c = await criar('canais', dono, { nome: 'Loja física', tipo: 'fisico' });
  const id = c.saida.item._id;
  await novaVenda(dono, { canalVenda: 'Loja física' });

  const r = await atualizar('canais', dono, id, { nome: 'Balcão' });
  assert.equal(statusDe(r), 409);
  assert.equal(r.saida.codigo, 'CADASTRO_EM_USO');
  assert.equal((await SalesChannel.findById(id).lean()).nome, 'Loja física');
});

test('ObjectId inválido não causa erro 500', async () => {
  const dono = new mongoose.Types.ObjectId();
  const upd = await atualizar('categorias', dono, 'id-invalido', { nome: 'X' });
  assert.notEqual(statusDe(upd), 500);
  assert.equal(statusDe(upd), 400);
  const del = await excluir('categorias', dono, 'id-invalido');
  assert.notEqual(statusDe(del), 500);
  assert.equal(statusDe(del), 400);
});

test('histórico de vendas e compras não é alterado por tentativa de exclusão', async () => {
  const dono = new mongoose.Types.ObjectId();
  const forn = await criar('fornecedores', dono, { nome: 'Fornecedor Fixo' });
  const fornId = forn.saida.item._id;
  const compra = await novaCompra(dono, { fornecedor: fornId, nomeFornecedor: 'Fornecedor Fixo' });
  const venda = await novaVenda(dono, { canalVenda: 'WhatsApp', formaPagamento: 'Pix' });

  const r = await excluir('fornecedores', dono, fornId);
  assert.equal(statusDe(r), 409);
  const compraDepois = await StockPurchase.findById(compra._id).lean();
  const vendaDepois = await Sale.findById(venda._id).lean();
  assert.equal(String(compraDepois.fornecedor), String(fornId));
  assert.equal(vendaDepois.formaPagamento, 'Pix');
  assert.equal(await Supplier.countDocuments({ _id: fornId }), 1);
});
