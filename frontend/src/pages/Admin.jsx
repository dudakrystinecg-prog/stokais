import { useEffect, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';
import { plural } from '../utils/texto.js';
import { PLANOS } from '../utils/planos.js';

const ROTULO_PLANO = {
  teste: 'Em teste',
  gratuito: 'Grátis',
  ativo: 'Pagante',
  vitalicio: 'Grátis vitalício',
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
const nomeDoNivel = (nivel) => PLANOS.find((p) => p.id === nivel)?.nome || 'Essencial';

/** PAINEL DO ADMIN - assinaturas, níveis de plano e programa Parceiro. */
export default function Admin() {
  const [usuarios, setUsuarios] = useState([]);
  const [parceiros, setParceiros] = useState([]);
  const [resumo, setResumo] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const carregar = () => {
    Promise.all([api.get('/admin/usuarios'), api.get('/admin/resumo'), api.get('/admin/parceiros')])
      .then(([u, r, p]) => {
        setUsuarios(u.data.usuarios);
        setResumo(r.data);
        setParceiros(p.data.parceiros);
      })
      .catch((e) => setErro(lerErro(e)))
      .finally(() => setCarregando(false));
  };

  useEffect(carregar, []);

  const avisar = (t) => {
    setSucesso(t);
    setTimeout(() => setSucesso(''), 2500);
  };

  const alterarPlano = async (id, corpo) => {
    try {
      await api.put(`/admin/usuarios/${id}/plano`, corpo);
      avisar('Usuário atualizado!');
      carregar();
    } catch (e) {
      setErro(lerErro(e));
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

  if (carregando) return <Carregando texto="Carregando painel admin..." />;

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Painel do administrador</h1>
          <p>Assinaturas, níveis de plano e programa Parceiro.</p>
        </div>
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
        <h2 className="titulo-secao">Usuários</h2>

        <div className="tabela-rolavel">
          <table className="tabela">
            <thead>
              <tr>
                <th>#</th>
                <th>Nome</th>
                <th>Plano</th>
                <th>Nível</th>
                <th>Vence em</th>
                <th>Indic.</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td>{u.plano?.numeroUsuario ?? '-'}</td>
                  <td>
                    {u.nome}
                    <br />
                    <small className="texto-suave">{u.email}</small>
                  </td>
                  <td>
                    <span className={`etiqueta ${ESTILO_PLANO[u.plano?.tipo] || ''}`}>
                      {ROTULO_PLANO[u.plano?.tipo] || u.plano?.tipo}
                    </span>
                  </td>
                  <td>
                    <span className={`etiqueta ${u.plano?.nivel !== 'essencial' ? 'etiqueta-lucro' : ''}`}>
                      {nomeDoNivel(u.plano?.nivel)}
                    </span>
                  </td>
                  <td>{u.plano?.tipo === 'vitalicio' ? 'Nunca' : u.plano?.pagoAte ? new Date(u.plano.pagoAte).toLocaleDateString('pt-BR') : u.plano?.fimTeste ? new Date(u.plano.fimTeste).toLocaleDateString('pt-BR') : '—'}</td>
                  <td>{u.totalIndicacoes || 0}</td>
                  <td>
                    <div className="acoes-tabela">
                      <select
                        className="campo"
                        aria-label={`Plano de ${u.nome}`}
                        value={u.plano?.nivel || 'essencial'}
                        onChange={(e) => alterarPlano(u.id, { nivel: e.target.value })}
                      >
                        {PLANOS.map((plano) => (
                          <option value={plano.id} key={plano.id}>{plano.nome}</option>
                        ))}
                      </select>
                      <button className="btn btn-sucesso btn-pequeno" onClick={() => alterarPlano(u.id, { tipo: 'vitalicio' })}>
                        Grátis vitalício
                      </button>
                      <button className="btn btn-secundario btn-pequeno" onClick={() => alterarPlano(u.id, { diasExtras: 30 })}>
                        +30 dias
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
