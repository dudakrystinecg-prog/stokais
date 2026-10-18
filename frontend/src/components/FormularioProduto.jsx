import { useState, useEffect } from 'react';
import { api, lerErro, dinheiro, urlImagem } from '../api/client.js';
import Aviso from './Aviso.jsx';
import Icone from './Icone.jsx';
import LeitorCodigoBarras, { suportaLeitorCodigo } from './LeitorCodigoBarras.jsx';
import AjudaInfo from './AjudaInfo.jsx';
import { formatarTamanhoImagem, otimizarImagemParaUpload } from '../utils/otimizarImagem.js';

const VAZIO = {
  nome: '',
  legenda: '',
  precoCusto: '',
  precoVenda: '',
  quantidadeEstoque: '',
  estoqueMinimo: '5',
  categoria: '',
  sku: '',
  codigoBarras: '',
  marca: '',
  unidade: 'un',
  localizacao: '',
  fornecedorId: '',
  visivelNoCatalogo: true,
  variantes: [],
};

const varianteNova = (base = {}) => ({
  nome: base.nome || '', sku: base.sku || '', codigoBarras: base.codigoBarras || '',
  fotoUrl: base.fotoUrl || '',
  precoCusto: String(base.precoCusto ?? ''), precoVenda: String(base.precoVenda ?? ''),
  quantidadeEstoque: String(base.quantidadeEstoque ?? 0),
});

