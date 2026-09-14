import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, lerErro, dinheiro, urlImagem } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';
import BalancoMensal from '../components/BalancoMensal.jsx';
import { hojePorExtenso, inicioDoMes, fimDoMes, mesAtual } from '../utils/datas.js';
import { plural } from '../utils/texto.js';
import { MARCOS_INDICACAO } from '../utils/marcos.js';

/** Card de número do painel. "positiva" pinta o valor de verde (lucro). */
function Metrica({ icone, rotulo, valor, positiva = false }) {
  return (
    <div className={`cartao metrica ${positiva ? 'positiva' : ''}`}>
      <div className="metrica-topo">
        <small>{rotulo}</small>
        <span className="metrica-icone">
          <Icone nome={icone} />
        </span>
      </div>
      <strong>{valor}</strong>
    </div>
  );
}

/** PAINEL PRIVADO - so o dono ve estes números. */
export default function Painel() {
  const { usuario } = useAuth();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    const { ano, mes } = mesAtual();
    const inicioSemana = new Date(Date.now() - 7 * 86400000);
    api
      .get('/estatisticas', {
        params: {
          inicioMes: inicioDoMes(ano, mes).toISOString(),
          fimMes: fimDoMes(ano, mes).toISOString(),
          inicioSemana: inicioSemana.toISOString(),
        },
      })
      .then(({ data }) => setDados(data))
      .catch((e) => setErro(lerErro(e)));
  }, [recarga]);

  /* Se uma venda for desfeita no balanço, os totais gerais mudam também. */
  useEffect(() => {
    const atualizar = () => setRecarga((n) => n + 1);
    window.addEventListener('vendas-alteradas', atualizar);
    return () => window.removeEventListener('vendas-alteradas', atualizar);
  }, []);

  if (erro) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!dados) return <Carregando texto="Calculando seus números..." />;

  const { resumo, estoqueBaixo, maisLucrativos, meta, semana, produtosParados = [] } = dados;

  /* Quantos dias faltam do teste grátis? */
  const fim = usuario?.plano?.fimTeste ? new Date(usuario.plano.fimTeste) : null;
  const diasRestantes = fim ? Math.ceil((fim - new Date()) / 86400000) : null;

  const pct = meta?.percentual ?? null;

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <p className="data-hoje">
            <Icone nome="calendario" /> {hojePorExtenso()}
          </p>
          <h1>Olá, {usuario?.nome?.split(' ')[0]}</h1>
          <p>Resumo do seu negócio. Estes números são visíveis apenas para você.</p>
        </div>
        <Link to="/produtos" className="btn btn-primario">
          <Icone nome="mais" /> Novo produto
        </Link>
      </div>

      {usuario?.plano?.tipo === 'teste' && diasRestantes !== null && diasRestantes <= 7 && (
        <Aviso tipo="alerta">
          <Icone nome="alerta" />
          <span>
            Seu teste grátis termina em {plural(diasRestantes, 'dia', 'dias')}. Indicando{' '}
            {MARCOS_INDICACAO[0].indicados} pessoas você ganha {MARCOS_INDICACAO[0].rotulo}.
          </span>
        </Aviso>
      )}

      {/* Meta do mês + resumo da semana */}
      <div className="grade-dois" style={{ marginBottom: 14 }}>
        <section className="cartao meta-card">
          <h2 className="titulo-secao">
            <Icone nome="grafico" /> Meta do mês
          </h2>
          {meta?.alvo > 0 ? (
            <>
              <div className="meta-valores">
                <strong className="verde">{dinheiro(meta.lucroMes)}</strong>
                <span>de {dinheiro(meta.alvo)}</span>
              </div>
              <div className="meta-barra">
                <div
                  className={`meta-preenchida ${pct >= 100 ? 'completa' : ''}`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
              <p className="meta-legenda">
                {pct >= 100 ? '🎉 Meta batida!' : `${pct}% da meta — faltam ${dinheiro(Math.max(0, meta.alvo - meta.lucroMes))}`}
              </p>
            </>
          ) : (
            <div className="meta-vazia">
              <p className="texto-suave">Você ainda não definiu uma meta de lucro para o mês.</p>
              <Link to="/perfil" className="btn btn-secundario btn-pequeno">
                <Icone nome="grafico" /> Definir meta
              </Link>
            </div>
          )}
        </section>

        <section className="cartao">
          <h2 className="titulo-secao">
            <Icone nome="calendario" /> Últimos 7 dias
          </h2>
          <ul className="lista-dados">
            <li>
              <span>Lucro</span>
              <strong className="verde">{dinheiro(semana?.lucro || 0)}</strong>
            </li>
            <li>
              <span>Vendas</span>
              <strong>{semana?.vendas || 0}</strong>
            </li>
            <li>
              <span>Unidades vendidas</span>
              <strong>{semana?.unidades || 0}</strong>
            </li>
          </ul>
        </section>
      </div>

      {/* O balanço do mês */}
      <BalancoMensal />

      {/* Produtos parados */}
      {produtosParados.length > 0 && (
        <section className="cartao" style={{ marginTop: 14 }}>
          <h2 className="titulo-secao">
            <Icone nome="alerta" /> Produtos parados
            <span className="etiqueta etiqueta-negativo">{produtosParados.length}</span>
          </h2>
          <p className="texto-suave" style={{ marginBottom: 12 }}>
            Com estoque, mas sem vender há {dados.diasProdutoParado}+ dias. Que tal uma promoção ou um post?
          </p>
          <div className="lista-ranking">
            {produtosParados.map((p) => (
              <div key={p.id} className="item-ranking">
                {p.fotoUrl ? (
                  <img src={urlImagem(p.fotoUrl)} alt={p.nome} />
                ) : (
                  <div className="sem-foto-mini">
                    <Icone nome="camera" />
                  </div>
                )}
                <div className="info-ranking">
                  <strong>{p.nome}</strong>
                  <small>{p.quantidadeEstoque} em estoque</small>
                </div>
                <span className="valor-parado">
                  {p.nuncaVendido ? 'Nunca vendido' : `há ${p.diasSemVender} dias`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <h2 className="titulo-bloco">
        Desde o começo
        <small>Todos os meses somados</small>
      </h2>

      <div className="grade-metricas">
        <Metrica icone="dinheiro" rotulo="Lucro total realizado" valor={dinheiro(resumo.lucroTotal)} positiva />
        <Metrica icone="caixa" rotulo="Produtos cadastrados" valor={resumo.totalProdutos} />
        <Metrica icone="carrinho" rotulo="Unidades vendidas" valor={resumo.unidadesVendidas} />
        <Metrica icone="grafico" rotulo="Lucro médio por venda" valor={dinheiro(resumo.lucroMedioPorVenda)} />
      </div>

      <div className="grade-dois">
        <section className="cartao">
          <h2 className="titulo-secao">
            <Icone nome="caixa" /> Situação do estoque
          </h2>
          <ul className="lista-dados">
            <li>
              <span>Unidades em estoque</span>
              <strong>{resumo.unidadesEmEstoque}</strong>
            </li>
            <li>
              <span>Investido no estoque</span>
              <strong>{dinheiro(resumo.investidoEmEstoque)}</strong>
            </li>
            <li>
              <span>Lucro se vender tudo</span>
              <strong className="verde">{dinheiro(resumo.lucroPotencial)}</strong>
            </li>
            <li>
              <span>Faturamento realizado</span>
              <strong>{dinheiro(resumo.faturamento)}</strong>
            </li>
            <li>
              <span>Margem média por produto</span>
              <strong>{dinheiro(resumo.margemMediaPorProduto)}</strong>
            </li>
          </ul>
        </section>

        <section className="cartao">
          <h2 className="titulo-secao">
            <Icone nome="alerta" /> Precisa repor
            {estoqueBaixo.length > 0 && <span className="etiqueta etiqueta-negativo">{estoqueBaixo.length}</span>}
          </h2>
          {estoqueBaixo.length === 0 ? (
            <p className="texto-suave">Nenhum produto com estoque baixo.</p>
          ) : (
            <ul className="lista-dados">
              {estoqueBaixo.map((p) => (
                <li key={p.id}>
                  <span>{p.nome}</span>
                  <strong className="vermelho">
                    {p.quantidadeEstoque === 0 ? 'Esgotado' : `${p.quantidadeEstoque} restantes`}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {maisLucrativos.some((p) => p.lucro > 0) && (
        <section className="cartao" style={{ marginTop: 14 }}>
          <h2 className="titulo-secao">
            <Icone nome="trofeu" /> Maiores lucros
          </h2>
          <div className="lista-ranking">
            {maisLucrativos
              .filter((p) => p.lucro > 0)
              .map((p, i) => (
                <div key={p.id} className="item-ranking">
                  <span className="posicao">{i + 1}</span>
                  {p.fotoUrl ? (
                    <img src={urlImagem(p.fotoUrl)} alt={p.nome} />
                  ) : (
                    <div className="sem-foto-mini">
                      <Icone nome="camera" />
                    </div>
                  )}
                  <div className="info-ranking">
                    <strong>{p.nome}</strong>
                    <small>{p.quantidadeVendida} vendidos</small>
                  </div>
                  <span className="valor-ranking">{dinheiro(p.lucro)}</span>
                </div>
              ))}
          </div>
        </section>
      )}
    </>
  );
}
