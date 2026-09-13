import { useEffect, useState, useCallback } from 'react';
import { api, lerErro, dinheiro } from '../api/client.js';
import { mesAtual, moverMes, rotuloMes, ehMesAtual, ehFuturo, inicioDoMes, fimDoMes } from '../utils/datas.js';
import Carregando from '../components/Carregando.jsx';
import Aviso from '../components/Aviso.jsx';
import Icone from '../components/Icone.jsx';

/** Lista com barras horizontais proporcionais ao maior valor. */
function Barras({ itens, campo = 'lucro', cor = 'var(--cor-primaria)' }) {
  const maximo = Math.max(...itens.map((i) => i[campo]), 1);
  return (
    <div className="barras-lista">
      {itens.map((i) => (
        <div key={i.rotulo} className="barra-linha">
          <div className="barra-topo-linha">
            <span>{i.rotulo}</span>
            <strong>{dinheiro(i[campo])}</strong>
          </div>
          <div className="barra-trilho">
            <div className="barra-cheia" style={{ width: `${Math.max(2, (i[campo] / maximo) * 100)}%`, background: cor }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** RELATÓRIOS (Bloco A, item 5) */
export default function Relatorios() {
  const [periodo, setPeriodo] = useState(mesAtual);
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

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

  const noMesAtual = ehMesAtual(periodo);
  const r = dados?.resumo;
  const vazio = r && r.numeroVendas === 0 && r.gastos === 0;

  return (
    <>
      <div className="cabecalho-pagina">
        <div>
          <h1>Relatórios</h1>
          <p>De onde vem o seu lucro, e quanto sobra depois dos gastos.</p>
        </div>
      </div>

      <Aviso tipo="erro">{erro}</Aviso>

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

            {dados.gastosPorCategoria.length > 0 && (
              <div className="balanco-secao">
                <h3>Gastos por categoria</h3>
                <Barras itens={dados.gastosPorCategoria} campo="valor" cor="var(--cor-negativo)" />
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
