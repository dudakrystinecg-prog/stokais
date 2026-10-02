import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../components/Icone.jsx';
import Logo, { MarcaStokais } from '../components/Logo.jsx';
import { PLANOS, COMPARACAO, PERGUNTAS, TESTE_DIAS, precoTexto } from '../utils/planos.js';

/* ==========================================================
   PÁGINA PÚBLICA DO STOKAIS (a "vitrine" do site)
   ----------------------------------------------------------
   É a primeira coisa que a pessoa vê em stokais.com.br.

   A ordem das seções é proposital: primeiro a DOR (ela precisa
   se reconhecer), só depois os recursos.

   Preços e recursos dos planos: edite em src/utils/planos.js
   Depoimentos: edite a lista DEPOIMENTOS logo abaixo.
   ========================================================== */

/* ----------------------------------------------------------
   DEPOIMENTOS — ESPAÇO RESERVADO
   Enquanto esta lista estiver vazia, a página mostra um aviso
   discreto no lugar. Para publicar, é só preencher assim:

   { texto: 'Em dois meses parei de anotar no caderno.',
     nome: 'Juliana M.', negocio: 'Revende roupas · Goiânia' }
   ---------------------------------------------------------- */
const DEPOIMENTOS = [];

/* As linhas do caderno do hero (a anotação que não fecha a conta). */
const CADERNO = [
  { dia: '04', item: 'blusa rosa', valor: '60,00' },
  { dia: '09', item: 'kit batom', valor: '45,00' },
  { dia: '15', item: 'calça jeans', valor: '120,00' },
  { dia: '22', item: 'perfume', valor: '89,90' },
];

/* A dor, na voz dela. Cada frase é uma linha de caderno sem resposta. */
const DORES = [
  'Anoto tudo no caderno, mas nunca sei quanto sobrou.',
  'Vendi bastante esse mês… só não sei se lucrei.',
  'Esqueci quanto eu paguei nesse produto.',
  'O estoque do papel nunca bate com o da caixa.',
  'O pedido da cliente se perdeu no meio da conversa.',
  'Misturei o dinheiro das vendas com o dinheiro de casa.',
];

const RECURSOS = [
  {
    icone: 'dinheiro',
    titulo: 'Lucro sem você calcular',
    texto: 'Cadastre quanto pagou e por quanto vendeu. O lucro aparece sozinho, venda por venda.',
  },
  {
    icone: 'caixa',
    titulo: 'Estoque sempre certo',
    texto: 'Cada venda baixa o estoque na hora. Você vê o que está acabando antes de faltar.',
  },
  {
    icone: 'loja',
    titulo: 'Sua loja online',
    texto: 'Um link para mandar pra cliente. Ela monta o carrinho e o pedido chega no seu WhatsApp.',
  },
  {
    icone: 'cliente',
    titulo: 'Suas clientes organizadas',
    texto: 'Saiba quem compra o quê e quando, sem ficar procurando em conversa antiga.',
  },
  {
    icone: 'gasto',
    titulo: 'Os gastos na conta',
    texto: 'Embalagem, frete, anúncio. Tudo que sai entra no resultado do mês.',
  },
  {
    icone: 'grafico',
    titulo: 'Relatórios que explicam',
    texto: 'Quanto entrou, quanto sobrou e de onde veio cada venda.',
  },
  {
    icone: 'trofeu',
    titulo: 'Metas de lucro',
    texto: 'Defina quanto quer lucrar no mês e acompanhe a barra encher.',
  },
  {
    icone: 'imagem',
    titulo: 'Cards para as redes',
    texto: 'Gere a arte do produto pronta para postar no Instagram e no status.',
  },
];

const PASSOS = [
  {
    titulo: 'Cadastre seus produtos',
    texto: 'Nome, quanto você pagou, por quanto vai vender e quantas unidades tem. Uma vez só.',
  },
  {
    titulo: 'Registre a venda',
    texto: 'Dois toques quando vender. O estoque baixa e o lucro é calculado na hora.',
  },
  {
    titulo: 'Veja o resultado',
    texto: 'No fim do mês o número já está pronto: quanto entrou, quanto sobrou e o que mais vendeu.',
  },
];

