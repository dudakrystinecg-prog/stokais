import test from 'node:test';
import assert from 'node:assert/strict';
import { csvContasReceber, csvContasPagar, temContasReceber, temContasPagar } from '../src/utils/csvFinanceiro.js';
import { margemLiquida } from '../src/utils/relatorioInsights.js';

test('margem líquida usa números do backend (após descontos e taxas)', () => {
  assert.deepEqual(margemLiquida({ faturamento: 1000, lucroBruto: 250 }), { percentual: 25, valor: 250 });
  assert.deepEqual(margemLiquida({ faturamento: 0, lucroBruto: 0 }), { percentual: 0, valor: 0 });
  assert.equal(margemLiquida({ faturamento: 300, lucroBruto: 100 }).percentual, 33.3);
});

test('CSV de contas a receber com cabeçalhos e situação legível', () => {
  const financeiro = { aReceber: { itens: [
    { cliente: 'Maria', nomeProduto: 'Perfume', forma: 'Fiado', valor: 300, recebido: 0, pendente: 300, vencimento: '2026-08-28T12:00:00.000Z', status: 'atrasado' },
  ] } };
  const csv = csvContasReceber(financeiro);
  assert.ok(csv.startsWith('﻿'));
  const linhas = csv.split('\r\n');
  assert.ok(linhas[0].includes('Cliente') && linhas[0].includes('Situação'));
  assert.ok(linhas[1].includes('Maria'));
  assert.ok(linhas[1].includes('300,00'));
  assert.ok(linhas[1].includes('Atrasado'));
});

test('CSV de contas a pagar é tolerante ao formato', () => {
  const financeiro = { aPagar: { itens: [
    { fornecedor: 'Distribuidora', valor: 500, pago: 200, vencimento: '2026-10-10', status: 'aVencer' },
  ] } };
  const csv = csvContasPagar(financeiro);
  const linhas = csv.split('\r\n');
  assert.ok(linhas[1].includes('Distribuidora'));
  assert.ok(linhas[1].includes('500,00'));
  assert.ok(linhas[1].includes('300,00')); // pendente = 500 - 200
  assert.ok(linhas[1].includes('A vencer'));
});

test('flags de disponibilidade de dados', () => {
  assert.equal(temContasReceber({ aReceber: { itens: [{}] } }), true);
  assert.equal(temContasReceber({}), false);
  assert.equal(temContasPagar({ aPagar: { itens: [] } }), false);
});
