import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { api, dinheiro, lerErro, urlImagem } from '../api/client.js';
import { mesAtual, moverMes, rotuloMes, ehFuturo, inicioDoMes, fimDoMes, dataHora } from '../utils/datas.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';
import { plural } from '../utils/texto.js';
import Aviso from '../components/Aviso.jsx';
import Carregando from '../components/Carregando.jsx';
import Icone from '../components/Icone.jsx';
import Modal from '../components/Modal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { compartilharReciboPdf } from '../utils/gerarReciboPdf.js';
import AjudaInfo from '../components/AjudaInfo.jsx';

export default function Vendas() {
  const { usuario } = useAuth();
  const [parametros, setParametros] = useSearchParams();
  const local = useLocation();
  const navegar = useNavigate();
  const [pedidoConvertendo, setPedidoConvertendo] = useState(null);
  const [periodo, setPeriodo] = useState(mesAtual);
  const [dados, setDados] = useState(null);
  const [produtos, setProdutos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [canais, setCanais] = useState(CANAIS_VENDA);
  const [pagamentos, setPagamentos] = useState(FORMAS_PAGAMENTO);
  const [canaisFiltro, setCanaisFiltro] = useState(CANAIS_VENDA);
  const [pagamentosFiltro, setPagamentosFiltro] = useState(FORMAS_PAGAMENTO);
  const [categoriasFiltro, setCategoriasFiltro] = useState([]);
  const [metodosPagamento, setMetodosPagamento] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [novaVenda, setNovaVenda] = useState(false);
  const [desfazendo, setDesfazendo] = useState(null);
  const [removendoSemEstoque, setRemovendoSemEstoque] = useState(null);
  const [produtoId, setProdutoId] = useState('');
  const [varianteId, setVarianteId] = useState('');
  const [quantidade, setQuantidade] = useState('1');
  const [buscaProduto, setBuscaProduto] = useState('');
  const [itens, setItens] = useState([]);
  const [valorCombinado, setValorCombinado] = useState('');
  const [freteCobrado, setFreteCobrado] = useState('');
  const [custoFrete, setCustoFrete] = useState('');
  const [outrosCustos, setOutrosCustos] = useState('');
  const [dataVenda, setDataVenda] = useState('');
  const [observacao, setObservacao] = useState('');
  const [canal, setCanal] = useState(CANAIS_VENDA[0]);
  const [pagamento, setPagamento] = useState(FORMAS_PAGAMENTO[0]);
  const [modoPagamento, setModoPagamento] = useState('imediato');
  const [segundoPagamento, setSegundoPagamento] = useState(FORMAS_PAGAMENTO[1]);
  const [valorPrimeiraParte, setValorPrimeiraParte] = useState('');
  const [vencimento, setVencimento] = useState('');
  const [parcelas, setParcelas] = useState('2');
  const [primeiroVencimento, setPrimeiroVencimento] = useState('');
  const [recebendo, setRecebendo] = useState(null);
  const [valorRecebimento, setValorRecebimento] = useState('');
  const [salvandoRecebimento, setSalvandoRecebimento] = useState(false);
  const [clienteId, setClienteId] = useState('');
  const [salvando, setSalvando] = useState(false);
  const filtrosVazios = { busca: '', canal: 'todos', pagamento: 'todos', categoria: 'todos' };
  const [filtros, setFiltros] = useState(filtrosVazios);
  const [filtrosRascunho, setFiltrosRascunho] = useState(filtrosVazios);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  const carregarVendas = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const { data } = await api.get('/vendas/balanco', {
        params: {
          inicio: inicioDoMes(periodo.ano, periodo.mes).toISOString(),
          fim: fimDoMes(periodo.ano, periodo.mes).toISOString(),
          busca: filtros.busca || undefined,
          canal: filtros.canal === 'todos' ? undefined : filtros.canal,
          pagamento: filtros.pagamento === 'todos' ? undefined : filtros.pagamento,
          categoria: filtros.categoria === 'todos' ? undefined : filtros.categoria,
        },
      });
      setDados(data);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, [periodo, filtros]);

  useEffect(() => { carregarVendas(); }, [carregarVendas]);

  useEffect(() => {
    Promise.all([api.get('/produtos'), api.get('/clientes'), api.get('/cadastros')])
      .then(([resProdutos, resClientes, resCadastros]) => {
        setProdutos(resProdutos.data.produtos || []);
        setClientes(resClientes.data.clientes || []);
        const canaisAtivos = (resCadastros.data.canais || []).filter((item) => item.ativo).map((item) => item.nome);
        const pagamentosAtivos = (resCadastros.data.pagamentos || []).filter((item) => item.ativo).map((item) => item.nome);
        setCanais(canaisAtivos.length ? canaisAtivos : CANAIS_VENDA);
        setPagamentos(pagamentosAtivos.length ? pagamentosAtivos : FORMAS_PAGAMENTO);
        setCanaisFiltro((resCadastros.data.canais || []).map((item) => item.nome));
        setPagamentosFiltro((resCadastros.data.pagamentos || []).map((item) => item.nome));
        setCategoriasFiltro((resCadastros.data.categorias || []).map((item) => item.nome));
        setMetodosPagamento(resCadastros.data.pagamentos || []);
      })
      .catch(() => {});
  }, []);

  const produtoSelecionado = useMemo(
    () => produtos.find((produto) => produto._id === produtoId),
    [produtos, produtoId]
  );
  const varianteSelecionada = produtoSelecionado?.variantes?.find((item) => item._id === varianteId);
  const estoqueDisponivel = varianteSelecionada?.quantidadeEstoque ?? produtoSelecionado?.quantidadeEstoque ?? 0;
  const produtosFiltrados = produtos.filter((produto) => produto.quantidadeEstoque > 0 &&
    `${produto.nome} ${produto.sku || ''} ${produto.codigoBarras || ''}`.toLocaleLowerCase('pt-BR')
      .includes(buscaProduto.toLocaleLowerCase('pt-BR')));
  const prepararItemSelecionado = () => {
    if (!produtoSelecionado || !produtosFiltrados.some((item) => item._id === produtoId)) {
      return { erro: 'Escolha um produto com estoque.' };
    }
    if (produtoSelecionado.variantes?.length && !varianteSelecionada) {
      return { erro: 'Escolha a opção do produto.' };
    }

    const qtd = Number(quantidade);
    const chave = `${produtoId}:${varianteId}`;
    const anterior = itens.find((item) => item.chave === chave)?.quantidade || 0;
    if (!Number.isSafeInteger(qtd) || qtd < 1 || qtd + anterior > estoqueDisponivel) {
      return { erro: `Quantidade inválida. Há ${Math.max(0, estoqueDisponivel - anterior)} disponíveis.` };
    }

    return { item: {
      chave, produtoId, varianteId: varianteId || null, quantidade: qtd,
      nome: produtoSelecionado.nome, nomeVariante: varianteSelecionada?.nome || '',
      precoVenda: varianteSelecionada?.precoVenda ?? produtoSelecionado.precoVenda,
      precoCusto: varianteSelecionada?.precoCusto ?? produtoSelecionado.precoCusto,
      estoque: estoqueDisponivel,
    } };
  };

  const combinarItem = (lista, novoItem) => {
    const existente = lista.find((item) => item.chave === novoItem.chave);
    return existente
      ? lista.map((item) => item.chave === novoItem.chave
        ? { ...item, quantidade: item.quantidade + novoItem.quantidade }
        : item)
      : [...lista, novoItem];
  };

  const itemAtualParaPrevia = prepararItemSelecionado().item;
  const itensParaPrevia = itemAtualParaPrevia ? combinarItem(itens, itemAtualParaPrevia) : itens;
  const subtotalCarrinho = itensParaPrevia.reduce((total, item) => total + item.quantidade * item.precoVenda, 0);
  const valorCombinadoNumero = valorCombinado.trim() === ''
    ? subtotalCarrinho
    : Number(valorCombinado.replace(',', '.'));
  const valorCombinadoValido = Number.isFinite(valorCombinadoNumero)
    && valorCombinadoNumero >= 0;
  const valorProdutosPrevisto = valorCombinadoValido ? valorCombinadoNumero : subtotalCarrinho;
  const descontoCalculado = Math.max(0, subtotalCarrinho - valorProdutosPrevisto);
  const acrescimoCalculado = Math.max(0, valorProdutosPrevisto - subtotalCarrinho);
  const totalPrevisto = valorProdutosPrevisto + (Number(String(freteCobrado).replace(',', '.')) || 0);
  const custoProdutosPrevisto = itensParaPrevia.reduce(
    (total, item) => total + item.quantidade * (item.precoCusto || 0), 0
  );
  const centavosPrimeiraParte = Math.round((Number(String(valorPrimeiraParte).replace(',', '.')) || 0) * 100);
  const centavosTotalPrevisto = Math.round(totalPrevisto * 100);
  const restanteDividido = Math.max(0, (centavosTotalPrevisto - centavosPrimeiraParte) / 100);
  const metodoPrincipal = metodosPagamento.find((item) => item.nome === pagamento);
  const taxaPrevista = metodoPrincipal && modoPagamento !== 'dividido'
    ? Math.round(centavosTotalPrevisto * (metodoPrincipal.taxaPercentual || 0) / 100) / 100 + (metodoPrincipal.taxaFixa || 0)
    : null;
  const lucroProdutosPrevisto = valorProdutosPrevisto - custoProdutosPrevisto;
  const lucroFinalPrevisto = totalPrevisto - custoProdutosPrevisto
    - (Number(String(custoFrete).replace(',', '.')) || 0)
    - (Number(String(outrosCustos).replace(',', '.')) || 0)
    - (taxaPrevista || 0);

  const adicionarItem = () => {
    const resultado = prepararItemSelecionado();
    if (resultado.erro) return setErro(resultado.erro);
    setItens((lista) => combinarItem(lista, resultado.item));
    setProdutoId('');
    setVarianteId('');
    setQuantidade('1');
    setErro('');
  };

  const abrirNovaVenda = () => {
    const primeiroDisponivel = produtos.find((produto) => produto.quantidadeEstoque > 0);
    setProdutoId(primeiroDisponivel?._id || '');
    setVarianteId(primeiroDisponivel?.variantes?.find((item) => item.quantidadeEstoque > 0)?._id || '');
    setQuantidade('1');
    setBuscaProduto('');
    setItens([]);
    setValorCombinado(''); setFreteCobrado(''); setCustoFrete(''); setOutrosCustos('');
    setDataVenda(''); setObservacao('');
    setCanal(canais[0] || CANAIS_VENDA[0]);
    setPagamento(pagamentos[0] || FORMAS_PAGAMENTO[0]);
    setModoPagamento('imediato'); setSegundoPagamento(pagamentos[1] || pagamentos[0] || FORMAS_PAGAMENTO[1]);
    setValorPrimeiraParte(''); setVencimento(''); setParcelas('2'); setPrimeiroVencimento('');
    setClienteId('');
    setPedidoConvertendo(null);
    setNovaVenda(true);
  };

  useEffect(() => {
    if (parametros.get('nova') === '1' && produtos.length > 0) {
      abrirNovaVenda();
      setParametros({}, { replace: true });
    }
  }, [parametros, produtos, setParametros]);

  // Conversão de um pedido do catálogo: abre a Nova venda já com os itens.
  useEffect(() => {
    const pedido = local.state?.pedido;
    if (!pedido || produtos.length === 0) return;
    abrirNovaVenda();
    const carrinho = [];
    const faltando = [];
    for (const item of pedido.itens) {
      const produto = produtos.find((p) => p._id === item.produtoId);
      if (!produto) { faltando.push('um produto removido'); continue; }
      const variante = item.varianteId ? produto.variantes?.find((v) => v._id === item.varianteId) : null;
      const estoque = variante?.quantidadeEstoque ?? produto.quantidadeEstoque ?? 0;
      if (estoque < 1) { faltando.push(produto.nome); continue; }
      carrinho.push({
        chave: `${item.produtoId}:${item.varianteId || ''}`,
        produtoId: item.produtoId, varianteId: item.varianteId || null,
        quantidade: Math.min(item.quantidade, estoque),
        nome: produto.nome, nomeVariante: variante?.nome || '',
        precoVenda: variante?.precoVenda ?? produto.precoVenda,
        precoCusto: variante?.precoCusto ?? produto.precoCusto,
        estoque,
      });
    }
    setItens(carrinho);
    setProdutoId('');
    setVarianteId('');
    setObservacao(`Pedido do catálogo — ${pedido.nomeCliente}`);
    setPedidoConvertendo(pedido.id);
    if (faltando.length) setErro(`Sem estoque para: ${faltando.join(', ')}. Confira antes de confirmar.`);
    navegar('.', { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local.state, produtos]);

  const confirmarVenda = async () => {
    let itensDaVenda = itens;
    if (produtoId || !itens.length) {
      const resultado = prepararItemSelecionado();
      if (resultado.erro) return setErro(resultado.erro);
      itensDaVenda = combinarItem(itens, resultado.item);
    }
    if (!itensDaVenda.length) return setErro('Escolha pelo menos um produto para a venda.');
    if (!valorCombinadoValido) return setErro('Informe um valor final válido, maior ou igual a R$ 0,00.');
    const pagamentoDetalhado = modoPagamento === 'dividido'
      ? { modo: 'dividido', partes: [
        { formaPagamento: pagamento, valor: valorPrimeiraParte },
        { formaPagamento: segundoPagamento, valor: restanteDividido.toFixed(2) },
      ] }
      : modoPagamento === 'fiado' ? { modo: 'fiado', vencimento }
        : modoPagamento === 'parcelado' ? { modo: 'parcelado', parcelas: Number(parcelas), primeiroVencimento }
          : { modo: 'imediato' };
    setSalvando(true);
    setErro('');
    try {
      const { data } = await api.post('/vendas', {
        itens: itensDaVenda.map(({ produtoId: id, varianteId: variante, quantidade: qtd }) => ({ produtoId: id, varianteId: variante, quantidade: qtd })),
        canalVenda: canal,
        formaPagamento: pagamento,
        clienteId: clienteId || undefined,
        desconto: descontoCalculado.toFixed(2), acrescimo: acrescimoCalculado.toFixed(2),
        freteCobrado: freteCobrado || '0',
        custoFrete: custoFrete || '0', outrosCustos: outrosCustos || '0',
        data: dataVenda ? new Date(dataVenda).toISOString() : undefined, observacao,
        pagamentoDetalhado,
        pedidoId: pedidoConvertendo || undefined,
      });
      setNovaVenda(false);
      setPedidoConvertendo(null);
      setSucesso(data.mensagem);
      setTimeout(() => setSucesso(''), 3000);
      api.get('/produtos').then(({ data: resposta }) => setProdutos(resposta.produtos || [])).catch(() => {});
      await carregarVendas();
      window.dispatchEvent(new Event('vendas-alteradas'));
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarDesfazer = async () => {
    try {
      const { data } = await api.delete(`/vendas/${desfazendo._id}`);
      setDesfazendo(null);
      setSucesso(data.mensagem);
      setTimeout(() => setSucesso(''), 3000);
      await carregarVendas();
      api.get('/produtos').then(({ data: resposta }) => setProdutos(resposta.produtos || [])).catch(() => {});
      window.dispatchEvent(new Event('vendas-alteradas'));
    } catch (e) {
      if (e.response?.data?.codigo === 'ESTORNO_ESTOQUE_INDEFINIDO') {
        setRemovendoSemEstoque(desfazendo);
        setDesfazendo(null);
        return;
      }
      setDesfazendo(null);
      setErro(lerErro(e));
    }
  };

  const confirmarRemocaoSemEstoque = async () => {
    try {
      const { data } = await api.delete(`/vendas/${removendoSemEstoque._id}`, {
        params: { semReporEstoque: true },
      });
      setRemovendoSemEstoque(null);
      setSucesso(data.mensagem);
      setTimeout(() => setSucesso(''), 3000);
      await carregarVendas();
      api.get('/produtos').then(({ data: resposta }) => setProdutos(resposta.produtos || [])).catch(() => {});
      window.dispatchEvent(new Event('vendas-alteradas'));
    } catch (e) {
      setRemovendoSemEstoque(null);
      setErro(lerErro(e));
    }
  };

  const confirmarRecebimento = async () => {
    if (!recebendo) return;
    setSalvandoRecebimento(true);
    setErro('');
    try {
      const { data } = await api.post(`/vendas/${recebendo.vendaId}/pagamentos/${recebendo.parteId}/receber`, { valor: valorRecebimento });
      setRecebendo(null);
      setSucesso(data.mensagem);
      await carregarVendas();
      window.dispatchEvent(new Event('vendas-alteradas'));
    } catch (e) { setErro(lerErro(e)); }
    finally { setSalvandoRecebimento(false); }
  };

  const baixarRecibo = async (venda) => {
    try { await compartilharReciboPdf(venda, usuario?.loja?.nome || usuario?.nome || 'Minha loja'); }
    catch (e) { setErro(e.message || 'Não foi possível gerar o comprovante.'); }
  };

  const resumo = dados?.resumo || {};
  const vendas = dados?.vendas || [];
  const filtrosAtivos = Object.entries(filtros).filter(([chave, valor]) => chave === 'busca' ? Boolean(valor.trim()) : valor !== 'todos');
  const aplicarFiltros = (e) => {
    e?.preventDefault();
    setFiltros({ ...filtrosRascunho, busca: filtrosRascunho.busca.trim() });
    setFiltrosAbertos(false);
  };
  const limparFiltros = () => {
    setFiltros(filtrosVazios);
    setFiltrosRascunho(filtrosVazios);
  };
  const removerFiltro = (chave) => {
    const valor = chave === 'busca' ? '' : 'todos';
    setFiltros((atual) => ({ ...atual, [chave]: valor }));
    setFiltrosRascunho((atual) => ({ ...atual, [chave]: valor }));
  };

  return (
    <>
      <div className="cabecalho-pagina vendas-cabecalho">
        <div>
          <h1>Vendas</h1>
        </div>
        <button className="btn btn-primario" onClick={abrirNovaVenda}>
          <Icone nome="mais" /> Nova venda
        </button>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      <section className="cartao vendas-ferramentas" aria-label="Período e filtros do histórico">
        <div className="vendas-ferramentas-linha">
          <div className="vendas-periodo">
            <button className="seta-mes" onClick={() => setPeriodo(moverMes(periodo, -1))} aria-label="Mês anterior">
              <Icone nome="esquerda" />
            </button>
            <div>
              <small>Período</small>
              <strong>{rotuloMes(periodo.ano, periodo.mes)}</strong>
            </div>
            <button className="seta-mes" onClick={() => setPeriodo(moverMes(periodo, 1))}
              disabled={ehFuturo(moverMes(periodo, 1))} aria-label="Próximo mês">
              <Icone nome="direita" />
            </button>
          </div>
          <div className="vendas-filtros-barra">
            <button className={`btn btn-secundario ${filtrosAtivos.length ? 'tem-filtros' : ''}`} onClick={() => setFiltrosAbertos((aberto) => !aberto)} aria-expanded={filtrosAbertos}>
              <Icone nome="busca" /> Filtrar histórico {filtrosAtivos.length > 0 && <b>{filtrosAtivos.length}</b>}
            </button>
            {filtrosAtivos.length > 0 && <button className="botao-link" onClick={limparFiltros}>Limpar filtros</button>}
          </div>
        </div>

        {filtrosAbertos && <form className="cartao vendas-filtros-painel" onSubmit={aplicarFiltros}>
          <div className="campo vendas-filtro-busca"><label htmlFor="busca-historico">Buscar no histórico</label><input id="busca-historico" type="search" value={filtrosRascunho.busca} onChange={(e) => setFiltrosRascunho((atual) => ({ ...atual, busca: e.target.value }))} placeholder="Produto, cliente ou observação" autoFocus /></div>
          <div className="campo"><label htmlFor="filtro-canal">Canal</label><select id="filtro-canal" value={filtrosRascunho.canal} onChange={(e) => setFiltrosRascunho((atual) => ({ ...atual, canal: e.target.value }))}><option value="todos">Todos os canais</option>{canaisFiltro.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
          <div className="campo"><label htmlFor="filtro-pagamento">Pagamento</label><select id="filtro-pagamento" value={filtrosRascunho.pagamento} onChange={(e) => setFiltrosRascunho((atual) => ({ ...atual, pagamento: e.target.value }))}><option value="todos">Todos os pagamentos</option>{pagamentosFiltro.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
          <div className="campo"><label htmlFor="filtro-categoria">Categoria</label><select id="filtro-categoria" value={filtrosRascunho.categoria} onChange={(e) => setFiltrosRascunho((atual) => ({ ...atual, categoria: e.target.value }))}><option value="todos">Todas as categorias</option>{categoriasFiltro.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
          <div className="vendas-filtros-acoes"><button type="button" className="btn btn-fantasma" onClick={() => setFiltrosAbertos(false)}>Cancelar</button><button className="btn btn-primario"><Icone nome="busca" /> Aplicar filtros</button></div>
        </form>}

        {filtrosAtivos.length > 0 && <div className="vendas-filtros-chips">
          {filtrosAtivos.map(([chave, valor]) => <button key={chave} onClick={() => removerFiltro(chave)} aria-label={`Remover filtro ${valor}`}><span>{chave === 'busca' ? `Busca: ${valor}` : valor}</span><Icone nome="fechar" /></button>)}
        </div>}
      </section>

      {carregando ? <Carregando texto="Carregando vendas..." /> : (
        <>
          <section className="vendas-resumo">
            <div className="cartao vendas-resumo-item destaque">
              <small>Faturamento</small>
              <strong>{dinheiro(resumo.faturamento || 0)}</strong>
            </div>
            <div className="cartao vendas-resumo-item lucro">
              <small>Lucro dos produtos</small>
              <strong>{dinheiro(resumo.composicaoLucro?.lucroProdutos ?? resumo.lucro ?? 0)}</strong>
              {Math.abs((resumo.composicaoLucro?.lucroProdutos || 0) - (resumo.lucro || 0)) >= 0.01 && (
                <span>Após custos da venda: {dinheiro(resumo.lucro || 0)}</span>
              )}
            </div>
            <div className="cartao vendas-resumo-item">
              <small>Vendas</small>
              <strong>{resumo.numeroVendas || 0}</strong>
              <span>{plural(resumo.unidades || 0, 'unidade', 'unidades')}</span>
            </div>
          </section>

          {vendas.length === 0 ? (
            <div className="vazio vendas-vazio">
              <div className="vazio-icone"><Icone nome="carrinho" /></div>
              <h3>{filtrosAtivos.length ? 'Nenhuma venda encontrada' : 'Nenhuma venda neste mês'}</h3>
              <p>{filtrosAtivos.length ? 'Tente retirar algum filtro ou buscar por outro termo.' : 'Registre uma venda para começar seu histórico.'}</p>
              {filtrosAtivos.length ? <button className="btn btn-secundario" onClick={limparFiltros}>Limpar filtros</button> : <button className="btn btn-primario" onClick={abrirNovaVenda}><Icone nome="mais" /> Nova venda</button>}
            </div>
          ) : (
            <section className="historico-vendas">
              <div className="historico-vendas-titulo">
                <div>
                  <h2>Histórico de vendas</h2>
                  <p>{plural(vendas.length, 'transação registrada', 'transações registradas')}</p>
                </div>
              </div>
              <div className="vendas-grade">
                {vendas.map((venda) => (
                  <article className="cartao venda-cartao" key={venda._id}>
                    <div className="venda-cartao-topo">
                      {venda.fotoProduto ? (
                        <img src={urlImagem(venda.fotoProduto)} alt="" loading="lazy" />
                      ) : (
                        <span className="venda-sem-foto"><Icone nome="dinheiro" /></span>
                      )}
                      <div className="venda-cartao-identidade">
                        <h3>{venda.nomeProduto}{venda.nomeVariante ? ` · ${venda.nomeVariante}` : ''}</h3>
                        <p><Icone nome="calendario" /> {dataHora(venda.data)}</p>
                      </div>
                      <span className="venda-quantidade">{venda.quantidade}×</span>
                    </div>

                    <div className="venda-cartao-valores">
                      <div>
                        <small>Valor total</small>
                        <strong>{dinheiro(venda.faturamento)}</strong>
                      </div>
                      <div className="venda-lucro-box">
                        <small>Lucro dos produtos</small>
                        <strong>{dinheiro(venda.composicaoLucro?.lucroProdutos ?? venda.lucro)}</strong>
                        {Math.abs((venda.composicaoLucro?.lucroProdutos ?? venda.lucro) - venda.lucro) >= 0.01 && <span>Após custos: {dinheiro(venda.lucro)}</span>}
                      </div>
                    </div>
                    {venda.pagamentos?.length > 0 && <div className="venda-pagamentos-historico">
                      {venda.valorPendente > 0 ? <strong className="venda-pendente">A receber: {dinheiro(venda.valorPendente)}</strong> : <strong className="venda-quitada">Pagamento recebido</strong>}
                      {venda.taxaPagamento > 0 && <small>Taxas: {dinheiro(venda.taxaPagamento)} já descontadas do lucro</small>}
                      {venda.pagamentos.filter((parte) => parte.valor - parte.recebido > 0.009).map((parte) => <div key={parte._id}>
                        <span>{parte.formaPagamento} · {parte.vencimento ? `vence ${new Date(parte.vencimento).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}` : 'sem vencimento'}</span>
                        <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => { setRecebendo({ vendaId: venda._id, parteId: parte._id, pendente: Math.round((parte.valor - parte.recebido) * 100) / 100, forma: parte.formaPagamento }); setValorRecebimento((Math.round((parte.valor - parte.recebido) * 100) / 100).toFixed(2)); }}>Receber {dinheiro(parte.valor - parte.recebido)}</button>
                      </div>)}
                    </div>}
                    {venda.itens?.length > 0 && <details className="venda-itens-historico">
                      <summary>Ver {plural(venda.itens.length, 'item', 'itens')} da venda</summary>
                      {venda.itens.map((item, indice) => <div key={`${item.produto}-${indice}`}>
                        <span>{item.quantidade}× {item.nomeProduto}{item.nomeVariante ? ` · ${item.nomeVariante}` : ''}</span>
                        <strong>{dinheiro(item.lucro)} <small>de lucro</small></strong>
                      </div>)}
                    </details>}
                    {venda.composicaoLucro && <details className="venda-composicao-lucro">
                      <summary>Como o lucro foi calculado</summary>
                      <div><span>Venda dos produtos</span><strong>{dinheiro(venda.composicaoLucro.subtotalProdutos)}</strong></div>
                      <div><span>Custo dos produtos</span><strong>− {dinheiro(venda.composicaoLucro.custoProdutos)}</strong></div>
                      {venda.composicaoLucro.desconto > 0 && <div><span>Desconto dado</span><strong>− {dinheiro(venda.composicaoLucro.desconto)}</strong></div>}
                      {venda.composicaoLucro.acrescimo > 0 && <div><span>Acréscimo no preço</span><strong>+ {dinheiro(venda.composicaoLucro.acrescimo)}</strong></div>}
                      {venda.composicaoLucro.freteCobrado > 0 && <div><span>Frete cobrado</span><strong>+ {dinheiro(venda.composicaoLucro.freteCobrado)}</strong></div>}
                      {venda.composicaoLucro.custoFrete > 0 && <div><span>Custo do frete</span><strong>− {dinheiro(venda.composicaoLucro.custoFrete)}</strong></div>}
                      {venda.composicaoLucro.taxaPagamento > 0 && <div><span>Taxa de pagamento</span><strong>− {dinheiro(venda.composicaoLucro.taxaPagamento)}</strong></div>}
                      {venda.composicaoLucro.outrosCustos > 0 && <div><span>Outros custos</span><strong>− {dinheiro(venda.composicaoLucro.outrosCustos)}</strong></div>}
                      <div className="venda-composicao-total"><span>Lucro final</span><strong>{dinheiro(venda.composicaoLucro.lucroFinal)}</strong></div>
                      {Math.abs(venda.composicaoLucro.divergencia) >= 0.01 && <p className="venda-divergencia">Encontramos uma divergência neste registro. Fale com o suporte para corrigirmos sem alterar o estoque.</p>}
                    </details>}

                    <div className="venda-cartao-meta">
                      <span>{venda.canalVenda}</span>
                      <span>{venda.modoPagamento === 'dividido' ? 'Pagamento dividido' : venda.formaPagamento}</span>
                      {venda.nomeCliente && <span>{venda.nomeCliente}</span>}
                      <button type="button" className="venda-recibo-botao" onClick={() => baixarRecibo(venda)} title="Compartilhar comprovante em PDF">Recibo</button>
                      <button onClick={() => setDesfazendo(venda)} aria-label="Desfazer venda" title="Desfazer venda">
                        <Icone nome="lixeira" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <Modal aberto={novaVenda} titulo="Registrar nova venda" aoFechar={() => setNovaVenda(false)}>
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <div className="campo"><label htmlFor="busca-venda">Buscar produto</label><input id="busca-venda" type="search" value={buscaProduto} onChange={(e) => { setBuscaProduto(e.target.value); setProdutoId(''); setVarianteId(''); }} placeholder="Nome, SKU ou código de barras" /></div>
        <div className="campo">
          <label>Produto</label>
          <select value={produtosFiltrados.some((item) => item._id === produtoId) ? produtoId : ''} onChange={(e) => { const id = e.target.value; setProdutoId(id); setVarianteId(produtos.find((item) => item._id === id)?.variantes?.find((item) => item.quantidadeEstoque > 0)?._id || ''); }}>
            <option value="">Escolha um produto</option>
            {produtosFiltrados.map((produto) => (
              <option key={produto._id} value={produto._id}>
                {produto.nome} · {produto.quantidadeEstoque} em estoque
              </option>
            ))}
          </select>
        </div>
        {produtoSelecionado?.variantes?.length > 0 && <div className="campo"><label>Cor, tamanho ou modelo</label><select value={varianteId} onChange={(e) => setVarianteId(e.target.value)}>{produtoSelecionado.variantes.filter((item) => item.quantidadeEstoque > 0).map((item) => <option key={item._id} value={item._id}>{item.nome} · {item.quantidadeEstoque} disponíveis · {dinheiro(item.precoVenda)}</option>)}</select></div>}
        <div className="campo">
          <label>Quantidade</label>
          <input type="number" min="1" max={estoqueDisponivel || 1}
            value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
        </div>
        <div className="venda-multiplos-itens">
          <button type="button" className="btn btn-secundario btn-bloco" onClick={adicionarItem} disabled={!produtoSelecionado}>+ Continuar com mais produtos</button>
          <small>Vai vender mais de um produto? Guarde este item e escolha o próximo.</small>
        </div>
        <div className="venda-carrinho" aria-live="polite">
          <h3>Itens da venda <span>{itens.length ? plural(itens.length, 'item adicionado', 'itens adicionados') : 'Venda simples'}</span></h3>
          {itens.length === 0 ? <p>O produto selecionado será incluído automaticamente quando você confirmar a venda.</p> : itens.map((item) => <div className="venda-carrinho-item" key={item.chave}>
            <div><strong>{item.nome}</strong>{item.nomeVariante && <small>{item.nomeVariante}</small>}<small>{dinheiro(item.precoVenda)} cada</small></div>
            <div className="venda-carrinho-controles">
              <button type="button" aria-label={`Diminuir ${item.nome}`} onClick={() => setItens((lista) => lista.map((atual) => atual.chave === item.chave ? { ...atual, quantidade: Math.max(1, atual.quantidade - 1) } : atual))} disabled={item.quantidade <= 1}>−</button>
              <span>{item.quantidade}</span>
              <button type="button" aria-label={`Aumentar ${item.nome}`} onClick={() => setItens((lista) => lista.map((atual) => atual.chave === item.chave ? { ...atual, quantidade: atual.quantidade + 1 } : atual))} disabled={item.quantidade >= item.estoque}>+</button>
              <button type="button" aria-label={`Remover ${item.nome}`} onClick={() => setItens((lista) => lista.filter((atual) => atual.chave !== item.chave))}><Icone nome="lixeira" /></button>
            </div>
          </div>)}
        </div>
        <div className="linha-campos">
          <div className="campo">
            <label>Canal da venda</label>
            <select value={canal} onChange={(e) => setCanal(e.target.value)}>
              {canais.map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
          <div className="campo">
            <label>Pagamento</label>
            <select value={pagamento} onChange={(e) => setPagamento(e.target.value)}>
              {pagamentos.map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
        </div>
        {clientes.length > 0 && (
          <div className="campo">
            <label>Cliente (opcional)</label>
            <select value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
              <option value="">Sem cliente</option>
              {clientes.map((cliente) => <option key={cliente._id} value={cliente._id}>{cliente.nome}</option>)}
            </select>
          </div>
        )}
        <details className="venda-opcionais"><summary>Preço final, frete e mais opções</summary>
          <div className="linha-campos">
            <div className="campo venda-valor-combinado">
              <label>Por quanto você vendeu os produtos?</label>
              <input inputMode="decimal" value={valorCombinado} onChange={(e) => setValorCombinado(e.target.value)} placeholder={subtotalCarrinho ? subtotalCarrinho.toFixed(2).replace('.', ',') : '0,00'} />
              <div className="linha-resumo-com-ajuda"><span>Preço cadastrado: {dinheiro(subtotalCarrinho)}</span><AjudaInfo titulo="Preço final da venda">Digite o total combinado com o cliente, não o valor do desconto. Se for menor, calculamos o desconto; se for maior, calculamos o acréscimo.</AjudaInfo></div>
              {descontoCalculado > 0 && <strong>Desconto calculado automaticamente: {dinheiro(descontoCalculado)}</strong>}
              {acrescimoCalculado > 0 && <strong>Acréscimo calculado automaticamente: {dinheiro(acrescimoCalculado)}</strong>}
              {descontoCalculado >= subtotalCarrinho * .5 && subtotalCarrinho > 0 && <span className="venda-desconto-alerta">Confira o valor: o desconto está em {Math.round((descontoCalculado / subtotalCarrinho) * 100)}%.</span>}
            </div>
            <div className="campo"><label>Frete pago pelo cliente (R$)</label><input inputMode="decimal" value={freteCobrado} onChange={(e) => setFreteCobrado(e.target.value)} placeholder="0,00" /></div>
          </div>
          <div className="linha-campos">
            <div className="campo"><label>Quanto você pagou pelo frete (R$)</label><input inputMode="decimal" value={custoFrete} onChange={(e) => setCustoFrete(e.target.value)} placeholder="0,00" /></div>
            <div className="campo"><label>Outros custos (R$)</label><input inputMode="decimal" value={outrosCustos} onChange={(e) => setOutrosCustos(e.target.value)} placeholder="0,00" /></div>
          </div>
          <div className="campo"><label>Data da venda</label><input type="datetime-local" value={dataVenda} onChange={(e) => setDataVenda(e.target.value)} /></div>
          <div className="campo"><label>Observação</label><textarea rows="2" maxLength="500" value={observacao} onChange={(e) => setObservacao(e.target.value)} /></div>
        </details>
        <details className="venda-opcionais"><summary>Pagamento dividido, fiado ou parcelas</summary>
          <div className="campo"><label>Como será pago?</label><select value={modoPagamento} onChange={(e) => setModoPagamento(e.target.value)}>
            <option value="imediato">Pagamento integral</option>
            <option value="dividido">Dividido em duas formas</option>
            <option value="fiado">Fiado / receber depois</option>
            <option value="parcelado">Parcelado / receber por mês</option>
          </select></div>
          {modoPagamento === 'dividido' && <div className="linha-campos">
            <div className="campo"><label>Valor na primeira forma (R$)</label><input inputMode="decimal" value={valorPrimeiraParte} onChange={(e) => setValorPrimeiraParte(e.target.value)} placeholder="0,00" /><small>Primeira forma: {pagamento}</small></div>
            <div className="campo"><label>Segunda forma</label><select value={segundoPagamento} onChange={(e) => setSegundoPagamento(e.target.value)}>{pagamentos.map((item) => <option key={item}>{item}</option>)}</select><small>Restante: {dinheiro(restanteDividido)}</small></div>
          </div>}
          {modoPagamento === 'fiado' && <div className="campo"><label>Vencimento</label><input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} /><small>Depois você poderá registrar pagamentos parciais no histórico.</small></div>}
          {modoPagamento === 'parcelado' && <div className="linha-campos">
            <div className="campo"><label>Número de parcelas</label><input type="number" min="2" max="24" value={parcelas} onChange={(e) => setParcelas(e.target.value)} /></div>
            <div className="campo"><label>Primeiro vencimento</label><input type="date" value={primeiroVencimento} onChange={(e) => setPrimeiroVencimento(e.target.value)} /></div>
          </div>}
          {taxaPrevista > 0 && <p className="venda-taxa-aviso">Taxa configurada para {pagamento}: cerca de {dinheiro(taxaPrevista)}. Será descontada do lucro.</p>}
          {metodoPrincipal?.prazoRecebimento > 0 && ['imediato', 'dividido'].includes(modoPagamento) && <p className="venda-taxa-aviso">{pagamento} tem prazo de {metodoPrincipal.prazoRecebimento} dias para entrar no caixa.</p>}
          {modoPagamento !== 'imediato' && <p className="venda-taxa-aviso">O lucro da venda e o dinheiro já recebido são valores diferentes.</p>}
        </details>
        {itensParaPrevia.length > 0 && (
          <div className="venda-previa-total">
            <span>Total da venda<small>Lucro dos produtos pelo preço final: {dinheiro(lucroProdutosPrevisto)}</small></span>
            <div><strong>{dinheiro(totalPrevisto)}</strong><small>Lucro após custos: {dinheiro(lucroFinalPrevisto)}</small></div>
          </div>
        )}
        <div className="acoes-formulario">
          <button className="btn btn-secundario" onClick={() => setNovaVenda(false)}>Cancelar</button>
          <button className="btn btn-primario" onClick={confirmarVenda} disabled={salvando || (!itens.length && !produtoSelecionado)}>
            {salvando ? 'Registrando...' : 'Confirmar venda'}
          </button>
        </div>
      </Modal>

      <Modal aberto={!!recebendo} titulo="Registrar recebimento" aoFechar={() => setRecebendo(null)}>
        {recebendo && <>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <p className="texto-suave">Pendente em {recebendo.forma}: {dinheiro(recebendo.pendente)}</p>
          <div className="campo"><label>Valor recebido (R$)</label><input inputMode="decimal" value={valorRecebimento} onChange={(e) => setValorRecebimento(e.target.value)} /></div>
          <div className="acoes-formulario"><button className="btn btn-secundario" onClick={() => setRecebendo(null)}>Cancelar</button><button className="btn btn-primario" onClick={confirmarRecebimento} disabled={salvandoRecebimento}>{salvandoRecebimento ? 'Salvando...' : 'Confirmar recebimento'}</button></div>
        </>}
      </Modal>

      <Modal aberto={!!desfazendo} titulo="Desfazer venda" aoFechar={() => setDesfazendo(null)}>
        {desfazendo && (
          <>
            <p style={{ marginBottom: 20 }}>
              Desfazer a venda de <strong>{desfazendo.quantidade}× {desfazendo.nomeProduto}</strong>?
              <br /><small className="texto-suave">As unidades voltarão ao estoque.</small>
            </p>
            <div className="acoes-formulario">
              <button className="btn btn-secundario" onClick={() => setDesfazendo(null)}>Cancelar</button>
              <button className="btn btn-perigo" onClick={confirmarDesfazer}>Desfazer venda</button>
            </div>
          </>
        )}
      </Modal>

      <Modal aberto={!!removendoSemEstoque} titulo="Estoque sem variação definida" aoFechar={() => setRemovendoSemEstoque(null)}>
        {removendoSemEstoque && (
          <>
            <p style={{ marginBottom: 20 }}>
              Esta venda antiga não informa a variação vendida. Primeiro ajuste manualmente o estoque da variação correta.
              <br /><br />Depois, confirme abaixo para remover somente a venda, sem alterar novamente o estoque.
            </p>
            <div className="acoes-formulario">
              <button className="btn btn-secundario" onClick={() => setRemovendoSemEstoque(null)}>Cancelar</button>
              <button className="btn btn-perigo" onClick={confirmarRemocaoSemEstoque}>Já ajustei, remover venda</button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
