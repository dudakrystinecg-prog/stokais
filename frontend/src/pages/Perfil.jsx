import { useState, useEffect } from 'react';
import { api, lerErro, dinheiro, urlImagem } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { gerarCatalogoPdf } from '../utils/gerarPdf.js';
import { PALETA_DESTAQUE, COR_PADRAO, normalizarHex, temaDoCatalogo } from '../utils/cores.js';
import { MARCOS_INDICACAO, proximoMarco } from '../utils/marcos.js';
import { plural } from '../utils/texto.js';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';
import CompartilharCatalogo from '../components/CompartilharCatalogo.jsx';
import { temRecursoDoPlano } from '../utils/planos.js';

/**
 * SELETOR DA COR DE DESTAQUE
 * Afeta SOMENTE o material que vai para os clientes (catálogo e PDF).
 * As telas internas do Stokais continuam com a identidade fixa.
 */
function SeletorCor({ valor, aoMudar, nomeLoja }) {
  const [texto, setTexto] = useState(valor);
  const tema = temaDoCatalogo(valor);
  const ehPronta = PALETA_DESTAQUE.some((c) => c.hex === valor);

  const escolher = (hex) => {
    setTexto(hex);
    aoMudar(hex);
  };

  const digitar = (e) => {
    const v = e.target.value;
    setTexto(v);
    const hex = normalizarHex(v);
    if (hex) aoMudar(hex);
  };

  const foiAjustada = tema.destaque !== tema.escolhida || tema.destaqueComoTexto !== tema.escolhida;

  return (
    <>
      <div className="seletor-cor" role="radiogroup" aria-label="Cor de destaque">
        {PALETA_DESTAQUE.map((c) => {
          const t = temaDoCatalogo(c.hex);
          return (
            <button
              key={c.hex}
              type="button"
              role="radio"
              aria-checked={valor === c.hex}
              title={c.nome}
              className={`amostra-cor ${valor === c.hex ? 'selecionada' : ''}`}
              style={{ background: c.hex, color: t.textoSobreDestaque }}
              onClick={() => escolher(c.hex)}
            >
              {valor === c.hex && <Icone nome="certo" />}
            </button>
          );
        })}
      </div>

      <div className="cor-personalizada">
        <input
          type="color"
          value={valor}
          onChange={(e) => escolher(e.target.value.toUpperCase())}
          aria-label="Escolher cor personalizada"
        />
        <input
          type="text"
          value={texto}
          onChange={digitar}
          maxLength={7}
          placeholder="#00D4FF"
          aria-label="Código da cor"
        />
        <span className="etiqueta">{ehPronta ? 'Pronta' : 'Personalizada'}</span>
      </div>

      {/* Prévia ao vivo, usando exatamente as mesmas regras do catálogo. */}
      <div
        className="previa-catalogo"
        style={{
          '--cat-fundo': tema.fundo,
          '--cat-superficie': tema.superficie,
          '--cat-destaque': tema.destaque,
          '--cat-sobre-destaque': tema.textoSobreDestaque,
          '--cat-preco': tema.destaqueComoTexto,
        }}
      >
        <div className="previa-faixa">
          <strong>{nomeLoja || 'Sua loja'}</strong>
          <small>Prévia do catálogo</small>
        </div>
        <div className="previa-corpo">
          <div className="previa-foto" />
          <span>Produto exemplo</span>
          <strong>{dinheiro(49.9)}</strong>
        </div>
      </div>

      {foiAjustada && (
        <p className="nota-ajuste">
          Ajustamos levemente o tom nos textos para garantir leitura confortável sobre o fundo escuro.
        </p>
      )}
    </>
  );
}

