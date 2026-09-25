import { useRef, useState } from 'react';
import { api, lerErro } from '../api/client.js';
import Modal from './Modal.jsx';
import Aviso from './Aviso.jsx';
import Icone from './Icone.jsx';
import { montarImportacao, csvDeErros } from '../utils/csvProdutos.js';
import { baixarCsv } from '../utils/gerarCsv.js';

const TAMANHO_MAX = 1024 * 1024; // 1 MB
const LIMITE_LINHAS = 1000;

const CONTAGEM_VAZIA = { valida: 0, conflito: 0, invalida: 0 };

/**
 * IMPORTAÇÃO DE PRODUTOS POR CSV.
 * Fluxo: escolher arquivo -> prévia (válidas/conflitos/inválidas) -> escolher
 * "ignorar" ou "atualizar" -> enviar ao endpoint em lote. A prévia e a
 * validação são client-side; o envio segue o contrato POST /api/produtos/importar.
 */
export default function ImportarProdutos({ aberto, aoFechar, produtosExistentes = [], aoConcluir }) {
  const inputRef = useRef(null);
  const [analise, setAnalise] = useState(null); // { desconhecidas, itens }
  const [erro, setErro] = useState('');
  const [modo, setModo] = useState('ignorar');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null); // { mensagem, indisponivel? }

  const reiniciar = () => { setAnalise(null); setErro(''); setResultado(null); setModo('ignorar'); };
  const fechar = () => { reiniciar(); aoFechar(); };

  const escolherArquivo = async (e) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setErro(''); setResultado(null); setAnalise(null);
    if (arquivo.size > TAMANHO_MAX) return setErro('Arquivo grande demais. Envie um CSV de até 1 MB.');
    if (!/\.csv$/i.test(arquivo.name)) return setErro('Envie um arquivo .csv (o mesmo formato exportado pelo Stokais).');
    try {
      const texto = await arquivo.text();
      const r = montarImportacao(texto, { produtosExistentes });
      if (r.erro) return setErro(r.erro);
      if (r.itens.length > LIMITE_LINHAS) return setErro(`O arquivo tem ${r.itens.length} linhas. Importe até ${LIMITE_LINHAS} por vez.`);
      setAnalise(r);
    } catch {
      setErro('Não consegui ler o arquivo. Confira se é um CSV válido.');
    }
  };

  const contagem = analise
    ? analise.itens.reduce((acc, i) => ({ ...acc, [i._status]: acc[i._status] + 1 }), { ...CONTAGEM_VAZIA })
    : CONTAGEM_VAZIA;

  // O que será enviado: válidas sempre; conflitos só no modo "atualizar".
  const paraEnviar = analise
    ? analise.itens.filter((i) => i._status === 'valida' || (modo === 'atualizar' && i._status === 'conflito'))
    : [];

  const enviar = async () => {
    if (!paraEnviar.length) return;
    setEnviando(true); setErro(''); setResultado(null);
    const itens = paraEnviar.map(({ _status, _erros, ...campos }) => campos);
    try {
      const { data } = await api.post('/produtos/importar', { modo, itens });
      setResultado({ mensagem: data?.mensagem || `Importação concluída: ${itens.length} produto(s) enviado(s).`, dados: data });
      aoConcluir?.();
    } catch (e) {
      const status = e?.response?.status;
      if (status === 404 || status === 501) {
        // Backend de importação ainda não publicado (outro agente). Não hackeamos
        // com centenas de POSTs: prévia/validação já funcionam; envio fica pronto.
        setResultado({
          indisponivel: true,
          mensagem: 'A prévia e a validação já funcionam. O envio em lote será ativado assim que o endpoint de importação do servidor estiver disponível.',
        });
      } else {
        setErro(lerErro(e));
      }
    } finally {
      setEnviando(false);
    }
  };

  const baixarErros = () => {
    const falhas = analise.itens.filter((i) => i._status !== 'valida' && !(modo === 'atualizar' && i._status === 'conflito'));
    if (!falhas.length) return;
    baixarCsv('produtos-com-erro', csvDeErros(falhas));
  };

  return (
    <Modal aberto={aberto} titulo="Importar produtos (CSV)" aoFechar={fechar}>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {!analise && !resultado && (
        <>
          <p className="dica" style={{ marginBottom: 12 }}>
            Use um arquivo <strong>.csv</strong> no mesmo formato do “Exportar CSV” de Produtos.
            Imagens e variações <strong>não</strong> são importadas nesta versão.
          </p>
          <input ref={inputRef} type="file" accept=".csv,text/csv" onChange={escolherArquivo} hidden />
          <button type="button" className="btn btn-primario btn-bloco" onClick={() => inputRef.current?.click()}>
            <Icone nome="baixar" /> Escolher arquivo CSV
          </button>
        </>
      )}

      {analise && !resultado && (
        <>
          {analise.desconhecidas.length > 0 && (
            <Aviso tipo="alerta">Colunas ignoradas (não reconhecidas): {analise.desconhecidas.join(', ')}.</Aviso>
          )}

          <div className="import-resumo">
            <span className="import-chip import-ok">{contagem.valida} válidas</span>
            <span className="import-chip import-conflito">{contagem.conflito} em conflito</span>
            <span className="import-chip import-erro">{contagem.invalida} com erro</span>
          </div>

          {contagem.conflito > 0 && (
            <div className="campo" style={{ marginTop: 14 }}>
              <label>Produtos já cadastrados (mesmo SKU ou código de barras)</label>
              <div className="import-modos">
                <label className="caixa-marcar"><input type="radio" name="modo" checked={modo === 'ignorar'} onChange={() => setModo('ignorar')} /><span>Ignorar os conflitos</span></label>
                <label className="caixa-marcar"><input type="radio" name="modo" checked={modo === 'atualizar'} onChange={() => setModo('atualizar')} /><span>Atualizar os existentes</span></label>
              </div>
            </div>
          )}

          <div className="import-previa" role="table" aria-label="Prévia da importação">
            {analise.itens.slice(0, 60).map((item) => (
              <div key={item.linha} className={`import-linha import-${item._status}`} role="row">
                <span className="import-linha-num">L{item.linha}</span>
                <span className="import-linha-nome">{item.nome || <em>(sem nome)</em>}</span>
                <span className="import-linha-tag">
                  {item._status === 'valida' && 'Válida'}
                  {item._status === 'conflito' && 'Já existe'}
                  {item._status === 'invalida' && ((item._erros || []).join(', ') || 'Inválida')}
                </span>
              </div>
            ))}
            {analise.itens.length > 60 && <p className="dica">…e mais {analise.itens.length - 60} linha(s).</p>}
          </div>

          {(contagem.conflito > 0 || contagem.invalida > 0) && (
            <button type="button" className="btn btn-fantasma btn-pequeno" onClick={baixarErros} style={{ marginTop: 8 }}>
              <Icone nome="baixar" /> Baixar CSV do que não será importado
            </button>
          )}

          <div className="acoes-formulario">
            <button type="button" className="btn btn-secundario" onClick={reiniciar}>Trocar arquivo</button>
            <button type="button" className="btn btn-primario" onClick={enviar} disabled={enviando || paraEnviar.length === 0}>
              {enviando ? 'Enviando...' : `Importar ${paraEnviar.length} produto(s)`}
            </button>
          </div>
        </>
      )}

      {resultado && (
        <>
          <Aviso tipo={resultado.indisponivel ? 'alerta' : 'sucesso'}>{resultado.mensagem}</Aviso>
          {resultado.indisponivel && (contagem.conflito > 0 || contagem.invalida > 0) && (
            <button type="button" className="btn btn-fantasma btn-pequeno" onClick={baixarErros}>
              <Icone nome="baixar" /> Baixar CSV do que não passou
            </button>
          )}
          <div className="acoes-formulario">
            <button type="button" className="btn btn-primario" onClick={fechar}>Fechar</button>
          </div>
        </>
      )}
    </Modal>
  );
}
