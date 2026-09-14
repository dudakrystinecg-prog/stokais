import { useEffect, useState, useCallback } from 'react';
import { api, lerErro, urlImagem } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';
import { plural } from '../utils/texto.js';

const FORM_VAZIO = { titulo: '', legenda: '', categoria: '', tags: '' };

/** GALERIA COMPARTILHADA (funcionalidade 8) - banco de fotos e legendas de marketing. */
export default function Galeria() {
  const { usuario } = useAuth();
  const [itens, setItens] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [categoria, setCategoria] = useState('todas');
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [imagem, setImagem] = useState(null);
  const [previa, setPrevia] = useState('');
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get('/galeria', { params: { categoria, busca } });
      setItens(data.itens);
      setCategorias(data.categorias);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, [categoria, busca]);

  useEffect(() => {
    const espera = setTimeout(carregar, 300); // espera a pessoa parar de digitar
    return () => clearTimeout(espera);
  }, [carregar]);

  const avisar = (texto) => {
    setSucesso(texto);
    setTimeout(() => setSucesso(''), 2500);
  };

  /* Copia a legenda pronta para a pessoa colar no Instagram/WhatsApp. */
  const copiarLegenda = async (item) => {
    try {
      await navigator.clipboard.writeText(item.legenda || item.titulo);
      api.post(`/galeria/${item._id}/copiar`).catch(() => {});
      avisar('Legenda copiada! Agora é só colar.');
    } catch {
      setErro('Não consegui copiar. Selecione o texto manualmente.');
    }
  };

  const escolherImagem = (e) => {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    setImagem(arquivo);
    setPrevia(URL.createObjectURL(arquivo));
  };

  const enviar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    setErro('');

    try {
      const dados = new FormData();
      Object.entries(form).forEach(([k, v]) => dados.append(k, v));
      if (imagem) dados.append('imagem', imagem);

      await api.post('/galeria', dados);
      setModal(false);
      setForm(FORM_VAZIO);
      setImagem(null);
      setPrevia('');
      avisar('Obrigado pela contribuição!');
      carregar();
    } catch (e2) {
      setErro(lerErro(e2));
    } finally {
      setEnviando(false);
    }
  };

  const excluir = async (id) => {
    try {
      await api.delete(`/galeria/${id}`);
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Galeria de marketing</h1>
          <p>Fotos e legendas prontas para você copiar e usar nas suas redes.</p>
        </div>
        <button className="btn btn-primario" onClick={() => setModal(true)}>
          <Icone nome="mais" /> Contribuir
        </button>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      <div className="barra-busca">
        <Icone nome="busca" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por tema, legenda ou tag"
        />
      </div>

      {categorias.length > 0 && (
        <div className="filtros-categoria">
          <button
            className={`chip ${categoria === 'todas' ? 'ativo' : ''}`}
            onClick={() => setCategoria('todas')}
          >
            Todas
          </button>
          {categorias.map((c) => (
            <button
              key={c}
              className={`chip ${categoria === c ? 'ativo' : ''}`}
              onClick={() => setCategoria(c)}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {carregando ? (
        <Carregando texto="Carregando a galeria..." />
      ) : itens.length === 0 ? (
        <div className="vazio">
          <div className="vazio-icone">
            <Icone nome="imagem" />
          </div>
          <h3>Galeria vazia</h3>
          <p>Seja a primeira pessoa a contribuir com uma foto ou legenda de marketing!</p>
        </div>
      ) : (
        <div className="grade-galeria">
          {itens.map((item) => (
            <article key={item._id} className="cartao item-galeria">
              {item.imagemUrl && (
                <img src={urlImagem(item.imagemUrl)} alt={item.titulo} loading="lazy" />
              )}

              <div className="galeria-corpo">
                <span className="etiqueta etiqueta-primaria">{item.categoria}</span>
                <h3>{item.titulo}</h3>
                {item.legenda && <p className="galeria-legenda">{item.legenda}</p>}

                {item.tags?.length > 0 && (
                  <div className="galeria-tags">
                    {item.tags.map((t) => (
                      <span key={t}>#{t}</span>
                    ))}
                  </div>
                )}

                <div className="galeria-acoes">
                  <button
                    className="btn btn-primario btn-pequeno"
                    onClick={() => copiarLegenda(item)}
                  >
                    <Icone nome="copiar" /> Copiar legenda
                  </button>

                  {item.imagemUrl && (
                    <a
                      href={urlImagem(item.imagemUrl)}
                      download
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secundario btn-pequeno"
                    >
                      <Icone nome="baixar" /> Baixar
                    </a>
                  )}

                  {(usuario?.isAdmin || item.enviadoPor === usuario?.id) && (
                    <button
                      className="btn btn-perigo btn-pequeno"
                      onClick={() => excluir(item._id)}
                    >
                      Excluir
                    </button>
                  )}
                </div>

                {item.copias > 0 && (
                  <small className="texto-suave">Copiada {plural(item.copias, 'vez', 'vezes')} pela comunidade</small>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal aberto={modal} titulo="Contribuir com a galeria" aoFechar={() => setModal(false)}>
        <form onSubmit={enviar}>
          <div className="campo">
            <label>Imagem</label>
            <div className="upload-area">
              {previa ? (
                <img src={previa} alt="Prévia" className="upload-previa" />
              ) : (
                <div className="upload-vazio">
                  <Icone nome="imagem" />
                </div>
              )}
              <label className="btn btn-secundario btn-pequeno upload-botao">
                {previa ? 'Trocar imagem' : 'Escolher imagem'}
                <input type="file" accept="image/*" onChange={escolherImagem} hidden />
              </label>
            </div>
          </div>

          <div className="campo">
            <label>Titulo *</label>
            <input
              value={form.titulo}
              onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
              placeholder="Ex: Post de promoção relâmpago"
              required
            />
          </div>

          <div className="campo">
            <label>Legenda pronta para copiar</label>
            <textarea
              value={form.legenda}
              onChange={(e) => setForm((f) => ({ ...f, legenda: e.target.value }))}
              placeholder="Ex: 🔥 PROMOÇÃO RELÂMPAGO! Só hoje com desconto especial. Chama no direct!"
            />
          </div>

          <div className="linha-campos">
            <div className="campo">
              <label>Categoria</label>
              <input
                value={form.categoria}
                onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value }))}
                placeholder="Ex: Promoção"
              />
            </div>
            <div className="campo">
              <label>Tags</label>
              <input
                value={form.tags}
                onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
                placeholder="separadas, por, virgula"
              />
            </div>
          </div>

          <div className="acoes-formulario">
            <button type="button" className="btn btn-secundario" onClick={() => setModal(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primario" disabled={enviando}>
              {enviando ? 'Enviando...' : 'Publicar na galeria'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
