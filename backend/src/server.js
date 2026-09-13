import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { conectarBanco } from './config/db.js';
import { montarMetaTags, inserirMetaTags } from './utils/metaCatalogo.js';
import { descricaoDoArmazenamento } from './utils/armazenamento.js';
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
  const faltando = ['CLOUDINARY_URL', 'CLIENT_URL'].filter((v) => !process.env[v]);
  if (faltando.length) {
    console.error(`❌ Em produção, configure: ${faltando.join(', ')}.`);
    console.error('   Sem CLOUDINARY_URL as fotos iriam para o disco do servidor e sumiriam na próxima atualização.');
    process.exit(1);
  }
}

const app = express();

/* --- Liberacoes basicas --- */
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

/* --- Fotos guardadas na pasta local (modo desenvolvimento, sem Cloudinary) --- */
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

/* --- Teste rápido para saber se a cozinha esta aberta --- */
app.get('/api/saude', (req, res) => {
  res.json({ ok: true, app: 'Stokais', mensagem: 'API funcionando!', hora: new Date().toISOString() });
});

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
      res.type('html').send(inserirMetaTags(htmlBase(), tags));
    } catch (erro) {
      next(erro);
    }
  });

  app.use(express.static(PASTA_SITE, { index: false }));
  // Rotas do app (/produtos, /perfil...) recebem a página. Arquivos inexistentes (.js, .png) dão 404,
  // senão o navegador recebe HTML no lugar de um script e mostra erros confusos após atualizações.
  app.get(/^\/(?!api\/|uploads\/)(?!.*\.[a-z0-9]{1,8}$).*/i, (req, res) => res.type('html').send(htmlBase()));
  console.log('🌐 Servindo o site a partir de frontend/dist');
}

/* --- Tratamento de erros (sempre por último) --- */
app.use(naoEncontrado);
app.use(tratarErros);

const PORTA = process.env.PORT || 5000;

conectarBanco().then(() => {
  app.listen(PORTA, () => {
    console.log('');
    console.log('==================================================');
    console.log(`🚀 Stokais API rodando em http://localhost:${PORTA}`);
    console.log(`   Fotos: ${descricaoDoArmazenamento()}`);
    console.log(`   Teste no navegador: http://localhost:${PORTA}/api/saude`);
    console.log('==================================================');
    console.log('');
  });
});
