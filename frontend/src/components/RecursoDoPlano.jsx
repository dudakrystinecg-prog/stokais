import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { temRecursoDoPlano } from '../utils/planos.js';
import Icone from './Icone.jsx';

const NOME_RECURSO = {
  organizacao: 'Organização do negócio',
  catalogo: 'Catálogo online',
  cards: 'Cards para redes sociais',
  analises: 'Análises e relatórios avançados',
  parceiro: 'Programa Parceiro',
  importacao: 'Importação em massa',
};

export default function RecursoDoPlano({ recurso, children }) {
  const { usuario } = useAuth();
  if (temRecursoDoPlano(usuario, recurso)) return children;

  return (
    <section className="cartao bloqueio-plano">
      <span className="bloqueio-plano-icone"><Icone nome="raio" /></span>
      <div>
        <p className="etiqueta etiqueta-primaria">Disponível em planos pagos</p>
        <h1>{NOME_RECURSO[recurso] || 'Este recurso'} está pronto quando seu negócio crescer</h1>
        <p className="texto-suave">Seu plano Grátis continua com produtos, fotos, vendas e estoque. Faça upgrade quando precisar deste próximo passo.</p>
        <Link className="btn btn-primario" to="/planos">Ver planos</Link>
      </div>
    </section>
  );
}