/** Formulário de cadastrar ou editar um produto (funcionalidade 2). */
export default function FormularioProduto({ produto, aoSalvar, aoCancelar }) {
  const [form, setForm] = useState(VAZIO);
  const [foto, setFoto] = useState(null);
  const [previa, setPrevia] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [categorias, setCategorias] = useState([]);
  const [categoriaNova, setCategoriaNova] = useState(false);
  const [fornecedores, setFornecedores] = useState([]);
  const [usarVariantes, setUsarVariantes] = useState(false);
  const [leitorAberto, setLeitorAberto] = useState(false);
  const [otimizandoFoto, setOtimizandoFoto] = useState(false);
  const [resumoFoto, setResumoFoto] = useState('');

  useEffect(() => {
    api.get('/cadastros')
      .then(({ data }) => {
        setCategorias((data.categorias || []).filter((item) => item.ativo).map((item) => item.nome));
        setFornecedores((data.fornecedores || []).filter((item) => item.ativo));
      })
      .catch(() => {});
  }, []);

  /* Se estiver editando, preenche o formulário com os dados atuais. */
  useEffect(() => {
    if (produto) {
      setForm({
        nome: produto.nome || '',
        legenda: produto.legenda || '',
        precoCusto: String(produto.precoCusto ?? ''),
        precoVenda: String(produto.precoVenda ?? ''),
        quantidadeEstoque: String(produto.quantidadeEstoque ?? ''),
        estoqueMinimo: String(produto.estoqueMinimo ?? 5),
        categoria: produto.categoria || '',
        sku: produto.sku || '',
        codigoBarras: produto.codigoBarras || '',
        marca: produto.marca || '',
        unidade: produto.unidade || 'un',
        localizacao: produto.localizacao || '',
        fornecedorId: produto.fornecedor?._id || produto.fornecedor || '',
        visivelNoCatalogo: produto.visivelNoCatalogo !== false,
        variantes: (produto.variantes || []).map((item) => ({ ...item, quantidadeEstoque: String(item.quantidadeEstoque) })),
      });
      setUsarVariantes(Boolean(produto.variantes?.length));
      setCategoriaNova(false);
      setPrevia(produto.fotoUrl ? urlImagem(produto.fotoUrl) : '');
    } else {
      setForm(VAZIO);
      setPrevia('');
      setUsarVariantes(false);
      setCategoriaNova(false);
    }
    setFoto(null);
    setResumoFoto('');
    setErro('');
  }, [produto]);

  useEffect(() => () => {
    if (previa.startsWith('blob:')) URL.revokeObjectURL(previa);
  }, [previa]);

  const mudar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [campo]: valor }));
  };

  const escolherFoto = async (e) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setOtimizandoFoto(true);
    setResumoFoto('');
    setErro('');
    try {
      const resultado = await otimizarImagemParaUpload(arquivo);
      setFoto(resultado.arquivo);
      setPrevia(URL.createObjectURL(resultado.arquivo));
      setResumoFoto(`Foto otimizada automaticamente: ${formatarTamanhoImagem(resultado.tamanhoOriginal)} → ${formatarTamanhoImagem(resultado.tamanhoFinal)}.`);
    } catch (falha) {
      setFoto(null);
      setErro(falha.message || 'Não foi possível preparar a foto.');
    } finally {
      setOtimizandoFoto(false);
    }
  };

  const ativarVariantes = () => {
    setForm((atual) => ({
      ...atual,
      variantes: [varianteNova({
        nome: produto ? 'Opção original' : '',
        precoCusto: atual.precoCusto || 0,
        precoVenda: atual.precoVenda || 0,
        quantidadeEstoque: produto?.quantidadeEstoque || atual.quantidadeEstoque || 0,
      })],
    }));
    setUsarVariantes(true);
  };

  const mudarVariante = (indice, campo, valor) => setForm((atual) => ({
    ...atual,
    variantes: atual.variantes.map((item, i) => i === indice ? { ...item, [campo]: valor } : item),
  }));

  /* CÁLCULO AUTOMÁTICO DO LUCRO - acontece enquanto a pessoa digita. */
  const custo = Number(String(form.precoCusto).replace(',', '.')) || 0;
  const venda = Number(String(form.precoVenda).replace(',', '.')) || 0;
  const lucro = venda - custo;
  const margem = venda > 0 ? ((lucro / venda) * 100).toFixed(1) : '0.0';

  const enviar = async (e) => {
    e.preventDefault();
    if (!form.nome.trim()) return setErro('Escreva o nome do produto.');

    setSalvando(true);
    setErro('');

    try {
      // FormData e o "envelope" usado quando há arquivo junto.
      const dados = new FormData();
      Object.entries(form).forEach(([chave, valor]) => {
        if (chave !== 'variantes') dados.append(chave, valor);
      });
      if (usarVariantes) dados.append('variantes', JSON.stringify(form.variantes));
      if (foto) dados.append('foto', foto);

      const resposta = produto
        ? await api.put(`/produtos/${produto._id}`, dados)
        : await api.post('/produtos', dados);

      aoSalvar(resposta.data.produto);
    } catch (e2) {
      setErro(lerErro(e2));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={enviar}>
      <Aviso tipo="erro">{erro}</Aviso>

      <div className="campo">
        <label>Foto do produto</label>
        <div className="upload-area">
          {previa ? (
            <img src={previa} alt="Prévia" className="upload-previa" />
          ) : (
            <div className="upload-vazio">
              <Icone nome="camera" />
            </div>
          )}
          <label className="btn btn-secundario btn-pequeno upload-botao">
            {otimizandoFoto ? 'Otimizando...' : previa ? 'Trocar foto' : 'Escolher foto'}
            <input type="file" accept="image/*" onChange={escolherFoto} disabled={otimizandoFoto || salvando} hidden />
          </label>
        </div>
        {resumoFoto && <p className="dica">{resumoFoto}</p>}
      </div>

      <div className="campo">
        <label>Nome do produto *</label>
        <input
          value={form.nome}
          onChange={mudar('nome')}
          placeholder="Ex: Batom Matte Vermelho"
          required
        />
      </div>

      <div className="campo">
        <label>Legenda / descrição</label>
        <textarea
          value={form.legenda}
          onChange={mudar('legenda')}
          placeholder="Texto que aparece no catálogo para o cliente. Ex: Longa duração, não resseca os lábios!"
        />
      </div>

      {!usarVariantes && <div className="linha-campos">
        <div className="campo">
          <label>Preço de custo (R$)</label>
          <input
            type="text"
            inputMode="decimal"
            value={form.precoCusto}
            onChange={mudar('precoCusto')}
            placeholder="0,00"
          />
        </div>
        <div className="campo">
          <label>Preço de venda (R$)</label>
          <input
            type="text"
            inputMode="decimal"
            value={form.precoVenda}
            onChange={mudar('precoVenda')}
            placeholder="0,00"
          />
        </div>
      </div>}

      {/* Resultado do cálculo automático */}
      {!usarVariantes && <div className={`painel-lucro ${lucro < 0 ? 'negativo' : ''}`}>
        <div>
          <small>Lucro por unidade</small>
          <strong>{dinheiro(lucro)}</strong>
        </div>
        <div>
          <small>Margem</small>
          <strong>{margem}%</strong>
        </div>
      </div>}

      <div className="linha-campos">
        {!usarVariantes && <div className="campo">
          <div className="campo-rotulo"><label>Quantidade em estoque</label>{produto && <AjudaInfo titulo="Alteração de estoque">A diferença ficará registrada no histórico como um ajuste de estoque.</AjudaInfo>}</div>
          <input
            type="number"
            min="0"
            step="1"
            value={form.quantidadeEstoque}
            onChange={mudar('quantidadeEstoque')}
            placeholder="0"
          />
        </div>}
        <div className="campo">
          <label>Unidade</label>
          <select value={form.unidade} onChange={mudar('unidade')}>
            <option value="un">Unidade</option><option value="kit">Kit</option><option value="caixa">Caixa</option>
            <option value="pacote">Pacote</option><option value="kg">Quilograma</option><option value="g">Grama</option>
            <option value="l">Litro</option><option value="ml">Mililitro</option><option value="m">Metro</option>
          </select>
        </div>
      </div>

      <details className="produto-detalhes" defaultOpen={Boolean(produto?.variantes?.length)}>
        <summary><span><Icone nome="caixa" /> Variações do produto</span><small>opcional</small></summary>
        <div className="produto-detalhes-corpo">
          {!usarVariantes ? (
            <><p className="dica">Use para cores, tamanhos ou modelos com preço e estoque separados.</p><button type="button" className="btn btn-secundario btn-pequeno" onClick={ativarVariantes}>Adicionar variações</button></>
          ) : (
            <>
              {produto && !produto.variantes?.length && <div className="linha-resumo-com-ajuda"><span>Distribua {produto.quantidadeEstoque} unidades</span><AjudaInfo titulo="Estoque das variações">Divida o estoque atual entre as opções. Vendas antigas estornadas voltarão para a primeira opção.</AjudaInfo></div>}
              {form.variantes.map((item, indice) => (
                <div className="variante-editor" key={item._id || indice}>
                  <div className="variante-editor-topo"><strong>Opção {indice + 1}</strong><button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => setForm((atual) => ({ ...atual, variantes: atual.variantes.filter((_, i) => i !== indice) }))} disabled={form.variantes.length === 1 || Boolean(item._id && (Number(item.quantidadeEstoque) > 0 || item.quantidadeVendida > 0))}>Remover</button></div>
                  <div className="campo"><label>Nome da opção *</label><input value={item.nome} onChange={(e) => mudarVariante(indice, 'nome', e.target.value)} placeholder="Ex: Azul · tamanho M" required /></div>
                  <div className="linha-campos"><div className="campo"><label>SKU</label><input value={item.sku || ''} onChange={(e) => mudarVariante(indice, 'sku', e.target.value)} /></div><div className="campo"><label>Código de barras</label><input value={item.codigoBarras || ''} onChange={(e) => mudarVariante(indice, 'codigoBarras', e.target.value)} /></div></div>
                  <div className="linha-campos"><div className="campo"><label>Custo (R$)</label><input inputMode="decimal" value={item.precoCusto} onChange={(e) => mudarVariante(indice, 'precoCusto', e.target.value)} required /></div><div className="campo"><label>Venda (R$)</label><input inputMode="decimal" value={item.precoVenda} onChange={(e) => mudarVariante(indice, 'precoVenda', e.target.value)} required /></div></div>
                  {produto && [produto.fotoUrl, ...(produto.fotos || []).map((foto) => foto.url)].filter(Boolean).length > 1 && <div className="campo"><label>Foto desta opção</label><select value={item.fotoUrl || ''} onChange={(e) => mudarVariante(indice, 'fotoUrl', e.target.value)}><option value="">Usar foto principal</option>{(produto.fotos || []).map((foto, fotoIndice) => <option key={foto._id} value={foto.url}>Foto extra {fotoIndice + 1}</option>)}</select></div>}
                  <div className="campo"><label>Estoque desta opção</label><input type="number" min="0" value={item.quantidadeEstoque} onChange={(e) => mudarVariante(indice, 'quantidadeEstoque', e.target.value)} disabled={Boolean(produto?.variantes?.length)} />{produto?.variantes?.length > 0 && <p className="dica">Altere na ficha do produto, em Movimentar estoque.</p>}</div>
                </div>
              ))}
              <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setForm((atual) => ({ ...atual, variantes: [...atual.variantes, varianteNova({ precoCusto: atual.precoCusto || 0, precoVenda: atual.precoVenda || 0 })] }))}>+ Outra opção</button>
              {!produto && <button type="button" className="btn btn-fantasma btn-pequeno" onClick={() => { setUsarVariantes(false); setForm((atual) => ({ ...atual, variantes: [] })); }}>Voltar a produto sem variações</button>}
            </>
          )}
        </div>
      </details>

      <div className="linha-campos">
        <div className="campo">
          <label>Estoque mínimo</label>
          <input type="number" min="0" value={form.estoqueMinimo} onChange={mudar('estoqueMinimo')} placeholder="5" />
        </div>
        <div className="campo">
          <label>Categoria</label>
          <select
            value={categoriaNova ? '__nova__' : form.categoria}
            onChange={(e) => {
              if (e.target.value === '__nova__') {
                setCategoriaNova(true);
                setForm((atual) => ({ ...atual, categoria: '' }));
              } else {
                setCategoriaNova(false);
                setForm((atual) => ({ ...atual, categoria: e.target.value }));
              }
            }}
          >
            <option value="">Escolha uma categoria</option>
            {form.categoria && !categorias.includes(form.categoria) && !categoriaNova && <option value={form.categoria}>{form.categoria}</option>}
            {categorias.map((categoria) => <option key={categoria} value={categoria}>{categoria}</option>)}
            <option value="__nova__">+ Escrever nova categoria</option>
          </select>
          {categoriaNova && (
            <input
              value={form.categoria}
              onChange={mudar('categoria')}
              placeholder="Nome da nova categoria"
              maxLength="80"
              autoFocus
              required
              style={{ marginTop: 8 }}
            />
          )}
          {categorias.length === 0 && !categoriaNova && <p className="dica">Ainda não há categorias. Escolha “Escrever nova categoria”.</p>}
        </div>
      </div>

      <details className="produto-detalhes" defaultOpen={Boolean(produto && (produto.sku || produto.codigoBarras || produto.marca || produto.fornecedor || produto.localizacao))}>
        <summary><span><Icone nome="ajustes" /> Informações adicionais</span><small>opcional</small></summary>
        <div className="produto-detalhes-corpo">
          <div className="linha-campos">
            <div className="campo"><label>SKU / código interno</label><input value={form.sku} onChange={mudar('sku')} placeholder="Ex: CAM-001" /></div>
            <div className="campo"><label>Código de barras</label><div className="campo-com-acao"><input value={form.codigoBarras} onChange={mudar('codigoBarras')} inputMode="numeric" placeholder="789..." />{suportaLeitorCodigo() && <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setLeitorAberto(true)} aria-label="Ler código de barras com a câmera"><Icone nome="busca" /> Ler</button>}</div></div>
          </div>
          <div className="linha-campos">
            <div className="campo"><label>Marca</label><input value={form.marca} onChange={mudar('marca')} placeholder="Ex: Nike" /></div>
            <div className="campo"><label>Fornecedor</label><select value={form.fornecedorId} onChange={mudar('fornecedorId')}><option value="">Sem fornecedor</option>{fornecedores.map((item) => <option key={item._id} value={item._id}>{item.nome}</option>)}</select></div>
          </div>
          <div className="campo"><label>Localização no estoque</label><input value={form.localizacao} onChange={mudar('localizacao')} placeholder="Ex: Prateleira A · Caixa 2" /></div>
          {fornecedores.length === 0 && <p className="dica">Cadastre fornecedores em Mais → Cadastros para vinculá-los aos produtos.</p>}
        </div>
      </details>

      <label className="caixa-marcar">
        <input
          type="checkbox"
          checked={form.visivelNoCatalogo}
          onChange={mudar('visivelNoCatalogo')}
        />
        <span>Mostrar este produto no catálogo público</span>
      </label>

      <div className="acoes-formulario">
        <button type="button" className="btn btn-secundario" onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primario" disabled={salvando || otimizandoFoto}>
          {otimizandoFoto ? 'Preparando foto...' : salvando ? 'Salvando...' : produto ? 'Salvar alterações' : 'Cadastrar produto'}
        </button>
      </div>

      <LeitorCodigoBarras
        aberto={leitorAberto}
        aoLer={(codigo) => { setForm((f) => ({ ...f, codigoBarras: codigo })); setLeitorAberto(false); }}
        aoFechar={() => setLeitorAberto(false)}
      />
    </form>
  );
}
