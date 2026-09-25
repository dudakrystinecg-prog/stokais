import test from 'node:test';
import assert from 'node:assert/strict';
import { lerPeriodo, MAX_INTERVALO_DIAS } from '../src/utils/periodo.js';

test('sem datas: assume o mês atual', () => {
  const { inicio, fim } = lerPeriodo({});
  const agora = new Date();
  assert.equal(inicio.getFullYear(), agora.getFullYear());
  assert.equal(inicio.getMonth(), agora.getMonth());
  assert.equal(inicio.getDate(), 1);
  // fim é o primeiro instante do mês seguinte
  assert.equal(fim.getTime(), new Date(agora.getFullYear(), agora.getMonth() + 1, 1).getTime());
});

test('só uma das duas datas é rejeitado com 400', () => {
  assert.throws(() => lerPeriodo({ inicio: '2026-09-01T00:00:00.000Z' }), (e) => e.status === 400);
  assert.throws(() => lerPeriodo({ fim: '2026-09-30T00:00:00.000Z' }), (e) => e.status === 400);
});

test('datas inválidas são rejeitadas com 400', () => {
  assert.throws(() => lerPeriodo({ inicio: 'abacaxi', fim: 'banana' }), (e) => e.status === 400);
  assert.throws(() => lerPeriodo({ inicio: '2026-13-45', fim: '2026-09-30T00:00:00.000Z' }), (e) => e.status === 400);
});

test('início maior ou igual ao fim é rejeitado com 400', () => {
  const d = '2026-09-01T00:00:00.000Z';
  assert.throws(() => lerPeriodo({ inicio: d, fim: d }), (e) => e.status === 400); // iguais
  assert.throws(() => lerPeriodo({ inicio: '2026-09-10T00:00:00.000Z', fim: '2026-09-01T00:00:00.000Z' }), (e) => e.status === 400); // invertido
});

test('intervalo excessivamente grande é rejeitado com 400', () => {
  const inicio = new Date('2020-01-01T00:00:00.000Z');
  const fim = new Date(inicio.getTime() + (MAX_INTERVALO_DIAS + 1) * 86400000);
  assert.throws(() => lerPeriodo({ inicio: inicio.toISOString(), fim: fim.toISOString() }), (e) => e.status === 400);
});

test('ISO válido do frontend é aceito e devolve Date', () => {
  const inicio = '2026-09-01T03:00:00.000Z';
  const fim = '2026-10-01T03:00:00.000Z';
  const periodo = lerPeriodo({ inicio, fim });
  assert.ok(periodo.inicio instanceof Date && periodo.fim instanceof Date);
  assert.equal(periodo.inicio.toISOString(), new Date(inicio).toISOString());
  assert.equal(periodo.fim.toISOString(), new Date(fim).toISOString());
});
