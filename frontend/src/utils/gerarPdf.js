import { jsPDF } from 'jspdf';
import { urlImagem } from '../api/client.js';
import { temaDoCatalogo, hexParaRgb } from './cores.js';

/* ==========================================================
   GERADOR DE PDF DO CATÁLOGO
   Feito para tela (enviar por WhatsApp), não para impressao:
   por isso usa fundo escuro de ponta a ponta.

   Base neutra escura + cor de destaque da loja SOMENTE em:
   faixa do cabeçalho, preços e rodapé.
   Regras de contraste identicas as do catálogo online (cores.js).

   IMPORTANTE: aqui so entram foto, nome, preço de VENDA e legenda.
   Custo e lucro nunca chegam nesta função.
   ========================================================== */

const LARGURA = 210; // A4 em milimetros
const ALTURA = 297;
const MARGEM = 12;

/** Baixa uma imagem e converte para o formato que o PDF entende. */
const carregarImagem = (url) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const maxLado = 600; // reduz para o arquivo não ficar pesado no WhatsApp
        const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
        canvas.width = img.width * escala;
        canvas.height = img.height * escala;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ dados: canvas.toDataURL('image/jpeg', 0.84), proporcao: img.width / img.height });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = urlImagem(url);
  });

const formatarPreco = (valor) => `R$ ${Number(valor || 0).toFixed(2).replace('.', ',')}`;

/**
 * @param {object} loja      { nome, whatsapp, telefone, instagram, descrição, corTema }
 * @param {array}  produtos  [{ nome, legenda, precoVenda, fotoUrl }]
 */
