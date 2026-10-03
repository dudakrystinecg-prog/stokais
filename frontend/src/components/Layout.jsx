import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { rotuloMes, mesAtual, diaDoMes } from '../utils/datas.js';
import Icone from './Icone.jsx';
import Logo, { MarcaStokais } from './Logo.jsx';

/**
 * Menu do app.
 * - PRINCIPAIS: ficam sempre visíveis (barra de baixo no celular; topo da lateral no PC).
 * - GRUPOS: no PC aparecem organizados na lateral; no celular, dentro de "Mais".
 * "texto" = nome completo (PC); "curto" = versão que cabe na barra do celular.
 */
const PRINCIPAIS = [
  { para: '/painel', icone: 'painel', texto: 'Início', curto: 'Início', fim: true },
  { para: '/vendas', icone: 'carrinho', texto: 'Vendas', curto: 'Vendas' },
  { para: '/produtos', icone: 'caixa', texto: 'Produtos', curto: 'Produtos' },
  { para: '/analises', icone: 'grafico', texto: 'Análises', curto: 'Análises' },
];

const GRUPOS = [
  {
    id: 'operacao',
    titulo: 'Operação',
    itens: [
      { para: '/pedidos', icone: 'documento', texto: 'Pedidos' },
      { para: '/servicos', icone: 'ajustes', texto: 'Serviços e orçamentos' },
      { para: '/categorias', icone: 'etiqueta', texto: 'Categorias' },
      { para: '/canais', icone: 'compartilhar', texto: 'Canais de venda' },
      { para: '/formas-pagamento', icone: 'dinheiro', texto: 'Formas de pagamento' },
    ],
  },
  {
    id: 'financeiro',
    titulo: 'Financeiro e dados',
    itens: [
      { para: '/financeiro', icone: 'dinheiro', texto: 'Fluxo de caixa' },
      { para: '/gastos', icone: 'gasto', texto: 'Gastos' },
      { para: '/relatorios', icone: 'grafico', texto: 'Relatórios' },
    ],
  },
  {
    id: 'marketing',
    titulo: 'Catálogo e marketing',
    itens: [
      { para: '/catalogos', icone: 'loja', texto: 'Catálogos' },
      { para: '/comunidade', icone: 'grupos', texto: 'Comunidade' },
      { para: '/tutoriais', icone: 'documento', texto: 'Tutoriais' },
      { para: '/parceiro', icone: 'parceiro', texto: 'Indique e ganhe' },
    ],
  },
  {
    id: 'conta',
    titulo: 'Cadastros e conta',
    itens: [
      { para: '/fornecedores', icone: 'loja', texto: 'Fornecedores' },
      { para: '/clientes', icone: 'cliente', texto: 'Clientes' },
      { para: '/perfil', icone: 'ajustes', texto: 'Minha loja' },
      { para: '/planos', icone: 'raio', texto: 'Planos' },
      { para: '/termos', icone: 'documento', texto: 'Termos e privacidade' },
    ],
  },
];

/**
 * A "moldura" do app: menu + área de conteúdo.
 * No celular o menu fica embaixo; no computador, na lateral.
 */
