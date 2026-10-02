import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { gerarToken, opcoesCookieSessao } from '../src/utils/helpers.js';
import { protegido } from '../src/middleware/auth.js';

const SEGREDO_ANTERIOR = process.env.JWT_SECRET;
process.env.JWT_SECRET = 'segredo-de-teste-de-sessao-com-mais-de-32-caracteres';

test.after(() => {
  if (SEGREDO_ANTERIOR === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = SEGREDO_ANTERIOR;
});

test('token de sessão identifica finalidade e versão', () => {
  const token = gerarToken({ _id: '507f1f77bcf86cd799439011', versaoSessao: 4 });
  const dados = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  assert.equal(dados.tipo, 'sessao');
  assert.equal(dados.versaoSessao, 4);
});

test('cookie de sessão não fica acessível ao JavaScript', () => {
  const opcoes = opcoesCookieSessao();
  assert.equal(opcoes.httpOnly, true);
  assert.equal(opcoes.sameSite, 'lax');
  assert.equal(opcoes.path, '/');
});

test('token público de orçamento é recusado como sessão', async () => {
  const token = jwt.sign(
    { tipo: 'orcamento_publico', id: '507f1f77bcf86cd799439011', versao: 1 },
    process.env.JWT_SECRET,
    { algorithm: 'HS256' }
  );
  let resposta;
  const req = { method: 'GET', headers: { authorization: `Bearer ${token}` }, get: () => '' };
  const res = { status: (status) => ({ json: (body) => { resposta = { status, body }; } }) };
  await protegido(req, res, () => assert.fail('não deveria autorizar'));
  assert.equal(resposta.status, 401);
});

test('cookie em requisição de outro site é bloqueado', async () => {
  let resposta;
  const req = {
    method: 'POST',
    headers: {
      cookie: 'stokais_session=qualquer',
      origin: 'https://site-malicioso.example',
      'sec-fetch-site': 'cross-site',
    },
    get: (nome) => req.headers[nome.toLowerCase()] || '',
  };
  const res = { status: (status) => ({ json: (body) => { resposta = { status, body }; } }) };
  await protegido(req, res, () => assert.fail('não deveria autorizar'));
  assert.equal(resposta.status, 403);
});
