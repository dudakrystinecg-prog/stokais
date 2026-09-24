import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import Aviso from '../components/Aviso.jsx';
import Carregando from '../components/Carregando.jsx';
import Icone from '../components/Icone.jsx';
import Modal from '../components/Modal.jsx';

const ABAS = [
  { id: 'categorias', titulo: 'Categorias', singular: 'categoria', icone: 'etiqueta', descricao: 'Organize produtos e o catálogo.' },
  { id: 'fornecedores', titulo: 'Fornecedores', singular: 'fornecedor', icone: 'loja', descricao: 'Centralize contatos de compra.' },
  { id: 'canais', titulo: 'Canais de venda', singular: 'canal', icone: 'compartilhar', descricao: 'Descubra de onde vêm as vendas.' },
  { id: 'pagamentos', titulo: 'Pagamentos', singular: 'forma de pagamento', icone: 'dinheiro', descricao: 'Configure taxas e recebimentos.' },
];

const vazio = (tipo) => ({
  nome: '', ativo: true,
  ...(tipo === 'fornecedores' ? { contato: '', whatsapp: '', email: '', observacoes: '' } : {}),
  ...(tipo === 'canais' ? { tipo: 'online' } : {}),
  ...(tipo === 'pagamentos' ? { taxaPercentual: '0', taxaFixa: '0', prazoRecebimento: '0' } : {}),
});

