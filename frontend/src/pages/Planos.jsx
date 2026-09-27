import { useEffect, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { mesAtual, inicioDoMes, fimDoMes } from '../utils/datas.js';
import { PLANOS, TESTE_DIAS, precoTexto } from '../utils/planos.js';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';

/* ==========================================================
   TELA DE PLANOS (dentro do app)
   ----------------------------------------------------------
   Mostra em que plano a pessoa está, quanto falta do teste
   grátis e quanto ela já usou dos limites.

   O pagamento ainda NÃO está ligado: os botões de assinatura
   ficam em "em breve". Quando a cobrança entrar, é só trocar
   o botão — os planos e os limites já vêm de utils/planos.js.
   ========================================================== */

const ROTULO_TIPO = {
  teste: 'Período de teste',
  gratuito: 'Plano grátis',
  ativo: 'Assinatura ativa',
  vitalicio: 'Acesso vitalício',
  expirado: 'Teste encerrado',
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

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Planos</h1>
          <p>Veja em que plano você está e quanto já usou.</p>
        </div>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>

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
            Seu período de teste terminou. Assim que a cobrança estiver disponível, você poderá
            assinar para continuar usando.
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
              Profissional e Crescer os produtos são ilimitados.
            </p>
          )}
        </div>
      </section>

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
                <span className="plano-selo plano-selo-alto">Mais completo</span>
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
              {p.trimestral && (
                <p className="oferta-trimestral"><b>3 meses por {precoTexto({ preco: p.trimestral })}</b><span>15% ou mais de desconto</span></p>
              )}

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

              <button className="btn btn-secundario btn-bloco" disabled>
                {ehAtual ? 'Seu plano atual' : p.id === 'gratis' ? 'Começar grátis' : 'Assinar — em breve'}
              </button>
            </div>
          );
        })}
      </div>

      <p className="texto-suave" style={{ marginTop: 18, fontSize: 'var(--texto-sm)' }}>
        A cobrança ainda não está ativa. Durante essa fase o acesso é liberado manualmente — nada
        será cobrado de você sem aviso.
      </p>
    </>
  );
}
