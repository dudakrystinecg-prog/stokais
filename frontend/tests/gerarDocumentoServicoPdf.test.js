import test from 'node:test';
import assert from 'node:assert/strict';
import { nomeSeguroDocumento, criarDocumentoServicoPdf } from '../src/utils/gerarDocumentoServicoPdf.js';

test('nome do documento é seguro e identifica o tipo', () => {
  assert.equal(nomeSeguroDocumento('orcamento', 12, 'Loja São José'), 'orcamento-12-loja-sao-jose.pdf');
  assert.equal(nomeSeguroDocumento('ordem', 7, ''), 'ordem-servico-7-stokais.pdf');
});

test('gera orçamento PDF válido sem depender do navegador', () => {
  const pdf = criarDocumentoServicoPdf({ numero: 1, nomeCliente: 'Cliente', createdAt: new Date('2026-09-30'), itens: [{ descricao: 'Serviço', quantidade: 1, precoUnitario: 50, subtotal: 50 }], subtotal: 50, desconto: 0, total: 50 }, 'orcamento', { nome: 'Minha Loja', corTema: '#00D4FF' });
  assert.ok(pdf.output('arraybuffer').byteLength > 500);
});
