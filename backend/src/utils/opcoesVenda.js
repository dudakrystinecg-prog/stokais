/* ==========================================================
   OPÇÕES DE VENDA E GASTO (fonte da verdade no backend)
   O frontend tem uma cópia em frontend/src/utils/opcoesVenda.js.
   Se mudar aqui, mude lá também.

   "Outro" fica sempre por último e é o padrão quando nada é escolhido.
   ========================================================== */

export const CANAIS_VENDA = ['WhatsApp', 'Instagram', 'Facebook', 'Pessoalmente', 'Feira', 'Indicação', 'Outro'];

export const FORMAS_PAGAMENTO = [
  'Pix',
  'Dinheiro',
  'Cartão de crédito',
  'Cartão de débito',
  'Transferência',
  'Outro',
];

export const CATEGORIAS_GASTO = [
  'Compra de mercadoria',
  'Embalagem',
  'Frete/entrega',
  'Marketing/anúncios',
  'Transporte',
  'Taxas',
  'Outro',
];

/** Devolve o valor se estiver na lista; senão, 'Outro'. Evita lixo vindo de fora. */
export const normalizarOpcao = (valor, lista) => {
  const v = String(valor ?? '').trim();
  return lista.includes(v) ? v : 'Outro';
};
