import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api, lerErro, dinheiro, urlImagem } from '../api/client.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import CartaoProduto from '../components/CartaoProduto.jsx';
import FormularioProduto from '../components/FormularioProduto.jsx';
import Icone from '../components/Icone.jsx';
import { contem, plural } from '../utils/texto.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';
import CompartilharCatalogo from '../components/CompartilharCatalogo.jsx';
import CardProduto from '../components/CardProduto.jsx';
import LeitorCodigoBarras, { suportaLeitorCodigo } from '../components/LeitorCodigoBarras.jsx';
import ImportarProdutos from '../components/ImportarProdutos.jsx';
import { alternar, selecionarTodos, limpar, removerConcluidos, todosSelecionados, manterVisiveis } from '../utils/selecaoLote.js';
import { temRecursoDoPlano } from '../utils/planos.js';
import { otimizarImagemParaUpload } from '../utils/otimizarImagem.js';

const FILTROS_RAPIDOS = [
  { id: 'todos', rotulo: 'Todos', contador: (dados) => dados?.resumo?.produtosAtivos || 0 },
  { id: 'sem_estoque', rotulo: 'Sem estoque', contador: (dados) => dados?.atalhos?.semEstoque || 0 },
  { id: 'estoque_baixo', rotulo: 'Estoque baixo', contador: (dados) => dados?.atalhos?.estoqueBaixo || 0 },
  { id: 'nunca_vendido', rotulo: 'Nunca vendidos', contador: (dados) => dados?.atalhos?.nuncaVendidos || 0 },
  { id: 'arquivados', rotulo: 'Arquivados', contador: (dados) => dados?.atalhos?.arquivados || 0 },
];

