import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';

import Layout from './components/Layout.jsx';
import RotaPrivada from './components/RotaPrivada.jsx';
import Carregando from './components/Carregando.jsx';

import Landing from './pages/Landing.jsx';
import Entrar from './pages/Entrar.jsx';
import Painel from './pages/Painel.jsx';
import Analises from './pages/Analises.jsx';
import Planos from './pages/Planos.jsx';
import Produtos from './pages/Produtos.jsx';
import Clientes from './pages/Clientes.jsx';
import Cadastros from './pages/Cadastros.jsx';
import Pedidos from './pages/Pedidos.jsx';
import Vendas from './pages/Vendas.jsx';
import Gastos from './pages/Gastos.jsx';
import Financeiro from './pages/Financeiro.jsx';
import Relatorios from './pages/Relatorios.jsx';
import Galeria from './pages/Galeria.jsx';
import Comunidade from './pages/Comunidade.jsx';
import Parceiro from './pages/Parceiro.jsx';
import Perfil from './pages/Perfil.jsx';
import Admin from './pages/Admin.jsx';
import CatalogoPublico from './pages/CatalogoPublico.jsx';

/**
 * A porta de entrada do endereço "/".
 * - Visitante (sem login): vê a página de apresentação do Stokais.
 * - Quem já está logado: vai direto para o painel.
 */
function Inicio() {
  const { usuario, carregando } = useAuth();

  // Sem crachá guardado, o AuthContext responde na hora — o visitante não espera.
  if (carregando) return <Carregando texto="Carregando..." />;
  return usuario ? <Navigate to="/painel" replace /> : <Landing />;
}

/**
 * O "mapa" do app: cada endereço leva a uma tela.
 * - /, /entrar e /catalogo/:slug são públicos
 * - o resto exige login (fica dentro de <RotaPrivada>)
 */
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* --- Públicas --- */}
          <Route path="/" element={<Inicio />} />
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
            <Route path="/painel" element={<Painel />} />
            <Route path="/analises" element={<Analises />} />
            <Route path="/produtos" element={<Produtos />} />
            <Route path="/planos" element={<Planos />} />
            <Route path="/clientes" element={<Clientes />} />
            <Route path="/cadastros" element={<Cadastros />} />
            <Route path="/pedidos" element={<Pedidos />} />
            <Route path="/vendas" element={<Vendas />} />
            <Route path="/gastos" element={<Gastos />} />
            <Route path="/financeiro" element={<Financeiro />} />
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
