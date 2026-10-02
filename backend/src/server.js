import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { conectarBanco } from './config/db.js';
import { montarMetaTags, inserirMetaTags } from './utils/metaCatalogo.js';
import { descricaoDoArmazenamento } from './utils/armazenamento.js';
import { situacaoCadastro } from './config/cadastro.js';
import rotas from './routes/index.js';
import { tratarErros, naoEncontrado } from './middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* --- Segurança: não liga sem uma chave de login forte ---
   Com uma chave fraca ou copiada do exemplo, qualquer pessoa conseguiria forjar logins. */
const segredo = process.env.JWT_SECRET || '';
if (segredo.length < 32 || /troque|exemplo|secret|changeme/i.test(segredo)) {
  console.error('❌ JWT_SECRET ausente, curto ou igual ao exemplo no arquivo backend/.env.');
  console.error('   Gere uma chave com:  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"');
  process.exit(1);
}
if (!process.env.MONGO_URI) {
  console.error('❌ MONGO_URI não configurada no arquivo backend/.env.');
  process.exit(1);
}

/* --- Produção: exige o que evita perda de dados e links quebrados --- */
if (process.env.NODE_ENV === 'production') {
  const faltando = ['IMAGEKIT_PRIVATE_KEY', 'IMAGEKIT_URL_ENDPOINT', 'CLIENT_URL'].filter((v) => !process.env[v]);
  if (faltando.length) {
    console.error(`❌ Em produção, configure: ${faltando.join(', ')}.`);
    console.error('   Sem ImageKit as fotos iriam para o disco do servidor e sumiriam na próxima atualização.');
    process.exit(1);
  }
}

const app = express();

/* --- IP verdadeiro da pessoa ---
   No Render a requisição passa por 3 intermediários antes de chegar no app (medido em
   produção em 14/09/2026): Cloudflare → intermediário público → intermediário interno.
   Cada um acrescenta um IP no fim do cabeçalho X-Forwarded-For, então o IP da pessoa é
   o 3º contando do fim. O que vier antes dele pode ter sido inventado por quem mandou a
   requisição e é ignorado. Sem isto, o limite de tentativas valeria para TODAS as
   usuárias juntas e o aceite do regulamento gravaria o IP do Render.
   Se o Render mudar a estrutura, ajuste PROXIES_CONFIAVEIS no painel (e confira em /api/meu-ip). */
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', Number(process.env.PROXIES_CONFIAVEIS || 3));
}

/* --- Cabeçalhos de segurança (valem para o site e para a API) --- */
app.disable('x-powered-by'); // não anuncia qual tecnologia o servidor usa
const emProducao = process.env.NODE_ENV === 'production';
app.use(helmet({
  // Em desenvolvimento o site e a API usam portas diferentes. A CSP é aplicada no domínio real.
  contentSecurityPolicy: emProducao ? {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
      formAction: ["'self'"],
      scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://ik.imagekit.io', 'https://res.cloudinary.com'],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", 'blob:'],
      workerSrc: ["'self'", 'blob:'],
      mediaSrc: ["'self'", 'blob:'],
      manifestSrc: ["'self'"],
      upgradeInsecureRequests: [],
    },
  } : false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  hsts: emProducao ? { maxAge: 15552000, includeSubDomains: true } : false,
  frameguard: { action: 'sameorigin' },
}));
app.use((req, res, next) => {
  res.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');
  next();
});

/* --- Liberacoes basicas --- */
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

/* --- Nenhum dado enviado pode ter campos que começam com "$" ---
   No MongoDB, "$" indica um comando (ex.: {"$ne": ""} quer dizer "qualquer valor").
   O app nunca envia isso; quem envia está tentando enganar uma busca. */
const temComando = (valor, fundo = 0) =>
  Boolean(valor) &&
  typeof valor === 'object' &&
  fundo < 20 &&
  Object.keys(valor).some((chave) => chave.startsWith('$') || temComando(valor[chave], fundo + 1));

