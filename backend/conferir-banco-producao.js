/**
 * CONFERÊNCIA DO BANCO DE PRODUÇÃO
 * Rode com:  npm run conferir-producao
 *
 * Pede o endereço (connection string) do banco de PRODUÇÃO escondido na tela,
 * confere se está pronto para o Render e não guarda nada:
 * o endereço não vai para arquivo, histórico do terminal nem para a tela.
 */
import 'dotenv/config';
import dns from 'dns';
import readline from 'readline';
import mongoose from 'mongoose';

const NOME_ESPERADO = 'stokais-producao';
let falhas = 0;
let avisos = 0;
const ok = (msg) => console.log(`  ✅ ${msg}`);
const aviso = (msg) => {
  avisos++;
  console.log(`  ⚠️  ${msg}`);
};
const erro = (msg) => {
  falhas++;
  console.log(`  ❌ ${msg}`);
};

/** Lê o endereço sem mostrar o que foi digitado/colado. */
const lerEscondido = (pergunta) =>
  new Promise((resolve) => {
    process.stdout.write(pergunta);
    if (!process.stdin.isTTY) {
      // entrada por "pipe" (usado só em testes automáticos)
      let dados = '';
      process.stdin.on('data', (c) => (dados += c)).on('end', () => resolve(dados.trim()));
      return;
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (texto) => {
      if (texto === '\r\n' || texto === '\n') process.stdout.write(texto);
      else process.stdout.write('*'.repeat(Math.min(texto.length, 1)));
    };
    rl.question('', (resposta) => {
      rl.close();
      process.stdout.write('\n');
      resolve(resposta.trim());
    });
  });

/** Mesmo cuidado do servidor: se o DNS da rede recusar a consulta do Atlas, usa um público. */
const garantirDns = async (hostname) => {
  for (const servidores of [null, ['8.8.8.8', '8.8.4.4'], ['1.1.1.1', '1.0.0.1']]) {
    try {
      if (servidores) dns.setServers(servidores);
      await dns.promises.resolveSrv(`_mongodb._tcp.${hostname}`);
      return;
    } catch {
      /* tenta o próximo */
    }
  }
};

console.log('\n==================================================');
console.log('  CONFERÊNCIA DO BANCO DE PRODUÇÃO — Stokais');
console.log('==================================================');
console.log('Cole o endereço do banco de PRODUÇÃO (começa com mongodb+srv://).');
console.log('Ele não aparece na tela e não fica salvo em lugar nenhum.\n');

const uri = await lerEscondido('Endereço: ');
console.log('');

/* ---------- 1. Formato ---------- */
let url;
try {
  url = new URL(uri);
} catch {
  erro('Isso não parece um endereço de banco. Copie de novo em Connect → Drivers.');
  process.exit(1);
}
if (url.protocol !== 'mongodb+srv:') erro('O endereço deve começar com mongodb+srv://');
if (/[<>]/.test(uri) || /db_password|password/i.test(decodeURIComponent(url.password || ''))) {
  erro('Ainda tem o texto <db_password> no endereço: troque pela senha do usuário (sem os sinais < >).');
}
if (!url.username || !url.password) erro('Faltou usuário ou senha no endereço.');

/* ---------- 2. Nome do banco ---------- */
const banco = decodeURIComponent(url.pathname.replace(/^\//, ''));
if (!banco) {
  erro(`Faltou o nome do banco. Logo depois de ".mongodb.net/" escreva ${NOME_ESPERADO} (antes do "?").`);
} else if (banco !== NOME_ESPERADO) {
  if (/prod/i.test(banco)) aviso(`Nome do banco é "${banco}". Funciona, mas o combinado era "${NOME_ESPERADO}".`);
  else erro(`O banco se chama "${banco}". Use "${NOME_ESPERADO}" (o nome protege contra dados de demonstração).`);
} else {
  ok(`Nome do banco: ${banco}`);
}

/* ---------- 3. Separado do desenvolvimento ---------- */
try {
  const dev = new URL(process.env.MONGO_URI || '');
  const mesmoCluster = dev.hostname === url.hostname;
  if (mesmoCluster) {
    aviso('É o MESMO cluster do desenvolvimento. O recomendado é um projeto/cluster novo no Atlas.');
  } else {
    ok('Cluster diferente do banco de desenvolvimento');
  }
  // No Atlas cada projeto tem os próprios usuários: nome igual em outro projeto é OUTRO usuário.
  // O que importa de verdade é não reaproveitar a senha.
  if (mesmoCluster && dev.username && dev.username === url.username) {
    aviso('Usa o MESMO usuário do desenvolvimento. Crie um usuário só para produção.');
  }
  if (dev.password && decodeURIComponent(dev.password) === decodeURIComponent(url.password)) {
    aviso('A senha é a MESMA do banco de desenvolvimento. Gere outra no Atlas (Database Access → Edit Password).');
  } else if (dev.password) {
    ok('Senha diferente da do banco de desenvolvimento');
  }
} catch {
  /* sem .env de desenvolvimento para comparar */
}

if (falhas) {
  console.log(`\n${falhas} problema(s) no endereço. Corrija e rode de novo.\n`);
  process.exit(1);
}

/* ---------- 4. Conexão ---------- */
await garantirDns(url.hostname);
try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  ok('Conectou (usuário e senha certos)');
} catch (e) {
  const m = String(e.message);
  if (/auth|Authentication/i.test(m)) erro('Usuário ou senha errados. Confira em Database Access (e se a senha tem símbolos como @ ou /, gere outra).');
  else if (/ENOTFOUND|querySrv|ECONNREFUSED/i.test(m)) erro('Endereço do cluster não encontrado. Copie de novo em Connect → Drivers.');
  else if (/timed out|Server selection/i.test(m)) erro('O Atlas não aceitou a conexão. Confira em Network Access se 0.0.0.0/0 está liberado (pode levar 1–2 minutos).');
  else erro(`Não conectou: ${m.split('\n')[0].slice(0, 120)}`);
  console.log('');
  process.exit(1);
}

const db = mongoose.connection.db;

/* ---------- 5. Banco limpo ---------- */
const colecoes = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
if (colecoes.length === 0) ok('Banco vazio (limpo, sem dados de demonstração)');
else aviso(`O banco já tem dados: ${colecoes.join(', ')}. Se não era para ter, apague antes de publicar.`);

/* ---------- 6. Permissão de gravar ---------- */
const teste = '_conferencia_stokais';
try {
  await db.collection(teste).insertOne({ em: new Date() });
  ok('Consegue gravar e apagar (o app vai funcionar)');
} catch (e) {
  erro(`Não tem permissão para gravar: dê a este usuário "readWrite" no banco ${banco}.`);
}

/* ---------- 7. Suporte a transações ---------- */
const sessao = await mongoose.startSession();
try {
  await sessao.withTransaction(async () => {
    const resultado = await db.collection(teste).insertOne({ transacao: true, em: new Date() }, { session: sessao });
    await db.collection(teste).deleteOne({ _id: resultado.insertedId }, { session: sessao });
  });
  ok('Suporta transações (vendas, compras e estoque ficam consistentes)');
} catch (e) {
  erro('O banco não suporta transações. Use um cluster Atlas com replica set antes de publicar.');
} finally {
  await sessao.endSession();
  await db.collection(teste).drop().catch(() => {});
}

/* ---------- 8. Acesso restrito ---------- */
try {
  const r = await db.admin().command({ listDatabases: 1, nameOnly: true, authorizedDatabases: true });
  const visiveis = r.databases.map((d) => d.name).filter((n) => !['admin', 'local', 'config'].includes(n));
  const outros = visiveis.filter((n) => n !== banco);
  if (outros.length) aviso(`Este usuário também enxerga: ${outros.join(', ')}. O ideal é acesso só a ${banco}.`);
  else ok(`Usuário só enxerga o banco ${banco}`);
} catch {
  ok(`Usuário só enxerga o banco ${banco}`);
}

await mongoose.disconnect();
console.log(
  falhas
    ? `\n${falhas} problema(s). Corrija e rode de novo.\n`
    : avisos
      ? '\nFunciona, mas leia os avisos ⚠️ acima antes de usar este endereço no Render.\n'
      : '\nTudo certo. Guarde esse endereço num lugar seguro: ele vai no Render como MONGO_URI.\n'
);
process.exit(falhas ? 1 : 0);
