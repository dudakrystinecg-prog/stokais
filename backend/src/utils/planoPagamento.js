import { valorEmCentavos, repartirCentavos } from './valoresVenda.js';

const erroDeEntrada = (mensagem) => Object.assign(new Error(mensagem), { status: 400 });

const dataCalendario = (valor, rotulo) => {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) throw erroDeEntrada(`${rotulo} inválido.`);
  const data = new Date(`${valor}T12:00:00.000Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor) throw erroDeEntrada(`${rotulo} inválido.`);
  return data;
};

const proximoMes = (inicio, indice) => {
  const ano = inicio.getUTCFullYear();
  const mes = inicio.getUTCMonth() + indice;
  const diaOriginal = inicio.getUTCDate();
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes, Math.min(diaOriginal, ultimoDia), 12));
};

/** Valores em centavos. O plano sempre soma exatamente o total da venda. */
export const montarPlanoPagamento = (entrada, total, formaPrincipal, dataVenda) => {
  const modo = entrada?.modo || 'imediato';
  if (!['imediato', 'dividido', 'fiado', 'parcelado'].includes(modo)) throw erroDeEntrada('Tipo de pagamento inválido.');
  if (modo === 'imediato') return { modo, partes: [{ formaPagamento: formaPrincipal, valor: total, recebido: total, vencimento: null }] };

  if (modo === 'dividido') {
    if (!Array.isArray(entrada.partes) || entrada.partes.length < 2 || entrada.partes.length > 4) {
      throw erroDeEntrada('Divida o pagamento em duas a quatro partes.');
    }
    const partes = entrada.partes.map((parte) => ({
      formaPagamento: String(parte?.formaPagamento || '').trim(),
      valor: valorEmCentavos(parte?.valor, 'Valor da parte'),
      recebido: valorEmCentavos(parte?.valor, 'Valor da parte'),
      vencimento: null,
    }));
    if (partes.some((parte) => !parte.formaPagamento || parte.valor < 1)) throw erroDeEntrada('Informe a forma e o valor de cada parte.');
    if (partes.reduce((soma, parte) => soma + parte.valor, 0) !== total) {
      throw erroDeEntrada('A soma das partes precisa ser igual ao total da venda.');
    }
    return { modo, partes };
  }

  if (total < 1) throw erroDeEntrada('Um pagamento pendente precisa ter valor maior que zero.');
  if (modo === 'fiado') {
    const vencimento = dataCalendario(entrada.vencimento, 'Vencimento');
    if (vencimento < new Date(new Date(dataVenda).toISOString().slice(0, 10) + 'T12:00:00.000Z')) {
      throw erroDeEntrada('O vencimento não pode ser anterior à venda.');
    }
    return { modo, partes: [{ formaPagamento: formaPrincipal, valor: total, recebido: 0, vencimento }] };
  }

  const quantidade = Number(entrada.parcelas);
  if (!Number.isSafeInteger(quantidade) || quantidade < 2 || quantidade > 24) {
    throw erroDeEntrada('Escolha entre 2 e 24 parcelas.');
  }
  if (total < quantidade) throw erroDeEntrada('Cada parcela precisa ter pelo menos R$ 0,01.');
  const primeiro = dataCalendario(entrada.primeiroVencimento, 'Primeiro vencimento');
  if (primeiro < new Date(new Date(dataVenda).toISOString().slice(0, 10) + 'T12:00:00.000Z')) {
    throw erroDeEntrada('O primeiro vencimento não pode ser anterior à venda.');
  }
  const valores = repartirCentavos(total, Array(quantidade).fill(1));
  return { modo, partes: valores.map((valor, indice) => ({
    formaPagamento: formaPrincipal, valor, recebido: 0, vencimento: proximoMes(primeiro, indice),
  })) };
};
