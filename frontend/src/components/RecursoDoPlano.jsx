import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { temRecursoDoPlano, PLANOS } from '../utils/planos.js';
import Icone from './Icone.jsx';

/** Nome amigável de cada recurso bloqueável. */
const NOME_RECURSO = {
  organizacao: 'Organização do negócio',
  catalogo: 'Catálogo online',
  cards: 'Cards para redes sociais',
  analises: 'Análises e relatórios avançados',
  relatorios: 'Relatórios avançados',
  parceiro: 'Programa Parceiro',
  importacao: 'Importação e exportação em massa',
};

/** Plano mínimo que libera cada recurso (id em utils/planos.js). */
const PLANO_MINIMO = {
  organizacao: 'essencial',
  catalogo: 'essencial',
  cards: 'essencial',
  analises: 'profissional',
  relatorios: 'profissional',
  parceiro: 'profissional',
  importacao: 'plus',
};

const nomeDoPlano = (id) => PLANOS.find((p) => p.id === id)?.nome || 'Grátis';

/** Nome do plano atual da pessoa (sem tocar na lógica que libera recursos). */
const planoAtualNome = (usuario) => {
  const tipo = usuario?.plano?.tipo;
  if (tipo === 'teste') return 'Teste grátis';
  if (tipo === 'vitalicio') return 'Acesso vitalício';
  const nivel = usuario?.plano?.nivel === 'crescer' ? 'plus' : usuario?.plano?.nivel;
  return nomeDoPlano(nivel);
};

export default function RecursoDoPlano({ recurso, children }) {
  const { usuario } = useAuth();
  if (temRecursoDoPlano(usuario, recurso)) return children;

  const nomeRecurso = NOME_RECURSO[recurso] || 'Este recurso';
  const planoNecessario = nomeDoPlano(PLANO_MINIMO[recurso] || 'profissional');
  const planoAtual = planoAtualNome(usuario);

  return (
    <section className="cartao bloqueio-plano" aria-labelledby="bloqueio-titulo">
      <span className="bloqueio-plano-icone" aria-hidden="true"><Icone nome="raio" /></span>

      <div className="bloqueio-plano-corpo">
        <p className="etiqueta etiqueta-primaria">Disponível no plano {planoNecessario}</p>
        <h1 id="bloqueio-titulo">Libere {nomeRecurso}</h1>
        <p className="texto-suave">
          Seu negócio pode ir além. Este recurso faz parte do plano <strong>{planoNecessario}</strong> — um passo
          além do que você usa hoje, sem perder nada do que já tem.
        </p>

        <div className="bloqueio-plano-linha">
          <div className="bloqueio-plano-item">
            <small>Seu plano</small>
            <strong>{planoAtual}</strong>
          </div>
          <Icone nome="direita" className="bloqueio-plano-seta" />
          <div className="bloqueio-plano-item bloqueio-plano-alvo">
            <small>Para liberar</small>
            <strong>{planoNecessario}</strong>
          </div>
        </div>

        <div className="bloqueio-plano-acoes">
          <Link className="btn btn-primario" to="/planos">Ver planos</Link>
          <Link className="btn btn-secundario" to="/painel">Voltar ao início</Link>
        </div>
      </div>
    </section>
  );
}