/** PERFIL DA LOJA + link do catálogo + PDF */
export default function Perfil() {
  const { usuario, atualizarUsuario } = useAuth();
  const podeUsarCatalogo = temRecursoDoPlano(usuario, 'catalogo');

  const [form, setForm] = useState({
    nome: usuario?.nome || '',
    nomeLoja: usuario?.loja?.nome || '',
    whatsapp: usuario?.loja?.whatsapp || '',
    telefone: usuario?.loja?.telefone || '',
    instagram: usuario?.loja?.instagram || '',
    exibirInstagramCatalogo: Boolean(usuario?.loja?.exibirInstagramCatalogo),
    descricao: usuario?.loja?.descricao || '',
    mensagemDestaque: usuario?.loja?.mensagemDestaque || '',
    estiloCapa: usuario?.loja?.estiloCapa || 'essencial',
    corTema: normalizarHex(usuario?.loja?.corTema) || COR_PADRAO,
    catalogoAtivo: usuario?.catalogoAtivo !== false,
    metaLucroMensal: usuario?.metaLucroMensal ? String(usuario.metaLucroMensal).replace('.', ',') : '',
    diasProdutoParado: usuario?.diasProdutoParado || 30,
  });

  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [enviandoCapa, setEnviandoCapa] = useState(false);
  const [copiado, setCopiado] = useState('');

  const linkIndicacao = `${window.location.origin}/entrar?novo=1&indicacao=${usuario?.codigoIndicacao}`;

  const [analytics, setAnalytics] = useState(null);
  useEffect(() => {
    api
      .get('/catalogo/estatisticas')
      .then(({ data }) => setAnalytics(data))
      .catch(() => {});
  }, []);

  const mudar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [campo]: valor }));
  };

  const salvar = async (e) => {
    e.preventDefault();
    setErro('');
    setSucesso('');
    setSalvando(true);

    try {
      const { data } = await api.put('/auth/perfil', {
        nome: form.nome,
        catalogoAtivo: form.catalogoAtivo,
        metaLucroMensal: form.metaLucroMensal,
        diasProdutoParado: form.diasProdutoParado,
        loja: {
          nome: form.nomeLoja,
          whatsapp: form.whatsapp,
          telefone: form.telefone,
          instagram: form.instagram,
          exibirInstagramCatalogo: form.exibirInstagramCatalogo,
          descricao: form.descricao,
          mensagemDestaque: form.mensagemDestaque,
          estiloCapa: form.estiloCapa,
          corTema: form.corTema,
        },
      });
      atualizarUsuario(data.usuario);
      setSucesso(data.mensagem);
      setTimeout(() => setSucesso(''), 3000);
    } catch (e2) {
      setErro(lerErro(e2));
    } finally {
      setSalvando(false);
    }
  };

  const copiar = async (texto, qual) => {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      const campo = document.createElement('textarea');
      campo.value = texto;
      document.body.appendChild(campo);
      campo.select();
      document.execCommand('copy');
      campo.remove();
    }
    setCopiado(qual);
    setTimeout(() => setCopiado(''), 2000);
  };

  /* O PDF usa os dados PÚBLICOS (sem custo/lucro) e a cor ESCOLHIDA agora,
     mesmo que ainda não tenha sido salva - para testar antes de salvar. */
  const baixarPdf = async () => {
    setGerandoPdf(true);
    setErro('');
    try {
      const { data } = await api.get(`/publico/catalogo/${usuario.slug}`);
      if (data.produtos.length === 0) {
        setErro('Cadastre produtos com estoque para gerar o catálogo.');
        return;
      }
      await gerarCatalogoPdf({ ...data.loja, corTema: form.corTema }, data.produtos);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setGerandoPdf(false);
    }
  };

  const corMudouSemSalvar = form.corTema !== (normalizarHex(usuario?.loja?.corTema) || COR_PADRAO);

  const enviarCapa = async (arquivo) => {
    if (!arquivo) return;
    setErro('');
    setEnviandoCapa(true);
    try {
      const dados = new FormData();
      dados.append('capa', arquivo);
      const { data } = await api.post('/auth/perfil/capa', dados);
      atualizarUsuario(data.usuario);
      setSucesso(data.mensagem);
    } catch (e) { setErro(lerErro(e)); }
    finally { setEnviandoCapa(false); }
  };

  const removerCapa = async () => {
    setErro('');
    setEnviandoCapa(true);
    try {
      const { data } = await api.delete('/auth/perfil/capa');
      atualizarUsuario(data.usuario);
      setSucesso(data.mensagem);
    } catch (e) { setErro(lerErro(e)); }
    finally { setEnviandoCapa(false); }
  };

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Minha loja</h1>
          <p>Dados exibidos no seu catálogo e no PDF enviado aos clientes.</p>
        </div>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      {!podeUsarCatalogo && <Aviso tipo="info">O catálogo online, PDF e personalização visual ficam disponíveis a partir do plano Essencial. Seus dados da loja continuam salvos para quando fizer upgrade.</Aviso>}

      {/* ---------- COMPARTILHAR O CATÁLOGO ---------- */}
      {podeUsarCatalogo && <CompartilharCatalogo aoBaixarPdf={baixarPdf} gerandoPdf={gerandoPdf} />}

      {/* ---------- DESEMPENHO DO CATÁLOGO ---------- */}
      {podeUsarCatalogo && analytics && (analytics.visitas30 > 0 || analytics.pedidos30 > 0) && (
        <section className="cartao" style={{ marginTop: 14 }}>
          <h2 className="titulo-secao">
            <Icone nome="grafico" /> Desempenho do catálogo
            <span className="texto-suave" style={{ fontWeight: 400, fontSize: 12 }}>últimos 30 dias</span>
          </h2>
          <div className="balanco-linha">
            <div>
              <small>Visitas</small>
              <strong>{analytics.visitas30}</strong>
            </div>
            <div>
              <small>Pedidos iniciados</small>
              <strong>{analytics.pedidos30}</strong>
            </div>
            <div>
              <small>Conversão</small>
              <strong>{analytics.conversao != null ? `${analytics.conversao}%` : '—'}</strong>
            </div>
          </div>

          {analytics.maisPedidos.length > 0 && (
            <div className="balanco-secao">
              <h3>Produtos mais pedidos</h3>
              <div className="lista-ranking">
                {analytics.maisPedidos.map((p, i) => (
                  <div key={p.id} className="item-ranking">
                    <span className="posicao">{i + 1}</span>
                    {p.fotoUrl ? (
                      <img src={urlImagem(p.fotoUrl)} alt={p.nome} />
                    ) : (
                      <div className="sem-foto-mini">
                        <Icone nome="camera" />
                      </div>
                    )}
                    <div className="info-ranking">
                      <strong>{p.nome}</strong>
                    </div>
                    <span className="valor-ranking">{p.pedidos}x</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <form onSubmit={salvar}>
        {/* ---------- COR DO CATÁLOGO ---------- */}
        <section className="cartao" style={{ marginTop: 14 }}>
          <h2 className="titulo-secao">
            <Icone nome="paleta" /> Cor do catálogo
          </h2>
          <p className="texto-suave" style={{ marginBottom: 16 }}>
            Aplicada no cabeçalho, nos preços e nos botões do catálogo e do PDF. O restante do material
            fica neutro, e o texto se ajusta automaticamente para manter a leitura.
          </p>

          <SeletorCor
            valor={form.corTema}
            nomeLoja={form.nomeLoja}
            aoMudar={(hex) => setForm((f) => ({ ...f, corTema: hex }))}
          />

          {corMudouSemSalvar && (
            <p className="nota-ajuste" style={{ color: 'var(--cor-primaria)' }}>
              Cor alterada. Salve para aplicar no link público. O botão Baixar PDF já usa a nova cor.
            </p>
          )}
        </section>

        {/* ---------- DADOS DA LOJA ---------- */}
        <section className="cartao" style={{ marginTop: 14 }}>
          <h2 className="titulo-secao">
            <Icone nome="loja" /> Dados da loja
          </h2>

          <div className="linha-campos">
            <div className="campo">
              <label>Seu nome</label>
              <input value={form.nome} onChange={mudar('nome')} />
            </div>
            <div className="campo">
              <label>Nome da loja</label>
              <input value={form.nomeLoja} onChange={mudar('nomeLoja')} placeholder="Ex: Loja da Maria" />
            </div>
          </div>

          <div className="linha-campos">
            <div className="campo">
              <label>WhatsApp</label>
              <input value={form.whatsapp} onChange={mudar('whatsapp')} placeholder="(11) 99999-9999" />
            </div>
            <div className="campo">
              <label>Telefone</label>
              <input value={form.telefone} onChange={mudar('telefone')} placeholder="(11) 3333-3333" />
            </div>
          </div>

          <div className="campo">
            <label>Instagram</label>
            <input value={form.instagram} onChange={mudar('instagram')} placeholder="@sualoja" />
            <label className="caixa-marcar contato-publico-opcao">
              <input
                type="checkbox"
                checked={form.exibirInstagramCatalogo}
                onChange={mudar('exibirInstagramCatalogo')}
                disabled={!form.instagram.trim()}
              />
              <span><strong>Mostrar Instagram no catálogo</strong><small>Exibe um botão clicável para o cliente visitar e seguir seu perfil.</small></span>
            </label>
          </div>

          <div className="campo">
            <label>Frase da loja</label>
            <textarea
              value={form.descricao}
              onChange={mudar('descricao')}
              placeholder="Ex: Maquiagem importada com o melhor preço da região"
            />
          </div>

          <div className="campo">
            <label>Mensagem em destaque</label>
            <input value={form.mensagemDestaque} onChange={mudar('mensagemDestaque')} maxLength="120" placeholder="Ex: Frete grátis acima de R$ 100" />
            <p className="dica">Aparece no topo do seu catálogo para chamar atenção a uma campanha.</p>
          </div>

          <div className="campo">
            <label>Estilo da capa do catálogo</label>
            <div className="escolhas-capa" role="radiogroup" aria-label="Estilo da capa">
              {[['essencial', 'Essencial', 'Sua marca em primeiro lugar'], ['ofertas', 'Ofertas', 'Visual para promoções'], ['novidades', 'Novidades', 'Visual para lançamentos']].map(([valor, titulo, descricao]) => <button key={valor} type="button" role="radio" aria-checked={form.estiloCapa === valor} className={`escolha-capa ${valor} ${form.estiloCapa === valor ? 'selecionada' : ''}`} onClick={() => setForm((atual) => ({ ...atual, estiloCapa: valor }))}><strong>{titulo}</strong><small>{descricao}</small></button>)}
            </div>
          </div>

          <div className="campo">
            <label>Imagem de capa (opcional)</label>
            <div className="capa-upload">
              {usuario?.loja?.capaUrl ? <img src={urlImagem(usuario.loja.capaUrl)} alt="Capa atual do catálogo" /> : <div><Icone nome="imagem" /><span>Use uma foto, uma arte de promoção ou uma imagem da sua marca.</span></div>}
              <div><label className="btn btn-secundario" aria-busy={enviandoCapa}><Icone nome="imagem" /> {enviandoCapa ? 'Enviando...' : 'Escolher imagem'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => enviarCapa(e.target.files?.[0])} disabled={enviandoCapa} /></label>{usuario?.loja?.capaUrl && <button type="button" className="btn btn-fantasma btn-pequeno" onClick={removerCapa} disabled={enviandoCapa}>Usar estilo pronto</button>}</div>
            </div>
            <p className="dica">A imagem é otimizada automaticamente. O título e os botões continuam legíveis por cima dela.</p>
          </div>

          <label className="caixa-marcar">
            <input type="checkbox" checked={podeUsarCatalogo && form.catalogoAtivo} onChange={mudar('catalogoAtivo')} disabled={!podeUsarCatalogo} />
            <span>Catálogo público ativo</span>
          </label>

          <h3 className="titulo-secao" style={{ marginTop: 22 }}>
            <Icone nome="grafico" /> Preferências do painel
          </h3>
          <div className="linha-campos">
            <div className="campo">
              <label>Meta de lucro do mês (R$)</label>
              <input
                inputMode="decimal"
                value={form.metaLucroMensal}
                onChange={mudar('metaLucroMensal')}
                placeholder="Ex: 2000"
              />
              <p className="dica">Deixe vazio para não usar meta.</p>
            </div>
            <div className="campo">
              <label>Produto "parado" após quantos dias sem vender?</label>
              <input
                type="number"
                min="1"
                max="365"
                value={form.diasProdutoParado}
                onChange={mudar('diasProdutoParado')}
              />
              <p className="dica">Só conta produtos que ainda têm estoque.</p>
            </div>
          </div>

          <button type="submit" className="btn btn-primario btn-bloco" disabled={salvando}>
            {salvando ? 'Salvando...' : 'Salvar alterações'}
          </button>
        </section>
      </form>

      {/* ---------- INDICAÇÕES ---------- */}
      <section className="cartao" style={{ marginTop: 14 }}>
        <h2 className="titulo-secao">
          <Icone nome="presente" /> Indique e ganhe
        </h2>
        <p className="texto-suave" style={{ marginBottom: 14 }}>
          Compartilhe seu link. A cada número de amigas que criarem conta por ele, você ganha
          recompensas em dias grátis.
        </p>

        <div className="caixa-link">
          <code>{linkIndicacao}</code>
          <button className="btn btn-primario btn-pequeno" onClick={() => copiar(linkIndicacao, 'indicacao')}>
            <Icone nome={copiado === 'indicacao' ? 'certo' : 'copiar'} />
            {copiado === 'indicacao' ? 'Copiado' : 'Copiar'}
          </button>
        </div>

        {(() => {
          const indicados = usuario?.totalIndicacoes || 0;
          const prox = proximoMarco(indicados);
          const anterior = [...MARCOS_INDICACAO].reverse().find((m) => indicados >= m.indicados);
          const piso = anterior ? anterior.indicados : 0;
          const teto = prox ? prox.indicados : piso;
          const pct = prox ? Math.round(((indicados - piso) / (teto - piso)) * 100) : 100;
          return (
            <>
              <div className="marco-progresso">
                <div className="meta-valores">
                  <strong className="verde">{indicados}</strong>
                  <span>{indicados === 1 ? 'pessoa indicada' : 'pessoas indicadas'}</span>
                </div>
                <div className="meta-barra">
                  <div className="meta-preenchida" style={{ width: `${pct}%` }} />
                </div>
                <p className="meta-legenda">
                  {prox
                    ? `Faltam ${prox.indicados - indicados} para ganhar ${prox.rotulo}.`
                    : '🎉 Você alcançou todos os marcos!'}
                </p>
              </div>

              <div className="marcos-lista">
                {MARCOS_INDICACAO.map((m) => {
                  const conquistado = indicados >= m.indicados;
                  return (
                    <div key={m.indicados} className={`marco-item ${conquistado ? 'conquistado' : ''}`}>
                      <span className="marco-icone">
                        <Icone nome={conquistado ? 'certo' : 'presente'} />
                      </span>
                      <div className="marco-texto">
                        <strong>{m.indicados} indicados</strong>
                        <small>{m.rotulo}</small>
                      </div>
                      {conquistado && <span className="etiqueta etiqueta-lucro">Conquistado</span>}
                    </div>
                  );
                })}
              </div>

              {usuario?.bonusUpgradeMeses > 0 && (
                <p className="dica" style={{ marginTop: 12 }}>
                  Você tem {plural(usuario.bonusUpgradeMeses, 'mês', 'meses')} de upgrade de plano guardado — será
                  aplicado quando os planos entrarem.
                </p>
              )}
            </>
          );
        })()}
      </section>
    </>
  );
}
