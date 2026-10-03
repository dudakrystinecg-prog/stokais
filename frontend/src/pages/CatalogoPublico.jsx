import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, dinheiro, urlImagem, lerErro } from '../api/client.js';
import { gerarCatalogoPdf } from '../utils/gerarPdf.js';
import { temaDoCatalogo } from '../utils/cores.js';
import { contem } from '../utils/texto.js';
import Carregando from '../components/Carregando.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';
import { MarcaStokais } from '../components/Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * CATÁLOGO PÚBLICO + CARRINHO (Bloco B, item 1)
 * Não exige login. É o que o cliente vê ao abrir o link.
 *
 * O cliente monta um carrinho (vários itens, quantidades) e finaliza
 * mandando UM pedido no WhatsApp da loja, com a lista, o total e uma
 * observação opcional. Não há pagamento nem entrega na tela — isso a
 * loja combina na conversa.
 *
 * O carrinho fica no navegador do cliente (localStorage), por loja.
 */
export default function CatalogoPublico() {
  const { slug } = useParams();
  const { usuario, carregando: carregandoSessao } = useAuth();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('Todas');
  const [opcoes, setOpcoes] = useState({});
  const [fotosAtivas, setFotosAtivas] = useState({});
  const [gerando, setGerando] = useState(false);

  const [carrinho, setCarrinho] = useState([]); // [{ id, nome, preco, qtd }]
  const [carrinhoAberto, setCarrinhoAberto] = useState(false);
  const [observacao, setObservacao] = useState('');
  const [nomeCliente, setNomeCliente] = useState('');
  const [aceitouTermos, setAceitouTermos] = useState(false);
  const [enviandoPedido, setEnviandoPedido] = useState(false);
  const [erroPedido, setErroPedido] = useState('');

  const chaveCarrinho = `stokais:carrinho:${slug}`;

  useEffect(() => {
    api
      .get(`/publico/catalogo/${slug}`)
      .then(({ data }) => {
        setDados(data);
        document.title = `${data.loja.nome} · Catálogo`;
      })
      .catch((e) => setErro(lerErro(e)));
  }, [slug]);

  /* Conta a visita uma vez por dia por navegador, exceto para a dona da loja. */
  useEffect(() => {
    if (!slug || carregandoSessao || usuario?.slug === slug) return;
    try {
      const hoje = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
      const chave = `stokais:visitou:${slug}:${hoje}`;
      if (localStorage.getItem(chave)) return;
      localStorage.setItem(chave, '1');
    } catch {
      /* sem armazenamento: registra mesmo assim */
    }
    api.post(`/publico/catalogo/${slug}/visita`).catch(() => {});
  }, [slug, usuario?.slug, carregandoSessao]);

  /* Recupera o carrinho salvo neste navegador. */
  useEffect(() => {
    try {
      const salvo = JSON.parse(localStorage.getItem(chaveCarrinho) || '[]');
      if (Array.isArray(salvo)) setCarrinho(salvo);
    } catch {
      /* sem carrinho salvo */
    }
  }, [chaveCarrinho]);

  useEffect(() => {
    try {
      localStorage.setItem(chaveCarrinho, JSON.stringify(carrinho));
    } catch {
      /* navegador sem armazenamento: segue sem salvar */
    }
  }, [carrinho, chaveCarrinho]);

  const categorias = useMemo(() => {
    const lista = [...new Set((dados?.produtos || []).map((p) => p.categoria).filter((c) => c && c !== 'Geral'))];
    return lista.length > 1 ? ['Todas', ...lista.sort((a, b) => a.localeCompare(b, 'pt-BR'))] : [];
  }, [dados]);

  const qtdPorId = useMemo(() => Object.fromEntries(carrinho.map((i) => [i.id, i.qtd])), [carrinho]);
  const totalItens = carrinho.reduce((s, i) => s + i.qtd, 0);
  const totalValor = carrinho.reduce((s, i) => s + i.preco * i.qtd, 0);

  const opcaoEscolhida = (produto) => produto.variantes?.find((item) => item._id === opcoes[produto._id]) || produto.variantes?.[0];
  const idDoItem = (produto, variante) => variante ? `${produto._id}:${variante._id}` : produto._id;
  const adicionar = (produto) => {
    const variante = opcaoEscolhida(produto);
    const id = idDoItem(produto, variante);
    setCarrinho((atual) => atual.some((item) => item.id === id)
      ? atual.map((item) => item.id === id && item.qtd < (variante?.quantidadeEstoque || Infinity) ? { ...item, qtd: item.qtd + 1 } : item)
      : [...atual, { id, produtoId: produto._id, varianteId: variante?._id || null, nome: variante ? `${produto.nome} · ${variante.nome}` : produto.nome, preco: variante?.precoVenda ?? produto.precoVenda, qtd: 1 }]);
  };

  const mudarQtd = (id, delta) =>
    setCarrinho((c) =>
      c
        .map((i) => {
          if (i.id !== id) return i;
          const produto = dados?.produtos?.find((p) => p._id === (i.produtoId || i.id));
          const variante = produto?.variantes?.find((v) => v._id === i.varianteId);
          const limite = variante?.quantidadeEstoque ?? (produto?.variantes?.length ? 0 : Infinity);
          return { ...i, qtd: Math.min(i.qtd + delta, limite) };
        })
        .filter((i) => i.qtd > 0)
    );

  const removerItem = (id) => setCarrinho((c) => c.filter((i) => i.id !== id));

  if (erro) {
    return (
      <div className="catalogo-publico" style={{ '--cat-fundo': 'var(--cor-fundo)' }}>
        <div className="vazio" style={{ paddingTop: 100 }}>
          <div className="vazio-icone">
            <Icone nome="busca" />
          </div>
          <h3>Catálogo não encontrado</h3>
          <p>Confira se o link está correto.</p>
        </div>
      </div>
    );
  }

  if (!dados) return <Carregando texto="Abrindo o catálogo..." />;

  const { loja, produtos } = dados;
  const tema = temaDoCatalogo(loja.corTema);

  const filtrados = produtos.filter(
    (p) =>
      (categoria === 'Todas' || p.categoria === categoria) && contem(`${p.nome} ${p.legenda} ${p.categoria}`, busca)
  );

  const numeroWhats = String(loja.whatsapp || '').replace(/\D/g, '');
  const whatsComDdi = numeroWhats.length >= 12 ? numeroWhats : `55${numeroWhats}`;
  const instagramPublico = Boolean(loja.exibirInstagramCatalogo && loja.instagram);
  const abrirWhatsapp = (texto) => {
    const url = numeroWhats
      ? `https://wa.me/${whatsComDdi}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`;
    window.open(url, '_blank', 'noopener');
  };

  /* Monta a mensagem do pedido para o WhatsApp da loja. */
  const finalizarPedido = async () => {
    const nome = nomeCliente.trim();
    if (!nome || !aceitouTermos || enviandoPedido) return;
    const linhas = carrinho.map((i) => `• ${i.qtd}x ${i.nome} — ${dinheiro(i.preco * i.qtd)}`);
    let texto = `Olá! Sou ${nome} e quero fazer um pedido na ${loja.nome}:\n\n${linhas.join('\n')}\n\n*Total: ${dinheiro(totalValor)}*`;
    if (observacao.trim()) texto += `\n\nObservação: ${observacao.trim()}`;
    const janelaWhatsapp = window.open('', '_blank');
    setEnviandoPedido(true); setErroPedido('');
    try {
      await api.post(`/publico/catalogo/${slug}/pedido`, {
        nomeCliente: nome,
        aceiteTermos: true,
        itens: carrinho.map((i) => ({ id: i.produtoId || i.id, varianteId: i.varianteId, qtd: i.qtd })),
      });
      const url = numeroWhats
        ? `https://wa.me/${whatsComDdi}?text=${encodeURIComponent(texto)}`
        : `https://wa.me/?text=${encodeURIComponent(texto)}`;
      if (janelaWhatsapp) janelaWhatsapp.location.href = url;
      else window.location.href = url;
    } catch (e) {
      janelaWhatsapp?.close();
      setErroPedido(lerErro(e));
    } finally {
      setEnviandoPedido(false);
    }
  };

  const baixarPdf = async () => {
    setGerando(true);
    try {
      await gerarCatalogoPdf(loja, produtos);
    } finally {
      setGerando(false);
    }
  };

  return (
    <div
      className="catalogo-publico"
      style={{
        '--cat-fundo': tema.fundo,
        '--cat-superficie': tema.superficie,
        '--cat-destaque': tema.destaque,
        '--cat-sobre-destaque': tema.textoSobreDestaque,
        '--cat-preco': tema.destaqueComoTexto,
        '--cat-destaque-suave': tema.destaqueSuave,
      }}
    >
      <div
        className={`catalogo-topo catalogo-capa-${loja.estiloCapa || 'essencial'}${loja.capaUrl ? ' catalogo-capa-imagem' : ''}`}
        style={loja.capaUrl ? { backgroundImage: `url("${urlImagem(loja.capaUrl)}")` } : undefined}
        role="img"
        aria-label={`Capa da loja ${loja.nome}`}
      />

      <section className="catalogo-identidade-faixa" aria-label="Informações e contatos da loja">
        <div className="catalogo-identidade-interna">
          <div className="catalogo-identidade-texto">
            <div className="catalogo-capa-selo">{loja.estiloCapa === 'ofertas' ? 'OFERTAS DA SEMANA' : loja.estiloCapa === 'novidades' ? 'CHEGARAM NOVIDADES' : 'CATÁLOGO ONLINE'}</div>
            <h1>{loja.nome}</h1>
            {loja.descricao && <p className="catalogo-frase">{loja.descricao}</p>}
            {loja.mensagemDestaque && <p className="catalogo-mensagem-destaque">{loja.mensagemDestaque}</p>}
          </div>
          {(loja.whatsapp || loja.telefone || instagramPublico) && (
          <div className="catalogo-contatos">
            {loja.whatsapp && (
              <a href={`https://wa.me/${whatsComDdi}`} target="_blank" rel="noreferrer">
                <Icone nome="mensagem" /><span><small>WhatsApp</small>{loja.whatsapp}</span>
              </a>
            )}
            {loja.telefone && (
              <a href={`tel:${String(loja.telefone).replace(/[^\d+]/g, '')}`}>
                <Icone nome="telefone" /><span><small>Telefone</small>{loja.telefone}</span>
              </a>
            )}
            {instagramPublico && (
              <a
                href={`https://instagram.com/${String(loja.instagram).replace('@', '')}`}
                target="_blank"
                rel="noreferrer"
                className="catalogo-instagram"
              >
                <Icone nome="instagram" /><span><small>Siga no Instagram</small>{String(loja.instagram).startsWith('@') ? loja.instagram : `@${loja.instagram}`}</span>
              </a>
            )}
          </div>
          )}
        </div>
      </section>

      {/* Busca e categorias ficam presas no topo ao rolar */}
      <div className="catalogo-barra">
        <div className="catalogo-barra-interna">
          <div className="catalogo-ferramentas">
            <div className="barra-busca">
              <Icone nome="busca" />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder={`Buscar entre ${produtos.length} produtos`}
                enterKeyHint="search"
              />
            </div>
            <button
              className="btn btn-secundario botao-pdf"
              disabled={gerando}
              onClick={baixarPdf}
              aria-label="Baixar catálogo em PDF"
              title="Baixar catálogo em PDF"
            >
              <Icone nome="documento" />
              <span>{gerando ? 'Gerando...' : 'PDF'}</span>
            </button>
          </div>

          {categorias.length > 0 && (
            <div className="filtros-categoria catalogo-categorias" role="tablist">
              {categorias.map((c) => (
                <button
                  key={c}
                  role="tab"
                  aria-selected={categoria === c}
                  className={`chip ${categoria === c ? 'ativo-destaque' : ''}`}
                  onClick={() => setCategoria(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <main className="catalogo-corpo">
        {(busca || categoria !== 'Todas') && (
          <p className="catalogo-contagem">
            {filtrados.length} {filtrados.length === 1 ? 'produto encontrado' : 'produtos encontrados'}
          </p>
        )}

        {filtrados.length === 0 ? (
          <div className="vazio">
            <div className="vazio-icone">
              <Icone nome="caixa" />
            </div>
            <h3>Nenhum produto encontrado</h3>
            <p>{busca || categoria !== 'Todas' ? 'Tente outra busca ou categoria.' : 'Novidades em breve.'}</p>
          </div>
        ) : (
          <div className="grade-catalogo">
            {filtrados.map((p) => {
              const variante = opcaoEscolhida(p);
              const itemId = idDoItem(p, variante);
              const fotosProduto = [p.fotoUrl, ...(p.fotos || []).map((foto) => foto.url)].filter(Boolean);
              const fotoAtual = fotosAtivas[p._id] || variante?.fotoUrl || fotosProduto[0];
              return (
              <article key={p._id} className="cartao-publico">
                <div className="cartao-publico-foto">
                  {fotoAtual ? (
                    <img src={urlImagem(fotoAtual)} alt={p.nome} loading="lazy" decoding="async" width="600" height="600" />
                  ) : (
                    <div className="sem-foto">
                      <Icone nome="camera" />
                    </div>
                  )}
                </div>

                <div className="cartao-publico-corpo">
                  {fotosProduto.length > 1 && <div className="catalogo-miniaturas" aria-label={`Fotos de ${p.nome}`}>{fotosProduto.map((foto, indice) => <button key={foto} type="button" className={fotoAtual === foto ? 'ativa' : ''} onClick={() => setFotosAtivas((atual) => ({ ...atual, [p._id]: foto }))} aria-label={`Ver foto ${indice + 1}`}><img src={urlImagem(foto)} alt="" loading="lazy" /></button>)}</div>}
                  <h3>{p.nome}</h3>
                  {p.legenda && <p className="cartao-publico-legenda">{p.legenda}</p>}

                  {/* SOMENTE o preço de venda. Custo e lucro não existem nesta tela. */}
                  {p.variantes?.length > 0 && <select className="catalogo-seletor-variante" aria-label={`Escolha a opção de ${p.nome}`} value={variante?._id || ''} onChange={(e) => { setOpcoes((atual) => ({ ...atual, [p._id]: e.target.value })); setFotosAtivas((atual) => ({ ...atual, [p._id]: '' })); }}>{p.variantes.map((item) => <option key={item._id} value={item._id}>{item.nome}</option>)}</select>}
                  <div className="preco-publico">{dinheiro(variante?.precoVenda ?? p.precoVenda)}</div>

                  {qtdPorId[itemId] ? (
                    <div className="qtd-stepper" aria-label={`Quantidade de ${p.nome}`}>
                      <button onClick={() => mudarQtd(itemId, -1)} aria-label="Diminuir">
                        <Icone nome="menos" />
                      </button>
                      <span>{qtdPorId[itemId]}</span>
                      <button onClick={() => mudarQtd(itemId, 1)} aria-label="Aumentar">
                        <Icone nome="mais" />
                      </button>
                    </div>
                  ) : (
                    <button className="btn btn-destaque btn-pedir" onClick={() => adicionar(p)}>
                      <Icone nome="mais" /> <span>Adicionar</span>
                    </button>
                  )}
                </div>
              </article>
            ); })}
          </div>
        )}
      </main>

      <footer className="catalogo-rodape">
        <p>Catálogo de responsabilidade de {loja.nome}. Pedidos, pagamentos e entregas são combinados diretamente com a loja.</p>
        <Link to="/privacidade">Privacidade</Link>
        <a href="https://stokais.com.br" target="_blank" rel="noreferrer">
          <MarcaStokais /> Feito com Stokais
        </a>
      </footer>

      {/* Botão flutuante: carrinho (se tem itens) ou contato geral */}
      {totalItens > 0 ? (
        <button className="carrinho-flutuante" onClick={() => setCarrinhoAberto(true)}>
          <span className="carrinho-contagem">
            <Icone nome="carrinho" />
            {totalItens}
          </span>
          <span>Ver pedido</span>
          <strong>{dinheiro(totalValor)}</strong>
        </button>
      ) : (
        numeroWhats && (
          <button
            className="whatsapp-flutuante"
            onClick={() => abrirWhatsapp(`Olá! Vi o catálogo da ${loja.nome} e quero fazer um pedido.`)}
          >
            <Icone nome="mensagem" />
            <span>Falar no WhatsApp</span>
          </button>
        )
      )}

      {/* Carrinho */}
      <Modal aberto={carrinhoAberto} titulo="Seu pedido" aoFechar={() => setCarrinhoAberto(false)}>
        {carrinho.length === 0 ? (
          <div className="vazio" style={{ padding: '24px 12px' }}>
            <div className="vazio-icone">
              <Icone nome="carrinho" />
            </div>
            <p>Seu carrinho está vazio.</p>
          </div>
        ) : (
          <>
            <div className="carrinho-lista">
              {carrinho.map((i) => (
                <div key={i.id} className="carrinho-item">
                  <div className="carrinho-item-info">
                    <strong>{i.nome}</strong>
                    <small>{dinheiro(i.preco)} cada</small>
                  </div>
                  <div className="qtd-stepper pequeno">
                    <button onClick={() => mudarQtd(i.id, -1)} aria-label="Diminuir">
                      <Icone nome="menos" />
                    </button>
                    <span>{i.qtd}</span>
                    <button onClick={() => mudarQtd(i.id, 1)} aria-label="Aumentar">
                      <Icone nome="mais" />
                    </button>
                  </div>
                  <span className="carrinho-item-total">{dinheiro(i.preco * i.qtd)}</span>
                  <button className="desfazer" onClick={() => removerItem(i.id)} aria-label="Remover">
                    <Icone nome="lixeira" />
                  </button>
                </div>
              ))}
            </div>

            <div className="campo" style={{ marginTop: 16 }}>
              <label>Seu nome *</label>
              <input
                value={nomeCliente}
                onChange={(e) => setNomeCliente(e.target.value)}
                placeholder="Como a loja vai te chamar"
                maxLength={100}
              />
            </div>

            <div className="campo">
              <label>Observação (opcional)</label>
              <textarea
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                placeholder='Ex: "quero para sexta", "tem em outra cor?"'
                maxLength={500}
                rows={2}
              />
            </div>

            <div className="carrinho-total">
              <span>Total</span>
              <strong>{dinheiro(totalValor)}</strong>
            </div>

            <label className="catalogo-termos-pedido">
              <input type="checkbox" checked={aceitouTermos} onChange={(e) => setAceitouTermos(e.target.checked)} />
              <span>Entendo que este é um pedido de interesse e que pagamento, disponibilidade e entrega serão confirmados diretamente com a loja.</span>
            </label>
            <details className="catalogo-termos-detalhes">
              <summary>Condições do pedido</summary>
              <p>O catálogo não realiza cobrança. Os valores exibidos serão confirmados pela loja no atendimento pelo WhatsApp. O envio não reserva estoque automaticamente e o pedido só vira uma venda depois da confirmação da loja.</p>
            </details>
            {erroPedido && <p className="catalogo-pedido-erro">{erroPedido}</p>}
            <button className="btn btn-destaque btn-grande btn-bloco" onClick={finalizarPedido} disabled={!nomeCliente.trim() || !aceitouTermos || enviandoPedido}>
              <Icone nome="mensagem" /> {enviandoPedido ? 'Preparando pedido...' : 'Enviar pedido no WhatsApp'}
            </button>
            {!nomeCliente.trim() && <p className="dica" style={{ textAlign: 'center' }}>Preencha seu nome para enviar o pedido.</p>}
            {nomeCliente.trim() && !aceitouTermos && <p className="dica" style={{ textAlign: 'center' }}>Confirme as condições do pedido para continuar.</p>}
            <p className="dica" style={{ textAlign: 'center' }}>
              O pedido abre no WhatsApp para você conferir antes de enviar. Pagamento e entrega são combinados na conversa.
            </p>
            <button className="btn btn-fantasma btn-bloco btn-pequeno" onClick={() => setCarrinho([])}>
              Limpar carrinho
            </button>
          </>
        )}
      </Modal>
    </div>
  );
}
