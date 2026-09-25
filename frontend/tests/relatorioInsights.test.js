import test from 'node:test';
import assert from 'node:assert/strict';
import {
  custoInvestidoProduto,
  estoqueInvestidoTotal,
  enriquecerSemGiro,
  gerarSugestoes,
} from '../src/utils/relatorioInsights.js';

test('custo investido usa custo do produto quando não há variações', () => {
  assert.equal(custoInvestidoProduto({ precoCusto: 10, quantidadeEstoque: 3 }), 30);
});

test('custo investido usa o custo de cada variação quando há variações', () => {
  const produto = {
    precoCusto: 999, // deve ser ignorado quando há variações
    variantes: [
      { precoCusto: 10, quantidadeEstoque: 2 }, // 20
      { precoCusto: 5.5, quantidadeEstoque: 4 }, // 22
    ],
  };
  assert.equal(custoInvestidoProduto(produto), 42);
});

test('estoque investido total soma sem erro de ponto flutuante', () => {
  const produtos = [
    { precoCusto: 0.1, quantidadeEstoque: 3 }, // 0,30
    { precoCusto: 0.2, quantidadeEstoque: 3 }, // 0,60
  ];
  assert.equal(estoqueInvestidoTotal(produtos), 0.9);
});

test('enriquecer sem giro distingue nunca vendido de sem vender há N dias', () => {
  const parados = [
    { id: '1', nome: 'A', quantidadeEstoque: 5, nuncaVendido: true, diasSemVender: 40 },
    { id: '2', nome: 'B', quantidadeEstoque: 2, nuncaVendido: false, diasSemVender: 33 },
  ];
  const produtos = [
    { _id: '1', precoCusto: 10, quantidadeEstoque: 5 },
    { _id: '2', precoCusto: 20, quantidadeEstoque: 2 },
  ];
  const resultado = enriquecerSemGiro(parados, produtos);
  assert.equal(resultado[0].rotuloGiro, 'Nunca vendido');
  assert.equal(resultado[0].custoInvestido, 50);
  assert.equal(resultado[1].rotuloGiro, 'Sem vender há 33 dias');
  assert.equal(resultado[1].custoInvestido, 40);
});

test('sugestões: sem dados suficientes não gera alarme', () => {
  const sugestoes = gerarSugestoes({
    relatorio: { resumo: { numeroVendas: 1, faturamento: 100, lucroBruto: 5 }, produtos: [{ nome: 'X', faturamento: 100 }] },
    estatisticas: { estoqueBaixo: [], produtosParados: [] },
  });
  // 1 venda só (< minVendas): não sugere margem nem concentração; sem estoque baixo/parado.
  assert.equal(sugestoes.length, 0);
});

test('sugestões: estoque baixo e parado sempre aparecem', () => {
  const sugestoes = gerarSugestoes({
    relatorio: { resumo: { numeroVendas: 0, faturamento: 0, lucroBruto: 0 }, produtos: [] },
    estatisticas: { estoqueBaixo: [{ id: '1' }], produtosParados: [{ id: '2' }, { id: '3' }] },
  });
  const tipos = sugestoes.map((s) => s.tipo);
  assert.ok(tipos.includes('estoque-baixo'));
  assert.ok(tipos.includes('estoque-parado'));
});

test('sugestões: concentração e margem baixa com volume suficiente', () => {
  const sugestoes = gerarSugestoes({
    relatorio: {
      resumo: { numeroVendas: 10, faturamento: 1000, lucroBruto: 100 }, // margem 10% (<15%)
      produtos: [{ nome: 'Campeão', faturamento: 700 }, { nome: 'Outro', faturamento: 300 }], // 70%
    },
    estatisticas: { estoqueBaixo: [], produtosParados: [] },
  });
  const tipos = sugestoes.map((s) => s.tipo);
  assert.ok(tipos.includes('concentracao'));
  assert.ok(tipos.includes('margem-baixa'));
});

test('sugestões: contas atrasadas só quando o financeiro traz o dado', () => {
  const base = {
    relatorio: { resumo: { numeroVendas: 0, faturamento: 0, lucroBruto: 0 }, produtos: [] },
    estatisticas: { estoqueBaixo: [], produtosParados: [] },
  };
  assert.equal(gerarSugestoes(base).length, 0);
  const comFinanceiro = gerarSugestoes({ ...base, financeiro: { aReceber: { atrasado: 150 } } });
  assert.equal(comFinanceiro.length, 1);
  assert.equal(comFinanceiro[0].tipo, 'atrasados');
});
