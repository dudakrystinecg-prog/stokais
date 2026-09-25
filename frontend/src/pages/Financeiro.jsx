import { useEffect, useState, useCallback } from 'react';
import { api, lerErro, dinheiro } from '../api/client.js';
import {
  mesAtual,
  moverMes,
  rotuloMes,
  ehMesAtual,
  ehFuturo,
  inicioDoMes,
  fimDoMes,
  diaEMes,
} from '../utils/datas.js';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';
import ComprasEstoque from '../components/ComprasEstoque.jsx';

const hoje = () => new Date().toISOString().slice(0, 10);

/** Rótulo e cor do status de cada conta a receber. */
const STATUS = {
  atrasado: { texto: 'Atrasado', classe: 'etiqueta-negativo' },
  hoje: { texto: 'Vence hoje', classe: 'etiqueta-primaria' },
  aVencer: { texto: 'A vencer', classe: 'etiqueta' },
  aberto: { texto: 'Em aberto', classe: 'etiqueta' },
};

/**
 * FINANCEIRO — fluxo de caixa (entrou / saiu / saldo) do mês
 * e contas a receber ainda em aberto (fiado e parcelas).
 */
export default function Financeiro() {
  const [periodo, setPeriodo] = useState(mesAtual);
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  // Modal de "registrar recebimento".
  const [recebendo, setRecebendo] = useState(null);
  const [valorReceber, setValorReceber] = useState('');
  const [dataReceber, setDataReceber] = useState(hoje());
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const { data } = await api.get('/financeiro', {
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

  const abrirRecebimento = (item) => {
    setRecebendo(item);
    setValorReceber(String(item.pendente).replace('.', ','));
    setDataReceber(hoje());
    setErro('');
  };

  const confirmarRecebimento = async (e) => {
    e.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      await api.post(`/vendas/${recebendo.vendaId}/pagamentos/${recebendo.parteId}/receber`, {
        valor: valorReceber,
        data: new Date(`${dataReceber}T12:00:00`).toISOString(),
      });
      setRecebendo(null);
      avisar('Recebimento registrado!');
      carregar();
    } catch (e2) {
      setErro(lerErro(e2));
    } finally {
      setSalvando(false);
    }
  };

  const noMesAtual = ehMesAtual(periodo);
  const caixa = dados?.caixa;
  const receber = dados?.aReceber;
  const pagar = dados?.aPagar;

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Financeiro</h1>
          <p>Quanto entrou e saiu do caixa, e o que ainda falta receber.</p>
        </div>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      {/* FLUXO DE CAIXA DO MÊS */}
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

        {carregando || !caixa ? (
          <div className="carregando" style={{ padding: 28 }}>
            <div className="girando" />
          </div>
        ) : (
          <>
            <div className="numero-destaque" style={{ marginTop: 16 }}>
              <small>Sobrou no caixa (entrou − saiu)</small>
              <strong style={{ color: caixa.saldo >= 0 ? 'var(--cor-lucro)' : 'var(--cor-negativo)' }}>
                {dinheiro(caixa.saldo)}
              </strong>
            </div>

            <div className="financeiro-cartoes">
              <div className="fin-cartao">
                <span className="fin-rotulo">
                  <Icone nome="subiu" /> Entrou
                </span>
                <strong style={{ color: 'var(--cor-lucro)' }}>{dinheiro(caixa.entrou)}</strong>
              </div>
              <div className="fin-cartao">
                <span className="fin-rotulo">
                  <Icone nome="caiu" /> Saiu (gastos + compras)
                </span>
                <strong style={{ color: 'var(--cor-negativo)' }}>−{dinheiro(caixa.saiu)}</strong>
                <small>Gastos {dinheiro(caixa.saiuGastos)} · estoque {dinheiro(caixa.saiuCompras)}</small>
              </div>
            </div>

            {dados.recebimentosPorForma.length > 0 && (
              <div className="balanco-secao">
                <h3>Entradas por forma de pagamento</h3>
                <div className="gasto-categorias">
                  {dados.recebimentosPorForma.map((r) => (
                    <div key={r.forma} className="gasto-categoria">
                      <span>{r.forma}</span>
                      <strong>{dinheiro(r.valor)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="dica" style={{ marginTop: 14 }}>
              Este é o dinheiro que realmente circulou no caixa — diferente do lucro. Uma venda fiado
              só aparece aqui como entrada no dia em que você registra o recebimento.
            </p>
          </>
        )}
      </section>

      {/* CONTAS A RECEBER (retrato atual, não depende do mês) */}
      {!carregando && receber && (
        <section className="cartao" style={{ marginTop: 20 }}>
          <div className="balanco-titulo" style={{ textAlign: 'left', marginBottom: 12 }}>
            <h2>Contas a receber</h2>
            <small>Fiado e parcelas ainda em aberto — de qualquer data.</small>
          </div>

          {receber.quantidade === 0 ? (
            <div className="vazio" style={{ padding: '32px 16px' }}>
              <div className="vazio-icone">
                <Icone nome="certo" />
              </div>
              <h3>Nada a receber</h3>
              <p>Todas as vendas já foram recebidas. 🎉</p>
            </div>
          ) : (
            <>
              <div className="financeiro-cartoes">
                <div className="fin-cartao">
                  <span className="fin-rotulo">Total a receber</span>
                  <strong>{dinheiro(receber.total)}</strong>
                </div>
                <div className="fin-cartao">
                  <span className="fin-rotulo">Atrasado</span>
                  <strong style={{ color: receber.atrasado > 0 ? 'var(--cor-negativo)' : 'var(--cor-texto)' }}>
                    {dinheiro(receber.atrasado)}
                  </strong>
                </div>
              </div>

              <div className="lista-vendas" style={{ marginTop: 16 }}>
                {receber.itens.map((item) => {
                  const s = STATUS[item.status] || STATUS.aberto;
                  return (
                    <div key={`${item.vendaId}-${item.parteId}`} className="item-venda">
                      <div className="venda-info">
                        <strong>{item.cliente || item.nomeProduto}</strong>
                        <small>
                          {item.forma}
                          {item.vencimento ? ` · vence ${diaEMes(item.vencimento)}` : ''}
                          {item.recebido > 0 ? ` · já recebido ${dinheiro(item.recebido)}` : ''}
                        </small>
                        <span className={`etiqueta ${s.classe}`} style={{ marginTop: 6 }}>
                          {s.texto}
                        </span>
                      </div>
                      <span className="gasto-valor" style={{ color: 'var(--cor-texto)' }}>
                        {dinheiro(item.pendente)}
                      </span>
                      <button
                        className="btn btn-sucesso btn-pequeno"
                        onClick={() => abrirRecebimento(item)}
                      >
                        Receber
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {!carregando && pagar && <section className="cartao" style={{ marginTop: 20 }}>
        <div className="balanco-titulo" style={{ textAlign: 'left', marginBottom: 12 }}><h2>Contas a pagar</h2><small>Compras de estoque ainda não quitadas.</small></div>
        {pagar.quantidade === 0 ? <p className="texto-suave">Nenhuma compra pendente.</p> : <><div className="financeiro-cartoes"><div className="fin-cartao"><span className="fin-rotulo">Total a pagar</span><strong>{dinheiro(pagar.total)}</strong></div><div className="fin-cartao"><span className="fin-rotulo">Atrasado</span><strong style={{ color: pagar.atrasado > 0 ? 'var(--cor-negativo)' : 'var(--cor-texto)' }}>{dinheiro(pagar.atrasado)}</strong></div></div><div className="lista-vendas" style={{ marginTop: 16 }}>{pagar.itens.map((item) => { const s = STATUS[item.status] || STATUS.aberto; return <div className="item-venda" key={item.compraId}><div className="venda-info"><strong>{item.fornecedor || item.descricao}</strong><small>{item.vencimento ? `Vence ${diaEMes(item.vencimento)}` : 'Sem vencimento'}{item.pago > 0 ? ` · já pago ${dinheiro(item.pago)}` : ''}</small><span className={`etiqueta ${s.classe}`} style={{ marginTop: 6 }}>{s.texto}</span></div><span className="gasto-valor" style={{ color: 'var(--cor-texto)' }}>{dinheiro(item.pendente)}</span></div>; })}</div></>}
      </section>}

      <ComprasEstoque periodo={periodo} aoAlterar={carregar} />

      {/* Registrar recebimento */}
      <Modal aberto={!!recebendo} titulo="Registrar recebimento" aoFechar={() => setRecebendo(null)}>
        {recebendo && (
          <form onSubmit={confirmarRecebimento}>
            <p style={{ marginBottom: 16 }}>
              <strong>{recebendo.cliente || recebendo.nomeProduto}</strong>
              <br />
              <small className="dica">
                {recebendo.forma} · falta receber {dinheiro(recebendo.pendente)}
              </small>
            </p>
            <div className="linha-campos">
              <div className="campo">
                <label>Valor recebido (R$) *</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={valorReceber}
                  onChange={(e) => setValorReceber(e.target.value)}
                  placeholder="0,00"
                  required
                  autoFocus
                />
              </div>
              <div className="campo">
                <label>Data</label>
                <input type="date" value={dataReceber} onChange={(e) => setDataReceber(e.target.value)} max={hoje()} />
              </div>
            </div>
            <div className="acoes-formulario">
              <button type="button" className="btn btn-secundario" onClick={() => setRecebendo(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-sucesso" disabled={salvando}>
                {salvando ? 'Salvando...' : 'Confirmar recebimento'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
