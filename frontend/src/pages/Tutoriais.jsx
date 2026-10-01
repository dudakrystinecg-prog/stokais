import { Fragment, useEffect, useMemo, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Aviso from '../components/Aviso.jsx';
import Carregando from '../components/Carregando.jsx';
import Icone from '../components/Icone.jsx';
import Modal from '../components/Modal.jsx';

const CATEGORIAS = {
  'primeiros-passos': { rotulo: 'Primeiros passos', icone: 'raio' },
  'produtos-estoque': { rotulo: 'Produtos e estoque', icone: 'caixa' },
  vendas: { rotulo: 'Vendas', icone: 'carrinho' },
  financeiro: { rotulo: 'Financeiro', icone: 'dinheiro' },
  'catalogo-marketing': { rotulo: 'Catálogo e marketing', icone: 'compartilhar' },
  seguranca: { rotulo: 'Segurança', icone: 'escudo' },
};

const FORM_VAZIO = {
  titulo: '', resumo: '', conteudo: '', categoria: 'primeiros-passos', tempoLeitura: 3,
  videoUrl: '', imagemUrl: '', publicado: false, destaque: false, ordem: 0,
};

function LinhaMarkdown({ texto }) {
  const partes = String(texto).split(/(\[[^\]]+\]\(https?:\/\/[^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g);
  return partes.map((parte, indice) => {
    const link = parte.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (link) return <a key={indice} href={link[2]} target="_blank" rel="noreferrer">{link[1]}</a>;
    if (parte.startsWith('**') && parte.endsWith('**')) return <strong key={indice}>{parte.slice(2, -2)}</strong>;
    if (parte.startsWith('`') && parte.endsWith('`')) return <code key={indice}>{parte.slice(1, -1)}</code>;
    return <Fragment key={indice}>{parte}</Fragment>;
  });
}

function MarkdownSeguro({ conteudo }) {
  const linhas = String(conteudo || '').split(/\r?\n/);
  const blocos = [];
  let lista = [];
  const concluirLista = () => {
    if (!lista.length) return;
    blocos.push(<ul key={`lista-${blocos.length}`}>{lista.map((item, i) => <li key={i}><LinhaMarkdown texto={item} /></li>)}</ul>);
    lista = [];
  };

  linhas.forEach((linha) => {
    const item = linha.match(/^\s*[-*]\s+(.+)/);
    if (item) { lista.push(item[1]); return; }
    concluirLista();
    if (!linha.trim()) return;
    const titulo = linha.match(/^(#{1,3})\s+(.+)/);
    if (titulo) {
      const Tag = `h${Math.min(titulo[1].length + 1, 4)}`;
      blocos.push(<Tag key={blocos.length}><LinhaMarkdown texto={titulo[2]} /></Tag>);
    } else if (linha.startsWith('> ')) {
      blocos.push(<blockquote key={blocos.length}><LinhaMarkdown texto={linha.slice(2)} /></blockquote>);
    } else {
      blocos.push(<p key={blocos.length}><LinhaMarkdown texto={linha} /></p>);
    }
  });
  concluirLista();
  return <div className="tutorial-markdown">{blocos}</div>;
}

function CartaoTutorial({ tutorial, aoAbrir, aoEditar, aoExcluir, admin }) {
  const categoria = CATEGORIAS[tutorial.categoria] || CATEGORIAS['primeiros-passos'];
  return (
    <article className={`cartao tutorial-cartao ${tutorial.destaque ? 'tutorial-destaque' : ''}`}>
      {tutorial.imagemUrl ? (
        <img className="tutorial-capa" src={tutorial.imagemUrl} alt="" loading="lazy" />
      ) : (
        <div className="tutorial-capa tutorial-capa-vazia"><Icone nome={categoria.icone} /></div>
      )}
      <div className="tutorial-cartao-corpo">
        <div className="tutorial-metadados">
          <span className="etiqueta">{categoria.rotulo}</span>
          <span>{tutorial.tempoLeitura} min</span>
          {admin && <span className={tutorial.publicado ? 'tutorial-publicado' : 'tutorial-rascunho'}>{tutorial.publicado ? 'Publicado' : 'Rascunho'}</span>}
        </div>
        <h3>{tutorial.titulo}</h3>
        <p>{tutorial.resumo}</p>
        <div className="tutorial-acoes">
          <button className="btn btn-primario" onClick={() => aoAbrir(tutorial)}>Ler tutorial <Icone nome="direita" /></button>
          {admin && <button className="btn btn-fantasma btn-icone" onClick={() => aoEditar(tutorial)} aria-label={`Editar ${tutorial.titulo}`}><Icone nome="editar" /></button>}
          {admin && <button className="btn btn-fantasma btn-icone" onClick={() => aoExcluir(tutorial)} aria-label={`Excluir ${tutorial.titulo}`}><Icone nome="lixeira" /></button>}
        </div>
      </div>
    </article>
  );
}

export default function Tutoriais() {
  const { usuario } = useAuth();
  const admin = Boolean(usuario?.isAdmin);
  const [tutoriais, setTutoriais] = useState([]);
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [selecionado, setSelecionado] = useState(null);
  const [editorAberto, setEditorAberto] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);

  const carregar = async () => {
    setCarregando(true);
    setErro('');
    try {
      const params = {};
      if (admin) params.todos = 'true';
      if (busca.trim()) params.busca = busca.trim();
      if (categoria) params.categoria = categoria;
      const { data } = await api.get('/tutoriais', { params });
      setTutoriais(data.tutoriais || []);
    } catch (e) { setErro(lerErro(e)); }
    finally { setCarregando(false); }
  };

  useEffect(() => {
    const espera = setTimeout(carregar, busca ? 300 : 0);
    return () => clearTimeout(espera);
  }, [busca, categoria, admin]);

  const contagem = useMemo(() => tutoriais.filter((t) => t.publicado).length, [tutoriais]);
  const abrirFormulario = (tutorial = null) => {
    setEditando(tutorial);
    setForm(tutorial ? { ...FORM_VAZIO, ...tutorial } : FORM_VAZIO);
    setEditorAberto(true);
  };
  const fecharFormulario = () => {
    setEditorAberto(false);
    setEditando(null);
    setForm(FORM_VAZIO);
  };
  const mudar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((anterior) => ({ ...anterior, [campo]: valor }));
  };
  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      const dados = { ...form, tempoLeitura: Number(form.tempoLeitura), ordem: Number(form.ordem) };
      if (editando?._id) await api.put(`/tutoriais/${editando._id}`, dados);
      else await api.post('/tutoriais', dados);
      fecharFormulario();
      await carregar();
    } catch (e2) { setErro(lerErro(e2)); }
    finally { setSalvando(false); }
  };
  const excluir = async (tutorial) => {
    if (!window.confirm(`Excluir o tutorial “${tutorial.titulo}”?`)) return;
    try { await api.delete(`/tutoriais/${tutorial._id}`); await carregar(); }
    catch (e) { setErro(lerErro(e)); }
  };

  return (
    <>
      <section className="tutorial-hero">
        <div>
          <span className="tutorial-hero-selo"><Icone nome="raio" /> Central de aprendizado</span>
          <h1>Aprenda e venda com mais confiança</h1>
          <p>Guias rápidos para organizar seu estoque, entender os números e divulgar melhor seus produtos.</p>
        </div>
        {admin && <button className="btn btn-primario" onClick={() => abrirFormulario()}><Icone nome="mais" /> Novo tutorial</button>}
      </section>

      <Aviso tipo="erro">{erro}</Aviso>

      <section className="tutorial-filtros" aria-label="Filtros de tutoriais">
        <label className="barra-busca tutorial-busca"><Icone nome="busca" /><input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar uma dúvida ou assunto" /></label>
        <div className="tutorial-categorias">
          <button className={!categoria ? 'ativo' : ''} onClick={() => setCategoria('')}>Todos</button>
          {Object.entries(CATEGORIAS).map(([chave, item]) => <button key={chave} className={categoria === chave ? 'ativo' : ''} onClick={() => setCategoria(chave)}>{item.rotulo}</button>)}
        </div>
      </section>

      {carregando ? <Carregando texto="Buscando tutoriais..." /> : tutoriais.length ? (
        <>
          <div className="tutorial-lista-cabecalho"><strong>{admin ? tutoriais.length : contagem} {tutoriais.length === 1 ? 'tutorial' : 'tutoriais'}</strong><span>Escolha um conteúdo para começar</span></div>
          <div className="tutorial-grade">
            {tutoriais.map((tutorial) => <CartaoTutorial key={tutorial._id} tutorial={tutorial} aoAbrir={setSelecionado} aoEditar={abrirFormulario} aoExcluir={excluir} admin={admin} />)}
          </div>
        </>
      ) : (
        <div className="vazio"><div className="vazio-icone"><Icone nome="busca" /></div><h3>Nenhum tutorial encontrado</h3><p>Tente outro termo ou escolha uma categoria diferente.</p></div>
      )}

      <Modal aberto={Boolean(selecionado)} titulo={selecionado?.titulo || 'Tutorial'} aoFechar={() => setSelecionado(null)}>
        {selecionado && <article className="tutorial-leitura">
          <div className="tutorial-metadados"><span className="etiqueta">{CATEGORIAS[selecionado.categoria]?.rotulo}</span><span>{selecionado.tempoLeitura} min de leitura</span></div>
          <p className="tutorial-resumo">{selecionado.resumo}</p>
          {selecionado.videoUrl && <a className="btn btn-secundario btn-bloco" href={selecionado.videoUrl} target="_blank" rel="noreferrer"><Icone nome="subiu" /> Assistir ao vídeo</a>}
          <MarkdownSeguro conteudo={selecionado.conteudo} />
        </article>}
      </Modal>

      <Modal aberto={editorAberto} titulo={editando ? 'Editar tutorial' : 'Novo tutorial'} aoFechar={fecharFormulario}>
        <form onSubmit={salvar} className="tutorial-formulario">
          <div className="campo"><label>Título</label><input value={form.titulo} onChange={mudar('titulo')} maxLength="160" required /></div>
          <div className="campo"><label>Resumo</label><textarea value={form.resumo} onChange={mudar('resumo')} maxLength="400" rows="3" required /></div>
          <div className="linha-campos">
            <div className="campo"><label>Categoria</label><select value={form.categoria} onChange={mudar('categoria')}>{Object.entries(CATEGORIAS).map(([chave, item]) => <option key={chave} value={chave}>{item.rotulo}</option>)}</select></div>
            <div className="campo"><label>Tempo de leitura</label><input type="number" min="1" step="1" value={form.tempoLeitura} onChange={mudar('tempoLeitura')} required /></div>
          </div>
          <div className="campo"><label>Conteúdo</label><textarea value={form.conteudo} onChange={mudar('conteudo')} rows="10" placeholder="# Título&#10;&#10;Escreva o conteúdo em Markdown." required /><small className="dica">Aceita títulos com #, listas com -, links, negrito e código.</small></div>
          <div className="campo"><label>Link do vídeo (opcional)</label><input type="url" value={form.videoUrl} onChange={mudar('videoUrl')} /></div>
          <div className="campo"><label>Link da imagem (opcional)</label><input type="url" value={form.imagemUrl} onChange={mudar('imagemUrl')} /></div>
          <div className="linha-campos">
            <div className="campo"><label>Ordem</label><input type="number" value={form.ordem} onChange={mudar('ordem')} /></div>
            <label className="tutorial-check"><input type="checkbox" checked={form.publicado} onChange={mudar('publicado')} /> Publicado</label>
            <label className="tutorial-check"><input type="checkbox" checked={form.destaque} onChange={mudar('destaque')} /> Destaque</label>
          </div>
          <div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={fecharFormulario}>Cancelar</button><button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar tutorial'}</button></div>
        </form>
      </Modal>
    </>
  );
}
