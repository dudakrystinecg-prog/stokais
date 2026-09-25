import test from 'node:test';
import assert from 'node:assert/strict';
import { alternar, selecionarTodos, limpar, removerConcluidos, todosSelecionados, manterVisiveis } from '../src/utils/selecaoLote.js';

test('alternar adiciona e remove um id', () => {
  let s = new Set();
  s = alternar(s, 'a');
  assert.ok(s.has('a'));
  s = alternar(s, 'a');
  assert.ok(!s.has('a'));
});

test('alternar não muta o Set original', () => {
  const s = new Set(['a']);
  const s2 = alternar(s, 'b');
  assert.equal(s.size, 1);
  assert.equal(s2.size, 2);
});

test('selecionar todos e limpar', () => {
  const s = selecionarTodos(new Set(['a']), ['a', 'b', 'c']);
  assert.equal(s.size, 3);
  assert.equal(limpar().size, 0);
});

test('todosSelecionados considera só os visíveis', () => {
  assert.equal(todosSelecionados(new Set(['a', 'b']), ['a', 'b']), true);
  assert.equal(todosSelecionados(new Set(['a']), ['a', 'b']), false);
  assert.equal(todosSelecionados(new Set(), []), false);
});

test('removerConcluidos tira os processados com sucesso', () => {
  const s = removerConcluidos(new Set(['a', 'b', 'c']), ['a', 'c']);
  assert.deepEqual([...s].sort(), ['b']);
});

test('manterVisiveis descarta ids que sumiram da lista', () => {
  const s = manterVisiveis(new Set(['a', 'b', 'x']), ['a', 'b', 'c']);
  assert.deepEqual([...s].sort(), ['a', 'b']);
});
