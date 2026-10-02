import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl; let User; let AdminAudit; let controller;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais-admin-planos'));
  User = (await import('../src/models/User.js')).default;
  AdminAudit = (await import('../src/models/AdminAudit.js')).default;
  controller = await import('../src/controllers/adminController.js');
});

beforeEach(async () => Promise.all([User.deleteMany({}), AdminAudit.deleteMany({})]));
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (body, id) => {
  let saida; let erro;
  const res = {
    json: (valor) => { saida = valor; },
    status: (codigo) => ({ json: (valor) => { saida = { _status: codigo, ...valor }; } }),
  };
  const req = {
    params: { id }, body, user: { _id: id }, ip: '127.0.0.1',
    get: (nome) => nome === 'user-agent' ? 'teste-automatizado' : '',
  };
  await controller.alterarPlano(req, res, (falha) => { erro = falha; });
  return { saida, erro };
};

const criarUsuario = () => User.create({
  nome: 'Pessoa', email: `p-${Date.now()}-${Math.random()}@x.com`, senha: 'segredo123',
  slug: `p-${Date.now()}-${Math.random()}`, codigoIndicacao: `P${Math.random()}`,
  plano: { tipo: 'teste', nivel: 'essencial', fimTeste: new Date(Date.now() + 86400000) },
});

test('admin define Profissional vitalício em uma única atualização', async () => {
  const usuario = await criarUsuario();
  const resposta = await chamar({ tipo: 'vitalicio', nivel: 'profissional' }, usuario._id);
  assert.equal(resposta.erro, undefined);
  assert.equal(resposta.saida.usuario.plano.tipo, 'vitalicio');
  assert.equal(resposta.saida.usuario.plano.nivel, 'profissional');
  const salvo = await User.findById(usuario._id).lean();
  assert.equal(salvo.plano.tipo, 'vitalicio');
  assert.equal(salvo.plano.nivel, 'profissional');
  assert.equal(salvo.plano.fimTeste, undefined);
  assert.equal(salvo.plano.pagoAte, undefined);
  const auditoria = await AdminAudit.findOne({ alvoUsuario: usuario._id }).lean();
  assert.equal(auditoria.acao, 'plano_alterado');
  assert.equal(auditoria.antes.tipo, 'teste');
  assert.equal(auditoria.depois.tipo, 'vitalicio');
});

test('admin troca para pago com vencimento e remove dados de teste', async () => {
  const usuario = await criarUsuario();
  const pagoAte = new Date(Date.now() + 45 * 86400000);
  const resposta = await chamar({ tipo: 'ativo', nivel: 'plus', pagoAte: pagoAte.toISOString() }, usuario._id);
  assert.equal(resposta.erro, undefined);
  const salvo = await User.findById(usuario._id).lean();
  assert.equal(salvo.plano.tipo, 'ativo');
  assert.equal(salvo.plano.nivel, 'plus');
  assert.equal(salvo.plano.fimTeste, undefined);
  assert.equal(salvo.plano.pagoAte.toISOString(), pagoAte.toISOString());
});

test('admin recebe erro para tipo, nível ou dias inválidos', async () => {
  const usuario = await criarUsuario();
  assert.equal((await chamar({ tipo: 'eterno' }, usuario._id)).saida._status, 400);
  assert.equal((await chamar({ nivel: 'empresa' }, usuario._id)).saida._status, 400);
  assert.equal((await chamar({ diasExtras: -2 }, usuario._id)).saida._status, 400);
  const salvo = await User.findById(usuario._id).lean();
  assert.equal(salvo.plano.tipo, 'teste');
  assert.equal(salvo.plano.nivel, 'essencial');
});
