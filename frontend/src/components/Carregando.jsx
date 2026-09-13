export default function Carregando({ texto = 'Carregando...' }) {
  return (
    <div className="carregando">
      <div className="girando" />
      <p>{texto}</p>
    </div>
  );
}
