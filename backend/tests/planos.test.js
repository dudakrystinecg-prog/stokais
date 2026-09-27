import test from 'node:test';
import assert from 'node:assert/strict';
import { limiteProdutosDoUsuario, podeEnviarImagens } from '../src/config/planos.js';

test('teste libera produtos sem limite, independentemente do nível inicial', () => {
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'teste', nivel: 'essencial' } }), null);
});

test('limites ativos respeitam a escala de cada plano', () => {
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'gratuito', nivel: 'gratis' } }), 5);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'essencial' } }), 100);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'profissional' } }), 500);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'plus' } }), 1500);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'crescer' } }), null);
});

test('Grátis não pode enviar imagens, mas o teste libera essa experiência', () => {
  assert.equal(podeEnviarImagens({ plano: { tipo: 'gratuito', nivel: 'gratis' } }), false);
  assert.equal(podeEnviarImagens({ plano: { tipo: 'teste', nivel: 'gratis' } }), true);
  assert.equal(podeEnviarImagens({ plano: { tipo: 'ativo', nivel: 'essencial' } }), true);
});
