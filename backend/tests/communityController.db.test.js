import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Community;
let User;
let comunidade;
let parceiroCtrl;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  Community = (await import('../src/models/Community.js')).default;
  User = (await import('../src/models/User.js')).default;
  comunidade = await import('../src/controllers/communityController.js');
  parceiroCtrl = await import('../src/controllers/partnerController.js');
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => {
  let saida; let erro;
  const res = { json: (x) => { saida = x; }, status: (c) => ({ json: (x) => { saida = { _status: c, ...x }; } }) };
  await fn(req, res, (e) => { erro = e; });
  return { saida, erro };
};
const statusDe = (r) => r.saida?._status ?? (r.erro ? (r.erro.status || 500) : 200);

const LINK_GRUPO = 'https://chat.whatsapp.com/Abc123Def456';
const LINK_CANAL = 'https://whatsapp.com/channel/Xyz789Www';
const ADMIN = { _id: new mongoose.Types.ObjectId(), isAdmin: true };

test('link inválido do WhatsApp é rejeitado; válido é aceito', async () => {
  const ruim = await chamar(comunidade.criarGrupo, { user: ADMIN, body: { titulo: 'Grupo', link: 'https://t.me/xyz' } });
  assert.equal(statusDe(ruim), 400);
  const ok = await chamar(comunidade.criarGrupo, { user: ADMIN, body: { titulo: 'Grupo oficial', link: LINK_GRUPO } });
  assert.equal(statusDe(ok), 201);
  const canal = await chamar(comunidade.criarGrupo, { user: ADMIN, body: { titulo: 'Canal oficial', link: LINK_CANAL } });
  assert.equal(statusDe(canal), 201);
});

test('edição rejeita status textual e ordem inválida', async () => {
  const criado = await chamar(comunidade.criarGrupo, { user: ADMIN, body: { titulo: 'Grupo tipado', link: LINK_GRUPO } });
  const id = String(criado.saida.grupo._id);
  assert.equal(statusDe(await chamar(comunidade.atualizarGrupo, { user: ADMIN, params: { id }, body: { ativo: 'false' } })), 400);
  assert.equal(statusDe(await chamar(comunidade.atualizarGrupo, { user: ADMIN, params: { id }, body: { ordem: 'abc' } })), 400);
});

test('mass assignment: admin não consegue criar grupo já vinculado a um parceiro', async () => {
  const parceiroFalso = new mongoose.Types.ObjectId();
  const r = await chamar(comunidade.criarGrupo, { user: ADMIN, body: { titulo: 'X', link: LINK_GRUPO, parceiro: parceiroFalso } });
  assert.equal(statusDe(r), 201);
  assert.equal(r.saida.grupo.parceiro, null); // forçado a oficial
});

test('admin NÃO altera nem exclui grupo de parceiro', async () => {
  const parceiroId = new mongoose.Types.ObjectId();
  const grupo = await Community.create({ parceiro: parceiroId, titulo: 'Do parceiro', link: LINK_GRUPO });
  const upd = await chamar(comunidade.atualizarGrupo, { user: ADMIN, params: { id: String(grupo._id) }, body: { titulo: 'Hackeado' } });
  assert.equal(statusDe(upd), 404);
  const del = await chamar(comunidade.excluirGrupo, { user: ADMIN, params: { id: String(grupo._id) } });
  assert.equal(statusDe(del), 404);
  const depois = await Community.findById(grupo._id).lean();
  assert.equal(depois.titulo, 'Do parceiro'); // intacto
});

test('parceiro NÃO altera grupo de outro parceiro', async () => {
  const a = new mongoose.Types.ObjectId();
  const grupo = await Community.create({ parceiro: a, titulo: 'Do A', link: LINK_GRUPO });
  const reqB = { user: { _id: new mongoose.Types.ObjectId(), parceiro: { status: 'ativo' } }, params: { id: String(grupo._id) }, body: { titulo: 'Invadido' } };
  const upd = await chamar(parceiroCtrl.atualizarGrupoParceiro, reqB);
  assert.equal(statusDe(upd), 404);
  const depois = await Community.findById(grupo._id).lean();
  assert.equal(depois.titulo, 'Do A');
});

test('parceiro: link inválido é rejeitado ao criar/editar', async () => {
  const parceiro = { _id: new mongoose.Types.ObjectId(), parceiro: { status: 'ativo' } };
  const ruim = await chamar(parceiroCtrl.criarGrupoParceiro, { user: parceiro, body: { titulo: 'Meu grupo', link: 'https://example.com/x' } });
  assert.equal(statusDe(ruim), 400);
  const ok = await chamar(parceiroCtrl.criarGrupoParceiro, { user: parceiro, body: { titulo: 'Meu grupo', link: LINK_GRUPO } });
  assert.equal(statusDe(ok), 201);
});

test('usuário indicado recebe grupos oficiais + do parceiro correto', async () => {
  const sufixo = Math.random().toString(36).slice(2, 8);
  const parceiro = await User.create({
    nome: 'Parceiro Ativo', email: `p-${sufixo}@x.com`, senha: 'segredo123', slug: `parceiro-${sufixo}`,
    codigoIndicacao: 'PARC' + sufixo.toUpperCase(),
    plano: { tipo: 'vitalicio' }, parceiro: { status: 'ativo' },
  });
  const outroParceiro = await User.create({
    nome: 'Outro', email: `o-${sufixo}@x.com`, senha: 'segredo123', slug: `outro-${sufixo}`,
    codigoIndicacao: 'OUTR' + sufixo.toUpperCase(),
    plano: { tipo: 'vitalicio' }, parceiro: { status: 'ativo' },
  });
  await Community.create({ parceiro: null, titulo: 'Oficial 1', link: LINK_GRUPO });
  await Community.create({ parceiro: parceiro._id, titulo: 'Grupo do parceiro', link: LINK_GRUPO });
  await Community.create({ parceiro: outroParceiro._id, titulo: 'Grupo de outro', link: LINK_GRUPO });

  const r = await chamar(comunidade.listarGrupos, { user: { _id: new mongoose.Types.ObjectId(), indicadoPor: parceiro._id } });
  assert.ok(r.saida.oficiais.some((g) => g.titulo === 'Oficial 1'));
  assert.ok(r.saida.doParceiro, 'deve trazer bloco do parceiro');
  const titulosParceiro = r.saida.doParceiro.grupos.map((g) => g.titulo);
  assert.ok(titulosParceiro.includes('Grupo do parceiro'));
  assert.ok(!titulosParceiro.includes('Grupo de outro'));
  // um usuário sem indicação não recebe bloco de parceiro
  const semIndicacao = await chamar(comunidade.listarGrupos, { user: { _id: new mongoose.Types.ObjectId() } });
  assert.equal(semIndicacao.saida.doParceiro, null);
});
