import { useEffect, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';

/* Cada tipo de grupo tem um icone e um rotulo. As cores seguem o tema fixo do app. */
const TIPOS = {
  ofertas: { rotulo: 'Ofertas', icone: 'etiqueta' },
  networking: { rotulo: 'Networking', icone: 'grupos' },
  dicas: { rotulo: 'Dicas', icone: 'raio' },
  suporte: { rotulo: 'Suporte', icone: 'escudo' },
  outro: { rotulo: 'Geral', icone: 'mensagem' },
};

const FORM_VAZIO = { titulo: '', descricao: '', link: '', tipo: 'ofertas', ordem: 0 };

/** ABA COMUNIDADE - grupos de WhatsApp. */
export default function Comunidade() {
  const { usuario } = useAuth();
  const [grupos, setGrupos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    api
      .get('/comunidade')
      .then(({ data }) => setGrupos(data.grupos))
      .catch((e) => setErro(lerErro(e)))
      .finally(() => setCarregando(false));
  };

  useEffect(carregar, []);

  const mudar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  const salvar = async (e) => {
    e.preventDefault();
    try {
      await api.post('/comunidade', form);
      setModal(false);
      setForm(FORM_VAZIO);
      carregar();
    } catch (e2) {
      setErro(lerErro(e2));
    }
  };

  const excluir = async (id) => {
    try {
      await api.delete(`/comunidade/${id}`);
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  if (carregando) return <Carregando texto="Carregando a comunidade..." />;

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Comunidade</h1>
          <p>Ofertas de fornecedores, networking e estratégias de venda.</p>
        </div>
        {usuario?.isAdmin && (
          <button className="btn btn-primario" onClick={() => setModal(true)}>
            <Icone nome="mais" /> Novo grupo
          </button>
        )}
      </div>

      <Aviso tipo="erro">{erro}</Aviso>

      {grupos.length === 0 ? (
        <div className="vazio">
          <div className="vazio-icone">
            <Icone nome="grupos" />
          </div>
          <h3>Nenhum grupo disponível</h3>
          <p>Os grupos da comunidade aparecerão aqui.</p>
        </div>
      ) : (
        <div className="grade-grupos">
          {grupos.map((grupo) => {
            const tipo = TIPOS[grupo.tipo] || TIPOS.outro;
            return (
              <div key={grupo._id} className="cartao cartao-grupo">
                <div className="grupo-topo">
                  <div className="grupo-icone">
                    <Icone nome={tipo.icone} />
                  </div>
                  <span className="etiqueta">{tipo.rotulo}</span>
                </div>

                <div className="grupo-info">
                  <h3>{grupo.titulo}</h3>
                  {grupo.descricao && <p>{grupo.descricao}</p>}
                </div>

                <a href={grupo.link} target="_blank" rel="noreferrer" className="btn btn-primario btn-bloco">
                  Entrar no grupo <Icone nome="direita" />
                </a>

                {usuario?.isAdmin && (
                  <button className="btn btn-fantasma btn-pequeno btn-bloco" onClick={() => excluir(grupo._id)}>
                    <Icone nome="lixeira" /> Remover
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal aberto={modal} titulo="Novo grupo" aoFechar={() => setModal(false)}>
        <form onSubmit={salvar}>
          <div className="campo">
            <label>Titulo</label>
            <input value={form.titulo} onChange={mudar('titulo')} required />
          </div>
          <div className="campo">
            <label>Descrição</label>
            <input value={form.descricao} onChange={mudar('descricao')} />
          </div>
          <div className="campo">
            <label>Link do grupo</label>
            <input value={form.link} onChange={mudar('link')} placeholder="https://chat.whatsapp.com/..." required />
          </div>
          <div className="campo">
            <label>Tipo</label>
            <select value={form.tipo} onChange={mudar('tipo')}>
              {Object.entries(TIPOS).map(([chave, t]) => (
                <option key={chave} value={chave}>
                  {t.rotulo}
                </option>
              ))}
            </select>
          </div>

          <div className="acoes-formulario">
            <button type="button" className="btn btn-secundario" onClick={() => setModal(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primario">
              Cadastrar
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
