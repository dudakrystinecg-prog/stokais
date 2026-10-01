import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import StockMovement from '../models/StockMovement.js';
import Client from '../models/Client.js';
import Category from '../models/Category.js';
import SalesChannel from '../models/SalesChannel.js';
import PaymentMethod from '../models/PaymentMethod.js';
import Supplier from '../models/Supplier.js';
import { regexDeBusca, plural, reais } from '../utils/helpers.js';
import { salvarImagem, apagarImagem } from '../utils/armazenamento.js';
import { normalizarNome, textoSeguro } from '../utils/normalizacao.js';
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../utils/opcoesVenda.js';
import { limiteProdutosDoUsuario, podeEnviarImagens } from '../config/planos.js';


/** Converte "19,90" ou "19.90" em número. */
const paraNumero = (valor, padrao = 0) => {
  if (valor === undefined || valor === null || valor === '') return padrao;
  const n = Number(String(valor).replace(',', '.'));
  return Number.isNaN(n) ? padrao : n;
};

const erroDeEntrada = (mensagem) => {
  const erro = new Error(mensagem);
  erro.status = 400;
  return erro;
};

const garantirLimiteDeProdutos = async (usuario, dono, quantidadeNova = 1) => {
  const limite = limiteProdutosDoUsuario(usuario);
  if (limite == null) return;
  const total = await Product.countDocuments({ dono, arquivado: { $ne: true } });
  if (total + quantidadeNova > limite) {
    const erro = new Error(`O plano Essencial permite até ${limite} produtos. Faça upgrade para continuar cadastrando.`);
    erro.status = 403;
    erro.codigo = 'LIMITE_PRODUTOS';
    throw erro;
  }
};

const garantirImagensPermitidas = (usuario) => {
  if (podeEnviarImagens(usuario)) return;
  const erro = new Error('O plano Grátis não inclui fotos. Faça upgrade para adicionar imagens aos produtos.');
  erro.status = 403;
  erro.codigo = 'IMAGENS_NAO_INCLUSAS';
  throw erro;
};

const inteiroNaoNegativo = (valor, rotulo) => {
  const numero = Number(valor);
  if (!Number.isSafeInteger(numero) || numero < 0) throw erroDeEntrada(`${rotulo} deve ser um número inteiro maior ou igual a zero.`);
  return numero;
};

const precoNaoNegativo = (valor, rotulo) => {
  const numero = paraNumero(valor, NaN);
  if (!Number.isFinite(numero) || numero < 0) throw erroDeEntrada(`${rotulo} deve ser um valor maior ou igual a zero.`);
  return numero;
};

const lerVariantes = (valor) => {
  if (valor === undefined) return undefined;
  let lista;
  try { lista = typeof valor === 'string' ? JSON.parse(valor) : valor; }
  catch { throw erroDeEntrada('As variações enviadas são inválidas.'); }
  if (!Array.isArray(lista) || lista.length > 50) throw erroDeEntrada('Informe até 50 variações válidas.');
  return lista;
};

