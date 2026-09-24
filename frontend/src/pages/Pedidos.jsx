import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, lerErro, dinheiro } from '../api/client.js';
import { dataHora } from '../utils/datas.js';
import { plural } from '../utils/texto.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';

const STATUS = {
  novo: { texto: 'Novo', classe: 'etiqueta-primaria' },
  atendido: { texto: 'Atendido', classe: 'etiqueta' },
  convertido: { texto: 'Virou venda', classe: 'etiqueta-lucro' },
  cancelado: { texto: 'Cancelado', classe: 'etiqueta-negativo' },
};

const FILTROS = [
  { chave: '', rotulo: 'Todos' },
  { chave: 'novo', rotulo: 'Novos' },
  { chave: 'atendido', rotulo: 'Atendidos' },
  { chave: 'convertido', rotulo: 'Viraram venda' },
  { chave: 'cancelado', rotulo: 'Cancelados' },
];

/**
 * PEDIDOS DO CATÁLOGO
 * Lista os pedidos que os clientes enviam pelo catálogo, com status e
 * conversão em venda (com 1 toque, reaproveitando a tela de nova venda).
 */
export default function Pedidos() {
  const navegar = useNavigate();
  const [dados, setDados] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [excluindo, setExcluindo] = useState(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const { data } = await api.get('/pedidos', { params: filtro ? { status: filtro } : {} });
      setDados(data);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, [filtro]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const avisar = (t) => {
    setSucesso(t);
    setTimeout(() => setSucesso(''), 3000);
  };

  const mudarStatus = async (pedido, status) => {
    setErro('');
    try {
      await api.put(`/pedidos/${pedido._id}/status`, { status });
      avisar(status === 'cancelado' ? 'Pedido cancelado.' : 'Pedido marcado como atendido.');
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  // Converte em venda: abre a "Nova venda" já com os itens do pedido.
  const registrarComoVenda = (pedido) => {
    navegar('/vendas', {
      state: {
        pedido: {
          id: pedido._id,
          nomeCliente: pedido.nomeCliente,
          itens: pedido.itens.map((item) => ({
            produtoId: String(item.produto),
            varianteId: item.varianteId ? String(item.varianteId) : null,
            quantidade: item.quantidade,
          })),
        },
      },
    });
  };

  const confirmarExclusao = async () => {
    try {
      await api.delete(`/pedidos/${excluindo._id}`);
      setExcluindo(null);
      avisar('Pedido removido.');
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  const pedidos = dados?.pedidos || [];
  const porStatus = dados?.porStatus || {};

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Pedidos</h1>
          <p>O que os clientes pediram pelo seu catálogo. Confirme e vire venda.</p>
        </div>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      <div className="filtros-pedido">
        {FILTROS.map((f) => (
          <button
            key={f.chave || 'todos'}
            className={`filtro-chip ${filtro === f.chave ? 'ativo' : ''}`}
            onClick={() => setFiltro(f.chave)}
          >
            {f.rotulo}
            {f.chave && porStatus[f.chave] > 0 ? <span className="filtro-contagem">{porStatus[f.chave]}</span> : null}
          </button>
        ))}
      </div>

      {carregando ? (
        <Carregando texto="Carregando pedidos..." />
      ) : pedidos.length === 0 ? (
        <div className="vazio">
          <div className="vazio-icone">
            <Icone nome="documento" />
          </div>
          <h3>Nenhum pedido por aqui</h3>
          <p>Quando um cliente finalizar um pedido no seu catálogo, ele aparece aqui.</p>
        </div>
      ) : (
        <div className="lista-pedidos">
          {pedidos.map((pedido) => {
            const s = STATUS[pedido.status] || STATUS.novo;
            return (
              <article key={pedido._id} className="cartao pedido-cartao">
                <div className="pedido-topo">
                  <div>
                    <strong>{pedido.nomeCliente}</strong>
                    <small>{dataHora(pedido.createdAt)} · {plural(pedido.itens.length, 'item', 'itens')}</small>
                  </div>
                  <span className={`etiqueta ${s.classe}`}>{s.texto}</span>
                </div>

                <div className="pedido-itens">
                  {pedido.itens.map((item, i) => (
                    <div key={i} className="pedido-item">
                      <span>
                        {item.quantidade}× {item.nomeProduto}
                        {item.nomeVariante ? ` · ${item.nomeVariante}` : ''}
                      </span>
                      <strong>{dinheiro(item.subtotal)}</strong>
                    </div>
                  ))}
                </div>

                <div className="pedido-rodape">
                  <span className="pedido-total">
                    Total <strong>{dinheiro(pedido.total)}</strong>
                  </span>
                  <div className="pedido-acoes">
                    {(pedido.status === 'novo' || pedido.status === 'atendido') && (
                      <button className="btn btn-primario btn-pequeno" onClick={() => registrarComoVenda(pedido)}>
                        <Icone nome="carrinho" /> Registrar venda
                      </button>
                    )}
                    {pedido.status === 'novo' && (
                      <button className="btn btn-secundario btn-pequeno" onClick={() => mudarStatus(pedido, 'atendido')}>
                        Marcar atendido
                      </button>
                    )}
                    {pedido.status !== 'convertido' && pedido.status !== 'cancelado' && (
                      <button className="btn btn-fantasma btn-pequeno" onClick={() => mudarStatus(pedido, 'cancelado')}>
                        Cancelar
                      </button>
                    )}
                    {(pedido.status === 'cancelado' || pedido.status === 'convertido') && (
                      <button className="desfazer" onClick={() => setExcluindo(pedido)} aria-label="Remover" title="Remover">
                        <Icone nome="lixeira" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal aberto={!!excluindo} titulo="Remover pedido" aoFechar={() => setExcluindo(null)}>
        {excluindo && (
          <>
            <p style={{ marginBottom: 18 }}>
              Remover o pedido de <strong>{excluindo.nomeCliente}</strong>? Isso não afeta as vendas já registradas.
            </p>
            <div className="acoes-formulario">
              <button className="btn btn-secundario" onClick={() => setExcluindo(null)}>
                Cancelar
              </button>
              <button className="btn btn-perigo" onClick={confirmarExclusao}>
                Sim, remover
              </button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
