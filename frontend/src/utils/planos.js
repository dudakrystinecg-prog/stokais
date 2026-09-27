/* ==========================================================
   PLANOS DO STOKAIS — ARQUIVO ÚNICO DE EDIÇÃO
   ----------------------------------------------------------
   Este é O LUGAR para mexer em preço, nome e recursos dos planos.
   Ele alimenta ao mesmo tempo:
     • a landing page (página pública, seção "Planos")
     • a tela de Planos dentro do app

   Mudou aqui, muda nos dois lugares.

   OBSERVAÇÃO: o pagamento ainda NÃO está ativo. Os botões de
   assinatura ficam como "em breve". Quando a cobrança entrar,
   é só ligar o botão — o resto já está pronto.
   ========================================================== */

/** Dias de teste grátis (precisa bater com o .env do servidor). */
export const TESTE_DIAS = 15;
export const TESTE_DIAS_PIONEIRO = 15;

export const PLANOS = [
  {
    id: 'gratis',
    nome: 'Grátis',
    preco: 0,
    resumo: 'Para testar a organização do negócio sem compromisso.',
    paraQuem: 'Quero começar',
    limites: { produtos: 5 },
    recursos: [
      'Até 5 produtos cadastrados',
      'Fotos para os seus produtos',
      'Controle básico de vendas e estoque',
      'Categorias, canais e pagamentos',
      'Painel simplificado',
    ],
  },
  {
    id: 'essencial',
    nome: 'Essencial',
    preco: 13.9,
    promocional: true,
    resumo: 'Para quem está organizando o negócio pela primeira vez.',
    paraQuem: 'Comecei agora',
    limites: { produtos: 100 },
    recursos: [
      'Até 100 produtos cadastrados',
      'Vendas ilimitadas',
      'Lucro calculado automaticamente',
      'Controle de estoque',
      'Cadastro de clientes',
      'Gastos do negócio',
      'Relatório do mês',
      'Sua loja online com pedido pelo WhatsApp',
      'Cards de produto para as redes',
    ],
  },
  {
    id: 'profissional',
    nome: 'Profissional',
    preco: 29.9,
    trimestral: 75.9,
    destaque: true,
    resumo: 'Para quem já vende todo mês e quer crescer com controle.',
    paraQuem: 'Já tenho giro',
    limites: { produtos: null }, // null = ilimitado
    recursos: [
      'Tudo do Essencial, mais:',
      'Até 500 produtos cadastrados',
      'Metas de lucro por mês',
      'Relatórios completos por canal e forma de pagamento',
      'Desempenho da sua loja online',
      'Catálogo em PDF para enviar',
      'Programa Parceiro (indique e ganhe comissão)',
      'Suporte com prioridade',
    ],
  },
  {
    id: 'plus',
    nome: 'Plus',
    preco: 49.9,
    trimestral: 127,
    resumo: 'Para lojas em crescimento que precisam de mais espaço e apoio.',
    paraQuem: 'Meu negócio acelerou',
    limites: { produtos: 1500 },
    recursos: [
      'Tudo do Profissional, mais:',
      'Até 1.500 produtos cadastrados',
      'Atendimento prioritário',
      'Ajuda para importar e organizar o catálogo',
      'Acesso antecipado às próximas ferramentas',
    ],
  },
  {
    id: 'crescer',
    nome: 'Empresa',
    preco: 79,
    precoOriginal: 99,
    promocional: true,
    resumo: 'Para empresas que precisam de escala, autonomia e atendimento próximo.',
    paraQuem: 'Tenho operação maior',
    limites: { produtos: null },
    recursos: [
      'Tudo do Profissional, mais:',
      'Produtos e fotos ilimitados',
      'Atendimento prioritário',
      'Ajuda para importar e organizar o catálogo',
      'Exportação completa dos seus dados',
      'Acesso antecipado às próximas ferramentas',
      'Canal direto para sugerir melhorias',
      'Acompanhamento mais próximo na organização da loja',
    ],
  },
];

