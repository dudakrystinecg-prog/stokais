/**
 * TESTADOR DE CONEXÃO COM O BANCO
 * Rode com:  npm run testar-banco
 *
 * Ele tenta conectar, escrever e apagar um registro de teste.
 * Se passar nas 3 etapas, o backend vai funcionar.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import dns from 'dns';

const linha = (c = '-') => console.log(c.repeat(56));

/**
 * Algumas redes (empresas, alguns provedores) tem um DNS que recusa
 * o tipo de consulta que o MongoDB Atlas usa. Se o DNS padrão falhar,
 * tentamos os servidores públicos do Google e da Cloudflare.
 */
const garantirDns = async (hostname) => {
  const alvo = `_mongodb._tcp.${hostname}`;
  const opcoes = [null, ['8.8.8.8', '8.8.4.4'], ['1.1.1.1', '1.0.0.1']];

  for (const servidores of opcoes) {
    try {
      if (servidores) dns.setServers(servidores);
      await dns.promises.resolveSrv(alvo);
      if (servidores) {
        console.log(`  ℹ️  Seu DNS padrão não respondeu; usando ${servidores[0]}.`);
      }
      return true;
    } catch {
      /* tenta o próximo */
    }
  }
  return false;
};

console.log('');
linha('=');
console.log('  TESTE DE CONEXÃO COM O MONGODB');
linha('=');

/* ---------- Etapa 0: a configuração existe? ---------- */
if (!process.env.MONGO_URI) {
  console.log('\n❌ Não encontrei MONGO_URI.');
  console.log('   Confira se o arquivo backend/.env existe e tem a linha MONGO_URI=...\n');
  process.exit(1);
}

const url = new URL(process.env.MONGO_URI);
console.log(`\n  Cluster : ${url.hostname}`);
console.log(`  Usuário : ${decodeURIComponent(url.username)}`);
console.log(`  Banco   : ${url.pathname.slice(1) || '(nenhum)'}`);
console.log('');

/* ---------- Traduz os erros técnicos ---------- */
const explicar = (erro) => {
  const msg = erro.message || '';

  if (msg.includes('querySrv') || msg.includes('ENOTFOUND')) {
    return [
      'Não consegui encontrar o endereço do cluster (erro de DNS).',
      '',
      'Possíveis causas:',
      '  1. Sem internet, ou a rede bloqueia consultas de DNS',
      '  2. O nome do cluster no .env está com algum erro de digitação',
      '  3. Firewall ou antivirus bloqueando a porta 27017',
      '',
      'Teste rápido: abra o navegador. Se a internet funciona mas isto',
      'não, tente usar seu celular como roteador (4G) para confirmar',
      'que é bloqueio da sua rede.',
    ];
  }

  if (msg.includes('Authentication failed') || msg.includes('bad auth')) {
    return [
      'O cluster respondeu, mas recusou o usuário ou a senha.',
      '',
      'No site do Atlas, va em Database Access e confira:',
      '  1. O usuário existe e o nome está igual ao do .env',
      '  2. Redefina a senha (Edit > Edit Password) e cole a nova no .env',
      '  3. Se a senha tiver @ : / ? # ou [ ], ela precisa ser codificada.',
      '     O mais fácil é gerar uma senha só com letras e números.',
    ];
  }

  if (msg.includes('timed out') || msg.includes('ServerSelection')) {
    return [
      'Achei o cluster, mas ele não respondeu a tempo.',
      '',
      'A causa mais comum: seu IP não está liberado.',
      'No site do Atlas, va em Network Access > Add IP Address',
      'e escolha "Allow Access from Anywhere" (0.0.0.0/0).',
      '',
      'Outra possibilidade: o cluster gratuito está "dormindo".',
      'Abra o painel do Atlas e espere ele acordar (leva ~1 minuto).',
    ];
  }

  return [msg];
};

/* ---------- Roda o teste ---------- */
try {
  if (url.protocol === 'mongodb+srv:') {
    await garantirDns(url.hostname);
  }

  console.log('  [1/3] Conectando...');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 20000 });
  console.log(`        ✅ Conectado em ${mongoose.connection.host}`);

  console.log('  [2/3] Testando escrita...');
  const Teste = mongoose.model('_teste', new mongoose.Schema({ quando: Date }));
  const criado = await Teste.create({ quando: new Date() });
  console.log('        ✅ Consegui gravar um registro');

  console.log('  [3/3] Testando leitura e limpeza...');
  await Teste.findById(criado._id);
  await Teste.deleteMany({});
  await mongoose.connection.db.dropCollection('_testes').catch(() => {});
  console.log('        ✅ Consegui ler e apagar');

  const colecoes = await mongoose.connection.db.listCollections().toArray();

  console.log('');
  linha('=');
  console.log('  🎉 TUDO CERTO! Seu banco está pronto para uso.');
  linha('=');
  console.log(`\n  Banco    : ${mongoose.connection.name}`);
  console.log(
    `  Coleções : ${colecoes.length ? colecoes.map((c) => c.name).join(', ') : 'nenhuma ainda (normal, banco novo)'}`
  );
  console.log('\n  Próximo passo:  npm run dev\n');

  await mongoose.disconnect();
  process.exit(0);
} catch (erro) {
  console.log('');
  linha('=');
  console.log('  ❌ NÃO DEU CERTO');
  linha('=');
  console.log('');
  explicar(erro).forEach((l) => console.log('  ' + l));
  console.log('');
  console.log('  --- mensagem tecnica (para pesquisar se precisar) ---');
  console.log('  ' + (erro.message || '').slice(0, 200));
  console.log('');
  process.exit(1);
}
