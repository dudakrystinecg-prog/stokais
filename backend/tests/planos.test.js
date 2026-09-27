import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANOS, acharPlano, ehNivelValido, limiteProdutosDoUsuario, podeEnviarImagens, temRecurso } from '../src/config/planos.js';

test('oferta pública contém somente os quatro planos atuais', () => {
  assert.deepEqual(PLANOS.map((plano) => plano.id), ['gratis', 'essencial', 'profissional', 'plus']);
  assert.equal(ehNivelValido('crescer'), false);
  assert.equal(acharPlano('crescer').id, 'plus');
});

test('teste libera produtos sem limite, independentemente do nível inicial', () => {
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'teste', nivel: 'essencial' } }), null);
});

test('limites ativos respeitam a escala de cada plano', () => {
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'gratuito', nivel: 'gratis' } }), 5);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'essencial' } }), 100);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'profissional' } }), 500);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'plus' } }), 1500);
  assert.equal(limiteProdutosDoUsuario({ plano: { tipo: 'ativo', nivel: 'crescer' } }), 1500);
});

test('Grátis e teste permitem imagens dentro do limite de produtos', () => {
  assert.equal(podeEnviarImagens({ plano: { tipo: 'gratuito', nivel: 'gratis' } }), true);
  assert.equal(podeEnviarImagens({ plano: { tipo: 'teste', nivel: 'gratis' } }), true);
  assert.equal(podeEnviarImagens({ plano: { tipo: 'ativo', nivel: 'essencial' } }), true);
});

test('recursos respeitam a escala do plano sem limitar teste ou vitalício', () => {
  assert.equal(temRecurso({ plano: { tipo: 'gratuito', nivel: 'gratis' } }, 'analises'), false);
  assert.equal(temRecurso({ plano: { tipo: 'ativo', nivel: 'essencial' } }, 'cards'), true);
  assert.equal(temRecurso({ plano: { tipo: 'ativo', nivel: 'profissional' } }, 'parceiro'), true);
  assert.equal(temRecurso({ plano: { tipo: 'ativo', nivel: 'plus' } }, 'importacao'), true);
  assert.equal(temRecurso({ plano: { tipo: 'teste', nivel: 'gratis' } }, 'importacao'), true);
  assert.equal(temRecurso({ plano: { tipo: 'vitalicio', nivel: 'gratis' } }, 'analises'), true);
});
