import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Sale;
let Product;
let Expense;
let ctrl;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  Sale = (await import('../src/models/Sale.js')).default;
  Product = (await import('../src/models/Product.js')).default;
  Expense = (await import('../src/models/Expense.js')).default;
  ctrl = await import('../src/controllers/salesController.js');
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => {
  let saida; let erro;
  const res = { json: (x) => { saida = x; }, status: (c) => ({ json: (x) => { saida = { _status: c, ...x }; } }) };
  await fn(req, res, (e) => { erro = e; });
  return { saida, erro };
};

const agora = new Date();
const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
const fimMes = new Date(agora.getFullYear(), agora.getMonth() + 1, 1);
const duracao = fimMes.getTime() - inicioMes.getTime();
const noMes = (dia) => new Date(agora.getFullYear(), agora.getMonth(), dia, 12);
const noMesAnterior = () => new Date(inicioMes.getTime() - duracao + 2 * 86400000);

const relatorio = (dono) => chamar(ctrl.relatorioMensal, { user: { _id: dono }, query: { inicio: inicioMes.toISOString(), fim: fimMes.toISOString() } });

const vendaSimples = (dono, extra = {}) => Sale.create({
  dono, nomeProduto: 'Item', quantidade: 1, precoCustoUnitario: 10, precoVendaUnitario: 20,
  faturamento: 20, custoTotal: 10, lucro: 10, categoria: 'Maquiagem', canalVenda: 'Instagram', formaPagamento: 'Pix', data: noMes(10), ...extra,
});

/** Verifica recursivamente que não há NaN/Infinity. */
const tudoFinito = (obj) => {
  if (typeof obj === 'number') return Number.isFinite(obj);
  if (obj === null || obj === undefined) return true;
  if (Array.isArray(obj)) return obj.every(tudoFinito);
  if (typeof obj === 'object') return Object.values(obj).every(tudoFinito);
  return true;
};

test('venda simples: composição financeira básica', async () => {
  const dono = new mongoose.Types.ObjectId();
  await vendaSimples(dono);
  const r = await relatorio(dono);
  const e = r.saida.eficiencia;
  assert.equal(e.receita, 20);
  assert.equal(e.cmv.valor, 10);
  assert.equal(e.cmv.percentual, 50);
  assert.equal(e.lucroBruto.valor, 10);
  assert.equal(e.lucroLiquido.valor, 10); // sem gastos
  // campos antigos preservados
  for (const chave of ['periodo', 'resumo', 'porCanal', 'porPagamento', 'gastosPorCategoria', 'produtos']) {
    assert.ok(chave in r.saida, `deve preservar ${chave}`);
  }
  assert.ok(tudoFinito(r.saida));
});

test('venda com itens: CMV puro e sem dupla contagem (reconcilia com lucro)', async () => {
  const dono = new mongoose.Types.ObjectId();
  await Sale.create({
    dono, nomeProduto: '2 produtos', categoria: 'Diversos', quantidade: 3,
    precoCustoUnitario: 0, precoVendaUnitario: 0,
    faturamento: 40, subtotalProdutos: 40, desconto: 0, freteCobrado: 0,
    custoFrete: 3, outrosCustos: 2, taxaPagamento: 4, custoTotal: 27, lucro: 13,
    canalVenda: 'WhatsApp', formaPagamento: 'Pix', data: noMes(11),
    itens: [
      { produto: new mongoose.Types.ObjectId(), nomeProduto: 'A', categoria: 'A', quantidade: 2, precoCustoUnitario: 5, precoVendaUnitario: 10, subtotal: 20, faturamento: 20, custoTotal: 14.5, lucro: 5.5 },
      { produto: new mongoose.Types.ObjectId(), nomeProduto: 'B', categoria: 'B', quantidade: 1, precoCustoUnitario: 8, precoVendaUnitario: 20, subtotal: 20, faturamento: 20, custoTotal: 12.5, lucro: 7.5 },
    ],
  });
  const r = await relatorio(dono);
  const e = r.saida.eficiencia;
  assert.equal(e.receita, 40);
  assert.equal(e.cmv.valor, 18); // 5*2 + 8*1 (puro, sem frete/taxa)
  assert.equal(e.taxasPagamento.valor, 4);
  assert.equal(e.custosDaVenda.valor, 5); // frete 3 + outros 2
  assert.equal(e.lucroBruto.valor, 22); // 40 - 18
  assert.equal(e.lucroAposTaxas.valor, 18); // 22 - 4
  assert.equal(e.lucroOperacional.valor, 13); // 40-18-4-5
  assert.equal(e.lucroLiquido.valor, 13);
  // O resumo agora preserva os nomes contábeis: bruto antes das despesas da venda,
  // líquido depois de taxas, frete e outros custos.
  assert.equal(r.saida.resumo.lucroBruto, 22);
  assert.equal(r.saida.resumo.lucroLiquido, 13);
});

