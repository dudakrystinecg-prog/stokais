import mongoose from 'mongoose';
import { normalizarNome, textoSeguro } from './normalizacao.js';
import { valorEmCentavos, reaisDeCentavos } from './valoresVenda.js';

const booleano = (valor, padrao = true) => {
  if (valor === undefined || valor === null || valor === '') return padrao;
  if (typeof valor === 'boolean') return valor;
  const texto = normalizarNome(String(valor));
  if (['sim', 'true', '1', 'yes'].includes(texto)) return true;
  if (['nao', 'false', '0', 'no'].includes(texto)) return false;
  throw new Error('Visibilidade deve ser Sim ou Não.');
};

const inteiro = (valor, rotulo, padrao) => {
  if (valor === undefined || valor === null || valor === '') return padrao;
  const numero = Number(valor);
  if (!Number.isSafeInteger(numero) || numero < 0 || numero > 100000000) throw new Error(`${rotulo} deve ser um inteiro não negativo.`);
  return numero;
};

export const normalizarLinhaImportacao = (entrada, indice) => {
  const erros = [];
  const linha = Number.isSafeInteger(Number(entrada?.linha)) ? Number(entrada.linha) : indice + 2;
  const capturar = (fn, padrao) => { try { return fn(); } catch (e) { erros.push(e.message); return padrao; } };
  const nome = textoSeguro(entrada?.nome, 200);
  if (!nome) erros.push('Nome é obrigatório.');
  const sku = textoSeguro(entrada?.sku, 60).toUpperCase();
  const codigoBarras = textoSeguro(entrada?.codigoBarras, 80);
  const precoCusto = capturar(() => reaisDeCentavos(valorEmCentavos(entrada?.precoCusto ?? '0', 'Custo')), 0);
  const precoVenda = capturar(() => reaisDeCentavos(valorEmCentavos(entrada?.precoVenda ?? '0', 'Preço')), 0);
  const quantidadeEstoque = capturar(() => inteiro(entrada?.quantidadeEstoque, 'Estoque', 0), 0);
  const estoqueMinimo = capturar(() => inteiro(entrada?.estoqueMinimo, 'Estoque mínimo', 5), 5);
  const visivelNoCatalogo = capturar(() => booleano(entrada?.visivelNoCatalogo, true), true);
  return {
    linha, erros,
    item: {
      nome, categoria: textoSeguro(entrada?.categoria, 80) || 'Geral', sku, codigoBarras,
      marca: textoSeguro(entrada?.marca, 80), unidade: textoSeguro(entrada?.unidade, 20) || 'un',
      localizacao: textoSeguro(entrada?.localizacao, 100), precoCusto, precoVenda,
      quantidadeEstoque, estoqueMinimo, visivelNoCatalogo,
    },
  };
};

export const validarEntradaImportacao = (body = {}) => {
  if (!Array.isArray(body.itens) || body.itens.length < 1) {
    throw Object.assign(new Error('Envie ao menos uma linha para importar.'), { status: 400 });
  }
  if (body.itens.length > 500) throw Object.assign(new Error('Importe no máximo 500 produtos por vez.'), { status: 400 });
  const linhas = body.itens.map(normalizarLinhaImportacao);
  const codigos = new Map();
  for (const linha of linhas) {
    for (const [tipo, valor] of [['SKU', linha.item.sku], ['Código de barras', linha.item.codigoBarras]]) {
      if (!valor) continue;
      const chave = `${tipo}:${valor}`;
      if (codigos.has(chave)) {
        linha.erros.push(`${tipo} repetido na linha ${codigos.get(chave)}.`);
      } else codigos.set(chave, linha.linha);
    }
  }
  return linhas;
};

export const validarIdsLote = (ids) => {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 500) throw Object.assign(new Error('Selecione entre 1 e 500 produtos.'), { status: 400 });
  const unicos = [...new Set(ids.map(String))];
  if (unicos.some((id) => !mongoose.isValidObjectId(id))) throw Object.assign(new Error('Há um produto inválido na seleção.'), { status: 400 });
  return unicos;
};
