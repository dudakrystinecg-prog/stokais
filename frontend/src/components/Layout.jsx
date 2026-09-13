import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { rotuloMes, mesAtual, diaDoMes } from '../utils/datas.js';
import Icone from './Icone.jsx';
import Logo, { MarcaStokais } from './Logo.jsx';

/**
 * "texto" e o nome completo, usado no menu lateral do computador.
 * "curto" e a versão que cabe na barra de baixo do celular.
 */
const ITENS_MENU = [
  { para: '/', icone: 'painel', texto: 'Painel', curto: 'Painel', fim: true },
  { para: '/produtos', icone: 'caixa', texto: 'Produtos', curto: 'Produtos' },
  { para: '/clientes', icone: 'cliente', texto: 'Clientes', curto: 'Clientes' },
  { para: '/galeria', icone: 'imagem', texto: 'Galeria', curto: 'Galeria' },
  { para: '/comunidade', icone: 'grupos', texto: 'Comunidade', curto: 'Grupos' },
  { para: '/perfil', icone: 'loja', texto: 'Minha loja', curto: 'Loja' },
];

/**
 * A "moldura" do app: menu + area de conteúdo.
 * No celular o menu fica embaixo; no computador, na lateral.
 */
export default function Layout() {
  const { usuario, sair } = useAuth();
  const agora = mesAtual();
  const mesPorExtenso = rotuloMes(agora.ano, agora.mes);

  const itens = usuario?.isAdmin
    ? [...ITENS_MENU, { para: '/admin', icone: 'ajustes', texto: 'Administração', curto: 'Admin' }]
    : ITENS_MENU;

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

        {itens.map((item) => (
          <NavLink
            key={item.para}
            to={item.para}
            end={item.fim}
            className={({ isActive }) => `menu-item ${isActive ? 'ativo' : ''}`}
          >
            <Icone nome={item.icone} />
            <span className="rotulo-longo">{item.texto}</span>
            <span className="rotulo-curto">{item.curto}</span>
          </NavLink>
        ))}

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

      <main className="conteudo">
        <Outlet />
      </main>
    </div>
  );
}
