import { jsPDF } from 'jspdf';

const dinheiro = (valor) => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Relatório do mês em PDF (texto), para enviar ao contador/sócio ou guardar.
 * Recebe os dados que a tela de Relatórios já carregou.
 */
export async function compartilharRelatorioPdf(relatorio, mesRotulo, nomeLoja) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const margem = 18;
  let y = 23;
  const linha = (texto, tamanho = 11, negrito = false) => {
    pdf.setFont('helvetica', negrito ? 'bold' : 'normal');
    pdf.setFontSize(tamanho);
    const partes = pdf.splitTextToSize(String(texto), 174);
    for (const parte of partes) {
      if (y > 275) { pdf.addPage(); y = 22; }
      pdf.text(parte, margem, y);
      y += tamanho <= 9 ? 5 : 6.5;
    }
  };
  const divisoria = () => {
    y += 2;
    pdf.setDrawColor(210, 220, 228);
    pdf.line(margem, y, 192, y);
    y += 6;
  };
  const parValor = (rotulo, valor, negrito = false) => {
    if (y > 275) { pdf.addPage(); y = 22; }
    pdf.setFont('helvetica', negrito ? 'bold' : 'normal');
    pdf.setFontSize(10);
    pdf.text(String(rotulo), margem, y);
    pdf.text(dinheiro(valor), 192, y, { align: 'right' });
    y += 6;
  };

  const r = relatorio.resumo;
  pdf.setTextColor(20, 38, 53);
  linha(nomeLoja || 'Minha loja', 18, true);
  y += 1;
  linha(`Relatório de ${mesRotulo}`, 13, true);
  y += 2;

  parValor('Faturamento', r.faturamento);
  parValor('Custo dos produtos', r.custo);
  parValor('Lucro das vendas', r.lucroBruto);
  parValor('Gastos do negócio', r.gastos);
  divisoria();
  parValor('Lucro líquido do mês', r.lucroLiquido, true);
  linha(`${r.numeroVendas} venda(s) no período`, 9);
  divisoria();

  const secaoBarras = (titulo, itens, campo) => {
    if (!itens?.length) return;
    linha(titulo, 12, true);
    itens.forEach((i) => parValor(i.rotulo, i[campo]));
    y += 2;
  };
  secaoBarras('Por canal de venda (lucro)', relatorio.porCanal, 'lucro');
  secaoBarras('Por forma de pagamento (lucro)', relatorio.porPagamento, 'lucro');
  secaoBarras('Gastos por categoria', relatorio.gastosPorCategoria, 'valor');

  if (relatorio.produtos?.length) {
    const maisLucrativos = [...relatorio.produtos].sort((a, b) => b.lucro - a.lucro).slice(0, 5);
    linha('Produtos mais lucrativos', 12, true);
    maisLucrativos.forEach((p, i) => parValor(`${i + 1}. ${p.nome} (${p.quantidade} vend.)`, p.lucro));
    y += 2;
  }

  y += 4;
  linha('Relatório gerado pelo Stokais. Não é documento fiscal.', 8);

  const nome = `relatorio-${mesRotulo.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
  const arquivo = new File([pdf.output('blob')], nome, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: `Relatório de ${mesRotulo}` }); return; }
    catch (erro) { if (erro.name === 'AbortError') return; }
  }
  pdf.save(nome);
}
