import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl; let User; let Product; let Catalog; let CatalogStatDetail; let Order; let ctrl; let publico; let pedidos; let metaCatalogo; let migrarCatalogos;
before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais-catalogos'));
  User = (await import('../src/models/User.js')).default;
  Product = (await import('../src/models/Product.js')).default;
  Catalog = (await import('../src/models/Catalog.js')).default;
  CatalogStatDetail = (await import('../src/models/CatalogStatDetail.js')).default;
  Order = (await import('../src/models/Order.js')).default;
  ctrl = await import('../src/controllers/catalogController.js');
  publico = await import('../src/controllers/publicController.js');
  pedidos = await import('../src/controllers/orderController.js');
  metaCatalogo = await import('../src/utils/metaCatalogo.js');
  ({ migrarCatalogos } = await import('../scripts/migrarCatalogos.js'));
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => { let saida; let erro; const res = { json: (x) => { saida = x; }, status: (c) => ({ json: (x) => { saida = { _status: c, ...x }; } }) }; await fn(req, res, (e) => { erro = e; }); return { saida, erro }; };
const usuario = async (nivel = 'profissional') => { const s = Math.random().toString(36).slice(2, 8); return User.create({ nome: 'Loja', email: `cat-${s}@x.com`, senha: 'segredo123', slug: `loja-${s}`, codigoIndicacao: `C${s}`, loja: { nome: 'Minha loja' }, plano: { tipo: 'ativo', nivel, pagoAte: new Date(Date.now() + 86400000) } }); };

test('preview compartilhada prioriza a capa escolhida em vez da foto de produto', async () => {
  const u = await usuario('essencial');
  u.loja.capaUrl = 'https://ik.imagekit.io/stokais/capas/capa-da-loja.jpg';
  await u.save();
  await Product.create({
    dono: u._id, nome: 'Produto mais vendido', precoCusto: 2, precoVenda: 4,
    quantidadeEstoque: 1, quantidadeVendida: 99, visivelNoCatalogo: true,
    fotoUrl: 'https://ik.imagekit.io/stokais/produtos/produto.jpg',
  });

  const dados = await metaCatalogo.dadosDoCatalogo(u.slug);
  assert.equal(dados.capa.fotoUrl, u.loja.capaUrl);
  assert.equal(dados.capa.origem, 'loja');
});

test('lista cria o catálogo principal compatível com o slug antigo', async () => {
  const u = await usuario();
  const r = await chamar(ctrl.listarCatalogos, { user: u });
  assert.equal(r.saida.catalogos.length, 1);
  assert.equal(r.saida.catalogos[0].slug, u.slug);
  assert.equal(r.saida.catalogos[0].padrao, true);
  assert.equal(r.saida.limite, 2);
});

test('cria catálogo selecionado, valida propriedade e respeita limite', async () => {
  const u = await usuario('profissional');
  const p = await Product.create({ dono: u._id, nome: 'Produto', precoCusto: 10, precoVenda: 20, quantidadeEstoque: 1 });
  const criado = await chamar(ctrl.criarCatalogo, { user: u, body: { nome: 'Atacado', modoProdutos: 'selecionados', produtos: [String(p._id)] } });
  assert.equal(criado.saida._status, 201);
  assert.equal(criado.saida.catalogo.produtos.length, 1);
  const limite = await chamar(ctrl.criarCatalogo, { user: u, body: { nome: 'Terceiro' } });
  assert.equal(limite.saida._status, 403);
  const outro = await usuario();
  const pOutro = await Product.create({ dono: outro._id, nome: 'Alheio', precoCusto: 1, precoVenda: 2, quantidadeEstoque: 1 });
  const invalido = await chamar(ctrl.atualizarCatalogo, { user: u, params: { id: String(criado.saida.catalogo._id) }, body: { produtos: [String(pOutro._id)] } });
  assert.equal(invalido.erro?.status, 400);
});

test('não exclui principal e isola catálogos por dono', async () => {
  const a = await usuario(); const b = await usuario();
  const lista = await chamar(ctrl.listarCatalogos, { user: a });
  const id = String(lista.saida.catalogos[0]._id);
  assert.equal((await chamar(ctrl.excluirCatalogo, { user: a, params: { id } })).saida._status, 409);
  assert.equal((await chamar(ctrl.atualizarCatalogo, { user: b, params: { id }, body: { nome: 'Invadido' } })).saida._status, 404);
  assert.equal((await Catalog.findById(id)).nome, 'Minha loja');
});

test('link público respeita a seleção e contabiliza por catálogo', async () => {
  const u = await usuario('profissional');
  const visivel = await Product.create({ dono: u._id, nome: 'Visível', precoCusto: 5, precoVenda: 10, quantidadeEstoque: 2, visivelNoCatalogo: true });
  await Product.create({ dono: u._id, nome: 'Fora', precoCusto: 5, precoVenda: 10, quantidadeEstoque: 2, visivelNoCatalogo: true });
  const criado = await chamar(ctrl.criarCatalogo, { user: u, body: { nome: 'Seleção', modoProdutos: 'selecionados', produtos: [String(visivel._id)] } });
  const slug = criado.saida.catalogo.slug;
  const pagina = await chamar(publico.catalogoPublico, { params: { slug } });
  assert.equal(pagina.saida.produtos.length, 1);
  assert.equal(pagina.saida.produtos[0].nome, 'Visível');
  assert.equal(pagina.saida.catalogo.slug, slug);
  await chamar(publico.registrarVisita, { params: { slug } });
  const detalhe = await CatalogStatDetail.findOne({ catalogo: criado.saida.catalogo._id }).lean();
  assert.equal(detalhe.visitas, 1);
});

