/* ==========================================================
   OPÇÕES DE VENDA E GASTO (cópia do backend)
   Fonte da verdade: backend/src/utils/opcoesVenda.js.
   Se mudar lá, mude aqui também.
   ========================================================== */

export const CANAIS_VENDA = ['WhatsApp', 'Instagram', 'Pessoalmente', 'Feira', 'Indicação', 'Outro'];

export const FORMAS_PAGAMENTO = [
  'Pix',
  'Dinheiro',
  'Cartão de crédito',
  'Cartão de débito',
  'Transferência',
  'Fiado (a prazo)',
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

export const PAGAMENTO_FIADO = 'Fiado (a prazo)';
