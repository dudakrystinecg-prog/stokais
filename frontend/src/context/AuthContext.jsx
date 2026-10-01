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
    const token = localStorage.getItem('token');
    if (!token) return null;
    const { data } = await api.get('/auth/eu');
    setUsuario(data.usuario);
    return data.usuario;
  }, []);

  /* Ao abrir o app, verifica se já existe um crachá guardado no navegador. */
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setCarregando(false);
      return;
    }

    recarregarUsuario()
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setCarregando(false));
  }, [recarregarUsuario]);

  /* Atualiza plano e permissões quando a pessoa volta ao app após uma alteração do admin. */
  useEffect(() => {
    const atualizarAoVoltar = () => {
      if (document.visibilityState === 'visible' && localStorage.getItem('token')) {
        recarregarUsuario().catch(() => {});
      }
    };
    window.addEventListener('focus', atualizarAoVoltar);
    document.addEventListener('visibilitychange', atualizarAoVoltar);
    return () => {
      window.removeEventListener('focus', atualizarAoVoltar);
      document.removeEventListener('visibilitychange', atualizarAoVoltar);
    };
  }, [recarregarUsuario]);

  const entrar = useCallback(async (email, senha) => {
    const { data } = await api.post('/auth/login', { email, senha });
    localStorage.setItem('token', data.token);
    setUsuario(data.usuario);
    return data.usuario;
  }, []);

  const cadastrar = useCallback(async (dados) => {
    const { data } = await api.post('/auth/cadastrar', dados);
    localStorage.setItem('token', data.token);
    setUsuario(data.usuario);
    return data.usuario;
  }, []);

  const sair = useCallback(() => {
    localStorage.removeItem('token');
    setUsuario(null);
  }, []);

  /* Usado depois de editar o perfil da loja. */
  const atualizarUsuario = useCallback((novosDados) => {
    setUsuario(novosDados);
  }, []);

  return (
    <AuthContext.Provider
      value={{ usuario, carregando, entrar, cadastrar, sair, atualizarUsuario, recarregarUsuario }}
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
