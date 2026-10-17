import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import StockMovement from '../models/StockMovement.js';
import Client from '../models/Client.js';
import SalesChannel from '../models/SalesChannel.js';
import PaymentMethod from '../models/PaymentMethod.js';
import Order from '../models/Order.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';
import { normalizarNome, textoSeguro } from '../utils/normalizacao.js';
import { valorEmCentavos, precoEmCentavos, reaisDeCentavos, repartirCentavos } from '../utils/valoresVenda.js';
import { montarPlanoPagamento } from '../utils/planoPagamento.js';
import { validarPedidoParaConversao } from '../utils/pedidoCatalogo.js';

const erroDeEntrada = (mensagem, status = 400) => Object.assign(new Error(mensagem), { status });

const opcaoAtiva = async (Model, dono, valor, padroes) => {
  const nome = textoSeguro(valor);
  if (!nome) return 'Outro';
  const item = await Model.findOne({ dono, nomeNormalizado: normalizarNome(nome) }).select('nome ativo').lean();
  if (item) return item.ativo ? item.nome : 'Outro';
  return padroes.find((padrao) => normalizarNome(padrao) === normalizarNome(nome)) || 'Outro';
};

const validarItens = (entrada) => {
  if (!Array.isArray(entrada) || entrada.length < 1 || entrada.length > 50) {
    throw erroDeEntrada('Adicione entre 1 e 50 itens à venda.');
  }
  const repetidos = new Set();
  return entrada.map((item) => {
    const produtoId = String(item?.produtoId || '');
    const varianteId = item?.varianteId ? String(item.varianteId) : null;
    const quantidade = Number(item?.quantidade);
    if (!mongoose.isValidObjectId(produtoId) || (varianteId && !mongoose.isValidObjectId(varianteId))) {
      throw erroDeEntrada('Há um produto ou uma variação inválida no carrinho.');
    }
    if (!Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > 100000) {
      throw erroDeEntrada('Cada item precisa ter uma quantidade inteira válida.');
    }
    const chave = `${produtoId}:${varianteId || ''}`;
    if (repetidos.has(chave)) throw erroDeEntrada('O mesmo produto e opção aparecem duas vezes no carrinho.');
    repetidos.add(chave);
    return { produtoId, varianteId, quantidade };
  });
};

