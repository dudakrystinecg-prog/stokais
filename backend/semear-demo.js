/**
 * DADOS DE DEMONSTRAÇÃO
 *
 *   npm run demo          -> cria produtos ficticios (com fotos geradas na hora)
 *   npm run demo:limpar   -> apaga TUDO que este script criou
 *
 * Os produtos criados ficam marcados com "demo: true", então a limpeza
 * remove apenas eles - seus produtos de verdade nunca são tocados.
 */
import 'dotenv/config';
import dns from 'dns';
import zlib from 'zlib';
import mongoose from 'mongoose';

import User from './src/models/User.js';
import Product from './src/models/Product.js';
import Sale from './src/models/Sale.js';
import Community from './src/models/Community.js';
import GalleryImage from './src/models/GalleryImage.js';
import { salvarImagem, apagarImagem, descricaoDoArmazenamento } from './src/utils/armazenamento.js';


/* ==========================================================
   GERADOR DE IMAGEM PNG
   Monta uma foto de fundo colorida sem precisar de bibliotecas.
   ========================================================== */

const tabelaCrc = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

const crc32 = (buf) => {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = tabelaCrc[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};

const chunk = (tipo, dados) => {
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tam, corpo, crc]);
};

/** Cria um PNG a partir de uma função que devolve a cor de cada pixel. */
const criarPng = (largura, altura, corDoPixel) => {
  const linhas = Buffer.alloc(altura * (largura * 3 + 1));
  let p = 0;
  for (let y = 0; y < altura; y++) {
    linhas[p++] = 0; // filtro "none"
    for (let x = 0; x < largura; x++) {
      const [r, g, b] = corDoPixel(x, y);
      linhas[p++] = r;
      linhas[p++] = g;
      linhas[p++] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(linhas, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

const misturar = (a, b, t) => a + (b - a) * t;

/**
 * Gera uma imagem bonita: degrade diagonal + bolhas translucidas.
 * A "semente" faz cada produto ter um desenho diferente.
 */
const gerarFoto = (corA, corB, semente) => {
  const L = 640;
  const A = 480;

  // Posicoes das bolhas variam conforme a semente.
  const rnd = (n) => {
    const x = Math.sin(semente * 999 + n * 137.51) * 10000;
    return x - Math.floor(x);
  };
  const bolhas = Array.from({ length: 5 }, (_, i) => ({
    cx: rnd(i) * L,
    cy: rnd(i + 10) * A,
    r: (0.12 + rnd(i + 20) * 0.22) * L,
    forca: 0.1 + rnd(i + 30) * 0.16,
    claro: rnd(i + 40) > 0.45,
  }));

  return criarPng(L, A, (x, y) => {
    const t = (x / L) * 0.55 + (y / A) * 0.45;
    let r = misturar(corA[0], corB[0], t);
    let g = misturar(corA[1], corB[1], t);
    let b = misturar(corA[2], corB[2], t);

    for (const o of bolhas) {
      const d = Math.hypot(x - o.cx, y - o.cy);
      if (d < o.r) {
        const f = (1 - d / o.r) ** 2 * o.forca;
        const alvo = o.claro ? 255 : 0;
        r = misturar(r, alvo, f);
        g = misturar(g, alvo, f);
        b = misturar(b, alvo, f);
      }
    }

    // Leve escurecida nas bordas, para dar profundidade.
    const vinheta =
      1 - 0.22 * Math.hypot((x / L - 0.5) * 1.25, (y / A - 0.5) * 1.25) ** 2 * 2;
    return [r * vinheta, g * vinheta, b * vinheta].map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
    );
  });
};

/* ==========================================================
   OS PRODUTOS FICTICIOS
   ========================================================== */

const PALETAS = {
  Maquiagem: [[244, 114, 152], [190, 24, 93]],
  Perfumaria: [[167, 139, 250], [91, 33, 182]],
  Cuidados: [[110, 231, 183], [13, 148, 136]],
  Unhas: [[253, 186, 116], [219, 39, 119]],
  'Acessórios': [[125, 211, 252], [29, 78, 216]],
};

const PRODUTOS = [
  { nome: 'Batom Matte Vermelho Intenso', categoria: 'Maquiagem', precoCusto: 8.5, precoVenda: 24.9, quantidadeEstoque: 12, quantidadeVendida: 7,
    legenda: 'Cor intensa que dura o dia todo e não resseca os lábios. O queridinho das clientes!' },
  { nome: 'Base Líquida HD Cobertura Alta', categoria: 'Maquiagem', precoCusto: 22, precoVenda: 59.9, quantidadeEstoque: 6, quantidadeVendida: 4,
    legenda: 'Acabamento natural, disfarça imperfeições e não craquela. Disponível em 6 tons.' },
  { nome: 'Paleta de Sombras 12 Cores', categoria: 'Maquiagem', precoCusto: 31, precoVenda: 79.9, quantidadeEstoque: 3, quantidadeVendida: 5,
    legenda: 'Do neutro ao glitter: monta look de dia e de noite com uma paleta só.' },
  { nome: 'Máscara de Cílios à Prova d’Água', categoria: 'Maquiagem', precoCusto: 11.5, precoVenda: 32.9, quantidadeEstoque: 0, quantidadeVendida: 14,
    legenda: 'Alonga, separa e resiste à piscina, praia e até choro de emoção.' },
  { nome: 'Gloss Labial Brilho Molhado', categoria: 'Maquiagem', precoCusto: 6, precoVenda: 19.9, quantidadeEstoque: 2, quantidadeVendida: 11,
    legenda: 'Efeito gloss sem grudar. Use sozinho ou por cima do batom.' },
  { nome: 'Perfume Floral Feminino 100ml', categoria: 'Perfumaria', precoCusto: 45, precoVenda: 119.9, quantidadeEstoque: 8, quantidadeVendida: 3,
    legenda: 'Notas de jasmim e baunilha, fixação de mais de 8 horas. Presente certeiro.' },
  { nome: 'Body Splash Vanilla', categoria: 'Perfumaria', precoCusto: 13, precoVenda: 39.9, quantidadeEstoque: 14, quantidadeVendida: 6,
    legenda: 'Cheirinho doce e leve para usar todo dia. Vicia!' },
  { nome: 'Hidratante Corporal de Karité', categoria: 'Cuidados', precoCusto: 14, precoVenda: 34.9, quantidadeEstoque: 15, quantidadeVendida: 9,
    legenda: 'Absorve rápido, não deixa a pele pegajosa e hidrata por 24h.' },
  { nome: 'Sérum Facial Vitamina C', categoria: 'Cuidados', precoCusto: 38, precoVenda: 94.9, quantidadeEstoque: 5, quantidadeVendida: 6,
    legenda: 'Ilumina, uniformiza o tom e ajuda a suavizar manchinhas. Use de manhã.' },
  { nome: 'Protetor Solar Facial FPS 50', categoria: 'Cuidados', precoCusto: 26, precoVenda: 64.9, quantidadeEstoque: 7, quantidadeVendida: 5,
    legenda: 'Toque seco, não deixa a pele oleosa e pode usar por baixo da maquiagem.' },
  { nome: 'Esmalte em Gel Rosé', categoria: 'Unhas', precoCusto: 4.2, precoVenda: 12.9, quantidadeEstoque: 24, quantidadeVendida: 18,
    legenda: 'Brilho de esmalteria em casa, com secagem rápida e duração de até 7 dias.' },
  { nome: 'Kit Pincéis Profissional 5 peças', categoria: 'Acessórios', precoCusto: 27, precoVenda: 69.9, quantidadeEstoque: 4, quantidadeVendida: 2,
    legenda: 'Cerdas macias que não soltam pelo. Vem com necessaire para levar na bolsa.' },
  { nome: 'Necessaire Transparente Premium', categoria: 'Acessórios', precoCusto: 9, precoVenda: 27.9, quantidadeEstoque: 10, quantidadeVendida: 3,
    legenda: 'Resistente e impermeável. Organiza a maquiagem e cabe na mala de mão.' },
  { nome: 'Lote Antigo - Não Vender', categoria: 'Acessórios', precoCusto: 15, precoVenda: 15, quantidadeEstoque: 3, quantidadeVendida: 0,
    legenda: 'Produto guardado para conferência.', visivelNoCatalogo: false },
];

const GRUPOS = [
  { titulo: 'Ofertas do Dia', descricao: 'Promoções relâmpago e achados de fornecedor.', link: 'https://chat.whatsapp.com/exemplo-ofertas', tipo: 'ofertas', icone: '🔥', ordem: 1 },
  { titulo: 'Networking de Revendedoras', descricao: 'Troque contatos e feche parcerias.', link: 'https://chat.whatsapp.com/exemplo-network', tipo: 'networking', icone: '🤝', ordem: 2 },
  { titulo: 'Dicas de Vendas', descricao: 'Como fotografar, precificar e fechar mais pedidos.', link: 'https://chat.whatsapp.com/exemplo-dicas', tipo: 'dicas', icone: '💡', ordem: 3 },
];

const GALERIA = [
  { titulo: 'Post de promoção relâmpago', categoria: 'Promoção', tags: ['promocao', 'urgencia'], cores: [[251, 113, 133], [190, 18, 60]],
    legenda: '🔥 PROMOÇÃO RELÂMPAGO! Só até hoje às 18h com preço especial. Chama no direct que eu separo o seu! 💄' },
  { titulo: 'Chegou novidade', categoria: 'Lançamento', tags: ['novidade', 'lancamento'], cores: [[165, 180, 252], [67, 56, 202]],
    legenda: '✨ CHEGOU! A novidade que vocês tanto pediram já está disponível. Poucas unidades, corre garantir a sua!' },
  { titulo: 'Prova social - cliente satisfeita', categoria: 'Depoimento', tags: ['depoimento', 'confianca'], cores: [[134, 239, 172], [21, 128, 61]],
    legenda: '💚 Mais uma cliente feliz! Obrigada pela confiança. Quer experimentar também? Me chama que eu te ajudo a escolher.' },
  { titulo: 'Frete grátis na região', categoria: 'Promoção', tags: ['frete', 'entrega'], cores: [[253, 224, 71], [202, 138, 4]],
    legenda: '🚚 FRETE GRÁTIS para entregas aqui na região! Pedido feito hoje, entrega amanhã. Aproveita!' },
];

/* ==========================================================
   EXECUÇÃO
   ========================================================== */

const conectar = async () => {
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${new URL(process.env.MONGO_URI).hostname}`);
  } catch {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
  await mongoose.connect(process.env.MONGO_URI);

  // TRAVA: dados de demonstração nunca entram no banco de produção.
  // Vale mesmo que o .env do computador seja apontado para lá por engano.
  const banco = mongoose.connection.name || '';
  if (process.env.NODE_ENV === 'production' || /prod/i.test(banco)) {
    console.error(`❌ Recusado: "${banco}" parece ser o banco de PRODUÇÃO. Dados de demonstração só no banco de desenvolvimento.`);
    await mongoose.disconnect();
    process.exit(1);
  }
};

const limpar = async () => {
  // Apaga as fotos primeiro (na nuvem ou na pasta local), usando o que está no banco.
  const fotos = [
    ...(await Product.find({ demo: true }).select('+fotoId fotoUrl').lean()).map((p) => ({ id: p.fotoId, url: p.fotoUrl })),
    ...(await GalleryImage.find({ demo: true }).select('+imagemId imagemUrl').lean()).map((g) => ({ id: g.imagemId, url: g.imagemUrl })),
  ].filter((f) => f.id || f.url);
  for (const foto of fotos) await apagarImagem(foto);
  const arquivos = fotos.length;

  const prods = await Product.deleteMany({ demo: true });
  const vendas = await Sale.deleteMany({ demo: true });
  const grupos = await Community.deleteMany({ demo: true });
  const galeria = await GalleryImage.deleteMany({ demo: true });

  console.log(`\n🧹 Limpeza concluída:`);
  console.log(`   ${prods.deletedCount} produto(s), ${vendas.deletedCount} venda(s), ${grupos.deletedCount} grupo(s), ${galeria.deletedCount} item(ns) da galeria`);
  console.log(`   ${arquivos} imagem(ns) removida(s)\n`);
};

const semear = async () => {
  const dono = await User.findOne().sort('plano.numeroUsuario');
  if (!dono) {
    console.log('\n❌ Nenhum usuário encontrado. Crie sua conta no app primeiro.\n');
    process.exit(1);
  }

  console.log(`\n👤 Usando a conta: ${dono.nome} (${dono.email})\n`);

  await limpar(); // evita duplicar se rodar duas vezes

  console.log(`🎨 Gerando fotos dos produtos (guardando em: ${descricaoDoArmazenamento()})...`);
  const docs = [];
  for (const [i, p] of PRODUTOS.entries()) {
    const [a, b] = PALETAS[p.categoria];
    const foto = await salvarImagem(gerarFoto(a, b, i + 1), 'produtos');
    docs.push({
      ...p,
      dono: dono._id,
      fotoUrl: foto.url,
      fotoId: foto.id,
      visivelNoCatalogo: p.visivelNoCatalogo !== false,
      demo: true,
    });
  }

  const criados = await Product.insertMany(docs);
  console.log(`   ✅ ${docs.length} produtos criados`);

  /* ----------------------------------------------------------
     HISTÓRICO DE VENDAS
     Espalha as vendas de cada produto pelos últimos 5 meses,
     com um pouco mais de movimento nos meses recentes -
     assim o balanço mensal tem o que mostrar.
     ---------------------------------------------------------- */
  console.log('📅 Gerando histórico de vendas dos últimos meses...');
  const MESES_ATRAS = 4; // alem do mês atual
  const hoje = new Date();
  const vendas = [];

  for (const produto of criados) {
    let restantes = produto.quantidadeVendida;
    if (restantes === 0) continue;

    // Sorteia em quantos "pedidos" essa quantidade foi vendida.
    while (restantes > 0) {
      const qtd = Math.min(restantes, 1 + Math.floor(Math.random() * 3));
      restantes -= qtd;

      // Mês: 0 = atual, 4 = quatro meses atrás. Peso maior nos recentes.
      const sorteio = Math.random() ** 1.6; // puxa para perto de 0
      const mesesAtras = Math.floor(sorteio * (MESES_ATRAS + 1));

      const base = new Date(hoje.getFullYear(), hoje.getMonth() - mesesAtras, 1);
      const ultimoDia =
        mesesAtras === 0 ? hoje.getDate() : new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();

      const data = new Date(
        base.getFullYear(),
        base.getMonth(),
        1 + Math.floor(Math.random() * ultimoDia),
        9 + Math.floor(Math.random() * 11), // entre 9h e 20h
        Math.floor(Math.random() * 60)
      );

      const faturamento = produto.precoVenda * qtd;
      const custoTotal = produto.precoCusto * qtd;

      vendas.push({
        dono: dono._id,
        produto: produto._id,
        nomeProduto: produto.nome,
        fotoProduto: produto.fotoUrl,
        categoria: produto.categoria,
        quantidade: qtd,
        precoCustoUnitario: produto.precoCusto,
        precoVendaUnitario: produto.precoVenda,
        faturamento,
        custoTotal,
        lucro: faturamento - custoTotal,
        data,
        demo: true,
      });
    }
  }

  await Sale.insertMany(vendas);
  console.log(`   ✅ ${vendas.length} vendas registradas nos últimos ${MESES_ATRAS + 1} meses`);

  console.log('🖼️  Gerando a galeria de marketing...');
  const itens = [];
  for (const [i, g] of GALERIA.entries()) {
    const imagem = await salvarImagem(gerarFoto(g.cores[0], g.cores[1], i + 50), 'galeria');
    itens.push({
      titulo: g.titulo,
      legenda: g.legenda,
      categoria: g.categoria,
      tags: g.tags,
      imagemUrl: imagem.url,
      imagemId: imagem.id,
      enviadoPor: dono._id,
      demo: true,
    });
  }
  await GalleryImage.insertMany(itens);
  console.log(`   ✅ ${itens.length} itens na galeria`);

  console.log('💬 Cadastrando os grupos da comunidade...');
  await Community.insertMany(GRUPOS.map((g) => ({ ...g, demo: true })));
  console.log(`   ✅ ${GRUPOS.length} grupos`);

  /* Completa o perfil da loja, se estiver faltando algo. */
  let mudou = false;
  if (!dono.loja.whatsapp) {
    dono.loja.whatsapp = '(11) 98765-4321';
    mudou = true;
  }
  if (!dono.loja.descricao) {
    dono.loja.descricao = 'Beleza que cabe no seu bolso. Entrega rápida e atendimento no WhatsApp!';
    mudou = true;
  }
  if (!dono.isAdmin) {
    dono.isAdmin = true;
    mudou = true;
  }
  if (mudou) {
    await dono.save();
    console.log('🏪 Perfil da loja completado e conta promovida a administradora');
  }

  /* Resumo do que o painel vai mostrar. */
  const todos = await Product.find({ dono: dono._id });
  const lucro = todos.reduce((s, p) => s + (p.precoVenda - p.precoCusto) * p.quantidadeVendida, 0);
  const vendidas = todos.reduce((s, p) => s + p.quantidadeVendida, 0);

  /* Mostra como ficou cada mês. */
  const porMes = await Sale.aggregate([
    { $match: { dono: dono._id } },
    {
      $group: {
        _id: { ano: { $year: '$data' }, mes: { $month: '$data' } },
        lucro: { $sum: '$lucro' },
        unidades: { $sum: '$quantidade' },
      },
    },
    { $sort: { '_id.ano': 1, '_id.mes': 1 } },
  ]);

  const NOMES = ['', 'jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  console.log('\n' + '='.repeat(52));
  console.log('  ✅ DEMONSTRAÇÃO PRONTA');
  console.log('='.repeat(52));
  console.log('\n  Balanço por mês:');
  porMes.forEach((m) => {
    console.log(
      `    ${NOMES[m._id.mes]}/${String(m._id.ano).slice(2)}  ->  R$ ${m.lucro.toFixed(2).padStart(9)}   (${m.unidades} unidades)`
    );
  });
  console.log('');
  console.log(`  Lucro total      : R$ ${lucro.toFixed(2)}`);
  console.log(`  Unidades vendidas: ${vendidas}`);
  console.log(`  Catálogo público : http://localhost:5173/catalogo/${dono.slug}`);
  console.log('\n  Para apagar tudo isso:  npm run demo:limpar\n');
};

await conectar();
if (process.argv.includes('--limpar')) {
  await limpar();
} else {
  await semear();
}
await mongoose.disconnect();
process.exit(0);
