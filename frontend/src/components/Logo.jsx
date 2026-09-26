/** Identidade oficial: símbolo em PNG e nome vetorial com cor adaptável. */
export function MarcaStokais({ className = 'logo-marca' }) {
  return <img className={className} src="/marca/icone-512.png" alt="" aria-hidden="true" />;
}

export default function Logo({ semNome = false }) {
  return (
    <span className="logo-stokais">
      <MarcaStokais />
      {!semNome && <span className="logo-nome" role="img" aria-label="Stokais" />}
    </span>
  );
}
