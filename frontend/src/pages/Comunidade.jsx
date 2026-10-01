import { useEffect, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';

const TIPOS = {
  ofertas: { rotulo: 'Ofertas', icone: 'etiqueta' },
  networking: { rotulo: 'Networking', icone: 'grupos' },
  dicas: { rotulo: 'Dicas', icone: 'raio' },
  suporte: { rotulo: 'Suporte', icone: 'escudo' },
  outro: { rotulo: 'Geral', icone: 'mensagem' },
};

const FORM_VAZIO = { titulo: '', descricao: '', link: '', tipo: 'ofertas', ordem: 0 };

function CartaoGrupo({ grupo, parceiro = false, aoEditar, aoRemover }) {
  const tipo = TIPOS[grupo.tipo] || TIPOS.outro;
  const canal = grupo.link.includes('/channel/');
  return (
    <article className="cartao cartao-grupo">
      <div className="grupo-topo">
        <div className="grupo-icone"><Icone nome={tipo.icone} /></div>
        <span className="etiqueta">{tipo.rotulo}</span>
      </div>
      <div className="grupo-info">
        <h3>{grupo.titulo}</h3>
        {grupo.descricao && <p>{grupo.descricao}</p>}
      </div>
      <div className="grupo-rodape">
        <a href={grupo.link} target="_blank" rel="noreferrer" className="btn btn-primario btn-bloco">
          {canal ? 'Seguir canal' : 'Entrar no grupo'} <Icone nome="subiu" />
        </a>
        {parceiro && <span className="grupo-origem"><Icone nome="parceiro" /> Grupo de quem te indicou</span>}
        {aoEditar && (
          <div className="grupo-admin-acoes">
            <button className="btn btn-fantasma btn-pequeno" onClick={() => aoEditar(grupo)}><Icone nome="editar" /> Editar</button>
            <button className="btn btn-fantasma btn-pequeno" onClick={() => aoRemover(grupo)}><Icone nome="lixeira" /> Remover</button>
          </div>
        )}
      </div>
    </article>
  );
}

export default function Comunidade() {
  const { usuario } = useAuth();
  const [oficiais, setOficiais] = useState([]);
  const [doParceiro, setDoParceiro] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);

  const carregar = async () => {
    setErro('');
    try {
      const { data } = await api.get('/comunidade');
      setOficiais(data.oficiais || []);
      setDoParceiro(data.doParceiro || null);
    } catch (e) { setErro(lerErro(e)); }
    finally { setCarregando(false); }
  };

  useEffect(() => { carregar(); }, []);

  const mudar = (campo) => (e) => setForm((anterior) => ({ ...anterior, [campo]: e.target.value }));
  const abrirFormulario = (grupo = null) => {
    setEditando(grupo);
    setForm(grupo ? { ...FORM_VAZIO, ...grupo } : FORM_VAZIO);
    setModal(true);
  };
  const fecharFormulario = () => {
    setModal(false);
    setEditando(null);
    setForm(FORM_VAZIO);
  };
  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      const dados = { ...form, ordem: Number(form.ordem) };
      if (editando?._id) await api.put(`/comunidade/${editando._id}`, dados);
      else await api.post('/comunidade', dados);
      fecharFormulario();
      await carregar();
    } catch (e2) { setErro(lerErro(e2)); }
    finally { setSalvando(false); }
  };
  const excluir = async (grupo) => {
    if (!window.confirm(`Remover o grupo “${grupo.titulo}”?`)) return;
    try { await api.delete(`/comunidade/${grupo._id}`); await carregar(); }
    catch (e) { setErro(lerErro(e)); }
  };

  if (carregando) return <Carregando texto="Carregando a comunidade..." />;
  const vazio = oficiais.length === 0 && !doParceiro;

  return (
    <>
      <section className="comunidade-hero">
        <div>
          <span className="comunidade-selo"><Icone nome="grupos" /> Comunidade Stokais</span>
          <h1>Venda melhor junto com quem vive isso</h1>
          <p>Entre em grupos confiáveis para acompanhar ofertas, trocar experiências e aprender novas estratégias.</p>
        </div>
        {usuario?.isAdmin && <button className="btn btn-primario" onClick={() => abrirFormulario()}><Icone nome="mais" /> Novo grupo oficial</button>}
      </section>

      <div className="comunidade-aviso"><Icone nome="escudo" /><div><strong>Você escolhe quando participar</strong><span>Ao entrar, o WhatsApp abrirá em uma nova janela. Confira as regras de cada grupo antes de enviar mensagens.</span></div></div>
      <Aviso tipo="erro">{erro}</Aviso>

      {vazio ? (
        <div className="vazio"><div className="vazio-icone"><Icone nome="grupos" /></div><h3>Nenhum grupo disponível</h3><p>Os próximos grupos oficiais aparecerão aqui.</p></div>
      ) : (
        <>
          {doParceiro && <section className="comunidade-secao">
            <h2 className="titulo-bloco">Comunidade de {doParceiro.nome}<small>selecionada por quem te convidou</small></h2>
            <div className="grade-grupos">{doParceiro.grupos.map((grupo) => <CartaoGrupo key={grupo._id} grupo={grupo} parceiro />)}</div>
          </section>}
          {oficiais.length > 0 && <section className="comunidade-secao">
            <h2 className="titulo-bloco">Grupos oficiais do Stokais<small>conteúdo para todos</small></h2>
            <div className="grade-grupos">{oficiais.map((grupo) => <CartaoGrupo key={grupo._id} grupo={grupo} aoEditar={usuario?.isAdmin ? abrirFormulario : undefined} aoRemover={usuario?.isAdmin ? excluir : undefined} />)}</div>
          </section>}
        </>
      )}

      <Modal aberto={modal} titulo={editando ? 'Editar grupo oficial' : 'Novo grupo oficial'} aoFechar={fecharFormulario}>
        <form onSubmit={salvar}>
          <div className="campo"><label>Título</label><input value={form.titulo} onChange={mudar('titulo')} maxLength="120" required /></div>
          <div className="campo"><label>Descrição</label><textarea value={form.descricao} onChange={mudar('descricao')} maxLength="500" rows="3" /></div>
          <div className="campo"><label>Link do grupo ou canal</label><input type="url" value={form.link} onChange={mudar('link')} placeholder="https://chat.whatsapp.com/..." required /><small className="dica">Aceita convites de grupos e canais do WhatsApp.</small></div>
          <div className="linha-campos">
            <div className="campo"><label>Tipo</label><select value={form.tipo} onChange={mudar('tipo')}>{Object.entries(TIPOS).map(([chave, tipo]) => <option key={chave} value={chave}>{tipo.rotulo}</option>)}</select></div>
            <div className="campo"><label>Ordem de exibição</label><input type="number" value={form.ordem} onChange={mudar('ordem')} /></div>
          </div>
          <div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={fecharFormulario}>Cancelar</button><button type="submit" className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Cadastrar grupo'}</button></div>
        </form>
      </Modal>
    </>
  );
}
