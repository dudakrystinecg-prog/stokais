import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api/client.js';

/**
 * "MEMORIA COMPARTILHADA" do login.
 * Qualquer tela do app consegue saber quem esta logado usando useAuth().
 */
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(true);

  const recarregarUsuario = useCallback(async () => {
    // Migração: uma sessão antiga em localStorage é usada uma única vez.
    // O backend responde criando o cookie HttpOnly e o token antigo é apagado.
    const tokenAntigo = localStorage.getItem('token');
    try {
      const { data } = await api.get('/auth/eu', tokenAntigo
        ? { headers: { Authorization: `Bearer ${tokenAntigo}` } }
        : undefined);
      setUsuario(data.usuario);
      return data.usuario;
    } finally {
      localStorage.removeItem('token');
    }
  }, []);

  /* Ao abrir o app, verifica se já existe um crachá guardado no navegador. */
  useEffect(() => {
    recarregarUsuario()
      .catch(() => setUsuario(null))
      .finally(() => setCarregando(false));
  }, [recarregarUsuario]);

  /* Atualiza plano e permissões quando a pessoa volta ao app após uma alteração do admin. */
  useEffect(() => {
    const atualizarAoVoltar = () => {
      if (document.visibilityState === 'visible' && usuario) {
        recarregarUsuario().catch(() => {});
      }
    };
    window.addEventListener('focus', atualizarAoVoltar);
    document.addEventListener('visibilitychange', atualizarAoVoltar);
    return () => {
      window.removeEventListener('focus', atualizarAoVoltar);
      document.removeEventListener('visibilitychange', atualizarAoVoltar);
    };
  }, [recarregarUsuario, usuario]);

  const entrar = useCallback(async (email, senha) => {
    const { data } = await api.post('/auth/login', { email, senha });
    if (data.requer2FA) return data;
    setUsuario(data.usuario);
    return { usuario: data.usuario };
  }, []);

  const confirmar2FA = useCallback(async (desafio, codigo) => {
    const { data } = await api.post('/auth/2fa/login', { desafio, codigo });
    setUsuario(data.usuario);
    return data.usuario;
  }, []);

  const cadastrar = useCallback(async (dados) => {
    const { data } = await api.post('/auth/cadastrar', dados);
    setUsuario(data.usuario);
    return data.usuario;
  }, []);

  const sair = useCallback(() => {
    localStorage.removeItem('token');
    setUsuario(null);
    api.post('/auth/logout').catch(() => {});
  }, []);

  /* Usado depois de editar o perfil da loja. */
  const atualizarUsuario = useCallback((novosDados) => {
    setUsuario(novosDados);
  }, []);

  return (
    <AuthContext.Provider
      value={{ usuario, carregando, entrar, confirmar2FA, cadastrar, sair, atualizarUsuario, recarregarUsuario }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
};
