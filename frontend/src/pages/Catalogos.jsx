import { useEffect, useMemo, useState } from 'react';
import { api, lerErro, urlImagem } from '../api/client.js';
import Aviso from '../components/Aviso.jsx';
import Carregando from '../components/Carregando.jsx';
import Icone from '../components/Icone.jsx';
import Modal from '../components/Modal.jsx';

const VAZIO = { nome: '', slug: '', descricao: '', mensagemDestaque: '', estiloCapa: 'essencial', corTema: '#00D4FF', ativo: true, modoProdutos: 'todos', produtos: [] };

export default function Catalogos() {
  const [catalogos, setCatalogos] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [metricas, setMetricas] = useState([]);
  const [limite, setLimite] = useState(1);
  const [form, setForm] = useState(null);
  const [editando, setEditando] = useState(null);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [preview, setPreview] = useState(null);
  const [previewModo, setPreviewModo] = useState('celular');
  const [capaArquivo, setCapaArquivo] = useState(null);

  const carregar = async () => {
    try {
      const [cats, prods, stats] = await Promise.all([api.get('/catalogos'), api.get('/produtos'), api.get('/catalogo/estatisticas')]);
      setCatalogos(cats.data.catalogos || []); setLimite(cats.data.limite || 1);
      setProdutos(prods.data.produtos || []); setMetricas(stats.data.porCatalogo || []);
    } catch (e) { setErro(lerErro(e)); } finally { setCarregando(false); }
  };
  useEffect(() => { carregar(); }, []);

  const produtosFiltrados = useMemo(() => produtos.filter((p) => p.nome.toLowerCase().includes(busca.toLowerCase())), [produtos, busca]);
  const abrir = (catalogo = null) => { setEditando(catalogo); setForm(catalogo ? { ...VAZIO, ...catalogo, produtos: (catalogo.produtos || []).map(String) } : { ...VAZIO }); setBusca(''); setCapaArquivo(null); };
  const fechar = () => { setForm(null); setEditando(null); setCapaArquivo(null); };
  const mudar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const alternarProduto = (id) => setForm((f) => ({ ...f, produtos: f.produtos.includes(id) ? f.produtos.filter((x) => x !== id) : [...f.produtos, id] }));
  const salvar = async (e) => {
    e.preventDefault(); setSalvando(true); setErro('');
    try {
      const dados = { ...form, slug: form.slug || form.nome };
      const resposta = editando?._id ? await api.put(`/catalogos/${editando._id}`, dados) : await api.post('/catalogos', dados);
      const id = editando?._id || resposta.data.catalogo._id;
      if (capaArquivo) { const pacote = new FormData(); pacote.append('capa', capaArquivo); await api.post(`/catalogos/${id}/capa`, pacote); }
      fechar(); setSucesso('Catálogo salvo!'); await carregar();
    } catch (e2) { setErro(lerErro(e2)); } finally { setSalvando(false); }
  };
  const excluir = async (catalogo) => {
    if (!window.confirm(`Excluir o catálogo “${catalogo.nome}”? O link deixará de funcionar.`)) return;
    try { await api.delete(`/catalogos/${catalogo._id}`); await carregar(); } catch (e) { setErro(lerErro(e)); }
  };
  const removerCapa = async () => {
    if (!editando?._id || !form?.capaUrl) return;
    setSalvando(true); setErro('');
    try {
      await api.delete(`/catalogos/${editando._id}/capa`);
      setForm((atual) => ({ ...atual, capaUrl: '' }));
      setEditando((atual) => ({ ...atual, capaUrl: '' }));
      setCapaArquivo(null);
      setSucesso('Capa removida. O estilo pronto voltou a ser usado.');
      await carregar();
    } catch (e) { setErro(lerErro(e)); } finally { setSalvando(false); }
  };
  const compartilhar = async (catalogo) => {
    const url = `${window.location.origin}/catalogo/${catalogo.slug}?preview=${Date.now().toString(36)}`;
    try { if (navigator.share) await navigator.share({ title: catalogo.nome, text: `Confira o catálogo ${catalogo.nome}`, url }); else { await navigator.clipboard.writeText(url); setSucesso('Link copiado!'); } } catch { /* cancelamento do compartilhamento */ }
  };

  if (carregando) return <Carregando texto="Preparando seus catálogos..." />;
  return <>
    <div className="cabecalho-pagina"><div><h1>Catálogos</h1><p>Crie vitrines diferentes para cada público, campanha ou canal de venda.</p></div><button className="btn btn-primario" disabled={catalogos.length >= limite} onClick={() => abrir()}><Icone nome="mais" /> Novo catálogo</button></div>
    <Aviso tipo="erro">{erro}</Aviso><Aviso tipo="sucesso">{sucesso}</Aviso>
    <div className="catalogos-limite"><span><strong>{catalogos.length} de {limite}</strong> catálogos usados</span><div><i style={{ width: `${Math.min(100, (catalogos.length / limite) * 100)}%` }} /></div>{catalogos.length >= limite && <small>Você atingiu o limite do seu plano.</small>}</div>
    <div className="catalogos-grade">{catalogos.map((catalogo) => { const m = metricas.find((x) => String(x.id) === String(catalogo._id)) || {}; return <article className="cartao catalogo-gestao" key={catalogo._id}>
      <div className={`catalogo-gestao-capa ${catalogo.capaUrl ? 'com-imagem' : ''}`} style={{ '--catalogo-cor': catalogo.corTema, backgroundImage: catalogo.capaUrl ? `linear-gradient(180deg, rgba(7, 10, 17, .08), rgba(7, 10, 17, .72)), url("${urlImagem(catalogo.capaUrl)}")` : undefined }}><Icone nome="loja" /><span>{catalogo.padrao ? 'Principal' : catalogo.ativo ? 'Publicado' : 'Pausado'}</span></div>
      <div className="catalogo-gestao-corpo"><div><h2>{catalogo.nome}</h2><p>/catalogo/{catalogo.slug}</p></div><div className="catalogo-metricas"><span><strong>{m.visitas30 || 0}</strong> visitas</span><span><strong>{m.pedidos30 || 0}</strong> pedidos</span><span><strong>{m.conversao == null ? '—' : `${m.conversao}%`}</strong> conversão</span></div><p>{catalogo.modoProdutos === 'todos' ? 'Todos os produtos visíveis' : `${catalogo.produtos?.length || 0} produtos selecionados`}</p><div className="catalogo-gestao-acoes"><button className="btn btn-primario" onClick={() => compartilhar(catalogo)}><Icone nome="compartilhar" /> Compartilhar</button><button className="btn btn-secundario btn-icone" onClick={() => { setPreview(catalogo); setPreviewModo('celular'); }} aria-label="Visualizar"><Icone nome="olho" /></button><button className="btn btn-secundario btn-icone" onClick={() => abrir(catalogo)} aria-label="Editar"><Icone nome="editar" /></button>{!catalogo.padrao && <button className="btn btn-fantasma btn-icone" onClick={() => excluir(catalogo)} aria-label="Excluir"><Icone nome="lixeira" /></button>}</div></div>
    </article>; })}</div>

    <Modal aberto={Boolean(form)} titulo={editando ? 'Editar catálogo' : 'Novo catálogo'} aoFechar={fechar}>{form && <form onSubmit={salvar} className="catalogo-formulario">
      <div className="campo"><label>Nome do catálogo</label><input value={form.nome} onChange={mudar('nome')} maxLength="120" required /></div>
      {!editando?.padrao && <div className="campo"><label>Link personalizado</label><div className="campo-prefixo"><span>/catalogo/</span><input value={form.slug} onChange={mudar('slug')} placeholder="minha-campanha" /></div></div>}
      <div className="campo"><label>Descrição</label><textarea rows="3" value={form.descricao} onChange={mudar('descricao')} maxLength="1000" /></div>
      <div className="campo"><label>Mensagem de destaque</label><input value={form.mensagemDestaque} onChange={mudar('mensagemDestaque')} maxLength="120" placeholder="Promoção válida nesta semana" /></div>
      <div className="linha-campos"><div className="campo"><label>Estilo</label><select value={form.estiloCapa} onChange={mudar('estiloCapa')}><option value="essencial">Essencial</option><option value="ofertas">Ofertas</option><option value="novidades">Novidades</option></select></div><div className="campo"><label>Cor da marca</label><input type="color" value={form.corTema} onChange={mudar('corTema')} /></div></div>
      <div className="campo"><label>Imagem de capa (opcional)</label>{form.capaUrl && <div className="catalogo-capa-atual" style={{ backgroundImage: `url("${urlImagem(form.capaUrl)}")` }}><span>Capa atual</span></div>}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setCapaArquivo(e.target.files?.[0] || null)} /><small className="dica">A imagem será compactada automaticamente.</small>{editando?._id && form.capaUrl && <button type="button" className="btn btn-fantasma btn-pequeno" onClick={removerCapa} disabled={salvando}>Remover imagem e usar estilo pronto</button>}</div>
      <div className="campo"><label>Produtos exibidos</label><select value={form.modoProdutos} onChange={mudar('modoProdutos')}><option value="todos">Todos os produtos visíveis</option><option value="selecionados">Escolher produtos</option></select></div>
      {form.modoProdutos === 'selecionados' && <div className="catalogo-selecao"><input type="search" placeholder="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} /><small>{form.produtos.length} selecionados</small><div>{produtosFiltrados.map((produto) => <label key={produto._id}><input type="checkbox" checked={form.produtos.includes(String(produto._id))} onChange={() => alternarProduto(String(produto._id))} /><span>{produto.nome}</span><small>{produto.quantidadeEstoque} em estoque</small></label>)}</div></div>}
      <label className="financeiro-preferencia"><input type="checkbox" checked={form.ativo} onChange={mudar('ativo')} /><span><strong>Catálogo publicado</strong><small>Quando desligado, o link deixa de abrir para clientes.</small></span></label>
      <div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={fechar}>Cancelar</button><button className="btn btn-primario" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar catálogo'}</button></div>
    </form>}</Modal>
    {preview && <div className="catalogo-preview-fundo" role="dialog" aria-modal="true" aria-label={`Prévia de ${preview.nome}`}><div className="catalogo-preview-topo"><div><strong>Prévia do catálogo</strong><small>{preview.nome}</small></div><div className="catalogo-preview-modos"><button className={previewModo === 'celular' ? 'ativo' : ''} onClick={() => setPreviewModo('celular')}>Celular</button><button className={previewModo === 'desktop' ? 'ativo' : ''} onClick={() => setPreviewModo('desktop')}>Computador</button></div><a className="btn btn-secundario" href={`/catalogo/${preview.slug}`} target="_blank" rel="noreferrer">Abrir link <Icone nome="subiu" /></a><button className="btn btn-fantasma btn-icone" onClick={() => setPreview(null)} aria-label="Fechar"><Icone nome="fechar" /></button></div><div className={`catalogo-preview-palco ${previewModo}`}><iframe title={`Catálogo ${preview.nome}`} src={`/catalogo/${preview.slug}`} /></div></div>}
  </>;
}