const prepararVariantes = async (dono, produto, entrada, codigosReservados = []) => {
  if (!entrada?.length) {
    if (produto?.variantes?.length) throw erroDeEntrada('Para remover variações, arquive o produto e crie outro sem variações.');
    return [];
  }
  const anteriores = produto?.variantes || [];
  const convertendo = Boolean(produto && anteriores.length === 0);
  const ids = new Set();
  const nomes = new Set();
  const codigos = new Set([...codigosReservados, produto?.sku, produto?.codigoBarras].filter(Boolean));
  const novas = entrada.map((item, indice) => {
    const antiga = item._id ? anteriores.id(item._id) : null;
    if (item._id && !antiga) throw erroDeEntrada('Uma variação não pertence a este produto.');
    const id = antiga?._id || new mongoose.Types.ObjectId();
    if (ids.has(String(id))) throw erroDeEntrada('Variação repetida.');
    ids.add(String(id));
    const nome = textoSeguro(item.nome, 100);
    if (!nome) throw erroDeEntrada(`Informe o nome da variação ${indice + 1}.`);
    const nomeNormalizado = normalizarNome(nome);
    if (nomes.has(nomeNormalizado)) throw erroDeEntrada(`A variação ${nome} está repetida.`);
    nomes.add(nomeNormalizado);
    const sku = textoSeguro(item.sku, 60).toUpperCase();
    const codigoBarras = textoSeguro(item.codigoBarras, 80);
    const fotosPermitidas = produto ? [produto.fotoUrl, ...(produto.fotos || []).map((foto) => foto.url)] : [];
    const fotoUrl = fotosPermitidas.includes(item.fotoUrl) ? item.fotoUrl : '';
    for (const codigo of [sku, codigoBarras].filter(Boolean)) {
      if (codigos.has(codigo)) throw erroDeEntrada(`Código ${codigo} repetido neste produto.`);
      codigos.add(codigo);
    }
    const quantidadeEstoque = antiga
      ? antiga.quantidadeEstoque
      : inteiroNaoNegativo(item.quantidadeEstoque ?? 0, `Estoque de ${nome}`);
    if (produto && !convertendo && !antiga && quantidadeEstoque > 0) {
      throw erroDeEntrada('Novas variações começam com estoque zero. Faça a entrada na ficha do produto.');
    }
    return {
      _id: id, nome, sku, codigoBarras, fotoUrl,
      precoCusto: precoNaoNegativo(item.precoCusto, `Custo de ${nome}`),
      precoVenda: precoNaoNegativo(item.precoVenda, `Preço de ${nome}`),
      quantidadeEstoque,
      quantidadeVendida: antiga?.quantidadeVendida || 0,
    };
  });
  for (const antiga of anteriores) {
    if (!ids.has(String(antiga._id)) && (antiga.quantidadeEstoque || antiga.quantidadeVendida)) {
      throw erroDeEntrada(`A variação ${antiga.nome} tem estoque ou vendas e não pode ser removida.`);
    }
  }
  if (convertendo && novas.reduce((total, v) => total + v.quantidadeEstoque, 0) !== produto.quantidadeEstoque) {
    throw erroDeEntrada(`Distribua as ${produto.quantidadeEstoque} unidades atuais entre as variações.`);
  }
  for (const campo of ['sku', 'codigoBarras']) {
    const valores = novas.map((v) => v[campo]).filter(Boolean);
    if (!valores.length) continue;
    const conflito = await Product.exists({
      dono, ...(produto ? { _id: { $ne: produto._id } } : {}),
      $or: [{ [campo]: { $in: valores } }, { [`variantes.${campo}`]: { $in: valores } }],
    });
    if (conflito) throw erroDeEntrada(campo === 'sku' ? 'Um SKU de variação já está em uso.' : 'Um código de barras de variação já está em uso.');
  }
  return novas;
};

const garantirCategoria = async (dono, valor) => {
  const nome = textoSeguro(valor) || 'Geral';
  const categoria = await Category.findOneAndUpdate(
    { dono, nomeNormalizado: normalizarNome(nome) },
    { $setOnInsert: { dono, nome, nomeNormalizado: normalizarNome(nome), ativo: true } },
    { upsert: true, new: true }
  );
  return categoria.nome;
};

const opcaoAtiva = async (Model, dono, valor, padroes, padrao = 'Outro') => {
  const nome = textoSeguro(valor);
  if (!nome) return padrao;
  const item = await Model.findOne({ dono, nomeNormalizado: normalizarNome(nome) }).select('nome ativo').lean();
  if (item) return item.ativo ? item.nome : padrao;
  return padroes.find((opcao) => normalizarNome(opcao) === normalizarNome(nome)) || padrao;
};

const buscarFornecedor = async (dono, id) => {
  if (!id) return null;
  const fornecedor = await Supplier.findOne({ _id: id, dono }).select('nome').lean();
  if (!fornecedor) {
    const erro = new Error('Fornecedor não encontrado.');
    erro.status = 400;
    throw erro;
  }
  return fornecedor;
};

const validarCodigoUnico = async (dono, campo, valor, ignorarId) => {
  const codigo = textoSeguro(valor, campo === 'sku' ? 60 : 80);
  if (!codigo) return '';
  const codigoFinal = campo === 'sku' ? codigo.toUpperCase() : codigo;
  const filtro = { dono, $or: [{ [campo]: codigoFinal }, { [`variantes.${campo}`]: codigoFinal }] };
  if (ignorarId) filtro._id = { $ne: ignorarId };
  if (await Product.exists(filtro)) {
    const erro = new Error(campo === 'sku' ? 'Este SKU já está sendo usado em outro produto.' : 'Este código de barras já está sendo usado.');
    erro.status = 400;
    throw erro;
  }
  return codigoFinal;
};