/** TELA DE PRODUTOS (funcionalidade 2) */
export default function Produtos() {
  const { usuario } = useAuth();
  const [parametros, setParametros] = useSearchParams();
  const [produtos, setProdutos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [busca, setBusca] = useState(() => parametros.get('busca') || '');
  const [situacao, setSituacao] = useState('todos');
  const [resumoProdutos, setResumoProdutos] = useState(null);
  const mostrarArquivados = situacao === 'arquivados';

  const [modalForm, setModalForm] = useState(false);
  const [editando, setEditando] = useState(null);
  const [vendendo, setVendendo] = useState(null);
  const [qtdVenda, setQtdVenda] = useState('1');
  const [varianteVenda, setVarianteVenda] = useState('');
  const [canalVenda, setCanalVenda] = useState(CANAIS_VENDA[0]);
  const [formaPagamento, setFormaPagamento] = useState(FORMAS_PAGAMENTO[0]);
  const [clientes, setClientes] = useState([]);
  const [canais, setCanais] = useState(CANAIS_VENDA);
  const [pagamentos, setPagamentos] = useState(FORMAS_PAGAMENTO);
  const [clienteVenda, setClienteVenda] = useState('');
  const [excluindo, setExcluindo] = useState(null);
  const [cardDe, setCardDe] = useState(null);
  const [detalhe, setDetalhe] = useState(null);
  const [movimento, setMovimento] = useState({ tipo: 'entrada', quantidade: '', motivo: '', custoUnitario: '', varianteId: '' });
  const [salvandoMovimento, setSalvandoMovimento] = useState(false);
  const [fotosNovas, setFotosNovas] = useState([]);
  const [enviandoFotos, setEnviandoFotos] = useState(false);
  const [otimizandoFotos, setOtimizandoFotos] = useState(false);
  const [leitorAberto, setLeitorAberto] = useState(false);
  const [importAberto, setImportAberto] = useState(false);
  const [reposicaoAberta, setReposicaoAberta] = useState(false);
  const [produtosReposicao, setProdutosReposicao] = useState([]);
  const [produtoReposicaoId, setProdutoReposicaoId] = useState('');
  const [reposicao, setReposicao] = useState({ quantidade: '', custoUnitario: '', motivo: 'Reposição de estoque', varianteId: '' });
  const [carregandoReposicao, setCarregandoReposicao] = useState(false);
  const [salvandoReposicao, setSalvandoReposicao] = useState(false);
  const [erroReposicao, setErroReposicao] = useState('');
  const [selecao, setSelecao] = useState(() => new Set());
  const [acaoLote, setAcaoLote] = useState(null); // 'categoria' | 'estoqueMinimo' | 'visivel' | 'arquivar'
  const [valorLote, setValorLote] = useState('');
  const [processandoLote, setProcessandoLote] = useState(false);
  const [progressoLote, setProgressoLote] = useState({ feito: 0, total: 0, falhas: 0 });
  const podeImportar = temRecursoDoPlano(usuario, 'importacao');
  const podeGerarCards = temRecursoDoPlano(usuario, 'cards');

  const carregar = useCallback(async () => {
    try {
      const [{ data }, { data: dadosResumo }] = await Promise.all([
        api.get('/produtos', { params: { situacao: situacao === 'todos' ? undefined : situacao } }),
        api.get('/produtos/resumo'),
      ]);
      setProdutos(data.produtos || []);
      setResumoProdutos(dadosResumo);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, [situacao]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  /* Carrega os clientes uma vez, para o seletor na hora da venda. */
  useEffect(() => {
    Promise.all([api.get('/clientes'), api.get('/cadastros')])
      .then(([resClientes, resCadastros]) => {
        setClientes(resClientes.data.clientes || []);
        const canaisAtivos = (resCadastros.data.canais || []).filter((item) => item.ativo).map((item) => item.nome);
        const pagamentosAtivos = (resCadastros.data.pagamentos || []).filter((item) => item.ativo).map((item) => item.nome);
        setCanais(canaisAtivos.length ? canaisAtivos : CANAIS_VENDA);
        setPagamentos(pagamentosAtivos.length ? pagamentosAtivos : FORMAS_PAGAMENTO);
      })
      .catch(() => {}); // sem clientes ainda, o seletor só não aparece
  }, []);

  /* Mostra a mensagem verde por 3 segundos. */
  const avisar = (texto) => {
    setSucesso(texto);
    setTimeout(() => setSucesso(''), 3000);
  };

  const abrirNovo = () => {
    setEditando(null);
    setModalForm(true);
  };

  useEffect(() => {
    if (parametros.get('novo') === '1') {
      abrirNovo();
      setParametros({}, { replace: true });
    }
  }, [parametros, setParametros]);

  const abrirEdicao = (produto) => {
    setEditando(produto);
    setModalForm(true);
  };

  const aoSalvar = () => {
    setModalForm(false);
    setEditando(null);
    avisar(editando ? 'Produto atualizado!' : 'Produto cadastrado!');
    carregar();
  };

  const abrirVenda = (produto) => {
    setQtdVenda('1');
    setVarianteVenda(produto.variantes?.find((item) => item.quantidadeEstoque > 0)?._id || '');
    setCanalVenda(canais[0] || CANAIS_VENDA[0]);
    setFormaPagamento(pagamentos[0] || FORMAS_PAGAMENTO[0]);
    setClienteVenda('');
    setVendendo(produto);
  };

  const confirmarVenda = async () => {
    try {
      const { data } = await api.post(`/produtos/${vendendo._id}/vender`, {
        quantidade: Number(qtdVenda),
        varianteId: varianteVenda || undefined,
        canalVenda,
        formaPagamento,
        clienteId: clienteVenda || undefined,
      });
      setVendendo(null);
      avisar(data.mensagem);
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  const confirmarExclusao = async () => {
    try {
      const { data } = await api.put(`/produtos/${excluindo._id}/arquivar`, { arquivado: !excluindo.arquivado });
      setExcluindo(null);
      setDetalhe(null);
      avisar(data.mensagem);
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  const abrirDetalhes = async (produto) => {
    setDetalhe({ carregando: true, produto });
    setFotosNovas([]);
    setMovimento({ tipo: 'entrada', quantidade: '', motivo: '', custoUnitario: '', varianteId: produto.variantes?.[0]?._id || '' });
    try {
      const { data } = await api.get(`/produtos/${produto._id}/detalhes`);
      setDetalhe(data);
    } catch (e) { setDetalhe(null); setErro(lerErro(e)); }
  };

  const adicionarFotos = async () => {
    if (!fotosNovas.length || !detalhe?.produto?._id) return;
    setEnviandoFotos(true);
    try {
      const dados = new FormData();
      fotosNovas.forEach((arquivo) => dados.append('fotos', arquivo));
      const { data } = await api.post(`/produtos/${detalhe.produto._id}/fotos`, dados);
      setFotosNovas([]);
      avisar(data.mensagem);
      await abrirDetalhes(data.produto);
      await carregar();
    } catch (e) { setErro(lerErro(e)); }
    finally { setEnviandoFotos(false); }
  };

  const escolherFotosExtras = async (event) => {
    const limite = 4 - (detalhe?.produto?.fotos?.length || 0);
    const selecionadas = Array.from(event.target.files || []).slice(0, limite);
    event.target.value = '';
    if (!selecionadas.length) return;
    setOtimizandoFotos(true);
    setErro('');
    try {
      const preparadas = [];
      for (const arquivo of selecionadas) {
        const resultado = await otimizarImagemParaUpload(arquivo);
        preparadas.push(resultado.arquivo);
      }
      setFotosNovas(preparadas);
    } catch (falha) {
      setFotosNovas([]);
      setErro(falha.message || 'Não foi possível preparar uma das fotos.');
    } finally {
      setOtimizandoFotos(false);
    }
  };

  const removerFoto = async (fotoId) => {
    try {
      const { data } = await api.delete(`/produtos/${detalhe.produto._id}/fotos/${fotoId}`);
      avisar(data.mensagem);
      await abrirDetalhes(data.produto);
      await carregar();
    } catch (e) { setErro(lerErro(e)); }
  };

  const registrarMovimento = async (e) => {
    e.preventDefault();
    setSalvandoMovimento(true);
    try {
      const { data } = await api.post(`/produtos/${detalhe.produto._id}/movimentar`, movimento);
      avisar(data.mensagem);
      await carregar();
      await abrirDetalhes(data.produto);
    } catch (e2) { setErro(lerErro(e2)); }
    finally { setSalvandoMovimento(false); }
  };

  const filtrados = produtos.filter((p) => contem(`${p.nome} ${p.sku || ''} ${p.codigoBarras || ''} ${p.marca || ''} ${p.categoria || ''} ${(p.variantes || []).map((v) => `${v.nome} ${v.sku || ''} ${v.codigoBarras || ''}`).join(' ')}`, busca));
  const produtoReposicao = produtosReposicao.find((produto) => produto._id === produtoReposicaoId);

  const selecionarProdutoReposicao = (id, lista = produtosReposicao) => {
    const produto = lista.find((item) => item._id === id);
    setProdutoReposicaoId(id);
    setReposicao((atual) => ({ ...atual, varianteId: produto?.variantes?.[0]?._id || '' }));
  };

  const abrirReposicao = async () => {
    setReposicaoAberta(true);
    setCarregandoReposicao(true);
    setErroReposicao('');
    setReposicao({ quantidade: '', custoUnitario: '', motivo: 'Reposição de estoque', varianteId: '' });
    try {
      const { data } = await api.get('/produtos');
      const lista = (data.produtos || []).filter((produto) => !produto.arquivado);
      setProdutosReposicao(lista);
      selecionarProdutoReposicao(lista[0]?._id || '', lista);
    } catch (e) {
      setErroReposicao(lerErro(e));
    } finally {
      setCarregandoReposicao(false);
    }
  };

  const registrarReposicao = async (e) => {
    e.preventDefault();
    const quantidade = Number(reposicao.quantidade);
    if (!produtoReposicaoId) return setErroReposicao('Escolha o produto que será reposto.');
    if (!Number.isSafeInteger(quantidade) || quantidade < 1) return setErroReposicao('Informe uma quantidade válida.');
    setSalvandoReposicao(true);
    setErroReposicao('');
    try {
      const { data } = await api.post(`/produtos/${produtoReposicaoId}/movimentar`, {
        tipo: 'entrada',
        quantidade,
        custoUnitario: reposicao.custoUnitario,
        motivo: reposicao.motivo || 'Reposição de estoque',
        varianteId: reposicao.varianteId || undefined,
      });
      setReposicaoAberta(false);
      avisar(data.mensagem);
      await carregar();
    } catch (e2) {
      setErroReposicao(lerErro(e2));
    } finally {
      setSalvandoReposicao(false);
    }
  };

  /* ---------- Seleção e edição em massa ---------- */
  const idsFiltrados = filtrados.map((p) => p._id);
  const selecionados = filtrados.filter((p) => selecao.has(p._id));

  // Se a lista mudou (recarregou/filtrou), a seleção só mantém itens visíveis.
  useEffect(() => {
    setSelecao((atual) => manterVisiveis(atual, produtos.map((p) => p._id)));
  }, [produtos]);

  const alternarSelecao = (id) => setSelecao((s) => alternar(s, id));
  const selecionarVisiveis = () => setSelecao((s) => selecionarTodos(s, idsFiltrados));
  const limparSelecao = () => setSelecao(limpar());

  const abrirAcaoLote = (acao) => {
    setValorLote(acao === 'visivel' ? 'true' : acao === 'estoqueMinimo' ? '5' : '');
    setProgressoLote({ feito: 0, total: 0, falhas: 0 });
    setAcaoLote(acao);
  };

  const executarLote = async () => {
    const ids = [...selecao];
    if (!ids.length) return;
    setProcessandoLote(true);
    setErro('');
    setProgressoLote({ feito: 0, total: ids.length, falhas: 0 });

    const arquivar = !mostrarArquivados; // na aba "Em uso" arquiva; em "Arquivados" restaura
    const alteracoes = acaoLote === 'categoria' ? { categoria: valorLote.trim() }
      : acaoLote === 'estoqueMinimo' ? { estoqueMinimo: Number(valorLote) }
      : acaoLote === 'visivel' ? { visivelNoCatalogo: valorLote === 'true' }
      : null;

    // 1) Tenta o endpoint em lote (contrato PUT /produtos/lote).
    try {
      if (acaoLote === 'arquivar') await api.put('/produtos/lote', { ids, arquivar });
      else await api.put('/produtos/lote', { ids, alteracoes });
      setSelecao((s) => removerConcluidos(s, ids));
      avisar('Produtos atualizados!');
      setAcaoLote(null);
      setProcessandoLote(false);
      carregar();
      return;
    } catch (e) {
      const status = e?.response?.status;
      if (status !== 404 && status !== 501) { setErro(lerErro(e)); setProcessandoLote(false); return; }
    }

    // 2) Fallback sem endpoint em lote: arquivar/restaurar já tem rota própria.
    if (acaoLote === 'arquivar') {
      const concluidos = [];
      let falhas = 0;
      for (const id of ids) {
        try { await api.put(`/produtos/${id}/arquivar`, { arquivado: arquivar }); concluidos.push(id); }
        catch { falhas += 1; }
        setProgressoLote((p) => ({ ...p, feito: p.feito + 1, falhas }));
      }
      setSelecao((s) => removerConcluidos(s, concluidos));
      avisar(`${concluidos.length} produto(s) ${arquivar ? 'arquivado(s)' : 'restaurado(s)'}${falhas ? `, ${falhas} falharam` : ''}.`);
      setAcaoLote(null);
      carregar();
    } else {
      setErro('A edição em massa deste campo depende do endpoint em lote do servidor, ainda não disponível nesta versão. O arquivamento em massa já funciona.');
    }
    setProcessandoLote(false);
  };

  if (carregando) return <Carregando texto="Buscando seus produtos..." />;

  return (
    <>
      <div className="cabecalho-pagina produtos-cabecalho">
        <div>
          <h1>Meus produtos</h1>
          <p>{plural(resumoProdutos?.resumo?.produtosAtivos || 0, 'produto ativo', 'produtos ativos')}</p>
        </div>
        <div className="cabecalho-acoes produtos-acoes-topo">
          <button className="btn btn-primario produto-acao-principal" onClick={abrirNovo}>
            <Icone nome="mais" /> Novo produto
          </button>
          {podeImportar && <button className="btn btn-secundario" onClick={() => setImportAberto(true)} aria-label="Importar produtos de um arquivo CSV">
            <Icone nome="subir_arquivo" /> Importar
          </button>}
          <button className="btn btn-secundario" onClick={abrirReposicao} aria-label="Repor estoque">
            <Icone nome="caixa" /> Repor
          </button>
        </div>
      </div>

      {resumoProdutos?.resumo?.produtosAtivos > 0 && <CompartilharCatalogo compacto />}

      {resumoProdutos && (
        <section className="produtos-resumo" aria-label="Resumo do estoque">
          <article><span><Icone nome="dinheiro" /></span><div><small>Investido no estoque</small><strong>{dinheiro(resumoProdutos.resumo.valorInvestido)}</strong><p>{plural(resumoProdutos.resumo.unidadesEmEstoque, 'unidade disponível', 'unidades disponíveis')}</p></div></article>
          <article><span><Icone nome="etiqueta" /></span><div><small>Venda potencial</small><strong>{dinheiro(resumoProdutos.resumo.valorVendaPotencial)}</strong><p>Se vender o estoque atual</p></div></article>
          <article className={resumoProdutos.resumo.lucroPotencial < 0 ? 'negativo' : 'lucro'}><span><Icone nome={resumoProdutos.resumo.lucroPotencial < 0 ? 'caiu' : 'subiu'} /></span><div><small>Lucro potencial</small><strong>{dinheiro(resumoProdutos.resumo.lucroPotencial)}</strong><p>Antes das despesas do negócio</p></div></article>
          <article><span><Icone nome="grafico" /></span><div><small>Margem potencial</small><strong>{Number(resumoProdutos.resumo.margemPotencial || 0).toLocaleString('pt-BR')}%</strong><p>Sobre a venda do estoque</p></div></article>
        </section>
      )}

      <div className="produtos-filtros-rapidos" role="group" aria-label="Filtrar produtos por situação">
        {FILTROS_RAPIDOS.map((filtro) => (
          <button key={filtro.id} className={situacao === filtro.id ? 'ativo' : ''} aria-pressed={situacao === filtro.id} onClick={() => { setSituacao(filtro.id); setSelecao(new Set()); }}>
            <span>{filtro.rotulo}</span><small>{filtro.contador(resumoProdutos)}</small>
          </button>
        ))}
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      {produtos.length > 0 && (
        <div className="barra-busca">
          <Icone nome="busca" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, SKU, código, marca ou categoria"
          />
          {suportaLeitorCodigo() && (
            <button type="button" className="busca-scanner" onClick={() => setLeitorAberto(true)} aria-label="Buscar lendo o código de barras">
              <Icone nome="camera" />
            </button>
          )}
        </div>
      )}

      {selecao.size > 0 && (
        <div className="barra-lote" role="region" aria-label="Ações em massa">
          <div className="barra-lote-info">
            <strong>{selecao.size} selecionado(s)</strong>
            {!todosSelecionados(selecao, idsFiltrados) && (
              <button className="botao-link" onClick={selecionarVisiveis}>Selecionar os {idsFiltrados.length} visíveis</button>
            )}
            <button className="botao-link" onClick={limparSelecao}>Limpar</button>
          </div>
          <div className="barra-lote-acoes">
            <button className="btn btn-secundario btn-pequeno" onClick={() => abrirAcaoLote('categoria')}>Categoria</button>
            <button className="btn btn-secundario btn-pequeno" onClick={() => abrirAcaoLote('estoqueMinimo')}>Estoque mínimo</button>
            <button className="btn btn-secundario btn-pequeno" onClick={() => abrirAcaoLote('visivel')}>Visibilidade</button>
            <button className={`btn btn-pequeno ${mostrarArquivados ? 'btn-primario' : 'btn-perigo'}`} onClick={() => abrirAcaoLote('arquivar')}>
              {mostrarArquivados ? 'Restaurar' : 'Arquivar'}
            </button>
          </div>
        </div>
      )}

      {filtrados.length === 0 ? (
        <div className="vazio">
          <div className="vazio-icone">
            <Icone nome="caixa" />
          </div>
          <h3>{busca ? 'Nenhum produto encontrado' : mostrarArquivados ? 'Nenhum produto arquivado' : situacao !== 'todos' ? 'Nenhum produto neste filtro' : 'Você ainda não tem produtos'}</h3>
          <p>
            {busca
              ? 'Tente buscar por outro nome.'
              : mostrarArquivados ? 'Os produtos arquivados aparecerão aqui.' : situacao !== 'todos' ? 'Seu estoque está em dia para esta situação.' : 'Cadastre o primeiro produto para começar a acompanhar seus lucros.'}
          </p>
          {!busca && situacao === 'todos' && (
            <button className="btn btn-primario" onClick={abrirNovo} style={{ marginTop: 16 }}>
              Cadastrar primeiro produto
            </button>
          )}
        </div>
      ) : (
        <div className="grade-produtos">
          {filtrados.map((produto) => (
            <CartaoProduto
              key={produto._id}
              produto={produto}
              aoEditar={abrirEdicao}
              aoVender={abrirVenda}
              aoExcluir={setExcluindo}
              aoGerarCard={podeGerarCards ? setCardDe : undefined}
              aoDetalhar={abrirDetalhes}
              selecionavel
              selecionado={selecao.has(produto._id)}
              aoAlternarSelecao={alternarSelecao}
            />
          ))}
        </div>
      )}

      {/* Card de produto para WhatsApp / Status / Instagram */}
      <CardProduto produto={cardDe} aoFechar={() => setCardDe(null)} />

      {/* Formulário de cadastro / edição */}
      <Modal
        aberto={modalForm}
        titulo={editando ? 'Editar produto' : 'Novo produto'}
        aoFechar={() => setModalForm(false)}
      >
        <FormularioProduto
          produto={editando}
          aoSalvar={aoSalvar}
          aoCancelar={() => setModalForm(false)}
        />
      </Modal>

      {/* Registrar venda */}
      <Modal aberto={!!vendendo} titulo="Registrar venda" aoFechar={() => setVendendo(null)}>
        {vendendo && (
          <>
            <p style={{ marginBottom: 16 }}>
              <strong>{vendendo.nome}</strong>
              <br />
              <small className="texto-suave">
                {plural(vendendo.quantidadeEstoque, 'unidade disponível', 'unidades disponíveis')}
              </small>
            </p>

            {vendendo.variantes?.length > 0 && <div className="campo"><label>Cor, tamanho ou modelo</label><select value={varianteVenda} onChange={(e) => setVarianteVenda(e.target.value)}>{vendendo.variantes.filter((item) => item.quantidadeEstoque > 0).map((item) => <option key={item._id} value={item._id}>{item.nome} · {item.quantidadeEstoque} disponíveis · {dinheiro(item.precoVenda)}</option>)}</select></div>}

            <div className="campo">
              <label>Quantas unidades você vendeu?</label>
              <input
                type="number"
                min="1"
                max={vendendo.variantes?.length ? vendendo.variantes.find((item) => item._id === varianteVenda)?.quantidadeEstoque || 0 : vendendo.quantidadeEstoque}
                value={qtdVenda}
                onChange={(e) => setQtdVenda(e.target.value)}
              />
            </div>

            <div className="linha-campos">
              <div className="campo">
                <label>Canal da venda</label>
                <select value={canalVenda} onChange={(e) => setCanalVenda(e.target.value)}>
                  {canais.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label>Forma de pagamento</label>
                <select value={formaPagamento} onChange={(e) => setFormaPagamento(e.target.value)}>
                  {pagamentos.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {clientes.length > 0 && (
              <div className="campo">
                <label>Cliente (opcional)</label>
                <select value={clienteVenda} onChange={(e) => setClienteVenda(e.target.value)}>
                  <option value="">Sem cliente</option>
                  {clientes.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="acoes-formulario">
              <button className="btn btn-secundario" onClick={() => setVendendo(null)}>
                Cancelar
              </button>
              <button className="btn btn-primario" onClick={confirmarVenda}>
                Confirmar venda
              </button>
            </div>
          </>
        )}
      </Modal>

      {/* Confirmar exclusão */}
      <Modal aberto={!!detalhe} titulo="Ficha do produto" aoFechar={() => setDetalhe(null)}>
        {detalhe?.carregando ? <Carregando texto="Carregando histórico..." /> : detalhe && <div className="produto-ficha">
          <div className="produto-ficha-topo"><div><h3>{detalhe.produto.nome}</h3><p>{detalhe.produto.sku || detalhe.produto.categoria}</p></div><strong>{detalhe.produto.quantidadeEstoque} {detalhe.produto.unidade || 'un'}</strong></div>
          <div className="produto-galeria"><h4>Fotos do produto</h4><div className="produto-galeria-grade">{detalhe.produto.fotoUrl && <div><img src={urlImagem(detalhe.produto.fotoUrl)} alt="Foto principal" /><small>Principal</small></div>}{(detalhe.produto.fotos || []).map((foto) => <div key={foto._id}><img src={urlImagem(foto.url)} alt={`Foto extra de ${detalhe.produto.nome}`} /><button type="button" onClick={() => removerFoto(foto._id)} aria-label="Remover foto extra">Remover</button></div>)}</div>{!detalhe.produto.arquivado && (detalhe.produto.fotos?.length || 0) < 4 && <div className="produto-galeria-upload"><input type="file" accept="image/*" multiple onChange={escolherFotosExtras} disabled={otimizandoFotos || enviandoFotos} /><button type="button" className="btn btn-secundario btn-pequeno" onClick={adicionarFotos} disabled={!fotosNovas.length || enviandoFotos || otimizandoFotos}>{otimizandoFotos ? 'Otimizando...' : enviandoFotos ? 'Enviando...' : 'Adicionar fotos'}</button><small>As fotos são reduzidas automaticamente antes do envio.</small></div>}</div>
          {detalhe.produto.variantes?.length > 0 && <div className="produto-variantes-resumo">{detalhe.produto.variantes.map((item) => <div key={item._id}><strong>{item.nome}</strong><span>{item.quantidadeEstoque} em estoque · {dinheiro(item.precoVenda)}</span></div>)}</div>}
          <div className="produto-ficha-resumo"><div><small>Faturamento</small><strong>{dinheiro(detalhe.resumo.faturamento)}</strong></div><div><small>Lucro</small><strong>{dinheiro(detalhe.resumo.lucro)}</strong></div><div><small>Vendidos</small><strong>{detalhe.resumo.unidades}</strong></div></div>
          {!detalhe.produto.arquivado && <form className="produto-movimento" onSubmit={registrarMovimento}>
            <h4>Movimentar estoque</h4>
            {detalhe.produto.variantes?.length > 0 && <div className="campo"><label>Variação</label><select value={movimento.varianteId} onChange={(e) => setMovimento((m) => ({ ...m, varianteId: e.target.value }))}>{detalhe.produto.variantes.map((item) => <option key={item._id} value={item._id}>{item.nome} · {item.quantidadeEstoque} em estoque</option>)}</select></div>}
            <div className="linha-campos"><div className="campo"><label>Operação</label><select value={movimento.tipo} onChange={(e) => setMovimento((m) => ({ ...m, tipo: e.target.value }))}><option value="entrada">Entrada</option><option value="saida">Saída</option></select></div><div className="campo"><label>Quantidade</label><input type="number" min="1" required value={movimento.quantidade} onChange={(e) => setMovimento((m) => ({ ...m, quantidade: e.target.value }))} /></div></div>
            {movimento.tipo === 'entrada' && <div className="campo"><label>Novo custo unitário (opcional)</label><input inputMode="decimal" value={movimento.custoUnitario} onChange={(e) => setMovimento((m) => ({ ...m, custoUnitario: e.target.value }))} placeholder="Mantém o custo atual" /></div>}
            <div className="campo"><label>Motivo</label><input value={movimento.motivo} onChange={(e) => setMovimento((m) => ({ ...m, motivo: e.target.value }))} placeholder="Ex: Compra do fornecedor" /></div>
            <button className="btn btn-primario btn-bloco" disabled={salvandoMovimento}>{salvandoMovimento ? 'Registrando...' : 'Registrar movimentação'}</button>
          </form>}
          <div className="produto-historico"><h4>Histórico de estoque</h4>{detalhe.movimentacoes.length === 0 ? <p className="texto-suave">As próximas movimentações aparecerão aqui.</p> : detalhe.movimentacoes.map((item) => <div className="produto-movimento-linha" key={item._id}><span className={item.quantidade >= 0 ? 'entrada' : 'saida'}>{item.quantidade >= 0 ? '+' : ''}{item.quantidade}</span><div><strong>{item.motivo}{item.nomeVariante ? ` · ${item.nomeVariante}` : ''}</strong><small>{new Date(item.data).toLocaleString('pt-BR')} · saldo total {item.saldoAtual}</small></div></div>)}</div>
          <div className="acoes-formulario"><button className="btn btn-secundario" onClick={() => { setDetalhe(null); abrirEdicao(detalhe.produto); }}><Icone nome="editar" /> Editar ficha</button><button className={detalhe.produto.arquivado ? 'btn btn-primario' : 'btn btn-perigo'} onClick={() => setExcluindo(detalhe.produto)}>{detalhe.produto.arquivado ? 'Restaurar' : 'Arquivar'}</button></div>
        </div>}
      </Modal>

      <Modal aberto={!!excluindo} titulo={excluindo?.arquivado ? 'Restaurar produto' : 'Arquivar produto'} aoFechar={() => setExcluindo(null)}>
        {excluindo && (
          <>
            <p style={{ marginBottom: 18 }}>
              {excluindo.arquivado ? 'Restaurar' : 'Arquivar'} <strong>{excluindo.nome}</strong>? O histórico e a imagem serão preservados.
            </p>
            <div className="acoes-formulario">
              <button className="btn btn-secundario" onClick={() => setExcluindo(null)}>
                Cancelar
              </button>
              <button className={excluindo.arquivado ? 'btn btn-primario' : 'btn btn-perigo'} onClick={confirmarExclusao}>
                {excluindo.arquivado ? 'Restaurar produto' : 'Arquivar produto'}
              </button>
            </div>
          </>
        )}
      </Modal>

      <LeitorCodigoBarras
        aberto={leitorAberto}
        aoLer={(codigo) => { setBusca(codigo); setLeitorAberto(false); }}
        aoFechar={() => setLeitorAberto(false)}
      />

      <ImportarProdutos
        aberto={importAberto}
        aoFechar={() => setImportAberto(false)}
        produtosExistentes={produtos}
        aoConcluir={carregar}
      />

      <Modal aberto={reposicaoAberta} titulo="Repor estoque" aoFechar={() => !salvandoReposicao && setReposicaoAberta(false)}>
        {carregandoReposicao ? <Carregando texto="Buscando seus produtos..." /> : (
          <form onSubmit={registrarReposicao}>
            {erroReposicao && <Aviso tipo="erro">{erroReposicao}</Aviso>}
            {produtosReposicao.length === 0 ? (
              <div className="vazio"><span><Icone nome="caixa" /></span><h3>Nenhum produto disponível</h3><p>Cadastre um produto antes de registrar uma reposição.</p></div>
            ) : (
              <>
                <div className="campo">
                  <label>Produto</label>
                  <select value={produtoReposicaoId} onChange={(e) => selecionarProdutoReposicao(e.target.value)} autoFocus>
                    {produtosReposicao.map((produto) => <option key={produto._id} value={produto._id}>{produto.nome} · {produto.quantidadeEstoque} em estoque</option>)}
                  </select>
                </div>
                {produtoReposicao?.variantes?.length > 0 && (
                  <div className="campo">
                    <label>Cor, tamanho ou modelo</label>
                    <select value={reposicao.varianteId} onChange={(e) => setReposicao((atual) => ({ ...atual, varianteId: e.target.value }))} required>
                      {produtoReposicao.variantes.map((variante) => <option key={variante._id} value={variante._id}>{variante.nome} · {variante.quantidadeEstoque} em estoque</option>)}
                    </select>
                  </div>
                )}
                <div className="linha-campos">
                  <div className="campo"><label>Quantidade recebida</label><input type="number" min="1" step="1" required value={reposicao.quantidade} onChange={(e) => setReposicao((atual) => ({ ...atual, quantidade: e.target.value }))} placeholder="Ex: 10" /></div>
                  <div className="campo"><label>Novo custo unitário (opcional)</label><input inputMode="decimal" value={reposicao.custoUnitario} onChange={(e) => setReposicao((atual) => ({ ...atual, custoUnitario: e.target.value }))} placeholder="Mantém o custo atual" /></div>
                </div>
                <div className="campo"><label>Motivo</label><input value={reposicao.motivo} onChange={(e) => setReposicao((atual) => ({ ...atual, motivo: e.target.value }))} maxLength="160" /></div>
              </>
            )}
            <div className="acoes-formulario">
              <button type="button" className="btn btn-secundario" onClick={() => setReposicaoAberta(false)} disabled={salvandoReposicao}>Cancelar</button>
              {produtosReposicao.length > 0 && <button className="btn btn-primario" disabled={salvandoReposicao}>{salvandoReposicao ? 'Registrando...' : 'Confirmar entrada'}</button>}
            </div>
          </form>
        )}
      </Modal>

      {/* Ação em massa */}
      <Modal
        aberto={!!acaoLote}
        titulo={
          acaoLote === 'categoria' ? 'Mudar categoria em massa'
          : acaoLote === 'estoqueMinimo' ? 'Mudar estoque mínimo em massa'
          : acaoLote === 'visivel' ? 'Mudar visibilidade em massa'
          : mostrarArquivados ? 'Restaurar em massa' : 'Arquivar em massa'
        }
        aoFechar={() => !processandoLote && setAcaoLote(null)}
      >
        <p style={{ marginBottom: 14 }}>Vai afetar <strong>{selecao.size} produto(s)</strong>.</p>

        {acaoLote === 'categoria' && (
          <div className="campo"><label>Nova categoria</label><input value={valorLote} onChange={(e) => setValorLote(e.target.value)} placeholder="Ex: Maquiagem" autoFocus /></div>
        )}
        {acaoLote === 'estoqueMinimo' && (
          <div className="campo"><label>Novo estoque mínimo</label><input type="number" min="0" value={valorLote} onChange={(e) => setValorLote(e.target.value)} autoFocus /></div>
        )}
        {acaoLote === 'visivel' && (
          <div className="campo"><label>No catálogo público</label><select value={valorLote} onChange={(e) => setValorLote(e.target.value)}><option value="true">Mostrar</option><option value="false">Ocultar</option></select></div>
        )}
        {acaoLote === 'arquivar' && (
          <p className="dica">Preço, custo e estoque não são alterados. O histórico é preservado.</p>
        )}

        {processandoLote && progressoLote.total > 0 && (
          <p className="dica" aria-live="polite">Processando {progressoLote.feito}/{progressoLote.total}{progressoLote.falhas ? ` · ${progressoLote.falhas} falha(s)` : ''}…</p>
        )}

        <div className="acoes-formulario">
          <button className="btn btn-secundario" onClick={() => setAcaoLote(null)} disabled={processandoLote}>Cancelar</button>
          <button
            className="btn btn-primario"
            onClick={executarLote}
            disabled={processandoLote || (acaoLote === 'categoria' && !valorLote.trim()) || (acaoLote === 'estoqueMinimo' && valorLote === '')}
          >
            {processandoLote ? 'Aplicando...' : 'Confirmar'}
          </button>
        </div>
      </Modal>
    </>
  );
}
