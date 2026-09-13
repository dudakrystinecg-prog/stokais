/** Caixinha colorida de mensagem: erro, sucesso, info ou alerta. */
export default function Aviso({ tipo = 'info', children }) {
  if (!children) return null;
  return <div className={`aviso aviso-${tipo}`}>{children}</div>;
}
