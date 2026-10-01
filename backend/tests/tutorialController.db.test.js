import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Tutorial;
let ctrl;
let somenteAdmin;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  Tutorial = (await import('../src/models/Tutorial.js')).default;
  ctrl = await import('../src/controllers/tutorialController.js');
  somenteAdmin = (await import('../src/middleware/auth.js')).somenteAdmin;
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => {
  let saida; let erro;
  const res = { json: (x) => { saida = x; }, status: (c) => ({ json: (x) => { saida = { _status: c, ...x }; } }) };
  await fn(req, res, (e) => { erro = e; });
  return { saida, erro };
};
const statusDe = (r) => r.saida?._status ?? (r.erro ? (r.erro.status || 500) : 200);

const ADMIN = { isAdmin: true };
const COMUM = { isAdmin: false };
const baseTutorial = { titulo: 'Como vender mais', resumo: 'Dicas rápidas', conteudo: '# Markdown', categoria: 'vendas', tempoLeitura: 5 };

test('somenteAdmin bloqueia usuário comum e libera admin', () => {
  let bloqueado; let liberou = false;
  somenteAdmin({ user: COMUM }, { status: (c) => ({ json: () => { bloqueado = c; } }) }, () => { liberou = true; });
  assert.equal(bloqueado, 403);
  somenteAdmin({ user: ADMIN }, {}, () => { liberou = true; });
  assert.equal(liberou, true);
});

test('admin cria e comum lista apenas publicados', async () => {
  await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, titulo: 'Publicado', publicado: true } });
  await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, titulo: 'Rascunho', publicado: false } });

  const comum = await chamar(ctrl.listarTutoriais, { user: COMUM, query: {} });
  const titulos = comum.saida.tutoriais.map((t) => t.titulo);
  assert.ok(titulos.includes('Publicado'));
  assert.ok(!titulos.includes('Rascunho'));
});

test('admin com todos=true vê rascunhos', async () => {
  const r = await chamar(ctrl.listarTutoriais, { user: ADMIN, query: { todos: 'true' } });
  const titulos = r.saida.tutoriais.map((t) => t.titulo);
  assert.ok(titulos.includes('Rascunho'));
});

test('busca e filtro por categoria', async () => {
  const dono = ADMIN;
  await chamar(ctrl.criarTutorial, { user: dono, body: { ...baseTutorial, titulo: 'Estoque no controle', categoria: 'produtos-estoque', publicado: true } });
  const busca = await chamar(ctrl.listarTutoriais, { user: COMUM, query: { busca: 'estoque no controle' } });
  assert.ok(busca.saida.tutoriais.some((t) => t.titulo === 'Estoque no controle'));
  const cat = await chamar(ctrl.listarTutoriais, { user: COMUM, query: { categoria: 'produtos-estoque' } });
  assert.ok(cat.saida.tutoriais.every((t) => t.categoria === 'produtos-estoque'));
  const catRuim = await chamar(ctrl.listarTutoriais, { user: COMUM, query: { categoria: 'inexistente' } });
  assert.equal(statusDe(catRuim), 400);
});

test('CRUD do admin funciona', async () => {
  const criado = await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, titulo: 'CRUD' } });
  assert.equal(statusDe(criado), 201);
  const id = String(criado.saida.tutorial._id);
  const atualizado = await chamar(ctrl.atualizarTutorial, { user: ADMIN, params: { id }, body: { titulo: 'CRUD editado', publicado: true } });
  assert.equal(atualizado.saida.tutorial.titulo, 'CRUD editado');
  assert.equal(atualizado.saida.tutorial.publicado, true);
  const removido = await chamar(ctrl.excluirTutorial, { user: ADMIN, params: { id } });
  assert.ok(removido.saida.mensagem);
  assert.equal(await Tutorial.countDocuments({ _id: id }), 0);
});

test('buscar rascunho: 404 para comum, ok para admin', async () => {
  const criado = await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, titulo: 'Oculto', publicado: false } });
  const id = String(criado.saida.tutorial._id);
  const comum = await chamar(ctrl.buscarTutorial, { user: COMUM, params: { id } });
  assert.equal(statusDe(comum), 404);
  const admin = await chamar(ctrl.buscarTutorial, { user: ADMIN, params: { id } });
  assert.equal(admin.saida.tutorial.titulo, 'Oculto');
});

test('id inexistente/ inválido retorna 404 (sem 500)', async () => {
  const invalido = await chamar(ctrl.buscarTutorial, { user: ADMIN, params: { id: 'xyz' } });
  assert.equal(statusDe(invalido), 404);
  const inexistente = await chamar(ctrl.buscarTutorial, { user: ADMIN, params: { id: new mongoose.Types.ObjectId().toString() } });
  assert.equal(statusDe(inexistente), 404);
});

test('URL de vídeo/imagem inválida é rejeitada', async () => {
  const video = await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, videoUrl: 'javascript:alert(1)' } });
  assert.equal(statusDe(video), 400);
  const imagem = await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, imagemUrl: 'não-é-url' } });
  assert.equal(statusDe(imagem), 400);
  const ok = await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, videoUrl: 'https://youtu.be/abc', imagemUrl: 'https://cdn.x/img.png' } });
  assert.equal(statusDe(ok), 201);
});

test('campos obrigatórios e categoria/tempo inválidos são rejeitados', async () => {
  assert.equal(statusDe(await chamar(ctrl.criarTutorial, { user: ADMIN, body: { resumo: 'x', conteudo: 'x', categoria: 'vendas', tempoLeitura: 5 } })), 400); // sem título
  assert.equal(statusDe(await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, categoria: 'errada' } })), 400);
  assert.equal(statusDe(await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, tempoLeitura: 0 } })), 400);
  assert.equal(statusDe(await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, tempoLeitura: 2.5 } })), 400);
  assert.equal(statusDe(await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, publicado: 'false' } })), 400);
  assert.equal(statusDe(await chamar(ctrl.criarTutorial, { user: ADMIN, body: { ...baseTutorial, destaque: 1 } })), 400);
});