/** Linhas da tabela de comparação da landing. */
export const COMPARACAO = [
  { recurso: 'Produtos cadastrados', gratis: 'Até 5', essencial: 'Até 100', profissional: 'Até 500', plus: 'Até 1.500', crescer: 'Ilimitados' },
  { recurso: 'Fotos ativas', gratis: 'Incluídas', essencial: 'Incluídas', profissional: 'Incluídas', plus: 'Incluídas', crescer: 'Ilimitadas' },
  { recurso: 'Fotos de produto', gratis: true, essencial: true, profissional: true, plus: true, crescer: true },
  { recurso: 'Vendas registradas', gratis: 'Ilimitadas', essencial: 'Ilimitadas', profissional: 'Ilimitadas', plus: 'Ilimitadas', crescer: 'Ilimitadas' },
  { recurso: 'Lucro automático por venda', gratis: true, essencial: true, profissional: true, plus: true, crescer: true },
  { recurso: 'Controle de estoque', gratis: true, essencial: true, profissional: true, plus: true, crescer: true },
  { recurso: 'Cadastro de clientes', gratis: true, essencial: true, profissional: true, plus: true, crescer: true },
  { recurso: 'Gastos do negócio', gratis: false, essencial: true, profissional: true, plus: true, crescer: true },
  { recurso: 'Loja online com pedido no WhatsApp', gratis: false, essencial: true, profissional: true, plus: true, crescer: true },
  { recurso: 'Cards de produto para redes', gratis: false, essencial: true, profissional: true, plus: true, crescer: true },
  { recurso: 'Relatório do mês', gratis: false, essencial: true, profissional: true, plus: true, crescer: true },
  { recurso: 'Relatórios por canal e pagamento', gratis: false, essencial: false, profissional: true, plus: true, crescer: true },
  { recurso: 'Metas de lucro', gratis: false, essencial: false, profissional: true, plus: true, crescer: true },
  { recurso: 'Desempenho da loja online', gratis: false, essencial: false, profissional: true, plus: true, crescer: true },
  { recurso: 'Catálogo em PDF', gratis: false, essencial: false, profissional: true, plus: true, crescer: true },
  { recurso: 'Programa Parceiro', gratis: false, essencial: false, profissional: true, plus: true, crescer: true },
  { recurso: 'Atendimento prioritário', gratis: false, essencial: false, profissional: false, plus: true, crescer: true },
  { recurso: 'Acesso antecipado a novidades', gratis: false, essencial: false, profissional: false, plus: true, crescer: true },
  { recurso: 'Canal de sugestões com o time', gratis: false, essencial: false, profissional: false, plus: true, crescer: true },
];

/** Perguntas frequentes da landing. */
export const PERGUNTAS = [
  {
    p: 'Preciso instalar alguma coisa?',
    r: 'Não. O Stokais abre direto no navegador do celular ou do computador. Você pode adicionar o atalho na tela inicial e usar como se fosse um aplicativo.',
  },
  {
    p: 'Posso testar antes de pagar?',
    r: `Pode. Você tem ${TESTE_DIAS} dias grátis com tudo liberado, sem precisar cadastrar cartão. Se não gostar, é só não continuar.`,
  },
  {
    p: 'Eu já uso uma planilha. Vale a pena mudar?',
    r: 'A planilha guarda o que você digitou. O Stokais faz a conta: baixa o estoque, calcula o lucro de cada venda e mostra o resultado do mês sem você somar nada.',
  },
  {
    p: 'Preciso ter CNPJ?',
    r: 'Não. Você pode usar o Stokais vendendo como pessoa física. O CNPJ só é exigido em um caso específico: para entrar no programa Parceiro e receber comissões.',
  },
  {
    p: 'Como minha cliente compra?',
    r: 'Você manda o link da sua loja. Ela escolhe os produtos, monta o carrinho e finaliza — o pedido chega no seu WhatsApp como mensagem. A venda continua sendo fechada por você, na conversa.',
  },
  {
    p: 'Meus dados ficam seguros?',
    r: 'Ficam guardados em servidor com acesso protegido por senha. Só você enxerga os seus produtos, suas vendas e seus clientes.',
  },
  {
    p: 'Posso cancelar quando quiser?',
    r: 'Pode, a qualquer momento, sem multa e sem precisar ligar para ninguém.',
  },
];

/** Acha um plano pelo id (ex.: para saber em qual o usuário está). */
export const acharPlano = (id) => PLANOS.find((p) => p.id === id) || PLANOS[0];

/** Preço formatado como "R$ 10". */
export const precoTexto = (plano) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(plano.preco);
