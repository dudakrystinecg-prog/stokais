import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let User;
let cadastrar;
let trocarSenha;
let protegido;
let gerarToken;
const ambienteOriginal = {
  CADASTRO_ABERTO: process.env.CADASTRO_ABERTO,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  JWT_SECRET: process.env.JWT_SECRET,
};

before(async () => {
  process.env.CADASTRO_ABERTO = 'sim';
  process.env.ADMIN_EMAIL = 'admin@exemplo.com';
  process.env.JWT_SECRET = 'teste-seguranca-com-mais-de-trinta-e-dois-caracteres';
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais-auth'));
  User = (await import('../src/models/User.js')).default;
  ({ cadastrar, trocarSenha } = await import('../src/controllers/authController.js'));
  ({ protegido } = await import('../src/middleware/auth.js'));
  ({ gerarToken } = await import('../src/utils/helpers.js'));
});

after(async () => {
  await mongoose.disconnect();
  await repl?.stop();
  for (const [chave, valor] of Object.entries(ambienteOriginal)) {
    if (valor === undefined) delete process.env[chave];
    else process.env[chave] = valor;
  }
});

const chamarCadastro = async (body) => {
  let saida;
  let erro;
  let cookie;
  const res = {
    cookie: (nome, valor, opcoes) => { cookie = { nome, valor, opcoes }; },
    status: (codigo) => ({ json: (dados) => { saida = { _status: codigo, ...dados }; } }),
    json: (dados) => { saida = dados; },
  };
  await cadastrar({ body }, res, (excecao) => { erro = excecao; });
  return { saida, erro, cookie };
};

test('ADMIN_EMAIL nao transforma cadastro publico em administrador', async () => {
  const resposta = await chamarCadastro({
    nome: 'Administradora',
    email: process.env.ADMIN_EMAIL,
    senha: 'senha-segura-123',
    nomeLoja: 'Loja Segura',
  });

  assert.equal(resposta.erro, undefined);
  assert.equal(resposta.saida._status, 201);
  assert.equal(resposta.saida.usuario.isAdmin, false);
  assert.equal(resposta.saida.token, undefined);
  assert.equal(resposta.cookie.nome, 'stokais_session');
  assert.equal(resposta.cookie.opcoes.httpOnly, true);
  assert.equal(resposta.cookie.opcoes.sameSite, 'lax');
  assert.equal((await User.findOne({ email: process.env.ADMIN_EMAIL })).isAdmin, false);
});

test('cadastro rejeita senha com menos de oito caracteres', async () => {
  const resposta = await chamarCadastro({ nome: 'Pessoa', email: 'pessoa@exemplo.com', senha: '1234567' });
  assert.equal(resposta.saida._status, 400);
  assert.match(resposta.saida.erro, /8 e 128 caracteres/);
});

test('trocar a senha invalida tokens emitidos anteriormente', async () => {
  const usuario = await User.findOne({ email: process.env.ADMIN_EMAIL }).select('+senha +versaoSessao');
  const tokenAntigo = gerarToken(usuario);
  let cookieNovo;
  await trocarSenha(
    { body: { senhaAtual: 'senha-segura-123', senhaNova: 'outra-senha-segura-456' }, user: usuario },
    { cookie: (nome, valor) => { cookieNovo = { nome, valor }; }, json: () => {} },
    (erro) => { throw erro; }
  );
  assert.equal(cookieNovo.nome, 'stokais_session');

  let resposta;
  const req = { method: 'GET', headers: { authorization: `Bearer ${tokenAntigo}` }, get: () => '' };
  const res = { status: (status) => ({ json: (body) => { resposta = { status, body }; } }) };
  await protegido(req, res, () => assert.fail('token antigo não deveria continuar válido'));
  assert.equal(resposta.status, 401);
  assert.match(resposta.body.erro, /Sessão/);
});
