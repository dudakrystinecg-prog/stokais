import { useEffect, useState, useCallback } from 'react';
import { api, lerErro, dinheiro } from '../api/client.js';
import { contem, plural } from '../utils/texto.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';

const VAZIO = { nome: '', whatsapp: '', endereco: '', observacoes: '' };

/** CADASTRO DE CLIENTES (Bloco A, item 2) */
export default function Clientes() {
  const [clientes, setClientes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [busca, setBusca] = useState('');

  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(VAZIO);
  const [salvando, setSalvando] = useState(false);

  const [detalhe, setDetalhe] = useState(null); // { cliente, resumo, vendas }
  const [excluindo, setExcluindo] = useState(null);

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get('/clientes');
      setClientes(data.clientes);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const avisar = (t) => {
    setSucesso(t);
    setTimeout(() => setSucesso(''), 3000);
  };

  const abrirNovo = () => {
    setEditando(null);
    setForm(VAZIO);
    setModal(true);
  };

  const abrirEdicao = (c) => {
    setEditando(c);
    setForm({ nome: c.nome, whatsapp: c.whatsapp || '', endereco: c.endereco || '', observacoes: c.observacoes || '' });
    setModal(true);
  };

  const mudar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  const salvar = async (e) => {
    e.preventDefault();
    if (!form.nome.trim()) return setErro('Informe o nome do cliente.');
    setSalvando(true);
    setErro('');
    try {
      if (editando) await api.put(`/clientes/${editando._id}`, form);
      else await api.post('/clientes', form);
      setModal(false);
      avisar(editando ? 'Cliente atualizado!' : 'Cliente cadastrado!');
      carregar();
    } catch (e2) {
      setErro(lerErro(e2));
    } finally {
      setSalvando(false);
    }
  };

  const verDetalhe = async (c) => {
    setDetalhe({ carregando: true });
    try {
      const { data } = await api.get(`/clientes/${c._id}`);
      setDetalhe(data);
    } catch (e) {
      setErro(lerErro(e));
      setDetalhe(null);
    }
  };

  const confirmarExclusao = async () => {
    try {
      await api.delete(`/clientes/${excluindo._id}`);
      setExcluindo(null);
      avisar('Cliente removido.');
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  const linkWhats = (w) => `https://wa.me/${/^\d{12,}$/.test(String(w).replace(/\D/g, '')) ? String(w).replace(/\D/g, '') : '55' + String(w).replace(/\D/g, '')}`;

  const filtrados = clientes.filter((c) => contem(`${c.nome} ${c.whatsapp}`, busca));

  if (carregando) return <Carregando texto="Carregando seus clientes..." />;

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Clientes</h1>
          <p>{plural(clientes.length, 'cliente cadastrado', 'clientes cadastrados')}</p>
        </div>
        <button className="btn btn-primario" onClick={abrirNovo}>
          <Icone nome="mais" /> Novo cliente
        </button>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      {clientes.length > 0 && (
        <div className="barra-busca">
          <Icone nome="busca" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente pelo nome ou WhatsApp" />
        </div>
      )}

      {filtrados.length === 0 ? (
        <div className="vazio">
          <div className="vazio-icone">
            <Icone nome="cliente" />
          </div>
          <h3>{busca ? 'Nenhum cliente encontrado' : 'Você ainda não tem clientes'}</h3>
          <p>{busca ? 'Tente outro nome.' : 'Cadastre seus clientes para acompanhar as compras de cada um.'}</p>
          {!busca && (
            <button className="btn btn-primario" onClick={abrirNovo} style={{ marginTop: 16 }}>
              Cadastrar primeiro cliente
            </button>
          )}
        </div>
      ) : (
        <div className="lista-clientes">
          {filtrados.map((c) => (
            <div key={c._id} className="cartao cliente-linha">
              <button className="cliente-info" onClick={() => verDetalhe(c)}>
                <span className="cliente-avatar">{(c.nome[0] || '?').toUpperCase()}</span>
                <span className="cliente-texto">
                  <strong>{c.nome}</strong>
                  <small>{c.whatsapp || 'sem WhatsApp'}{c.endereco ? ` · ${c.endereco}` : ''}</small>
                </span>
              </button>
              <div className="cliente-acoes">
                {c.whatsapp && (
                  <a className="btn btn-fantasma btn-icone" href={linkWhats(c.whatsapp)} target="_blank" rel="noreferrer" title="Chamar no WhatsApp">
                    <Icone nome="mensagem" />
                  </a>
                )}
                <button className="btn btn-fantasma btn-icone" onClick={() => abrirEdicao(c)} title="Editar">
                  <Icone nome="editar" />
                </button>
                <button className="btn btn-fantasma btn-icone" onClick={() => setExcluindo(c)} title="Excluir">
                  <Icone nome="lixeira" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Cadastro / edição */}
      <Modal aberto={modal} titulo={editando ? 'Editar cliente' : 'Novo cliente'} aoFechar={() => setModal(false)}>
        <form onSubmit={salvar}>
          <p className="dica" style={{ marginBottom: 14 }}>Cadastre apenas os dados necessários para suas vendas. Você é responsável pelos dados dos seus clientes e pelos pedidos de acesso, correção ou exclusão.</p>
          <div className="campo">
            <label>Nome *</label>
            <input value={form.nome} onChange={mudar('nome')} placeholder="Ex: Ana Paula" required autoFocus />
          </div>
          <div className="campo">
            <label>WhatsApp</label>
            <input value={form.whatsapp} onChange={mudar('whatsapp')} placeholder="(11) 99999-9999" />
          </div>
          <div className="campo">
            <label>Endereço</label>
            <input value={form.endereco} onChange={mudar('endereco')} placeholder="Opcional" />
          </div>
          <div className="campo">
            <label>Observações</label>
            <textarea value={form.observacoes} onChange={mudar('observacoes')} placeholder="Opcional. Ex: prefere entrega à tarde" />
          </div>
          <div className="acoes-formulario">
            <button type="button" className="btn btn-secundario" onClick={() => setModal(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primario" disabled={salvando}>
              {salvando ? 'Salvando...' : editando ? 'Salvar' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detalhe do cliente */}
      <Modal aberto={!!detalhe} titulo="Cliente" aoFechar={() => setDetalhe(null)}>
        {detalhe?.carregando ? (
          <div className="carregando" style={{ padding: 24 }}>
            <div className="girando" />
          </div>
        ) : detalhe ? (
          <div className="cliente-detalhe">
            <h3>{detalhe.cliente.nome}</h3>
            {detalhe.cliente.whatsapp && (
              <p className="texto-suave">
                <Icone nome="mensagem" /> {detalhe.cliente.whatsapp}
              </p>
            )}
            {detalhe.cliente.endereco && (
              <p className="texto-suave">
                <Icone nome="local" /> {detalhe.cliente.endereco}
              </p>
            )}
            {detalhe.cliente.observacoes && <p className="cliente-obs">{detalhe.cliente.observacoes}</p>}

            <div className="balanco-linha" style={{ marginTop: 14 }}>
              <div>
                <small>Compras</small>
                <strong>{detalhe.resumo.compras}</strong>
              </div>
              <div>
                <small>Total gasto</small>
                <strong>{dinheiro(detalhe.resumo.totalGasto)}</strong>
              </div>
            </div>

            {detalhe.vendas.length > 0 && (
              <div className="balanco-secao">
                <h3>Últimas compras</h3>
                <div className="lista-vendas">
                  {detalhe.vendas.map((v) => (
                    <div key={v._id} className="item-venda">
                      <div className="venda-info">
                        <strong>{v.nomeProduto}</strong>
                        <small>{new Date(v.data).toLocaleDateString('pt-BR')} · {v.quantidade}x</small>
                      </div>
                      <span className="venda-lucro">{dinheiro(v.faturamento)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Exclusão */}
      <Modal aberto={!!excluindo} titulo="Excluir cliente" aoFechar={() => setExcluindo(null)}>
        {excluindo && (
          <>
            <p style={{ marginBottom: 18 }}>
              Remover <strong>{excluindo.nome}</strong>? O histórico de vendas dele é mantido, só o cadastro é apagado.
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