/** Dinheiro em centavos (evita erro de ponto flutuante ao somar estoque). */
const emCentavos = (valor) => Math.round((Number(valor) || 0) * 100);
const arred2 = (n) => Number(((Number.isFinite(n) ? n : 0)).toFixed(2));

/**
 * Resumo financeiro do estoque atual (função pura, testável).
 * Considera cada variação quando houver; senão, os campos principais do produto.
 * Recebe apenas produtos ATIVOS (não arquivados). Nunca gera NaN/Infinity/negativo por erro.
 */
export const calcularResumoProdutos = (produtosAtivos = []) => {
  let unidades = 0;
  let custoCent = 0;
  let vendaCent = 0;
  for (const p of produtosAtivos) {
    const opcoes = p.variantes?.length ? p.variantes : [p];
    for (const o of opcoes) {
      const q = Math.max(0, Number(o.quantidadeEstoque) || 0);
      unidades += q;
      custoCent += emCentavos(o.precoCusto) * q;
      vendaCent += emCentavos(o.precoVenda) * q;
    }
  }
  const lucroCent = vendaCent - custoCent;
  return {
    produtosAtivos: produtosAtivos.length,
    unidadesEmEstoque: unidades,
    valorInvestido: arred2(custoCent / 100),
    valorVendaPotencial: arred2(vendaCent / 100),
    lucroPotencial: arred2(lucroCent / 100),
    // Margem em % (lucro potencial ÷ venda potencial × 100). 0 quando não há venda potencial.
    margemPotencial: vendaCent > 0 ? arred2((lucroCent / vendaCent) * 100) : 0,
  };
};

/**
 * RESUMO DE PRODUTOS
 * GET /api/produtos/resumo  (declarada antes de /api/produtos/:id)
 */
export const resumoProdutos = async (req, res, next) => {
  try {
    const dono = req.user._id;
    const [ativos, arquivados] = await Promise.all([
      Product.find({ dono, arquivado: { $ne: true } })
        .select('quantidadeEstoque estoqueMinimo quantidadeVendida precoCusto precoVenda variantes')
        .lean(),
      Product.countDocuments({ dono, arquivado: true }),
    ]);

    const resumo = calcularResumoProdutos(ativos);
    const atalhos = {
      semEstoque: ativos.filter((p) => (Number(p.quantidadeEstoque) || 0) <= 0).length,
      estoqueBaixo: ativos.filter((p) => {
        const q = Number(p.quantidadeEstoque) || 0;
        return q > 0 && q <= (p.estoqueMinimo ?? 5);
      }).length,
      nuncaVendidos: ativos.filter((p) => (Number(p.quantidadeVendida) || 0) === 0).length,
      arquivados,
    };

    res.json({ resumo, atalhos });
  } catch (erro) {
    next(erro);
  }
};

const SITUACOES_PRODUTO = ['sem_estoque', 'estoque_baixo', 'nunca_vendido', 'arquivados'];

/**
 * LISTAR MEUS PRODUTOS (privado)
 * GET /api/produtos
 */
export const listarProdutos = async (req, res, next) => {
  try {
    const { busca, categoria, ordenar = '-createdAt', arquivados = 'false', situacao } = req.query;

    const filtro = { dono: req.user._id }; // <- so os produtos DESTE usuário
    filtro.arquivado = arquivados === 'true' ? true : { $ne: true };
    if (busca) {
      const expressao = regexDeBusca(busca);
      filtro.$or = [{ nome: expressao }, { sku: expressao }, { codigoBarras: expressao }, { 'variantes.sku': expressao }, { 'variantes.codigoBarras': expressao }, { marca: expressao }];
    }
    if (categoria && categoria !== 'todas') filtro.categoria = categoria;

    // Filtro de situação (opcional). Nunca remove o escopo por dono.
    if (situacao !== undefined && situacao !== '' && situacao !== 'todos') {
      if (!SITUACOES_PRODUTO.includes(situacao)) {
        return res.status(400).json({ erro: 'Situação de produto inválida.' });
      }
      if (situacao === 'arquivados') {
        filtro.arquivado = true;
      } else {
        filtro.arquivado = { $ne: true }; // situações abaixo valem só para produtos ativos
        // $ifNull mantém compatibilidade com documentos antigos, criados antes
        // de esses contadores existirem no schema (campo ausente equivale a zero).
        if (situacao === 'sem_estoque') {
          filtro.$expr = { $lte: [{ $ifNull: ['$quantidadeEstoque', 0] }, 0] };
        }
        if (situacao === 'nunca_vendido') {
          filtro.$expr = { $lte: [{ $ifNull: ['$quantidadeVendida', 0] }, 0] };
        }
        if (situacao === 'estoque_baixo') {
          filtro.$expr = {
            $and: [
              { $gt: ['$quantidadeEstoque', 0] },
              { $lte: ['$quantidadeEstoque', { $ifNull: ['$estoqueMinimo', 5] }] },
            ],
          };
        }
      }
    }

    const produtos = await Product.find(filtro).sort(ordenar);
    res.json({ total: produtos.length, produtos });
  } catch (erro) {
    next(erro);
  }
};

