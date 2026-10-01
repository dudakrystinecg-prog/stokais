/* ==========================================================
   PLANOS DO STOKAIS — ARQUIVO ÚNICO DE EDIÇÃO
   ----------------------------------------------------------
   Este é O LUGAR para mexer em preço, nome e recursos dos planos.
   Ele alimenta ao mesmo tempo:
     • a landing page (página pública, seção "Planos")
     • a tela de Planos dentro do app

   Mudou aqui, muda nos dois lugares.

   O Checkout Pro já usa esta configuração para montar as opções
   de pagamento mensal e trimestral disponíveis para cada plano.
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
    limites: { produtos: 5, catalogos: 0 },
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
    limites: { produtos: 100, catalogos: 1 },
    recursos: [
      'Até 100 produtos cadastrados',
      'Vendas ilimitadas',
      'Lucro calculado automaticamente',
      'Controle de estoque',
      'Cadastro de clientes',
      'Gastos do negócio',
      'Orçamentos e ordens de serviço',
      'Relatório mensal e painel completo',
      'Catálogo online com pedido pelo WhatsApp',
      'Cards de produto para WhatsApp e Instagram',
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
    limites: { produtos: 500, catalogos: 2 },
    recursos: [
      'Tudo do Essencial, mais:',
      'Até 500 produtos cadastrados',
      'Metas de lucro por mês',
      'Relatórios completos por canal e forma de pagamento',
      'Desempenho da sua loja online',
      'Até 2 catálogos para públicos diferentes',
      'Catálogo em PDF para enviar',
      'Organização por categorias e canais de venda',
      'Programa Parceiro (indique e ganhe comissão)',
      'Suporte com prioridade',
    ],
  },
  {
    id: 'plus',
    nome: 'Plus',
    preco: 49.9,
    trimestral: 127,
    resumo: 'Para quem quer a operação completa, com escala e suporte prioritário.',
    paraQuem: 'Meu negócio acelerou',
    limites: { produtos: 1500, catalogos: 4 },
    recursos: [
      'Tudo do Profissional, mais:',
      'Até 1.500 produtos cadastrados',
      'Até 4 catálogos com links próprios',
      'Atendimento prioritário',
      'Ajuda para importar e organizar o catálogo',
      'Exportação completa dos seus dados',
      'Acesso antecipado às próximas ferramentas',
      'Canal direto para sugerir melhorias',
    ],
  },
];

/** Linhas da tabela de comparação da landing. */
export const COMPARACAO = [
  { recurso: 'Produtos cadastrados', gratis: 'Até 5', essencial: 'Até 100', profissional: 'Até 500', plus: 'Até 1.500' },
  { recurso: 'Fotos de produto', gratis: true, essencial: true, profissional: true, plus: true },
  { recurso: 'Vendas registradas', gratis: 'Ilimitadas', essencial: 'Ilimitadas', profissional: 'Ilimitadas', plus: 'Ilimitadas' },
  { recurso: 'Lucro automático por venda', gratis: true, essencial: true, profissional: true, plus: true },
  { recurso: 'Controle de estoque', gratis: true, essencial: true, profissional: true, plus: true },
  { recurso: 'Cadastro de clientes', gratis: true, essencial: true, profissional: true, plus: true },
  { recurso: 'Gastos do negócio', gratis: false, essencial: true, profissional: true, plus: true },
  { recurso: 'Orçamentos e ordens de serviço', gratis: false, essencial: true, profissional: true, plus: true },
  { recurso: 'Catálogo online com pedido no WhatsApp', gratis: false, essencial: true, profissional: true, plus: true },
  { recurso: 'Cards de produto para redes', gratis: false, essencial: true, profissional: true, plus: true },
  { recurso: 'Relatório mensal', gratis: false, essencial: true, profissional: true, plus: true },
  { recurso: 'Relatórios por canal e pagamento', gratis: false, essencial: false, profissional: true, plus: true },
  { recurso: 'Metas de lucro', gratis: false, essencial: false, profissional: true, plus: true },
  { recurso: 'Desempenho da loja online', gratis: false, essencial: false, profissional: true, plus: true },
  { recurso: 'Catálogo em PDF', gratis: false, essencial: false, profissional: true, plus: true },
  { recurso: 'Programa Parceiro', gratis: false, essencial: false, profissional: true, plus: true },
  { recurso: 'Atendimento prioritário', gratis: false, essencial: false, profissional: true, plus: true },
  { recurso: 'Exportação dos dados', gratis: false, essencial: false, profissional: false, plus: true },
  { recurso: 'Acesso antecipado a novidades', gratis: false, essencial: false, profissional: false, plus: true },
  { recurso: 'Canal de sugestões com o time', gratis: false, essencial: false, profissional: false, plus: true },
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

const RECURSOS_POR_NIVEL = {
  gratis: ['operacao_basica'],
  essencial: ['operacao_basica', 'organizacao', 'catalogo', 'cards', 'servicos'],
  profissional: ['operacao_basica', 'organizacao', 'catalogo', 'cards', 'servicos', 'analises', 'parceiro'],
  plus: ['operacao_basica', 'organizacao', 'catalogo', 'cards', 'servicos', 'analises', 'parceiro', 'importacao'],
};

export const temRecursoDoPlano = (usuario, recurso) => {
  if (usuario?.plano?.tipo === 'teste' || usuario?.plano?.tipo === 'vitalicio') return true;
  const nivel = usuario?.plano?.nivel === 'crescer' ? 'plus' : usuario?.plano?.nivel;
  return Boolean(RECURSOS_POR_NIVEL[nivel]?.includes(recurso));
};

/** Preço formatado como "R$ 10". */
export const precoTexto = (plano) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(plano.preco);
