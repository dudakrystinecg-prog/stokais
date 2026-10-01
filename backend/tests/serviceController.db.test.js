import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let repl; let User; let Product; let Service; let Quote; let ServiceOrder; let Sale; let ctrl; let vendas;
before(async () => {
  process.env.JWT_SECRET ||= 'segredo-de-testes-com-tamanho-suficiente';
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri('stokais-servicos'));
  User = (await import('../src/models/User.js')).default;
  Product = (await import('../src/models/Product.js')).default;
  Service = (await import('../src/models/Service.js')).default;
  Quote = (await import('../src/models/Quote.js')).default;
  ServiceOrder = (await import('../src/models/ServiceOrder.js')).default;
  Sale = (await import('../src/models/Sale.js')).default;
  ctrl = await import('../src/controllers/serviceController.js');
  vendas = await import('../src/controllers/salesController.js');
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

const chamar = async (fn, req) => {
  let saida; let falha;
  const res = { json: (x) => { saida = x; }, status: (status) => ({ json: (x) => { saida = { _status: status, ...x }; } }) };
  await fn(req, res, (e) => { falha = e; });
  return { saida, falha };
};
const usuario = async () => {
  const s = Math.random().toString(36).slice(2, 9);
  return User.create({ nome: 'Oficina', email: `${s}@servicos.test`, senha: 'segredo123', slug: `oficina-${s}`, codigoIndicacao: `S${s}`, plano: { tipo: 'ativo', nivel: 'essencial', pagoAte: new Date(Date.now() + 86400000) } });
};

test('CRUD de serviço é isolado e preserva serviço usado', async () => {
  const dono = await usuario(); const outro = await usuario();
  const criado = await chamar(ctrl.criarServico, { user: dono, body: { nome: 'Instalação', preco: '80,00', custo: 15, duracaoMinutos: 60 } });
  assert.equal(criado.saida._status, 201);
  assert.equal(criado.saida.servico.preco, 80);
  const invasao = await chamar(ctrl.atualizarServico, { user: outro, params: { id: criado.saida.servico._id }, body: { nome: 'Invadido' } });
  assert.equal(invasao.saida._status, 404);
  const lista = await chamar(ctrl.listarServicos, { user: dono, query: { busca: 'instal' } });
  assert.equal(lista.saida.total, 1);
});

test('orçamento usa dados do dono, numeração sequencial e não movimenta estoque', async () => {
  const dono = await usuario();
  const produto = await Product.create({ dono: dono._id, nome: 'Peça', precoCusto: 20, precoVenda: 50, quantidadeEstoque: 4 });
  const servico = await Service.create({ dono: dono._id, nome: 'Mão de obra', preco: 100, custo: 25 });
  const body = { nomeCliente: 'Maria', desconto: 10, equipamento: 'Notebook', itens: [
    { tipo: 'produto', id: produto._id, quantidade: 1 },
    { tipo: 'servico', id: servico._id, quantidade: 1 },
  ] };
  const primeiro = await chamar(ctrl.criarOrcamento, { user: dono, body });
  const segundo = await chamar(ctrl.criarOrcamento, { user: dono, body: { ...body, nomeCliente: 'João' } });
  assert.equal(primeiro.saida._status, 201);
  assert.equal(primeiro.saida.orcamento.numero, 1);
  assert.equal(segundo.saida.orcamento.numero, 2);
  assert.equal(primeiro.saida.orcamento.total, 140);
  assert.equal((await Product.findById(produto._id)).quantidadeEstoque, 4);
});

test('somente orçamento aprovado vira uma única ordem de serviço', async () => {
  const dono = await usuario();
  const servico = await Service.create({ dono: dono._id, nome: 'Reparo', preco: 120, custo: 30 });
  const criado = await chamar(ctrl.criarOrcamento, { user: dono, body: { nomeCliente: 'Cliente', itens: [{ tipo: 'servico', id: servico._id, quantidade: 1 }] } });
  const id = criado.saida.orcamento._id;
  const cedo = await chamar(ctrl.criarOrdemDoOrcamento, { user: dono, params: { id }, body: {} });
  assert.equal(cedo.falha?.status, 409);
  await chamar(ctrl.atualizarStatusOrcamento, { user: dono, params: { id }, body: { status: 'aprovado' } });
  const convertido = await chamar(ctrl.criarOrdemDoOrcamento, { user: dono, params: { id }, body: { defeito: 'Não liga' } });
  assert.equal(convertido.saida._status, 201);
  assert.equal(convertido.saida.ordem.numero, 1);
  assert.equal((await Quote.findById(id)).status, 'convertido');
  assert.equal(await ServiceOrder.countDocuments({ orcamento: id }), 1);
  const repetido = await chamar(ctrl.criarOrdemDoOrcamento, { user: dono, params: { id }, body: {} });
  assert.equal(repetido.falha?.status, 409);
});

test('fluxo da ordem respeita transições e isolamento', async () => {
  const dono = await usuario(); const outro = await usuario();
  const ordem = await ServiceOrder.create({ dono: dono._id, numero: 90, nomeCliente: 'Cliente', itens: [{ tipo: 'avulso', descricao: 'Análise', quantidade: 1, precoUnitario: 10, subtotal: 10 }], subtotal: 10, total: 10 });
  const invasao = await chamar(ctrl.atualizarStatusOrdem, { user: outro, params: { id: ordem._id }, body: { status: 'em_andamento' } });
  assert.equal(invasao.saida._status, 404);
  const invalida = await chamar(ctrl.atualizarStatusOrdem, { user: dono, params: { id: ordem._id }, body: { status: 'concluida' } });
  assert.equal(invalida.saida._status, 409);
  await chamar(ctrl.atualizarStatusOrdem, { user: dono, params: { id: ordem._id }, body: { status: 'em_andamento' } });
  await chamar(ctrl.atualizarStatusOrdem, { user: dono, params: { id: ordem._id }, body: { status: 'concluida' } });
  const final = await ServiceOrder.findById(ordem._id);
  assert.equal(final.status, 'concluida');
  assert.ok(final.iniciadaEm && final.concluidaEm);
});

test('serviço em uso não pode ser apagado', async () => {
  const dono = await usuario();
  const servico = await Service.create({ dono: dono._id, nome: 'Usado', preco: 20 });
  await Quote.create({ dono: dono._id, numero: 99, nomeCliente: 'Cliente', itens: [{ tipo: 'servico', servico: servico._id, descricao: servico.nome, quantidade: 1, precoUnitario: 20, subtotal: 20 }], subtotal: 20, total: 20 });
  const resposta = await chamar(ctrl.excluirServico, { user: dono, params: { id: servico._id } });
  assert.equal(resposta.saida._status, 409);
  assert.ok(await Service.exists({ _id: servico._id }));
});

test('OS concluída vira venda uma vez, baixa produto e permite estorno seguro', async () => {
  const dono = await usuario();
  const produto = await Product.create({ dono: dono._id, nome: 'Peça da OS', precoCusto: 20, precoVenda: 50, quantidadeEstoque: 5 });
  const servico = await Service.create({ dono: dono._id, nome: 'Instalação da OS', preco: 100, custo: 30 });
  const criado = await chamar(ctrl.criarOrcamento, { user: dono, body: { nomeCliente: 'Cliente', desconto: 10, itens: [{ tipo: 'produto', id: produto._id, quantidade: 2 }, { tipo: 'servico', id: servico._id, quantidade: 1 }] } });
  await chamar(ctrl.atualizarStatusOrcamento, { user: dono, params: { id: criado.saida.orcamento._id }, body: { status: 'aprovado' } });
  const convertido = await chamar(ctrl.criarOrdemDoOrcamento, { user: dono, params: { id: criado.saida.orcamento._id }, body: {} });
  const ordemId = convertido.saida.ordem._id;
  await chamar(ctrl.atualizarStatusOrdem, { user: dono, params: { id: ordemId }, body: { status: 'em_andamento' } });
  await chamar(ctrl.atualizarStatusOrdem, { user: dono, params: { id: ordemId }, body: { status: 'concluida' } });

  const resposta = await chamar(ctrl.converterOrdemEmVenda, { user: dono, params: { id: ordemId }, body: { canalVenda: 'Outro', formaPagamento: 'Dinheiro' } });
  assert.equal(resposta.saida._status, 201);
  assert.equal(resposta.saida.venda.faturamento, 190);
  assert.equal(resposta.saida.venda.itens.length, 2);
  assert.equal((await Product.findById(produto._id)).quantidadeEstoque, 3);
  assert.equal(String((await ServiceOrder.findById(ordemId)).venda), String(resposta.saida.venda._id));
  const repetida = await chamar(ctrl.converterOrdemEmVenda, { user: dono, params: { id: ordemId }, body: {} });
  assert.equal(repetida.falha?.status, 409);

  const removida = await chamar(vendas.excluirVenda, { user: dono, params: { id: resposta.saida.venda._id }, query: {} });
  assert.equal(removida.falha, undefined);
  assert.equal(await Sale.countDocuments({ _id: resposta.saida.venda._id }), 0);
  assert.equal((await Product.findById(produto._id)).quantidadeEstoque, 5);
  assert.equal((await ServiceOrder.findById(ordemId)).venda, null);
});

test('link público expõe somente dados seguros e aceita uma única resposta', async () => {
  const dono = await usuario();
  const servico = await Service.create({ dono: dono._id, nome: 'Avaliação', preco: 70, custo: 50 });
  const criado = await chamar(ctrl.criarOrcamento, { user: dono, body: { nomeCliente: 'Cliente público', itens: [{ tipo: 'servico', id: servico._id, quantidade: 1 }] } });
  const link = await chamar(ctrl.criarLinkOrcamento, { user: dono, params: { id: criado.saida.orcamento._id } });
  assert.ok(link.saida.token);
  assert.equal((await Quote.findById(criado.saida.orcamento._id)).status, 'enviado');

  const publico = await chamar(ctrl.verOrcamentoPublico, { params: { token: link.saida.token } });
  assert.equal(publico.saida.orcamento.nomeCliente, 'Cliente público');
  assert.equal(publico.saida.orcamento.itens[0].custoUnitario, undefined);
  assert.equal(publico.saida.orcamento.dono, undefined);

  const resposta = await chamar(ctrl.responderOrcamentoPublico, { params: { token: link.saida.token }, body: { resposta: 'aprovado' } });
  assert.equal(resposta.saida.status, 'aprovado');
  const repetida = await chamar(ctrl.responderOrcamentoPublico, { params: { token: link.saida.token }, body: { resposta: 'recusado' } });
  assert.equal(repetida.saida._status, 409);
});

test('link público revogado ou vencido não permite resposta', async () => {
  const dono = await usuario();
  const servico = await Service.create({ dono: dono._id, nome: 'Visita', preco: 30 });
  const base = { nomeCliente: 'Cliente', itens: [{ tipo: 'servico', id: servico._id, quantidade: 1 }] };
  const criado = await chamar(ctrl.criarOrcamento, { user: dono, body: base });
  const link = await chamar(ctrl.criarLinkOrcamento, { user: dono, params: { id: criado.saida.orcamento._id } });
  await chamar(ctrl.revogarLinkOrcamento, { user: dono, params: { id: criado.saida.orcamento._id } });
  assert.equal((await chamar(ctrl.verOrcamentoPublico, { params: { token: link.saida.token } })).saida._status, 404);

  const vencido = await chamar(ctrl.criarOrcamento, { user: dono, body: { ...base, validade: new Date(Date.now() - 86400000).toISOString() } });
  const tentativa = await chamar(ctrl.criarLinkOrcamento, { user: dono, params: { id: vencido.saida.orcamento._id } });
  assert.equal(tentativa.saida._status, 410);
});

test('renovar orçamento expirado invalida o link antigo e permite novo envio', async () => {
  const dono = await usuario();
  const servico = await Service.create({ dono: dono._id, nome: 'Renovação', preco: 90 });
  const itens = [{ tipo: 'servico', id: servico._id, quantidade: 1 }];
  const criado = await chamar(ctrl.criarOrcamento, { user: dono, body: { nomeCliente: 'Cliente', itens } });
  const id = criado.saida.orcamento._id;
  const linkAntigo = await chamar(ctrl.criarLinkOrcamento, { user: dono, params: { id } });
  await Quote.updateOne({ _id: id }, { status: 'expirado', validade: new Date(Date.now() - 86400000) });

  const dataFutura = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const renovado = await chamar(ctrl.atualizarOrcamento, { user: dono, params: { id }, body: { nomeCliente: 'Cliente', itens, validade: dataFutura } });
  assert.equal(renovado.saida.orcamento.status, 'rascunho');
  assert.equal(renovado.saida.orcamento.linkPublicoAtivo, false);
  assert.ok(renovado.saida.orcamento.validade.getUTCHours() > 0, 'a validade deve incluir o fim do dia no Brasil');
  assert.equal((await chamar(ctrl.verOrcamentoPublico, { params: { token: linkAntigo.saida.token } })).saida._status, 404);

  const linkNovo = await chamar(ctrl.criarLinkOrcamento, { user: dono, params: { id } });
  assert.ok(linkNovo.saida.token);
  assert.notEqual(linkNovo.saida.token, linkAntigo.saida.token);
  assert.equal((await Quote.findById(id)).status, 'enviado');
});

test('orçamento sem OS pode ser removido e ordem pode ser cancelada', async () => {
  const dono = await usuario(); const outro = await usuario();
  const quote = await Quote.create({ dono: dono._id, numero: 500, nomeCliente: 'Cliente', itens: [{ tipo: 'avulso', descricao: 'Teste', quantidade: 1, precoUnitario: 10, subtotal: 10 }], subtotal: 10, total: 10 });
  const invasao = await chamar(ctrl.excluirOrcamento, { user: outro, params: { id: quote._id } });
  assert.equal(invasao.saida._status, 404);
  await chamar(ctrl.excluirOrcamento, { user: dono, params: { id: quote._id } });
  assert.equal(await Quote.countDocuments({ _id: quote._id }), 0);

  const ordem = await ServiceOrder.create({ dono: dono._id, numero: 500, nomeCliente: 'Cliente', itens: [{ tipo: 'avulso', descricao: 'Teste', quantidade: 1, precoUnitario: 10, subtotal: 10 }], subtotal: 10, total: 10 });
  await chamar(ctrl.atualizarStatusOrdem, { user: dono, params: { id: ordem._id }, body: { status: 'cancelada' } });
  assert.equal((await ServiceOrder.findById(ordem._id)).status, 'cancelada');
  const reabrir = await chamar(ctrl.atualizarStatusOrdem, { user: dono, params: { id: ordem._id }, body: { status: 'em_andamento' } });
  assert.equal(reabrir.saida._status, 409);
});
