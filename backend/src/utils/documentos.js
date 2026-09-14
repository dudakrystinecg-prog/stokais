/* Validação de CNPJ (formato + dígitos verificadores). */

/** Só os números do CNPJ. */
export const soDigitos = (v) => String(v ?? '').replace(/\D/g, '');

/** Formata 14 dígitos como 00.000.000/0000-00 (para exibir). */
export const formatarCNPJ = (v) => {
  const d = soDigitos(v).padStart(14, '0').slice(0, 14);
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
};

/** true se o CNPJ é válido (14 dígitos e dígitos verificadores corretos). */
export const cnpjValido = (valor) => {
  const c = soDigitos(valor);
  if (c.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(c)) return false; // todos iguais (00000000000000...)

  const digito = (base) => {
    let soma = 0;
    let peso = base.length - 7;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * peso;
      peso = peso === 2 ? 9 : peso - 1;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };

  const d1 = digito(c.slice(0, 12));
  const d2 = digito(c.slice(0, 12) + d1);
  return c.slice(12) === `${d1}${d2}`;
};