test('desconto e despesas operacionais', async () => {
  const dono = new mongoose.Types.ObjectId();
  await vendaSimples(dono, { desconto: 4, subtotalProdutos: 24, faturamento: 20 });
  await Expense.create({ dono, descricao: 'Aluguel', valor: 5, categoria: 'Outro', data: noMes(12) });
  const r = await relatorio(dono);
  const e = r.saida.eficiencia;
  assert.equal(e.descontos.valor, 4);
  assert.equal(e.descontos.percentualSobreSubtotal, arred(4 / 24 * 100));
  assert.equal(e.despesasOperacionais.valor, 5);
  assert.equal(e.lucroLiquido.valor, 5); // lucroBruto 10 - despesas 5 (sem taxa/frete)
});
const arred = (n) => Number(n.toFixed(2));

test('período sem vendas: zeros e sem NaN', async () => {
  const dono = new mongoose.Types.ObjectId();
  const r = await relatorio(dono);
  const e = r.saida.eficiencia;
  assert.equal(e.receita, 0);
  assert.equal(e.cmv.percentual, 0); // base zero -> 0
  assert.equal(e.lucroLiquido.valor, 0);
  assert.equal(r.saida.giro.coberturaEstoqueDias, null);
  assert.equal(r.saida.recebimentos.prazoMedioDias, null);
  assert.ok(tudoFinito(r.saida));
});

test('comparação com período anterior aplica as mesmas regras', async () => {
  const dono = new mongoose.Types.ObjectId();
  await vendaSimples(dono); // atual: faturamento 20
  await vendaSimples(dono, { data: noMesAnterior(), faturamento: 10, custoTotal: 4, lucro: 6, precoCustoUnitario: 4 }); // anterior
  const r = await relatorio(dono);
  const c = r.saida.comparacaoAnterior;
  assert.equal(c.atual.faturamento, 20);
  assert.equal(c.anterior.faturamento, 10);
  assert.equal(c.variacoes.faturamento, 100); // (20-10)/10*100
  assert.ok(new Date(c.periodo.fim).getTime() === inicioMes.getTime());
});

test('categoria em venda antiga e categorias diferentes no mesmo carrinho', async () => {
  const dono = new mongoose.Types.ObjectId();
  await vendaSimples(dono, { categoria: 'Maquiagem' });
  await Sale.create({
    dono, nomeProduto: '2 produtos', categoria: 'Diversos', quantidade: 2,
    precoCustoUnitario: 0, precoVendaUnitario: 0,
    faturamento: 40, custoTotal: 18, lucro: 22, data: noMes(11), canalVenda: 'WhatsApp', formaPagamento: 'Pix',
    itens: [
      { produto: new mongoose.Types.ObjectId(), nomeProduto: 'A', categoria: 'A', quantidade: 1, precoCustoUnitario: 5, precoVendaUnitario: 10, subtotal: 10, faturamento: 20, custoTotal: 9, lucro: 11 },
      { produto: new mongoose.Types.ObjectId(), nomeProduto: 'B', categoria: 'B', quantidade: 1, precoCustoUnitario: 8, precoVendaUnitario: 20, subtotal: 20, faturamento: 20, custoTotal: 9, lucro: 11 },
    ],
  });
  const r = await relatorio(dono);
  const cats = Object.fromEntries(r.saida.porCategoria.map((c) => [c.rotulo, c]));
  assert.ok(cats.Maquiagem && cats.A && cats.B);
  assert.equal(cats.Maquiagem.vendas, 1);
  assert.equal(cats.A.vendas, 1); // a venda de carrinho conta 1 em cada categoria
  assert.equal(cats.B.vendas, 1);
  assert.equal(cats.A.faturamento, 20);
  // reconciliação: soma dos faturamentos das categorias == receita
  const somaFat = r.saida.porCategoria.reduce((s, c) => s + c.faturamento, 0);
  assert.equal(arred(somaFat), r.saida.eficiencia.receita);
});

