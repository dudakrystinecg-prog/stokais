import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import { fileURLToPath } from 'url';

const INDEX_HTML = fileURLToPath(new URL('./index.html', import.meta.url));

/**
 * META TAGS DO CATÁLOGO EM DESENVOLVIMENTO
 *
 * O WhatsApp não executa JavaScript: ele lê o HTML cru.
 * Quando alguém abre /catalogo/<loja>, este plugin pede à API as meta tags
 * (nome da loja, descrição, foto) e as coloca no HTML antes de entregar.
 * Em produção, o backend faz a mesma coisa (backend/src/server.js).
 */
function metaTagsDoCatalogo(urlApi) {
  return {
    name: 'stokais-meta-catalogo',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const achou = req.method === 'GET' && req.url.match(/^\/catalogo\/([a-z0-9-]+)\/?(?:\?.*)?$/i);
        if (!achou) return next();

        try {
          let html = await server.transformIndexHtml(req.url, fs.readFileSync(INDEX_HTML, 'utf8'));
          const resposta = await fetch(`${urlApi}/api/publico/catalogo/${achou[1]}/meta`);
          if (resposta.ok) {
            const tags = await resposta.text();
            html = html.replace(
              /<!-- meta:inicio[\s\S]*?<!-- meta:fim -->/,
              () => `<!-- meta:inicio -->\n    ${tags}\n    <!-- meta:fim -->`
            );
          }
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        } catch {
          next(); // API fora do ar: entrega a página normal, sem prévia
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const urlApi = (env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

  return {
    plugins: [react(), metaTagsDoCatalogo(urlApi)],
    server: {
      port: 5173,
      open: true,
    },
  };
});
