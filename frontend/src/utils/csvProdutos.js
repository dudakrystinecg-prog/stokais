/**
 * IMPORTAÇÃO DE PRODUTOS POR CSV (frontend)
 *
 * Parser robusto (máquina de estados) que respeita BOM, ";", aspas e quebras
 * de linha dentro de campos — nada de split(';') ingênuo. Mapeia os cabeçalhos
 * do CSV exportado pelo próprio Stokais e classifica cada linha em
 * válida / inválida / conflito (SKU ou código de barras já existente).
 *
 * Funções puras, testáveis. Não faz requisições.
 */
import { serializarCsv } from './gerarCsv.js';

const semAcento = (texto) =>
  String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Cabeçalhos aceitos -> campo interno. */
const MAPA_CABECALHOS = {
  nome: 'nome',
  categoria: 'categoria',
  sku: 'sku',
  'codigo de barras': 'codigoBarras',
  codigo: 'codigoBarras',
  marca: 'marca',
  unidade: 'unidade',
  localizacao: 'localizacao',
  custo: 'precoCusto',
  'preco de custo': 'precoCusto',
  preco: 'precoVenda',
  'preco de venda': 'precoVenda',
  estoque: 'quantidadeEstoque',
  'quantidade em estoque': 'quantidadeEstoque',
  'estoque minimo': 'estoqueMinimo',
  'visivel no catalogo': 'visivelNoCatalogo',
  visivel: 'visivelNoCatalogo',
};

/** Ordem das colunas na prévia/exportação de erros. */
export const CAMPOS_IMPORTACAO = [
  'nome', 'categoria', 'sku', 'codigoBarras', 'marca', 'unidade',
  'localizacao', 'precoCusto', 'precoVenda', 'quantidadeEstoque', 'estoqueMinimo', 'visivelNoCatalogo',
];

const ROTULOS = {
  nome: 'Nome', categoria: 'Categoria', sku: 'SKU', codigoBarras: 'Código de barras',
  marca: 'Marca', unidade: 'Unidade', localizacao: 'Localização', precoCusto: 'Custo',
  precoVenda: 'Preço', quantidadeEstoque: 'Estoque', estoqueMinimo: 'Estoque mínimo',
  visivelNoCatalogo: 'Visível no catálogo',
};

/** Detecta o separador pela primeira linha (; padrão pt-BR; senão vírgula). */
const detectarSeparador = (texto) => {
  const primeira = texto.split(/\r?\n/)[0] || '';
  const pontoVirgula = (primeira.match(/;/g) || []).length;
  const virgula = (primeira.match(/,/g) || []).length;
  return virgula > pontoVirgula ? ',' : ';';
};

/**
 * Faz o parse do CSV em uma matriz de linhas (arrays de células).
 * Respeita aspas ("campo com ; e ""aspas"""), BOM e quebras \r\n / \n.
 */
export const analisarCsv = (texto, separador) => {
  const conteudo = String(texto ?? '').replace(/^﻿/, '');
  const sep = separador || detectarSeparador(conteudo);
  const linhas = [];
  let celula = '';
  let linha = [];
  let dentroAspas = false;

  for (let i = 0; i < conteudo.length; i += 1) {
    const c = conteudo[i];
    if (dentroAspas) {
      if (c === '"') {
        if (conteudo[i + 1] === '"') { celula += '"'; i += 1; }
        else dentroAspas = false;
      } else {
        celula += c;
      }
    } else if (c === '"') {
      dentroAspas = true;
    } else if (c === sep) {
      linha.push(celula); celula = '';
    } else if (c === '\n') {
      linha.push(celula); linhas.push(linha); linha = []; celula = '';
    } else if (c !== '\r') {
      celula += c;
    }
  }
  if (celula !== '' || linha.length) { linha.push(celula); linhas.push(linha); }

  // Descarta linhas totalmente vazias.
  return linhas.filter((l) => l.some((v) => String(v).trim() !== ''));
};

