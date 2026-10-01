import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularDimensoesReduzidas, ehArquivoHeic, ehHeicPorNomeOuTipo, formatarTamanhoImagem } from '../src/utils/otimizarImagem.js';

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

test('reconhece fotos HEIC do iPhone pelo nome ou MIME type', () => {
  assert.equal(ehHeicPorNomeOuTipo({ name: 'IMG_1234.HEIC', type: '' }), true);
  assert.equal(ehHeicPorNomeOuTipo({ name: 'foto', type: 'image/heif' }), true);
  assert.equal(ehHeicPorNomeOuTipo({ name: 'foto.jpg', type: 'image/jpeg' }), false);
});

test('reconhece HEIC pela assinatura mesmo sem extensão e MIME type', async () => {
  const heic = new Blob([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 104, 101, 105, 99])]);
  const jpeg = new Blob([new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1])]);
  assert.equal(await ehArquivoHeic(heic), true);
  assert.equal(await ehArquivoHeic(jpeg), false);
});