/** GET /api/produtos/:id */
export const buscarProduto = async (req, res, next) => {
  try {
    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id });
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
    res.json({ produto });
  } catch (erro) {
    next(erro);
  }
};

/**
 * CRIAR PRODUTO (funcionalidade 2)
 * POST /api/produtos   (envia como formulário, porque tem foto junto)
 */
export const detalhesProduto = async (req, res, next) => {
  try {
    const filtro = { _id: req.params.id, dono: req.user._id };
    const [produto, movimentacoes, vendas] = await Promise.all([
      Product.findOne(filtro).lean({ virtuals: true }),
      StockMovement.find({ dono: req.user._id, produto: req.params.id }).sort('-data').limit(60).lean(),
      Sale.find({ dono: req.user._id, $or: [{ produto: req.params.id }, { 'itens.produto': req.params.id }] })
        .select('produto itens quantidade faturamento lucro data').lean(),
    ]);
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
    const resumo = vendas.reduce((acc, venda) => {
      const linhas = venda.itens?.length
        ? venda.itens.filter((item) => String(item.produto) === req.params.id)
        : [venda];
      acc.vendas += 1;
      for (const linha of linhas) {
        acc.unidades += linha.quantidade;
        acc.faturamento += linha.faturamento;
        acc.lucro += linha.lucro;
      }
      return acc;
    }, { vendas: 0, unidades: 0, faturamento: 0, lucro: 0 });
    res.json({ produto, movimentacoes, resumo });
  } catch (erro) { next(erro); }
};

export const criarProduto = async (req, res, next) => {
  let foto = null;
  try {
    const {
      nome, legenda, precoCusto, precoVenda, quantidadeEstoque, estoqueMinimo,
      categoria, visivelNoCatalogo, sku, codigoBarras, marca, unidade, localizacao, fornecedorId, variantes,
    } = req.body;

    if (!nome?.trim()) {
      return res.status(400).json({ erro: 'Informe o nome do produto.' });
    }

    // Guarda a foto primeiro; se o cadastro falhar depois, ela é apagada (veja o catch).
    await garantirLimiteDeProdutos(req.user, req.user._id);

    if (req.file) garantirImagensPermitidas(req.user);
    foto = req.file ? await salvarImagem(req.file.buffer, 'produtos') : null;

    const [categoriaProduto, fornecedor, skuProduto, barrasProduto] = await Promise.all([
      garantirCategoria(req.user._id, categoria),
      buscarFornecedor(req.user._id, fornecedorId),
      validarCodigoUnico(req.user._id, 'sku', sku),
      validarCodigoUnico(req.user._id, 'codigoBarras', codigoBarras),
    ]);
    const variantesProduto = await prepararVariantes(req.user._id, null, lerVariantes(variantes), [skuProduto, barrasProduto]);
    const produto = await Product.create({
      dono: req.user._id,
      nome: nome.trim(),
      legenda: legenda || '',
      sku: skuProduto,
      codigoBarras: barrasProduto,
      marca: textoSeguro(marca),
      precoCusto: paraNumero(precoCusto),
      precoVenda: paraNumero(precoVenda),
      quantidadeEstoque: variantesProduto.length
        ? variantesProduto.reduce((total, item) => total + item.quantidadeEstoque, 0)
        : inteiroNaoNegativo(quantidadeEstoque || 0, 'Estoque'),
      estoqueMinimo: paraNumero(estoqueMinimo, 5),
      unidade: textoSeguro(unidade, 20) || 'un',
      localizacao: textoSeguro(localizacao, 100),
      categoria: categoriaProduto,
      fornecedor: fornecedor?._id || null,
      nomeFornecedor: fornecedor?.nome || '',
      visivelNoCatalogo: visivelNoCatalogo !== 'false' && visivelNoCatalogo !== false,
      fotoUrl: foto?.url || '',
      fotoId: foto?.id || '',
      variantes: variantesProduto,
    });

    if (produto.quantidadeEstoque > 0) {
      let saldo = 0;
      const entradas = produto.variantes.length ? produto.variantes.filter((v) => v.quantidadeEstoque > 0) : [produto];
      for (const entrada of entradas) {
        const anterior = saldo;
        saldo += entrada.quantidadeEstoque;
        await StockMovement.create({
          dono: req.user._id, produto: produto._id, tipo: 'entrada',
          varianteId: produto.variantes.length ? entrada._id : null,
          nomeVariante: produto.variantes.length ? entrada.nome : '',
          quantidade: entrada.quantidadeEstoque, saldoAnterior: anterior, saldoAtual: saldo,
          motivo: 'Estoque inicial', custoUnitario: entrada.precoCusto,
        }).catch(() => {});
      }
    }
    produto.fotoId = undefined;
    res.status(201).json({ produto, mensagem: 'Produto cadastrado!' });
  } catch (erro) {
    if (foto) await apagarImagem(foto); // não deixa foto órfã se o cadastro falhou
    next(erro);
  }
};

