/**
 * LOGO DO STOKAIS
 * Simbolo: três barras crescentes (estoque que vira lucro)
 * dentro de um quadrado arredondado.
 */
export function MarcaStokais({ className = 'logo-marca' }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--cor-primaria)" />
      <rect x="8" y="17" width="4" height="7" rx="1.2" fill="var(--cor-sobre-primaria)" />
      <rect x="14" y="12.5" width="4" height="11.5" rx="1.2" fill="var(--cor-sobre-primaria)" />
      <rect x="20" y="8" width="4" height="16" rx="1.2" fill="var(--cor-sobre-primaria)" />
    </svg>
  );
}

export default function Logo({ semNome = false }) {
  return (
    <span className="logo-stokais">
      <MarcaStokais />
      {!semNome && <span className="logo-nome">Stokais</span>}
    </span>
  );
}
