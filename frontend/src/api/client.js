import axios from 'axios';

/**
 * Endereço da API.
 * - Desenvolvimento: a API roda separada, em localhost:5000.
 * - Produção: site e API ficam no MESMO endereço (ex.: stokais.com.br),
 *   então usamos caminhos relativos. Funciona no endereço provisório
 *   do Render e no domínio próprio sem precisar recompilar.
 * VITE_API_URL, se definida, sempre tem prioridade.
 */
export const API_URL = (
  import.meta.env.VITE_API_URL ?? (import.meta.env.PROD ? '' : 'http://localhost:5000')
).replace(/\/+$/, '');

/**
 * O "entregador" que leva e traz informações entre o app e a cozinha (backend).
 */
export const api = axios.create({
  baseURL: `${API_URL}/api`,
  withCredentials: true,
});

/* Se a sessão expirar (401), desloga automaticamente. */
api.interceptors.response.use(
  (resposta) => resposta,
  (erro) => {
    const rotaDeLogin = erro.config?.url?.includes('/auth/login');
    const verificacaoDeSessao = erro.config?.url?.includes('/auth/eu');
    if (erro.response?.status === 401 && !rotaDeLogin && !verificacaoDeSessao) {
      localStorage.removeItem('token');
      if (!window.location.pathname.startsWith('/catalogo')) {
        window.location.href = '/entrar';
      }
    }
    if (erro.response?.status === 402 && !window.location.pathname.startsWith('/planos')) {
      window.location.href = '/planos?renovar=1';
    }
    return Promise.reject(erro);
  }
);

/** Transforma o erro técnico do servidor em um texto legível. */
export const lerErro = (erro) =>
  erro?.response?.data?.erro || erro?.message || 'Algo deu errado. Tente novamente.';

/** Monta o endereço completo de uma foto guardada no servidor. */
export const urlImagem = (caminho) => {
  if (!caminho) return '';
  const texto = String(caminho).trim();
  // Uma unica barra e caminho interno; "//site-malicioso" seria URL externa.
  if (/^\/(?!\/)/.test(texto)) return `${API_URL}${texto}`;
  try {
    const url = new URL(texto);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
};

/** Formata número como dinheiro brasileiro: 19.9 -> "R$ 19,90" */
export const dinheiro = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    Number(valor) || 0
  );