/** PUT /api/produtos/:id */
export const atualizarProduto = async (req, res, next) => {
  let fotoNova = null;
  try {
    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id }).select('+fotoId');
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });

    const b = req.body;
    const saldoAnterior = produto.quantidadeEstoque;
    if (b.nome !== undefined) produto.nome = b.nome.trim();
    if (b.legenda !== undefined) produto.legenda = b.legenda;
    if (b.marca !== undefined) produto.marca = textoSeguro(b.marca);
    if (b.unidade !== undefined) produto.unidade = textoSeguro(b.unidade, 20) || 'un';
    if (b.localizacao !== undefined) produto.localizacao = textoSeguro(b.localizacao, 100);
    if (b.categoria !== undefined) produto.categoria = await garantirCategoria(req.user._id, b.categoria);
    if (b.precoCusto !== undefined) produto.precoCusto = paraNumero(b.precoCusto, produto.precoCusto);
    if (b.precoVenda !== undefined) produto.precoVenda = paraNumero(b.precoVenda, produto.precoVenda);
    if (b.quantidadeEstoque !== undefined && !produto.variantes.length) {
      produto.quantidadeEstoque = inteiroNaoNegativo(b.quantidadeEstoque, 'Estoque');
    }
    if (b.estoqueMinimo !== undefined) produto.estoqueMinimo = paraNumero(b.estoqueMinimo, produto.estoqueMinimo);
    if (b.sku !== undefined) produto.sku = await validarCodigoUnico(req.user._id, 'sku', b.sku, produto._id);
    if (b.codigoBarras !== undefined) produto.codigoBarras = await validarCodigoUnico(req.user._id, 'codigoBarras', b.codigoBarras, produto._id);
    if (b.fornecedorId !== undefined) {
      const fornecedor = await buscarFornecedor(req.user._id, b.fornecedorId);
      produto.fornecedor = fornecedor?._id || null;
      produto.nomeFornecedor = fornecedor?.nome || '';
    }
    if (b.visivelNoCatalogo !== undefined) {
      produto.visivelNoCatalogo = b.visivelNoCatalogo !== 'false' && b.visivelNoCatalogo !== false;
    }
    if (b.variantes !== undefined) {
      produto.variantes = await prepararVariantes(req.user._id, produto, lerVariantes(b.variantes));
    }

    let fotoAntiga = null;
    if (req.file) {
      garantirImagensPermitidas(req.user);
      fotoNova = await salvarImagem(req.file.buffer, 'produtos');
      fotoAntiga = { id: produto.fotoId, url: produto.fotoUrl };
      produto.fotoUrl = fotoNova.url;
      produto.fotoId = fotoNova.id;
      produto.variantes.forEach((variante) => {
        if (variante.fotoUrl === fotoAntiga.url) variante.fotoUrl = '';
      });
    }

    await produto.save();
    if (produto.quantidadeEstoque !== saldoAnterior) {
      await StockMovement.create({
        dono: req.user._id, produto: produto._id, tipo: 'ajuste',
        quantidade: produto.quantidadeEstoque - saldoAnterior,
        saldoAnterior, saldoAtual: produto.quantidadeEstoque,
        motivo: 'Ajuste feito na edição do produto',
      });
    }
    fotoNova = null; // salvou: a nova foto agora pertence ao produto
    // Só apaga a foto antiga depois de salvar a nova com sucesso.
    if (fotoAntiga) await apagarImagem(fotoAntiga);
    produto.fotoId = undefined;
    res.json({ produto, mensagem: 'Produto atualizado!' });
  } catch (erro) {
    if (fotoNova) await apagarImagem(fotoNova); // não deixa foto órfã se a edição falhou
    next(erro);
  }
};

