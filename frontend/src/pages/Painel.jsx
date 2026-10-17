import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, dinheiro, lerErro, urlImagem } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { copiarTexto } from '../components/CompartilharCatalogo.jsx';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';
import { dataHora, inicioDoMes, fimDoMes, mesAtual, rotuloMes } from '../utils/datas.js';
import { plural } from '../utils/texto.js';

const inicioHoje = () => {
  const data = new Date();
  data.setHours(0, 0, 0, 0);
  return data;
};

const fimHoje = () => {
  const data = inicioHoje();
  data.setDate(data.getDate() + 1);
  return data;
};

const saudacaoAtual = () => {
  const hora = new Date().getHours();
  if (hora < 12) return 'Bom dia';
  if (hora < 18) return 'Boa tarde';
  return 'Boa noite';
};

export default function Painel() {
  const { usuario } = useAuth();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState('');
  const [copiado, setCopiado] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const periodo = mesAtual();
      const { data } = await api.get('/inicio', {
        params: {
          inicioHoje: inicioHoje().toISOString(),
          fimHoje: fimHoje().toISOString(),
          inicioMes: inicioDoMes(periodo.ano, periodo.mes).toISOString(),
          fimMes: fimDoMes(periodo.ano, periodo.mes).toISOString(),
        },
      });
      setDados(data);
    } catch (e) {
      setErro(lerErro(e));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const encontrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    if (!termo || !dados) return [];
    return dados.produtos.filter((produto) => produto.nome.toLocaleLowerCase('pt-BR').includes(termo)).slice(0, 4);
  }, [busca, dados]);

  if (carregando && !dados) return <Carregando texto="Preparando seu dia..." />;
  if (erro && !dados) return (
    <div className="inicio-erro cartao">
      <span><Icone nome="alerta" /></span>
      <h1>Não foi possível preparar sua página inicial</h1>
      <p>{erro}</p>
      <button className="btn btn-primario" onClick={carregar}><Icone nome="recarregar" /> Tentar novamente</button>
    </div>
  );

  const { primeirosPassos, resumoHoje, catalogo, produtos, atencao, vendasRecentes, orcamentosAprovados = [] } = dados;
  const resumoMes = dados.resumoMes || resumoHoje;
  const periodoAtual = mesAtual();
  const estoqueBaixo = atencao.estoqueBaixo || 0;
  const produtosParados = atencao.produtosParados || 0;
  const semFoto = atencao.semFoto || 0;
  const pedidosNovos = atencao.pedidosNovos || 0;
  const receberAtrasado = atencao.receberAtrasado || 0;
  const pagarAtrasado = atencao.pagarAtrasado || 0;
  const totalOrcamentosAprovados = atencao.orcamentosAprovados || 0;
  const pendencias = estoqueBaixo + produtosParados + semFoto + pedidosNovos + totalOrcamentosAprovados + (receberAtrasado > 0 ? 1 : 0) + (pagarAtrasado > 0 ? 1 : 0);
  const linkCatalogo = `${window.location.origin}/catalogo/${usuario?.slug}`;
  const nomeLoja = usuario?.loja?.nome || usuario?.nome || 'minha loja';
  const etapasInicio = [
    { pronta: primeirosPassos?.produto?.concluido ?? produtos.length > 0, icone: 'caixa', titulo: 'Cadastre um produto', texto: 'Inclua foto, preço e quantidade para começar.', para: '/produtos?novo=1', acao: 'Cadastrar' },
    { pronta: primeirosPassos?.venda?.concluido ?? vendasRecentes.length > 0, icone: 'carrinho', titulo: 'Registre a primeira venda', texto: 'O Stokais atualiza estoque e lucro automaticamente.', para: '/vendas?nova=1', acao: 'Registrar' },
    { pronta: primeirosPassos?.catalogo?.concluido ?? Boolean(usuario?.catalogoAtivo && produtos.some((produto) => produto.quantidadeEstoque > 0)), icone: 'loja', titulo: 'Publique seu catálogo', texto: 'Deixe produtos visíveis e compartilhe sua loja.', para: '/catalogos', acao: 'Configurar' },
  ];
  const etapasConcluidas = primeirosPassos?.concluidos ?? etapasInicio.filter((etapa) => etapa.pronta).length;
  const inicioConcluido = etapasConcluidas === etapasInicio.length;

  const compartilharCatalogo = async () => {
    const linkAtualizado = `${linkCatalogo}?preview=${Date.now().toString(36)}`;
    const mensagemAtualizada = `Confira os produtos da ${nomeLoja}:\n${linkAtualizado}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Catálogo da ${nomeLoja}`, text: mensagemAtualizada, url: linkAtualizado });
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    if (await copiarTexto(linkAtualizado)) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2200);
    }
  };

  return (
    <>
      {erro && <Aviso tipo="erro">{erro} <button className="btn btn-fantasma btn-pequeno" onClick={carregar}>Tentar novamente</button></Aviso>}
      <header className="inicio-cabecalho">
        <div>
          <h1>{saudacaoAtual()}, {usuario?.nome?.split(' ')[0]}</h1>
        </div>
      </header>

      <Link to="/analises" className="inicio-faturamento-destaque" aria-label="Abrir análises do faturamento mensal">
        <div className="inicio-faturamento-topo">
          <span><Icone nome="grafico" /> Visão financeira</span>
          <small>{rotuloMes(periodoAtual.ano, periodoAtual.mes)}</small>
        </div>
        <div className="inicio-faturamento-principal">
          <small>Faturamento do mês</small>
          <strong>{dinheiro(resumoMes.faturamento)}</strong>
        </div>
        <div className="inicio-faturamento-rodape">
          <span><small>Faturamento hoje</small><strong>{dinheiro(resumoHoje.faturamento)}</strong></span>
          <span><small>Vendas no mês</small><strong>{resumoMes.numeroVendas}</strong></span>
          <i><span>Ver análises</span><Icone nome="direita" /></i>
        </div>
      </Link>

      <div className="inicio-cabecalho-acoes inicio-acoes-topo">
        <Link to="/produtos?novo=1" className="btn btn-secundario inicio-novo-produto"><Icone nome="caixa" /> Novo produto</Link>
        <Link to="/vendas?nova=1" className="btn btn-primario inicio-nova-venda"><Icone nome="mais" /> Nova venda</Link>
      </div>

      {!inicioConcluido && (
        <section className="inicio-guia">
          <div className="inicio-guia-topo"><div><small>Comece por aqui</small><h2>Deixe sua operação pronta</h2></div><strong>{etapasConcluidas}/{etapasInicio.length}</strong></div>
          <p>Três passos rápidos para transformar seus produtos em vendas organizadas.</p>
          <div className="inicio-guia-etapas">
            {etapasInicio.map((etapa, indice) => <div key={etapa.titulo} className={etapa.pronta ? 'concluida' : ''}>
              <span>{etapa.pronta ? <Icone nome="certo" /> : indice + 1}</span>
              <div><strong>{etapa.titulo}</strong><small>{etapa.texto}</small></div>
              {!etapa.pronta && <Link to={etapa.para}>{etapa.acao} <Icone nome="direita" /></Link>}
            </div>)}
          </div>
        </section>
      )}

      <section className="inicio-comando">
        <Link to="/vendas?nova=1" className="inicio-vender">
          <span><Icone nome="carrinho" /></span>
          <div><small>Ação principal</small><strong>Registrar uma venda</strong><p>Venda rápida com baixa automática no estoque</p></div>
          <Icone nome="direita" />
        </Link>

        <div className="inicio-busca">
          <Icone nome="busca" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar um produto..." />
          {busca && <button onClick={() => setBusca('')} aria-label="Limpar busca"><Icone nome="fechar" /></button>}
          {busca && (
            <div className="inicio-busca-resultados">
              {encontrados.length === 0 ? <p>Nenhum produto encontrado.</p> : encontrados.map((produto) => (
                <Link to={`/produtos?busca=${encodeURIComponent(produto.nome)}`} key={produto._id}>
                  {produto.fotoUrl ? <img src={urlImagem(produto.fotoUrl)} alt="" /> : <span><Icone nome="caixa" /></span>}
                  <div><strong>{produto.nome}</strong><small>{plural(produto.quantidadeEstoque, 'unidade disponível', 'unidades disponíveis')}</small></div>
                  <Icone nome="direita" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="inicio-hoje">
        <div className="inicio-secao-titulo"><div><small>Agora</small><h2>Resumo de hoje</h2></div><Link to="/analises">Ver análises <Icone nome="direita" /></Link></div>
        <div className="inicio-resumo-grade">
          <Link className="inicio-resumo-card" to="/analises" aria-label="Abrir análises de lucro"><span><Icone nome="subiu" /></span><small>Lucro após custos</small><strong>{dinheiro(resumoHoje.lucro)}</strong></Link>
          <Link className="inicio-resumo-card" to="/vendas" aria-label="Abrir histórico de vendas"><span><Icone nome="carrinho" /></span><small>Vendas</small><strong>{resumoHoje.numeroVendas}</strong></Link>
          <Link className="inicio-resumo-card" to="/vendas" aria-label="Abrir itens vendidos"><span><Icone nome="caixa" /></span><small>Itens vendidos</small><strong>{resumoHoje.unidades}</strong></Link>
        </div>
      </section>

      <section className={`inicio-catalogo ${usuario?.catalogoAtivo ? '' : 'inativo'}`}>
        <div className="inicio-catalogo-visual">
          <span className="inicio-catalogo-marca"><Icone nome="loja" /></span>
          <div className="inicio-catalogo-pontos"><i /><i /><i /></div>
          <strong>{nomeLoja}</strong>
          <p>Seu catálogo pronto para chegar aos clientes.</p>
          <div className="inicio-catalogo-produtos">
            {produtos.filter((produto) => produto.fotoUrl).slice(0, 3).map((produto) => <img key={produto._id} src={urlImagem(produto.fotoUrl)} alt="" />)}
          </div>
        </div>
        <div className="inicio-catalogo-info">
          <span className="inicio-status"><i /> {usuario?.catalogoAtivo ? 'Catálogo publicado' : 'Catálogo desativado'}</span>
          <h2>Seu catálogo, sempre à mão</h2>
          <p>{usuario?.catalogoAtivo
            ? `${plural(produtos.filter((produto) => produto.quantidadeEstoque > 0).length, 'produto disponível', 'produtos disponíveis')} e ${catalogo.visitas30} visitas nos últimos 30 dias.`
            : 'Ative sua loja para começar a compartilhar seus produtos.'}</p>
          <div className="inicio-catalogo-acoes">
            {usuario?.catalogoAtivo ? (
              <>
                <button className="btn btn-primario" onClick={compartilharCatalogo}><Icone nome={copiado ? 'certo' : 'compartilhar'} /> {copiado ? 'Link copiado' : 'Compartilhar catálogo'}</button>
                <a className="btn btn-secundario" href={linkCatalogo} target="_blank" rel="noreferrer"><Icone nome="olho" /> Ver catálogo</a>
              </>
            ) : <Link className="btn btn-primario" to="/catalogos"><Icone nome="ajustes" /> Configurar catálogo</Link>}
          </div>
        </div>
      </section>

      <section className="inicio-duas-colunas">
        <article className="cartao inicio-atencao">
          <div className="inicio-secao-titulo"><div><small>Prioridades</small><h2>Precisa da sua atenção</h2></div>{pendencias > 0 && <b>{pendencias}</b>}</div>
          <div className="inicio-pendencias">
            {orcamentosAprovados.map((orcamento) => <Link key={orcamento._id} to={`/servicos?aba=orcamentos&orcamento=${orcamento._id}`}><span className="sucesso"><Icone nome="certo" /></span><div><strong>Orçamento #{orcamento.numero} aprovado</strong><small>{orcamento.nomeCliente} · {dinheiro(orcamento.total)} — crie a ordem de serviço</small></div><Icone nome="direita" /></Link>)}
            {totalOrcamentosAprovados > orcamentosAprovados.length && <Link to="/servicos?aba=orcamentos"><span className="sucesso"><Icone nome="certo" /></span><div><strong>Mais {totalOrcamentosAprovados - orcamentosAprovados.length} orçamento(s) aprovado(s)</strong><small>Veja todas as respostas dos clientes</small></div><Icone nome="direita" /></Link>}
            {receberAtrasado > 0 && <Link to="/financeiro"><span className="alerta"><Icone nome="dinheiro" /></span><div><strong>{dinheiro(receberAtrasado)} para receber em atraso</strong><small>Confira quem precisa ser cobrado hoje</small></div><Icone nome="direita" /></Link>}
            {pagarAtrasado > 0 && <Link to="/financeiro"><span className="alerta"><Icone nome="gasto" /></span><div><strong>{dinheiro(pagarAtrasado)} para pagar em atraso</strong><small>Evite deixar compras pendentes acumularem</small></div><Icone nome="direita" /></Link>}
            {pedidosNovos > 0 && <Link to="/pedidos"><span className="alerta"><Icone nome="documento" /></span><div><strong>{plural(pedidosNovos, 'novo pedido no catálogo', 'novos pedidos no catálogo')}</strong><small>Confirme e transforme em venda</small></div><Icone nome="direita" /></Link>}
            <Link to="/produtos"><span className="alerta"><Icone nome="alerta" /></span><div><strong>{plural(estoqueBaixo, 'produto com estoque baixo', 'produtos com estoque baixo')}</strong><small>{estoqueBaixo ? 'Confira antes que acabem' : 'Estoque em dia'}</small></div><Icone nome="direita" /></Link>
            <Link to="/produtos"><span className="tempo"><Icone nome="calendario" /></span><div><strong>{plural(produtosParados, 'produto parado', 'produtos parados')}</strong><small>{produtosParados ? 'Talvez seja hora de divulgar' : 'Todos estão girando'}</small></div><Icone nome="direita" /></Link>
            <Link to="/produtos"><span className="foto"><Icone nome="camera" /></span><div><strong>{plural(semFoto, 'produto sem foto', 'produtos sem foto')}</strong><small>{semFoto ? 'Fotos deixam o catálogo mais atrativo' : 'Catálogo completo'}</small></div><Icone nome="direita" /></Link>
          </div>
        </article>

        <article className="cartao inicio-movimentos">
          <div className="inicio-secao-titulo"><div><small>Atividade</small><h2>Últimas vendas</h2></div><Link to="/vendas">Ver todas</Link></div>
          {vendasRecentes.length === 0 ? <div className="inicio-sem-movimento"><Icone nome="carrinho" /><p>As vendas registradas aparecerão aqui.</p></div> : (
            <div className="inicio-movimentos-lista">{vendasRecentes.map((venda) => (
              <div key={venda._id}>
                {venda.fotoProduto ? <img src={urlImagem(venda.fotoProduto)} alt="" /> : <span><Icone nome="caixa" /></span>}
                <div><strong>{venda.nomeProduto}</strong><small>{dataHora(venda.data)} · {plural(venda.quantidade, 'item', 'itens')}</small></div>
                <b>{dinheiro(venda.faturamento)}</b>
              </div>
            ))}</div>
          )}
        </article>
      </section>

      <section className="inicio-acoes">
        <div className="inicio-secao-titulo"><div><small>Atalhos</small><h2>Ações rápidas</h2></div></div>
        <nav>
          <Link to="/produtos?novo=1"><span><Icone nome="mais" /></span><strong>Novo produto</strong></Link>
          <Link to="/produtos"><span><Icone nome="caixa" /></span><strong>Repor estoque</strong></Link>
          <Link to="/gastos"><span><Icone nome="gasto" /></span><strong>Registrar gasto</strong></Link>
        </nav>
      </section>

      <section className="inicio-comunidade">
        <div className="inicio-comunidade-icone"><Icone nome="grupos" /></div>
        <div className="inicio-comunidade-texto">
          <small>Comunidade Stokais</small>
          <h2>Faça parte da nossa comunidade</h2>
          <p>Troque experiências, receba novidades e aprenda com outras pessoas que também vivem de vendas.</p>
        </div>
        <a
          className="btn inicio-comunidade-botao"
          href="https://chat.whatsapp.com/Laeys7gomSo5LVxJelY1pc"
          target="_blank"
          rel="noreferrer"
        >
          <Icone nome="mensagem" /> Entrar no grupo
        </a>
      </section>

      <Link to="/vendas?nova=1" className="inicio-fab" aria-label="Nova venda"><Icone nome="mais" /></Link>
    </>
  );
}
