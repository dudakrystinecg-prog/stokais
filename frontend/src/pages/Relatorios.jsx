import { useEffect, useState, useCallback } from 'react';
import { api, lerErro, dinheiro } from '../api/client.js';
import { mesAtual, moverMes, rotuloMes, rotuloMesCurto, ehMesAtual, ehFuturo, inicioDoMes, fimDoMes } from '../utils/datas.js';
import { plural } from '../utils/texto.js';
import { useAuth } from '../context/AuthContext.jsx';
import { serializarCsv, baixarCsv, dinheiroCsv, nomeArquivoSeguro } from '../utils/gerarCsv.js';
import { estoqueInvestidoTotal, enriquecerSemGiro, gerarSugestoes, margemLiquida } from '../utils/relatorioInsights.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';

/** Lista com barras horizontais proporcionais ao maior valor. */
function Barras({ itens, campo = 'lucro', cor = 'var(--cor-primaria)' }) {
  const maximo = Math.max(...itens.map((i) => Math.abs(i[campo])), 1);
  return (
    <div className="barras-lista">
      {itens.map((i) => (
        <div key={i.rotulo} className="barra-linha">
          <div className="barra-topo-linha">
            <span>{i.rotulo}</span>
            <strong>{dinheiro(i[campo])}</strong>
          </div>
          <div className="barra-trilho">
            <div className="barra-cheia" style={{ width: `${Math.max(2, (Math.abs(i[campo]) / maximo) * 100)}%`, background: i[campo] < 0 ? 'var(--cor-negativo)' : cor }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Ranking simples de produtos (posição, nome, quantidade e valor). */
function Ranking({ itens, campo, sufixo }) {
  return (
    <div className="lista-ranking">
      {itens.map((p, indice) => (
        <div className="item-ranking" key={p.id}>
          <span className="posicao">{indice + 1}</span>
          <div className="info-ranking">
            <strong>{p.nome}</strong>
            <small>{plural(p.quantidade, 'unidade vendida', 'unidades vendidas')}</small>
          </div>
          <span className="valor-ranking">{campo === 'quantidade' ? `${p.quantidade} ${sufixo}` : dinheiro(p[campo])}</span>
        </div>
      ))}
    </div>
  );
}

function VariacaoBadge({ valor }) {
  const numero = Number(valor || 0);
  const positiva = numero >= 0;
  return <span className={`relatorio-variacao ${positiva ? 'positiva' : 'negativa'}`}><Icone nome={positiva ? 'subiu' : 'caiu'} /> {Math.abs(numero).toLocaleString('pt-BR')}%</span>;
}

function EvolucaoDiaria({ dias = [] }) {
  const maximo = Math.max(...dias.map((dia) => Math.abs(Number(dia.lucroLiquido) || 0)), 1);
  return <div className="relatorio-dias" aria-label="Lucro líquido por dia">
    {dias.map((dia) => {
      const valor = Number(dia.lucroLiquido) || 0;
      const altura = Math.max(valor === 0 ? 2 : 8, (Math.abs(valor) / maximo) * 100);
      return <div key={dia.data} title={`${new Date(`${dia.data}T12:00:00`).toLocaleDateString('pt-BR')}: ${dinheiro(valor)}`}>
        <span className={valor < 0 ? 'negativo' : ''} style={{ height: `${altura}%` }} />
        <small>{new Date(`${dia.data}T12:00:00`).getDate()}</small>
      </div>;
    })}
  </div>;
}

/** RELATÓRIOS (Bloco A, item 5) */
export default function Relatorios() {
  const { usuario } = useAuth();
  const [periodo, setPeriodo] = useState(mesAtual);
  const [dados, setDados] = useState(null);
  const [evolucao, setEvolucao] = useState(null);
  const [estatisticas, setEstatisticas] = useState(null);
  const [produtosLoja, setProdutosLoja] = useState([]);
  const [financeiro, setFinanceiro] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [gerandoPdf, setGerandoPdf] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const { data } = await api.get('/vendas/relatorio', {
        params: {
          inicio: inicioDoMes(periodo.ano, periodo.mes).toISOString(),
          fim: fimDoMes(periodo.ano, periodo.mes).toISOString(),
        },
      });
      setDados(data);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, [periodo]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Dados de estoque/oportunidades e evolução não dependem do mês escolhido.
  useEffect(() => {
    api.get('/vendas/evolucao', { params: { meses: 6 } }).then(({ data }) => setEvolucao(data.meses || [])).catch(() => {});
    api.get('/estatisticas').then(({ data }) => setEstatisticas(data)).catch(() => {});
    api.get('/produtos').then(({ data }) => setProdutosLoja(data.produtos || [])).catch(() => {});
    // Financeiro é de outro domínio: se não vier, apenas não sugerimos "atrasados".
    api.get('/financeiro').then(({ data }) => setFinanceiro(data)).catch(() => {});
  }, []);

  const baixarPdf = async () => {
    if (!dados) return;
    setGerandoPdf(true);
    try {
      // Import sob demanda: o jsPDF só é baixado quando a pessoa clica em gerar.
      const { compartilharRelatorioPdf } = await import('../utils/gerarRelatorioPdf.js');
      await compartilharRelatorioPdf(dados, rotuloMes(periodo.ano, periodo.mes), usuario?.loja?.nome || usuario?.nome || 'Minha loja');
    } catch (e) {
      setErro(e.message || 'Não foi possível gerar o PDF.');
    } finally {
      setGerandoPdf(false);
    }
  };

  const exportarCsv = () => {
    if (!dados) return;
    const pctMargem = (fat, luc) => (fat > 0 ? `${((luc / fat) * 100).toFixed(1).replace('.', ',')}%` : '');
    const colunas = [
      { titulo: 'Tipo', valor: (p) => p.tipo },
      { titulo: 'Item', valor: (p) => p.nome },
      { titulo: 'Unidades', valor: (p) => p.quantidade ?? '' },
      { titulo: 'Vendas', valor: (p) => p.vendas ?? '' },
      { titulo: 'Faturamento', valor: (p) => p.faturamento == null ? '' : dinheiroCsv(p.faturamento) },
      { titulo: 'CMV', valor: (p) => p.cmv == null ? '' : dinheiroCsv(p.cmv) },
      { titulo: 'Lucro', valor: (p) => p.lucro == null ? '' : dinheiroCsv(p.lucro) },
      { titulo: 'Margem', valor: (p) => p.margem ?? pctMargem(p.faturamento, p.lucro) },
    ];
    const linhasProdutos = [...(dados.produtos || [])].sort((a, b) => b.faturamento - a.faturamento).map((p) => ({ ...p, tipo: 'Produto' }));
    const linhasCategorias = (dados.porCategoria || []).map((c) => ({ ...c, tipo: 'Categoria', nome: c.rotulo, quantidade: c.unidades, margem: `${Number(c.margem || 0).toFixed(1).replace('.', ',')}%` }));
    const total = {
      tipo: 'Total', nome: 'TOTAL DAS VENDAS',
      quantidade: linhasProdutos.reduce((s, p) => s + p.quantidade, 0),
      faturamento: dados.resumo.faturamento,
      cmv: dados.eficiencia?.cmv?.valor,
      lucro: dados.resumo.lucroBruto,
    };
    const liquido = { tipo: 'Resultado', nome: 'LUCRO LÍQUIDO', lucro: dados.resumo.lucroLiquido };
    const csv = serializarCsv([...linhasProdutos, ...linhasCategorias, total, liquido], colunas);
    baixarCsv(`relatorio-${nomeArquivoSeguro(rotuloMes(periodo.ano, periodo.mes))}`, csv);
  };

  const noMesAtual = ehMesAtual(periodo);
  const r = dados?.resumo;
  const vazio = r && r.numeroVendas === 0 && r.gastos === 0;
  const produtos = dados?.produtos || [];
  const maisVendidos = [...produtos].sort((a, b) => b.quantidade - a.quantidade).slice(0, 5).filter((p) => p.quantidade > 0);
  const maisLucrativos = [...produtos].sort((a, b) => b.lucro - a.lucro).slice(0, 5).filter((p) => p.lucro > 0);
  const margem = r ? margemLiquida(r) : { percentual: 0, valor: 0 };
  const eficiencia = dados?.eficiencia;
  const comparacao = dados?.comparacaoAnterior;
  const barrasEvolucao = (evolucao || []).map((m) => ({ rotulo: rotuloMesCurto(m.ano, m.mes), lucroLiquido: m.lucroLiquido, faturamento: m.faturamento }));

  const investido = estoqueInvestidoTotal(produtosLoja);
  const semGiro = estatisticas ? enriquecerSemGiro(estatisticas.produtosParados || [], produtosLoja) : [];
  const sugestoes = estatisticas ? gerarSugestoes({ relatorio: dados, estatisticas, financeiro }) : [];

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Relatórios</h1>
          <p>De onde vem o seu lucro, e quanto sobra depois dos gastos.</p>
        </div>
        <div className="cabecalho-acoes">
          <button className="btn btn-secundario" onClick={exportarCsv} disabled={carregando || vazio} aria-label="Exportar relatório do mês em CSV">
            <Icone nome="baixar" /> CSV
          </button>
          <button className="btn btn-secundario" onClick={baixarPdf} disabled={gerandoPdf || carregando || vazio}>
            <Icone nome="baixar" /> {gerandoPdf ? 'Gerando...' : 'Relatório em PDF'}
          </button>
        </div>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>

      {/* Sugestões práticas (só aparecem quando há algo concreto a dizer) */}
      {sugestoes.length > 0 && (
        <section className="cartao sugestoes-card">
          <div className="balanco-titulo" style={{ textAlign: 'left', marginBottom: 12 }}>
            <h2>Sugestões para o seu negócio</h2>
            <small>Baseadas nos seus números — sem achismo.</small>
          </div>
          <ul className="lista-sugestoes">
            {sugestoes.map((s) => (
              <li key={s.tipo} className={`sugestao sugestao-${s.nivel}`}>
                <Icone nome={s.nivel === 'atencao' ? 'alerta' : 'grafico'} />
                <span>{s.texto}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="cartao balanco">
        <header className="balanco-topo">
          <button className="seta-mes" onClick={() => setPeriodo(moverMes(periodo, -1))} aria-label="Mês anterior">
            <Icone nome="esquerda" />
          </button>
          <div className="balanco-titulo">
            <h2>{rotuloMes(periodo.ano, periodo.mes)}</h2>
            <small>{noMesAtual ? 'Mês atual' : 'Mês fechado'}</small>
          </div>
          <button
            className="seta-mes"
            onClick={() => setPeriodo(moverMes(periodo, 1))}
            disabled={ehFuturo(moverMes(periodo, 1))}
            aria-label="Próximo mês"
          >
            <Icone nome="direita" />
          </button>
        </header>

        {carregando ? (
          <div className="carregando" style={{ padding: 32 }}>
            <div className="girando" />
          </div>
        ) : vazio ? (
          <div className="vazio" style={{ padding: '32px 12px' }}>
            <div className="vazio-icone">
              <Icone nome="grafico" />
            </div>
            <h3>Sem movimento neste mês</h3>
            <p>Registre vendas e gastos para ver os relatórios.</p>
          </div>
        ) : (
          <>
            {/* Lucro líquido em destaque */}
            <div className="numero-destaque" style={{ marginTop: 16 }}>
              <small>Lucro líquido do mês (lucro das vendas − gastos)</small>
              <strong className={r.lucroLiquido < 0 ? 'negativo' : ''}>{dinheiro(r.lucroLiquido)}</strong>
            </div>

            <div className="balanco-linha" style={{ marginTop: 12 }}>
              <div>
                <small>Faturamento</small>
                <strong>{dinheiro(r.faturamento)}</strong>
              </div>
              <div>
                <small>Custo dos produtos</small>
                <strong>{dinheiro(r.custo)}</strong>
              </div>
              <div>
                <small>Lucro das vendas</small>
                <strong className="verde">{dinheiro(r.lucroBruto)}</strong>
              </div>
              <div>
                <small>Gastos</small>
                <strong className="vermelho">{dinheiro(r.gastos)}</strong>
              </div>
            </div>

            <p className="dica" style={{ marginTop: 10 }}>
              Margem da venda: <strong>{margem.percentual.toLocaleString('pt-BR')}%</strong> ({dinheiro(margem.valor)}) — já
              considerando descontos e taxas de pagamento. Os gastos operacionais entram só no lucro líquido do mês, não na margem.
            </p>

            {comparacao && (
              <div className="balanco-secao relatorio-comparacao">
                <div className="relatorio-secao-titulo"><div><h3>Comparação com o período anterior</h3><p>Mesmo número de dias, para uma leitura justa</p></div></div>
                <div className="relatorio-comparacao-grade">
                  <article><small>Faturamento</small><strong>{dinheiro(comparacao.atual.faturamento)}</strong><VariacaoBadge valor={comparacao.variacoes.faturamento} /></article>
                  <article><small>Lucro líquido</small><strong>{dinheiro(comparacao.atual.lucroLiquido)}</strong><VariacaoBadge valor={comparacao.variacoes.lucroLiquido} /></article>
                  <article><small>Vendas</small><strong>{comparacao.atual.numeroVendas}</strong><VariacaoBadge valor={comparacao.variacoes.numeroVendas} /></article>
                  <article><small>Ticket médio</small><strong>{dinheiro(comparacao.atual.ticketMedio)}</strong><VariacaoBadge valor={comparacao.variacoes.ticketMedio} /></article>
                </div>
              </div>
            )}

            {maisVendidos.length > 0 && (
              <div className="balanco-secao">
                <h3>Produtos mais vendidos no mês</h3>
                <Ranking itens={maisVendidos} campo="quantidade" sufixo="un" />
              </div>
            )}

            {maisLucrativos.length > 0 && (
              <div className="balanco-secao">
                <h3>Produtos mais lucrativos no mês</h3>
                <Ranking itens={maisLucrativos} campo="lucro" />
              </div>
            )}

            {dados.porCanal.length > 0 && (
              <div className="balanco-secao">
                <h3>Lucro por canal de venda</h3>
                <Barras itens={dados.porCanal} />
              </div>
            )}

            {dados.porPagamento.length > 0 && (
              <div className="balanco-secao">
                <h3>Lucro por forma de pagamento</h3>
                <Barras itens={dados.porPagamento} cor="var(--cor-lucro)" />
              </div>
            )}

            {dados.porCategoria?.length > 0 && (
              <div className="balanco-secao">
                <h3>Lucro por categoria de produto</h3>
                <Barras itens={dados.porCategoria} />
              </div>
            )}

            {dados.gastosPorCategoria.length > 0 && (
              <div className="balanco-secao">
                <h3>Gastos por categoria</h3>
                <Barras itens={dados.gastosPorCategoria} campo="valor" cor="var(--cor-negativo)" />
              </div>
            )}
          </>
        )}
      </section>

      {eficiencia && (
        <section className="cartao balanco relatorio-saude" style={{ marginTop: 20 }}>
          <div className="relatorio-secao-titulo"><div><h2>Saúde financeira</h2><p>Como cada R$ 100 de receita é consumido</p></div><span><Icone nome="grafico" /> Eficiência</span></div>
          <div className="relatorio-saude-grade">
            <article><small>CMV</small><strong>{eficiencia.cmv.percentual.toLocaleString('pt-BR')}%</strong><span>{dinheiro(eficiencia.cmv.valor)}</span><p>Custo dos produtos vendidos</p></article>
            <article><small>Taxas</small><strong>{eficiencia.taxasPagamento.percentual.toLocaleString('pt-BR')}%</strong><span>{dinheiro(eficiencia.taxasPagamento.valor)}</span><p>Meios de pagamento</p></article>
            <article><small>Custos da venda</small><strong>{eficiencia.custosDaVenda.percentual.toLocaleString('pt-BR')}%</strong><span>{dinheiro(eficiencia.custosDaVenda.valor)}</span><p>Frete pago e outros custos</p></article>
            <article><small>Gastos operacionais</small><strong>{eficiencia.despesasOperacionais.percentual.toLocaleString('pt-BR')}%</strong><span>{dinheiro(eficiencia.despesasOperacionais.valor)}</span><p>Despesas cadastradas no mês</p></article>
          </div>
          <div className="relatorio-resultado-linha"><span>Margem operacional</span><strong className={eficiencia.lucroOperacional.valor < 0 ? 'negativo' : ''}>{eficiencia.lucroOperacional.percentual.toLocaleString('pt-BR')}% · {dinheiro(eficiencia.lucroOperacional.valor)}</strong></div>
          <p className="dica">O resultado considera somente os custos cadastrados. Impostos e juros ainda não informados não entram neste valor.</p>
        </section>
      )}

      {(dados?.giro || dados?.recebimentos) && (
        <section className="relatorio-operacao" style={{ marginTop: 20 }}>
          {dados.giro && <article className="cartao">
            <span className="relatorio-operacao-icone"><Icone nome="caixa" /></span>
            <div><small>Ritmo do estoque</small><h2>{dados.giro.coberturaEstoqueDias == null ? 'Sem ritmo calculado' : `${dados.giro.coberturaEstoqueDias.toLocaleString('pt-BR')} dias de cobertura`}</h2><p>{dados.giro.mediaVendidaPorDia.toLocaleString('pt-BR')} un./dia · {plural(dados.giro.produtosSemGiro, 'produto sem giro', 'produtos sem giro')}</p></div>
            <details><summary>Como é calculado?</summary><p>{dados.giro.metodologia}</p></details>
          </article>}
          {dados.recebimentos && <article className="cartao">
            <span className="relatorio-operacao-icone"><Icone nome="dinheiro" /></span>
            <div><small>Prazo de recebimento</small><h2>{dados.recebimentos.prazoMedioDias == null ? 'Sem prazo calculado' : `${dados.recebimentos.prazoMedioDias.toLocaleString('pt-BR')} dias em média`}</h2><p>{dinheiro(dados.recebimentos.valorPendente)} pendente · {plural(dados.recebimentos.vendasComPendencia, 'venda pendente', 'vendas pendentes')}</p></div>
            <details><summary>Como é calculado?</summary><p>{dados.recebimentos.metodologia}</p></details>
          </article>}
        </section>
      )}

      {dados?.porDia?.length > 0 && (
        <section className="cartao balanco" style={{ marginTop: 20 }}>
          <div className="relatorio-secao-titulo"><div><h2>Ritmo diário</h2><p>Lucro líquido em cada dia do período</p></div></div>
          <EvolucaoDiaria dias={dados.porDia} />
        </section>
      )}

      {/* Estoque investido + produtos sem giro (retrato atual, independente do mês) */}
      {estatisticas && (
        <section className="cartao balanco" style={{ marginTop: 20 }}>
          <div className="balanco-titulo" style={{ textAlign: 'left', marginBottom: 12 }}>
            <h2>Estoque e oportunidades</h2>
            <small>Quanto está parado em estoque e o que não gira.</small>
          </div>

          <div className="numero-destaque" style={{ background: 'var(--cor-superficie-2)' }}>
            <small>Investido em estoque (custo dos produtos parados)</small>
            <strong>{dinheiro(investido)}</strong>
          </div>

          <div className="balanco-secao">
            <h3>Produtos sem giro</h3>
            {semGiro.length === 0 ? (
              <p className="texto-suave">Nenhum produto parado. Tudo girando! 🎉</p>
            ) : (
              <div className="lista-ranking">
                {semGiro.map((p) => (
                  <div className="item-ranking" key={p.id}>
                    <div className="info-ranking">
                      <strong>{p.nome}</strong>
                      <small>{p.rotuloGiro} · {plural(p.quantidadeEstoque, 'unidade parada', 'unidades paradas')}</small>
                    </div>
                    {p.custoInvestido != null && <span className="valor-ranking">{dinheiro(p.custoInvestido)}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Evolução dos últimos meses (não depende do mês escolhido) */}
      {barrasEvolucao.length > 0 && (
        <section className="cartao balanco" style={{ marginTop: 20 }}>
          <div className="balanco-titulo" style={{ textAlign: 'left', marginBottom: 12 }}>
            <h2>Evolução dos últimos meses</h2>
            <small>Lucro líquido por mês — veja se o negócio está crescendo.</small>
          </div>
          <Barras itens={barrasEvolucao} campo="lucroLiquido" cor="var(--cor-primaria)" />
        </section>
      )}
    </>
  );
}
