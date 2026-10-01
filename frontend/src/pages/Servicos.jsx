import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, dinheiro, lerErro } from '../api/client.js';
import Aviso from '../components/Aviso.jsx';
import Carregando from '../components/Carregando.jsx';
import Icone from '../components/Icone.jsx';
import Modal from '../components/Modal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { arquivoDocumentoServico } from '../utils/gerarDocumentoServicoPdf.js';

const STATUS_ORCAMENTO = { rascunho: 'Rascunho', enviado: 'Enviado', aprovado: 'Aprovado', recusado: 'Recusado', expirado: 'Expirado', convertido: 'Virou OS' };
const STATUS_ORDEM = { aguardando: 'Aguardando', em_andamento: 'Em andamento', concluida: 'Concluída', cancelada: 'Cancelada' };
const FILTROS = {
  orcamentos: [
    ['todos', 'Todos'], ['negociacao', 'Em negociação'], ['aprovado', 'Aprovados'],
    ['abertos', 'Em aberto'], ['recusado', 'Recusados'], ['expirado', 'Expirados'], ['convertido', 'Viraram OS'],
  ],
  ordens: [['todos', 'Todas'], ['aguardando', 'Aguardando'], ['em_andamento', 'Em andamento'], ['concluida', 'Concluídas'], ['cancelada', 'Canceladas']],
  servicos: [['todos', 'Todos'], ['ativo', 'Ativos'], ['inativo', 'Inativos']],
};
const SERVICO_VAZIO = { nome: '', descricao: '', categoria: 'Serviços', preco: '', custo: '', duracaoMinutos: '' };
const ORCAMENTO_VAZIO = { clienteId: '', nomeCliente: '', validade: '', equipamento: '', observacao: '', desconto: '', itens: [] };
const ITEM_VAZIO = { tipo: 'servico', id: '', varianteId: '', descricao: '', quantidade: 1, precoUnitario: '' };
const VENDA_VAZIA = () => ({ canalVenda: 'Outro', formaPagamento: 'Dinheiro', data: new Date().toISOString().slice(0, 10) });

const dataCurta = (valor) => valor ? new Intl.DateTimeFormat('pt-BR').format(new Date(valor)) : 'Sem validade';

