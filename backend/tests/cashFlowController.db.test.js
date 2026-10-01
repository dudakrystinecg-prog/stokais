import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let CashEntry;
let Sale;
let Expense;
let StockPurchase;
let User;
let ctrl;
let financeiro;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  CashEntry = (await import('../src/models/CashEntry.js')).default;
  Sale = (await import('../src/models/Sale.js')).default;
  Expense = (await import('../src/models/Expense.js')).default;
  StockPurchase = (await import('../src/models/StockPurchase.js')).default;
  User = (await import('../src/models/User.js')).default;
  ctrl = await import('../src/controllers/cashFlowController.js');
  financeiro = await import('../src/controllers/financeController.js');
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => {
  let saida; let erro;
  const res = { json: (x) => { saida = x; }, status: (c) => ({ json: (x) => { saida = { _status: c, ...x }; } }) };
  await fn(req, res, (e) => { erro = e; });
  return { saida, erro };
};
const statusDe = (r) => r.saida?._status ?? (r.erro ? (r.erro.status || 500) : 200);

// Usa um mês já encerrado para o teste não depender do dia atual. No dia 1º,
// datas como 10 e 20 do mês corrente seriam corretamente rejeitadas como futuras.
const agora = new Date();
agora.setMonth(agora.getMonth() - 1);
const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
const fimMes = new Date(agora.getFullYear(), agora.getMonth() + 1, 1);
const noMes = (dia) => new Date(agora.getFullYear(), agora.getMonth(), Math.min(dia, 26), 12);
const periodoQuery = () => ({ inicio: inicioMes.toISOString(), fim: fimMes.toISOString() });

/* ---------- Preferência ---------- */

test('preferência aceita só boolean e não altera outros campos', async () => {
  const sufixo = Math.random().toString(36).slice(2, 8);
  const user = await User.create({ nome: 'Fulano', email: `f-${sufixo}@x.com`, senha: 'segredo123', slug: `f-${sufixo}`, codigoIndicacao: 'C' + sufixo.toUpperCase(), plano: { tipo: 'vitalicio' } });

  const ruim = await chamar(ctrl.atualizarPreferencias, { user, body: { incluirLancamentosManuaisNoLucro: 'sim' } });
  assert.equal(statusDe(ruim), 400);

  const ok = await chamar(ctrl.atualizarPreferencias, { user, body: { incluirLancamentosManuaisNoLucro: true } });
  assert.equal(ok.saida.incluirLancamentosManuaisNoLucro, true);
  const depois = await User.findById(user._id).lean();
  assert.equal(depois.incluirLancamentosManuaisNoLucro, true);
  assert.equal(depois.nome, 'Fulano'); // nada mais mudou
});

/* ---------- CRUD ---------- */

const criar = (dono, body) => chamar(ctrl.criarLancamento, { user: { _id: dono }, body });

test('CRUD de lançamento com validações', async () => {
  const dono = new mongoose.Types.ObjectId();
  // inválidos
  assert.equal(statusDe(await criar(dono, { tipo: 'x', valor: 10, descricao: 'a' })), 400);
  assert.equal(statusDe(await criar(dono, { tipo: 'entrada', valor: 0, descricao: 'a' })), 400);
  assert.equal(statusDe(await criar(dono, { tipo: 'entrada', valor: 10, descricao: '' })), 400);
  assert.equal(statusDe(await criar(dono, { tipo: 'entrada', valor: 10, descricao: 'a', data: new Date(Date.now() + 5 * 86400000).toISOString() })), 400); // futuro
  assert.equal(statusDe(await criar(dono, { tipo: 'entrada', valor: 10, descricao: 'a', impactaLucro: 'false' })), 400);

  // válido
  const c = await criar(dono, { tipo: 'entrada', valor: '19,90', descricao: 'Sobra', categoria: 'Ajuste', impactaLucro: true, data: noMes(10).toISOString() });
  assert.equal(statusDe(c), 201);
  assert.equal(c.saida.lancamento.valor, 19.9);
  assert.equal(c.saida.lancamento.impactaLucro, true);
  const id = String(c.saida.lancamento._id);

  // update parcial
  const u = await chamar(ctrl.atualizarLancamento, { user: { _id: dono }, params: { id }, body: { valor: '5,00' } });
  assert.equal(u.saida.lancamento.valor, 5);
  assert.equal(u.saida.lancamento.descricao, 'Sobra'); // preservado

  // list ordenado por data desc
  await criar(dono, { tipo: 'saida', valor: 3, descricao: 'Retirada', data: noMes(20).toISOString() });
  const lista = await chamar(ctrl.listarLancamentos, { user: { _id: dono }, query: periodoQuery() });
  assert.equal(lista.saida.lancamentos.length, 2);
  assert.ok(new Date(lista.saida.lancamentos[0].data) >= new Date(lista.saida.lancamentos[1].data));

  // delete
  const d = await chamar(ctrl.excluirLancamento, { user: { _id: dono }, params: { id } });
  assert.ok(d.saida.mensagem);
  assert.equal(await CashEntry.countDocuments({ _id: id }), 0);

  // ObjectId inválido -> 400
  assert.equal(statusDe(await chamar(ctrl.atualizarLancamento, { user: { _id: dono }, params: { id: 'abc' }, body: {} })), 400);
});

test('isolamento: não edita/exclui lançamento de outro dono', async () => {
  const a = new mongoose.Types.ObjectId();
  const b = new mongoose.Types.ObjectId();
  const c = await criar(a, { tipo: 'entrada', valor: 10, descricao: 'da A', data: noMes(5).toISOString() });
  const id = String(c.saida.lancamento._id);
  assert.equal(statusDe(await chamar(ctrl.atualizarLancamento, { user: { _id: b }, params: { id }, body: { valor: 1 } })), 404);
  assert.equal(statusDe(await chamar(ctrl.excluirLancamento, { user: { _id: b }, params: { id } })), 404);
  const listaB = await chamar(ctrl.listarLancamentos, { user: { _id: b }, query: periodoQuery() });
  assert.equal(listaB.saida.lancamentos.length, 0);
});