/** Fotos extras: a foto principal continua no campo legado fotoUrl. */
export const adicionarFotosProduto = async (req, res, next) => {
  const salvas = [];
  try {
    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id });
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
    if (!req.files?.length) return res.status(400).json({ erro: 'Escolha ao menos uma foto.' });
    garantirImagensPermitidas(req.user);
    if (produto.fotos.length + req.files.length > 4) return res.status(400).json({ erro: 'Cada produto pode ter até quatro fotos extras.' });
    for (const arquivo of req.files) salvas.push(await salvarImagem(arquivo.buffer, 'produtos'));
    produto.fotos.push(...salvas.map((foto) => ({ url: foto.url, arquivoId: foto.id })));
    await produto.save();
    res.json({ produto, mensagem: 'Fotos adicionadas!' });
  } catch (erro) {
    await Promise.all(salvas.map((foto) => apagarImagem(foto)));
    next(erro);
  }
};

export const removerFotoProduto = async (req, res, next) => {
  try {
    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id });
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
    const foto = produto.fotos.id(req.params.fotoId);
    if (!foto) return res.status(404).json({ erro: 'Foto não encontrada.' });
    const arquivo = { id: foto.arquivoId, url: foto.url };
    produto.variantes.forEach((variante) => {
      if (variante.fotoUrl === foto.url) variante.fotoUrl = '';
    });
    foto.deleteOne();
    await produto.save();
    await apagarImagem(arquivo);
    res.json({ produto, mensagem: 'Foto removida.' });
  } catch (erro) { next(erro); }
};

/** DELETE /api/produtos/:id */
export const excluirProduto = async (req, res, next) => {
  try {
    const produto = await Product.findOneAndDelete({ _id: req.params.id, dono: req.user._id }).select('+fotoId');
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
    await apagarImagem({ id: produto.fotoId, url: produto.fotoUrl });
    await Promise.all((produto.fotos || []).map((foto) => apagarImagem({ id: foto.arquivoId, url: foto.url })));
    res.json({ mensagem: 'Produto excluído.' });
  } catch (erro) {
    next(erro);
  }
};

/**
 * REGISTRAR VENDA - tira do estoque e soma nas vendas.
 * POST /api/produtos/:id/vender   body: { quantidade: 2 }
 */
export const arquivarProduto = async (req, res, next) => {
  try {
    const arquivado = req.body.arquivado !== false;
    const produto = await Product.findOneAndUpdate(
      { _id: req.params.id, dono: req.user._id },
      { $set: { arquivado, ...(arquivado ? { visivelNoCatalogo: false } : {}) } },
      { new: true, runValidators: true }
    );
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });
    res.json({ produto, mensagem: arquivado ? 'Produto arquivado.' : 'Produto restaurado.' });
  } catch (erro) { next(erro); }
};

