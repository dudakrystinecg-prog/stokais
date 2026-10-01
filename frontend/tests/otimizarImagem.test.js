import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularDimensoesReduzidas, formatarTamanhoImagem } from '../src/utils/otimizarImagem.js';

test('mantém imagem que já está dentro do limite', () => {
  assert.deepEqual(calcularDimensoesReduzidas(1200, 900), { largura: 1200, altura: 900 });
});

test('reduz paisagem e retrato preservando a proporção', () => {
  assert.deepEqual(calcularDimensoesReduzidas(6000, 4000), { largura: 1800, altura: 1200 });
  assert.deepEqual(calcularDimensoesReduzidas(3000, 6000), { largura: 900, altura: 1800 });
});

test('rejeita dimensões inválidas e formata o tamanho', () => {
  assert.throws(() => calcularDimensoesReduzidas(0, 100), /dimensões/);
  assert.equal(formatarTamanhoImagem(512 * 1024), '512 KB');
  assert.equal(formatarTamanhoImagem(1.5 * 1024 * 1024), '1,5 MB');
});
