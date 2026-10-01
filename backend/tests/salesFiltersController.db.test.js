import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let Sale;
let ctrl;
let dono;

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
const noMes = (dia) => new Date(agora.getFullYear(), agora.getMonth(), dia, 12);
const mesPassado = (dia) => new Date(agora.getFullYear(), agora.getMonth() - 1, dia, 12);

const base = { quantidade: 1, precoCustoUnitario: 10, precoVendaUnitario: 20, faturamento: 20, custoTotal: 10, lucro: 10 };

const balanco = (dono, filtros = {}) => chamar(ctrl.balancoMensal, {
  user: { _id: dono },
  query: { inicio: inicioMes.toISOString(), fim: fimMes.toISOString(), ...filtros },
});

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais'));
  Sale = (await import('../src/models/Sale.js')).default;
  ctrl = await import('../src/controllers/salesController.js');

  dono = new mongoose.Types.ObjectId();
  await Sale.create([
    // S1 venda antiga (1 produto)
    { dono, ...base, nomeProduto: 'Batom Vermelho', nomeCliente: 'Maria', categoria: 'Maquiagem', canalVenda: 'Instagram', formaPagamento: 'Pix', data: noMes(10) },
    // S2 venda com itens + pagamento dividido (Pix + Dinheiro)
    { dono, ...base, nomeProduto: '2 produtos', categoria: 'Diversos', canalVenda: 'WhatsApp', formaPagamento: 'Dinheiro', data: noMes(11),
      itens: [
        { produto: new mongoose.Types.ObjectId(), nomeProduto: 'Perfume Floral', categoria: 'Perfumes', quantidade: 1, precoCustoUnitario: 10, precoVendaUnitario: 20, subtotal: 20, faturamento: 20, custoTotal: 10, lucro: 10 },
      ],
      pagamentos: [
        { formaPagamento: 'Pix', valor: 10, recebido: 10 },
        { formaPagamento: 'Dinheiro', valor: 10, recebido: 10 },
      ] },
    // S3 fiado com recebimento em 'Cartão'
    { dono, ...base, nomeProduto: 'Sérum', nomeCliente: 'João', categoria: 'Skincare', canalVenda: 'Loja física', formaPagamento: 'Fiado', data: noMes(12),
      pagamentos: [{ formaPagamento: 'Fiado', valor: 20, recebido: 20, recebimentos: [{ valor: 20, data: noMes(13), formaPagamento: 'Cartão' }] }] },
    // mês passado (para a comparação)
    { dono, ...base, nomeProduto: 'Batom', canalVenda: 'Instagram', formaPagamento: 'Pix', data: mesPassado(10) },
    { dono, ...base, nomeProduto: 'Outro', canalVenda: 'WhatsApp', formaPagamento: 'Pix', data: mesPassado(11) },
  ]);
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

test('busca por nome de produto', async () => {
  const r = await balanco(dono, { busca: 'batom' });
  assert.equal(r.saida.resumo.numeroVendas, 1);
  assert.equal(r.saida.vendas.length, 1);
  assert.equal(r.saida.filtrosAplicados.busca, 'batom');
});

test('busca por cliente', async () => {
  const r = await balanco(dono, { busca: 'maria' });
  assert.equal(r.saida.resumo.numeroVendas, 1);
});

test('busca também acha em itens.nomeProduto', async () => {
  const r = await balanco(dono, { busca: 'perfume' });
  assert.equal(r.saida.resumo.numeroVendas, 1); // S2
});

test('filtro por canal', async () => {
  const r = await balanco(dono, { canal: 'Instagram' });
  assert.equal(r.saida.resumo.numeroVendas, 1); // S1 (mês atual)
});

test('pagamento principal e em parte (Pix aparece em S1 e S2)', async () => {
  const r = await balanco(dono, { pagamento: 'Pix' });
  assert.equal(r.saida.resumo.numeroVendas, 2);
});

test('pagamento dividido (Dinheiro) conta a venda uma vez', async () => {
  const r = await balanco(dono, { pagamento: 'Dinheiro' });
  assert.equal(r.saida.resumo.numeroVendas, 1); // S2
});

test('pagamento localizado por recebimento (Cartão)', async () => {
  const r = await balanco(dono, { pagamento: 'Cartão' });
  assert.equal(r.saida.resumo.numeroVendas, 1); // S3
});

test('categoria em venda antiga e em itens', async () => {
  const antiga = await balanco(dono, { categoria: 'Maquiagem' });
  assert.equal(antiga.saida.resumo.numeroVendas, 1); // S1
  const comItens = await balanco(dono, { categoria: 'Perfumes' });
  assert.equal(comItens.saida.resumo.numeroVendas, 1); // S2 via itens.categoria
});

test('combinação de filtros', async () => {
  const casa = await balanco(dono, { canal: 'Instagram', pagamento: 'Pix' });
  assert.equal(casa.saida.resumo.numeroVendas, 1); // S1
  const naoCasa = await balanco(dono, { canal: 'Instagram', categoria: 'Perfumes' });
  assert.equal(naoCasa.saida.resumo.numeroVendas, 0);
});

test('"todos" e vazio não aplicam filtro', async () => {
  const r = await balanco(dono, { canal: 'todos', pagamento: '', categoria: 'todos' });
  assert.equal(r.saida.resumo.numeroVendas, 3); // todas do mês atual
});

test('comparação anterior aplica os mesmos filtros', async () => {
  const semFiltro = await balanco(dono, {});
  assert.equal(semFiltro.saida.mesAnterior.faturamento, 40); // 2 vendas mês passado
  const comCanal = await balanco(dono, { canal: 'Instagram' });
  assert.equal(comCanal.saida.mesAnterior.faturamento, 20); // só a de Instagram no mês passado
});

test('período inválido retorna 400', async () => {
  const r = await chamar(ctrl.balancoMensal, { user: { _id: dono }, query: { inicio: inicioMes.toISOString() } });
  assert.equal(statusDe(r), 400);
});

test('isolamento entre donos', async () => {
  const outro = new mongoose.Types.ObjectId();
  const r = await balanco(outro, {});
  assert.equal(r.saida.resumo.numeroVendas, 0);
});
