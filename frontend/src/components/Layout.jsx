import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { rotuloMes, mesAtual, diaDoMes } from '../utils/datas.js';
import Icone from './Icone.jsx';
import Logo, { MarcaStokais } from './Logo.jsx';

/**
 * Menu do app.
 * - PRINCIPAIS: ficam sempre visíveis (barra de baixo no celular; topo da lateral no PC).
 * - SECUNDARIOS: no PC aparecem logo abaixo; no celular ficam dentro do botão "Mais".
 * "texto" = nome completo (PC); "curto" = versão que cabe na barra do celular.
 */
const PRINCIPAIS = [
  { para: '/painel', icone: 'painel', texto: 'Início', curto: 'Início', fim: true },
  { para: '/vendas', icone: 'carrinho', texto: 'Vendas', curto: 'Vendas' },
  { para: '/produtos', icone: 'caixa', texto: 'Produtos', curto: 'Produtos' },
  { para: '/analises', icone: 'grafico', texto: 'Análises', curto: 'Análises' },
];

const SECUNDARIOS = [
  { para: '/perfil', icone: 'loja', texto: 'Minha loja', curto: 'Loja' },
  { para: '/cadastros', icone: 'ajustes', texto: 'Cadastros', curto: 'Cadastros' },
  { para: '/pedidos', icone: 'documento', texto: 'Pedidos', curto: 'Pedidos' },
  { para: '/clientes', icone: 'cliente', texto: 'Clientes', curto: 'Clientes' },
  { para: '/relatorios', icone: 'grafico', texto: 'Relatórios', curto: 'Relatórios' },
  { para: '/gastos', icone: 'gasto', texto: 'Gastos', curto: 'Gastos' },
  { para: '/financeiro', icone: 'dinheiro', texto: 'Financeiro', curto: 'Caixa' },
  { para: '/galeria', icone: 'imagem', texto: 'Galeria', curto: 'Galeria' },
  { para: '/comunidade', icone: 'grupos', texto: 'Comunidade', curto: 'Grupos' },
  { para: '/parceiro', icone: 'parceiro', texto: 'Parceiro', curto: 'Parceiro' },
  { para: '/planos', icone: 'raio', texto: 'Planos', curto: 'Planos' },
];

/**
 * A "moldura" do app: menu + área de conteúdo.
 * No celular o menu fica embaixo; no computador, na lateral.
 */
export default function Layout() {
  const { usuario, sair } = useAuth();
  const local = useLocation();
  const [maisAberto, setMaisAberto] = useState(false);

  const agora = mesAtual();
  const mesPorExtenso = rotuloMes(agora.ano, agora.mes);

  const secundarios = usuario?.isAdmin
    ? [...SECUNDARIOS, { para: '/admin', icone: 'ajustes', texto: 'Administração', curto: 'Admin' }]
    : SECUNDARIOS;

  // "Mais" fica destacado quando você está numa das telas secundárias.
  const emSecundaria = secundarios.some((s) => local.pathname.startsWith(s.para));

  const linkClasse = ({ isActive }) => `menu-item ${isActive ? 'ativo' : ''}`;

  return (
    <div className="app">
      {/* Barra de cima - aparece somente no celular */}
      <header className="barra-topo">
        <div className="marca-nome">
          <MarcaStokais />
          <div className="marca-texto">
            <span>{usuario?.loja?.nome || 'Stokais'}</span>
            <small className="mes-corrente">
              {mesPorExtenso} · dia {diaDoMes()}
            </small>
          </div>
        </div>
        <button className="btn btn-fantasma btn-pequeno" onClick={sair} aria-label="Sair da conta">
          <Icone nome="sair" />
        </button>
      </header>

      <nav className="menu">
        <div className="menu-logo">
          <Logo />
          <div className="menu-periodo">
            <Icone nome="calendario" />
            <span>
              <strong>{mesPorExtenso}</strong>
              <small>Hoje, dia {diaDoMes()}</small>
            </span>
          </div>
        </div>

        {/* Principais: barra do celular + topo da lateral no PC */}
        {PRINCIPAIS.map((item) => (
          <NavLink key={item.para} to={item.para} end={item.fim} className={linkClasse}>
            <Icone nome={item.icone} />
            <span className="rotulo-longo">{item.texto}</span>
            <span className="rotulo-curto">{item.curto}</span>
          </NavLink>
        ))}

        {/* Botão "Mais" - só no celular */}
        <button
          className={`menu-item menu-mais-botao ${emSecundaria ? 'ativo' : ''}`}
          onClick={() => setMaisAberto(true)}
          aria-label="Mais opções"
        >
          <Icone nome="mais_menu" />
          <span className="rotulo-curto">Mais</span>
        </button>

        {/* Secundários: no PC aparecem aqui; no celular ficam escondidos (vão para o "Mais") */}
        <div className="menu-secundarios">
          {secundarios.map((item) => (
            <NavLink key={item.para} to={item.para} className={linkClasse}>
              <Icone nome={item.icone} />
              <span className="rotulo-longo">{item.texto}</span>
              <span className="rotulo-curto">{item.curto}</span>
            </NavLink>
          ))}
        </div>

        <div className="menu-rodape">
          <div className="menu-usuario">
            <strong>{usuario?.loja?.nome || usuario?.nome}</strong>
            <small>{usuario?.email}</small>
          </div>
          <button className="btn btn-fantasma btn-bloco" onClick={sair} style={{ justifyContent: 'flex-start' }}>
            <Icone nome="sair" />
            Sair da conta
          </button>
        </div>
      </nav>

      {/* Folha "Mais" - abre de baixo no celular */}
      {maisAberto && (
        <div className="mais-fundo" onClick={() => setMaisAberto(false)}>
          <div className="mais-folha" onClick={(e) => e.stopPropagation()}>
            <div className="mais-alca" />
            <div className="mais-lista">
              {secundarios.map((item) => (
                <NavLink
                  key={item.para}
                  to={item.para}
                  className={({ isActive }) => `mais-item ${isActive ? 'ativo' : ''}`}
                  onClick={() => setMaisAberto(false)}
                >
                  <Icone nome={item.icone} />
                  <span>{item.texto}</span>
                </NavLink>
              ))}
              <button className="mais-item" onClick={sair}>
                <Icone nome="sair" />
                <span>Sair da conta</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="conteudo">
        <Outlet />
      </main>
    </div>
  );
}
