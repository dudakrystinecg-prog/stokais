import { useEffect, useState, useCallback } from 'react';
import { api, lerErro, dinheiro, urlImagem } from '../api/client.js';
import {
  mesAtual,
  moverMes,
  rotuloMes,
  ehMesAtual,
  ehFuturo,
  inicioDoMes,
  fimDoMes,
  dataHora,
  diaDoMes,
} from '../utils/datas.js';
import { plural } from '../utils/texto.js';
import Aviso from './Aviso.jsx';
import Modal from './Modal.jsx';
import Icone from './Icone.jsx';

/** Variação em relacao ao mês passado. */
function Variacao({ valor }) {
  if (valor === 0) {
    return <span className="variacao neutra">sem variação</span>;
  }
  const subiu = valor > 0;
  return (
    <span>
      <span className={`variacao ${subiu ? 'subiu' : 'caiu'}`}>
        <Icone nome={subiu ? 'subiu' : 'caiu'} />
        {Math.abs(valor).toLocaleString('pt-BR')}%
      </span>
      <span className="variacao-legenda">vs. mês anterior</span>
    </span>
  );
}

/** Gráfico de barras do lucro dia a dia. */
function GraficoDias({ dias }) {
  const maximo = Math.max(...dias.map((d) => d.lucro), 1);
  if (!dias.some((d) => d.lucro > 0)) return null;

  return (
    <div className="grafico-dias">
      <div className="grafico-barras">
        {dias.map((d) => (
          <div key={d.dia} className="barra-coluna" title={`Dia ${d.dia}: ${dinheiro(d.lucro)}`}>
            <div
              className={`barra ${d.lucro > 0 ? '' : 'vazia'}`}
              style={{ height: d.lucro > 0 ? `${Math.max(4, (d.lucro / maximo) * 100)}%` : '2px' }}
            />
          </div>
        ))}
      </div>
      <div className="grafico-legenda">
        <span>Dia 1</span>
        <span>Lucro diário</span>
        <span>Dia {dias.length}</span>
      </div>
    </div>
  );
}

/**
 * BALANÇO DO MÊS
 * Quanto foi vendido e lucrado no mês escolhido,
 * com setas para consultar os meses anteriores.
 */
