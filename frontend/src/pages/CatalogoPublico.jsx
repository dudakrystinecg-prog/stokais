import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, dinheiro, urlImagem, lerErro } from '../api/client.js';
import { gerarCatalogoPdf } from '../utils/gerarPdf.js';
import { temaDoCatalogo } from '../utils/cores.js';
import { contem } from '../utils/texto.js';
import Carregando from '../components/Carregando.jsx';
import Icone from '../components/Icone.jsx';
import { MarcaStokais } from '../components/Logo.jsx';

/**
 * CATÁLOGO PÚBLICO
 * Não exige login. É o que o cliente vê ao abrir o link.
 * Pensado primeiro para o celular: 2 produtos por linha, busca e
 * categorias fixas no topo e botão de WhatsApp sempre à mão.
 *
 * Visual: base neutra escura + a cor de destaque da loja SOMENTE na
 * faixa do topo, nos preços e nos botões de contato.
 * Os dados vêm da rota pública: nome, foto, preço de venda e descrição.
 */
export default function CatalogoPublico() {
  const { slug } = useParams();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('Todas');
  const [gerando, setGerando] = useState(false);

  useEffect(() => {
    api
      .get(`/publico/catalogo/${slug}`)
      .then(({ data }) => {
        setDados(data);
        document.title = `${data.loja.nome} · Catálogo`;
      })
      .catch((e) => setErro(lerErro(e)));
  }, [slug]);

  const categorias = useMemo(() => {
    const lista = [...new Set((dados?.produtos || []).map((p) => p.categoria).filter((c) => c && c !== 'Geral'))];
    return lista.length > 1 ? ['Todas', ...lista.sort((a, b) => a.localeCompare(b, 'pt-BR'))] : [];
  }, [dados]);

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
  const linkWhatsapp = (produto) => {
    const texto = produto
      ? `Olá! Tenho interesse no produto "${produto.nome}" (${dinheiro(produto.precoVenda)}).`
      : `Olá! Vi seu catálogo e quero fazer um pedido.`;
    return numeroWhats
      ? `https://wa.me/${whatsComDdi}?text=${encodeURIComponent(texto)}`
      : `https://wa.me/?text=${encodeURIComponent(texto)}`;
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
      <header className="catalogo-topo">
        <div className="catalogo-topo-interno">
          <h1>{loja.nome}</h1>
          {loja.descricao && <p className="catalogo-frase">{loja.descricao}</p>}

          <div className="catalogo-contatos">
            {loja.whatsapp && (
              <a href={linkWhatsapp()} target="_blank" rel="noreferrer">
                <Icone nome="mensagem" /> {loja.whatsapp}
              </a>
            )}
            {loja.telefone && (
              <a href={`tel:${String(loja.telefone).replace(/[^\d+]/g, '')}`}>
                <Icone nome="telefone" /> {loja.telefone}
              </a>
            )}
            {loja.instagram && (
              <a
                href={`https://instagram.com/${String(loja.instagram).replace('@', '')}`}
                target="_blank"
                rel="noreferrer"
              >
                <Icone nome="instagram" /> {String(loja.instagram).startsWith('@') ? loja.instagram : `@${loja.instagram}`}
              </a>
            )}
          </div>
        </div>
      </header>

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
            {filtrados.map((p) => (
              <article key={p._id} className="cartao-publico">
                <div className="cartao-publico-foto">
                  {p.fotoUrl ? (
                    <img src={urlImagem(p.fotoUrl)} alt={p.nome} loading="lazy" decoding="async" width="600" height="600" />
                  ) : (
                    <div className="sem-foto">
                      <Icone nome="camera" />
                    </div>
                  )}
                </div>

                <div className="cartao-publico-corpo">
                  <h3>{p.nome}</h3>
                  {p.legenda && <p className="cartao-publico-legenda">{p.legenda}</p>}

                  {/* SOMENTE o preço de venda. Custo e lucro não existem nesta tela. */}
                  <div className="preco-publico">{dinheiro(p.precoVenda)}</div>

                  <a href={linkWhatsapp(p)} target="_blank" rel="noreferrer" className="btn btn-destaque btn-pedir">
                    <Icone nome="mensagem" /> <span>Pedir</span>
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer className="catalogo-rodape">
        <p>Catálogo de {loja.nome}</p>
        <a href="https://stokais.com.br" target="_blank" rel="noreferrer">
          <MarcaStokais /> Feito com Stokais
        </a>
      </footer>

      {numeroWhats && (
        <a className="whatsapp-flutuante" href={linkWhatsapp()} target="_blank" rel="noreferrer" aria-label="Falar no WhatsApp">
          <Icone nome="mensagem" />
          <span>Fazer pedido</span>
        </a>
      )}
    </div>
  );
}
