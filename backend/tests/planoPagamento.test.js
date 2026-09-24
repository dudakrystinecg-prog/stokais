import test from 'node:test';
import assert from 'node:assert/strict';
import { montarPlanoPagamento } from '../src/utils/planoPagamento.js';

const venda = new Date('2026-09-24T15:00:00.000Z');

test('pagamento comum fica quitado sem opções extras', () => {
  const plano = montarPlanoPagamento(undefined, 12345, 'Pix', venda);
  assert.equal(plano.partes[0].recebido, 12345);
  assert.equal(plano.partes[0].valor, 12345);
});

test('divisão precisa fechar exatamente o valor da venda', () => {
  const plano = montarPlanoPagamento({ modo: 'dividido', partes: [
    { formaPagamento: 'Pix', valor: '60,00' }, { formaPagamento: 'Dinheiro', valor: '40,00' },
  ] }, 10000, 'Pix', venda);
  assert.equal(plano.partes.reduce((soma, parte) => soma + parte.recebido, 0), 10000);
  assert.throws(() => montarPlanoPagamento({ modo: 'dividido', partes: [
    { formaPagamento: 'Pix', valor: '60' }, { formaPagamento: 'Dinheiro', valor: '39' },
  ] }, 10000, 'Pix', venda), /soma das partes/);
});

test('fiado e parcelas mantêm saldo pendente e datas válidas', () => {
  const fiado = montarPlanoPagamento({ modo: 'fiado', vencimento: '2026-10-05' }, 8000, 'Pix', venda);
  assert.equal(fiado.partes[0].recebido, 0);
  assert.equal(fiado.partes[0].valor, 8000);
  const parcelas = montarPlanoPagamento({ modo: 'parcelado', parcelas: 3, primeiroVencimento: '2026-10-31' }, 10000, 'Pix', venda);
  assert.equal(parcelas.partes.reduce((soma, parte) => soma + parte.valor, 0), 10000);
  assert.equal(parcelas.partes[1].vencimento.toISOString().slice(0, 10), '2026-11-30');
  assert.throws(() => montarPlanoPagamento({ modo: 'fiado', vencimento: '2026-02-30' }, 100, 'Pix', venda), /inválido/);
});
