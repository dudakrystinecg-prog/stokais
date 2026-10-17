import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comporLucroVenda } from '../src/utils/relatorioFinanceiro.js';

test('composicao do lucro separa margem dos produtos e custos da venda', () => {
  const composicao = comporLucroVenda({
    subtotalProdutos: 310,
    faturamento: 300,
    desconto: 20,
    freteCobrado: 10,
    custoFrete: 8,
    outrosCustos: 5,
    taxaPagamento: 7,
    lucro: 130,
    itens: [
      { precoCustoUnitario: 50, quantidade: 2 },
      { precoCustoUnitario: 50, quantidade: 1 },
    ],
  });

  assert.deepEqual(composicao, {
    subtotalProdutos: 310,
    custoProdutos: 150,
    margemProdutos: 160,
    lucroProdutos: 140,
    desconto: 20,
    acrescimo: 0,
    freteCobrado: 10,
    custoFrete: 8,
    outrosCustos: 5,
    taxaPagamento: 7,
    faturamento: 300,
    lucroFinal: 130,
    divergencia: 0,
  });
});

test('composicao considera venda acima do preco cadastrado como acrescimo', () => {
  const composicao = comporLucroVenda({
    subtotalProdutos: 50,
    faturamento: 70,
    acrescimo: 20,
    lucro: 40,
    precoCustoUnitario: 30,
    quantidade: 1,
  });

  assert.equal(composicao.margemProdutos, 20);
  assert.equal(composicao.lucroProdutos, 40);
  assert.equal(composicao.acrescimo, 20);
  assert.equal(composicao.lucroFinal, 40);
  assert.equal(composicao.divergencia, 0);
});

test('composicao sinaliza registro historico inconsistente sem alterar dados', () => {
  const composicao = comporLucroVenda({
    faturamento: 100,
    lucro: 80,
    precoCustoUnitario: 30,
    quantidade: 1,
  });

  assert.equal(composicao.lucroFinal, 70);
  assert.equal(composicao.divergencia, 10);
});
