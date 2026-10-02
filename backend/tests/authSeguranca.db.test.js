import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl;
let User;
let cadastrar;
let trocarSenha;
let login;
let preparar2FA;
let ativar2FA;
let confirmarLogin2FA;
let protegido;
let gerarToken;
let gerarCodigoTotp;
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
  ({ cadastrar, trocarSenha, login, preparar2FA, ativar2FA, confirmarLogin2FA } = await import('../src/controllers/authController.js'));
  ({ protegido } = await import('../src/middleware/auth.js'));
  ({ gerarToken } = await import('../src/utils/helpers.js'));
  ({ gerarCodigoTotp } = await import('../src/utils/doisFatores.js'));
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
  await cadastrar({ body: { aceiteLegal: true, ...body }, ip: '127.0.0.1' }, res, (excecao) => { erro = excecao; });
  return { saida, erro, cookie };
};

test('cadastro exige aceite legal e registra versoes, data e IP', async () => {
  const semAceite = await chamarCadastro({
    nome: 'Sem Aceite', email: 'sem-aceite@exemplo.com', senha: 'senha-segura-123', aceiteLegal: false,
  });
  assert.equal(semAceite.saida._status, 400);
  assert.match(semAceite.saida.erro, /Termos de Uso/);

  const comAceite = await chamarCadastro({
    nome: 'Com Aceite', email: 'com-aceite@exemplo.com', senha: 'senha-segura-123',
  });
  assert.equal(comAceite.saida._status, 201);
  const salvo = await User.findOne({ email: 'com-aceite@exemplo.com' });
  assert.equal(salvo.aceiteLegal.termosVersao, '1.0');
  assert.equal(salvo.aceiteLegal.privacidadeVersao, '1.0');
  assert.equal(salvo.aceiteLegal.ip, '127.0.0.1');
  assert.ok(salvo.aceiteLegal.aceitoEm instanceof Date);
});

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

test('administrador ativa 2FA e o login passa a exigir o segundo fator', async () => {
  const sufixo = `${Date.now()}-${Math.random()}`;
  const admin = await User.create({
    nome: 'Admin 2FA', email: `admin-${sufixo}@exemplo.com`, senha: 'senha-forte-2fa',
    slug: `admin-${sufixo}`, codigoIndicacao: `A${sufixo}`, isAdmin: true,
    plano: { tipo: 'vitalicio', nivel: 'plus' },
  });
  const requisicao = (body) => ({
    body, user: admin, ip: '127.0.0.1',
    get: (nome) => nome === 'user-agent' ? 'teste-2fa' : '',
  });
  const chamar = async (funcao, req) => {
    let saida; let cookie; let erro;
    const res = {
      cookie: (nome, valor, opcoes) => { cookie = { nome, valor, opcoes }; },
      status: (status) => ({ json: (body) => { saida = { status, ...body }; } }),
      json: (body) => { saida = body; },
    };
    await funcao(req, res, (falha) => { erro = falha; });
    if (erro) throw erro;
    return { saida, cookie };
  };

  const preparada = await chamar(preparar2FA, requisicao({ senhaAtual: 'senha-forte-2fa' }));
  assert.match(preparada.saida.qrCode, /^data:image\/png;base64,/);
  const codigo = gerarCodigoTotp(preparada.saida.segredo);
  const ativada = await chamar(ativar2FA, requisicao({ codigo }));
  assert.equal(ativada.saida.usuario.doisFatoresAtivo, true);
  assert.equal(ativada.saida.codigosRecuperacao.length, 8);
  assert.equal(ativada.cookie.opcoes.httpOnly, true);

  const primeiraEtapa = await chamar(login, { body: { email: admin.email, senha: 'senha-forte-2fa' } });
  assert.equal(primeiraEtapa.saida.requer2FA, true);
  assert.equal(primeiraEtapa.cookie, undefined);

  const segundaEtapa = await chamar(confirmarLogin2FA, {
    body: { desafio: primeiraEtapa.saida.desafio, codigo: gerarCodigoTotp(preparada.saida.segredo) },
    ip: '127.0.0.1', get: () => 'teste-2fa',
  });
  assert.equal(segundaEtapa.saida.usuario.email, admin.email);
  assert.equal(segundaEtapa.cookie.nome, 'stokais_session');
});
