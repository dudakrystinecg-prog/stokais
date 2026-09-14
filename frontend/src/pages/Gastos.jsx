import { useEffect, useState, useCallback } from 'react';
import { api, lerErro, dinheiro } from '../api/client.js';
import { CATEGORIAS_GASTO } from '../utils/opcoesVenda.js';
import {
  mesAtual,
  moverMes,
  rotuloMes,
  ehMesAtual,
  ehFuturo,
  inicioDoMes,
  fimDoMes,
  dataHora,
} from '../utils/datas.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';

const hoje = () => new Date().toISOString().slice(0, 10);
const VAZIO = () => ({ descricao: '', valor: '', categoria: CATEGORIAS_GASTO[0], data: hoje() });

/** GASTOS OPERACIONAIS (Bloco A, item 4) */
export default function Gastos() {
  const [periodo, setPeriodo] = useState(mesAtual);
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const { data } = await api.get('/gastos', {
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

  useEffect(() => {
    carregar();
  }, [carregar]);

  const avisar = (t) => {
    setSucesso(t);
    setTimeout(() => setSucesso(''), 3000);
  };

  const abrirNovo = () => {
    setEditando(null);
    setForm(VAZIO());
    setModal(true);
  };

  const abrirEdicao = (g) => {
    setEditando(g);
    setForm({
      descricao: g.descricao,
      valor: String(g.valor).replace('.', ','),
      categoria: g.categoria,
      data: new Date(g.data).toISOString().slice(0, 10),
    });
    setModal(true);
  };

  const mudar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  const salvar = async (e) => {
    e.preventDefault();
    if (!form.descricao.trim()) return setErro('Descreva o gasto.');
    setSalvando(true);
    setErro('');
    try {
      const corpo = { ...form, data: new Date(`${form.data}T12:00:00`).toISOString() };
      if (editando) await api.put(`/gastos/${editando._id}`, corpo);
      else await api.post('/gastos', corpo);
      setModal(false);
      avisar(editando ? 'Gasto atualizado!' : 'Gasto registrado!');
      carregar();
    } catch (e2) {
      setErro(lerErro(e2));
    } finally {
      setSalvando(false);
    }
  };

  const confirmarExclusao = async () => {
    try {
      await api.delete(`/gastos/${excluindo._id}`);
      setExcluindo(null);
      avisar('Gasto removido.');
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  const noMesAtual = ehMesAtual(periodo);

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Gastos</h1>
          <p>Despesas do negócio: mercadoria, embalagem, anúncios e mais.</p>
        </div>
        <button className="btn btn-primario" onClick={abrirNovo}>
          <Icone nome="mais" /> Novo gasto
        </button>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      {/* Navegação por mês */}
      <section className="cartao balanco">
        <header className="balanco-topo">
          <button className="seta-mes" onClick={() => setPeriodo(moverMes(periodo, -1))} aria-label="Mês anterior">
            <Icone nome="esquerda" />
          </button>
          <div className="balanco-titulo">
            <h2>{rotuloMes(periodo.ano, periodo.mes)}</h2>
            <small>{noMesAtual ? 'Mês atual' : 'Mês fechado'}</small>
          </div>
          <button
            className="seta-mes"
            onClick={() => setPeriodo(moverMes(periodo, 1))}
            disabled={ehFuturo(moverMes(periodo, 1))}
            aria-label="Próximo mês"
          >
            <Icone nome="direita" />
          </button>
        </header>

        {!noMesAtual && (
          <button className="btn btn-fantasma btn-pequeno voltar-hoje" onClick={() => setPeriodo(mesAtual())}>
            <Icone nome="voltar" /> Voltar para o mês atual
          </button>
        )}

        {carregando ? (
          <div className="carregando" style={{ padding: 28 }}>
            <div className="girando" />
          </div>
        ) : (
          <>
            <div className="numero-destaque" style={{ marginTop: 16, background: 'var(--cor-negativo-suave)' }}>
              <small>Total gasto no mês</small>
              <strong style={{ color: 'var(--cor-negativo)' }}>{dinheiro(dados.total)}</strong>
            </div>

            {dados.porCategoria.length > 0 && (
              <div className="gasto-categorias">
                {dados.porCategoria.map((c) => (
                  <div key={c.categoria} className="gasto-categoria">
                    <span>{c.categoria}</span>
                    <strong>{dinheiro(c.valor)}</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="balanco-secao">
              <h3>Lançamentos do mês</h3>
              {dados.gastos.length === 0 ? (
                <p className="texto-suave">Nenhum gasto neste mês.</p>
              ) : (
                <div className="lista-vendas">
                  {dados.gastos.map((g) => (
                    <div key={g._id} className="item-venda">
                      <div className="venda-info">
                        <strong>{g.descricao}</strong>
                        <small>
                          <span className="sem-quebra">{dataHora(g.data)}</span> · {g.categoria}
                        </small>
                      </div>
                      <span className="gasto-valor">−{dinheiro(g.valor)}</span>
                      <button className="desfazer" onClick={() => abrirEdicao(g)} aria-label="Editar" title="Editar">
                        <Icone nome="editar" />
                      </button>
                      <button className="desfazer" onClick={() => setExcluindo(g)} aria-label="Excluir" title="Excluir">
                        <Icone nome="fechar" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Cadastro / edição */}
      <Modal aberto={modal} titulo={editando ? 'Editar gasto' : 'Novo gasto'} aoFechar={() => setModal(false)}>
        <form onSubmit={salvar}>
          <div className="campo">
            <label>Descrição *</label>
            <input value={form.descricao} onChange={mudar('descricao')} placeholder="Ex: Caixa de embalagens" required autoFocus />
          </div>
          <div className="linha-campos">
            <div className="campo">
              <label>Valor (R$) *</label>
              <input type="text" inputMode="decimal" value={form.valor} onChange={mudar('valor')} placeholder="0,00" required />
            </div>
            <div className="campo">
              <label>Data</label>
              <input type="date" value={form.data} onChange={mudar('data')} max={hoje()} />
            </div>
          </div>
          <div className="campo">
            <label>Categoria</label>
            <select value={form.categoria} onChange={mudar('categoria')}>
              {CATEGORIAS_GASTO.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="acoes-formulario">
            <button type="button" className="btn btn-secundario" onClick={() => setModal(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primario" disabled={salvando}>
              {salvando ? 'Salvando...' : editando ? 'Salvar' : 'Registrar'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Exclusão */}
      <Modal aberto={!!excluindo} titulo="Excluir gasto" aoFechar={() => setExcluindo(null)}>
        {excluindo && (
          <>
            <p style={{ marginBottom: 18 }}>
              Remover <strong>{excluindo.descricao}</strong> ({dinheiro(excluindo.valor)})?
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
