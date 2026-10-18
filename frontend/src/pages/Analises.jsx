import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, lerErro, dinheiro, urlImagem } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';
import AjudaInfo from '../components/AjudaInfo.jsx';
import { inicioDoMes, fimDoMes, mesAtual, moverMes, ehFuturo, rotuloMes } from '../utils/datas.js';
import { plural } from '../utils/texto.js';
import { MARCOS_INDICACAO } from '../utils/marcos.js';

const pct = (valor, total) => (total > 0 ? Math.max(0, (valor / total) * 100) : 0);

function Indicador({ icone, rotulo, valor, detalhe, tom = '', para }) {
  const conteudo = (
    <>
      <div className="dash-indicador-topo">
        <small>{rotulo}</small>
        <span><Icone nome={icone} /></span>
      </div>
      <strong>{valor}</strong>
      {detalhe && <p>{detalhe}</p>}
      {para && <i className="dash-indicador-seta" aria-hidden="true"><Icone nome="direita" /></i>}
    </>
  );
  const classe = `cartao dash-indicador ${tom} ${para ? 'clicavel' : ''}`;
  return para
    ? <Link className={classe} to={para} aria-label={`Abrir detalhes de ${rotulo.toLocaleLowerCase('pt-BR')}`}>{conteudo}</Link>
    : <article className={classe}>{conteudo}</article>;
}

function IndicadorEficiencia({ rotulo, indicador, explicacao, oculto, tom = '' }) {
  const percentual = Number(indicador?.percentual || 0);
  return (
    <article className={`dash-eficiencia-item ${tom}`}>
      <small className="titulo-com-ajuda">{rotulo} <AjudaInfo titulo={rotulo}>{explicacao}</AjudaInfo></small>
      <strong>{oculto ? '•••%' : `${percentual.toLocaleString('pt-BR')}%`}</strong>
      <span>{oculto ? 'R$ ••••••' : dinheiro(indicador?.valor || 0)}</span>
    </article>
  );
}

function Variacao({ valor }) {
  if (valor === undefined || valor === null) return null;
  const positiva = valor >= 0;
  return (
    <span className={`dash-variacao ${positiva ? 'positiva' : 'negativa'}`}>
      <Icone nome={positiva ? 'subiu' : 'caiu'} /> {Math.abs(valor).toLocaleString('pt-BR')}% vs. mês anterior
    </span>
  );
}