test('link público legado continua funcionando antes da migração', async () => {
  const u = await usuario('essencial');
  await Product.create({ dono: u._id, nome: 'Legado', precoCusto: 2, precoVenda: 4, quantidadeEstoque: 1, visivelNoCatalogo: true });
  const pagina = await chamar(publico.catalogoPublico, { params: { slug: u.slug } });
  assert.equal(pagina.saida.produtos[0].nome, 'Legado');
  assert.equal(pagina.saida.catalogo.id, null);
});

test('link público só sinaliza Instagram quando a loja autoriza a exibição', async () => {
  const u = await usuario('essencial');
  u.loja.instagram = '@lojateste';
  await u.save();
  const paginaOculta = await chamar(publico.catalogoPublico, { params: { slug: u.slug } });
  assert.equal(paginaOculta.saida.loja.instagram, '');
  assert.equal(paginaOculta.saida.loja.exibirInstagramCatalogo, false);

  u.loja.exibirInstagramCatalogo = true;
  await u.save();
  const paginaPublica = await chamar(publico.catalogoPublico, { params: { slug: u.slug } });
  assert.equal(paginaPublica.saida.loja.exibirInstagramCatalogo, true);
  assert.equal(paginaPublica.saida.loja.instagram, '@lojateste');
});

test('pedido público aceita apenas produtos do catálogo e registra sua origem', async () => {
  const u = await usuario('profissional');
  const permitido = await Product.create({ dono: u._id, nome: 'Permitido', precoCusto: 2, precoVenda: 8, quantidadeEstoque: 3, visivelNoCatalogo: true });
  const excluido = await Product.create({ dono: u._id, nome: 'Excluído', precoCusto: 2, precoVenda: 9, quantidadeEstoque: 3, visivelNoCatalogo: true });
  const criado = await chamar(ctrl.criarCatalogo, { user: u, body: { nome: 'Lista curta', modoProdutos: 'selecionados', produtos: [String(permitido._id)] } });

  const semAceite = await chamar(publico.registrarPedido, { params: { slug: criado.saida.catalogo.slug }, body: { nomeCliente: 'Cliente', itens: [{ id: String(permitido._id), qtd: 1 }] } });
  assert.match(semAceite.erro?.message || '', /condições do pedido/);
  const negado = await chamar(publico.registrarPedido, { params: { slug: criado.saida.catalogo.slug }, body: { nomeCliente: 'Cliente', aceiteTermos: true, itens: [{ id: String(excluido._id), qtd: 1 }] } });
  assert.ok(negado.erro);
  assert.equal(await Order.countDocuments({ dono: u._id }), 0);

  const aceito = await chamar(publico.registrarPedido, { params: { slug: criado.saida.catalogo.slug }, body: { nomeCliente: 'Cliente', aceiteTermos: true, itens: [{ id: String(permitido._id), qtd: 1 }] } });
  assert.equal(aceito.saida._status, 201);
  const pedido = await Order.findById(aceito.saida.pedidoId).lean();
  assert.equal(String(pedido.catalogo), String(criado.saida.catalogo._id));
  assert.equal(pedido.aceiteTermos, true);
  assert.equal(pedido.versaoTermos, 'catalogo-v1');
  assert.ok(pedido.aceiteTermosEm);
});

test('lista pedidos com origem, legado e filtro isolado por dono', async () => {
  const u = await usuario('profissional');
  const outro = await usuario('profissional');
  const lista = await chamar(ctrl.listarCatalogos, { user: u });
  const listaOutro = await chamar(ctrl.listarCatalogos, { user: outro });
  const catalogo = lista.saida.catalogos[0];
  await Order.create({ dono: u._id, catalogo: catalogo._id, nomeCliente: 'Novo', total: 0 });
  await Order.create({ dono: u._id, catalogo: null, nomeCliente: 'Antigo', total: 0 });

  const todos = await chamar(pedidos.listarPedidos, { user: u, query: {} });
  assert.equal(todos.saida.pedidos.length, 2);
  assert.ok(todos.saida.pedidos.some((item) => item.catalogoInfo?.nome === catalogo.nome));
  assert.ok(todos.saida.pedidos.some((item) => item.catalogoInfo?.legado === true));

  const filtrado = await chamar(pedidos.listarPedidos, { user: u, query: { catalogoId: String(catalogo._id) } });
  assert.equal(filtrado.saida.pedidos.length, 1);
  const alheio = await chamar(pedidos.listarPedidos, { user: u, query: { catalogoId: String(listaOutro.saida.catalogos[0]._id) } });
  assert.equal(alheio.saida._status, 404);
});

test('migração tem dry-run, respeita plano e é idempotente', async () => {
  const migravel = await usuario('essencial');
  const gratis = await usuario('essencial');
  gratis.plano.tipo = 'gratuito'; gratis.plano.nivel = 'gratis'; await gratis.save();
  const logger = { log() {}, error() {} };

  const simulacao = await migrarCatalogos({ aplicar: false, logger });
  assert.ok(simulacao.seriamCriados >= 1);
  assert.equal(await Catalog.countDocuments({ dono: migravel._id }), 0);

  await migrarCatalogos({ aplicar: true, logger });
  assert.equal(await Catalog.countDocuments({ dono: migravel._id, padrao: true }), 1);
  assert.equal(await Catalog.countDocuments({ dono: gratis._id }), 0);
  const principal = await Catalog.findOne({ dono: migravel._id, padrao: true });
  principal.nome = 'Nome personalizado'; await principal.save();

  await migrarCatalogos({ aplicar: true, logger });
  assert.equal(await Catalog.countDocuments({ dono: migravel._id, padrao: true }), 1);
  assert.equal((await Catalog.findById(principal._id)).nome, 'Nome personalizado');
});
