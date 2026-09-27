import { dinheiro, urlImagem } from '../api/client.js';
import Icone from './Icone.jsx';

/**
 * Cartão de um produto na tela privada do dono.
 * Aqui PODE mostrar custo e lucro - so o dono ve esta tela.
 */
export default function CartaoProduto({ produto, aoEditar, aoVender, aoExcluir, aoGerarCard, aoDetalhar, selecionavel = false, selecionado = false, aoAlternarSelecao }) {
  const lucro = produto.precoVenda - produto.precoCusto;
  const semEstoque = produto.quantidadeEstoque === 0;
  const estoqueBaixo = produto.quantidadeEstoque > 0 && produto.quantidadeEstoque <= (produto.estoqueMinimo ?? 5);

  return (
    <article className={`cartao produto-cartao ${selecionavel && selecionado ? 'produto-selecionado' : ''}`}>
      {selecionavel && (
        <label className="produto-selecao" title="Selecionar para edição em massa">
          <input
            type="checkbox"
            checked={selecionado}
            onChange={() => aoAlternarSelecao?.(produto._id)}
            aria-label={`Selecionar ${produto.nome}`}
          />
        </label>
      )}
      <div className="produto-foto">
        {produto.fotoUrl ? (
          <img src={urlImagem(produto.fotoUrl)} alt={produto.nome} loading="lazy" />
        ) : (
          <div className="sem-foto">
            <Icone nome="camera" />
          </div>
        )}

        {semEstoque && <span className="selo selo-esgotado">Esgotado</span>}
        {estoqueBaixo && <span className="selo selo-baixo">Restam {produto.quantidadeEstoque}</span>}
        {!produto.visivelNoCatalogo && <span className="selo selo-oculto">Oculto</span>}
        {produto.arquivado && <span className="selo selo-arquivado">Arquivado</span>}
      </div>

      <div className="produto-corpo">
        <button className="produto-titulo-link" onClick={() => aoDetalhar(produto)}><h3>{produto.nome}</h3><small>Ver ficha e histórico</small></button>
        {(produto.sku || produto.marca || produto.categoria) && (
          <div className="produto-identificadores">
            {produto.sku && <span>SKU {produto.sku}</span>}
            {produto.marca && <span>{produto.marca}</span>}
            {produto.categoria && <span>{produto.categoria}</span>}
          </div>
        )}
        {produto.legenda && <p className="produto-legenda">{produto.legenda}</p>}

        <div className="produto-numeros">
          <div>
            <small>{produto.variantes?.length ? 'Custo ref.' : 'Custo'}</small>
            <strong>{dinheiro(produto.precoCusto)}</strong>
          </div>
          <div>
            <small>{produto.variantes?.length ? 'Venda desde' : 'Venda'}</small>
            <strong>{dinheiro(produto.precoVenda)}</strong>
          </div>
          <div className={`destaque-lucro ${lucro < 0 ? 'negativo' : ''}`}>
            <small>{produto.variantes?.length ? 'Lucro ref.' : 'Lucro'}</small>
            <strong>{dinheiro(lucro)}</strong>
          </div>
        </div>

        <div className="produto-estoque">
          <span>
            <Icone nome="caixa" /> {produto.quantidadeEstoque} {produto.unidade || 'un'} em estoque
          </span>
          <span>
            <Icone nome="certo" /> {produto.quantidadeVendida} vendidos
          </span>
        </div>

        <div className="produto-acoes">
          <button className="btn btn-sucesso btn-pequeno" onClick={() => aoVender(produto)} disabled={semEstoque || produto.arquivado}>
            Vender
          </button>
          {aoGerarCard && <button className="btn btn-secundario btn-pequeno" onClick={() => aoGerarCard(produto)}>
            <Icone nome="imagem" /> Gerar card
          </button>}
          <button
            className="btn btn-secundario btn-pequeno btn-icone"
            onClick={() => aoEditar(produto)}
            aria-label="Editar produto"
            title="Editar"
          >
            <Icone nome="editar" />
          </button>
          <button
            className={`${produto.arquivado ? 'btn btn-secundario' : 'btn btn-perigo'} btn-pequeno btn-icone`}
            onClick={() => aoExcluir(produto)}
            aria-label={produto.arquivado ? 'Restaurar produto' : 'Arquivar produto'}
            title={produto.arquivado ? 'Restaurar' : 'Arquivar'}
          >
            <Icone nome={produto.arquivado ? 'recarregar' : 'caixa'} />
          </button>
        </div>
      </div>
    </article>
  );
}
