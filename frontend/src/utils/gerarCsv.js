/**
 * GERADOR DE CSV (compatível com Excel em português)
 *
 * - UTF-8 com BOM, para acentos abrirem certo no Excel;
 * - separador ";" (padrão do Excel em pt-BR);
 * - valores com ";", aspas ou quebra de linha são escapados entre aspas;
 * - dinheiro com duas casas e vírgula decimal;
 * - datas no formato dd/mm/aaaa.
 *
 * `serializarCsv` é uma função pura (testável). `baixarCsv` usa o navegador.
 */

const BOM = '﻿';
const SEP = ';';
const FIM_LINHA = '\r\n';

/** Escapa um valor para uma célula CSV. */
export const escaparCelula = (valor) => {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  if (/["\n\r;]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
};

/** Dinheiro para CSV: 19.9 -> "19,90" (vírgula decimal, sem símbolo). */
export const dinheiroCsv = (valor) => (Number(valor) || 0).toFixed(2).replace('.', ',');

/** Data legível para CSV: ISO/Date -> "dd/mm/aaaa" (vazio se não houver). */
export const dataCsv = (valor) => {
  if (!valor) return '';
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR');
};

/**
 * Monta o texto CSV.
 * @param {Array<Object>} linhas  dados
 * @param {Array<{chave?:string, titulo:string, valor?:Function}>} colunas
 *   cada coluna tem um título; o valor vem de `linha[chave]` ou de `valor(linha)`.
 */
export const serializarCsv = (linhas, colunas) => {
  const cabecalho = colunas.map((coluna) => escaparCelula(coluna.titulo)).join(SEP);
  const corpo = (linhas || []).map((linha) =>
    colunas
      .map((coluna) => {
        const valor = typeof coluna.valor === 'function' ? coluna.valor(linha) : linha[coluna.chave];
        return escaparCelula(valor);
      })
      .join(SEP)
  );
  return BOM + [cabecalho, ...corpo].join(FIM_LINHA);
};

/** Dispara o download do CSV no navegador. */
export const baixarCsv = (nomeArquivo, conteudo) => {
  const nome = nomeArquivo.toLowerCase().endsWith('.csv') ? nomeArquivo : `${nomeArquivo}.csv`;
  const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Nome de arquivo seguro: "Relatório de Setembro" -> "relatorio-de-setembro". */
export const nomeArquivoSeguro = (texto) =>
  String(texto)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
