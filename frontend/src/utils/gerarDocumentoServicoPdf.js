import { jsPDF } from 'jspdf';

const moeda = (valor) => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const data = (valor) => valor ? new Intl.DateTimeFormat('pt-BR').format(new Date(valor)) : '—';
export const nomeSeguroDocumento = (tipo, numero, loja = '') => `${tipo === 'ordem' ? 'ordem-servico' : 'orcamento'}-${numero || 'sem-numero'}-${String(loja || 'stokais').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'stokais'}.pdf`;

export function criarDocumentoServicoPdf(documento, tipo, loja = {}) {
  const ehOrdem = tipo === 'ordem';
  const titulo = ehOrdem ? 'ORDEM DE SERVIÇO' : 'ORÇAMENTO';
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const margem = 16; const largura = 178; let y = 18;
  const cor = String(loja?.corTema || '#00D4FF').replace('#', '');
  const rgb = cor.length === 6 ? [parseInt(cor.slice(0, 2), 16), parseInt(cor.slice(2, 4), 16), parseInt(cor.slice(4, 6), 16)] : [0, 180, 220];
  const novaPagina = () => { pdf.addPage(); y = 18; cabecalho(false); };
  const garantir = (altura = 12) => { if (y + altura > 278) novaPagina(); };
  const texto = (valor, x, tamanho = 9, negrito = false, max = largura) => {
    pdf.setFont('helvetica', negrito ? 'bold' : 'normal'); pdf.setFontSize(tamanho); pdf.setTextColor(32, 39, 51);
    const linhas = pdf.splitTextToSize(String(valor || ''), max); garantir(linhas.length * 4.5); pdf.text(linhas, x, y); y += linhas.length * 4.5; return linhas;
  };
  const cabecalho = (principal = true) => {
    pdf.setFillColor(...rgb); pdf.rect(0, 0, 210, principal ? 37 : 12, 'F');
    if (!principal) { pdf.setTextColor(255, 255, 255); pdf.setFontSize(8); pdf.setFont('helvetica', 'bold'); pdf.text(`${titulo} #${documento.numero}`, margem, 8); return; }
    pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18); pdf.text(loja?.nome || 'Minha loja', margem, 15);
    pdf.setFontSize(10); pdf.text(titulo, margem, 25); pdf.setFontSize(15); pdf.text(`#${documento.numero}`, 194, 24, { align: 'right' });
    y = 47;
  };
  const linhaInfo = (rotulo, valor, x, larguraColuna) => {
    pdf.setTextColor(105, 113, 126); pdf.setFontSize(7.5); pdf.setFont('helvetica', 'bold'); pdf.text(rotulo.toUpperCase(), x, y);
    pdf.setTextColor(32, 39, 51); pdf.setFontSize(9.5); pdf.text(pdf.splitTextToSize(String(valor || '—'), larguraColuna)[0], x, y + 5);
  };

  cabecalho();
  linhaInfo('Cliente', documento.nomeCliente, margem, 72);
  linhaInfo(ehOrdem ? 'Aberta em' : 'Emitido em', data(documento.createdAt), 92, 45);
  linhaInfo(ehOrdem ? 'Situação' : 'Validade', ehOrdem ? String(documento.status || '').replace('_', ' ') : data(documento.validade), 145, 49);
  y += 17;
  if (documento.equipamento) { linhaInfo('Equipamento / referência', documento.equipamento, margem, largura); y += 13; }
  if (ehOrdem && documento.defeito) { texto('DEFEITO RELATADO', margem, 7.5, true); texto(documento.defeito, margem, 9, false); y += 3; }

  pdf.setFillColor(240, 244, 248); pdf.roundedRect(margem, y, largura, 8, 1.5, 1.5, 'F');
  pdf.setTextColor(90, 99, 112); pdf.setFontSize(7.5); pdf.setFont('helvetica', 'bold');
  pdf.text('ITEM', margem + 3, y + 5.2); pdf.text('QTD.', 133, y + 5.2, { align: 'right' }); pdf.text('UNITÁRIO', 163, y + 5.2, { align: 'right' }); pdf.text('TOTAL', 191, y + 5.2, { align: 'right' }); y += 12;
  for (const item of documento.itens || []) {
    garantir(14); const inicio = y;
    pdf.setTextColor(32, 39, 51); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9);
    const descricao = pdf.splitTextToSize(item.descricao || 'Item', 98).slice(0, 2); pdf.text(descricao, margem + 3, y);
    pdf.text(String(item.quantidade), 133, y, { align: 'right' }); pdf.text(moeda(item.precoUnitario), 163, y, { align: 'right' }); pdf.text(moeda(item.subtotal), 191, y, { align: 'right' });
    y += Math.max(8, descricao.length * 4.2 + 3); pdf.setDrawColor(230, 234, 240); pdf.line(margem, y, margem + largura, y); y += 4;
    if (y <= inicio) y = inicio + 12;
  }
  garantir(35); y += 2;
  const totalLinha = (rotulo, valor, destaque = false) => { pdf.setFont('helvetica', destaque ? 'bold' : 'normal'); pdf.setFontSize(destaque ? 13 : 9); pdf.setTextColor(destaque ? rgb[0] : 70, destaque ? rgb[1] : 78, destaque ? rgb[2] : 90); pdf.text(rotulo, 145, y, { align: 'right' }); pdf.text(moeda(valor), 194, y, { align: 'right' }); y += destaque ? 8 : 6; };
  totalLinha('Subtotal', documento.subtotal); if (documento.desconto) totalLinha('Desconto', -documento.desconto); totalLinha('TOTAL', documento.total, true);

  if (ehOrdem && documento.diagnostico) { garantir(24); y += 4; texto('DIAGNÓSTICO / SERVIÇO REALIZADO', margem, 7.5, true); texto(documento.diagnostico, margem, 9); }
  if (documento.observacao) { garantir(20); y += 4; texto('OBSERVAÇÕES', margem, 7.5, true); texto(documento.observacao, margem, 9); }
  garantir(32); y += 15; pdf.setDrawColor(145, 151, 162); pdf.line(margem, y, 88, y); pdf.line(119, y, 194, y); pdf.setTextColor(105, 113, 126); pdf.setFontSize(7.5); pdf.text('Responsável pela loja', 52, y + 5, { align: 'center' }); pdf.text('Cliente', 156, y + 5, { align: 'center' });

  const paginas = pdf.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    pdf.setPage(pagina); pdf.setTextColor(120, 127, 139); pdf.setFontSize(7);
    const contatos = [loja?.whatsapp && `WhatsApp ${loja.whatsapp}`, loja?.instagram && `@${String(loja.instagram).replace('@', '')}`].filter(Boolean).join(' · ');
    pdf.text(`${contatos || 'Gerado pelo Stokais'} · Documento não fiscal`, margem, 289); pdf.text(`${pagina}/${paginas}`, 194, 289, { align: 'right' });
  }
  return pdf;
}

export function arquivoDocumentoServico(documento, tipo, loja) {
  const pdf = criarDocumentoServicoPdf(documento, tipo, loja);
  const nome = nomeSeguroDocumento(tipo, documento.numero, loja?.nome);
  return { pdf, nome, arquivo: new File([pdf.output('blob')], nome, { type: 'application/pdf' }) };
}