export default function Cadastros() {
  const [aba, setAba] = useState('categorias');
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(vazio('categorias'));
  const [excluindo, setExcluindo] = useState(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get('/cadastros');
      setDados(data);
    } catch (e) { setErro(lerErro(e)); }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const config = ABAS.find((item) => item.id === aba);
  const itens = useMemo(() => dados?.[aba] || [], [dados, aba]);
  const avisar = (texto) => {
    setSucesso(texto);
    setTimeout(() => setSucesso(''), 3000);
  };

  const abrirNovo = () => {
    setEditando({ novo: true });
    setForm(vazio(aba));
  };

  const abrirEdicao = (item) => {
    setEditando(item);
    setForm({ ...vazio(aba), ...item });
  };

  const mudar = (campo) => (e) => setForm((atual) => ({
    ...atual,
    [campo]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
  }));

  const salvar = async (e) => {
    e.preventDefault();
    if (!form.nome.trim()) return setErro('Informe um nome.');
    setSalvando(true);
    setErro('');
    try {
      if (editando?.novo) await api.post(`/cadastros/${aba}`, form);
      else await api.put(`/cadastros/${aba}/${editando._id}`, form);
      setEditando(null);
      avisar(editando?.novo ? 'Cadastro criado!' : 'Cadastro atualizado!');
      await carregar();
    } catch (e2) { setErro(lerErro(e2)); }
    finally { setSalvando(false); }
  };

  const alternar = async (item) => {
    try {
      await api.put(`/cadastros/${aba}/${item._id}`, { ativo: !item.ativo });
      await carregar();
    } catch (e) { setErro(lerErro(e)); }
  };

  const excluir = async () => {
    try {
      await api.delete(`/cadastros/${aba}/${excluindo._id}`);
      setExcluindo(null);
      avisar('Cadastro removido. O histórico foi preservado.');
      await carregar();
    } catch (e) { setErro(lerErro(e)); }
  };

  if (!dados) return <Carregando texto="Organizando seus cadastros..." />;

  return (
    <>
      <div className="cabecalho-pagina">
        <div><h1>Cadastros</h1><p>Opções que deixam produtos e vendas mais rápidos de preencher.</p></div>
        <button className="btn btn-primario" onClick={abrirNovo}><Icone nome="mais" /> Novo</button>
      </div>
      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      <div className="cadastros-abas" role="tablist">
        {ABAS.map((item) => (
          <button key={item.id} className={aba === item.id ? 'ativo' : ''} onClick={() => setAba(item.id)}>
            <Icone nome={item.icone} /><span>{item.titulo}</span><small>{dados[item.id]?.filter((x) => x.ativo).length || 0}</small>
          </button>
        ))}
      </div>

      <section className="cadastros-secao">
        <div className="cadastros-intro"><div><h2>{config.titulo}</h2><p>{config.descricao}</p></div></div>
        <div className="cadastros-lista">
          {itens.length === 0 ? (
            <div className="vazio"><div className="vazio-icone"><Icone nome={config.icone} /></div><h3>Nenhum cadastro ainda</h3><p>Crie o primeiro para usar nos seus lançamentos.</p></div>
          ) : itens.map((item) => (
            <article className={`cartao cadastro-item ${item.ativo ? '' : 'inativo'}`} key={item._id}>
              <span className="cadastro-icone"><Icone nome={config.icone} /></span>
              <div className="cadastro-info">
                <strong>{item.nome}</strong>
                <small>{aba === 'canais' ? ({ online: 'Online', fisico: 'Presencial', outro: 'Outro' }[item.tipo])
                  : aba === 'pagamentos' ? `${Number(item.taxaPercentual || 0).toLocaleString('pt-BR')}% + R$ ${Number(item.taxaFixa || 0).toFixed(2).replace('.', ',')} · ${item.prazoRecebimento || 0} dias`
                  : aba === 'fornecedores' ? (item.contato || item.whatsapp || item.email || 'Sem contato informado')
                  : (item.ativo ? 'Disponível nos produtos' : 'Oculta nos produtos')}</small>
              </div>
              <button className={`cadastro-status ${item.ativo ? 'ativo' : ''}`} onClick={() => alternar(item)}>{item.ativo ? 'Ativo' : 'Inativo'}</button>
              <button className="btn btn-fantasma btn-icone" onClick={() => abrirEdicao(item)} title="Editar"><Icone nome="editar" /></button>
              <button className="btn btn-fantasma btn-icone" onClick={() => setExcluindo(item)} title="Excluir"><Icone nome="lixeira" /></button>
            </article>
          ))}
        </div>
      </section>

      <Modal aberto={!!editando} titulo={`${editando?.novo ? 'Nova' : 'Editar'} ${config.singular}`} aoFechar={() => setEditando(null)}>
        <form onSubmit={salvar}>
          <div className="campo"><label>Nome *</label><input value={form.nome} onChange={mudar('nome')} autoFocus required /></div>
          {aba === 'fornecedores' && <>
            <div className="campo"><label>Pessoa de contato</label><input value={form.contato} onChange={mudar('contato')} /></div>
            <div className="linha-campos"><div className="campo"><label>WhatsApp</label><input value={form.whatsapp} onChange={mudar('whatsapp')} /></div><div className="campo"><label>E-mail</label><input type="email" value={form.email} onChange={mudar('email')} /></div></div>
            <div className="campo"><label>Observações</label><textarea value={form.observacoes} onChange={mudar('observacoes')} /></div>
          </>}
          {aba === 'canais' && <div className="campo"><label>Tipo</label><select value={form.tipo} onChange={mudar('tipo')}><option value="online">Online</option><option value="fisico">Presencial</option><option value="outro">Outro</option></select></div>}
          {aba === 'pagamentos' && <>
            <div className="linha-campos"><div className="campo"><label>Taxa percentual</label><input type="number" min="0" max="100" step="0.01" value={form.taxaPercentual} onChange={mudar('taxaPercentual')} /></div><div className="campo"><label>Taxa fixa (R$)</label><input type="number" min="0" step="0.01" value={form.taxaFixa} onChange={mudar('taxaFixa')} /></div></div>
            <div className="campo"><label>Prazo para receber (dias)</label><input type="number" min="0" value={form.prazoRecebimento} onChange={mudar('prazoRecebimento')} /></div>
          </>}
          <label className="caixa-marcar"><input type="checkbox" checked={form.ativo} onChange={mudar('ativo')} /><span>Disponível para uso</span></label>
          <div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setEditando(null)}>Cancelar</button><button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</button></div>
        </form>
      </Modal>

      <Modal aberto={!!excluindo} titulo="Remover cadastro" aoFechar={() => setExcluindo(null)}>
        <p>Remover <strong>{excluindo?.nome}</strong>? Vendas e produtos antigos não serão alterados.</p>
        <div className="acoes-formulario"><button className="btn btn-secundario" onClick={() => setExcluindo(null)}>Cancelar</button><button className="btn btn-perigo" onClick={excluir}>Remover</button></div>
      </Modal>
    </>
  );
}