app.use((req, res, next) => {
  if (temComando(req.body) || temComando(req.query)) {
    return res.status(400).json({ erro: 'Dados inválidos.' });
  }
  next();
});

/* --- Fotos guardadas na pasta local (modo desenvolvimento, sem ImageKit) --- */
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

/* --- Teste rápido para saber se a cozinha esta aberta --- */
app.get('/api/saude', (req, res) => {
  res.json({
    ok: true,
    app: 'Stokais',
    mensagem: 'API funcionando!',
    armazenamento: descricaoDoArmazenamento(),
    otimizacaoImagens: 'WebP 82% (produtos 1200x1200)',
    hora: new Date().toISOString(),
  });
});

/* --- Diagnóstico: devolve o IP que o servidor enxerga para QUEM abriu (e só isso).
   Serve para conferir, depois de publicar, que o limite de tentativas e o aceite do
   regulamento estão lendo o IP verdadeiro da pessoa, e não o do Render. --- */
app.get('/api/meu-ip', (req, res) => res.json({ ip: req.ip }));

/* --- Todas as rotas do app --- */
app.use('/api', rotas);

/* --- PRODUÇÃO: o mesmo servidor entrega o site (frontend/dist) ---
   Em desenvolvimento quem faz isso é o Vite (porta 5173).
   O catálogo recebe as meta tags aqui, porque o WhatsApp não roda JavaScript. */
const PASTA_SITE = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(path.join(PASTA_SITE, 'index.html'))) {
  const htmlBase = () => fs.readFileSync(path.join(PASTA_SITE, 'index.html'), 'utf8');

  app.get('/catalogo/:slug', async (req, res, next) => {
    try {
      const tags = await montarMetaTags(req.params.slug);
      res.set('Cache-Control', 'no-cache').type('html').send(inserirMetaTags(htmlBase(), tags));
    } catch (erro) {
      next(erro);
    }
  });

  // Arquivos de /assets têm nome novo a cada versão: podem ficar guardados no celular por 1 ano.
  app.use('/assets', express.static(path.join(PASTA_SITE, 'assets'), { maxAge: '365d', immutable: true }));
  app.use(express.static(PASTA_SITE, { index: false }));
  // Rotas do app (/produtos, /perfil...) recebem a página. Arquivos inexistentes (.js, .png) dão 404,
  // senão o navegador recebe HTML no lugar de um script e mostra erros confusos após atualizações.
  app.get(/^\/(?!api\/|uploads\/)(?!.*\.[a-z0-9]{1,8}$).*/i, (req, res) =>
    // A página em si nunca fica guardada: assim quem instalou o app recebe a versão nova.
    res.set('Cache-Control', 'no-cache').type('html').send(htmlBase())
  );
  console.log('🌐 Servindo o site a partir de frontend/dist');
}

/* --- Tratamento de erros (sempre por último) --- */
app.use(naoEncontrado);
app.use(tratarErros);

const PORTA = process.env.PORT || 5000;
const ROTULO_CADASTRO = {
  aberto: 'ABERTO para qualquer pessoa',
  convite: 'somente com código de convite',
  fechado: 'FECHADO (CODIGO_CONVITE não configurado)',
};

conectarBanco().then(() => {
  app.listen(PORTA, () => {
    console.log('');
    console.log('==================================================');
    console.log(`🚀 Stokais API rodando em http://localhost:${PORTA}`);
    console.log(`   Fotos: ${descricaoDoArmazenamento()}`);
    console.log(`   Cadastro: ${ROTULO_CADASTRO[situacaoCadastro()]}`);
    if (situacaoCadastro() === 'convite' && (process.env.CODIGO_CONVITE || '').trim().length < 8) {
      console.log('   ⚠️  CODIGO_CONVITE curto demais: use pelo menos 8 caracteres.');
    }
    console.log(`   Teste no navegador: http://localhost:${PORTA}/api/saude`);
    console.log('==================================================');
    console.log('');
  });
});