export const movimentarEstoque = async (req, res, next) => {
  let sessao;
  try {
    sessao = await mongoose.startSession();
    const tipo = req.body.tipo === 'saida' ? 'saida' : 'entrada';
    const quantidade = Number(req.body.quantidade);
    if (!Number.isSafeInteger(quantidade) || quantidade <= 0) return res.status(400).json({ erro: 'Informe uma quantidade inteira maior que zero.' });
    let produtoAtualizado;
    await sessao.withTransaction(async () => {
      const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id }).session(sessao);
      if (!produto) { const erro = new Error('Produto não encontrado.'); erro.status = 404; throw erro; }
      const variante = produto.variantes.length ? produto.variantes.id(req.body.varianteId) : null;
      if (produto.variantes.length && !variante) throw erroDeEntrada('Escolha uma variação válida para movimentar.');
      const saldoDisponivel = variante ? variante.quantidadeEstoque : produto.quantidadeEstoque;
      if (tipo === 'saida' && saldoDisponivel < quantidade) {
        const erro = new Error(`Estoque insuficiente. Há ${saldoDisponivel} disponível nesta variação.`);
        erro.status = 400;
        throw erro;
      }
      const saldoAnterior = produto.quantidadeEstoque;
      if (variante) variante.quantidadeEstoque += tipo === 'entrada' ? quantidade : -quantidade;
      produto.quantidadeEstoque += tipo === 'entrada' ? quantidade : -quantidade;
      if (tipo === 'entrada' && req.body.custoUnitario !== undefined && req.body.custoUnitario !== '') {
        const novoCusto = precoNaoNegativo(req.body.custoUnitario, 'Custo unitário');
        if (variante) variante.precoCusto = novoCusto;
        else produto.precoCusto = novoCusto;
      }
      await produto.save({ session: sessao });
      await StockMovement.create([{
        dono: req.user._id,
        produto: produto._id,
        varianteId: variante?._id || null,
        nomeVariante: variante?.nome || '',
        tipo,
        quantidade: tipo === 'entrada' ? quantidade : -quantidade,
        saldoAnterior,
        saldoAtual: produto.quantidadeEstoque,
        motivo: textoSeguro(req.body.motivo, 300) || (tipo === 'entrada' ? 'Reposição de estoque' : 'Saída manual'),
        custoUnitario: tipo === 'entrada' ? (variante?.precoCusto ?? produto.precoCusto) : null,
      }], { session: sessao });
      produtoAtualizado = produto;
    });
    res.json({ produto: produtoAtualizado, mensagem: tipo === 'entrada' ? 'Entrada registrada!' : 'Saída registrada!' });
  } catch (erro) { next(erro); }
  finally { if (sessao) await sessao.endSession(); }
};

const registrarVendaLegada = async (req, res, next) => {
  try {
    const quantidade = paraNumero(req.body.quantidade, 1);
    if (quantidade <= 0) return res.status(400).json({ erro: 'Informe uma quantidade maior que zero.' });

    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id });
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });

    if (produto.quantidadeEstoque < quantidade) {
      return res.status(400).json({
        erro: `Estoque insuficiente. Você tem apenas ${plural(produto.quantidadeEstoque, 'unidade', 'unidades')}.`,
      });
    }

    // Cliente é opcional; se veio um id, confirma que é um cliente desta usuária.
    let cliente = null;
    if (req.body.clienteId) {
      cliente = await Client.findOne({ _id: req.body.clienteId, dono: req.user._id }).lean();
      if (!cliente) return res.status(400).json({ erro: 'Cliente não encontrado.' });
    }

    produto.quantidadeEstoque -= quantidade;
    produto.quantidadeVendida += quantidade;
    await produto.save();

    // Grava a linha no histórico - e daqui que sai o balanço do mês.
    const faturamento = produto.precoVenda * quantidade;
    const custoTotal = produto.precoCusto * quantidade;

    const [canalVenda, formaPagamento] = await Promise.all([
      opcaoAtiva(SalesChannel, req.user._id, req.body.canalVenda, CANAIS_VENDA),
      opcaoAtiva(PaymentMethod, req.user._id, req.body.formaPagamento, FORMAS_PAGAMENTO),
    ]);

    const venda = await Sale.create({
      dono: req.user._id,
      produto: produto._id,
      nomeProduto: produto.nome,
      fotoProduto: produto.fotoUrl,
      categoria: produto.categoria,
      quantidade,
      precoCustoUnitario: produto.precoCusto,
      precoVendaUnitario: produto.precoVenda,
      faturamento,
      custoTotal,
      lucro: faturamento - custoTotal,
      canalVenda,
      formaPagamento,
      cliente: cliente?._id || null,
      nomeCliente: cliente?.nome || '',
      // Permite lancar uma venda de outro dia, se vier a data no pedido.
      data: req.body.data ? new Date(req.body.data) : new Date(),
      observacao: req.body.observacao || '',
    });

    res.json({
      produto,
      venda,
      mensagem: `Venda registrada! Lucro desta venda: ${reais(faturamento - custoTotal)}`,
    });
  } catch (erro) {
    next(erro);
  }
};

/** POST /api/produtos/:id/repor  body: { quantidade: 10 } */
const reporEstoqueLegado = async (req, res, next) => {
  try {
    const quantidade = paraNumero(req.body.quantidade, 0);
    if (quantidade <= 0) return res.status(400).json({ erro: 'Informe uma quantidade maior que zero.' });

    const produto = await Product.findOne({ _id: req.params.id, dono: req.user._id });
    if (!produto) return res.status(404).json({ erro: 'Produto não encontrado.' });

    produto.quantidadeEstoque += quantidade;
    await produto.save();
    res.json({ produto, mensagem: 'Estoque reposto!' });
  } catch (erro) {
    next(erro);
  }
};

