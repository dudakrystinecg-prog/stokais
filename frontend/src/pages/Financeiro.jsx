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
import AjudaInfo from '../components/AjudaInfo.jsx';
import { baixarCsv, serializarCsv, dinheiroCsv, dataCsv } from '../utils/gerarCsv.js';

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
  const [extrato, setExtrato] = useState({ resumo: {}, itens: [] });
  const [filtros, setFiltros] = useState({ tipo: 'todos', origem: 'todas', busca: '' });
  const [lancamento, setLancamento] = useState(null);
  const [formCaixa, setFormCaixa] = useState({ tipo: 'entrada', valor: '', data: hoje(), descricao: '', categoria: 'Outro', formaPagamento: '', impactaLucro: false });

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const params = {
          inicio: inicioDoMes(periodo.ano, periodo.mes).toISOString(),
          fim: fimDoMes(periodo.ano, periodo.mes).toISOString(),
      };
      const [resumo, movimentos] = await Promise.all([api.get('/financeiro', { params }), api.get('/financeiro/extrato', { params: { ...params, ...filtros } })]);
      setDados(resumo.data);
      setExtrato(movimentos.data);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, [periodo, filtros]);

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

  const abrirLancamento = (item = null) => {
    setLancamento(item || {});
    setFormCaixa(item ? { tipo: item.tipo, valor: String(item.valor).replace('.', ','), data: new Date(item.data).toISOString().slice(0, 10), descricao: item.descricao, categoria: item.categoria || 'Outro', formaPagamento: item.formaPagamento || '', impactaLucro: Boolean(item.impactaLucro) } : { tipo: 'entrada', valor: '', data: hoje(), descricao: '', categoria: 'Outro', formaPagamento: '', impactaLucro: false });
  };
  const salvarLancamento = async (e) => {
    e.preventDefault(); setSalvando(true); setErro('');
    try {
      const body = { ...formCaixa, data: new Date(`${formCaixa.data}T12:00:00`).toISOString() };
      if (lancamento?.id) await api.put(`/financeiro/lancamentos/${lancamento.id}`, body); else await api.post('/financeiro/lancamentos', body);
      setLancamento(null); avisar('Lançamento salvo!'); await carregar();
    } catch (e2) { setErro(lerErro(e2)); } finally { setSalvando(false); }
  };
  const excluirLancamento = async (item) => {
    if (!window.confirm(`Excluir “${item.descricao}”?`)) return;
    try { await api.delete(`/financeiro/lancamentos/${item.id}`); await carregar(); } catch (e) { setErro(lerErro(e)); }
  };
  const alternarAjustes = async () => {
    try { await api.patch('/financeiro/preferencias', { incluirLancamentosManuaisNoLucro: !dados.preferencias.incluirLancamentosManuaisNoLucro }); await carregar(); }
    catch (e) { setErro(lerErro(e)); }
  };
  const exportarExtrato = () => baixarCsv(`extrato-${periodo.ano}-${String(periodo.mes + 1).padStart(2, '0')}`, serializarCsv(extrato.itens, [
    { titulo: 'Data', valor: (i) => dataCsv(i.data) }, { titulo: 'Tipo', chave: 'tipo' }, { titulo: 'Origem', chave: 'origem' }, { titulo: 'Descrição', chave: 'descricao' }, { titulo: 'Categoria', chave: 'categoria' }, { titulo: 'Forma', chave: 'formaPagamento' }, { titulo: 'Valor', valor: (i) => dinheiroCsv(i.valor) },
  ]));

  return (
    <>
      <div className="cabecalho-pagina financeiro-cabecalho">
        <div>
          <h1>Financeiro</h1>
        </div>
        <div className="financeiro-acoes-topo">
          <button className="btn btn-primario" onClick={() => abrirLancamento()}><Icone nome="mais" /> Novo lançamento</button>
          <button className="btn btn-secundario" onClick={exportarExtrato}><Icone nome="baixar" /> Exportar extrato</button>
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

            <div className="linha-resumo-com-ajuda"><span>Fluxo de caixa</span><AjudaInfo titulo="Caixa não é lucro">Aqui aparece o dinheiro que realmente entrou ou saiu. Uma venda fiado só entra quando o recebimento é registrado.</AjudaInfo></div>
            <div className="financeiro-preferencia-linha">
              <label className="financeiro-preferencia">
                <input type="checkbox" checked={Boolean(dados.preferencias?.incluirLancamentosManuaisNoLucro)} onChange={alternarAjustes} />
                <span><strong>Considerar ajustes manuais no resultado</strong></span>
              </label>
              <AjudaInfo titulo="Ajustes manuais">Somente lançamentos marcados como impacto no lucro são considerados. Compras de estoque não são descontadas duas vezes.</AjudaInfo>
            </div>
          </>
        )}
      </section>

      <section className="cartao financeiro-extrato">
        <div className="financeiro-extrato-topo"><div className="titulo-com-ajuda"><h2>Extrato do período</h2><AjudaInfo titulo="O que aparece no extrato">Vendas recebidas, gastos, compras pagas e ajustes manuais.</AjudaInfo></div><strong>{dinheiro(extrato.resumo?.saldo || 0)}</strong></div>
        <div className="financeiro-filtros">
          <input type="search" placeholder="Buscar movimento" value={filtros.busca} onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))} />
          <select value={filtros.tipo} onChange={(e) => setFiltros((f) => ({ ...f, tipo: e.target.value }))}><option value="todos">Entradas e saídas</option><option value="entrada">Entradas</option><option value="saida">Saídas</option></select>
          <select value={filtros.origem} onChange={(e) => setFiltros((f) => ({ ...f, origem: e.target.value }))}><option value="todas">Todas as origens</option><option value="venda">Vendas</option><option value="gasto">Gastos</option><option value="compra">Compras</option><option value="manual">Manuais</option></select>
        </div>
        <div className="extrato-resumo"><span>Entradas <strong className="verde">{dinheiro(extrato.resumo?.entradas || 0)}</strong></span><span>Saídas <strong className="vermelho">{dinheiro(extrato.resumo?.saidas || 0)}</strong></span><span>{extrato.resumo?.quantidade || 0} movimentos</span></div>
        {extrato.itens?.length ? <div className="extrato-lista">{extrato.itens.map((item) => <article className="extrato-item" key={`${item.origem}-${item.id}`}><span className={`extrato-tipo ${item.tipo}`}><Icone nome={item.tipo === 'entrada' ? 'subiu' : 'caiu'} /></span><div><strong>{item.descricao}</strong><small>{diaEMes(item.data)} · {item.categoria}{item.formaPagamento ? ` · ${item.formaPagamento}` : ''}</small></div><strong className={item.tipo === 'entrada' ? 'verde' : 'vermelho'}>{item.tipo === 'entrada' ? '+' : '−'}{dinheiro(item.valor)}</strong>{item.editavel && <div className="extrato-acoes"><button className="btn btn-fantasma btn-icone" onClick={() => abrirLancamento(item)} aria-label="Editar"><Icone nome="editar" /></button><button className="btn btn-fantasma btn-icone" onClick={() => excluirLancamento(item)} aria-label="Excluir"><Icone nome="lixeira" /></button></div>}</article>)}</div> : <div className="vazio"><h3>Nenhum movimento</h3><p>Não encontramos movimentações com esses filtros.</p></div>}
      </section>

      {/* CONTAS A RECEBER (retrato atual, não depende do mês) */}
      {!carregando && receber && (
        <section className="cartao" style={{ marginTop: 20 }}>
          <div className="balanco-titulo" style={{ textAlign: 'left', marginBottom: 12 }}>
            <h2>Contas a receber</h2>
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
        <div className="balanco-titulo" style={{ textAlign: 'left', marginBottom: 12 }}><h2>Contas a pagar</h2></div>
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

      <Modal aberto={!!lancamento} titulo={lancamento?.id ? 'Editar lançamento' : 'Novo lançamento'} aoFechar={() => setLancamento(null)}>
        <form onSubmit={salvarLancamento}>
          <div className="linha-campos"><div className="campo"><label>Tipo</label><select value={formCaixa.tipo} onChange={(e) => setFormCaixa((f) => ({ ...f, tipo: e.target.value }))}><option value="entrada">Entrada</option><option value="saida">Saída</option></select></div><div className="campo"><label>Valor (R$)</label><input inputMode="decimal" value={formCaixa.valor} onChange={(e) => setFormCaixa((f) => ({ ...f, valor: e.target.value }))} required /></div></div>
          <div className="campo"><label>Descrição</label><input value={formCaixa.descricao} maxLength="200" onChange={(e) => setFormCaixa((f) => ({ ...f, descricao: e.target.value }))} required /></div>
          <div className="linha-campos"><div className="campo"><label>Categoria</label><input value={formCaixa.categoria} onChange={(e) => setFormCaixa((f) => ({ ...f, categoria: e.target.value }))} /></div><div className="campo"><label>Data</label><input type="date" max={hoje()} value={formCaixa.data} onChange={(e) => setFormCaixa((f) => ({ ...f, data: e.target.value }))} required /></div></div>
          <div className="campo"><label>Forma de pagamento (opcional)</label><input value={formCaixa.formaPagamento} onChange={(e) => setFormCaixa((f) => ({ ...f, formaPagamento: e.target.value }))} /></div>
          <label className="financeiro-preferencia"><input type="checkbox" checked={formCaixa.impactaLucro} onChange={(e) => setFormCaixa((f) => ({ ...f, impactaLucro: e.target.checked }))} /><span><strong>Este ajuste afeta o resultado</strong><small>Use para receitas ou despesas que não foram registradas em outra área.</small></span></label>
          <div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setLancamento(null)}>Cancelar</button><button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</button></div>
        </form>
      </Modal>
    </>
  );
}
