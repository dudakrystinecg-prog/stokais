import { useEffect, useState, useCallback } from 'react';
import { api, lerErro } from '../api/client.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import CartaoProduto from '../components/CartaoProduto.jsx';
import FormularioProduto from '../components/FormularioProduto.jsx';
import Icone from '../components/Icone.jsx';
import { contem } from '../utils/texto.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';
import CompartilharCatalogo from '../components/CompartilharCatalogo.jsx';
import CardProduto from '../components/CardProduto.jsx';

/** TELA DE PRODUTOS (funcionalidade 2) */
export default function Produtos() {
  const [produtos, setProdutos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [busca, setBusca] = useState('');

  const [modalForm, setModalForm] = useState(false);
  const [editando, setEditando] = useState(null);
  const [vendendo, setVendendo] = useState(null);
  const [qtdVenda, setQtdVenda] = useState('1');
  const [canalVenda, setCanalVenda] = useState(CANAIS_VENDA[0]);
  const [formaPagamento, setFormaPagamento] = useState(FORMAS_PAGAMENTO[0]);
  const [clientes, setClientes] = useState([]);
  const [clienteVenda, setClienteVenda] = useState('');
  const [excluindo, setExcluindo] = useState(null);
  const [cardDe, setCardDe] = useState(null);

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get('/produtos');
      setProdutos(data.produtos);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  /* Carrega os clientes uma vez, para o seletor na hora da venda. */
  useEffect(() => {
    api
      .get('/clientes')
      .then(({ data }) => setClientes(data.clientes))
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
    setCanalVenda(CANAIS_VENDA[0]);
    setFormaPagamento(FORMAS_PAGAMENTO[0]);
    setClienteVenda('');
    setVendendo(produto);
  };

  const confirmarVenda = async () => {
    try {
      const { data } = await api.post(`/produtos/${vendendo._id}/vender`, {
        quantidade: Number(qtdVenda),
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
      await api.delete(`/produtos/${excluindo._id}`);
      setExcluindo(null);
      avisar('Produto excluído.');
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  const filtrados = produtos.filter((p) => contem(p.nome, busca));

  if (carregando) return <Carregando texto="Buscando seus produtos..." />;

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Meus produtos</h1>
          <p>{produtos.length} produto(s) cadastrado(s)</p>
        </div>
        <button className="btn btn-primario" onClick={abrirNovo}>
          <Icone nome="mais" /> Novo produto
        </button>
      </div>

      {produtos.length > 0 && <CompartilharCatalogo compacto />}

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      {produtos.length > 0 && (
        <div className="barra-busca">
          <Icone nome="busca" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar produto pelo nome"
          />
        </div>
      )}

      {filtrados.length === 0 ? (
        <div className="vazio">
          <div className="vazio-icone">
            <Icone nome="caixa" />
          </div>
          <h3>{busca ? 'Nenhum produto encontrado' : 'Você ainda não tem produtos'}</h3>
          <p>
            {busca
              ? 'Tente buscar por outro nome.'
              : 'Cadastre o primeiro produto para começar a acompanhar seus lucros.'}
          </p>
          {!busca && (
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
              aoGerarCard={setCardDe}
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
                {vendendo.quantidadeEstoque} unidade(s) disponível(is)
              </small>
            </p>

            <div className="campo">
              <label>Quantas unidades você vendeu?</label>
              <input
                type="number"
                min="1"
                max={vendendo.quantidadeEstoque}
                value={qtdVenda}
                onChange={(e) => setQtdVenda(e.target.value)}
              />
            </div>

            <div className="linha-campos">
              <div className="campo">
                <label>Canal da venda</label>
                <select value={canalVenda} onChange={(e) => setCanalVenda(e.target.value)}>
                  {CANAIS_VENDA.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label>Forma de pagamento</label>
                <select value={formaPagamento} onChange={(e) => setFormaPagamento(e.target.value)}>
                  {FORMAS_PAGAMENTO.map((f) => (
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

            {formaPagamento === 'Fiado (a prazo)' && (
              <div className="aviso aviso-info">
                <Icone nome="alerta" />
                <span>Em breve o fiado vira uma conta a receber, com data e parcelas. Por enquanto, só fica registrado.</span>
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
      <Modal aberto={!!excluindo} titulo="Excluir produto" aoFechar={() => setExcluindo(null)}>
        {excluindo && (
          <>
            <p style={{ marginBottom: 18 }}>
              Tem certeza que quer excluir <strong>{excluindo.nome}</strong>? Esta ação não pode ser
              desfeita.
            </p>
            <div className="acoes-formulario">
              <button className="btn btn-secundario" onClick={() => setExcluindo(null)}>
                Cancelar
              </button>
              <button className="btn btn-perigo" onClick={confirmarExclusao}>
                Sim, excluir
              </button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
