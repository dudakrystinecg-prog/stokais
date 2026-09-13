import { dinheiro, urlImagem } from '../api/client.js';
import Icone from './Icone.jsx';

/**
 * Cartão de um produto na tela privada do dono.
 * Aqui PODE mostrar custo e lucro - so o dono ve esta tela.
 */
export default function CartaoProduto({ produto, aoEditar, aoVender, aoExcluir, aoGerarCard }) {
  const lucro = produto.precoVenda - produto.precoCusto;
  const semEstoque = produto.quantidadeEstoque === 0;
  const estoqueBaixo = produto.quantidadeEstoque > 0 && produto.quantidadeEstoque <= 5;

  return (
    <article className="cartao produto-cartao">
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
      </div>

      <div className="produto-corpo">
        <h3>{produto.nome}</h3>
        {produto.legenda && <p className="produto-legenda">{produto.legenda}</p>}

        <div className="produto-numeros">
          <div>
            <small>Custo</small>
            <strong>{dinheiro(produto.precoCusto)}</strong>
          </div>
          <div>
            <small>Venda</small>
            <strong>{dinheiro(produto.precoVenda)}</strong>
          </div>
          <div className={`destaque-lucro ${lucro < 0 ? 'negativo' : ''}`}>
            <small>Lucro</small>
            <strong>{dinheiro(lucro)}</strong>
          </div>
        </div>

        <div className="produto-estoque">
          <span>
            <Icone nome="caixa" /> {produto.quantidadeEstoque} em estoque
          </span>
          <span>
            <Icone nome="certo" /> {produto.quantidadeVendida} vendidos
          </span>
        </div>

        <div className="produto-acoes">
          <button className="btn btn-sucesso btn-pequeno" onClick={() => aoVender(produto)} disabled={semEstoque}>
            Vender
          </button>
          <button className="btn btn-secundario btn-pequeno" onClick={() => aoGerarCard(produto)}>
            <Icone nome="imagem" /> Gerar card
          </button>
          <button
            className="btn btn-secundario btn-pequeno btn-icone"
            onClick={() => aoEditar(produto)}
            aria-label="Editar produto"
            title="Editar"
          >
            <Icone nome="editar" />
          </button>
          <button
            className="btn btn-perigo btn-pequeno btn-icone"
            onClick={() => aoExcluir(produto)}
            aria-label="Excluir produto"
            title="Excluir"
          >
            <Icone nome="lixeira" />
          </button>
        </div>
      </div>
    </article>
  );
}
