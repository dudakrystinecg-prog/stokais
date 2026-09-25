import test from 'node:test';
import assert from 'node:assert/strict';
import { analisarCsv, montarImportacao, csvDeErros, paraNumero, paraBooleano } from '../src/utils/csvProdutos.js';

test('parser respeita aspas, ; e quebras de linha dentro do campo', () => {
  const texto = 'a;b;c\r\n"tem;ponto";"linha\nquebrada";"aspas ""dentro"""';
  const linhas = analisarCsv(texto);
  assert.deepEqual(linhas[0], ['a', 'b', 'c']);
  assert.deepEqual(linhas[1], ['tem;ponto', 'linha\nquebrada', 'aspas "dentro"']);
});

test('parser remove BOM e ignora linhas vazias', () => {
  const texto = '﻿Nome;Preço\n\nA;10\n';
  const linhas = analisarCsv(texto);
  assert.equal(linhas.length, 2);
  assert.deepEqual(linhas[0], ['Nome', 'Preço']);
  assert.deepEqual(linhas[1], ['A', '10']);
});

test('paraNumero aceita vírgula e milhar; rejeita lixo', () => {
  assert.equal(paraNumero('10,00'), 10);
  assert.equal(paraNumero('1.234,50'), 1234.5);
  assert.equal(paraNumero('20'), 20);
  assert.equal(paraNumero('abc'), null);
  assert.equal(paraNumero(''), null);
});

test('paraBooleano entende sim/não e usa padrão quando vazio', () => {
  assert.equal(paraBooleano('Sim'), true);
  assert.equal(paraBooleano('não'), false);
  assert.equal(paraBooleano('', true), true);
  assert.equal(paraBooleano('', false), false);
});

test('arquivo vazio e só-cabeçalho retornam erro', () => {
  assert.ok(montarImportacao('').erro);
  assert.ok(montarImportacao('﻿Nome;Preço\n').erro);
});

test('cabeçalho sem coluna Nome é rejeitado', () => {
  const r = montarImportacao('Preço;Estoque\n10;5');
  assert.ok(r.erro && /Nome/.test(r.erro));
});

test('mapeia cabeçalhos conhecidos e lista desconhecidos', () => {
  const texto = 'Nome;Custo;Preço;Estoque;Coluna Estranha\nBatom;10,00;20,00;5;xyz';
  const r = montarImportacao(texto);
  assert.deepEqual(r.desconhecidas, ['coluna estranha']);
  assert.equal(r.itens.length, 1);
  const item = r.itens[0];
  assert.equal(item.nome, 'Batom');
  assert.equal(item.precoCusto, 10);
  assert.equal(item.precoVenda, 20);
  assert.equal(item.quantidadeEstoque, 5);
  assert.equal(item._status, 'valida');
});

test('linha inválida (nome vazio, número quebrado) é marcada', () => {
  const texto = 'Nome;Custo\n;abc';
  const r = montarImportacao(texto);
  assert.equal(r.itens[0]._status, 'invalida');
  assert.ok(r.itens[0]._erros.includes('Nome vazio'));
  assert.ok(r.itens[0]._erros.includes('Custo inválido'));
});

test('conflito quando SKU/código já existe na loja', () => {
  const texto = 'Nome;SKU\nNovo;ABC-1\nOutro;ZZZ-9';
  const r = montarImportacao(texto, { produtosExistentes: [{ sku: 'abc-1' }] });
  assert.equal(r.itens[0]._status, 'conflito');
  assert.equal(r.itens[1]._status, 'valida');
});

test('SKU repetido no próprio arquivo vira inválida', () => {
  const texto = 'Nome;SKU\nA;DUP\nB;DUP';
  const r = montarImportacao(texto);
  assert.equal(r.itens[0]._status, 'valida');
  assert.equal(r.itens[1]._status, 'invalida');
  assert.ok(r.itens[1]._erros.some((e) => /repetido/.test(e)));
});

test('CSV de erros inclui coluna Erro e linha', () => {
  const texto = 'Nome;Custo\n;abc';
  const r = montarImportacao(texto);
  const csv = csvDeErros(r.itens.filter((i) => i._status !== 'valida'));
  assert.ok(csv.startsWith('﻿'));
  const linhas = csv.split('\r\n');
  assert.ok(linhas[0].includes('Erro'));
  assert.ok(linhas[0].startsWith('﻿Linha;'));
  assert.ok(linhas[1].includes('Nome vazio'));
});
