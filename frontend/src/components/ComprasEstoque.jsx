import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, dinheiro, lerErro } from '../api/client.js';
import { inicioDoMes, fimDoMes, dataHora } from '../utils/datas.js';
import Aviso from './Aviso.jsx';
import Icone from './Icone.jsx';
import Modal from './Modal.jsx';

const hoje = () => new Date().toISOString().slice(0, 10);

export default function ComprasEstoque({ periodo, aoAlterar }) {
  const [compras, setCompras] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [fornecedores, setFornecedores] = useState([]);
  const [modal, setModal] = useState(false);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [produtoId, setProdutoId] = useState('');
  const [varianteId, setVarianteId] = useState('');
  const [quantidade, setQuantidade] = useState('1');
  const [custo, setCusto] = useState('');
  const [itens, setItens] = useState([]);
  const [form, setForm] = useState({ fornecedorId: '', data: hoje(), situacaoPagamento: 'pago', vencimento: '', formaPagamento: 'Pix', observacao: '' });
  const [pagando, setPagando] = useState(null);
  const [pagamento, setPagamento] = useState({ valor: '', data: hoje(), formaPagamento: 'Pix' });
  const [cancelando, setCancelando] = useState(null);

  const carregar = useCallback(async () => {
    try {
      const [resCompras, resProdutos, resCadastros] = await Promise.all([
        api.get('/compras', { params: { inicio: inicioDoMes(periodo.ano, periodo.mes).toISOString(), fim: fimDoMes(periodo.ano, periodo.mes).toISOString() } }),
        api.get('/produtos'), api.get('/cadastros'),
      ]);
      setCompras(resCompras.data.compras || []);
      setProdutos(resProdutos.data.produtos || []);
      setFornecedores((resCadastros.data.fornecedores || []).filter((item) => item.ativo));
    } catch (e) { setErro(lerErro(e)); }
  }, [periodo]);

  useEffect(() => { carregar(); }, [carregar]);
  const produto = produtos.find((item) => item._id === produtoId);
  const variante = produto?.variantes?.find((item) => item._id === varianteId);
  const total = useMemo(() => itens.reduce((soma, item) => soma + item.quantidade * item.custoUnitario, 0), [itens]);

  const abrir = () => {
    setItens([]); setProdutoId(''); setVarianteId(''); setQuantidade('1'); setCusto(''); setErro('');
    setForm({ fornecedorId: '', data: hoje(), situacaoPagamento: 'pago', vencimento: '', formaPagamento: 'Pix', observacao: '' });
    setModal(true);
  };

  const adicionar = () => {
    if (!produto) return setErro('Escolha um produto.');
    if (produto.variantes?.length && !variante) return setErro('Escolha a variação.');
    const qtd = Number(quantidade);
    const custoNumero = Number(String(custo).replace(',', '.'));
    if (!Number.isSafeInteger(qtd) || qtd < 1) return setErro('Informe uma quantidade inteira válida.');
    if (!Number.isFinite(custoNumero) || custoNumero < 0) return setErro('Informe um custo válido.');
    const chave = `${produtoId}:${varianteId || ''}`;
    if (itens.some((item) => item.chave === chave)) return setErro('Este item já está na compra.');
    setItens((lista) => [...lista, {
      chave, produtoId, varianteId: varianteId || null, quantidade: qtd, custoUnitario: custoNumero,
      nome: produto.nome, nomeVariante: variante?.nome || '',
    }]);
    setQuantidade('1'); setCusto(''); setErro('');
  };

  const salvar = async (e) => {
    e.preventDefault();
    if (!itens.length) return setErro('Adicione ao menos um produto.');
    setSalvando(true); setErro('');
    try {
      await api.post('/compras', {
        ...form, data: new Date(`${form.data}T12:00:00`).toISOString(),
        vencimento: form.situacaoPagamento === 'a_pagar' ? new Date(`${form.vencimento}T12:00:00`).toISOString() : undefined,
        itens: itens.map(({ produtoId: id, varianteId: variacao, quantidade: qtd, custoUnitario: valor }) => ({ produtoId: id, varianteId: variacao, quantidade: qtd, custoUnitario: valor.toFixed(2) })),
      });
      setModal(false); await carregar(); aoAlterar?.();
    } catch (e2) { setErro(lerErro(e2)); }
    finally { setSalvando(false); }
  };

  const confirmarPagamento = async (e) => {
    e.preventDefault(); setSalvando(true); setErro('');
    try {
      await api.post(`/compras/${pagando._id}/pagamentos`, { ...pagamento, data: new Date(`${pagamento.data}T12:00:00`).toISOString() });
      setPagando(null); await carregar(); aoAlterar?.();
    } catch (e2) { setErro(lerErro(e2)); }
    finally { setSalvando(false); }
  };

  const confirmarCancelamento = async () => {
    try { await api.delete(`/compras/${cancelando._id}`); setCancelando(null); await carregar(); aoAlterar?.(); }
    catch (e) { setCancelando(null); setErro(lerErro(e)); }
  };

  return <section className="cartao" style={{ marginTop: 20 }}>
    <div className="cabecalho-pagina" style={{ marginBottom: 14 }}>
      <div><h2>Compras de estoque</h2><p>Entradas de mercadoria ligadas ao caixa e às contas a pagar.</p></div>
      <button className="btn btn-primario" onClick={abrir}><Icone nome="mais" /> Nova compra</button>
    </div>
    <Aviso tipo="erro">{erro}</Aviso>
    {compras.length === 0 ? <p className="texto-suave">Nenhuma compra registrada neste mês.</p> : <div className="lista-vendas">
      {compras.map((compra) => <div className="item-venda" key={compra._id}>
        <div className="venda-info"><strong>{compra.nomeFornecedor || 'Compra de estoque'}</strong><small>{dataHora(compra.data)} · {compra.itens.length} {compra.itens.length === 1 ? 'item' : 'itens'} · {compra.status === 'cancelada' ? 'Cancelada' : compra.status === 'paga' ? 'Paga' : 'Em aberto'}</small></div>
        <strong>{dinheiro(compra.total)}</strong>
        {compra.status === 'aberta' && <button className="btn btn-sucesso btn-pequeno" onClick={() => { setPagando(compra); setPagamento({ valor: String(compra.valorPendente).replace('.', ','), data: hoje(), formaPagamento: 'Pix' }); }}>Pagar</button>}
        {compra.status === 'aberta' && compra.pagamentos.length === 0 && <button className="desfazer" onClick={() => setCancelando(compra)} aria-label="Cancelar compra"><Icone nome="lixeira" /></button>}
      </div>)}
    </div>}

    <Modal aberto={modal} titulo="Nova compra de estoque" aoFechar={() => setModal(false)}>
      <form onSubmit={salvar}>
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <div className="linha-campos"><div className="campo"><label>Fornecedor</label><select value={form.fornecedorId} onChange={(e) => setForm((f) => ({ ...f, fornecedorId: e.target.value }))}><option value="">Sem fornecedor</option>{fornecedores.map((f) => <option key={f._id} value={f._id}>{f.nome}</option>)}</select></div><div className="campo"><label>Data</label><input type="date" value={form.data} max={hoje()} onChange={(e) => setForm((f) => ({ ...f, data: e.target.value }))} /></div></div>
        <div className="campo"><label>Produto</label><select value={produtoId} onChange={(e) => { const id = e.target.value; setProdutoId(id); const p = produtos.find((x) => x._id === id); setVarianteId(p?.variantes?.[0]?._id || ''); setCusto(String(p?.variantes?.[0]?.precoCusto ?? p?.precoCusto ?? '').replace('.', ',')); }}><option value="">Escolha</option>{produtos.map((p) => <option key={p._id} value={p._id}>{p.nome}</option>)}</select></div>
        {produto?.variantes?.length > 0 && <div className="campo"><label>Variação</label><select value={varianteId} onChange={(e) => { const id = e.target.value; setVarianteId(id); setCusto(String(produto.variantes.find((v) => v._id === id)?.precoCusto ?? '').replace('.', ',')); }}>{produto.variantes.map((v) => <option key={v._id} value={v._id}>{v.nome}</option>)}</select></div>}
        <div className="linha-campos"><div className="campo"><label>Quantidade</label><input type="number" min="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} /></div><div className="campo"><label>Custo unitário</label><input inputMode="decimal" value={custo} onChange={(e) => setCusto(e.target.value)} /></div></div>
        <button type="button" className="btn btn-secundario" onClick={adicionar}>Adicionar item</button>
        {itens.map((item) => <div className="item-venda" key={item.chave}><div className="venda-info"><strong>{item.nome}{item.nomeVariante ? ` · ${item.nomeVariante}` : ''}</strong><small>{item.quantidade} × {dinheiro(item.custoUnitario)}</small></div><strong>{dinheiro(item.quantidade * item.custoUnitario)}</strong><button type="button" className="desfazer" onClick={() => setItens((lista) => lista.filter((x) => x.chave !== item.chave))}><Icone nome="fechar" /></button></div>)}
        <div className="numero-destaque" style={{ marginTop: 14 }}><small>Total</small><strong>{dinheiro(total)}</strong></div>
        <div className="campo"><label>Pagamento</label><select value={form.situacaoPagamento} onChange={(e) => setForm((f) => ({ ...f, situacaoPagamento: e.target.value }))}><option value="pago">Pago agora</option><option value="a_pagar">Pagar depois</option></select></div>
        {form.situacaoPagamento === 'pago' ? <div className="campo"><label>Forma de pagamento</label><input value={form.formaPagamento} onChange={(e) => setForm((f) => ({ ...f, formaPagamento: e.target.value }))} /></div> : <div className="campo"><label>Vencimento</label><input type="date" required value={form.vencimento} onChange={(e) => setForm((f) => ({ ...f, vencimento: e.target.value }))} /></div>}
        <div className="campo"><label>Observação</label><textarea value={form.observacao} onChange={(e) => setForm((f) => ({ ...f, observacao: e.target.value }))} /></div>
        <div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setModal(false)}>Cancelar</button><button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Registrar compra'}</button></div>
      </form>
    </Modal>

    <Modal aberto={!!pagando} titulo="Registrar pagamento" aoFechar={() => setPagando(null)}>{pagando && <form onSubmit={confirmarPagamento}><p>Falta pagar <strong>{dinheiro(pagando.valorPendente)}</strong>.</p><div className="linha-campos"><div className="campo"><label>Valor</label><input inputMode="decimal" value={pagamento.valor} onChange={(e) => setPagamento((p) => ({ ...p, valor: e.target.value }))} /></div><div className="campo"><label>Data</label><input type="date" max={hoje()} value={pagamento.data} onChange={(e) => setPagamento((p) => ({ ...p, data: e.target.value }))} /></div></div><div className="campo"><label>Forma</label><input value={pagamento.formaPagamento} onChange={(e) => setPagamento((p) => ({ ...p, formaPagamento: e.target.value }))} /></div><div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setPagando(null)}>Cancelar</button><button className="btn btn-sucesso" disabled={salvando}>Confirmar pagamento</button></div></form>}</Modal>
    <Modal aberto={!!cancelando} titulo="Cancelar compra" aoFechar={() => setCancelando(null)}>{cancelando && <><p>Cancelar esta compra e retirar suas unidades do estoque? Isso só funciona se elas ainda estiverem disponíveis.</p><div className="acoes-formulario"><button className="btn btn-secundario" onClick={() => setCancelando(null)}>Voltar</button><button className="btn btn-perigo" onClick={confirmarCancelamento}>Cancelar compra</button></div></>}</Modal>
  </section>;
}
