import { useEffect } from 'react';

/** Janelinha que abre por cima da tela (para formulários e confirmacoes). */
export default function Modal({ titulo, aberto, aoFechar, children }) {
  // Trava o rolar da página de tras enquanto o modal esta aberto.
  useEffect(() => {
    if (!aberto) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const aoTeclar = (e) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', aoTeclar);

    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener('keydown', aoTeclar);
    };
  }, [aberto, aoFechar]);

  if (!aberto) return null;

  return (
    <div className="modal-fundo" onClick={aoFechar}>
      <div className="modal-caixa" onClick={(e) => e.stopPropagation()}>
        <div className="modal-titulo">
          <h2>{titulo}</h2>
          <button className="fechar" onClick={aoFechar} aria-label="Fechar">
            &times;
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
