import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';

import Layout from './components/Layout.jsx';
import RotaPrivada from './components/RotaPrivada.jsx';
import Carregando from './components/Carregando.jsx';
import RecursoDoPlano from './components/RecursoDoPlano.jsx';

// Entradas públicas leves ficam no pacote inicial (sem espera para o visitante).
import Landing from './pages/Landing.jsx';
import Entrar from './pages/Entrar.jsx';

// As demais telas carregam sob demanda (code splitting): cada uma vira um
// arquivo separado, tirando do pacote principal bibliotecas pesadas como a
// geração de PDF e o dashboard. Isso deixa o primeiro carregamento mais leve.
const Painel = lazy(() => import('./pages/Painel.jsx'));
const Analises = lazy(() => import('./pages/Analises.jsx'));
const Planos = lazy(() => import('./pages/Planos.jsx'));
const Produtos = lazy(() => import('./pages/Produtos.jsx'));
const Clientes = lazy(() => import('./pages/Clientes.jsx'));
const Cadastros = lazy(() => import('./pages/Cadastros.jsx'));
const Pedidos = lazy(() => import('./pages/Pedidos.jsx'));
const Vendas = lazy(() => import('./pages/Vendas.jsx'));
const Gastos = lazy(() => import('./pages/Gastos.jsx'));
const Financeiro = lazy(() => import('./pages/Financeiro.jsx'));
const Relatorios = lazy(() => import('./pages/Relatorios.jsx'));
const Comunidade = lazy(() => import('./pages/Comunidade.jsx'));
const Tutoriais = lazy(() => import('./pages/Tutoriais.jsx'));
const Catalogos = lazy(() => import('./pages/Catalogos.jsx'));
const Servicos = lazy(() => import('./pages/Servicos.jsx'));
const Parceiro = lazy(() => import('./pages/Parceiro.jsx'));
const Perfil = lazy(() => import('./pages/Perfil.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));
const CatalogoPublico = lazy(() => import('./pages/CatalogoPublico.jsx'));
const OrcamentoPublico = lazy(() => import('./pages/OrcamentoPublico.jsx'));
const TermosUso = lazy(() => import('./pages/Legal.jsx').then((m) => ({ default: m.TermosUso })));
const PoliticaPrivacidade = lazy(() => import('./pages/Legal.jsx').then((m) => ({ default: m.PoliticaPrivacidade })));
const UsoAceitavel = lazy(() => import('./pages/Legal.jsx').then((m) => ({ default: m.UsoAceitavel })));
const PlanosReembolso = lazy(() => import('./pages/Legal.jsx').then((m) => ({ default: m.PlanosReembolso })));

/**
 * A porta de entrada do endereço "/".
 * - Visitante (sem login): vê a página de apresentação do Stokais.
 * - Quem já está logado: vai direto para o painel.
 */
function Inicio() {
  const { usuario, carregando } = useAuth();

  // O AuthContext confere o cookie seguro antes de decidir entre o painel e a apresentação.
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
        <Suspense fallback={<Carregando texto="Carregando..." />}>
          <Routes>
            {/* --- Públicas --- */}
            <Route path="/" element={<Inicio />} />
            <Route path="/entrar" element={<Entrar />} />
            <Route path="/catalogo/:slug" element={<CatalogoPublico />} />
            <Route path="/orcamento/:token" element={<OrcamentoPublico />} />
            <Route path="/termos" element={<TermosUso />} />
            <Route path="/privacidade" element={<PoliticaPrivacidade />} />
            <Route path="/uso-aceitavel" element={<UsoAceitavel />} />
            <Route path="/planos-e-reembolso" element={<PlanosReembolso />} />

            {/* --- Privadas --- */}
            <Route
              element={
                <RotaPrivada>
                  <Layout />
                </RotaPrivada>
              }
            >
              <Route path="/painel" element={<Painel />} />
              <Route path="/analises" element={<RecursoDoPlano recurso="analises"><Analises /></RecursoDoPlano>} />
              <Route path="/produtos" element={<Produtos />} />
              <Route path="/planos" element={<Planos />} />
              <Route path="/clientes" element={<RecursoDoPlano recurso="organizacao"><Clientes /></RecursoDoPlano>} />
              <Route path="/cadastros" element={<Navigate to="/categorias" replace />} />
              <Route path="/categorias" element={<Cadastros tipo="categorias" />} />
              <Route path="/fornecedores" element={<Cadastros tipo="fornecedores" />} />
              <Route path="/canais" element={<Cadastros tipo="canais" />} />
              <Route path="/formas-pagamento" element={<Cadastros tipo="pagamentos" />} />
              <Route path="/pedidos" element={<RecursoDoPlano recurso="catalogo"><Pedidos /></RecursoDoPlano>} />
              <Route path="/servicos" element={<RecursoDoPlano recurso="servicos"><Servicos /></RecursoDoPlano>} />
              <Route path="/vendas" element={<Vendas />} />
              <Route path="/gastos" element={<RecursoDoPlano recurso="organizacao"><Gastos /></RecursoDoPlano>} />
              <Route path="/financeiro" element={<RecursoDoPlano recurso="analises"><Financeiro /></RecursoDoPlano>} />
              <Route path="/relatorios" element={<RecursoDoPlano recurso="analises"><Relatorios /></RecursoDoPlano>} />
              <Route path="/comunidade" element={<Comunidade />} />
              <Route path="/tutoriais" element={<Tutoriais />} />
              <Route path="/catalogos" element={<RecursoDoPlano recurso="catalogo"><Catalogos /></RecursoDoPlano>} />
              <Route path="/parceiro" element={<RecursoDoPlano recurso="parceiro"><Parceiro /></RecursoDoPlano>} />
              <Route path="/perfil" element={<Perfil />} />
              <Route path="/admin" element={<Admin />} />
            </Route>

            {/* Qualquer endereço desconhecido volta para o inicio. */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
