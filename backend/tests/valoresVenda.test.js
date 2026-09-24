import test from 'node:test';
import assert from 'node:assert/strict';
import { valorEmCentavos, repartirCentavos, reaisDeCentavos } from '../src/utils/valoresVenda.js';

test('converte valores monetários brasileiros sem perder centavos', () => {
  assert.equal(valorEmCentavos('19,90', 'Preço'), 1990);
  assert.equal(valorEmCentavos('0.01', 'Preço'), 1);
  assert.equal(reaisDeCentavos(1990), 19.9);
  assert.throws(() => valorEmCentavos('-1', 'Desconto'), /não negativo/);
  assert.throws(() => valorEmCentavos('1,999', 'Desconto'), /duas casas/);
});

test('rateia descontos e custos sem criar ou perder centavos', () => {
  assert.deepEqual(repartirCentavos(100, [1000, 1000, 1000]), [33, 33, 34]);
  assert.deepEqual(repartirCentavos(5, [0, 0]), [2, 3]);
  assert.deepEqual(repartirCentavos(1, [1, 1, 0]), [0, 1, 0]);
  assert.equal(repartirCentavos(91, [200, 300, 500]).reduce((a, b) => a + b, 0), 91);
});