export async function gerarCatalogoPdf(loja, produtos) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const tema = temaDoCatalogo(loja?.corTema);

  const cor = {
    fundo: hexParaRgb(tema.fundo),
    superficie: hexParaRgb(tema.superficie),
    fotoVazia: hexParaRgb(tema.fotoVazia),
    texto: hexParaRgb(tema.texto),
    textoSecundario: hexParaRgb(tema.textoSecundario),
    textoTerciario: hexParaRgb(tema.textoTerciario),
    destaque: hexParaRgb(tema.destaque),
    sobreDestaque: hexParaRgb(tema.textoSobreDestaque),
    preco: hexParaRgb(tema.destaqueComoTexto),
  };

  const preencher = (rgb) => pdf.setFillColor(...rgb);
  const escrever = (rgb) => pdf.setTextColor(...rgb);

  const fotos = await Promise.all(
    produtos.map((p) => (p.fotoUrl ? carregarImagem(p.fotoUrl) : Promise.resolve(null)))
  );

  /* ---------- Fundo escuro da página inteira ---------- */
  const desenharFundo = () => {
    preencher(cor.fundo);
    pdf.rect(0, 0, LARGURA, ALTURA, 'F');
  };

  /* ---------- Cabeçalho: faixa na cor da loja ---------- */
  const ALTURA_TOPO = 44;
  const desenharCabecalho = () => {
    preencher(cor.destaque);
    pdf.rect(0, 0, LARGURA, ALTURA_TOPO, 'F');

    escrever(cor.sobreDestaque);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(24);
    pdf.text(loja?.nome || 'Catálogo', MARGEM, 19);

    if (loja?.descricao) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.text(pdf.splitTextToSize(loja.descricao, LARGURA - MARGEM * 2)[0] || '', MARGEM, 26.5);
    }

    const contatos = [];
    if (loja?.whatsapp) contatos.push(`WhatsApp ${loja.whatsapp}`);
    if (loja?.telefone) contatos.push(`Tel ${loja.telefone}`);
    if (loja?.instagram) contatos.push(`@${String(loja.instagram).replace('@', '')}`);
    if (contatos.length) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.text(contatos.join('     '), MARGEM, 36.5);
    }
  };

  /* ---------- Rodapé neutro ---------- */
  const desenharRodape = (pagina, totalPaginas) => {
    const y = ALTURA - 7;

    preencher(cor.destaque);
    pdf.rect(MARGEM, y - 5.5, 1.2, 7, 'F');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    escrever(cor.texto);
    const chamada = loja?.whatsapp ? `Pedidos pelo WhatsApp ${loja.whatsapp}` : 'Faça seu pedido';
    pdf.text(chamada, MARGEM + 4, y);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    escrever(cor.textoTerciario);
    pdf.text(`${pagina}/${totalPaginas}   ·   stokais.com.br`, LARGURA - MARGEM, y, { align: 'right' });
  };

  /* ---------- Grade: 2 colunas x 3 linhas ---------- */
  const COLUNAS = 2;
  const LINHAS = 3;
  const POR_PAGINA = COLUNAS * LINHAS;
  const GAP = 7;

  const largCard = (LARGURA - MARGEM * 2 - GAP * (COLUNAS - 1)) / COLUNAS;
  const topoGrade = ALTURA_TOPO + 9;
  const altCard = (ALTURA - topoGrade - 18 - GAP * (LINHAS - 1)) / LINHAS;
  const totalPaginas = Math.max(1, Math.ceil(produtos.length / POR_PAGINA));

  produtos.forEach((produto, indice) => {
    const posicao = indice % POR_PAGINA;
    const pagina = Math.floor(indice / POR_PAGINA) + 1;

    if (posicao === 0) {
      if (indice > 0) pdf.addPage();
      desenharFundo();
      desenharCabecalho();
      desenharRodape(pagina, totalPaginas);
    }

    const x = MARGEM + (posicao % COLUNAS) * (largCard + GAP);
    const y = topoGrade + Math.floor(posicao / COLUNAS) * (altCard + GAP);

    /* Card */
    preencher(cor.superficie);
    pdf.roundedRect(x, y, largCard, altCard, 3, 3, 'F');

    /* Foto (preenche a largura do card, cortada no topo arredondado) */
    const altFoto = altCard * 0.54;
    const foto = fotos[indice];
    if (foto) {
      const areaProp = largCard / altFoto;
      let larg = largCard;
      let alt = altFoto;
      if (foto.proporcao > areaProp) larg = alt * foto.proporcao;
      else alt = larg / foto.proporcao;

      // Recorte: so desenha o que cabe na area da foto.
      pdf.saveGraphicsState();
      pdf.roundedRect(x, y, largCard, altFoto, 3, 3, null);
      pdf.clip();
      pdf.discardPath();
      pdf.addImage(foto.dados, 'JPEG', x + (largCard - larg) / 2, y + (altFoto - alt) / 2, larg, alt);
      pdf.restoreGraphicsState();
    } else {
      preencher(cor.fotoVazia);
      pdf.roundedRect(x, y, largCard, altFoto, 3, 3, 'F');
      escrever(cor.textoTerciario);
      pdf.setFontSize(8);
      pdf.text('sem foto', x + largCard / 2, y + altFoto / 2, { align: 'center' });
    }

    /* Nome */
    let cursorY = y + altFoto + 6;
    escrever(cor.texto);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    const linhasNome = pdf.splitTextToSize(produto.nome || '', largCard - 10).slice(0, 2);
    pdf.text(linhasNome, x + 5, cursorY);
    cursorY += linhasNome.length * 4.4 + 0.8;

    /* Legenda */
    if (produto.legenda) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.8);
      escrever(cor.textoSecundario);
      const linhasLegenda = pdf.splitTextToSize(produto.legenda, largCard - 10).slice(0, 2);
      pdf.text(linhasLegenda, x + 5, cursorY);
    }

    /* Preço: na cor da loja, já ajustada para contraste */
    if (produto.variantes?.length) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      escrever(cor.textoSecundario);
      pdf.text('A partir de', x + 5, y + altCard - 12);
    }
    escrever(cor.preco);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15);
    pdf.text(formatarPreco(produto.precoVenda), x + 5, y + altCard - 5.5);
  });

  if (produtos.length === 0) {
    desenharFundo();
    desenharCabecalho();
    desenharRodape(1, 1);
    escrever(cor.textoSecundario);
    pdf.setFontSize(12);
    pdf.text('Nenhum produto no catálogo.', LARGURA / 2, 120, { align: 'center' });
  }

  const nomeArquivo = `catalogo-${(loja?.nome || 'loja')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}.pdf`;

  pdf.save(nomeArquivo);
}
