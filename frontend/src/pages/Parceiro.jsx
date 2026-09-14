import { useEffect, useState, useCallback } from 'react';
import { api, lerErro } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { copiarTexto } from '../components/CompartilharCatalogo.jsx';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Modal from '../components/Modal.jsx';
import Icone from '../components/Icone.jsx';

const TIPOS_GRUPO = [
  { valor: 'ofertas', rotulo: 'Ofertas' },
  { valor: 'networking', rotulo: 'Networking' },
  { valor: 'dicas', rotulo: 'Dicas' },
  { valor: 'suporte', rotulo: 'Suporte' },
  { valor: 'outro', rotulo: 'Geral' },
];
const GRUPO_VAZIO = { titulo: '', descricao: '', link: '', tipo: 'ofertas', icone: '💬' };

/** PROGRAMA PARCEIRO (Bloco C2) */
export default function Parceiro() {
  const { usuario } = useAuth();
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  // formulário de solicitação
  const [cnpj, setCnpj] = useState('');
  const [aceite, setAceite] = useState(false);
  const [enviando, setEnviando] = useState(false);

  // grupos
  const [modalGrupo, setModalGrupo] = useState(false);
  const [editandoGrupo, setEditandoGrupo] = useState(null);
  const [formGrupo, setFormGrupo] = useState(GRUPO_VAZIO);
  const [copiado, setCopiado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get('/parceiro');
      setDados(data);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const avisar = (t) => {
    setSucesso(t);
    setTimeout(() => setSucesso(''), 3000);
  };

  const solicitar = async (e) => {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const { data } = await api.post('/parceiro/solicitar', { cnpj, aceite });
      avisar(data.mensagem);
      setAceite(false);
      carregar();
    } catch (e2) {
      setErro(lerErro(e2));
    } finally {
      setEnviando(false);
    }
  };

  const copiarConvite = async () => {
    if (await copiarTexto(dados.convite)) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    }
  };

  const abrirNovoGrupo = () => {
    setEditandoGrupo(null);
    setFormGrupo(GRUPO_VAZIO);
    setModalGrupo(true);
  };
  const abrirEdicaoGrupo = (g) => {
    setEditandoGrupo(g);
    setFormGrupo({ titulo: g.titulo, descricao: g.descricao || '', link: g.link, tipo: g.tipo, icone: g.icone || '💬' });
    setModalGrupo(true);
  };
  const salvarGrupo = async (e) => {
    e.preventDefault();
    try {
      if (editandoGrupo) await api.put(`/parceiro/grupos/${editandoGrupo._id}`, formGrupo);
      else await api.post('/parceiro/grupos', formGrupo);
      setModalGrupo(false);
      avisar('Grupo salvo!');
      carregar();
    } catch (e2) {
      setErro(lerErro(e2));
    }
  };
  const excluirGrupo = async (id) => {
    try {
      await api.delete(`/parceiro/grupos/${id}`);
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  if (carregando) return <Carregando texto="Abrindo o programa Parceiro..." />;
  if (!dados) return <Aviso tipo="erro">{erro}</Aviso>;

  const st = dados.parceiro.status;

  /* Bloco "como abrir MEI" (espaço reservado para você preencher). */
  const blocoMei = (
    <section className="cartao" style={{ marginTop: 14 }}>
      <h2 className="titulo-secao">
        <Icone nome="documento" /> Ainda não tem CNPJ?
      </h2>
      <p className="texto-suave">
        Para ser Parceiro é preciso ter CNPJ (MEI ou empresa). Abrir um MEI é gratuito e rápido. Em breve,
        um passo a passo aqui. Por enquanto, procure por "Portal do Empreendedor".
      </p>
    </section>
  );

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Programa Parceiro</h1>
          <p>Indique o Stokais, monte sua comunidade e ganhe comissão.</p>
        </div>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      {/* NÃO está no plano mais alto */}
      {!dados.podeParticipar && st !== 'ativo' && (
        <>
          <section className="cartao">
            <h2 className="titulo-secao">
              <Icone nome="parceiro" /> Exclusivo do plano Profissional
            </h2>
            <p className="texto-suave" style={{ marginBottom: 12 }}>
              Como Parceiro, você ganha <strong style={{ color: 'var(--cor-texto)' }}>comissão em dinheiro</strong> por
              cada pessoa que assinar pela sua indicação, cadastra até 3 grupos de WhatsApp e tem um convite próprio.
            </p>
            <p className="dica">O acesso abre quando você estiver no plano Profissional. Em breve você poderá fazer o upgrade por aqui.</p>
          </section>
          {blocoMei}
        </>
      )}

      {/* PODE participar, mas ainda não é ativo: formulário de solicitação */}
      {dados.podeParticipar && (st === 'nenhum' || st === 'recusado') && (
        <>
          {st === 'recusado' && (
            <Aviso tipo="alerta">
              <Icone nome="alerta" />
              <span>Sua solicitação anterior não foi aprovada. Você pode revisar os dados e enviar de novo.</span>
            </Aviso>
          )}
          <form onSubmit={solicitar} className="cartao">
            <h2 className="titulo-secao">
              <Icone nome="parceiro" /> Quero ser Parceiro
            </h2>

            <div className="campo">
              <label>CNPJ (MEI ou empresa) *</label>
              <input
                value={cnpj}
                onChange={(e) => setCnpj(e.target.value)}
                placeholder="00.000.000/0000-00"
                inputMode="numeric"
                required
              />
              <p className="dica">O Parceiro emite nota ou recibo das comissões, por isso o CNPJ é obrigatório.</p>
            </div>

            <div className="campo">
              <label>Regulamento (versão {dados.regulamento.versao})</label>
              <div className="regulamento-caixa">{dados.regulamento.texto}</div>
            </div>

            <label className="caixa-marcar">
              <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
              <span>Li e aceito o regulamento do programa Parceiro.</span>
            </label>

            <button type="submit" className="btn btn-primario btn-bloco" disabled={enviando || !aceite}>
              {enviando ? 'Enviando...' : 'Enviar solicitação'}
            </button>
          </form>
          {blocoMei}
        </>
      )}

      {/* PENDENTE */}
      {st === 'pendente' && (
        <section className="cartao">
          <div className="vazio" style={{ padding: '28px 12px' }}>
            <div className="vazio-icone">
              <Icone nome="parceiro" />
            </div>
            <h3>Solicitação enviada!</h3>
            <p>Estamos analisando seu cadastro. Você será avisada quando for aprovada.</p>
            {dados.parceiro.cnpj && <p className="texto-suave">CNPJ: {dados.parceiro.cnpj}</p>}
          </div>
        </section>
      )}

      {/* ATIVO */}
      {st === 'ativo' && (
        <>
          <section className="cartao">
            <h2 className="titulo-secao">
              <Icone nome="certo" /> Você é Parceiro
              <span className={`etiqueta ${dados.parceiro.aptoReceber ? 'etiqueta-lucro' : ''}`}>
                {dados.parceiro.aptoReceber ? 'Apto a receber' : 'Pagamentos em análise'}
              </span>
            </h2>
            <p className="texto-suave" style={{ marginBottom: 12 }}>
              Compartilhe seu convite. Quem entrar por ele vê os seus grupos, além dos oficiais do Stokais.
            </p>
            <div className="caixa-link">
              <code>{dados.convite}</code>
              <button className="btn btn-primario btn-pequeno" onClick={copiarConvite}>
                <Icone nome={copiado ? 'certo' : 'copiar'} />
                {copiado ? 'Copiado' : 'Copiar'}
              </button>
            </div>

            {dados.precisaAceitarRegulamento && (
              <Aviso tipo="alerta" >
                <Icone nome="alerta" />
                <span>
                  O regulamento foi atualizado (versão {dados.regulamento.versao}). Aceite novamente para continuar.
                </span>
              </Aviso>
            )}
            {dados.precisaAceitarRegulamento && (
              <form onSubmit={solicitar}>
                <div className="regulamento-caixa" style={{ marginBottom: 10 }}>{dados.regulamento.texto}</div>
                <input type="hidden" value={cnpj || dados.parceiro.cnpj} />
                <label className="caixa-marcar">
                  <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
                  <span>Li e aceito a nova versão do regulamento.</span>
                </label>
                <button
                  type="submit"
                  className="btn btn-primario btn-bloco"
                  disabled={!aceite || enviando}
                  onClick={() => setCnpj(dados.parceiro.cnpj)}
                >
                  Aceitar nova versão
                </button>
              </form>
            )}
          </section>

          <section className="cartao" style={{ marginTop: 14 }}>
            <div className="cabecalho-pagina" style={{ marginBottom: 14 }}>
              <h2 className="titulo-secao" style={{ margin: 0 }}>
                <Icone nome="grupos" /> Meus grupos ({dados.grupos.length}/{dados.maxGrupos})
              </h2>
              {dados.grupos.length < dados.maxGrupos && (
                <button className="btn btn-primario btn-pequeno" onClick={abrirNovoGrupo}>
                  <Icone nome="mais" /> Novo grupo
                </button>
              )}
            </div>

            {dados.grupos.length === 0 ? (
              <p className="texto-suave">Você ainda não cadastrou grupos. Pode ter até {dados.maxGrupos}.</p>
            ) : (
              <div className="grade-grupos">
                {dados.grupos.map((g) => (
                  <div key={g._id} className="cartao cartao-grupo" style={{ background: 'var(--cor-superficie-2)' }}>
                    <div className="grupo-topo">
                      <div className="grupo-icone">{g.icone || '💬'}</div>
                    </div>
                    <div className="grupo-info">
                      <h3>{g.titulo}</h3>
                      {g.descricao && <p>{g.descricao}</p>}
                    </div>
                    <div className="galeria-acoes">
                      <button className="btn btn-secundario btn-pequeno" onClick={() => abrirEdicaoGrupo(g)}>
                        <Icone nome="editar" /> Editar
                      </button>
                      <button className="btn btn-perigo btn-pequeno" onClick={() => excluirGrupo(g._id)}>
                        <Icone nome="lixeira" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="cartao" style={{ marginTop: 14 }}>
            <h2 className="titulo-secao">
              <Icone nome="dinheiro" /> Comissões e saques
            </h2>
            <p className="texto-suave">
              O painel de comissões (saldo, carência, histórico e saque) chega junto com os pagamentos. As regras
              já valem: 50% no primeiro pagamento do indicado, 10% nos seguintes, carência de 45 dias, saque
              mínimo de R$ 50.
            </p>
          </section>
        </>
      )}

      {/* Cadastro / edição de grupo do Parceiro */}
      <Modal aberto={modalGrupo} titulo={editandoGrupo ? 'Editar grupo' : 'Novo grupo'} aoFechar={() => setModalGrupo(false)}>
        <form onSubmit={salvarGrupo}>
          <div className="campo">
            <label>Título *</label>
            <input
              value={formGrupo.titulo}
              onChange={(e) => setFormGrupo((f) => ({ ...f, titulo: e.target.value }))}
              required
              autoFocus
            />
          </div>
          <div className="campo">
            <label>Descrição</label>
            <input
              value={formGrupo.descricao}
              onChange={(e) => setFormGrupo((f) => ({ ...f, descricao: e.target.value }))}
            />
          </div>
          <div className="campo">
            <label>Link do grupo *</label>
            <input
              value={formGrupo.link}
              onChange={(e) => setFormGrupo((f) => ({ ...f, link: e.target.value }))}
              placeholder="https://chat.whatsapp.com/..."
              required
            />
          </div>
          <div className="linha-campos">
            <div className="campo">
              <label>Tipo</label>
              <select value={formGrupo.tipo} onChange={(e) => setFormGrupo((f) => ({ ...f, tipo: e.target.value }))}>
                {TIPOS_GRUPO.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.rotulo}
                  </option>
                ))}
              </select>
            </div>
            <div className="campo">
              <label>Emoji</label>
              <input
                value={formGrupo.icone}
                onChange={(e) => setFormGrupo((f) => ({ ...f, icone: e.target.value }))}
                maxLength={4}
              />
            </div>
          </div>
          <div className="acoes-formulario">
            <button type="button" className="btn btn-secundario" onClick={() => setModalGrupo(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primario">
              Salvar
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