test('evolução diária inclui dias zerados e gasto no dia certo', async () => {
  const dono = new mongoose.Types.ObjectId();
  await vendaSimples(dono, { data: noMes(10), faturamento: 20, lucro: 10 });
  await Expense.create({ dono, descricao: 'X', valor: 4, categoria: 'Outro', data: noMes(10) });
  const r = await relatorio(dono);
  const dias = r.saida.porDia;
  const totalDias = Math.round(duracao / 86400000);
  assert.equal(dias.length, totalDias); // todos os dias
  const dia10 = dias.find((d) => d.data === new Date(noMes(10).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10));
  assert.equal(dia10.faturamento, 20);
  assert.equal(dia10.lucroLiquido, 6); // 10 - 4
  const zerados = dias.filter((d) => d.vendas === 0);
  assert.ok(zerados.length > 0);
});

test('giro: produto simples + variações; período sem vendas => cobertura null', async () => {
  const dono = new mongoose.Types.ObjectId();
  const idA = new mongoose.Types.ObjectId();
  await Product.create({ _id: idA, dono, nome: 'Simples', precoCusto: 5, precoVenda: 10, quantidadeEstoque: 8 });
  await Product.create({ dono, nome: 'ComVar', variantes: [
    { nome: 'v1', precoCusto: 5, precoVenda: 10, quantidadeEstoque: 3 },
    { nome: 'v2', precoCusto: 5, precoVenda: 10, quantidadeEstoque: 4 },
  ] });
  // vende 2 unidades do produto simples
  await Sale.create({ dono, produto: idA, nomeProduto: 'Simples', quantidade: 2, precoCustoUnitario: 5, precoVendaUnitario: 10, faturamento: 20, custoTotal: 10, lucro: 10, data: noMes(9) });
  const r = await relatorio(dono);
  const g = r.saida.giro;
  assert.equal(g.estoqueAtualUnidades, 15); // 8 + (3+4) sem duplicar
  assert.equal(g.unidadesVendidas, 2);
  assert.equal(g.produtosSemGiro, 1); // "ComVar" tem estoque e não vendeu
  assert.ok(g.coberturaEstoqueDias > 0);

  const outro = new mongoose.Types.ObjectId();
  await Product.create({ dono: outro, nome: 'Parado', precoCusto: 1, precoVenda: 2, quantidadeEstoque: 5 });
  const semVendas = await relatorio(outro);
  assert.equal(semVendas.saida.giro.coberturaEstoqueDias, null);
});

test('prazo de recebimento: imediato, parcelado e valor pendente', async () => {
  const dono = new mongoose.Types.ObjectId();
  // imediato (0 dias), quitado
  await Sale.create({ dono, nomeProduto: 'Imediata', quantidade: 1, precoCustoUnitario: 5, precoVendaUnitario: 10, faturamento: 10, custoTotal: 5, lucro: 5, data: noMes(5),
    pagamentos: [{ formaPagamento: 'Pix', valor: 10, recebido: 10 }] });
  // parcelado: parte a prazo com vencimento 30 dias e pendente
  await Sale.create({ dono, nomeProduto: 'Parcelada', quantidade: 1, precoCustoUnitario: 50, precoVendaUnitario: 100, faturamento: 100, custoTotal: 50, lucro: 50, data: noMes(6), valorPendente: 100,
    pagamentos: [{ formaPagamento: 'Cartão', valor: 100, recebido: 0, vencimento: new Date(noMes(6).getTime() + 30 * 86400000) }] });
  const r = await relatorio(dono);
  const rec = r.saida.recebimentos;
  assert.equal(rec.valorPendente, 100);
  assert.equal(rec.vendasComPendencia, 1);
  // prazo ponderado: (0*10 + 30*100) / 110 = 27.27
  assert.equal(rec.prazoMedioDias, arred(3000 / 110));
});

test('isolamento entre dois donos', async () => {
  const a = new mongoose.Types.ObjectId();
  const b = new mongoose.Types.ObjectId();
  await vendaSimples(a);
  const r = await relatorio(b);
  assert.equal(r.saida.eficiencia.receita, 0);
  assert.equal(r.saida.comparacaoAnterior.atual.faturamento, 0);
});
