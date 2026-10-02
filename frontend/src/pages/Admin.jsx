import { useEffect, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';
import Modal from '../components/Modal.jsx';
import { plural } from '../utils/texto.js';
import { PLANOS } from '../utils/planos.js';
import { useAuth } from '../context/AuthContext.jsx';

const ROTULO_PLANO = {
  teste: 'Teste',
  gratuito: 'Grátis',
  ativo: 'Pago',
  vitalicio: 'Vitalício',
  expirado: 'Expirado',
};
const ESTILO_PLANO = {
  teste: 'etiqueta-primaria',
  gratuito: '',
  ativo: 'etiqueta-lucro',
  vitalicio: 'etiqueta-lucro',
  expirado: 'etiqueta-negativo',
};
const STATUS_PARCEIRO = {
  pendente: { rotulo: 'Pendente', estilo: 'etiqueta-primaria' },
  ativo: { rotulo: 'Ativo', estilo: 'etiqueta-lucro' },
  recusado: { rotulo: 'Recusado', estilo: 'etiqueta-negativo' },
};
const ACAO_AUDITORIA = {
  plano_alterado: 'Plano alterado',
  parceiro_alterado: 'Parceiro alterado',
  '2fa_ativado': '2FA ativado',
  '2fa_desativado': '2FA desativado',
  codigo_recuperacao_usado: 'Código de recuperação usado',
};
const nomeDoNivel = (nivel) => PLANOS.find((p) => p.id === nivel)?.nome || 'Essencial';
const dataParaCampo = (valor) => {
  if (!valor) return '';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '';
  const deslocamento = data.getTimezoneOffset() * 60000;
  return new Date(data.getTime() - deslocamento).toISOString().slice(0, 10);
};
const fimDoDiaEmIso = (data) => new Date(`${data}T23:59:59.999`).toISOString();

/** PAINEL DO ADMIN - assinaturas, níveis de plano e programa Parceiro. */
export default function Admin() {
  const { usuario, atualizarUsuario } = useAuth();
  const [usuarios, setUsuarios] = useState([]);
  const [parceiros, setParceiros] = useState([]);
  const [pagamentos, setPagamentos] = useState([]);
  const [auditoria, setAuditoria] = useState([]);
  const [resumo, setResumo] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [busca, setBusca] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [filtroNivel, setFiltroNivel] = useState('todos');
  const [filtroVencimento, setFiltroVencimento] = useState('todos');
  const [editandoPlano, setEditandoPlano] = useState(null);
  const [salvandoPlano, setSalvandoPlano] = useState(false);
  const [modal2FA, setModal2FA] = useState(false);
  const [etapa2FA, setEtapa2FA] = useState('senha');
  const [senha2FA, setSenha2FA] = useState('');
  const [codigo2FA, setCodigo2FA] = useState('');
  const [config2FA, setConfig2FA] = useState(null);
  const [codigosRecuperacao, setCodigosRecuperacao] = useState([]);
  const [salvando2FA, setSalvando2FA] = useState(false);

  const carregar = () => {
    Promise.all([api.get('/admin/usuarios'), api.get('/admin/resumo'), api.get('/admin/parceiros'), api.get('/admin/pagamentos'), api.get('/admin/auditoria')])
      .then(([u, r, p, pagamentosResposta, auditoriaResposta]) => {
        setUsuarios(u.data.usuarios);
        setResumo(r.data);
        setParceiros(p.data.parceiros);
        setPagamentos(pagamentosResposta.data.pagamentos || []);
        setAuditoria(auditoriaResposta.data.registros || []);
      })
      .catch((e) => setErro(lerErro(e)))
      .finally(() => setCarregando(false));
  };

  useEffect(carregar, []);

  const avisar = (t) => {
    setSucesso(t);
    setTimeout(() => setSucesso(''), 2500);
  };

  const abrirPlano = (usuario) => {
    setEditandoPlano({
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      tipo: usuario.plano?.tipo || 'gratuito',
      nivel: usuario.plano?.nivel || 'gratis',
      vencimento: dataParaCampo(usuario.plano?.tipo === 'teste' ? usuario.plano?.fimTeste : usuario.plano?.pagoAte),
    });
  };

  const salvarPlano = async (evento) => {
    evento.preventDefault();
    if (!editandoPlano) return;
    setSalvandoPlano(true);
    setErro('');
    try {
      const corpo = { tipo: editandoPlano.tipo, nivel: editandoPlano.nivel };
      if (editandoPlano.tipo === 'teste' && editandoPlano.vencimento) corpo.fimTeste = fimDoDiaEmIso(editandoPlano.vencimento);
      if (editandoPlano.tipo === 'ativo' && editandoPlano.vencimento) corpo.pagoAte = fimDoDiaEmIso(editandoPlano.vencimento);
      await api.put(`/admin/usuarios/${editandoPlano.id}/plano`, corpo);
      setEditandoPlano(null);
      avisar('Plano e acesso atualizados!');
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setSalvandoPlano(false);
    }
  };

  const alterarParceiro = async (id, corpo) => {
    try {
      await api.put(`/admin/parceiros/${id}`, corpo);
      avisar('Parceiro atualizado!');
      carregar();
    } catch (e) {
      setErro(lerErro(e));
    }
  };

  const abrir2FA = () => {
    setEtapa2FA(usuario?.doisFatoresAtivo ? 'desativar' : 'senha');
    setSenha2FA(''); setCodigo2FA(''); setConfig2FA(null); setCodigosRecuperacao([]);
    setModal2FA(true); setErro('');
  };

  const preparar2FA = async (evento) => {
    evento.preventDefault(); setSalvando2FA(true); setErro('');
    try {
      const { data } = await api.post('/auth/2fa/preparar', { senhaAtual: senha2FA });
      setConfig2FA(data); setCodigo2FA(''); setEtapa2FA('confirmar');
    } catch (e) { setErro(lerErro(e)); } finally { setSalvando2FA(false); }
  };

  const ativar2FA = async (evento) => {
    evento.preventDefault(); setSalvando2FA(true); setErro('');
    try {
      const { data } = await api.post('/auth/2fa/ativar', { codigo: codigo2FA });
      atualizarUsuario(data.usuario); setCodigosRecuperacao(data.codigosRecuperacao || []);
      setEtapa2FA('recuperacao'); carregar();
    } catch (e) { setErro(lerErro(e)); } finally { setSalvando2FA(false); }
  };

  const desativar2FA = async (evento) => {
    evento.preventDefault(); setSalvando2FA(true); setErro('');
    try {
      const { data } = await api.post('/auth/2fa/desativar', { senhaAtual: senha2FA, codigo: codigo2FA });
      atualizarUsuario(data.usuario); setModal2FA(false); avisar('Autenticação em duas etapas desativada.'); carregar();
    } catch (e) { setErro(lerErro(e)); } finally { setSalvando2FA(false); }
  };

  if (carregando) return <Carregando texto="Carregando painel admin..." />;

  const hoje = new Date();
  const emSeteDias = new Date(hoje.getTime() + 7 * 86400000);
  const usuariosFiltrados = usuarios.filter((u) => {
    const texto = `${u.nome} ${u.email} ${u.loja?.nome || ''}`.toLowerCase();
    if (busca && !texto.includes(busca.toLowerCase())) return false;
    if (filtroTipo !== 'todos' && u.plano?.tipo !== filtroTipo) return false;
    if (filtroNivel !== 'todos' && u.plano?.nivel !== filtroNivel) return false;
    if (filtroVencimento === 'todos' || u.plano?.tipo === 'vitalicio') return filtroVencimento === 'todos';
    const data = u.plano?.pagoAte || u.plano?.fimTeste;
    if (!data) return filtroVencimento !== 'vencidos';
    const vencimento = new Date(data);
    if (filtroVencimento === 'vencidos') return vencimento < hoje;
    if (filtroVencimento === 'vence7') return vencimento >= hoje && vencimento <= emSeteDias;
    return true;
  });

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Painel do administrador</h1>
          <p>Assinaturas, níveis de plano e programa Parceiro.</p>
        </div>
        <button className={usuario?.doisFatoresAtivo ? 'btn btn-sucesso' : 'btn btn-secundario'} onClick={abrir2FA}>
          <Icone nome="escudo" /> {usuario?.doisFatoresAtivo ? '2FA ativo' : 'Ativar 2FA'}
        </button>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      <Aviso tipo="sucesso">{sucesso}</Aviso>

      {resumo && (
        <div className="grade-metricas">
          <div className="cartao metrica">
            <div className="metrica-topo">
              <small>Usuários</small>
              <span className="metrica-icone"><Icone nome="grupos" /></span>
            </div>
            <strong>{resumo.totalUsuarios}</strong>
          </div>
          <div className="cartao metrica">
            <div className="metrica-topo">
              <small>Produtos cadastrados</small>
              <span className="metrica-icone"><Icone nome="caixa" /></span>
            </div>
            <strong>{resumo.totalProdutos}</strong>
          </div>
          <div className="cartao metrica">
            <div className="metrica-topo">
              <small>Vagas pioneiras (30 dias)</small>
              <span className="metrica-icone"><Icone nome="raio" /></span>
            </div>
            <strong>{resumo.vagasPioneirasRestantes}</strong>
          </div>
        </div>
      )}

      {/* PARCEIROS */}
      <section className="cartao">
        <h2 className="titulo-secao">
          <Icone nome="parceiro" /> Parceiros
          {parceiros.some((p) => p.status === 'pendente') && (
            <span className="etiqueta etiqueta-primaria">
              {plural(parceiros.filter((p) => p.status === 'pendente').length, 'pendente', 'pendentes')}
            </span>
          )}
        </h2>
        {parceiros.length === 0 ? (
          <p className="texto-suave">Nenhuma solicitação de Parceiro ainda.</p>
        ) : (
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>CNPJ</th>
                  <th>Status</th>
                  <th>Apto a receber</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {parceiros.map((p) => {
                  const s = STATUS_PARCEIRO[p.status] || {};
                  return (
                    <tr key={p.id}>
                      <td>
                        {p.nome}
                        <br />
                        <small className="texto-suave">{p.loja || p.email}</small>
                      </td>
                      <td className="texto-suave">{p.cnpj || '—'}</td>
                      <td>
                        <span className={`etiqueta ${s.estilo || ''}`}>{s.rotulo || p.status}</span>
                      </td>
                      <td>{p.aptoReceber ? '✅' : '—'}</td>
                      <td>
                        <div className="acoes-tabela">
                          {p.status !== 'ativo' && (
                            <button className="btn btn-sucesso btn-pequeno" onClick={() => alterarParceiro(p.id, { status: 'ativo' })}>
                              Aprovar
                            </button>
                          )}
                          {p.status === 'pendente' && (
                            <button className="btn btn-perigo btn-pequeno" onClick={() => alterarParceiro(p.id, { status: 'recusado' })}>
                              Recusar
                            </button>
                          )}
                          {p.status === 'ativo' && (
                            <button
                              className="btn btn-secundario btn-pequeno"
                              onClick={() => alterarParceiro(p.id, { aptoReceber: !p.aptoReceber })}
                            >
                              {p.aptoReceber ? 'Tirar apto' : 'Marcar apto'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* USUÁRIOS */}
      <section className="cartao" style={{ marginTop: 14 }}>
        <h2 className="titulo-secao">Usuários <span className="etiqueta">{usuariosFiltrados.length}</span></h2>
        <div className="filtros-admin">
          <input className="campo" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, loja ou e-mail" />
          <select className="campo" value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}><option value="todos">Todos os acessos</option><option value="teste">Em teste</option><option value="gratuito">Grátis</option><option value="ativo">Pagantes</option><option value="vitalicio">Vitalícios</option></select>
          <select className="campo" value={filtroNivel} onChange={(e) => setFiltroNivel(e.target.value)}><option value="todos">Todos os planos</option>{PLANOS.map((plano) => <option key={plano.id} value={plano.id}>{plano.nome}</option>)}</select>
          <select className="campo" value={filtroVencimento} onChange={(e) => setFiltroVencimento(e.target.value)}><option value="todos">Qualquer vencimento</option><option value="vence7">Vence em 7 dias</option><option value="vencidos">Vencidos</option></select>
        </div>

        <div className="tabela-rolavel">
          <table className="tabela">
            <thead>
              <tr>
                <th>#</th>
                <th>Nome</th>
                <th>Plano e acesso</th>
                <th>Vence em</th>
                <th>Indic.</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {usuariosFiltrados.map((u) => (
                <tr key={u.id}>
                  <td>{u.plano?.numeroUsuario ?? '-'}</td>
                  <td>
                    {u.nome}
                    <br />
                    <small className="texto-suave">{u.email}</small>
                  </td>
                  <td>
                    <div className="admin-plano-identidade">
                      <strong>{nomeDoNivel(u.plano?.nivel)}</strong>
                      <span className={`etiqueta ${ESTILO_PLANO[u.plano?.tipo] || ''}`}>
                        {ROTULO_PLANO[u.plano?.tipo] || u.plano?.tipo}
                      </span>
                    </div>
                  </td>
                  <td>{u.plano?.tipo === 'vitalicio' ? 'Nunca' : u.plano?.pagoAte ? new Date(u.plano.pagoAte).toLocaleDateString('pt-BR') : u.plano?.fimTeste ? new Date(u.plano.fimTeste).toLocaleDateString('pt-BR') : '—'}</td>
                  <td>{u.totalIndicacoes || 0}</td>
                  <td>
                    <div className="acoes-tabela">
                      <button className="btn btn-secundario btn-pequeno" onClick={() => abrirPlano(u)}>
                        <Icone nome="ajustes" /> Gerenciar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="cartao" style={{ marginTop: 14 }}>
        <h2 className="titulo-secao">Últimos pagamentos</h2>
        {pagamentos.length === 0 ? <p className="texto-suave">Nenhum pagamento registrado ainda.</p> : <div className="tabela-rolavel"><table className="tabela"><thead><tr><th>Usuária</th><th>Plano</th><th>Valor</th><th>Status</th><th>Data</th><th>Acesso até</th></tr></thead><tbody>{pagamentos.map((p) => <tr key={p.id}><td>{p.usuario?.nome || 'Usuária removida'}<br /><small className="texto-suave">{p.usuario?.email || ''}</small></td><td>{nomeDoNivel(p.plano)}</td><td>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(p.valor)}</td><td><span className={`etiqueta ${p.status === 'aprovado' ? 'etiqueta-lucro' : p.status === 'recusado' || p.status === 'cancelado' ? 'etiqueta-negativo' : 'etiqueta-primaria'}`}>{p.status}</span></td><td>{new Date(p.criadoEm).toLocaleDateString('pt-BR')}</td><td>{p.acessoAte ? new Date(p.acessoAte).toLocaleDateString('pt-BR') : '—'}</td></tr>)}</tbody></table></div>}
      </section>

      <section className="cartao" style={{ marginTop: 14 }}>
        <h2 className="titulo-secao">Histórico de segurança</h2>
        <p className="texto-suave">Alterações sensíveis realizadas no painel administrativo.</p>
        {auditoria.length === 0 ? <p className="texto-suave">Nenhuma alteração registrada ainda.</p> : (
          <div className="tabela-rolavel"><table className="tabela"><thead><tr><th>Ação</th><th>Usuária</th><th>Administrador</th><th>Data</th><th>IP</th></tr></thead><tbody>
            {auditoria.map((item) => <tr key={item.id}>
              <td>{ACAO_AUDITORIA[item.acao] || item.acao}</td>
              <td>{item.alvo?.nome || 'Usuária removida'}<br /><small className="texto-suave">{item.alvo?.email || ''}</small></td>
              <td>{item.admin?.nome || 'Administrador removido'}<br /><small className="texto-suave">{item.admin?.email || ''}</small></td>
              <td>{new Date(item.criadoEm).toLocaleString('pt-BR')}</td>
              <td className="texto-suave">{item.ip || '—'}</td>
            </tr>)}
          </tbody></table></div>
        )}
      </section>

      <Modal aberto={Boolean(editandoPlano)} titulo="Gerenciar plano" aoFechar={() => !salvandoPlano && setEditandoPlano(null)}>
        {editandoPlano && <form className="modal-formulario" onSubmit={salvarPlano}>
          <div className="admin-plano-pessoa">
            <strong>{editandoPlano.nome}</strong>
            <small>{editandoPlano.email}</small>
          </div>
          <div className="linha-campos">
            <div className="campo">
              <label>Plano</label>
              <select value={editandoPlano.nivel} disabled={editandoPlano.tipo === 'gratuito'} onChange={(e) => setEditandoPlano((atual) => ({ ...atual, nivel: e.target.value }))}>
                {PLANOS.map((plano) => <option key={plano.id} value={plano.id}>{plano.nome}</option>)}
              </select>
            </div>
            <div className="campo">
              <label>Tipo de acesso</label>
              <select value={editandoPlano.tipo} onChange={(e) => {
                const tipo = e.target.value;
                setEditandoPlano((atual) => ({ ...atual, tipo, nivel: tipo === 'gratuito' ? 'gratis' : atual.nivel === 'gratis' ? 'essencial' : atual.nivel, vencimento: ['teste', 'ativo'].includes(tipo) ? atual.vencimento : '' }));
              }}>
                <option value="gratuito">Grátis</option>
                <option value="teste">Teste</option>
                <option value="ativo">Pago</option>
                <option value="vitalicio">Vitalício</option>
                <option value="expirado">Expirado</option>
              </select>
            </div>
          </div>
          {['teste', 'ativo'].includes(editandoPlano.tipo) && <div className="campo">
            <label>{editandoPlano.tipo === 'teste' ? 'Fim do teste' : 'Acesso pago até'}</label>
            <input type="date" value={editandoPlano.vencimento} onChange={(e) => setEditandoPlano((atual) => ({ ...atual, vencimento: e.target.value }))} />
            <p className="dica">Se ficar vazio, o sistema concede {editandoPlano.tipo === 'teste' ? '15' : '30'} dias a partir de hoje.</p>
          </div>}
          {editandoPlano.tipo === 'vitalicio' && <Aviso tipo="sucesso">O acesso nunca vence. No aplicativo aparecerá <strong>{nomeDoNivel(editandoPlano.nivel)}</strong> com o selo <strong>Vitalício</strong>.</Aviso>}
          <div className="acoes-formulario">
            <button type="button" className="btn btn-secundario" onClick={() => setEditandoPlano(null)} disabled={salvandoPlano}>Cancelar</button>
            <button type="submit" className="btn btn-primario" disabled={salvandoPlano}>{salvandoPlano ? 'Salvando...' : 'Salvar plano'}</button>
          </div>
        </form>}
      </Modal>

      <Modal aberto={modal2FA} titulo="Segurança da conta administrativa" aoFechar={() => !salvando2FA && setModal2FA(false)}>
        {etapa2FA === 'senha' && <form className="modal-formulario" onSubmit={preparar2FA}>
          <Aviso tipo="alerta">Depois de ativar, os próximos logins exigirão sua senha e o código do aplicativo autenticador.</Aviso>
          <div className="campo"><label>Confirme sua senha atual</label><input type="password" value={senha2FA} onChange={(e) => setSenha2FA(e.target.value)} autoComplete="current-password" required /></div>
          <div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setModal2FA(false)}>Cancelar</button><button className="btn btn-primario" disabled={salvando2FA}>{salvando2FA ? 'Preparando...' : 'Continuar'}</button></div>
        </form>}

        {etapa2FA === 'confirmar' && config2FA && <form className="modal-formulario" onSubmit={ativar2FA}>
          <p>Escaneie o QR Code no Google Authenticator, Microsoft Authenticator ou aplicativo compatível.</p>
          <img src={config2FA.qrCode} alt="QR Code para configurar autenticação em duas etapas" width="260" height="260" style={{ alignSelf: 'center', background: '#fff', borderRadius: 12 }} />
          <div className="campo"><label>Chave para configuração manual</label><input value={config2FA.segredo} readOnly onFocus={(e) => e.target.select()} /></div>
          <div className="campo"><label>Código de 6 dígitos</label><input value={codigo2FA} onChange={(e) => setCodigo2FA(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" required minLength={6} /></div>
          <div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setEtapa2FA('senha')}>Voltar</button><button className="btn btn-primario" disabled={salvando2FA}>{salvando2FA ? 'Verificando...' : 'Ativar proteção'}</button></div>
        </form>}

        {etapa2FA === 'recuperacao' && <div className="modal-formulario">
          <Aviso tipo="sucesso">Autenticação em duas etapas ativada.</Aviso>
          <p><strong>Guarde estes códigos em um lugar seguro.</strong> Cada código substitui o autenticador uma única vez. Eles não serão mostrados novamente.</p>
          <div className="cartao" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{codigosRecuperacao.map((codigo) => <code key={codigo}>{codigo}</code>)}</div>
          <button className="btn btn-secundario btn-bloco" onClick={() => navigator.clipboard.writeText(codigosRecuperacao.join('\n')).then(() => avisar('Códigos copiados!')).catch(() => {})}><Icone nome="copiar" /> Copiar códigos</button>
          <button className="btn btn-primario btn-bloco" onClick={() => setModal2FA(false)}>Já guardei os códigos</button>
        </div>}

        {etapa2FA === 'desativar' && <form className="modal-formulario" onSubmit={desativar2FA}>
          <Aviso tipo="alerta">A proteção em duas etapas está ativa. Para desativar, confirme sua senha e um código atual.</Aviso>
          <div className="campo"><label>Senha atual</label><input type="password" value={senha2FA} onChange={(e) => setSenha2FA(e.target.value)} autoComplete="current-password" required /></div>
          <div className="campo"><label>Código do autenticador ou de recuperação</label><input value={codigo2FA} onChange={(e) => setCodigo2FA(e.target.value.toUpperCase())} autoComplete="one-time-code" required /></div>
          <div className="acoes-formulario"><button type="button" className="btn btn-secundario" onClick={() => setModal2FA(false)}>Cancelar</button><button className="btn btn-perigo" disabled={salvando2FA}>{salvando2FA ? 'Desativando...' : 'Desativar 2FA'}</button></div>
        </form>}
      </Modal>
    </>
  );
}
