import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, lerErro } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { mesAtual, inicioDoMes, fimDoMes } from '../utils/datas.js';
import { PLANOS, TESTE_DIAS, precoTexto } from '../utils/planos.js';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';
import Modal from '../components/Modal.jsx';

/* ==========================================================
   TELA DE PLANOS (dentro do app)
   ----------------------------------------------------------
   Mostra em que plano a pessoa está, quanto falta do teste
   grátis e quanto ela já usou dos limites.

   O checkout, os planos e os limites vêm da configuração central
   em utils/planos.js e são confirmados pelo servidor.
   ========================================================== */

const ROTULO_TIPO = {
  teste: 'Período de teste',
  gratuito: 'Plano grátis',
  ativo: 'Assinatura ativa',
  vitalicio: 'Vitalício',
  expirado: 'Acesso expirado',
};

/** Quantos dias inteiros faltam até uma data. */
const diasAte = (data) => {
  if (!data) return 0;
  return Math.max(0, Math.ceil((new Date(data) - new Date()) / 86400000));
};

export default function Planos() {
  const { usuario } = useAuth();
  const [totalProdutos, setTotalProdutos] = useState(null);
  const [erro, setErro] = useState('');
  const [planoEscolhido, setPlanoEscolhido] = useState(null);
  const [pagando, setPagando] = useState(false);
  const [pagamentos, setPagamentos] = useState([]);
  const retornoPagamento = new URLSearchParams(window.location.search).get('pagamento');
  const precisaRenovar = new URLSearchParams(window.location.search).get('renovar') === '1';

  /* Busca quantos produtos já existem, para mostrar o uso do limite. */
  useEffect(() => {
    const { ano, mes } = mesAtual();
    api
      .get('/estatisticas', {
        params: {
          inicioMes: inicioDoMes(ano, mes).toISOString(),
          fimMes: fimDoMes(ano, mes).toISOString(),
          inicioSemana: new Date(Date.now() - 7 * 86400000).toISOString(),
        },
      })
      .then(({ data }) => setTotalProdutos(data.resumo?.totalProdutos ?? 0))
      .catch((e) => setErro(lerErro(e)));
  }, []);

  useEffect(() => {
    api.get('/pagamentos/meus').then(({ data }) => setPagamentos(data.pagamentos || [])).catch(() => {});
  }, []);

  const plano = usuario?.plano || {};
  const nivelAtual = plano.nivel || 'essencial';
  const tipo = plano.tipo || 'teste';
  const emTeste = tipo === 'teste';
  const diasRestantes = diasAte(plano.fimTeste);
  const diasTotais = plano.diasConcedidos || TESTE_DIAS;
  const usados = Math.max(0, diasTotais - diasRestantes);

  const planoDoUsuario = PLANOS.find((p) => p.id === nivelAtual) || PLANOS[0];
  const limiteProdutos = planoDoUsuario.limites?.produtos ?? null;
  const pctProdutos =
    limiteProdutos && totalProdutos != null
      ? Math.min(100, Math.round((totalProdutos / limiteProdutos) * 100))
      : 0;
  const estourouProdutos = limiteProdutos != null && totalProdutos >= limiteProdutos;

  const iniciarCheckout = async (periodo) => {
    if (!planoEscolhido) return;
    setErro('');
    setPagando(true);
    try {
      const { data } = await api.post('/pagamentos/checkout', { plano: planoEscolhido.id, periodo });
      window.location.assign(data.checkoutUrl);
    } catch (e) {
      setErro(lerErro(e));
      setPagando(false);
    }
  };

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Planos</h1>
          <p>Veja em que plano você está e quanto já usou.</p>
        </div>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>
      {precisaRenovar && <Aviso tipo="erro">Seu acesso pago venceu. Escolha um plano para renovar e continuar usando.</Aviso>}
      {retornoPagamento === 'sucesso' && <Aviso tipo="sucesso">Pagamento recebido. Assim que o Mercado Pago confirmar, seu acesso será liberado automaticamente.</Aviso>}
      {retornoPagamento === 'pendente' && <Aviso tipo="info">Seu pagamento está pendente. Assim que for aprovado, seu acesso será liberado automaticamente.</Aviso>}
      {retornoPagamento === 'falhou' && <Aviso tipo="erro">O pagamento não foi concluído. Você pode tentar novamente.</Aviso>}

      {/* ---------- Situação atual ---------- */}
      <section className="cartao">
        <div className="planos-status">
          <div className="planos-status-info">
            <small>Seu plano</small>
            <strong>{planoDoUsuario.nome}</strong>
          </div>
          <span
            className={`etiqueta ${
              tipo === 'expirado'
                ? 'etiqueta-negativo'
                : tipo === 'teste'
                ? 'etiqueta-primaria'
                : 'etiqueta-lucro'
            }`}
          >
            {ROTULO_TIPO[tipo] || tipo}
          </span>
        </div>

        {/* Período de teste: quanto falta */}
        {emTeste && (
          <div className="planos-uso">
            <div className="planos-uso-linha">
              <span>Teste grátis</span>
              <b>
                {diasRestantes} {diasRestantes === 1 ? 'dia restante' : 'dias restantes'}
              </b>
            </div>
            <div className="barra-uso">
              <i style={{ width: `${Math.min(100, (usados / diasTotais) * 100)}%` }} />
            </div>
          </div>
        )}

        {tipo === 'expirado' && (
          <Aviso tipo="erro">
            Seu acesso pago venceu. Escolha um plano abaixo para renovar e continuar usando.
          </Aviso>
        )}

        {/* Uso dos limites */}
        <div className="planos-uso">
          <div className="planos-uso-linha">
            <span>Produtos cadastrados</span>
            <b>
              {totalProdutos == null
                ? '—'
                : limiteProdutos == null
                ? `${totalProdutos} · sem limite`
                : `${totalProdutos} de ${limiteProdutos}`}
            </b>
          </div>
          {limiteProdutos != null && (
            <div className={`barra-uso ${estourouProdutos ? 'barra-cheia' : ''}`}>
              <i style={{ width: `${pctProdutos}%` }} />
            </div>
          )}
          {estourouProdutos && (
            <p className="texto-suave" style={{ marginTop: 10, fontSize: 'var(--texto-sm)' }}>
              Você chegou ao limite de produtos do plano {planoDoUsuario.nome}. Nos planos
              Profissional permite até 500 produtos e Plus até 1.500 produtos.
            </p>
          )}
        </div>
      </section>

      {pagamentos.length > 0 && (
        <section className="cartao" style={{ marginTop: 14 }}>
          <h2 className="titulo-secao">Histórico de pagamentos</h2>
          <div className="tabela-rolavel">
            <table className="tabela">
              <thead><tr><th>Plano</th><th>Período</th><th>Valor</th><th>Status</th><th>Data</th><th>Acesso até</th></tr></thead>
              <tbody>{pagamentos.map((pagamento) => (
                <tr key={pagamento._id}>
                  <td>{PLANOS.find((item) => item.id === pagamento.plano)?.nome || pagamento.plano}</td>
                  <td>{pagamento.meses} {pagamento.meses === 1 ? 'mês' : 'meses'}</td>
                  <td>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(pagamento.valor)}</td>
                  <td><span className={`etiqueta ${pagamento.status === 'aprovado' ? 'etiqueta-lucro' : pagamento.status === 'recusado' || pagamento.status === 'cancelado' ? 'etiqueta-negativo' : 'etiqueta-primaria'}`}>{pagamento.status}</span></td>
                  <td>{new Date(pagamento.createdAt).toLocaleDateString('pt-BR')}</td>
                  <td>{pagamento.acessoAte ? new Date(pagamento.acessoAte).toLocaleDateString('pt-BR') : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      {/* ---------- Os planos ---------- */}
      <h2 className="titulo-bloco" style={{ marginTop: 22 }}>
        Escolha o tamanho do seu negócio
      </h2>

      <div className="planos-grade">
        {PLANOS.map((p) => {
          const ehAtual = p.id === nivelAtual;
          return (
            <div
              className={`plano-cartao ${ehAtual ? 'plano-cartao-atual' : ''} ${
                p.destaque && !ehAtual ? 'plano-cartao-alto' : ''
              }`}
              key={p.id}
            >
              {ehAtual && <span className="plano-selo">Plano atual</span>}
              {!ehAtual && p.destaque && (
                <span className="plano-selo plano-selo-alto">Mais recomendado</span>
              )}
              {!ehAtual && !p.destaque && p.promocional && (
                <span className="plano-selo plano-selo-alto">Preço de lançamento</span>
              )}

              <h3>{p.nome}</h3>
              <p className="plano-cartao-resumo">{p.resumo}</p>

              <div className="plano-cartao-preco">
                {p.precoOriginal && <del>{precoTexto({ preco: p.precoOriginal })}</del>}
                <b>{precoTexto(p)}</b>
                <span>/mês</span>
              </div>
              <div className="plano-oferta-slot">
                {p.trimestral && (
                  <p className="oferta-trimestral"><b>3 meses por {precoTexto({ preco: p.trimestral })}</b><span>15% ou mais de desconto</span></p>
                )}
              </div>

              <ul className="plano-cartao-lista">
                {p.recursos.map((r) => {
                  const ehIntro = r.endsWith(':');
                  return (
                    <li key={r} className={ehIntro ? 'plano-item-intro' : ''}>
                      {!ehIntro && <Icone nome="certo" />}
                      <span>{r}</span>
                    </li>
                  );
                })}
              </ul>

              <button
                className={`btn btn-bloco ${p.destaque ? 'btn-primario' : 'btn-secundario'}`}
                disabled={ehAtual || p.id === 'gratis' || tipo === 'vitalicio'}
                onClick={() => setPlanoEscolhido(p)}
              >
                {ehAtual ? 'Seu plano atual' : p.id === 'gratis' ? 'Plano grátis' : tipo === 'vitalicio' ? 'Acesso vitalício ativo' : 'Escolher plano'}
              </button>
            </div>
          );
        })}
      </div>

      <p className="texto-suave" style={{ textAlign: 'center', marginTop: 18, fontSize: 'var(--texto-sm)' }}>
        Pagamento único, sem renovação automática. Ao continuar, aplicam-se os <Link to="/termos">Termos de Uso</Link> e a <Link to="/planos-e-reembolso">Política de Planos e Reembolso</Link>.
      </p>

      <Modal titulo={planoEscolhido ? `Assinar ${planoEscolhido.nome}` : 'Assinar plano'} aberto={Boolean(planoEscolhido)} aoFechar={() => !pagando && setPlanoEscolhido(null)}>
        {planoEscolhido && <div className="modal-formulario">
          <p className="texto-suave">Escolha o período. O pagamento é único; não existe renovação automática.</p>
          <button className="btn btn-primario btn-bloco" disabled={pagando} onClick={() => iniciarCheckout('mensal')}>
            {pagando ? 'Abrindo pagamento...' : `1 mês por ${precoTexto(planoEscolhido)}`}
          </button>
          {planoEscolhido.trimestral && (
            <button className="btn btn-secundario btn-bloco" disabled={pagando} onClick={() => iniciarCheckout('trimestral')}>
              3 meses por {precoTexto({ preco: planoEscolhido.trimestral })} · economize 15% ou mais
            </button>
          )}
          <p className="texto-suave" style={{ fontSize: 'var(--texto-sm)', marginTop: 12 }}>Pix, cartão de crédito e débito são escolhidos no checkout seguro do Mercado Pago.</p>
        </div>}
      </Modal>
    </>
  );
}