/* ---------- Extrato ---------- */

const semearExtrato = async (dono) => {
  await Sale.create({ dono, nomeProduto: 'X', nomeCliente: 'Maria', quantidade: 1, precoCustoUnitario: 40, precoVendaUnitario: 100, faturamento: 100, custoTotal: 40, lucro: 60, data: noMes(10), valorPendente: 0,
    pagamentos: [{ formaPagamento: 'Pix', valor: 100, recebido: 100, recebimentos: [{ valor: 100, data: noMes(10), formaPagamento: 'Pix', origem: 'venda' }] }] });
  await Sale.create({ dono, nomeProduto: 'Y', nomeCliente: 'João', quantidade: 1, precoCustoUnitario: 20, precoVendaUnitario: 50, faturamento: 50, custoTotal: 20, lucro: 30, data: noMes(11), formaPagamento: 'Dinheiro' });
  await Expense.create({ dono, descricao: 'Aluguel loja', valor: 30, categoria: 'Outro', data: noMes(12) });
  await StockPurchase.create({ dono, nomeFornecedor: 'Distribuidora', status: 'aberta', total: 40, valorPendente: 0, valorPago: 40,
    itens: [{ produto: new mongoose.Types.ObjectId(), nomeProduto: 'Merc', quantidade: 1, custoUnitario: 40, custoAnterior: 40, subtotal: 40 }],
    pagamentos: [{ valor: 40, data: noMes(13), formaPagamento: 'Pix' }] });
  await CashEntry.create({ dono, tipo: 'entrada', valor: 10, descricao: 'Sobra de caixa', categoria: 'Ajuste', data: noMes(14) });
  await CashEntry.create({ dono, tipo: 'saida', valor: 5, descricao: 'Retirada', categoria: 'Ajuste', data: noMes(15) });
};

test('extrato combina tudo sem duplicar e calcula resumo', async () => {
  const dono = new mongoose.Types.ObjectId();
  await semearExtrato(dono);
  const r = await chamar(ctrl.extratoConsolidado, { user: { _id: dono }, query: periodoQuery() });
  assert.equal(r.saida.itens.length, 6);
  assert.equal(r.saida.resumo.entradas, 160); // 100 + 50 + 10
  assert.equal(r.saida.resumo.saidas, 75); // 30 + 40 + 5
  assert.equal(r.saida.resumo.saldo, 85);
  assert.equal(r.saida.resumo.quantidade, 6);
  // ordenado por data desc
  for (let i = 1; i < r.saida.itens.length; i += 1) {
    assert.ok(new Date(r.saida.itens[i - 1].data) >= new Date(r.saida.itens[i].data));
  }
});

test('extrato filtra por tipo, origem, categoria e busca', async () => {
  const dono = new mongoose.Types.ObjectId();
  await semearExtrato(dono);
  const q = (extra) => ({ user: { _id: dono }, query: { ...periodoQuery(), ...extra } });

  const entradas = await chamar(ctrl.extratoConsolidado, q({ tipo: 'entrada' }));
  assert.ok(entradas.saida.itens.every((i) => i.tipo === 'entrada'));
  assert.equal(entradas.saida.itens.length, 3);

  const manuais = await chamar(ctrl.extratoConsolidado, q({ origem: 'manual' }));
  assert.equal(manuais.saida.itens.length, 2);
  assert.ok(manuais.saida.itens.every((i) => i.origem === 'manual'));

  const cat = await chamar(ctrl.extratoConsolidado, q({ categoria: 'Ajuste' }));
  assert.equal(cat.saida.itens.length, 2);

  const busca = await chamar(ctrl.extratoConsolidado, q({ busca: 'aluguel' }));
  assert.equal(busca.saida.itens.length, 1);
  assert.equal(busca.saida.itens[0].origem, 'gasto');
});

test('extrato é isolado por dono', async () => {
  const a = new mongoose.Types.ObjectId();
  const b = new mongoose.Types.ObjectId();
  await semearExtrato(a);
  const r = await chamar(ctrl.extratoConsolidado, { user: { _id: b }, query: periodoQuery() });
  assert.equal(r.saida.itens.length, 0);
  assert.equal(r.saida.resumo.saldo, 0);
});

test('resumo financeiro incorpora manuais sem alterar o saldo-base', async () => {
  const sufixo = Math.random().toString(36).slice(2, 8);
  const user = await User.create({ nome: 'Caixa', email: `cx-${sufixo}@x.com`, senha: 'segredo123', slug: `cx-${sufixo}`, codigoIndicacao: 'CX' + sufixo.toUpperCase(), plano: { tipo: 'vitalicio' } });
  await CashEntry.create({ dono: user._id, tipo: 'entrada', valor: 20.1, descricao: 'Aporte', data: noMes(8), impactaLucro: true });
  await CashEntry.create({ dono: user._id, tipo: 'saida', valor: 5.05, descricao: 'Retirada', data: noMes(9), impactaLucro: false });
  const r = await chamar(financeiro.resumoFinanceiro, { user, query: periodoQuery() });
  assert.equal(r.saida.caixa.entrouManual, 20.1);
  assert.equal(r.saida.caixa.saiuManual, 5.05);
  assert.equal(r.saida.caixa.saldoSemAjustes, 0);
  assert.equal(r.saida.caixa.saldo, 15.05);
  assert.equal(r.saida.resultadoManual.impactoLiquido, 20.1);
});
