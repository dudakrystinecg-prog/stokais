import { useEffect, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import Aviso from './Aviso.jsx';

/** O navegador tem leitor nativo de código de barras? (Chrome/Android; Safari não). */
export const suportaLeitorCodigo = () => typeof window !== 'undefined' && 'BarcodeDetector' in window;

const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'codabar'];

/**
 * LEITOR DE CÓDIGO DE BARRAS (reutilizável)
 *
 * Usa a API nativa BarcodeDetector (sem biblioteca pesada). A câmera só é
 * pedida quando o leitor abre, e é SEMPRE encerrada ao fechar, ao ler um
 * código ou ao desmontar. Requer HTTPS ou localhost. Se não houver suporte
 * ou permissão, mostra mensagem clara para digitar manualmente.
 *
 * Props: { aberto, aoLer(codigo), aoFechar }
 */
export default function LeitorCodigoBarras({ aberto, aoLer, aoFechar }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const loopRef = useRef(null);
  const aoLerRef = useRef(aoLer);
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);

  // Mantém a callback mais recente sem reiniciar a câmera a cada render.
  useEffect(() => { aoLerRef.current = aoLer; }, [aoLer]);

  useEffect(() => {
    if (!aberto) return undefined;
    let cancelado = false;
    setErro('');
    setLendo(false);

    const parar = () => {
      if (loopRef.current) { cancelAnimationFrame(loopRef.current); loopRef.current = null; }
      if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
      if (videoRef.current) videoRef.current.srcObject = null;
    };

    if (!suportaLeitorCodigo()) {
      setErro('Seu navegador não tem leitor de código de barras. Digite o código manualmente.');
      return parar;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setErro('A câmera não está disponível aqui (precisa de HTTPS). Digite o código manualmente.');
      return parar;
    }

    let detector;
    try {
      detector = new window.BarcodeDetector({ formats: FORMATOS });
    } catch {
      setErro('Não foi possível iniciar o leitor. Digite o código manualmente.');
      return parar;
    }

    const iniciar = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (cancelado) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) { parar(); return; }
        video.srcObject = stream;
        await video.play();
        setLendo(true);

        const tick = async () => {
          if (cancelado || !videoRef.current) return;
          try {
            const codigos = await detector.detect(videoRef.current);
            if (codigos && codigos.length && codigos[0].rawValue) {
              const valor = String(codigos[0].rawValue).trim();
              parar();
              setLendo(false);
              aoLerRef.current?.(valor);
              return;
            }
          } catch { /* quadro ainda não pronto; tenta no próximo */ }
          loopRef.current = requestAnimationFrame(tick);
        };
        loopRef.current = requestAnimationFrame(tick);
      } catch (e) {
        if (e?.name === 'NotAllowedError') setErro('Permissão da câmera negada. Você pode digitar o código manualmente.');
        else setErro('Não foi possível abrir a câmera. Digite o código manualmente.');
        parar();
      }
    };

    iniciar();
    return () => { cancelado = true; parar(); };
  }, [aberto]);

  return (
    <Modal aberto={aberto} titulo="Ler código de barras" aoFechar={aoFechar}>
      {erro ? (
        <Aviso tipo="alerta">{erro}</Aviso>
      ) : (
        <>
          <p className="dica" style={{ marginBottom: 12 }}>Aponte a câmera para o código de barras do produto.</p>
          <div className="leitor-codigo">
            <video ref={videoRef} muted playsInline aria-label="Câmera para leitura de código de barras" />
            {lendo && <div className="leitor-mira" aria-hidden="true" />}
          </div>
        </>
      )}
      <div className="acoes-formulario">
        <button type="button" className="btn btn-secundario btn-bloco" onClick={aoFechar}>Fechar</button>
      </div>
    </Modal>
  );
}
