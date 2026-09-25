import test from 'node:test';
import assert from 'node:assert/strict';
import { montarItensPedido, validarEntradaPedido, validarPedidoParaConversao } from '../src/utils/pedidoCatalogo.js';

const PRODUTO_ID = '64b000000000000000000001';
const VARIANTE_ID = '64b000000000000000000002';

test('valida nome, quantidade, identificadores e itens repetidos', () => {
  assert.throws(() => validarEntradaPedido({ itens: [] }), /Informe seu nome/);
  assert.throws(() => validarEntradaPedido({ nomeCliente: 'Ana', itens: [] }), /entre 1 e 50/);
  assert.throws(() => validarEntradaPedido({ nomeCliente: 'Ana', itens: [{ id: 'ruim', qtd: 1 }] }), /inválida/);
  assert.throws(() => validarEntradaPedido({ nomeCliente: 'Ana', itens: [{ id: PRODUTO_ID, qtd: 1.5 }] }), /inteira/);
  assert.throws(() => validarEntradaPedido({ nomeCliente: 'Ana', itens: [
    { id: PRODUTO_ID, qtd: 1 }, { id: PRODUTO_ID, qtd: 2 },
  ] }), /duas vezes/);
});

test('monta pedido simples usando preço e estoque do servidor', () => {
  const entrada = validarEntradaPedido({ nomeCliente: '  Ana  ', itens: [{ id: PRODUTO_ID, qtd: 2 }] });
  const itens = montarItensPedido(entrada.itens, [{
    _id: PRODUTO_ID, nome: 'Produto', precoVenda: 19.9, quantidadeEstoque: 3, variantes: [],
  }]);
  assert.equal(entrada.nomeCliente, 'Ana');
  assert.equal(itens[0].subtotal, 39.8);
  assert.equal(itens[0].quantidade, 2);
});

test('exige variação existente e com estoque suficiente', () => {
  const produto = {
    _id: PRODUTO_ID, nome: 'Camiseta', precoVenda: 50, quantidadeEstoque: 1,
    variantes: [{ _id: VARIANTE_ID, nome: 'M', precoVenda: 55, quantidadeEstoque: 1 }],
  };
  assert.throws(() => montarItensPedido([{ id: PRODUTO_ID, varianteId: null, quantidade: 1 }], [produto]), /opção válida/);
  assert.throws(() => montarItensPedido([{ id: PRODUTO_ID, varianteId: VARIANTE_ID, quantidade: 2 }], [produto]), /estoque suficiente/);
  assert.throws(() => montarItensPedido([{ id: '64b000000000000000000099', varianteId: null, quantidade: 1 }], [produto]), /não está mais disponível/);
});

test('só permite converter pedidos abertos', () => {
  assert.equal(validarPedidoParaConversao(PRODUTO_ID, { status: 'novo' }).status, 'novo');
  assert.equal(validarPedidoParaConversao(PRODUTO_ID, { status: 'atendido' }).status, 'atendido');
  assert.throws(() => validarPedidoParaConversao(PRODUTO_ID, null), (erro) => erro.status === 404);
  assert.throws(() => validarPedidoParaConversao(PRODUTO_ID, { status: 'convertido' }), (erro) => erro.status === 409);
  assert.throws(() => validarPedidoParaConversao(PRODUTO_ID, { status: 'cancelado' }), (erro) => erro.status === 409);
});
