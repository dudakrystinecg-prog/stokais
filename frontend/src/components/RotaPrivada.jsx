import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Carregando from './Carregando.jsx';

/** So deixa ver a tela quem estiver logado. */
export default function RotaPrivada({ children }) {
  const { usuario, carregando } = useAuth();
  const local = useLocation();

  if (carregando) return <Carregando texto="Verificando seu acesso..." />;
  if (!usuario) return <Navigate to="/entrar" state={{ de: local.pathname }} replace />;

  return children;
}