/** Venda atômica: estoque, venda e histórico são confirmados juntos. */
export const registrarVenda = async (req, res, next) => {
  let sessao;
  try {
    sessao = await mongoose.startSession();
    const quantidade = Number(req.body.quantidade ?? 1);
    if (!Number.isSafeInteger(quantidade) || quantidade <= 0) return res.status(400).json({ erro: 'Informe uma quantidade inteira maior que zero.' });
    const [canalVenda, formaPagamento] = await Promise.all([
      opcaoAtiva(SalesChannel, req.user._id, req.body.canalVenda, CANAIS_VENDA),
      opcaoAtiva(PaymentMethod, req.user._id, req.body.formaPagamento, FORMAS_PAGAMENTO),
    ]);
    let produto;
    let venda;
    let lucro;
    await sessao.withTransaction(async () => {
      produto = await Product.findOne({
        _id: req.params.id, dono: req.user._id, arquivado: { $ne: true },
      }).session(sessao);
      if (!produto) { const erro = new Error('Produto não encontrado ou arquivado.'); erro.status = 404; throw erro; }
      const variante = produto.variantes.length ? produto.variantes.id(req.body.varianteId) : null;
      if (produto.variantes.length && !variante) throw erroDeEntrada('Escolha uma variação para vender.');
      const saldoDisponivel = variante ? variante.quantidadeEstoque : produto.quantidadeEstoque;
      if (saldoDisponivel < quantidade) {
        const erro = new Error(`Estoque insuficiente. Você tem apenas ${plural(saldoDisponivel, 'unidade', 'unidades')} desta opção.`);
        erro.status = 400;
        throw erro;
      }
      let cliente = null;
      if (req.body.clienteId) {
        cliente = await Client.findOne({ _id: req.body.clienteId, dono: req.user._id }).session(sessao).lean();
        if (!cliente) { const erro = new Error('Cliente não encontrado.'); erro.status = 400; throw erro; }
      }
      const saldoAnterior = produto.quantidadeEstoque;
      if (variante) {
        variante.quantidadeEstoque -= quantidade;
        variante.quantidadeVendida += quantidade;
      }
      produto.quantidadeEstoque -= quantidade;
      produto.quantidadeVendida += quantidade;
      await produto.save({ session: sessao });
      const precoVenda = variante?.precoVenda ?? produto.precoVenda;
      const precoCusto = variante?.precoCusto ?? produto.precoCusto;
      const faturamento = precoVenda * quantidade;
      const custoTotal = precoCusto * quantidade;
      lucro = faturamento - custoTotal;
      [venda] = await Sale.create([{
        dono: req.user._id, produto: produto._id, nomeProduto: produto.nome,
        varianteId: variante?._id || null, nomeVariante: variante?.nome || '',
        fotoProduto: produto.fotoUrl, categoria: produto.categoria, quantidade,
        precoCustoUnitario: precoCusto, precoVendaUnitario: precoVenda,
        faturamento, custoTotal, lucro, canalVenda, formaPagamento,
        cliente: cliente?._id || null, nomeCliente: cliente?.nome || '',
        data: req.body.data ? new Date(req.body.data) : new Date(),
        observacao: req.body.observacao || '',
      }], { session: sessao });
      await StockMovement.create([{
        dono: req.user._id, produto: produto._id, tipo: 'venda', quantidade: -quantidade,
        varianteId: variante?._id || null, nomeVariante: variante?.nome || '',
        saldoAnterior, saldoAtual: produto.quantidadeEstoque,
        motivo: 'Venda registrada', venda: venda._id, data: venda.data,
      }], { session: sessao });
    });
    res.json({ produto, venda, mensagem: `Venda registrada! Lucro desta venda: ${reais(lucro)}` });
  } catch (erro) { next(erro); }
  finally { if (sessao) await sessao.endSession(); }
};

export const reporEstoque = async (req, res, next) => {
  req.body.tipo = 'entrada';
  return movimentarEstoque(req, res, next);
};

// Mantidos sem rota durante a transição para facilitar auditoria do comportamento anterior.
void registrarVendaLegada;
void reporEstoqueLegado;
