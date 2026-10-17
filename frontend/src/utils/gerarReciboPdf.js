import { jsPDF } from 'jspdf';

const dinheiro = (valor) => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBr = (valor) => valor ? new Date(valor).toLocaleDateString('pt-BR') : '—';

/** Comprovante comercial, sem pretensão de substituir documento fiscal. */
export async function compartilharReciboPdf(venda, nomeLoja) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const margem = 18;
  let y = 23;
  const linha = (texto, tamanho = 11, negrito = false) => {
    pdf.setFont('helvetica', negrito ? 'bold' : 'normal');
    pdf.setFontSize(tamanho);
    const partes = pdf.splitTextToSize(String(texto), 174);
    for (const parte of partes) {
      if (y > 272) { pdf.addPage(); y = 22; }
      pdf.text(parte, margem, y);
      y += tamanho <= 9 ? 5 : 6.5;
    }
  };
  pdf.setTextColor(20, 38, 53);
  linha(nomeLoja, 18, true);
  y += 2;
  linha('Comprovante de venda', 13, true);
  linha(`Data da venda: ${dataBr(venda.data)}`, 10);
  linha(`Identificação: ${String(venda._id).slice(-8).toUpperCase()}`, 10);
  if (venda.nomeCliente) linha(`Cliente: ${venda.nomeCliente}`, 10);
  y += 4;
  pdf.setDrawColor(210, 220, 228);
  pdf.line(margem, y, 192, y);
  y += 8;
  linha('Itens', 12, true);
  const itens = venda.itens?.length ? venda.itens : [venda];
  itens.forEach((item) => {
    linha(`${item.quantidade} x ${item.nomeProduto}${item.nomeVariante ? ` - ${item.nomeVariante}` : ''}`, 10, true);
    linha(`Valor dos produtos: ${dinheiro(item.subtotal ?? item.precoVendaUnitario * item.quantidade)}`, 9);
    y += 2;
  });
  pdf.line(margem, y, 192, y);
  y += 8;
  if (venda.desconto > 0) linha(`Desconto: -${dinheiro(venda.desconto)}`, 10);
  if (venda.acrescimo > 0) linha(`Acréscimo: +${dinheiro(venda.acrescimo)}`, 10);
  if (venda.freteCobrado > 0) linha(`Frete: ${dinheiro(venda.freteCobrado)}`, 10);
  linha(`Total da venda: ${dinheiro(venda.faturamento)}`, 13, true);
  y += 3;
  if (venda.pagamentos?.length) {
    linha('Pagamento', 11, true);
    venda.pagamentos.forEach((parte) => {
      const vencimento = parte.vencimento ? ` · vence ${dataBr(parte.vencimento)}` : '';
      linha(`${parte.formaPagamento}: ${dinheiro(parte.valor)}${vencimento}`, 9);
    });
    linha(`Recebido: ${dinheiro(venda.valorRecebido ?? venda.faturamento)}`, 10);
    if (venda.valorPendente > 0) linha(`Pendente: ${dinheiro(venda.valorPendente)}`, 10, true);
  } else {
    linha(`Forma de pagamento: ${venda.formaPagamento || 'Não informada'}`, 10);
  }
  y += 5;
  linha('Este comprovante registra a venda no Stokais. Não é nota fiscal.', 8);

  const nome = `comprovante-venda-${String(venda._id).slice(-8)}.pdf`;
  const arquivo = new File([pdf.output('blob')], nome, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: 'Comprovante de venda' }); return; }
    catch (erro) { if (erro.name === 'AbortError') return; }
  }
  pdf.save(nome);
}
