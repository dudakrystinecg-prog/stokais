import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, dinheiro, lerErro, urlImagem } from '../api/client.js';
import Carregando from '../components/Carregando.jsx';
import Icone from '../components/Icone.jsx';

const STATUS = { rascunho: 'Aguardando resposta', enviado: 'Aguardando resposta', aprovado: 'Aprovado', recusado: 'Recusado', expirado: 'Expirado', convertido: 'Aprovado e encaminhado' };
const data = (valor) => valor ? new Intl.DateTimeFormat('pt-BR').format(new Date(valor)) : 'Sem prazo definido';

export default function OrcamentoPublico() {
  const { token } = useParams();
  const [dados, setDados] = useState(null); const [erro, setErro] = useState(''); const [enviando, setEnviando] = useState(false);
  useEffect(() => { api.get(`/publico/orcamentos/${token}`).then(({ data: resposta }) => setDados(resposta)).catch((e) => setErro(lerErro(e))); }, [token]);
  const responder = async (resposta) => {
    setEnviando(true); setErro('');
    try {
      const { data: retorno } = await api.post(`/publico/orcamentos/${token}/resposta`, { resposta });
      setDados((atual) => ({ ...atual, orcamento: { ...atual.orcamento, status: retorno.status, respondidoEm: retorno.respondidoEm } }));
    } catch (e) { setErro(lerErro(e)); } finally { setEnviando(false); }
  };
  if (!dados && !erro) return <div className="orcamento-publico-carregando"><Carregando texto="Abrindo orçamento seguro..." /></div>;
  if (!dados) return <main className="orcamento-publico-erro"><span><Icone nome="alerta" /></span><h1>Não foi possível abrir</h1><p>{erro || 'O link pode ter sido desativado.'}</p></main>;
  const { loja, orcamento } = dados;
  const podeResponder = ['rascunho', 'enviado'].includes(orcamento.status);
  return <main className="orcamento-publico" style={{ '--orcamento-cor': loja.corTema }}>
    <header className="orcamento-publico-marca">{loja.logoUrl ? <img src={urlImagem(loja.logoUrl)} alt="" /> : <span><Icone nome="loja" /></span>}<div><strong>{loja.nome}</strong><small>Orçamento digital seguro</small></div></header>
    <section className="orcamento-publico-cartao">
      <div className="orcamento-publico-topo"><div><small>ORÇAMENTO</small><h1>#{orcamento.numero}</h1></div><span className={`orcamento-publico-status ${orcamento.status}`}>{STATUS[orcamento.status]}</span></div>
      <div className="orcamento-publico-info"><span><small>Preparado para</small><strong>{orcamento.nomeCliente}</strong></span><span><small>Validade</small><strong>{data(orcamento.validade)}</strong></span>{orcamento.equipamento && <span><small>Equipamento / referência</small><strong>{orcamento.equipamento}</strong></span>}</div>
      <div className="orcamento-publico-itens"><header><span>Item</span><span>Qtd.</span><span>Valor</span></header>{orcamento.itens.map((item, indice) => <div key={indice}><span>{item.descricao}<small>{dinheiro(item.precoUnitario)} por unidade</small></span><span>{item.quantidade}</span><strong>{dinheiro(item.subtotal)}</strong></div>)}</div>
      <div className="orcamento-publico-totais"><span>Subtotal <strong>{dinheiro(orcamento.subtotal)}</strong></span>{orcamento.desconto > 0 && <span>Desconto <strong>− {dinheiro(orcamento.desconto)}</strong></span>}<span className="total">Total <strong>{dinheiro(orcamento.total)}</strong></span></div>
      {orcamento.observacao && <div className="orcamento-publico-observacao"><strong>Observações</strong><p>{orcamento.observacao}</p></div>}
      {erro && <p className="orcamento-publico-aviso">{erro}</p>}
      {podeResponder ? <div className="orcamento-publico-acoes"><p>Está de acordo com os itens e valores apresentados?</p><button disabled={enviando} className="aprovar" onClick={() => responder('aprovado')}><Icone nome="certo" /> Aprovar orçamento</button><button disabled={enviando} className="recusar" onClick={() => responder('recusado')}>Não aprovar</button><small>A resposta será registrada com data e hora para a loja.</small></div> : <div className={`orcamento-publico-resposta ${orcamento.status}`}><Icone nome={['aprovado', 'convertido'].includes(orcamento.status) ? 'certo' : 'alerta'} /><div><strong>{STATUS[orcamento.status]}</strong><p>{['aprovado', 'convertido'].includes(orcamento.status) ? 'A loja já pode dar continuidade ao atendimento.' : orcamento.status === 'expirado' ? 'Peça uma nova validade para a loja.' : 'A resposta já foi enviada para a loja.'}</p></div></div>}
    </section>
    <footer>{loja.whatsapp && <a href={`https://wa.me/${String(loja.whatsapp).replace(/\D/g, '')}`}><Icone nome="mensagem" /> Falar com a loja</a>}<span>Documento não fiscal · protegido pelo Stokais</span></footer>
  </main>;
}