export default function Layout() {
  const { usuario, sair } = useAuth();
  const local = useLocation();
  const [maisAberto, setMaisAberto] = useState(false);
  const [deslocamentoMais, setDeslocamentoMais] = useState(0);
  const [arrastandoMais, setArrastandoMais] = useState(false);
  const arrastoMais = useRef({ inicioY: null, deslocamento: 0 });

  const agora = mesAtual();
  const mesPorExtenso = rotuloMes(agora.ano, agora.mes);

  const grupos = useMemo(() => usuario?.isAdmin
    ? [...GRUPOS, {
      id: 'administracao',
      titulo: 'Administração',
      itens: [{ para: '/admin', icone: 'ajustes', texto: 'Painel administrativo' }],
    }]
    : GRUPOS, [usuario?.isAdmin]);

  const secundarios = grupos.flatMap((grupo) => grupo.itens);

  // "Mais" fica destacado quando você está numa das telas secundárias.
  const emSecundaria = secundarios.some((s) => local.pathname.startsWith(s.para));

  const linkClasse = ({ isActive }) => `menu-item ${isActive ? 'ativo' : ''}`;

  useEffect(() => { setMaisAberto(false); }, [local.pathname]);

  useEffect(() => {
    if (!maisAberto) return undefined;
    const fecharComEscape = (evento) => {
      if (evento.key === 'Escape') setMaisAberto(false);
    };
    document.addEventListener('keydown', fecharComEscape);
    return () => document.removeEventListener('keydown', fecharComEscape);
  }, [maisAberto]);

  const iniciarArrastoMais = (evento) => {
    if (!evento.isPrimary) return;
    arrastoMais.current = { inicioY: evento.clientY, deslocamento: 0 };
    setArrastandoMais(true);
    evento.currentTarget.setPointerCapture?.(evento.pointerId);
  };

  const moverArrastoMais = (evento) => {
    if (arrastoMais.current.inicioY === null) return;
    const distancia = Math.max(0, evento.clientY - arrastoMais.current.inicioY);
    const limitada = Math.min(distancia, 360);
    arrastoMais.current.deslocamento = limitada;
    setDeslocamentoMais(limitada);
  };

  const terminarArrastoMais = (deveConsiderarFechamento = true) => {
    const deveFechar = deveConsiderarFechamento && arrastoMais.current.deslocamento >= 90;
    arrastoMais.current = { inicioY: null, deslocamento: 0 };
    setArrastandoMais(false);
    setDeslocamentoMais(0);
    if (deveFechar) setMaisAberto(false);
  };

  return (
    <div className={`app ${local.pathname === '/painel' ? 'pagina-inicio' : ''}`}>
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
          {grupos.map((grupo) => (
            <section className="menu-grupo" key={grupo.id} aria-label={grupo.titulo}>
              <p className="menu-grupo-titulo">{grupo.titulo}</p>
              {grupo.itens.map((item) => (
                <NavLink key={item.para} to={item.para} className={linkClasse}>
                  <Icone nome={item.icone} />
                  <span className="rotulo-longo">{item.texto}</span>
                </NavLink>
              ))}
            </section>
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
          <div className="links-legais-compactos">
            <Link to="/termos">Termos</Link>
            <Link to="/privacidade">Privacidade</Link>
          </div>
        </div>
      </nav>

      {/* Folha "Mais" - abre de baixo no celular */}
      {maisAberto && (
        <div className="mais-fundo" onClick={() => setMaisAberto(false)}>
          <div
            className={`mais-folha ${arrastandoMais ? 'arrastando' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label="Mais opções"
            onClick={(e) => e.stopPropagation()}
            style={{ transform: `translateY(${deslocamentoMais}px)` }}
          >
            <div
              className="mais-arraste"
              onPointerDown={iniciarArrastoMais}
              onPointerMove={moverArrastoMais}
              onPointerUp={() => terminarArrastoMais(true)}
              onPointerCancel={() => terminarArrastoMais(false)}
            >
              <div className="mais-alca" />
              <div className="mais-cabecalho">
                <div><strong>Mais opções</strong><small>Encontre todas as áreas do Stokais</small></div>
                <button className="btn btn-fantasma btn-icone" onClick={() => setMaisAberto(false)} aria-label="Fechar menu"><Icone nome="fechar" /></button>
              </div>
            </div>
            <div className="mais-lista">
              {grupos.map((grupo) => (
                <section className="mais-grupo" key={grupo.id} aria-label={grupo.titulo}>
                  <p className="mais-grupo-titulo">{grupo.titulo}</p>
                  <div className="mais-grupo-grade">
                    {grupo.itens.map((item) => (
                      <NavLink
                        key={item.para}
                        to={item.para}
                        className={({ isActive }) => `mais-item ${isActive ? 'ativo' : ''}`}
                      >
                        <span className="mais-item-icone"><Icone nome={item.icone} /></span>
                        <span>{item.texto}</span>
                      </NavLink>
                    ))}
                  </div>
                </section>
              ))}
              <button className="mais-item" onClick={sair}>
                <span className="mais-item-icone"><Icone nome="sair" /></span>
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
