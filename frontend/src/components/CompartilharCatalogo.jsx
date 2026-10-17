import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import Icone from './Icone.jsx';

const CHAVE_MENSAGEM = 'stokais:mensagem-catalogo';

const mensagemPadrao = (nomeLoja) =>
  `Olá! Confira o catálogo da ${nomeLoja || 'minha loja'} com os produtos disponíveis. É só escolher e me chamar por aqui 😊`;

/** Copia texto, com alternativa para navegadores antigos. */
export const copiarTexto = async (texto) => {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const campo = document.createElement('textarea');
    campo.value = texto;
    campo.setAttribute('readonly', '');
    campo.style.position = 'fixed';
    campo.style.opacity = '0';
    document.body.appendChild(campo);
    campo.select();
    const ok = document.execCommand('copy');
    campo.remove();
    return ok;
  }
};

/**
 * COMPARTILHAR O CATÁLOGO
 * Para mostrar TUDO ao cliente: um link que abre o catálogo completo.
 * O link vai sempre na última linha da mensagem, porque o WhatsApp
 * monta a pré-visualização (foto + nome da loja) a partir dele.
 *
 * compacto: versão enxuta para o topo da tela de produtos.
 */
export default function CompartilharCatalogo({ compacto = false, aoBaixarPdf, gerandoPdf = false }) {
  const { usuario } = useAuth();
  const nomeLoja = usuario?.loja?.nome || usuario?.nome;
  const link = `${window.location.origin}/catalogo/${usuario?.slug}`;
  // A versão na URL faz o WhatsApp buscar novamente a prévia quando a capa muda,
  // em vez de reutilizar indefinidamente uma imagem antiga do cache.
  const versaoPreview = useMemo(() => Date.now().toString(36), [usuario?.slug, usuario?.loja?.capaUrl]);
  const linkCompartilhamento = `${link}?preview=${versaoPreview}`;

  const [mensagem, setMensagem] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_MENSAGEM) || mensagemPadrao(nomeLoja);
    } catch {
      return mensagemPadrao(nomeLoja);
    }
  });
  const [editando, setEditando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE_MENSAGEM, mensagem);
    } catch {
      /* navegador sem armazenamento: segue sem salvar */
    }
  }, [mensagem]);

  const textoFinal = `${mensagem.trim()}\n\n${linkCompartilhamento}`;
  const linkWhatsapp = `https://wa.me/?text=${encodeURIComponent(textoFinal)}`;

  const copiar = async () => {
    if (await copiarTexto(linkCompartilhamento)) {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2200);
    }
  };

  if (!usuario?.catalogoAtivo) {
    return (
      <div className="aviso aviso-alerta">
        <Icone nome="alerta" />
        <span>Seu catálogo público está desativado. Ative em Minha loja para compartilhar.</span>
      </div>
    );
  }

  if (compacto) {
    return (
      <div className="compartilhar-compacto">
        <div className="compartilhar-compacto-texto">
          <Icone nome="compartilhar" />
          <span>
            <strong>Catálogo completo</strong>
            <small>{link.replace(/^https?:\/\//, '')}</small>
          </span>
        </div>
        <div className="compartilhar-compacto-botoes">
          <button className={`btn btn-primario btn-pequeno ${copiado ? 'copiado' : ''}`} onClick={copiar}>
            <Icone nome={copiado ? 'certo' : 'copiar'} />
            {copiado ? 'Link copiado' : 'Copiar link'}
          </button>
          <a className="btn btn-whatsapp btn-pequeno" href={linkWhatsapp} target="_blank" rel="noreferrer">
            <Icone nome="mensagem" /> WhatsApp
          </a>
        </div>
      </div>
    );
  }

  return (
    <section className="cartao compartilhar">
      <div className="compartilhar-topo">
        <span className="compartilhar-icone">
          <Icone nome="compartilhar" />
        </span>
        <div>
          <h2>Compartilhe seu catálogo</h2>
          <p>
            O cliente vê foto, nome, preço de venda e descrição.{' '}
            <strong>Custo e lucro nunca aparecem.</strong>
          </p>
        </div>
      </div>

      <div className="caixa-link">
        <code>{link}</code>
        <a href={link} target="_blank" rel="noreferrer" className="btn btn-fantasma btn-pequeno" aria-label="Abrir catálogo">
          <Icone nome="olho" />
        </a>
      </div>

      <div className="compartilhar-botoes">
        <button className={`btn btn-primario btn-grande ${copiado ? 'copiado' : ''}`} onClick={copiar}>
          <Icone nome={copiado ? 'certo' : 'copiar'} />
          {copiado ? 'Link copiado!' : 'Copiar link do catálogo'}
        </button>
        <a className="btn btn-whatsapp btn-grande" href={linkWhatsapp} target="_blank" rel="noreferrer">
          <Icone nome="mensagem" /> Enviar no WhatsApp
        </a>
      </div>

      <div className="mensagem-pronta">
        <div className="mensagem-pronta-topo">
          <span>Mensagem que vai junto</span>
          <button className="btn btn-fantasma btn-pequeno" onClick={() => setEditando((v) => !v)}>
            <Icone nome={editando ? 'certo' : 'editar'} /> {editando ? 'Pronto' : 'Editar'}
          </button>
        </div>

        {editando ? (
          <>
            <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={500} rows={3} autoFocus />
            <button className="btn btn-fantasma btn-pequeno" onClick={() => setMensagem(mensagemPadrao(nomeLoja))}>
              Restaurar mensagem padrão
            </button>
          </>
        ) : (
          <div className="balao-whatsapp">
            <p>{mensagem}</p>
            <p className="balao-link">{link}</p>
          </div>
        )}
        <p className="dica">O link fica sempre no final: é ele que gera a prévia com a foto e o nome da loja.</p>
      </div>

      {aoBaixarPdf && (
        <div className="compartilhar-extra">
          <button className="btn btn-secundario btn-pequeno" onClick={aoBaixarPdf} disabled={gerandoPdf}>
            <Icone nome="documento" /> {gerandoPdf ? 'Gerando PDF...' : 'Baixar catálogo em PDF'}
          </button>
        </div>
      )}
    </section>
  );
}
