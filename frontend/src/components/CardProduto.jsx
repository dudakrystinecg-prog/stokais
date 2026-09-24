import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { dinheiro } from '../api/client.js';
import { gerarCardProduto } from '../utils/gerarCard.js';
import Modal from './Modal.jsx';
import Icone from './Icone.jsx';

/** O navegador consegue compartilhar ARQUIVOS (não só texto)? */
const podeCompartilharArquivo = (arquivo) => {
  try {
    return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [arquivo] }));
  } catch {
    return false;
  }
};

/**
 * CARD DE PRODUTO
 * Gera a imagem assim que abre, para o botão "Compartilhar" responder
 * na hora (o celular só permite compartilhar logo após o toque).
 */
export default function CardProduto({ produto, aoFechar }) {
  const { usuario } = useAuth();
  const loja = usuario?.loja;
  const [card, setCard] = useState(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [formato, setFormato] = useState('quadrado');
  const urlAtual = useRef(null);

  const aberto = !!produto;

  useEffect(() => {
    if (!produto) return undefined;
    let cancelado = false;
    setCard(null);
    setErro('');
    setAviso('');

    gerarCardProduto(produto, loja, formato)
      .then((resultado) => {
        if (cancelado) return URL.revokeObjectURL(resultado.url);
        urlAtual.current = resultado.url;
        setCard(resultado);
        if (!resultado.fotoCarregou && produto.fotoUrl) {
          setAviso('A foto não pôde ser carregada. Confira sua conexão e gere novamente.');
        }
      })
      .catch((e) => !cancelado && setErro(e.message || 'Não foi possível gerar o card.'));

    return () => {
      cancelado = true;
      if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
      urlAtual.current = null;
    };
  }, [produto, loja, formato]);

  const linkCatalogo = `${window.location.origin}/catalogo/${usuario?.slug}`;
  const textoProduto = produto
    ? `${produto.nome} ${produto.variantes?.length ? 'a partir de' : 'por'} ${dinheiro(produto.precoVenda)}.\nVeja mais no catálogo: ${linkCatalogo}`
    : '';

  const compartilhavel = card && podeCompartilharArquivo(card.arquivo);
  const dispositivoMovel = navigator.maxTouchPoints > 0;

  const compartilhar = async () => {
    setAviso('');
    try {
      await navigator.share({ files: [card.arquivo], title: produto.nome, text: textoProduto });
    } catch (e) {
      if (e?.name !== 'AbortError') setAviso('Não foi possível abrir o compartilhamento. Baixe a imagem e envie pelo WhatsApp.');
    }
  };

  const salvarNoCelular = async () => {
    setAviso('');
    try {
      // iOS e Android não permitem que um site grave silenciosamente na galeria.
      // A folha nativa oferece "Salvar Imagem" com o arquivo JPEG correto.
      await navigator.share({ files: [card.arquivo], title: card.arquivo.name });
    } catch (e) {
      if (e?.name !== 'AbortError') setAviso('No menu que abrir, escolha “Salvar Imagem” para guardar na galeria.');
    }
  };

  return (
    <Modal aberto={aberto} titulo="Card do produto" aoFechar={aoFechar}>
      {produto && (
        <div className="card-produto-modal">
          <div className="card-formatos" role="group" aria-label="Formato do card">
            <button type="button" className={formato === 'quadrado' ? 'ativo' : ''} onClick={() => setFormato('quadrado')}>
              Quadrado
            </button>
            <button type="button" className={formato === 'story' ? 'ativo' : ''} onClick={() => setFormato('story')}>
              Story 9:16
            </button>
          </div>

          <div className={`card-previa ${formato === 'story' ? 'card-previa-story' : ''}`}>
            {card ? (
              <img src={card.url} alt={`Card de ${produto.nome}`} />
            ) : erro ? (
              <div className="card-previa-estado vermelho">
                <Icone nome="alerta" /> {erro}
              </div>
            ) : (
              <div className="card-previa-estado">
                <div className="girando" />
                <span>Gerando card...</span>
              </div>
            )}
          </div>

          {card && (
            <p className="card-info">
              {formato === 'story' ? 'Story' : 'Imagem quadrada'} {card.largura}×{card.altura} · pronta para compartilhar
            </p>
          )}

          {aviso && (
            <div className="aviso aviso-alerta">
              <Icone nome="alerta" />
              <span>{aviso}</span>
            </div>
          )}

          {produto.quantidadeEstoque === 0 && (
            <div className="aviso aviso-info">
              <Icone nome="alerta" />
              <span>Este produto está esgotado. O card funciona, mas avise o cliente sobre a disponibilidade.</span>
            </div>
          )}

          <div className="card-acoes">
            {compartilhavel && (
              <button className="btn btn-primario btn-grande" onClick={compartilhar}>
                <Icone nome="compartilhar" /> Compartilhar
              </button>
            )}
            {dispositivoMovel && compartilhavel ? (
              <button className="btn btn-secundario btn-grande" onClick={salvarNoCelular}>
                <Icone nome="baixar" /> Salvar imagem
              </button>
            ) : (
              <a
                className={`btn ${compartilhavel ? 'btn-secundario' : 'btn-primario'} btn-grande ${card ? '' : 'desativado'}`}
                href={card?.url}
                download={card?.arquivo.name}
                aria-disabled={!card}
                onClick={(e) => !card && e.preventDefault()}
              >
                <Icone nome="baixar" /> Baixar imagem
              </a>
            )}
          </div>

          {card && !compartilhavel && (
            <p className="dica card-dica">
              Este navegador não envia imagens direto para outros apps. Baixe a imagem e anexe no WhatsApp,
              ou abra o Stokais pelo celular para compartilhar com um toque.
            </p>
          )}

          <a
            className="btn btn-fantasma btn-bloco btn-pequeno"
            href={`https://wa.me/?text=${encodeURIComponent(textoProduto)}`}
            target="_blank"
            rel="noreferrer"
          >
            <Icone nome="mensagem" /> Enviar só o texto com o link no WhatsApp
          </a>
        </div>
      )}
    </Modal>
  );
}