/** "10,00" | "10.00" | "10" -> número; inválido -> null. */
export const paraNumero = (valor) => {
  const texto = String(valor ?? '').trim().replace(/\./g, '').replace(',', '.');
  if (texto === '') return null;
  const n = Number(texto);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Inteiro >= 0 ou null. */
export const paraInteiro = (valor) => {
  const texto = String(valor ?? '').trim();
  if (texto === '') return null;
  const n = Number(texto);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

/** "sim"/"true"/"1" -> true; "não"/"false"/"0" -> false; vazio -> padrão. */
export const paraBooleano = (valor, padrao = true) => {
  const t = semAcento(valor);
  if (t === '') return padrao;
  if (['sim', 'true', '1', 'verdadeiro', 'x'].includes(t)) return true;
  if (['nao', 'false', '0', 'falso'].includes(t)) return false;
  return padrao;
};

/**
 * Monta a importação a partir do texto do CSV.
 * @returns {{ erro?: string, desconhecidas?: string[], itens?: Array }}
 *   Cada item tem os campos + `linha`, `_status` ('valida'|'invalida'|'conflito')
 *   e `_erros` (lista de motivos).
 */
export const montarImportacao = (texto, { produtosExistentes = [] } = {}) => {
  const linhas = analisarCsv(texto);
  if (linhas.length === 0) return { erro: 'O arquivo está vazio.' };
  if (linhas.length === 1) return { erro: 'O arquivo só tem o cabeçalho, sem produtos.' };

  const cabecalho = linhas[0].map(semAcento);
  const mapa = cabecalho.map((h) => MAPA_CABECALHOS[h] || null);
  if (!mapa.includes('nome')) {
    return { erro: 'Não encontrei a coluna "Nome". Use o CSV exportado pelo próprio Stokais.' };
  }
  const desconhecidas = cabecalho.filter((_, i) => !mapa[i]);

  const skusExistentes = new Set(produtosExistentes.map((p) => semAcento(p.sku)).filter(Boolean));
  const barrasExistentes = new Set(produtosExistentes.map((p) => String(p.codigoBarras || '').trim()).filter(Boolean));
  const skusNoArquivo = new Set();
  const barrasNoArquivo = new Set();

  const itens = [];
  for (let r = 1; r < linhas.length; r += 1) {
    const bruta = linhas[r];
    const obj = { linha: r + 1 }; // 1-based, contando o cabeçalho
    mapa.forEach((campo, i) => { if (campo) obj[campo] = String(bruta[i] ?? '').trim(); });

    const erros = [];
    if (!obj.nome) erros.push('Nome vazio');

    const custo = paraNumero(obj.precoCusto);
    if (obj.precoCusto && custo === null) erros.push('Custo inválido');
    const venda = paraNumero(obj.precoVenda);
    if (obj.precoVenda && venda === null) erros.push('Preço inválido');
    const estoque = paraInteiro(obj.quantidadeEstoque);
    if (obj.quantidadeEstoque && estoque === null) erros.push('Estoque inválido');
    const minimo = paraInteiro(obj.estoqueMinimo);
    if (obj.estoqueMinimo && minimo === null) erros.push('Estoque mínimo inválido');

    obj.precoCusto = custo ?? 0;
    obj.precoVenda = venda ?? 0;
    obj.quantidadeEstoque = estoque ?? 0;
    obj.estoqueMinimo = minimo ?? 5;
    obj.unidade = obj.unidade || 'un';
    obj.visivelNoCatalogo = paraBooleano(obj.visivelNoCatalogo, true);

    let status = erros.length ? 'invalida' : 'valida';
    if (status === 'valida') {
      const skuNorm = semAcento(obj.sku);
      const barra = String(obj.codigoBarras || '').trim();
      const duplicadoNoArquivo = (skuNorm && skusNoArquivo.has(skuNorm)) || (barra && barrasNoArquivo.has(barra));
      const jaExiste = (skuNorm && skusExistentes.has(skuNorm)) || (barra && barrasExistentes.has(barra));
      if (duplicadoNoArquivo) { status = 'invalida'; erros.push('SKU/código repetido no próprio arquivo'); }
      else if (jaExiste) { status = 'conflito'; }
      if (skuNorm) skusNoArquivo.add(skuNorm);
      if (barra) barrasNoArquivo.add(barra);
    }

    itens.push({ ...obj, _status: status, _erros: erros });
  }

  return { desconhecidas, itens };
};

/** CSV apenas com as linhas que falharam (para a pessoa corrigir e reenviar). */
export const csvDeErros = (itens = []) => {
  const colunas = [
    { titulo: 'Linha', valor: (i) => i.linha },
    ...CAMPOS_IMPORTACAO.map((campo) => ({
      titulo: ROTULOS[campo],
      valor: (i) => (campo === 'visivelNoCatalogo' ? (i[campo] ? 'Sim' : 'Não') : i[campo]),
    })),
    { titulo: 'Erro', valor: (i) => (i._erros || []).join('; ') || 'Conflito com produto existente' },
  ];
  return serializarCsv(itens, colunas);
};
