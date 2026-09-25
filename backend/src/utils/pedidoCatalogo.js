const erroDeEntrada = (mensagem, status = 400) => Object.assign(new Error(mensagem), { status });

export const validarEntradaPedido = (body = {}) => {
  const nomeCliente = String(body.nomeCliente || '').trim().slice(0, 100);
  if (!nomeCliente) throw erroDeEntrada('Informe seu nome para enviar o pedido.');
  if (!Array.isArray(body.itens) || body.itens.length < 1 || body.itens.length > 50) {
    throw erroDeEntrada('Adicione entre 1 e 50 itens ao pedido.');
  }

  const itens = body.itens.map((item) => {
    const id = String(item?.id || '');
    const varianteId = item?.varianteId ? String(item.varianteId) : null;
    const quantidade = Number(item?.qtd);
    if (!/^[a-f0-9]{24}$/i.test(id) || (varianteId && !/^[a-f0-9]{24}$/i.test(varianteId))) {
      throw erroDeEntrada('Há um produto ou uma opção inválida no pedido.');
    }
    if (!Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > 100000) {
      throw erroDeEntrada('Cada item precisa ter uma quantidade inteira válida.');
    }
    return { id, varianteId, quantidade };
  });
  const chaves = itens.map((item) => `${item.id}:${item.varianteId || ''}`);
  if (new Set(chaves).size !== chaves.length) throw erroDeEntrada('O mesmo item aparece duas vezes no pedido.');
  return { nomeCliente, itens, ids: [...new Set(itens.map((item) => item.id))] };
};

export const montarItensPedido = (itens, produtos) => {
  const porId = new Map(produtos.map((produto) => [String(produto._id), produto]));
  const ids = new Set(itens.map((item) => item.id));
  if (porId.size !== ids.size || [...ids].some((id) => !porId.has(id))) {
    throw erroDeEntrada('Um produto do pedido não está mais disponível.');
  }

  return itens.map((item) => {
    const produto = porId.get(item.id);
    const variantes = Array.isArray(produto.variantes) ? produto.variantes : [];
    const variante = item.varianteId
      ? variantes.find((opcao) => String(opcao._id) === item.varianteId)
      : null;
    if (variantes.length && !variante) throw erroDeEntrada(`Escolha uma opção válida para ${produto.nome}.`);
    if (!variantes.length && item.varianteId) throw erroDeEntrada(`${produto.nome} não possui variações.`);
    const saldo = variante ? variante.quantidadeEstoque : produto.quantidadeEstoque;
    if (saldo < item.quantidade) throw erroDeEntrada(`Não há estoque suficiente para ${produto.nome}.`);
    const preco = variante?.precoVenda ?? produto.precoVenda;
    return {
      produto: produto._id, varianteId: variante?._id || null,
      nomeProduto: produto.nome, nomeVariante: variante?.nome || '',
      precoVenda: preco, quantidade: item.quantidade,
      subtotal: Number((preco * item.quantidade).toFixed(2)),
    };
  });
};

export const validarPedidoParaConversao = (pedidoId, pedido) => {
  if (pedidoId && !pedido) throw erroDeEntrada('Pedido não encontrado.', 404);
  if (pedido && !['novo', 'atendido'].includes(pedido.status)) {
    throw erroDeEntrada('Este pedido já foi convertido ou cancelado.', 409);
  }
  return pedido;
};