function PulsoDoMes({ dias = [], oculto }) {
  const valores = dias.map((dia) => Number(dia.lucro) || 0);
  const maior = Math.max(...valores, 1);
  const menor = Math.min(...valores, 0);
  const amplitude = Math.max(1, maior - menor);
  const pontos = valores.map((valor, indice) => {
    const x = valores.length <= 1 ? 0 : (indice / (valores.length - 1)) * 100;
    const y = 38 - ((valor - menor) / amplitude) * 32;
    return `${x},${y}`;
  }).join(' ');

  return (
    <div className={`dash-pulso ${oculto ? 'oculto' : ''}`} aria-label="Evolução do lucro no mês">
      <div className="dash-pulso-legenda"><span>Ritmo do mês</span><small>lucro por dia</small></div>
      <svg viewBox="0 0 100 42" preserveAspectRatio="none" role="img">
        <defs>
          <linearGradient id="pulsoArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity=".28" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`M ${pontos || '0,38 100,38'} L 100,42 L 0,42 Z`} fill="url(#pulsoArea)" />
        <polyline points={pontos || '0,38 100,38'} fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

export default function Analises() {
  const { usuario } = useAuth();
  const [dados, setDados] = useState(null);
  const [relatorio, setRelatorio] = useState(null);
  const [balanco, setBalanco] = useState(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [periodo, setPeriodo] = useState(mesAtual);
  const [valoresOcultos, setValoresOcultos] = useState(false);

  useEffect(() => {
    let ativo = true;
    const { ano, mes } = periodo;
    const inicio = inicioDoMes(ano, mes).toISOString();
    const fim = fimDoMes(ano, mes).toISOString();
    const inicioSemana = new Date(Date.now() - 7 * 86400000).toISOString();
    setCarregando(true);
    setErro('');
    setDados(null);
    setRelatorio(null);
    setBalanco(null);
    Promise.all([
      api.get('/estatisticas', { params: { inicioMes: inicio, fimMes: fim, inicioSemana } }),
      api.get('/vendas/relatorio', { params: { inicio, fim } }),
      api.get('/vendas/balanco', { params: { inicio, fim } }),
    ])
      .then(([estatisticas, relatorioMensal, balancoMensal]) => {
        if (!ativo) return;
        setDados(estatisticas.data);
        setRelatorio(relatorioMensal.data);
        setBalanco(balancoMensal.data);
      })
      .catch((e) => { if (ativo) setErro(lerErro(e)); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [recarga, periodo]);

  useEffect(() => {
    const atualizar = () => setRecarga((n) => n + 1);
    window.addEventListener('vendas-alteradas', atualizar);
    return () => window.removeEventListener('vendas-alteradas', atualizar);
  }, []);

  const metricas = useMemo(() => {
    const r = relatorio?.resumo || {};
    const margem = r.faturamento > 0 ? (r.lucroBruto / r.faturamento) * 100 : 0;
    return {
      ...r,
      margem,
      ticket: r.numeroVendas > 0 ? r.faturamento / r.numeroVendas : 0,
    };
  }, [relatorio]);

  if (erro) return (
    <div className="inicio-erro cartao">
      <span><Icone nome="alerta" /></span>
      <h1>Não foi possível carregar as análises</h1>
      <p>{erro}</p>
      <button className="btn btn-primario" onClick={() => setRecarga((n) => n + 1)}><Icone nome="recarregar" /> Tentar novamente</button>
    </div>
  );
  if (carregando || !dados || !relatorio || !balanco) return <Carregando texto="Montando seu dashboard..." />;

  const { resumo, estoqueBaixo, maisLucrativos, meta, semana, produtosParados = [] } = dados;
  const fimTeste = usuario?.plano?.fimTeste ? new Date(usuario.plano.fimTeste) : null;
  const diasRestantes = fimTeste ? Math.ceil((fimTeste - new Date()) / 86400000) : null;
  const progressoMeta = meta?.percentual ?? 0;
  const topProdutos = maisLucrativos.filter((produto) => produto.lucro > 0);
  const proximoPeriodo = moverMes(periodo, 1);
  const valorFinanceiro = (valor) => (valoresOcultos ? 'R$ ••••••' : dinheiro(valor));
  const composicaoLucro = balanco.resumo?.composicaoLucro || {};
  const margemProdutos = composicaoLucro.margemProdutos ?? metricas.lucroBruto ?? 0;
  const lucroProdutos = composicaoLucro.lucroProdutos ?? margemProdutos;
  const custosAdicionaisVenda = lucroProdutos - (balanco.resumo?.lucro || 0);

  return (
    <>
      <header className="dash-cabecalho">
        <h1>Análises</h1>
        <div className="dash-cabecalho-acoes">
          <button
            className={`btn btn-secundario dash-privacidade ${valoresOcultos ? 'ativo' : ''}`}
            onClick={() => setValoresOcultos((oculto) => !oculto)}
            aria-label={valoresOcultos ? 'Mostrar valores' : 'Ocultar valores'}
            title={valoresOcultos ? 'Mostrar valores' : 'Ocultar valores'}
          >
            <Icone nome={valoresOcultos ? 'olho_fechado' : 'olho'} />
          </button>
          <Link to="/vendas?nova=1" className="btn btn-primario"><Icone nome="mais" /> Nova venda</Link>
        </div>
      </header>

      {usuario?.plano?.tipo === 'teste' && diasRestantes !== null && diasRestantes <= 7 && (
        <Aviso tipo="alerta">
          <Icone nome="alerta" />
          <span>Seu teste termina em {plural(diasRestantes, 'dia', 'dias')}. Indicando {MARCOS_INDICACAO[0].indicados} pessoas você ganha {MARCOS_INDICACAO[0].rotulo}.</span>
        </Aviso>
      )}

      <div className="dash-periodo">
        <button onClick={() => setPeriodo(moverMes(periodo, -1))} aria-label="Mês anterior"><Icone nome="esquerda" /></button>
        <div><small>Período do dashboard</small><strong>{rotuloMes(periodo.ano, periodo.mes)}</strong></div>
        <button onClick={() => setPeriodo(proximoPeriodo)} disabled={ehFuturo(proximoPeriodo)} aria-label="Próximo mês"><Icone nome="direita" /></button>
      </div>

      <section className="dash-hero">
        <div className="dash-hero-conteudo">
          <div className="dash-hero-topo">
          <div>
            <span className="dash-sinal"><i /> Visão do negócio</span>
            <small>Lucro líquido em {rotuloMes(periodo.ano, periodo.mes)}</small>
            <strong className={metricas.lucroLiquido < 0 ? 'negativo' : ''}>{valorFinanceiro(metricas.lucroLiquido)}</strong>
            <p>{plural(metricas.numeroVendas, 'venda registrada', 'vendas registradas')} neste mês</p>
            {(composicaoLucro.desconto > 0 || composicaoLucro.acrescimo > 0 || Math.abs(custosAdicionaisVenda) >= 0.01) && <AjudaInfo titulo="Como este lucro foi formado" className="inicio">
              Margem pelo preço cadastrado: {valorFinanceiro(margemProdutos)}.
              {composicaoLucro.desconto > 0 && <> Descontos: {valorFinanceiro(composicaoLucro.desconto)}.</>}
              {composicaoLucro.acrescimo > 0 && <> Acréscimos: {valorFinanceiro(composicaoLucro.acrescimo)}.</>}
              {Math.abs(custosAdicionaisVenda) >= 0.01 && <> Taxas, frete e outros custos: {valorFinanceiro(custosAdicionaisVenda)}.</>}
            </AjudaInfo>}
            <Variacao valor={balanco.mesAnterior?.variacaoLucro} />
          </div>
          </div>
          <PulsoDoMes dias={balanco.porDia} oculto={valoresOcultos} />
        </div>

        {meta?.alvo > 0 ? (
          <div className="dash-meta">
            <div><span>Meta mensal</span><strong>{Math.min(999, progressoMeta)}%</strong></div>
            <div className="dash-meta-trilho"><span style={{ width: `${Math.min(100, progressoMeta)}%` }} /></div>
            <small>{progressoMeta >= 100 ? 'Meta alcançada — excelente trabalho!' : `Faltam ${valorFinanceiro(Math.max(0, meta.alvo - meta.lucroMes))} para sua meta`}</small>
          </div>
        ) : (
          <Link className="dash-definir-meta" to="/perfil"><Icone nome="mais" /> Definir uma meta mensal</Link>
        )}

        <div className="dash-semana">
          <span><small>Últimos 7 dias</small><strong>{valorFinanceiro(semana?.lucro || 0)}</strong></span>
          <span><small>Vendas</small><strong>{semana?.vendas || 0}</strong></span>
          <span><small>Itens</small><strong>{semana?.unidades || 0}</strong></span>
        </div>
      </section>

      <section className="dash-indicadores">
        <Indicador icone="dinheiro" rotulo="Faturamento" valor={valorFinanceiro(metricas.faturamento)} detalhe={valoresOcultos ? 'Valores ocultos' : `${balanco.mesAnterior?.variacaoFaturamento ?? 0}% vs. mês anterior`} tom="azul" para="/relatorios" />
        <Indicador icone="carrinho" rotulo="Vendas" valor={metricas.numeroVendas} detalhe="Transações" para="/vendas" />
        <Indicador icone="etiqueta" rotulo="Ticket médio" valor={valorFinanceiro(metricas.ticket)} detalhe="Por venda" para="/vendas" />
        <Indicador icone="grafico" rotulo="Margem bruta" valor={`${metricas.margem.toFixed(1)}%`} detalhe="Antes dos gastos" tom="verde" para="/relatorios" />
        <Indicador icone="caixa" rotulo="Produtos" valor={resumo.totalProdutos} detalhe={`${resumo.unidadesEmEstoque} itens em estoque`} para="/produtos" />
        <Indicador icone="subiu" rotulo="Lucro potencial" valor={valorFinanceiro(resumo.lucroPotencial)} detalhe="Se vender o estoque" tom="verde" para="/produtos" />
      </section>

      {relatorio.eficiencia && (
        <section className="cartao dash-eficiencia">
          <div className="dash-secao-titulo">
            <div className="titulo-com-ajuda"><h2>Saúde do negócio</h2><AjudaInfo titulo="Saúde do negócio">Mostra quanto da receita permanece depois de cada grupo de custos.</AjudaInfo></div>
            <span className="dash-eficiencia-selo"><Icone nome="grafico" /> Eficiência</span>
          </div>
          <div className="dash-eficiencia-grade">
            <IndicadorEficiencia rotulo="Margem bruta" indicador={relatorio.eficiencia.lucroBruto} oculto={valoresOcultos} tom="verde" explicacao="Receita menos o custo dos produtos vendidos. Mostra a força da sua precificação antes das demais despesas." />
            <IndicadorEficiencia rotulo="Após taxas" indicador={relatorio.eficiencia.lucroAposTaxas} oculto={valoresOcultos} explicacao="O que sobra da margem bruta depois das taxas das formas de pagamento." />
            <IndicadorEficiencia rotulo="Margem operacional" indicador={relatorio.eficiencia.lucroOperacional} oculto={valoresOcultos} tom={relatorio.eficiencia.lucroOperacional.valor < 0 ? 'negativo' : ''} explicacao="Resultado após produtos, taxas, fretes, outros custos da venda e gastos operacionais cadastrados." />
            <IndicadorEficiencia rotulo="CMV sobre a receita" indicador={relatorio.eficiencia.cmv} oculto={valoresOcultos} tom="custo" explicacao="Percentual da receita consumido pelo custo das mercadorias vendidas. Quanto menor, mais espaço existe para cobrir despesas e gerar lucro." />
          </div>
          <div className="dash-eficiencia-custos">
            <span><i /> Taxas <strong>{valoresOcultos ? '•••%' : `${relatorio.eficiencia.taxasPagamento.percentual.toLocaleString('pt-BR')}%`}</strong></span>
            <span><i /> Custos da venda <strong>{valoresOcultos ? '•••%' : `${relatorio.eficiencia.custosDaVenda.percentual.toLocaleString('pt-BR')}%`}</strong></span>
            <span><i /> Gastos operacionais <strong>{valoresOcultos ? '•••%' : `${relatorio.eficiencia.despesasOperacionais.percentual.toLocaleString('pt-BR')}%`}</strong></span>
          </div>
          <div className="linha-resumo-com-ajuda"><span>Valores baseados nos dados cadastrados</span><AjudaInfo titulo="Limites do cálculo">Impostos e juros que não foram cadastrados não entram no lucro líquido exibido.</AjudaInfo></div>
        </section>
      )}

      <nav className="dash-atalhos" aria-label="Atalhos">
        <div className="dash-atalhos-titulo"><small>Central rápida</small><strong>O que você quer fazer?</strong></div>
        <Link to="/vendas"><span><Icone nome="carrinho" /></span><strong>Vendas</strong><small>Histórico</small></Link>
        <Link to="/produtos"><span><Icone nome="caixa" /></span><strong>Produtos</strong><small>Estoque</small></Link>
        <Link to={`/catalogo/${usuario?.slug}`} target="_blank"><span><Icone nome="loja" /></span><strong>Catálogo</strong><small>Visualizar</small></Link>
        <Link to="/relatorios"><span><Icone nome="grafico" /></span><strong>Relatórios</strong><small>Analisar</small></Link>
      </nav>

      <details className="cartao dash-analise" open>
        <summary>
          <span className="dash-analise-icone"><Icone nome="grafico" /></span>
          <span><strong>Análise do negócio</strong><small>Composição do lucro, canais e produtos</small></span>
          <Icone nome="direita" className="dash-summary-seta" />
        </summary>
        <div className="dash-analise-corpo">
          <section className="dash-composicao dash-fluxo">
            <div className="dash-secao-titulo">
              <div><h2>Composição do faturamento</h2><p>Como o dinheiro do mês foi distribuído</p></div>
              <span>{metricas.margem.toFixed(1)}% margem</span>
            </div>
            <div className="dash-composicao-lista">
              <div><i className="entrada"><Icone nome="dinheiro" /></i><span>Entrou em vendas</span><strong>{valorFinanceiro(metricas.faturamento)}</strong></div>
              <b>−</b>
              <div><i className="custo"><Icone nome="caixa" /></i><span>Custo dos produtos</span><strong>{valorFinanceiro(metricas.custo)}</strong></div>
              <b>−</b>
              <div><i className="custo"><Icone nome="dinheiro" /></i><span>Taxas de pagamento</span><strong>{valorFinanceiro(relatorio.eficiencia?.taxasPagamento?.valor || 0)}</strong></div>
              <b>−</b>
              <div><i className="custo"><Icone nome="gasto" /></i><span>Frete e outros custos da venda</span><strong>{valorFinanceiro(relatorio.eficiencia?.custosDaVenda?.valor || 0)}</strong></div>
              <b>−</b>
              <div><i className="gastos"><Icone nome="gasto" /></i><span>Gastos do negócio</span><strong>{valorFinanceiro(metricas.gastos)}</strong></div>
              <b>=</b>
              <div className="resultado"><i className="lucro"><Icone nome="subiu" /></i><span>Sobrou para você</span><strong>{valorFinanceiro(metricas.lucroLiquido)}</strong></div>
            </div>
          </section>

          <section className="dash-canais">
            <div className="dash-secao-titulo"><div><h2>Vendas por canal</h2><p>De onde vem seu faturamento</p></div></div>
            {relatorio.porCanal.length === 0 ? <p className="texto-suave">Nenhuma venda neste mês.</p> : (
              <div className="dash-barras">
                {relatorio.porCanal.slice(0, 5).map((canal) => (
                  <div key={canal.rotulo}>
                    <p><span>{canal.rotulo}<small>{plural(canal.vendas, 'venda', 'vendas')}</small></span><strong>{valorFinanceiro(canal.faturamento)}</strong></p>
                    <div><span style={{ width: `${pct(canal.faturamento, metricas.faturamento)}%` }} /></div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {topProdutos.length > 0 && (
            <section className="dash-top-produtos">
              <div className="dash-secao-titulo"><div><h2>Produtos mais lucrativos</h2><p>Resultado acumulado</p></div></div>
              <div className="lista-ranking">
                {topProdutos.map((produto, indice) => (
                  <div className="item-ranking" key={produto.id}>
                    <span className="posicao">{indice + 1}</span>
                    {produto.fotoUrl ? <img src={urlImagem(produto.fotoUrl)} alt="" /> : <div className="sem-foto-mini"><Icone nome="camera" /></div>}
                    <div className="info-ranking"><strong>{produto.nome}</strong><small>{plural(produto.quantidadeVendida, 'item vendido', 'itens vendidos')}</small></div>
                    <span className="valor-ranking">{valorFinanceiro(produto.lucro)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </details>

      <section className="dash-alertas-grid">
        <article className="cartao dash-alerta-card">
          <header><span><Icone nome="alerta" /></span><div><h2>Estoque baixo</h2><p>Produtos que precisam de atenção</p></div>{estoqueBaixo.length > 0 && <b>{estoqueBaixo.length}</b>}</header>
          {estoqueBaixo.length === 0 ? <p className="dash-tudo-certo"><Icone nome="certo" /> Estoque em dia</p> : (
            <ul>{estoqueBaixo.slice(0, 5).map((produto) => <li key={produto.id}><span>{produto.nome}</span><strong>{produto.quantidadeEstoque === 0 ? 'Esgotado' : `${produto.quantidadeEstoque} restantes`}</strong></li>)}</ul>
          )}
        </article>

        <article className="cartao dash-alerta-card">
          <header><span><Icone nome="calendario" /></span><div><h2>Produtos parados</h2><p>Sem vendas há {dados.diasProdutoParado}+ dias</p></div>{produtosParados.length > 0 && <b>{produtosParados.length}</b>}</header>
          {produtosParados.length === 0 ? <p className="dash-tudo-certo"><Icone nome="certo" /> Nenhum produto parado</p> : (
            <ul>{produtosParados.slice(0, 5).map((produto) => <li key={produto.id}><span>{produto.nome}</span><strong>{produto.nuncaVendido ? 'Nunca vendido' : `${produto.diasSemVender} dias`}</strong></li>)}</ul>
          )}
        </article>
      </section>

      <Link to="/vendas?nova=1" className="dash-fab" aria-label="Registrar nova venda" title="Nova venda"><Icone nome="mais" /></Link>
    </>
  );
}
