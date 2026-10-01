import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Sale;
let Expense;
let StockPurchase;
let CashEntry;
let User;
let vendasCtrl;
let caixaCtrl;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  Sale = (await import('../src/models/Sale.js')).default;
  Expense = (await import('../src/models/Expense.js')).default;
  StockPurchase = (await import('../src/models/StockPurchase.js')).default;
  CashEntry = (await import('../src/models/CashEntry.js')).default;
  User = (await import('../src/models/User.js')).default;
  vendasCtrl = await import('../src/controllers/salesController.js');
  caixaCtrl = await import('../src/controllers/cashFlowController.js');
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => {
  let saida; let erro;
  const res = { json: (x) => { saida = x; }, status: (c) => ({ json: (x) => { saida = { _status: c, ...x }; } }) };
  await fn(req, res, (e) => { erro = e; });
  return { saida, erro };
};
const statusDe = (r) => r.saida?._status ?? (r.erro ? (r.erro.status || 500) : 200);

const agora = new Date();
const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
const fimMes = new Date(agora.getFullYear(), agora.getMonth() + 1, 1);
const noMes = (dia) => new Date(agora.getFullYear(), agora.getMonth(), Math.min(dia, 26), 12);
const noMesAnterior = () => new Date(inicioMes.getTime() - (fimMes.getTime() - inicioMes.getTime()) + 2 * 86400000);

let n = 0;
const criarUsuario = async (pref) => {
  n += 1;
  const s = `${Date.now()}${n}`;
  return User.create({
    nome: 'U', email: `u-${s}@x.com`, senha: 'segredo123', slug: `u-${s}`,
    codigoIndicacao: `C${s}`, plano: { tipo: 'vitalicio' }, incluirLancamentosManuaisNoLucro: pref,
  });
};
const venda = (dono, extra = {}) => Sale.create({
  dono, nomeProduto: 'X', quantidade: 1, precoCustoUnitario: 40, precoVendaUnitario: 100,
  faturamento: 100, custoTotal: 40, lucro: 60, data: noMes(10), ...extra,
});
const relatorio = (dono) => chamar(vendasCtrl.relatorioMensal, { user: { _id: dono }, query: { inicio: inicioMes.toISOString(), fim: fimMes.toISOString() } });

test('impactaLucro string "false" é rejeitado com 400', async () => {
  const dono = new mongoose.Types.ObjectId();
  const r = await chamar(caixaCtrl.criarLancamento, { user: { _id: dono }, body: { tipo: 'entrada', valor: 10, descricao: 'x', impactaLucro: 'false' } });
  assert.equal(statusDe(r), 400);
});

test('preferência DESLIGADA mantém o lucro líquido antigo', async () => {
  const user = await criarUsuario(false);
  await venda(user._id);
  await CashEntry.create({ dono: user._id, tipo: 'entrada', valor: 10, descricao: 'ajuste', impactaLucro: true, data: noMes(10) });
  const r = await relatorio(user._id);
  assert.equal(r.saida.resumo.lucroLiquidoAntesDosAjustes, 60);
  assert.equal(r.saida.resumo.lucroLiquido, 60); // inalterado
  assert.equal(r.saida.resumo.ajustesManuais.considerado, false);
  assert.equal(r.saida.eficiencia.lucroLiquido.valor, 60);
});

test('preferência LIGADA aplica entrada e saída manuais ao lucro', async () => {
  const user = await criarUsuario(true);
  await venda(user._id);
  await CashEntry.create({ dono: user._id, tipo: 'entrada', valor: 10, descricao: 'entrada', impactaLucro: true, data: noMes(10) });
  await CashEntry.create({ dono: user._id, tipo: 'saida', valor: 4, descricao: 'saida', impactaLucro: true, data: noMes(11) });
  await CashEntry.create({ dono: user._id, tipo: 'entrada', valor: 100, descricao: 'nao impacta', impactaLucro: false, data: noMes(12) });
  const r = await relatorio(user._id);
  assert.equal(r.saida.resumo.lucroLiquidoAntesDosAjustes, 60);
  assert.equal(r.saida.resumo.ajustesManuais.impactoLiquido, 6); // 10 - 4 (o de 100 não impacta)
  assert.equal(r.saida.resumo.lucroLiquido, 66);
  assert.equal(r.saida.eficiencia.lucroLiquido.valor, 66);
  // lucro bruto/CMV intactos
  assert.equal(r.saida.resumo.lucroBruto, 60);
  assert.equal(r.saida.eficiencia.cmv.valor, 40);
});

