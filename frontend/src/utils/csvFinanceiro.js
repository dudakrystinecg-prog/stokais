/**
 * EXPORTAÇÃO CSV DO FINANCEIRO (helpers reutilizáveis)
 *
 * Funções puras que transformam a resposta de /financeiro em CSV, reutilizando
 * o serializador comum. Não fazem requisições e não dependem do DOM.
 *
 * Observação: se o endpoint entregar apenas TOTAIS de entradas/saídas (sem os
 * lançamentos detalhados), não inventamos linhas — exportamos só o que existe
 * (contas a receber / a pagar) e o chamador informa a limitação.
 */
import { serializarCsv, dinheiroCsv, dataCsv } from './gerarCsv.js';

const SITUACAO_RECEBER = { atrasado: 'Atrasado', hoje: 'Vence hoje', aVencer: 'A vencer', aberto: 'Em aberto' };
const SITUACAO_PAGAR = { atrasado: 'Atrasada', hoje: 'Vence hoje', aVencer: 'A vencer', aberto: 'Em aberto' };

/** CSV das contas a receber (fiado e parcelas em aberto). */
export const csvContasReceber = (financeiro) => {
  const itens = financeiro?.aReceber?.itens || [];
  const colunas = [
    { titulo: 'Cliente', valor: (i) => i.cliente || '' },
    { titulo: 'Produto', valor: (i) => i.nomeProduto || '' },
    { titulo: 'Forma', valor: (i) => i.forma || '' },
    { titulo: 'Valor', valor: (i) => dinheiroCsv(i.valor) },
    { titulo: 'Recebido', valor: (i) => dinheiroCsv(i.recebido) },
    { titulo: 'Pendente', valor: (i) => dinheiroCsv(i.pendente) },
    { titulo: 'Vencimento', valor: (i) => dataCsv(i.vencimento) },
    { titulo: 'Situação', valor: (i) => SITUACAO_RECEBER[i.status] || i.status || '' },
  ];
  return serializarCsv(itens, colunas);
};

/**
 * CSV das contas a pagar. Tolerante ao formato (o financeiro é de outro
 * domínio): usa os campos que existirem, com rótulos claros.
 */
export const csvContasPagar = (financeiro) => {
  const itens = financeiro?.aPagar?.itens || [];
  const colunas = [
    { titulo: 'Fornecedor', valor: (i) => i.fornecedor || i.nomeFornecedor || '' },
    { titulo: 'Descrição', valor: (i) => i.descricao || i.nomeProduto || '' },
    { titulo: 'Valor', valor: (i) => dinheiroCsv(i.valor ?? i.total) },
    { titulo: 'Pago', valor: (i) => dinheiroCsv(i.pago ?? 0) },
    { titulo: 'Pendente', valor: (i) => dinheiroCsv(i.pendente ?? ((i.valor ?? i.total ?? 0) - (i.pago ?? 0))) },
    { titulo: 'Vencimento', valor: (i) => dataCsv(i.vencimento) },
    { titulo: 'Situação', valor: (i) => SITUACAO_PAGAR[i.status] || i.status || '' },
  ];
  return serializarCsv(itens, colunas);
};

/** Há dados para exportar em cada bloco? */
export const temContasReceber = (financeiro) => (financeiro?.aReceber?.itens?.length || 0) > 0;
export const temContasPagar = (financeiro) => (financeiro?.aPagar?.itens?.length || 0) > 0;