/** Uma venda = um comprovante, com vários itens e uma única transação de estoque. */
export const registrarVendaCarrinho = async (req, res, next) => {
  let sessao;
  try {
    const entrada = validarItens(req.params.id ? [{
      produtoId: req.params.id, varianteId: req.body.varianteId, quantidade: req.body.quantidade,
    }] : req.body.itens);
    const desconto = valorEmCentavos(req.body.desconto, 'Desconto');
    const acrescimo = valorEmCentavos(req.body.acrescimo, 'Acréscimo');
    const freteCobrado = valorEmCentavos(req.body.freteCobrado, 'Frete cobrado');
    const custoFrete = valorEmCentavos(req.body.custoFrete, 'Custo do frete');
    const outrosCustos = valorEmCentavos(req.body.outrosCustos, 'Outros custos');
    const data = req.body.data ? new Date(req.body.data) : new Date();
    if (Number.isNaN(data.getTime())) throw erroDeEntrada('Data da venda inválida.');
    if (req.body.clienteId && !mongoose.isValidObjectId(req.body.clienteId)) throw erroDeEntrada('Cliente inválido.');
    const pedidoId = req.body.pedidoId ? String(req.body.pedidoId) : null;
    if (pedidoId && !mongoose.isValidObjectId(pedidoId)) throw erroDeEntrada('Pedido inválido.');

    const [canalVenda, formaPagamento] = await Promise.all([
      opcaoAtiva(SalesChannel, req.user._id, req.body.canalVenda, CANAIS_VENDA),
      opcaoAtiva(PaymentMethod, req.user._id, req.body.formaPagamento, FORMAS_PAGAMENTO),
    ]);

    sessao = await mongoose.startSession();
    let venda;
    await sessao.withTransaction(async () => {
      const pedido = pedidoId
        ? await Order.findOne({ _id: pedidoId, dono: req.user._id }).session(sessao)
        : null;
      validarPedidoParaConversao(pedidoId, pedido);
      const ids = [...new Set(entrada.map((item) => item.produtoId))];
      const produtos = await Product.find({
        _id: { $in: ids }, dono: req.user._id, arquivado: { $ne: true },
      }).session(sessao);
      const porId = new Map(produtos.map((produto) => [String(produto._id), produto]));
      if (porId.size !== ids.length) throw erroDeEntrada('Um produto do carrinho não existe mais ou está arquivado.');

      const cliente = req.body.clienteId
        ? await Client.findOne({ _id: req.body.clienteId, dono: req.user._id }).session(sessao).lean()
        : null;
      if (req.body.clienteId && !cliente) throw erroDeEntrada('Cliente não encontrado.');

      const linhas = [];
      const movimentos = [];
      for (const entradaItem of entrada) {
        const produto = porId.get(entradaItem.produtoId);
        const variante = produto.variantes.length ? produto.variantes.id(entradaItem.varianteId) : null;
        if (produto.variantes.length && !variante) throw erroDeEntrada(`Escolha uma opção válida para ${produto.nome}.`);
        if (!produto.variantes.length && entradaItem.varianteId) throw erroDeEntrada(`${produto.nome} não tem variações.`);
        const saldo = variante ? variante.quantidadeEstoque : produto.quantidadeEstoque;
        if (saldo < entradaItem.quantidade) {
          throw erroDeEntrada(`Estoque insuficiente para ${produto.nome}${variante ? ` · ${variante.nome}` : ''}. Há ${saldo} disponível.`);
        }
        const precoVenda = variante?.precoVenda ?? produto.precoVenda;
        const precoCusto = variante?.precoCusto ?? produto.precoCusto;
        const subtotal = precoEmCentavos(precoVenda) * entradaItem.quantidade;
        const custoProdutos = precoEmCentavos(precoCusto) * entradaItem.quantidade;
        if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(custoProdutos)) throw erroDeEntrada('O valor da venda é grande demais.');
        const saldoAnterior = produto.quantidadeEstoque;
        if (variante) {
          variante.quantidadeEstoque -= entradaItem.quantidade;
          variante.quantidadeVendida += entradaItem.quantidade;
        }
        produto.quantidadeEstoque -= entradaItem.quantidade;
        produto.quantidadeVendida += entradaItem.quantidade;
        movimentos.push({
          dono: req.user._id, produto: produto._id, tipo: 'venda', quantidade: -entradaItem.quantidade,
          varianteId: variante?._id || null, nomeVariante: variante?.nome || '',
          saldoAnterior, saldoAtual: produto.quantidadeEstoque, motivo: 'Venda com carrinho', data,
        });
        linhas.push({
          produto: produto._id, varianteId: variante?._id || null,
          nomeProduto: produto.nome, nomeVariante: variante?.nome || '',
          fotoProduto: variante?.fotoUrl || produto.fotoUrl, categoria: produto.categoria,
          quantidade: entradaItem.quantidade, precoCustoUnitario: precoCusto,
          precoVendaUnitario: precoVenda, subtotal, custoProdutos,
        });
      }

      const subtotalProdutos = linhas.reduce((soma, item) => soma + item.subtotal, 0);
      if (desconto > subtotalProdutos) throw erroDeEntrada('O desconto não pode ser maior que o valor dos produtos.');
      if (![subtotalProdutos, desconto + acrescimo + freteCobrado, custoFrete + outrosCustos].every(Number.isSafeInteger)) {
        throw erroDeEntrada('O valor da venda é grande demais.');
      }
      const faturamento = subtotalProdutos - desconto + acrescimo + freteCobrado;
      const plano = montarPlanoPagamento(req.body.pagamentoDetalhado, faturamento, formaPagamento, data);
      const metodos = await PaymentMethod.find({ dono: req.user._id }).session(sessao).lean();
      const porNome = new Map(metodos.map((metodo) => [normalizarNome(metodo.nome), metodo]));
      const metodosComTaxaFixa = new Set();
      let taxaPagamento = 0;
      for (const parte of plano.partes) {
        const nome = normalizarNome(parte.formaPagamento);
        const metodo = porNome.get(nome);
        if (metodo && !metodo.ativo) throw erroDeEntrada(`Forma de pagamento desativada: ${parte.formaPagamento}.`);
        if (!metodo && !FORMAS_PAGAMENTO.some((padrao) => normalizarNome(padrao) === nome)) {
          throw erroDeEntrada(`Forma de pagamento indisponível: ${parte.formaPagamento}.`);
        }
        parte.formaPagamento = metodo?.nome || FORMAS_PAGAMENTO.find((padrao) => normalizarNome(padrao) === nome);
        if (metodo?.prazoRecebimento > 0 && ['imediato', 'dividido'].includes(plano.modo)) {
          parte.recebido = 0;
          parte.vencimento = new Date(data.getTime() + metodo.prazoRecebimento * 86400000);
        }
        if (metodo) {
          taxaPagamento += Math.round(parte.valor * (metodo.taxaPercentual || 0) / 100);
          if (!metodosComTaxaFixa.has(nome)) {
            taxaPagamento += precoEmCentavos(metodo.taxaFixa || 0);
            metodosComTaxaFixa.add(nome);
          }
        }
      }
      if (!Number.isSafeInteger(taxaPagamento)) throw erroDeEntrada('A taxa de pagamento é grande demais.');
      const pesos = linhas.map((item) => item.subtotal);
      const descontos = repartirCentavos(desconto, pesos);
      const acrescimos = repartirCentavos(acrescimo, pesos);
      const fretesCobrados = repartirCentavos(freteCobrado, pesos);
      const custosFrete = repartirCentavos(custoFrete, pesos);
      const custosExtras = repartirCentavos(outrosCustos, pesos);
      const taxasPagamento = repartirCentavos(taxaPagamento, pesos);
      const itens = linhas.map((item, indice) => {
        const faturamento = item.subtotal - descontos[indice] + acrescimos[indice] + fretesCobrados[indice];
        const custoTotal = item.custoProdutos + custosFrete[indice] + custosExtras[indice] + taxasPagamento[indice];
        return {
          ...item, subtotal: reaisDeCentavos(item.subtotal),
          desconto: reaisDeCentavos(descontos[indice]),
          acrescimo: reaisDeCentavos(acrescimos[indice]),
          freteCobrado: reaisDeCentavos(fretesCobrados[indice]),
          custoFrete: reaisDeCentavos(custosFrete[indice]),
          outrosCustos: reaisDeCentavos(custosExtras[indice]),
          taxaPagamento: reaisDeCentavos(taxasPagamento[indice]),
          faturamento: reaisDeCentavos(faturamento),
          custoTotal: reaisDeCentavos(custoTotal),
          lucro: reaisDeCentavos(faturamento - custoTotal),
        };
      }).map(({ custoProdutos, ...item }) => item);

      for (const produto of produtos) await produto.save({ session: sessao });
      const custoTotal = linhas.reduce((soma, item) => soma + item.custoProdutos, 0) + custoFrete + outrosCustos + taxaPagamento;
      if (!Number.isSafeInteger(faturamento) || !Number.isSafeInteger(custoTotal)) {
        throw erroDeEntrada('O valor da venda é grande demais.');
      }
      const primeiro = itens[0];
      [venda] = await Sale.create([{
        dono: req.user._id,
        produto: itens.length === 1 ? primeiro.produto : null,
        varianteId: itens.length === 1 ? primeiro.varianteId : null,
        nomeVariante: itens.length === 1 ? primeiro.nomeVariante : '',
        itens,
        cliente: cliente?._id || null, nomeCliente: cliente?.nome || '',
        nomeProduto: itens.length === 1 ? primeiro.nomeProduto : `${itens.length} produtos`,
        fotoProduto: primeiro.fotoProduto, categoria: itens.length === 1 ? primeiro.categoria : 'Diversos',
        quantidade: itens.reduce((soma, item) => soma + item.quantidade, 0),
        precoCustoUnitario: itens.length === 1 ? primeiro.precoCustoUnitario : 0,
        precoVendaUnitario: itens.length === 1 ? primeiro.precoVendaUnitario : 0,
        subtotalProdutos: reaisDeCentavos(subtotalProdutos),
        desconto: reaisDeCentavos(desconto), acrescimo: reaisDeCentavos(acrescimo),
        freteCobrado: reaisDeCentavos(freteCobrado),
        custoFrete: reaisDeCentavos(custoFrete), outrosCustos: reaisDeCentavos(outrosCustos),
        modoPagamento: plano.modo,
        pagamentos: plano.partes.map((parte) => ({
          formaPagamento: parte.formaPagamento, valor: reaisDeCentavos(parte.valor),
          recebido: reaisDeCentavos(parte.recebido), vencimento: parte.vencimento,
          recebimentos: parte.recebido ? [{
            valor: reaisDeCentavos(parte.recebido), data, formaPagamento: parte.formaPagamento, origem: 'venda',
          }] : [],
        })),
        taxaPagamento: reaisDeCentavos(taxaPagamento),
        valorRecebido: reaisDeCentavos(plano.partes.reduce((soma, parte) => soma + parte.recebido, 0)),
        valorPendente: reaisDeCentavos(plano.partes.reduce((soma, parte) => soma + parte.valor - parte.recebido, 0)),
        faturamento: reaisDeCentavos(faturamento), custoTotal: reaisDeCentavos(custoTotal),
        lucro: reaisDeCentavos(faturamento - custoTotal),
        canalVenda, formaPagamento, data, observacao: textoSeguro(req.body.observacao, 500),
      }], { session: sessao });
      await StockMovement.create(movimentos.map((movimento) => ({ ...movimento, venda: venda._id })), { session: sessao, ordered: true });
      if (pedido) {
        pedido.status = 'convertido';
        pedido.venda = venda._id;
        await pedido.save({ session: sessao });
      }
    });
    const produto = req.params.id ? await Product.findOne({ _id: req.params.id, dono: req.user._id }) : null;
    res.status(req.params.id ? 200 : 201).json({ venda, produto, pedidoConvertido: pedidoId || null, mensagem: 'Venda registrada!' });
  } catch (erro) { next(erro); }
  finally { if (sessao) await sessao.endSession(); }
};
