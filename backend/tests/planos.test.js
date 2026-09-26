import test from 'node:test';
import assert from 'node:assert/strict';
import { limiteProdutosDoUsuario } from '../src/config/planos.js';

test('teste libera produtos sem limite, independentemente do nível inicial', () => {
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'teste', nivel: 'essencial' } }), null);
});

test('Essencial ativo respeita 100 produtos e planos acima são ilimitados', () => {
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'essencial' } }), 100);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'profissional' } }), null);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'crescer' } }), null);
});
