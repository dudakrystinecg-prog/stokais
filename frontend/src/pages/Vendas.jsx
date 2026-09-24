import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, dinheiro, lerErro, urlImagem } from '../api/client.js';
import { mesAtual, moverMes, rotuloMes, ehFuturo, inicioDoMes, fimDoMes, dataHora } from '../utils/datas.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';
import { plural } from '../utils/texto.js';
import Aviso from '../components/Aviso.jsx';
import Carregando from '../components/Carregando.jsx';
import Icone from '../components/Icone.jsx';
import Modal from '../components/Modal.jsx';

export default function Vendas() {
  const [periodo, setPeriodo] = useState(mesAtual);
  const [dados, setDados] = useState(null);
  const [produtos, setProdutos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [novaVenda, setNovaVenda] = useState(false);
  const [desfazendo, setDesfazendo] = useState(null);
  const [produtoId, setProdutoId] = useState('');
  const [quantidade, setQuantidade] = useState('1');
  const [canal, setCanal] = useState(CANAIS_VENDA[0]);
  const [pagamento, setPagamento] = useState(FORMAS_PAGAMENTO[0]);
  const [clienteId, setClienteId] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregarVendas = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const { data } = await api.get('/vendas/balanco', {
        params: {
          inicio: inicioDoMes(periodo.ano, periodo.mes).toISOString(),
          fim: fimDoMes(periodo.ano, periodo.mes).toISOString(),
        },
      });
      setDados(data);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, [periodo]);

  useEffect(() => { carregarVendas(); }, [carregarVendas]);

  useEffect(() => {
    Promise.all([api.get('/produtos'), api.get('/clientes')])
      .then(([resProdutos, resClientes]) => {
        setProdutos(resProdutos.data.produtos || []);
        setClientes(resClientes.data.clientes || []);
      })
      .catch(() => {});
  }, []);

  const produtoSelecionado = useMemo(
    () => produtos.find((produto) => produto._id === produtoId),
    [produtos, produtoId]
  );

  const abrirNovaVenda = () => {
    const primeiroDisponivel = produtos.find((produto) => produto.quantidadeEstoque > 0);
    setProdutoId(primeiroDisponivel?._id || '');
    setQuantidade('1');
    setCanal(CANAIS_VENDA[0]);
    setPagamento(FORMAS_PAGAMENTO[0]);
    setClienteId('');
    setNovaVenda(true);
  };

  const confirmarVenda = async () => {
    if (!produtoSelecionado) return setErro('Escolha um produto com estoque.');
    setSalvando(true);
    setErro('');
    try {
      const { data } = await api.post(`/produtos/${produtoSelecionado._id}/vender`, {
        quantidade: Number(quantidade),
        canalVenda: canal,
        formaPagamento: pagamento,
        clienteId: clienteId || undefined,
      });
      setNovaVenda(false);
      setSucesso(data.mensagem);
      setTimeout(() => setSucesso(''), 3000);
      setProdutos((lista) => lista.map((produto) => produto._id === produtoSelecionado._id
        ? { ...produto, quantidadeEstoque: produto.quantidadeEstoque - Number(quantidade) }
        : produto));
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
      window.dispatchEvent(new Event('vendas-alteradas'));
    } catch (e) {
      setDesfazendo(null);
      setErro(lerErro(e));
    }
  };

  const resumo = dados?.resumo || {};
  const vendas = dados?.vendas || [];

  return (
    <>
      <div className="cabecalho-pagina vendas-cabecalho">
        <div>
          <h1>Vendas</h1>
          <p>Histórico detalhado das suas vendas e do lucro obtido.</p>
        </div>
        <button className="btn btn-primario" onClick={abrirNovaVenda}>
          <Icone nome="mais" /> Nova venda
        </button>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      <div className="vendas-periodo cartao">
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

      {carregando ? <Carregando texto="Carregando vendas..." /> : (
        <>
          <section className="vendas-resumo">
            <div className="cartao vendas-resumo-item destaque">
              <small>Faturamento</small>
              <strong>{dinheiro(resumo.faturamento || 0)}</strong>
            </div>
            <div className="cartao vendas-resumo-item lucro">
              <small>Lucro bruto</small>
              <strong>{dinheiro(resumo.lucro || 0)}</strong>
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
              <h3>Nenhuma venda neste mês</h3>
              <p>Registre uma venda para começar seu histórico.</p>
              <button className="btn btn-primario" onClick={abrirNovaVenda}><Icone nome="mais" /> Nova venda</button>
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
                        <h3>{venda.nomeProduto}</h3>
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
                        <small>Lucro bruto</small>
                        <strong>{dinheiro(venda.lucro)}</strong>
                      </div>
                    </div>

                    <div className="venda-cartao-meta">
                      <span>{venda.canalVenda}</span>
                      <span>{venda.formaPagamento}</span>
                      {venda.nomeCliente && <span>{venda.nomeCliente}</span>}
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
        <div className="campo">
          <label>Produto</label>
          <select value={produtoId} onChange={(e) => setProdutoId(e.target.value)}>
            <option value="">Escolha um produto</option>
            {produtos.filter((produto) => produto.quantidadeEstoque > 0).map((produto) => (
              <option key={produto._id} value={produto._id}>
                {produto.nome} · {produto.quantidadeEstoque} em estoque
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label>Quantidade</label>
          <input type="number" min="1" max={produtoSelecionado?.quantidadeEstoque || 1}
            value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
        </div>
        <div className="linha-campos">
          <div className="campo">
            <label>Canal da venda</label>
            <select value={canal} onChange={(e) => setCanal(e.target.value)}>
              {CANAIS_VENDA.map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
          <div className="campo">
            <label>Pagamento</label>
            <select value={pagamento} onChange={(e) => setPagamento(e.target.value)}>
              {FORMAS_PAGAMENTO.map((item) => <option key={item}>{item}</option>)}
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
        {produtoSelecionado && (
          <div className="venda-previa-total">
            <span>Total da venda</span>
            <strong>{dinheiro(produtoSelecionado.precoVenda * Math.max(1, Number(quantidade) || 1))}</strong>
          </div>
        )}
        <div className="acoes-formulario">
          <button className="btn btn-secundario" onClick={() => setNovaVenda(false)}>Cancelar</button>
          <button className="btn btn-primario" onClick={confirmarVenda} disabled={salvando || !produtoSelecionado}>
            {salvando ? 'Registrando...' : 'Confirmar venda'}
          </button>
        </div>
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
    </>
  );
}
