import { useEffect, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';

/* Cada tipo de grupo tem um ícone e um rótulo. As cores seguem o tema fixo do app. */
const TIPOS = {
  ofertas: { rotulo: 'Ofertas', icone: 'etiqueta' },
  networking: { rotulo: 'Networking', icone: 'grupos' },
  dicas: { rotulo: 'Dicas', icone: 'raio' },
  suporte: { rotulo: 'Suporte', icone: 'escudo' },
  outro: { rotulo: 'Geral', icone: 'mensagem' },
};

const FORM_VAZIO = { titulo: '', descricao: '', link: '', tipo: 'ofertas', ordem: 0 };

/** Um cartão de grupo. `aoRemover` só é passado para o admin (grupos oficiais). */
function CartaoGrupo({ grupo, aoRemover }) {
  const tipo = TIPOS[grupo.tipo] || TIPOS.outro;
  return (
    <div className="cartao cartao-grupo">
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
      {aoRemover && (
        <button className="btn btn-fantasma btn-pequeno btn-bloco" onClick={() => aoRemover(grupo._id)}>
          <Icone nome="lixeira" /> Remover
        </button>
      )}
    </div>
  );
}

/** ABA COMUNIDADE — grupos oficiais + grupos do Parceiro que indicou. */
export default function Comunidade() {
  const { usuario } = useAuth();
  const [oficiais, setOficiais] = useState([]);
  const [doParceiro, setDoParceiro] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    api
      .get('/comunidade')
      .then(({ data }) => {
        setOficiais(data.oficiais || []);
        setDoParceiro(data.doParceiro || null);
      })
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

  const vazio = oficiais.length === 0 && !doParceiro;

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Comunidade</h1>
          <p>Ofertas de fornecedores, networking e estratégias de venda.</p>
        </div>
        {usuario?.isAdmin && (
          <button className="btn btn-primario" onClick={() => setModal(true)}>
            <Icone nome="mais" /> Novo grupo oficial
          </button>
        )}
      </div>

      <Aviso tipo="erro">{erro}</Aviso>

      {vazio ? (
        <div className="vazio">
          <div className="vazio-icone">
            <Icone nome="grupos" />
          </div>
          <h3>Nenhum grupo disponível</h3>
          <p>Os grupos da comunidade aparecerão aqui.</p>
        </div>
      ) : (
        <>
          {/* Grupos do Parceiro que indicou a pessoa (aparecem primeiro) */}
          {doParceiro && (
            <>
              <h2 className="titulo-bloco">
                Grupos de {doParceiro.nome}
                <small>quem te convidou</small>
              </h2>
              <div className="grade-grupos">
                {doParceiro.grupos.map((g) => (
                  <CartaoGrupo key={g._id} grupo={g} />
                ))}
              </div>
            </>
          )}

          {/* Grupos oficiais do Stokais */}
          {oficiais.length > 0 && (
            <>
              <h2 className="titulo-bloco">
                Grupos oficiais do Stokais
                {doParceiro && <small>para todos</small>}
              </h2>
              <div className="grade-grupos">
                {oficiais.map((g) => (
                  <CartaoGrupo key={g._id} grupo={g} aoRemover={usuario?.isAdmin ? excluir : undefined} />
                ))}
              </div>
            </>
          )}
        </>
      )}

      <Modal aberto={modal} titulo="Novo grupo oficial" aoFechar={() => setModal(false)}>
        <form onSubmit={salvar}>
          <div className="campo">
            <label>Título</label>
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
