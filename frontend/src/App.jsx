import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';

import Layout from './components/Layout.jsx';
import RotaPrivada from './components/RotaPrivada.jsx';

import Entrar from './pages/Entrar.jsx';
import Painel from './pages/Painel.jsx';
import Produtos from './pages/Produtos.jsx';
import Clientes from './pages/Clientes.jsx';
import Gastos from './pages/Gastos.jsx';
import Relatorios from './pages/Relatorios.jsx';
import Galeria from './pages/Galeria.jsx';
import Comunidade from './pages/Comunidade.jsx';
import Parceiro from './pages/Parceiro.jsx';
import Perfil from './pages/Perfil.jsx';
import Admin from './pages/Admin.jsx';
import CatalogoPublico from './pages/CatalogoPublico.jsx';

/**
 * O "mapa" do app: cada endereço leva a uma tela.
 * - /entrar e /catalogo/:slug são públicos
 * - o resto exige login (fica dentro de <RotaPrivada>)
 */
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* --- Públicas --- */}
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/catalogo/:slug" element={<CatalogoPublico />} />

          {/* --- Privadas --- */}
          <Route
            element={
              <RotaPrivada>
                <Layout />
              </RotaPrivada>
            }
          >
            <Route path="/" element={<Painel />} />
            <Route path="/produtos" element={<Produtos />} />
            <Route path="/clientes" element={<Clientes />} />
            <Route path="/gastos" element={<Gastos />} />
            <Route path="/relatorios" element={<Relatorios />} />
            <Route path="/galeria" element={<Galeria />} />
            <Route path="/comunidade" element={<Comunidade />} />
            <Route path="/parceiro" element={<Parceiro />} />
            <Route path="/perfil" element={<Perfil />} />
            <Route path="/admin" element={<Admin />} />
          </Route>

          {/* Qualquer endereço desconhecido volta para o inicio. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
