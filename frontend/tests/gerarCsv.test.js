import test from 'node:test';
import assert from 'node:assert/strict';
import { serializarCsv, escaparCelula, dinheiroCsv, dataCsv, nomeArquivoSeguro } from '../src/utils/gerarCsv.js';

test('escapa aspas, ponto-e-vírgula e quebras de linha', () => {
  assert.equal(escaparCelula('simples'), 'simples');
  assert.equal(escaparCelula('tem;ponto'), '"tem;ponto"');
  assert.equal(escaparCelula('aspas " aqui'), '"aspas "" aqui"');
  assert.equal(escaparCelula('linha1\nlinha2'), '"linha1\nlinha2"');
  assert.equal(escaparCelula(null), '');
  assert.equal(escaparCelula(undefined), '');
});

test('dinheiro com duas casas e vírgula decimal', () => {
  assert.equal(dinheiroCsv(19.9), '19,90');
  assert.equal(dinheiroCsv(0), '0,00');
  assert.equal(dinheiroCsv('12.5'), '12,50');
  assert.equal(dinheiroCsv(null), '0,00');
});

test('data legível dd/mm/aaaa', () => {
  assert.equal(dataCsv('2026-09-15T12:00:00.000Z'), new Date('2026-09-15T12:00:00.000Z').toLocaleDateString('pt-BR'));
  assert.equal(dataCsv(''), '');
  assert.equal(dataCsv('lixo'), '');
});

test('serializa com BOM, separador ; e CRLF', () => {
  const csv = serializarCsv(
    [{ nome: 'A;B', preco: 10 }, { nome: 'C', preco: 20 }],
    [{ chave: 'nome', titulo: 'Nome' }, { titulo: 'Preço', valor: (l) => dinheiroCsv(l.preco) }]
  );
  const linhas = csv.split('\r\n');
  assert.ok(csv.startsWith('﻿'), 'deve começar com BOM');
  assert.equal(linhas[0], '﻿Nome;Preço');
  assert.equal(linhas[1], '"A;B";10,00');
  assert.equal(linhas[2], 'C;20,00');
  assert.equal(linhas.length, 3);
});

test('serializa vazio só com cabeçalho', () => {
  const csv = serializarCsv([], [{ titulo: 'Nome', chave: 'nome' }]);
  assert.equal(csv, '﻿Nome');
});

test('nome de arquivo seguro sem acentos nem espaços', () => {
  assert.equal(nomeArquivoSeguro('Relatório de Setembro'), 'relatorio-de-setembro');
  assert.equal(nomeArquivoSeguro('Produtos — 2026'), 'produtos-2026');
});