export default function BalancoMensal() {
  const [periodo, setPeriodo] = useState(mesAtual);
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [desfazendo, setDesfazendo] = useState(null);
  const [verTodas, setVerTodas] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const { data } = await api.get('/vendas/balanco', {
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

  const confirmarDesfazer = async () => {
    try {
      const { data } = await api.delete(`/vendas/${desfazendo._id}`);
      setDesfazendo(null);
      await carregar();
      window.dispatchEvent(new CustomEvent('vendas-alteradas', { detail: data.mensagem }));
    } catch (e) {
      setErro(lerErro(e));
      setDesfazendo(null);
    }
  };

  const noMesAtual = ehMesAtual(periodo);
  const resumo = dados?.resumo;
  const vendas = dados?.vendas || [];
  const visiveis = verTodas ? vendas : vendas.slice(0, 6);

  return (
    <section className="cartao balanco">
      {/* ---------- Navegacao entre os meses ---------- */}
      <header className="balanco-topo">
        <button className="seta-mes" onClick={() => setPeriodo(moverMes(periodo, -1))} aria-label="Mês anterior">
          <Icone nome="esquerda" />
        </button>

        <div className="balanco-titulo">
          <h2>{rotuloMes(periodo.ano, periodo.mes)}</h2>
          <small>
            {noMesAtual ? (
              <>
                <span className="ponto-ao-vivo" /> Do dia 1 até hoje (dia {diaDoMes()})
              </>
            ) : (
              'Mês fechado'
            )}
          </small>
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

      {!noMesAtual && (
        <button className="btn btn-fantasma btn-pequeno voltar-hoje" onClick={() => setPeriodo(mesAtual())}>
          <Icone nome="voltar" /> Voltar para o mês atual
        </button>
      )}

      <Aviso tipo="erro">{erro}</Aviso>

      {carregando ? (
        <div className="carregando" style={{ padding: 32 }}>
          <div className="girando" />
        </div>
      ) : resumo?.numeroVendas === 0 ? (
        <div className="vazio" style={{ padding: '32px 12px' }}>
          <div className="vazio-icone">
            <Icone nome="calendario" />
          </div>
          <h3>Nenhuma venda neste mês</h3>
          <p>
            {noMesAtual
              ? 'Registre uma venda e o balanço aparece aqui.'
              : 'Use as setas para consultar outro mês.'}
          </p>
        </div>
      ) : (
        <>
          {/* ---------- Números do mês ---------- */}
          <div className="balanco-numeros">
            <div className="numero-destaque">
              <small>Lucro do mês</small>
              <strong className={resumo.lucro < 0 ? 'negativo' : ''}>{dinheiro(resumo.lucro)}</strong>
              <Variacao valor={dados.mesAnterior.variacaoLucro} />
            </div>

            <div className="numero-secundario">
              <small>Faturamento</small>
              <strong>{dinheiro(resumo.faturamento)}</strong>
              <Variacao valor={dados.mesAnterior.variacaoFaturamento} />
            </div>
          </div>

          <div className="balanco-linha">
            <div>
              <small>Unidades vendidas</small>
              <strong>{resumo.unidades}</strong>
            </div>
            <div>
              <small>Vendas</small>
              <strong>{resumo.numeroVendas}</strong>
            </div>
            <div>
              <small>Custo das vendas</small>
              <strong>{dinheiro(resumo.custo)}</strong>
            </div>
            <div>
              <small>Lucro por venda</small>
              <strong>{dinheiro(resumo.lucroMedio)}</strong>
            </div>
          </div>

          <GraficoDias dias={dados.porDia} />

          {dados.melhorDia && (
            <p className="destaque-dia">
              <Icone nome="trofeu" />
              <span>
                Melhor dia: <strong>dia {dados.melhorDia.dia}</strong>, com{' '}
                <strong>{dinheiro(dados.melhorDia.lucro)}</strong> de lucro
              </span>
            </p>
          )}

          {/* ---------- Mais vendidos ---------- */}
          {dados.topProdutos.length > 0 && (
            <div className="balanco-secao">
              <h3>Mais lucrativos no mês</h3>
              <div className="lista-ranking">
                {dados.topProdutos.map((p, i) => (
                  <div key={p.nome + i} className="item-ranking">
                    <span className="posicao">{i + 1}</span>
                    {p.foto ? (
                      <img src={urlImagem(p.foto)} alt={p.nome} />
                    ) : (
                      <div className="sem-foto-mini">
                        <Icone nome="camera" />
                      </div>
                    )}
                    <div className="info-ranking">
                      <strong>{p.nome}</strong>
                      <small>{plural(p.unidades, 'unidade', 'unidades')}</small>
                    </div>
                    <span className="valor-ranking">{dinheiro(p.lucro)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ---------- Extrato ---------- */}
          <div className="balanco-secao">
            <h3>Extrato de vendas</h3>
            <div className="lista-vendas">
              {visiveis.map((v) => (
                <div key={v._id} className="item-venda">
                  <span className="venda-marcador">
                    <Icone nome="subiu" />
                  </span>
                  <div className="venda-info">
                    <strong>{v.nomeProduto}</strong>
                    <small>
                      <span className="sem-quebra">{dataHora(v.data)}</span> ·{' '}
                      <span className="sem-quebra">{v.itens?.length ? `${v.quantidade} unidades · ${dinheiro(v.faturamento)}` : `${v.quantidade} x ${dinheiro(v.precoVendaUnitario)}`}</span>
                    </small>
                  </div>
                  <span className="venda-lucro">+{dinheiro(v.lucro)}</span>
                  <button className="desfazer" onClick={() => setDesfazendo(v)} aria-label="Desfazer venda" title="Desfazer venda">
                    <Icone nome="fechar" />
                  </button>
                </div>
              ))}
            </div>

            {vendas.length > 6 && (
              <button
                className="btn btn-secundario btn-bloco btn-pequeno"
                style={{ marginTop: 12 }}
                onClick={() => setVerTodas((v) => !v)}
              >
                {verTodas ? 'Mostrar menos' : `Ver todas as ${vendas.length} vendas`}
              </button>
            )}
          </div>
        </>
      )}

      {/* ---------- Confirmação ---------- */}
      <Modal aberto={!!desfazendo} titulo="Desfazer venda" aoFechar={() => setDesfazendo(null)}>
        {desfazendo && (
          <>
            <p style={{ marginBottom: 20 }}>
              Desfazer a venda de{' '}
              <strong>
                {desfazendo.quantidade} x {desfazendo.nomeProduto}
              </strong>
              ?
              <br />
              <small className="texto-suave">As unidades voltam ao estoque e o lucro sai do balanço.</small>
            </p>
            <div className="acoes-formulario">
              <button className="btn btn-secundario" onClick={() => setDesfazendo(null)}>
                Cancelar
              </button>
              <button className="btn btn-perigo" onClick={confirmarDesfazer}>
                Desfazer venda
              </button>
            </div>
          </>
        )}
      </Modal>
    </section>
  );
}
