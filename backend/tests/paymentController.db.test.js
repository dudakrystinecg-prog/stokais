import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

let repl; let User; let SubscriptionPayment; let controller;
const fetchOriginal = global.fetch;

before(async () => {
  process.env.MERCADOPAGO_WEBHOOK_SECRET = 'segredo-webhook-teste';
  process.env.MERCADOPAGO_ACCESS_TOKEN = 'token-teste';
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais-pagamentos'));
  User = (await import('../src/models/User.js')).default;
  SubscriptionPayment = (await import('../src/models/SubscriptionPayment.js')).default;
  controller = await import('../src/controllers/paymentController.js');
});

afterEach(() => { global.fetch = fetchOriginal; });
after(async () => { global.fetch = fetchOriginal; await mongoose.disconnect(); await repl?.stop(); });

const novoUsuario = async (pagoAte = null) => {
  const chave = Math.random().toString(36).slice(2, 9);
  return User.create({
    nome: 'Lojista', email: `${chave}@pagamento.test`, senha: 'segredo123', slug: `loja-${chave}`, codigoIndicacao: `P${chave}`,
    plano: { tipo: 'ativo', nivel: 'essencial', pagoAte },
  });
};

const assinar = (id, requestId = 'req-teste', ts = String(Date.now())) => {
  const manifesto = `id:${id};request-id:${requestId};ts:${ts};`;
  const v1 = crypto.createHmac('sha256', process.env.MERCADOPAGO_WEBHOOK_SECRET).update(manifesto).digest('hex');
  return { assinatura: `ts=${ts},v1=${v1}`, requestId };
};

const chamarWebhook = async (dados) => {
  const id = String(dados.id);
  const { assinatura, requestId } = assinar(id);
  global.fetch = async () => ({ ok: true, json: async () => dados });
  let status; let falha;
  const req = {
    body: { type: 'payment', data: { id } }, query: {},
    get: (nome) => ({ 'x-signature': assinatura, 'x-request-id': requestId }[nome.toLowerCase()] || ''),
  };
  const res = { sendStatus: (codigo) => { status = codigo; }, status: (codigo) => ({ json: () => { status = codigo; } }) };
  await controller.receberWebhook(req, res, (erro) => { falha = erro; });
  if (falha) throw falha;
  return status;
};

test('webhook aprovado é idempotente mesmo quando chega simultaneamente', async () => {
  const base = new Date('2027-01-31T12:00:00.000Z');
  const usuario = await novoUsuario(base);
  const pagamento = await SubscriptionPayment.create({
    usuario: usuario._id, referenciaExterna: `ref-${usuario._id}`, plano: 'profissional', periodo: 'mensal', meses: 1, valor: 29.9, status: 'pendente',
  });
  const dados = { id: 987654, status: 'approved', external_reference: pagamento.referenciaExterna, transaction_amount: 29.9 };

  assert.deepEqual(await Promise.all([chamarWebhook(dados), chamarWebhook(dados)]), [200, 200]);
  const atualizado = await User.findById(usuario._id).lean();
  const salvo = await SubscriptionPayment.findById(pagamento._id).lean();
  assert.equal(atualizado.plano.nivel, 'profissional');
  assert.equal(atualizado.plano.pagoAte.toISOString(), '2027-02-28T12:00:00.000Z');
  assert.equal(salvo.status, 'aprovado');
  assert.ok(salvo.aprovadoEm);
});

test('valor divergente não libera nem altera o plano', async () => {
  const usuario = await novoUsuario(new Date('2027-01-10T12:00:00.000Z'));
  const pagamento = await SubscriptionPayment.create({
    usuario: usuario._id, referenciaExterna: `ref-${usuario._id}`, plano: 'plus', periodo: 'mensal', meses: 1, valor: 49.9, status: 'pendente',
  });
  await chamarWebhook({ id: 123, status: 'approved', external_reference: pagamento.referenciaExterna, transaction_amount: 1 });
  const atualizado = await User.findById(usuario._id).lean();
  assert.equal(atualizado.plano.nivel, 'essencial');
  assert.equal((await SubscriptionPayment.findById(pagamento._id)).status, 'pendente');
});

test('assinatura inválida é rejeitada antes de consultar o pagamento', async () => {
  let consultou = false;
  global.fetch = async () => { consultou = true; return { ok: true, json: async () => ({}) }; };
  let status;
  await controller.receberWebhook(
    { body: { data: { id: '1' } }, query: {}, get: () => 'ts=1,v1=invalida' },
    { status: (codigo) => ({ json: () => { status = codigo; } }) },
    (erro) => { throw erro; }
  );
  assert.equal(status, 401);
  assert.equal(consultou, false);
});
