import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gerarCodigoTotp, validarCodigoTotp, uriTotp,
  gerarCodigosRecuperacao, normalizarCodigoRecuperacao,
  criptografarSegredo2FA, descriptografarSegredo2FA,
} from '../src/utils/doisFatores.js';

process.env.JWT_SECRET ||= 'segredo-de-teste-2fa-com-mais-de-trinta-e-dois-caracteres';

test('TOTP segue o vetor oficial RFC 6238 para SHA-1', () => {
  const segredo = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(gerarCodigoTotp(segredo, 59_000), '287082');
  assert.equal(validarCodigoTotp(segredo, '287082', 59_000), true);
  assert.equal(validarCodigoTotp(segredo, '000000', 59_000), false);
});

test('URI TOTP identifica Stokais sem expor senha', () => {
  const uri = uriTotp({ segredo: 'ABC234', email: 'admin@exemplo.com' });
  assert.match(uri, /^otpauth:\/\/totp\/Stokais%3Aadmin%40exemplo\.com\?/);
  assert.match(uri, /issuer=Stokais/);
});

test('códigos de recuperação são únicos e normalizados', () => {
  const codigos = gerarCodigosRecuperacao();
  assert.equal(codigos.length, 8);
  assert.equal(new Set(codigos).size, 8);
  assert.ok(codigos.every((codigo) => /^[A-F0-9]{5}-[A-F0-9]{5}$/.test(codigo)));
  assert.equal(normalizarCodigoRecuperacao(codigos[0]), codigos[0].replace('-', ''));
});

test('segredo TOTP é criptografado antes de ir ao banco', () => {
  const segredo = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  const protegido = criptografarSegredo2FA(segredo);
  assert.notEqual(protegido, segredo);
  assert.match(protegido, /^v1:/);
  assert.equal(descriptografarSegredo2FA(protegido), segredo);
});