test('ajuste do período anterior entra na comparação (preferência ligada)', async () => {
  const user = await criarUsuario(true);
  await venda(user._id); // atual: lucro 60
  await venda(user._id, { data: noMesAnterior(), faturamento: 50, custoTotal: 20, lucro: 30, precoCustoUnitario: 20 }); // anterior: 30
  await CashEntry.create({ dono: user._id, tipo: 'entrada', valor: 5, descricao: 'ajuste ant', impactaLucro: true, data: noMesAnterior() });
  const r = await relatorio(user._id);
  assert.equal(r.saida.comparacaoAnterior.atual.lucroLiquido, 60);
  assert.equal(r.saida.comparacaoAnterior.anterior.lucroLiquido, 35); // 30 + 5
});

test('porDia recebe o ajuste no dia correto (preferência ligada)', async () => {
  const user = await criarUsuario(true);
  await venda(user._id, { data: noMes(10), faturamento: 100, custoTotal: 40, lucro: 60 });
  await CashEntry.create({ dono: user._id, tipo: 'entrada', valor: 10, descricao: 'ajuste dia', impactaLucro: true, data: noMes(10) });
  const r = await relatorio(user._id);
  const chaveDia = new Date(noMes(10).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  const dia = r.saida.porDia.find((d) => d.data === chaveDia);
  assert.equal(dia.lucroLiquido, 70); // 60 + 10
});

test('compra afeta só caixa/CMV e Expense é descontado uma vez (sem dupla contagem)', async () => {
  const user = await criarUsuario(true);
  await venda(user._id); // lucro 60, CMV 40
  await Expense.create({ dono: user._id, descricao: 'g', valor: 10, categoria: 'Outro', data: noMes(10) });
  await StockPurchase.create({ dono: user._id, nomeFornecedor: 'F', status: 'aberta', total: 40, valorPendente: 0, valorPago: 40,
    itens: [{ produto: new mongoose.Types.ObjectId(), nomeProduto: 'M', quantidade: 1, custoUnitario: 40, custoAnterior: 40, subtotal: 40 }],
    pagamentos: [{ valor: 40, data: noMes(10), formaPagamento: 'Pix' }] });
  const r = await relatorio(user._id);
  // lucro líquido antes dos ajustes = lucroBruto(60) - gastos(10). Compra NÃO reduz o lucro.
  assert.equal(r.saida.resumo.lucroLiquidoAntesDosAjustes, 50);
  assert.equal(r.saida.eficiencia.cmv.valor, 40); // custo do produto entra só uma vez, no CMV
});

test('evolução mensal aplica o ajuste no mês correto (preferência ligada)', async () => {
  const user = await criarUsuario(true);
  await venda(user._id, { data: noMes(10), faturamento: 100, custoTotal: 40, lucro: 60 });
  await CashEntry.create({ dono: user._id, tipo: 'entrada', valor: 10, descricao: 'ajuste mes', impactaLucro: true, data: noMes(10) });
  const r = await chamar(vendasCtrl.evolucaoMensal, { user: { _id: user._id }, query: { meses: 3 } });
  const mesAtual = r.saida.meses[r.saida.meses.length - 1];
  assert.equal(mesAtual.lucroLiquidoAntesDosAjustes, 60);
  assert.equal(mesAtual.ajustesManuais, 10);
  assert.equal(mesAtual.lucroLiquido, 70);
});

test('isolamento: ajustes de um dono não afetam o relatório de outro', async () => {
  const a = await criarUsuario(true);
  const b = await criarUsuario(true);
  await venda(a._id);
  await CashEntry.create({ dono: a._id, tipo: 'entrada', valor: 999, descricao: 'da A', impactaLucro: true, data: noMes(10) });
  const r = await relatorio(b._id);
  assert.equal(r.saida.resumo.lucroLiquido, 0);
  assert.equal(r.saida.resumo.ajustesManuais.impactoLiquido, 0);
});
