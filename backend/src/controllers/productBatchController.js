import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import StockMovement from '../models/StockMovement.js';
import BatchLock from '../models/BatchLock.js';
import { normalizarNome, textoSeguro } from '../utils/normalizacao.js';
import { validarEntradaImportacao, validarIdsLote } from '../utils/produtoImportacao.js';
import { limiteProdutosDoUsuario } from '../config/planos.js';

const erro = (mensagem, status = 400) => Object.assign(new Error(mensagem), { status });

const analisar = async (dono, body, sessao = null) => {
  const linhas = validarEntradaImportacao(body);
  const skus = linhas.map((l) => l.item.sku).filter(Boolean);
  const barras = linhas.map((l) => l.item.codigoBarras).filter(Boolean);
  const consulta = Product.find({ dono, $or: [
    { sku: { $in: skus } }, { codigoBarras: { $in: barras } },
    { 'variantes.sku': { $in: skus } }, { 'variantes.codigoBarras': { $in: barras } },
  ] }).select('nome sku codigoBarras variantes.sku variantes.codigoBarras variantes._id');
  if (sessao) consulta.session(sessao);
  const existentes = (skus.length || barras.length) ? await consulta.lean() : [];

  for (const linha of linhas) {
    if (linha.erros.length) { linha.status = 'invalida'; continue; }
    const porSku = linha.item.sku ? existentes.filter((p) => p.sku === linha.item.sku || p.variantes?.some((v) => v.sku === linha.item.sku)) : [];
    const porBarras = linha.item.codigoBarras ? existentes.filter((p) => p.codigoBarras === linha.item.codigoBarras || p.variantes?.some((v) => v.codigoBarras === linha.item.codigoBarras)) : [];
    const ids = new Set([...porSku, ...porBarras].map((p) => String(p._id)));
    if (ids.size > 1) {
      linha.erros.push('SKU e código de barras pertencem a produtos diferentes.');
      linha.status = 'invalida';
    } else if (ids.size === 1) {
      const existente = [...porSku, ...porBarras][0];
      const codigoEmVariante = existente.variantes?.some((v) => v.sku === linha.item.sku || v.codigoBarras === linha.item.codigoBarras);
      if (codigoEmVariante || existente.variantes?.length) {
        linha.erros.push('Produto com variações não pode ser atualizado por esta planilha.');
        linha.status = 'invalida';
      } else {
        linha.status = 'conflito'; linha.produtoId = existente._id; linha.nomeExistente = existente.nome;
      }
    } else linha.status = 'valida';
  }
  const resumo = {
    total: linhas.length, validas: linhas.filter((l) => l.status === 'valida').length,
    conflitos: linhas.filter((l) => l.status === 'conflito').length,
    invalidas: linhas.filter((l) => l.status === 'invalida').length,
  };
  return { resumo, linhas };
};

export const validarImportacao = async (req, res, next) => {
  try { res.json(await analisar(req.user._id, req.body)); } catch (e) { next(e); }
};

