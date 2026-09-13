import { useState, useEffect } from 'react';
import { api, lerErro, dinheiro, urlImagem } from '../api/client.js';
import Aviso from './Aviso.jsx';
import Icone from './Icone.jsx';

const VAZIO = {
  nome: '',
  legenda: '',
  precoCusto: '',
  precoVenda: '',
  quantidadeEstoque: '',
  categoria: '',
  visivelNoCatalogo: true,
};

/** Formulário de cadastrar ou editar um produto (funcionalidade 2). */
export default function FormularioProduto({ produto, aoSalvar, aoCancelar }) {
  const [form, setForm] = useState(VAZIO);
  const [foto, setFoto] = useState(null);
  const [previa, setPrevia] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  /* Se estiver editando, preenche o formulário com os dados atuais. */
  useEffect(() => {
    if (produto) {
      setForm({
        nome: produto.nome || '',
        legenda: produto.legenda || '',
        precoCusto: String(produto.precoCusto ?? ''),
        precoVenda: String(produto.precoVenda ?? ''),
        quantidadeEstoque: String(produto.quantidadeEstoque ?? ''),
        categoria: produto.categoria || '',
        visivelNoCatalogo: produto.visivelNoCatalogo !== false,
      });
      setPrevia(produto.fotoUrl ? urlImagem(produto.fotoUrl) : '');
    } else {
      setForm(VAZIO);
      setPrevia('');
    }
    setFoto(null);
    setErro('');
  }, [produto]);

  const mudar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [campo]: valor }));
  };

  const escolherFoto = (e) => {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    if (arquivo.size > 5 * 1024 * 1024) {
      setErro('A imagem é muito grande. Escolha uma de até 5 MB.');
      return;
    }
    setErro('');
    setFoto(arquivo);
    setPrevia(URL.createObjectURL(arquivo)); // mostra a prévia antes de enviar
  };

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
      Object.entries(form).forEach(([chave, valor]) => dados.append(chave, valor));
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
            {previa ? 'Trocar foto' : 'Escolher foto'}
            <input type="file" accept="image/*" onChange={escolherFoto} hidden />
          </label>
        </div>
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
        <p className="dica">Este texto aparece no catálogo público e no PDF.</p>
      </div>

      <div className="linha-campos">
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
      </div>

      {/* Resultado do cálculo automático */}
      <div className={`painel-lucro ${lucro < 0 ? 'negativo' : ''}`}>
        <div>
          <small>Lucro por unidade</small>
          <strong>{dinheiro(lucro)}</strong>
        </div>
        <div>
          <small>Margem</small>
          <strong>{margem}%</strong>
        </div>
      </div>

      <div className="linha-campos">
        <div className="campo">
          <label>Quantidade em estoque</label>
          <input
            type="number"
            min="0"
            value={form.quantidadeEstoque}
            onChange={mudar('quantidadeEstoque')}
            placeholder="0"
          />
        </div>
        <div className="campo">
          <label>Categoria</label>
          <input
            value={form.categoria}
            onChange={mudar('categoria')}
            placeholder="Ex: Maquiagem"
          />
        </div>
      </div>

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
        <button type="submit" className="btn btn-primario" disabled={salvando}>
          {salvando ? 'Salvando...' : produto ? 'Salvar alterações' : 'Cadastrar produto'}
        </button>
      </div>
    </form>
  );
}
