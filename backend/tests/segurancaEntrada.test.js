import test from 'node:test';
import assert from 'node:assert/strict';
import { encontrarChavePerigosa, bloquearEntradasPerigosas } from '../src/middleware/segurancaEntrada.js';
import { textoSeguro } from '../src/utils/normalizacao.js';

test('bloqueia operadores MongoDB em qualquer nivel', () => {
  assert.equal(encontrarChavePerigosa({ email: { $ne: '' } }), '$ne');
  assert.equal(encontrarChavePerigosa({ filtro: [{ nome: { $regex: '.*' } }] }), '$regex');
});

test('bloqueia dot notation e chaves de prototype pollution', () => {
  assert.equal(encontrarChavePerigosa({ 'plano.tipo': 'vitalicio' }), 'plano.tipo');
  assert.equal(encontrarChavePerigosa({ 'senha[$ne]': 'x' }), 'senha[$ne]');
  assert.equal(encontrarChavePerigosa(JSON.parse('{"__proto__":{"isAdmin":true}}')), '__proto__');
  assert.equal(encontrarChavePerigosa({ constructor: { prototype: { isAdmin: true } } }), 'constructor');
});

test('aceita dados comuns e textos de produto', () => {
  assert.equal(encontrarChavePerigosa({ nome: 'Cabo < 5 metros', variantes: [{ cor: 'azul' }] }), '');
});

test('middleware recusa ataque sem chamar o controller', () => {
  let proximo = false;
  let status;
  let resposta;
  bloquearEntradasPerigosas(
    { body: { senha: { $gt: '' } }, query: {} },
    { status(codigo) { status = codigo; return this; }, json(dados) { resposta = dados; } },
    () => { proximo = true; }
  );
  assert.equal(status, 400);
  assert.equal(proximo, false);
  assert.match(resposta.erro, /formato inválido/i);
});

test('textoSeguro remove controles invisiveis sem destruir texto normal', () => {
  assert.equal(textoSeguro('  Produto\u0000 azul\u202E  ', 100), 'Produto azul');
  assert.equal(textoSeguro('Medida < 5 cm\nNova linha', 100), 'Medida < 5 cm\nNova linha');
});
