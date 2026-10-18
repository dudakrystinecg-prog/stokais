import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** Ajuda curta sob demanda para manter as telas limpas, inclusive no celular. */
export default function AjudaInfo({ titulo = 'Entenda este valor', children, className = '' }) {
  const [aberta, setAberta] = useState(false);
  const referencia = useRef(null);
  const popover = useRef(null);
  const id = useId();
  const [posicao, setPosicao] = useState({});

  useEffect(() => {
    if (!aberta) return undefined;
    const fecharFora = (evento) => {
      if (!referencia.current?.contains(evento.target) && !popover.current?.contains(evento.target)) setAberta(false);
    };
    const fecharEscape = (evento) => {
      if (evento.key === 'Escape') setAberta(false);
    };
    document.addEventListener('pointerdown', fecharFora);
    document.addEventListener('keydown', fecharEscape);
    return () => {
      document.removeEventListener('pointerdown', fecharFora);
      document.removeEventListener('keydown', fecharEscape);
    };
  }, [aberta]);

  useEffect(() => {
    if (!aberta) return undefined;
    const posicionar = () => {
      const caixa = referencia.current?.getBoundingClientRect();
      if (!caixa) return;
      const largura = Math.min(290, window.innerWidth - 24);
      if (window.innerWidth <= 480) {
        setPosicao({ top: '50%', left: '50%', width: largura, transform: 'translate(-50%, -50%)' });
        return;
      }
      const esquerda = Math.min(Math.max(12, caixa.right - largura), window.innerWidth - largura - 12);
      const abaixo = caixa.bottom + 8;
      const topo = abaixo + 170 < window.innerHeight ? abaixo : Math.max(12, caixa.top - 178);
      setPosicao({ top: topo, left: esquerda, width: largura, transform: 'none' });
    };
    posicionar();
    window.addEventListener('resize', posicionar);
    window.addEventListener('scroll', posicionar, true);
    return () => {
      window.removeEventListener('resize', posicionar);
      window.removeEventListener('scroll', posicionar, true);
    };
  }, [aberta]);

  return (
    <span ref={referencia} className={`ajuda-info ${aberta ? 'aberta' : ''} ${className}`.trim()}>
      <button type="button" className="ajuda-info-botao" aria-label={titulo}
        aria-expanded={aberta} aria-controls={id} onClick={() => setAberta((valor) => !valor)}>
        i
      </button>
      {aberta && createPortal(<span ref={popover} id={id} className="ajuda-info-popover" role="note" style={posicao}>
        <strong>{titulo}</strong>
        <span>{children}</span>
      </span>, document.body)}
    </span>
  );
}