/* ---------- Animação: o número do lucro subindo ---------- */
function NumeroLucro({ valor = 1847.5 }) {
  const [atual, setAtual] = useState(valor);
  const alvo = useRef(null);

  useEffect(() => {
    const menosMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (menosMovimento) return; // quem pediu menos animação já vê o número final

    setAtual(0);
    const duracao = 1100;
    const inicio = performance.now();
    let quadro;

    const passo = (agora) => {
      const p = Math.min((agora - inicio) / duracao, 1);
      const suave = 1 - Math.pow(1 - p, 3); // desacelera no fim
      setAtual(valor * suave);
      if (p < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor]);

  return (
    <div className="lp-resposta-numero" ref={alvo}>
      R$ {atual.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
    </div>
  );
}

/* ---------- Faz a seção aparecer suavemente ao rolar ---------- */
function useSurgir() {
  useEffect(() => {
    const alvos = document.querySelectorAll('.lp-surge');
    if (!('IntersectionObserver' in window)) {
      alvos.forEach((a) => a.classList.add('lp-visivel'));
      return;
    }
    const observador = new IntersectionObserver(
      (entradas) => {
        entradas.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('lp-visivel');
            observador.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -60px 0px', threshold: 0.06 }
    );
    alvos.forEach((a) => observador.observe(a));
    return () => observador.disconnect();
  }, []);
}

/* ---------- Telinhas de exemplo (os "prints" do sistema) ---------- */
function TelaPainel() {
  return (
    <div className="lp-tela">
      <div className="lp-tela-titulo">Painel</div>
      <div className="lp-mini lp-mini-lucro">
        <small>Lucro do mês</small>
        <strong>R$ 1.847,50</strong>
        <div className="lp-mini-barra">
          <i style={{ width: '74%' }} />
        </div>
      </div>
      <div className="lp-mini">
        <small>Faturamento</small>
        <strong>R$ 4.310,00</strong>
      </div>
      <div className="lp-mini">
        <small>Em estoque</small>
        <strong>128</strong>
      </div>
      <div className="lp-mini">
        <small>Precisa repor</small>
        <strong style={{ color: 'var(--cor-negativo)' }}>3</strong>
      </div>
    </div>
  );
}

function TelaProdutos() {
  const itens = [
    { nome: 'Blusa canelada', sub: '8 em estoque', preco: '+ R$ 25' },
    { nome: 'Kit batom matte', sub: '3 em estoque', preco: '+ R$ 18' },
    { nome: 'Calça wide leg', sub: '5 em estoque', preco: '+ R$ 60' },
    { nome: 'Perfume 100ml', sub: '2 em estoque', preco: '+ R$ 40' },
    { nome: 'Colar dourado', sub: '11 em estoque', preco: '+ R$ 15' },
  ];
  return (
    <div className="lp-tela">
      <div className="lp-tela-titulo">Produtos</div>
      {itens.map((i) => (
        <div className="lp-mini" key={i.nome}>
          <div className="lp-mini-linha">
            <div className="lp-mini-quadro" />
            <div className="lp-mini-texto">
              <b>{i.nome}</b>
              <span>{i.sub}</span>
            </div>
            <div className="lp-mini-preco">{i.preco}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function TelaLoja() {
  const itens = [
    { nome: 'Blusa canelada', preco: 'R$ 79,90' },
    { nome: 'Calça wide leg', preco: 'R$ 159,90' },
    { nome: 'Colar dourado', preco: 'R$ 49,90' },
    { nome: 'Perfume 100ml', preco: 'R$ 189,90' },
  ];
  return (
    <div className="lp-tela">
      <div className="lp-tela-titulo">Sua loja</div>
      {itens.map((i) => (
        <div className="lp-mini" key={i.nome}>
          <div className="lp-mini-linha">
            <div className="lp-mini-quadro" />
            <div className="lp-mini-texto">
              <b>{i.nome}</b>
              <span>{i.preco}</span>
            </div>
            <div className="lp-mini-preco">+</div>
          </div>
        </div>
      ))}
      <div
        className="lp-mini"
        style={{
          background: 'var(--cor-lucro)',
          textAlign: 'center',
          color: 'var(--cor-sobre-lucro)',
          fontWeight: 800,
          fontSize: 11,
          padding: '9px 12px',
          border: 'none',
        }}
      >
        Enviar pedido no WhatsApp
      </div>
    </div>
  );
}

/* ================= A PÁGINA ================= */
export default function Landing() {
  const [preso, setPreso] = useState(false);
  useSurgir();

  useEffect(() => {
    const aoRolar = () => setPreso(window.scrollY > 8);
    aoRolar();
    window.addEventListener('scroll', aoRolar, { passive: true });
    return () => window.removeEventListener('scroll', aoRolar);
  }, []);

  const irPara = (id) => (e) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="lp">
      {/* ---------------- Topo ---------------- */}
      <header className={`lp-topo ${preso ? 'lp-topo-preso' : ''}`}>
        <div className="lp-container lp-topo-dentro">
          <Logo />
          <div className="lp-topo-acoes">
            <a href="#planos" onClick={irPara('planos')} className="btn btn-fantasma lp-esconde-mobile">
              Planos
            </a>
            <Link to="/entrar" className="btn btn-secundario">
              Entrar
            </Link>
            <Link to="/entrar?novo=1" className="btn btn-primario">
              {/* No celular o rótulo encurta para caber na barra. */}
              <span className="lp-rotulo-longo">Criar conta grátis</span>
              <span className="lp-rotulo-curto">Criar conta</span>
            </Link>
          </div>
        </div>
      </header>

      {/* ---------------- Hero ---------------- */}
      <section className="lp-hero">
        <div className="lp-container lp-hero-grade">
          <div>
            {/* A pergunta vem antes de qualquer recurso. */}
            <p className="lp-pergunta">Você sabe quanto realmente lucrou esse mês?</p>

            <h1 className="lp-h1">
              Transforme sua revenda num <em>negócio de verdade</em>
            </h1>

            <p className="lp-hero-sub">
              Controle estoque, lucro e catálogo num só lugar, direto do celular.
            </p>

            <div className="lp-hero-botoes">
              <Link to="/entrar?novo=1" className="btn btn-primario btn-grande">
                Começar grátis
              </Link>
              <a href="#como" onClick={irPara('como')} className="btn btn-secundario btn-grande">
                Ver como funciona
              </a>
            </div>

            <div className="lp-confianca">
              <span>
                <Icone nome="certo" /> {TESTE_DIAS} dias grátis
              </span>
              <span>
                <Icone nome="certo" /> Sem cartão de crédito
              </span>
              <span>
                <Icone nome="certo" /> Cancele quando quiser
              </span>
            </div>
          </div>

          {/* O par que conta a história inteira: o caderno e a resposta. */}
          <div className="lp-par">
            <div className="lp-caderno" aria-hidden="true">
              <div className="lp-caderno-titulo">Vendas de março</div>
              {CADERNO.map((l) => (
                <div className="lp-linha" key={l.dia}>
                  <span className="lp-linha-item">
                    {l.dia} · {l.item}
                  </span>
                  <span className="lp-linha-valor">{l.valor}</span>
                </div>
              ))}
              <div className="lp-caderno-fecho">
                <span>lucro?</span>
                <span className="lp-interrogacao">???</span>
              </div>
            </div>

            <div className="lp-resposta">
              <div className="lp-resposta-topo">
                <small>Lucro do mês</small>
                <MarcaStokais className="lp-resposta-marca" />
              </div>
              <NumeroLucro valor={1847.5} />
              <div className="lp-resposta-nota">
                <Icone nome="subiu" />
                <span>
                  <strong>23%</strong> a mais que fevereiro
                </span>
              </div>
              <div className="lp-resposta-barra">
                <i />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- A dor ---------------- */}
      <section className="lp-dor">
        <div className="lp-container">
          <div className="lp-surge">
            <span className="lp-etiqueta-secao">Talvez você se reconheça</span>
            <h2 className="lp-titulo">O problema não é falta de venda. É falta de conta.</h2>
            <p className="lp-sub">
              Quem revende costuma anotar tudo — no caderno, no bloco de notas, numa planilha que
              já não cabe mais. O trabalho é feito. Só que a anotação guarda o que aconteceu, e
              nunca devolve a resposta.
            </p>
          </div>

          <div className="lp-dor-lista lp-surge">
            {DORES.map((d) => (
              <div className="lp-dor-item" key={d}>
                <span className="lp-dor-marca">?</span>
                <p>{d}</p>
              </div>
            ))}
          </div>

          <p className="lp-dor-fecho lp-surge">
            O Stokais existe para fechar essa conta. <strong>Todo dia, sozinho.</strong>
          </p>
        </div>
      </section>

      {/* ---------------- Recursos ---------------- */}
      <section id="recursos">
        <div className="lp-container">
          <div className="lp-surge">
            <span className="lp-etiqueta-secao">O que você ganha</span>
            <h2 className="lp-titulo">Tudo que o caderno não faz</h2>
            <p className="lp-sub">
              Você registra a venda em dez segundos. O resto o Stokais faz por você.
            </p>
          </div>

          <div className="lp-recursos-grade lp-surge">
            {RECURSOS.map((r) => (
              <article className="lp-recurso" key={r.titulo}>
                <div className="lp-recurso-icone">
                  <Icone nome={r.icone} />
                </div>
                <h3>{r.titulo}</h3>
                <p>{r.texto}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Como funciona ---------------- */}
      <section id="como" style={{ borderTop: '1px solid var(--cor-linha)' }}>
        <div className="lp-container">
          <div className="lp-surge">
            <span className="lp-etiqueta-secao">Como funciona</span>
            <h2 className="lp-titulo">Três passos, e pronto</h2>
            <p className="lp-sub">
              Sem treinamento, sem planilha para configurar. Dá para começar hoje.
            </p>
          </div>

          <div className="lp-passos lp-surge">
            {PASSOS.map((p) => (
              <div className="lp-passo" key={p.titulo}>
                <h3>{p.titulo}</h3>
                <p>{p.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Prints do sistema ---------------- */}
      <section style={{ borderTop: '1px solid var(--cor-linha)' }}>
        <div className="lp-container">
          <div className="lp-surge">
            <span className="lp-etiqueta-secao">Por dentro</span>
            <h2 className="lp-titulo lp-centro">Feito para usar no celular, em pé, na correria</h2>
            <p className="lp-sub lp-centro">
              As telas que você mais vai abrir no dia a dia.
            </p>
          </div>

          <div className="lp-prints lp-surge">
            <div>
              <div className="lp-telefone">
                <TelaPainel />
              </div>
              <p className="lp-telefone-legenda">O resultado do mês, logo ao abrir</p>
            </div>
            <div>
              <div className="lp-telefone">
                <TelaProdutos />
              </div>
              <p className="lp-telefone-legenda">Seus produtos e o lucro de cada um</p>
            </div>
            <div>
              <div className="lp-telefone">
                <TelaLoja />
              </div>
              <p className="lp-telefone-legenda">A loja que a sua cliente enxerga</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Depoimentos ---------------- */}
      <section style={{ borderTop: '1px solid var(--cor-linha)' }}>
        <div className="lp-container">
          <div className="lp-surge">
            <span className="lp-etiqueta-secao">Quem usa</span>
            <h2 className="lp-titulo lp-centro">Histórias de quem parou de chutar</h2>
            <p className="lp-sub lp-centro">
              Depoimentos reais de revendedoras que testaram o Stokais.
            </p>
          </div>

          <div className="lp-depo-grade lp-surge">
            {DEPOIMENTOS.length === 0 ? (
              <div className="lp-depo lp-depo-vazio">
                <p>
                  Espaço reservado para os primeiros depoimentos. Assim que as primeiras usuárias
                  testarem, as histórias delas entram aqui.
                </p>
              </div>
            ) : (
              DEPOIMENTOS.map((d) => (
                <figure className="lp-depo" key={d.nome}>
                  <p>“{d.texto}”</p>
                  <figcaption className="lp-depo-quem">
                    <div className="lp-depo-foto" />
                    <div>
                      <b>{d.nome}</b>
                      <span>{d.negocio}</span>
                    </div>
                  </figcaption>
                </figure>
              ))
            )}
          </div>
        </div>
      </section>

      {/* ---------------- Planos ---------------- */}
      <section id="planos" style={{ borderTop: '1px solid var(--cor-linha)' }}>
        <div className="lp-container">
          <div className="lp-surge">
            <span className="lp-etiqueta-secao">Planos</span>
            <h2 className="lp-titulo lp-centro">Custa menos que uma peça do seu estoque</h2>
            <p className="lp-sub lp-centro">
              Comece com {TESTE_DIAS} dias grátis. Escolha o plano só depois de ver funcionando.
            </p>
          </div>

          <div className="lp-planos-grade lp-surge">
            {PLANOS.map((plano) => (
              <div
                className={`lp-plano ${plano.destaque ? 'lp-plano-destaque' : ''}`}
                key={plano.id}
              >
                {plano.destaque && <span className="lp-plano-selo">Mais recomendado</span>}
                {!plano.destaque && plano.promocional && <span className="lp-plano-selo">Preço de lançamento</span>}
                <h3 className="lp-plano-nome">{plano.nome}</h3>
                <p className="lp-plano-resumo">{plano.resumo}</p>
                <div className="lp-plano-preco">
                  {plano.precoOriginal && <del>{precoTexto({ preco: plano.precoOriginal })}</del>}
                  <b>{precoTexto(plano)}</b>
                  <span>/mês</span>
                </div>
                <div className="lp-plano-oferta-slot">
                  {plano.trimestral && (
                    <p className="oferta-trimestral"><b>3 meses por {precoTexto({ preco: plano.trimestral })}</b><span>15% ou mais de desconto</span></p>
                  )}
                </div>
                <ul className="lp-plano-lista">
                  {plano.recursos.map((r) => {
                    const ehIntro = r.endsWith(':');
                    return (
                      <li key={r} className={ehIntro ? 'lp-plano-intro' : ''}>
                        {!ehIntro && <Icone nome="certo" />}
                        <span>{r}</span>
                      </li>
                    );
                  })}
                </ul>
                <Link
                  to="/entrar?novo=1"
                  className={`btn btn-bloco ${plano.destaque ? 'btn-primario' : 'btn-secundario'}`}
                >
                  Testar {TESTE_DIAS} dias grátis
                </Link>
              </div>
            ))}
          </div>

          {/* Comparação lado a lado */}
          <div className="lp-tabela-caixa lp-surge">
            <table className="lp-tabela">
              <thead>
                <tr>
                  <th>Comparar recursos</th>
                  {PLANOS.map((p) => (
                    <th key={p.id}>{p.nome}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARACAO.map((linha) => (
                  <tr key={linha.recurso}>
                    <th scope="row">{linha.recurso}</th>
                    {PLANOS.map(({ id }) => {
                      const v = linha[id];
                      return (
                        <td key={id}>
                          {typeof v === 'string' ? (
                            v
                          ) : v ? (
                            <span className="lp-sim" title="Incluído">
                              <Icone nome="certo" />
                            </span>
                          ) : (
                            <span className="lp-nao" title="Não incluído">
                              <Icone nome="fechar" />
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ---------------- Perguntas ---------------- */}
      <section style={{ borderTop: '1px solid var(--cor-linha)' }}>
        <div className="lp-container">
          <div className="lp-surge">
            <h2 className="lp-titulo lp-centro">Perguntas frequentes</h2>
            <p className="lp-sub lp-centro">O que as revendedoras mais perguntam antes de começar.</p>
          </div>

          <div className="lp-faq lp-surge">
            {PERGUNTAS.map((q) => (
              <details key={q.p}>
                <summary>
                  {q.p}
                  <span className="lp-faq-mais" aria-hidden="true" />
                </summary>
                <p className="lp-faq-resposta">{q.r}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Chamada final ---------------- */}
      <section className="lp-final">
        <div className="lp-container">
          <div className="lp-surge">
            <h2 className="lp-titulo lp-centro">
              Comece hoje já sabendo quanto você lucra
            </h2>
            <p className="lp-sub lp-centro">
              Leva alguns minutos para cadastrar os primeiros produtos. O primeiro resultado do mês
              aparece na mesma hora.
            </p>
            <div className="lp-hero-botoes">
              <Link to="/entrar?novo=1" className="btn btn-primario btn-grande">
                Criar minha conta grátis
              </Link>
            </div>
            <div className="lp-confianca">
              <span>
                <Icone nome="certo" /> {TESTE_DIAS} dias grátis, sem cartão
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Rodapé ---------------- */}
      <footer className="lp-rodape">
        <div className="lp-container lp-rodape-dentro">
          <Logo />
          <nav className="lp-rodape-links">
            <a href="#recursos" onClick={irPara('recursos')}>
              Recursos
            </a>
            <a href="#planos" onClick={irPara('planos')}>
              Planos
            </a>
            <Link to="/entrar">Entrar</Link>
            <Link to="/termos">Termos</Link>
            <Link to="/privacidade">Privacidade</Link>
          </nav>
          <small>© {new Date().getFullYear()} Stokais</small>
        </div>
      </footer>
    </div>
  );
}