export const importarProdutos = async (req, res, next) => {
  let sessao;
  try {
    const modo = req.body.modo === 'atualizar' ? 'atualizar' : req.body.modo === 'ignorar' ? 'ignorar' : null;
    if (!modo) throw erro('Escolha ignorar ou atualizar os produtos conflitantes.');
    sessao = await mongoose.startSession();
    let resultado;
    await sessao.withTransaction(async () => {
      // Serializa importações do mesmo dono. Se duas começarem juntas, o Mongo
      // repete a segunda transação e ela revalida os conflitos já gravados.
      await BatchLock.findOneAndUpdate(
        { dono: req.user._id }, { $inc: { versao: 1 } }, { upsert: true, session: sessao }
      );
      resultado = await analisar(req.user._id, req.body, sessao);
      const novas = resultado.linhas.filter((linha) => linha.status === 'valida').length;
      const limiteProdutos = limiteProdutosDoUsuario(req.user);
      if (limiteProdutos != null && novas) {
        const totalAtual = await Product.countDocuments({ dono: req.user._id, arquivado: { $ne: true } }).session(sessao);
        if (totalAtual + novas > limiteProdutos) {
          throw erro(`Esta importação passaria do limite de ${limiteProdutos} produtos do plano Essencial. Faça upgrade para continuar.`, 403);
        }
      }
      const processaveis = resultado.linhas.filter((l) => l.status === 'valida' || (l.status === 'conflito' && modo === 'atualizar'));
      const categorias = [...new Set(processaveis.map((l) => l.item.categoria))];
      for (const nome of categorias) {
        await Category.updateOne(
          { dono: req.user._id, nomeNormalizado: normalizarNome(nome) },
          { $setOnInsert: { dono: req.user._id, nome, nomeNormalizado: normalizarNome(nome), ativo: true } },
          { upsert: true, session: sessao }
        );
      }
      for (const linha of resultado.linhas) {
        if (linha.status === 'invalida' || (linha.status === 'conflito' && modo === 'ignorar')) {
          linha.resultado = linha.status === 'conflito' ? 'ignorada' : 'erro'; continue;
        }
        const dados = linha.item;
        if (linha.status === 'valida') {
          const [produto] = await Product.create([{ dono: req.user._id, ...dados }], { session: sessao });
          if (produto.quantidadeEstoque > 0) await StockMovement.create([{
            dono: req.user._id, produto: produto._id, tipo: 'entrada', quantidade: produto.quantidadeEstoque,
            saldoAnterior: 0, saldoAtual: produto.quantidadeEstoque, motivo: 'Estoque inicial por importação', custoUnitario: produto.precoCusto,
          }], { session: sessao });
          linha.produtoId = produto._id; linha.resultado = 'criada';
        } else {
          const produto = await Product.findOne({ _id: linha.produtoId, dono: req.user._id }).session(sessao);
          if (!produto || produto.variantes.length) throw erro('Um produto conflitante mudou durante a importação.', 409);
          const saldoAnterior = produto.quantidadeEstoque;
          Object.assign(produto, dados);
          await produto.save({ session: sessao });
          if (saldoAnterior !== produto.quantidadeEstoque) await StockMovement.create([{
            dono: req.user._id, produto: produto._id, tipo: 'ajuste', quantidade: produto.quantidadeEstoque - saldoAnterior,
            saldoAnterior, saldoAtual: produto.quantidadeEstoque, motivo: 'Ajuste por importação de produtos', custoUnitario: produto.precoCusto,
          }], { session: sessao });
          linha.resultado = 'atualizada';
        }
      }
    });
    const contagem = (valor) => resultado.linhas.filter((l) => l.resultado === valor).length;
    res.status(201).json({ ...resultado, resultado: { criadas: contagem('criada'), atualizadas: contagem('atualizada'), ignoradas: contagem('ignorada'), erros: contagem('erro') } });
  } catch (e) { next(e); }
  finally { if (sessao) await sessao.endSession(); }
};

export const atualizarProdutosEmLote = async (req, res, next) => {
  let sessao;
  try {
    const ids = validarIdsLote(req.body.ids);
    sessao = await mongoose.startSession();
    let atualizados;
    await sessao.withTransaction(async () => {
      const encontrados = await Product.countDocuments({ _id: { $in: ids }, dono: req.user._id }).session(sessao);
      if (encontrados !== ids.length) throw erro('Um ou mais produtos não foram encontrados.', 404);
      let alteracoes = {};
      if (typeof req.body.arquivar === 'boolean') {
        alteracoes = { arquivado: req.body.arquivar, ...(req.body.arquivar ? { visivelNoCatalogo: false } : {}) };
      } else {
        const entrada = req.body.alteracoes || {};
        if (entrada.categoria !== undefined) {
          const categoria = textoSeguro(entrada.categoria, 80);
          if (!categoria) throw erro('Informe uma categoria válida.');
          await Category.updateOne(
            { dono: req.user._id, nomeNormalizado: normalizarNome(categoria) },
            { $setOnInsert: { dono: req.user._id, nome: categoria, nomeNormalizado: normalizarNome(categoria), ativo: true } },
            { upsert: true, session: sessao }
          );
          alteracoes.categoria = categoria;
        }
        if (entrada.estoqueMinimo !== undefined) {
          const minimo = Number(entrada.estoqueMinimo);
          if (!Number.isSafeInteger(minimo) || minimo < 0 || minimo > 100000000) throw erro('Estoque mínimo inválido.');
          alteracoes.estoqueMinimo = minimo;
        }
        if (entrada.visivelNoCatalogo !== undefined) {
          if (typeof entrada.visivelNoCatalogo !== 'boolean') throw erro('Visibilidade inválida.');
          alteracoes.visivelNoCatalogo = entrada.visivelNoCatalogo;
        }
        if (!Object.keys(alteracoes).length) throw erro('Escolha ao menos uma alteração permitida.');
      }
      const resposta = await Product.updateMany({ _id: { $in: ids }, dono: req.user._id }, { $set: alteracoes }, { runValidators: true, session: sessao });
      atualizados = resposta.modifiedCount;
    });
    res.json({ selecionados: ids.length, atualizados, mensagem: `${atualizados} produto(s) atualizado(s).` });
  } catch (e) { next(e); }
  finally { if (sessao) await sessao.endSession(); }
};
