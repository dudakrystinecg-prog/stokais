import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarLinhaImportacao, validarEntradaImportacao, validarIdsLote } from '../src/utils/produtoImportacao.js';

test('normaliza valores brasileiros e campos do produto', () => {
  const linha = normalizarLinhaImportacao({
    linha: 7, nome: ' Batom ', sku: 'abc-1', precoCusto: '10,50', precoVenda: '20,90',
    quantidadeEstoque: '3', estoqueMinimo: '1', visivelNoCatalogo: 'Não',
  }, 0);
  assert.deepEqual(linha.erros, []);
  assert.equal(linha.linha, 7);
  assert.equal(linha.item.nome, 'Batom');
  assert.equal(linha.item.sku, 'ABC-1');
  assert.equal(linha.item.precoCusto, 10.5);
  assert.equal(linha.item.visivelNoCatalogo, false);
});

test('rejeita linhas inválidas e duplicidade dentro do arquivo', () => {
  const linhas = validarEntradaImportacao({ itens: [
    { linha: 2, nome: 'A', sku: 'REP', precoVenda: '10' },
    { linha: 3, nome: '', sku: 'REP', precoVenda: '-1', quantidadeEstoque: '1.5' },
  ] });
  assert.equal(linhas[0].erros.length, 0);
  assert.match(linhas[1].erros.join(' '), /Nome é obrigatório/);
  assert.match(linhas[1].erros.join(' '), /SKU repetido/);
  assert.match(linhas[1].erros.join(' '), /Preço deve/);
  assert.match(linhas[1].erros.join(' '), /inteiro/);
});

test('limita importação e seleção em lote', () => {
  assert.throws(() => validarEntradaImportacao({ itens: [] }), (e) => e.status === 400);
  assert.throws(() => validarEntradaImportacao({ itens: Array.from({ length: 501 }, () => ({ nome: 'A' })) }), /500/);
  assert.throws(() => validarIdsLote(['inválido']), (e) => e.status === 400);
  const id = '64b000000000000000000001';
  assert.deepEqual(validarIdsLote([id, id]), [id]);
});
