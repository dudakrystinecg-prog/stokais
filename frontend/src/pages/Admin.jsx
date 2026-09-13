import { useEffect, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';

const ROTULO_PLANO = {
  teste: 'Em teste',
  ativo: 'Pagante',
  vitalicio: 'Grátis vitalício',
  expirado: 'Expirado',
};

const ESTILO_PLANO = {
  teste: 'etiqueta-primaria',
  ativo: 'etiqueta-lucro',
  vitalicio: 'etiqueta-lucro',
  expirado: 'etiqueta-negativo',
};

/** PAINEL DO ADMIN - controla quem tem acesso gratuito permanente. */
export default function Admin() {
  const [usuarios, setUsuarios] = useState([]);
  const [resumo, setResumo] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const carregar = () => {
    Promise.all([api.get('/admin/usuarios'), api.get('/admin/resumo')])
      .then(([u, r]) => {
        setUsuarios(u.data.usuarios);
        setResumo(r.data);
      })
      .catch((e) => setErro(lerErro(e)))
      .finally(() => setCarregando(false));
  };

  useEffect(carregar, []);

  const alterar = async (id, corpo) => {
    try {
      await api.put(`/admin/usuarios/${id}/plano`, corpo);
      setSucesso('Plano atualizado!');
      setTimeout(() => setSucesso(''), 2500);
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
          <p>Gerencie assinaturas e acessos gratuitos.</p>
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

      <section className="cartao">
        <h2 className="titulo-secao">Usuários</h2>

        <div className="tabela-rolavel">
          <table className="tabela">
            <thead>
              <tr>
                <th>#</th>
                <th>Nome</th>
                <th>E-mail</th>
                <th>Plano</th>
                <th>Indicações</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td>{u.plano?.numeroUsuario ?? '-'}</td>
                  <td>{u.nome}</td>
                  <td className="texto-suave">{u.email}</td>
                  <td>
                    <span className={`etiqueta ${ESTILO_PLANO[u.plano?.tipo] || ''}`}>
                      {ROTULO_PLANO[u.plano?.tipo] || u.plano?.tipo}
                    </span>
                  </td>
                  <td>{u.totalIndicacoes || 0}</td>
                  <td>
                    <div className="acoes-tabela">
                      <button
                        className="btn btn-sucesso btn-pequeno"
                        onClick={() => alterar(u.id, { tipo: 'vitalicio' })}
                      >
                        Grátis vitalício
                      </button>
                      <button
                        className="btn btn-secundario btn-pequeno"
                        onClick={() => alterar(u.id, { tipo: 'teste', diasExtras: 30 })}
                      >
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