export default function Servicos() {
  const { usuario } = useAuth();
  const [parametros, setParametros] = useSearchParams();
  const abaInicial = ['orcamentos', 'ordens', 'servicos'].includes(parametros.get('aba')) ? parametros.get('aba') : 'orcamentos';
  const orcamentoDestaque = parametros.get('orcamento');
  const [aba, setAba] = useState(abaInicial);
  const [filtroStatus, setFiltroStatus] = useState(parametros.get('status') || 'todos');
  const [dados, setDados] = useState({ servicos: [], orcamentos: [], ordens: [], produtos: [], clientes: [], canais: [], pagamentos: [] });
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(''); const [sucesso, setSucesso] = useState('');
  const [busca, setBusca] = useState('');
  const [modalServico, setModalServico] = useState(null);
  const [modalOrcamento, setModalOrcamento] = useState(null);
  const [modalOrdem, setModalOrdem] = useState(null);
  const [modalVenda, setModalVenda] = useState(null);
  const [documentoPdf, setDocumentoPdf] = useState(null);
  const [item, setItem] = useState(ITEM_VAZIO);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [servicos, orcamentos, ordens, produtos, clientes, cadastros] = await Promise.all([
        api.get('/servicos'), api.get('/orcamentos'), api.get('/ordens-servico'), api.get('/produtos'), api.get('/clientes'), api.get('/cadastros'),
      ]);
      setDados({ servicos: servicos.data.servicos || [], orcamentos: orcamentos.data.orcamentos || [], ordens: ordens.data.ordens || [], produtos: produtos.data.produtos || [], clientes: clientes.data.clientes || [], canais: (cadastros.data.canais || []).filter((x) => x.ativo), pagamentos: (cadastros.data.pagamentos || []).filter((x) => x.ativo) });
    } catch (e) { setErro(lerErro(e)); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => () => { if (documentoPdf?.url) URL.revokeObjectURL(documentoPdf.url); }, [documentoPdf]);
  useEffect(() => {
    if (!orcamentoDestaque || !dados.orcamentos.length) return;
    document.getElementById(`orcamento-${orcamentoDestaque}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [dados.orcamentos, orcamentoDestaque]);
  const avisar = (texto) => { setSucesso(texto); setTimeout(() => setSucesso(''), 3000); };

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = aba === 'servicos' ? dados.servicos : aba === 'ordens' ? dados.ordens : dados.orcamentos;
    return lista.filter((registro) => {
      const correspondeStatus = filtroStatus === 'todos'
        || (aba === 'servicos' && filtroStatus === (registro.ativo ? 'ativo' : 'inativo'))
        || (aba === 'orcamentos' && filtroStatus === 'negociacao' && ['rascunho', 'enviado'].includes(registro.status))
        || (aba === 'orcamentos' && filtroStatus === 'abertos' && ['rascunho', 'enviado', 'aprovado'].includes(registro.status))
        || registro.status === filtroStatus;
      const correspondeBusca = !termo || [registro.nome, registro.nomeCliente, registro.equipamento, registro.numero].some((valor) => String(valor || '').toLowerCase().includes(termo));
      return correspondeStatus && correspondeBusca;
    });
  }, [aba, busca, dados, filtroStatus]);

  const trocarVisao = (novaAba, novoFiltro = 'todos') => {
    setAba(novaAba); setFiltroStatus(novoFiltro); setBusca('');
    const proximos = new URLSearchParams(parametros);
    proximos.set('aba', novaAba);
    if (novoFiltro === 'todos') proximos.delete('status'); else proximos.set('status', novoFiltro);
    proximos.delete('orcamento');
    setParametros(proximos, { replace: true });
  };
  const contarFiltro = (valor) => {
    const lista = aba === 'servicos' ? dados.servicos : aba === 'ordens' ? dados.ordens : dados.orcamentos;
    if (valor === 'todos') return lista.length;
    if (aba === 'servicos') return lista.filter((x) => valor === (x.ativo ? 'ativo' : 'inativo')).length;
    if (valor === 'negociacao') return lista.filter((x) => ['rascunho', 'enviado'].includes(x.status)).length;
    if (valor === 'abertos') return lista.filter((x) => ['rascunho', 'enviado', 'aprovado'].includes(x.status)).length;
    return lista.filter((x) => x.status === valor).length;
  };

  const abrirServico = (servico = null) => setModalServico(servico ? { ...servico, _editando: servico._id } : { ...SERVICO_VAZIO });
  const salvarServico = async (e) => {
    e.preventDefault(); setSalvando(true); setErro('');
    try {
      if (modalServico._editando) await api.put(`/servicos/${modalServico._editando}`, modalServico);
      else await api.post('/servicos', modalServico);
      setModalServico(null); avisar('Serviço salvo!'); await carregar();
    } catch (e2) { setErro(lerErro(e2)); } finally { setSalvando(false); }
  };
  const alternarServico = async (servico) => {
    try { await api.put(`/servicos/${servico._id}`, { ativo: !servico.ativo }); await carregar(); } catch (e) { setErro(lerErro(e)); }
  };

  const abrirOrcamento = (orcamento = null) => {
    setItem({ ...ITEM_VAZIO });
    setModalOrcamento(orcamento ? {
      _editando: orcamento._id, clienteId: orcamento.cliente || '', nomeCliente: orcamento.nomeCliente,
      validade: orcamento.validade ? new Date(orcamento.validade).toISOString().slice(0, 10) : '', equipamento: orcamento.equipamento,
      observacao: orcamento.observacao, desconto: orcamento.desconto || '', itens: orcamento.itens.map((linha) => ({ tipo: linha.tipo, id: linha.produto || linha.servico || '', varianteId: linha.varianteId || '', descricao: linha.descricao, quantidade: linha.quantidade, precoUnitario: linha.precoUnitario })),
    } : { ...ORCAMENTO_VAZIO, itens: [] });
  };
  const adicionarItem = () => {
    if (item.tipo !== 'avulso' && !item.id) return setErro('Escolha o produto ou serviço.');
    if (item.tipo === 'avulso' && !item.descricao.trim()) return setErro('Descreva o item avulso.');
    const origem = item.tipo === 'servico' ? dados.servicos.find((x) => x._id === item.id) : dados.produtos.find((x) => x._id === item.id);
    if (item.tipo === 'produto' && origem?.variantes?.length && !item.varianteId) return setErro('Escolha uma variação do produto.');
    const variante = origem?.variantes?.find((x) => x._id === item.varianteId);
    const novo = { ...item, descricao: item.descricao || (variante ? `${origem.nome} · ${variante.nome}` : origem?.nome || ''), quantidade: Number(item.quantidade) || 1, precoUnitario: item.precoUnitario === '' ? (variante?.precoVenda ?? origem?.preco ?? origem?.precoVenda ?? 0) : item.precoUnitario };
    setModalOrcamento((atual) => ({ ...atual, itens: [...atual.itens, novo] })); setItem({ ...ITEM_VAZIO }); setErro('');
  };
  const salvarOrcamento = async (e) => {
    e.preventDefault(); if (!modalOrcamento.itens.length) return setErro('Adicione pelo menos um item.');
    setSalvando(true); setErro('');
    try {
      if (modalOrcamento._editando) await api.put(`/orcamentos/${modalOrcamento._editando}`, modalOrcamento);
      else await api.post('/orcamentos', modalOrcamento);
      setModalOrcamento(null); avisar('Orçamento salvo!'); await carregar();
    } catch (e2) { setErro(lerErro(e2)); } finally { setSalvando(false); }
  };
  const statusOrcamento = async (id, status) => { try { await api.put(`/orcamentos/${id}/status`, { status }); avisar('Situação atualizada!'); await carregar(); } catch (e) { setErro(lerErro(e)); } };
  const criarOrdem = async (orcamento) => { try { await api.post(`/orcamentos/${orcamento._id}/ordem-servico`, {}); trocarVisao('ordens', 'aguardando'); avisar('Ordem de serviço criada!'); await carregar(); } catch (e) { setErro(lerErro(e)); } };
  const salvarOrdem = async (e) => { e.preventDefault(); setSalvando(true); try { await api.put(`/ordens-servico/${modalOrdem._id}`, modalOrdem); setModalOrdem(null); avisar('Ordem atualizada!'); await carregar(); } catch (e2) { setErro(lerErro(e2)); } finally { setSalvando(false); } };
  const statusOrdem = async (id, status) => { try { await api.put(`/ordens-servico/${id}/status`, { status }); avisar('Situação atualizada!'); await carregar(); } catch (e) { setErro(lerErro(e)); } };
  const abrirVenda = (ordem) => { const base = VENDA_VAZIA(); setModalVenda({ ...base, ordem, canalVenda: dados.canais[0]?.nome || base.canalVenda, formaPagamento: dados.pagamentos[0]?.nome || base.formaPagamento }); };
  const converterVenda = async (e) => { e.preventDefault(); setSalvando(true); setErro(''); try { await api.post(`/ordens-servico/${modalVenda.ordem._id}/converter-venda`, { canalVenda: modalVenda.canalVenda, formaPagamento: modalVenda.formaPagamento, data: `${modalVenda.data}T12:00:00` }); setModalVenda(null); avisar('Serviço registrado no histórico de vendas!'); await carregar(); } catch (e2) { setErro(lerErro(e2)); } finally { setSalvando(false); } };
  const lojaPdf = { ...(usuario?.loja || {}), nome: usuario?.loja?.nome || usuario?.nome || 'Minha loja' };
  const prepararPdf = (documento, tipo) => arquivoDocumentoServico(documento, tipo, lojaPdf);
  const visualizarPdf = (documento, tipo) => { try { const gerado = prepararPdf(documento, tipo); setDocumentoPdf((anterior) => { if (anterior?.url) URL.revokeObjectURL(anterior.url); return { ...gerado, url: URL.createObjectURL(gerado.arquivo), titulo: tipo === 'ordem' ? `OS #${documento.numero}` : `Orçamento #${documento.numero}` }; }); } catch { setErro('Não foi possível montar o documento.'); } };
  const compartilharPdf = async (documento, tipo) => { try { const gerado = prepararPdf(documento, tipo); if (navigator.canShare?.({ files: [gerado.arquivo] })) { await navigator.share({ files: [gerado.arquivo], title: tipo === 'ordem' ? `Ordem de serviço #${documento.numero}` : `Orçamento #${documento.numero}` }); return; } gerado.pdf.save(gerado.nome); avisar('PDF baixado. No computador, anexe o arquivo na conversa do WhatsApp.'); } catch (e) { if (e?.name !== 'AbortError') setErro('Não foi possível compartilhar o documento.'); } };
  const compartilharLink = async (orcamento) => { try { const { data } = await api.post(`/orcamentos/${orcamento._id}/link`); const url = `${window.location.origin}/orcamento/${data.token}`; if (navigator.share) await navigator.share({ title: `Orçamento #${orcamento.numero}`, text: `${lojaPdf.nome} enviou um orçamento para você conferir e responder.`, url }); else { await navigator.clipboard.writeText(url); avisar('Link seguro copiado!'); } await carregar(); } catch (e) { if (e?.name !== 'AbortError') setErro(lerErro(e)); } };
  const revogarLink = async (orcamento) => { if (!window.confirm('Desativar o link enviado? A cliente não conseguirá mais abrir nem responder por ele.')) return; try { await api.delete(`/orcamentos/${orcamento._id}/link`); avisar('Link desativado. Você pode criar outro quando quiser.'); } catch (e) { setErro(lerErro(e)); } };
  const excluirOrcamento = async (orcamento) => { if (!window.confirm(`Remover o orçamento #${orcamento.numero}? Essa ação não pode ser desfeita.`)) return; try { await api.delete(`/orcamentos/${orcamento._id}`); avisar('Orçamento removido.'); await carregar(); } catch (e) { setErro(lerErro(e)); } };
  const cancelarOrdem = async (ordem) => { if (!window.confirm(`Cancelar a ordem de serviço #${ordem.numero}?`)) return; await statusOrdem(ordem._id, 'cancelada'); };

  if (carregando && !dados.servicos.length && !dados.orcamentos.length && !dados.ordens.length) return <Carregando texto="Preparando serviços..." />;
  return <>
    <div className="cabecalho-pagina"><div><h1>Serviços</h1><p>Crie orçamentos profissionais e acompanhe cada trabalho até a conclusão.</p></div><button className="btn btn-primario" onClick={() => aba === 'servicos' ? abrirServico() : abrirOrcamento()}><Icone nome="mais" /> {aba === 'servicos' ? 'Novo serviço' : 'Novo orçamento'}</button></div>
    <Aviso tipo="erro">{erro}</Aviso><Aviso tipo="sucesso">{sucesso}</Aviso>
    <div className="servicos-resumo">
      <button type="button" onClick={() => trocarVisao('orcamentos', 'negociacao')}><small>Em negociação</small><strong>{dados.orcamentos.filter((x) => ['rascunho', 'enviado'].includes(x.status)).length}</strong><span>Ver orçamentos</span></button>
      <button type="button" onClick={() => trocarVisao('ordens', 'em_andamento')}><small>Em execução</small><strong>{dados.ordens.filter((x) => x.status === 'em_andamento').length}</strong><span>Acompanhar serviços</span></button>
      <button type="button" onClick={() => trocarVisao('ordens', 'concluida')}><small>Concluídas</small><strong>{dados.ordens.filter((x) => x.status === 'concluida').length}</strong><span>Registrar vendas</span></button>
      <button type="button" onClick={() => trocarVisao('orcamentos', 'abertos')}><small>Valor em aberto</small><strong>{dinheiro(dados.orcamentos.filter((x) => !['recusado', 'expirado', 'convertido'].includes(x.status)).reduce((s, x) => s + x.total, 0))}</strong><span>Ver oportunidades</span></button>
    </div>
    <div className="servicos-barra"><div className="abas"><button className={aba === 'orcamentos' ? 'ativo' : ''} onClick={() => trocarVisao('orcamentos')}>Orçamentos</button><button className={aba === 'ordens' ? 'ativo' : ''} onClick={() => trocarVisao('ordens')}>Ordens de serviço</button><button className={aba === 'servicos' ? 'ativo' : ''} onClick={() => trocarVisao('servicos')}>Tabela de serviços</button></div><input type="search" placeholder={aba === 'servicos' ? 'Buscar serviço...' : 'Buscar por cliente, número ou equipamento'} value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
    <div className="servicos-filtros" aria-label="Filtrar por situação">{FILTROS[aba].map(([valor, rotulo]) => <button type="button" className={filtroStatus === valor ? 'ativo' : ''} onClick={() => trocarVisao(aba, valor)} key={valor}>{rotulo} <span>{contarFiltro(valor)}</span></button>)}</div>
    {!filtrados.length ? <div className="vazio"><div className="vazio-icone"><Icone nome={busca || filtroStatus !== 'todos' ? 'busca' : 'ajustes'} /></div><h3>{busca || filtroStatus !== 'todos' ? 'Nenhum resultado encontrado' : 'Nada por aqui ainda'}</h3><p>{busca || filtroStatus !== 'todos' ? 'Tente limpar a busca ou escolher outra situação.' : 'Comece cadastrando um serviço ou criando seu primeiro orçamento.'}</p>{(busca || filtroStatus !== 'todos') && <button type="button" className="btn btn-secundario" onClick={() => trocarVisao(aba)}>Limpar filtros</button>}</div> : <div className="servicos-lista">
      {aba === 'servicos' && filtrados.map((servico) => <article className="cartao servico-item" key={servico._id}><div><span className={`status-ponto ${servico.ativo ? 'ativo' : ''}`} /><div><h3>{servico.nome}</h3><p>{servico.categoria} {servico.duracaoMinutos ? `· ${servico.duracaoMinutos} min` : ''}</p></div></div><strong>{dinheiro(servico.preco)}</strong><div><button className="btn btn-secundario btn-pequeno" onClick={() => abrirServico(servico)}>Editar</button><button className="btn btn-fantasma btn-pequeno" onClick={() => alternarServico(servico)}>{servico.ativo ? 'Inativar' : 'Ativar'}</button></div></article>)}
      {aba === 'orcamentos' && filtrados.map((orcamento) => <article id={`orcamento-${orcamento._id}`} className={`cartao documento-servico ${orcamentoDestaque === orcamento._id ? 'documento-destaque' : ''}`} key={orcamento._id}><header><div><small>ORÇAMENTO #{orcamento.numero}</small><h3>{orcamento.nomeCliente}</h3><p>{orcamento.equipamento || `${orcamento.itens.length} item(ns)`}</p></div><span className={`documento-status ${orcamento.status}`}>{STATUS_ORCAMENTO[orcamento.status]}</span></header><div className="documento-servico-valores"><span>Validade <strong>{dataCurta(orcamento.validade)}</strong></span><span>Total <strong>{dinheiro(orcamento.total)}</strong></span></div><footer><button className="btn btn-fantasma btn-pequeno" onClick={() => visualizarPdf(orcamento, 'orcamento')}><Icone nome="olho" /> Ver PDF</button><button className="btn btn-fantasma btn-pequeno" onClick={() => compartilharPdf(orcamento, 'orcamento')}><Icone nome="baixar" /> PDF</button>{['rascunho', 'enviado', 'expirado'].includes(orcamento.status) && <button className="btn btn-secundario btn-pequeno" onClick={() => abrirOrcamento(orcamento)}>Editar</button>}{['rascunho', 'enviado'].includes(orcamento.status) && <button className="btn btn-primario btn-pequeno" onClick={() => compartilharLink(orcamento)}><Icone nome="mensagem" /> Enviar para cliente</button>}{orcamento.status === 'enviado' && <button className="btn btn-fantasma btn-pequeno" onClick={() => revogarLink(orcamento)}>Desativar link</button>}{['rascunho', 'enviado'].includes(orcamento.status) && <button className="btn btn-secundario btn-pequeno" onClick={() => statusOrcamento(orcamento._id, 'aprovado')}>Aprovar manualmente</button>}{orcamento.status === 'aprovado' && <button className="btn btn-primario btn-pequeno" onClick={() => criarOrdem(orcamento)}>Criar ordem de serviço</button>}{['rascunho', 'recusado', 'expirado'].includes(orcamento.status) && <button className="btn btn-fantasma btn-pequeno acao-perigosa" onClick={() => excluirOrcamento(orcamento)}>Remover</button>}</footer></article>)}
      {aba === 'ordens' && filtrados.map((ordem) => <article className="cartao documento-servico" key={ordem._id}><header><div><small>OS #{ordem.numero}</small><h3>{ordem.nomeCliente}</h3><p>{ordem.equipamento || ordem.defeito || `${ordem.itens.length} item(ns)`}</p></div><span className={`documento-status ${ordem.status}`}>{STATUS_ORDEM[ordem.status]}</span></header><div className="documento-servico-valores"><span>Início <strong>{ordem.iniciadaEm ? dataCurta(ordem.iniciadaEm) : 'Não iniciada'}</strong></span><span>Total <strong>{dinheiro(ordem.total)}</strong></span></div><footer><button className="btn btn-fantasma btn-pequeno" onClick={() => visualizarPdf(ordem, 'ordem')}><Icone nome="olho" /> Ver PDF</button><button className="btn btn-fantasma btn-pequeno" onClick={() => compartilharPdf(ordem, 'ordem')}><Icone nome="compartilhar" /> Compartilhar</button>{!['concluida', 'cancelada'].includes(ordem.status) && <button className="btn btn-secundario btn-pequeno" onClick={() => setModalOrdem({ ...ordem })}>Detalhes</button>}{['aguardando', 'em_andamento'].includes(ordem.status) && <button className="btn btn-fantasma btn-pequeno acao-perigosa" onClick={() => cancelarOrdem(ordem)}>Cancelar</button>}{ordem.status === 'aguardando' && <button className="btn btn-primario btn-pequeno" onClick={() => statusOrdem(ordem._id, 'em_andamento')}>Iniciar serviço</button>}{ordem.status === 'em_andamento' && <button className="btn btn-primario btn-pequeno" onClick={() => statusOrdem(ordem._id, 'concluida')}>Concluir</button>}{ordem.status === 'concluida' && !ordem.venda && <button className="btn btn-primario btn-pequeno" onClick={() => abrirVenda(ordem)}><Icone nome="dinheiro" /> Registrar venda</button>}{ordem.venda && <span className="documento-venda-ok"><Icone nome="certo" /> Venda registrada</span>}</footer></article>)}
    </div>}

    <Modal aberto={Boolean(modalServico)} titulo={modalServico?._editando ? 'Editar serviço' : 'Novo serviço'} aoFechar={() => setModalServico(null)}>{modalServico && <form onSubmit={salvarServico}><div className="campo"><label>Nome</label><input required value={modalServico.nome} onChange={(e) => setModalServico((x) => ({ ...x, nome: e.target.value }))} /></div><div className="campo"><label>Descrição</label><textarea rows="3" value={modalServico.descricao} onChange={(e) => setModalServico((x) => ({ ...x, descricao: e.target.value }))} /></div><div className="linha-campos"><div className="campo"><label>Preço</label><input required inputMode="decimal" value={modalServico.preco} onChange={(e) => setModalServico((x) => ({ ...x, preco: e.target.value }))} /></div><div className="campo"><label>Custo estimado</label><input inputMode="decimal" value={modalServico.custo} onChange={(e) => setModalServico((x) => ({ ...x, custo: e.target.value }))} /></div></div><div className="linha-campos"><div className="campo"><label>Categoria</label><input value={modalServico.categoria} onChange={(e) => setModalServico((x) => ({ ...x, categoria: e.target.value }))} /></div><div className="campo"><label>Duração em minutos</label><input type="number" min="0" value={modalServico.duracaoMinutos} onChange={(e) => setModalServico((x) => ({ ...x, duracaoMinutos: e.target.value }))} /></div></div><div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setModalServico(null)}>Cancelar</button><button className="btn btn-primario" disabled={salvando}>Salvar serviço</button></div></form>}</Modal>
    <Modal aberto={Boolean(modalOrcamento)} titulo={modalOrcamento?._editando ? 'Editar orçamento' : 'Novo orçamento'} aoFechar={() => setModalOrcamento(null)}>{modalOrcamento && <form className="servico-formulario" onSubmit={salvarOrcamento}><div className="linha-campos"><div className="campo"><label>Cliente cadastrado</label><select value={modalOrcamento.clienteId} onChange={(e) => setModalOrcamento((x) => ({ ...x, clienteId: e.target.value, nomeCliente: '' }))}><option value="">Digitar nome</option>{dados.clientes.map((c) => <option key={c._id} value={c._id}>{c.nome}</option>)}</select></div>{!modalOrcamento.clienteId && <div className="campo"><label>Nome do cliente</label><input required value={modalOrcamento.nomeCliente} onChange={(e) => setModalOrcamento((x) => ({ ...x, nomeCliente: e.target.value }))} /></div>}</div><div className="linha-campos"><div className="campo"><label>Equipamento ou referência</label><input value={modalOrcamento.equipamento} onChange={(e) => setModalOrcamento((x) => ({ ...x, equipamento: e.target.value }))} /></div><div className="campo"><label>Validade</label><input type="date" value={modalOrcamento.validade} onChange={(e) => setModalOrcamento((x) => ({ ...x, validade: e.target.value }))} /></div></div><fieldset className="servico-adicionar-item"><legend>Adicionar item</legend><select value={item.tipo} onChange={(e) => setItem({ ...ITEM_VAZIO, tipo: e.target.value })}><option value="servico">Serviço</option><option value="produto">Produto</option><option value="avulso">Item avulso</option></select>{item.tipo === 'servico' && <select value={item.id} onChange={(e) => setItem((x) => ({ ...x, id: e.target.value }))}><option value="">Escolha</option>{dados.servicos.filter((x) => x.ativo).map((x) => <option key={x._id} value={x._id}>{x.nome} · {dinheiro(x.preco)}</option>)}</select>}{item.tipo === 'produto' && <><select value={item.id} onChange={(e) => setItem((x) => ({ ...x, id: e.target.value, varianteId: '' }))}><option value="">Escolha</option>{dados.produtos.map((x) => <option key={x._id} value={x._id}>{x.nome} · {dinheiro(x.precoVenda)}</option>)}</select>{dados.produtos.find((x) => x._id === item.id)?.variantes?.length > 0 && <select value={item.varianteId} onChange={(e) => setItem((x) => ({ ...x, varianteId: e.target.value }))}><option value="">Escolha a variação</option>{dados.produtos.find((x) => x._id === item.id).variantes.map((v) => <option key={v._id} value={v._id}>{v.nome} · {dinheiro(v.precoVenda)}</option>)}</select>}</>}{item.tipo === 'avulso' && <input placeholder="Descrição" value={item.descricao} onChange={(e) => setItem((x) => ({ ...x, descricao: e.target.value }))} />}<input type="number" min="1" aria-label="Quantidade" value={item.quantidade} onChange={(e) => setItem((x) => ({ ...x, quantidade: e.target.value }))} /><input inputMode="decimal" placeholder="Preço opcional" aria-label="Preço" value={item.precoUnitario} onChange={(e) => setItem((x) => ({ ...x, precoUnitario: e.target.value }))} /><button type="button" className="btn btn-secundario" onClick={adicionarItem}><Icone nome="mais" /> Adicionar</button></fieldset><div className="servico-itens-form">{modalOrcamento.itens.map((linha, indice) => <div key={`${linha.tipo}-${linha.id}-${indice}`}><span>{linha.quantidade}× {linha.descricao || (linha.tipo === 'servico' ? dados.servicos.find((x) => x._id === linha.id)?.nome : dados.produtos.find((x) => x._id === linha.id)?.nome)}</span><strong>{linha.precoUnitario === '' ? 'Preço cadastrado' : dinheiro(Number(linha.precoUnitario) * Number(linha.quantidade))}</strong><button type="button" aria-label="Remover item" onClick={() => setModalOrcamento((x) => ({ ...x, itens: x.itens.filter((_, i) => i !== indice) }))}><Icone nome="fechar" /></button></div>)}</div><div className="linha-campos"><div className="campo"><label>Desconto</label><input inputMode="decimal" value={modalOrcamento.desconto} onChange={(e) => setModalOrcamento((x) => ({ ...x, desconto: e.target.value }))} /></div><div className="campo"><label>Observação</label><input value={modalOrcamento.observacao} onChange={(e) => setModalOrcamento((x) => ({ ...x, observacao: e.target.value }))} /></div></div><div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setModalOrcamento(null)}>Cancelar</button><button className="btn btn-primario" disabled={salvando}>Salvar orçamento</button></div></form>}</Modal>
    <Modal aberto={Boolean(modalOrdem)} titulo={modalOrdem ? `Detalhes da OS #${modalOrdem.numero}` : 'Ordem de serviço'} aoFechar={() => setModalOrdem(null)}>{modalOrdem && <form onSubmit={salvarOrdem}><div className="campo"><label>Equipamento</label><input value={modalOrdem.equipamento} onChange={(e) => setModalOrdem((x) => ({ ...x, equipamento: e.target.value }))} /></div><div className="campo"><label>Defeito relatado</label><textarea rows="3" value={modalOrdem.defeito} onChange={(e) => setModalOrdem((x) => ({ ...x, defeito: e.target.value }))} /></div><div className="campo"><label>Diagnóstico e serviço realizado</label><textarea rows="4" value={modalOrdem.diagnostico} onChange={(e) => setModalOrdem((x) => ({ ...x, diagnostico: e.target.value }))} /></div><div className="campo"><label>Observações</label><textarea rows="3" value={modalOrdem.observacao} onChange={(e) => setModalOrdem((x) => ({ ...x, observacao: e.target.value }))} /></div><div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setModalOrdem(null)}>Cancelar</button><button className="btn btn-primario" disabled={salvando}>Salvar detalhes</button></div></form>}</Modal>
    <Modal aberto={Boolean(modalVenda)} titulo={modalVenda ? `Registrar venda da OS #${modalVenda.ordem.numero}` : 'Registrar venda'} aoFechar={() => setModalVenda(null)}>{modalVenda && <form onSubmit={converterVenda}><div className="numero-destaque"><small>Valor da venda</small><strong>{dinheiro(modalVenda.ordem.total)}</strong></div><p className="texto-suave" style={{ margin: '12px 0 16px' }}>Os produtos usados terão o estoque baixado somente agora. Serviços não alteram o estoque.</p><div className="campo"><label>Canal da venda</label><select value={modalVenda.canalVenda} onChange={(e) => setModalVenda((x) => ({ ...x, canalVenda: e.target.value }))}>{dados.canais.length ? dados.canais.map((x) => <option key={x._id}>{x.nome}</option>) : <option>Outro</option>}</select></div><div className="campo"><label>Forma de pagamento</label><select value={modalVenda.formaPagamento} onChange={(e) => setModalVenda((x) => ({ ...x, formaPagamento: e.target.value }))}>{dados.pagamentos.length ? dados.pagamentos.map((x) => <option key={x._id}>{x.nome}</option>) : <option>Dinheiro</option>}</select></div><div className="campo"><label>Data</label><input type="date" required value={modalVenda.data} onChange={(e) => setModalVenda((x) => ({ ...x, data: e.target.value }))} /></div><div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setModalVenda(null)}>Cancelar</button><button className="btn btn-primario" disabled={salvando}>Confirmar venda</button></div></form>}</Modal>
    {documentoPdf && <div className="documento-preview-fundo" role="dialog" aria-modal="true" aria-label={`Prévia de ${documentoPdf.titulo}`}><header><div><strong>{documentoPdf.titulo}</strong><small>Confira antes de enviar ao cliente</small></div><a className="btn btn-secundario" href={documentoPdf.url} download={documentoPdf.nome}><Icone nome="baixar" /> Baixar</a><button className="btn btn-primario" onClick={async () => { if (navigator.canShare?.({ files: [documentoPdf.arquivo] })) await navigator.share({ files: [documentoPdf.arquivo], title: documentoPdf.titulo }).catch(() => {}); else documentoPdf.pdf.save(documentoPdf.nome); }}><Icone nome="compartilhar" /> Compartilhar</button><button className="btn btn-fantasma btn-icone" onClick={() => setDocumentoPdf(null)} aria-label="Fechar"><Icone nome="fechar" /></button></header><div><iframe src={documentoPdf.url} title={documentoPdf.titulo} /></div></div>}
  </>;
}
