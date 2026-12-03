# Stokais — Briefing do Projeto

> Documento de visão e produto. Referência para qualquer pessoa ou agente que
> for criar, evoluir ou revisar o Stokais. Para regras de interface, ver
> `stokais-design.md`.

---

## 1. Visão geral

O **Stokais** é um web app de **gestão de estoque, vendas e lucro** para
empreendedores e pequenos negócios que vendem por conta própria (revenda,
cosméticos, roupas, acessórios, serviços). A promessa central: a pessoa cadastra
**quanto pagou** e **por quanto vendeu**, e o **lucro aparece sozinho**, venda
por venda, sem planilha e sem caderno.

- **Assinatura:** Transforme a revenda num negócio de verdade.
- **Princípio:** o lucro é o herói da tela. Tudo existe para a pessoa saber, a
  qualquer momento, quanto realmente sobrou.
- **Plataforma:** web app mobile-first, com experiência completa no desktop.
- **No ar:** stokais.com.br (hospedado no Render).

---

## 2. O problema

Quem vende por conta própria anota venda no caderno ou no bloco de notas. No fim
do mês não dá pra saber:

- quanto sobrou de verdade (receita menos custo, taxas e despesas);
- o que está acabando no estoque antes de faltar;
- qual produto, canal ou cliente dá mais lucro;
- quem está devendo e o que já foi recebido.

O resultado é decisão no escuro: comprar o que não gira, remarcar preço sem base,
e achar que vendeu bem num mês que no fim deu prejuízo.

---

## 3. Público

- **Revendedoras e pequenos lojistas** que vendem pelo WhatsApp e redes sociais.
- **Quem está começando** e controla tudo "na cabeça", no caderno ou numa planilha.
- **Pequenos prestadores de serviço** que também precisam de orçamento e ordem de serviço.

Perfil comum: usa o celular como ferramenta principal de trabalho, atende cliente
por WhatsApp e não tem (nem quer) um sistema complexo de gestão.

---

## 4. Posicionamento

### O que o Stokais é
- Gestão de estoque, vendas e lucro para pequenos negócios.
- Catálogo que vira pedido no WhatsApp.
- Financeiro simples e análises que cabem no dia a dia.
- Produto mobile-first, com identidade própria (dark, fintech).

### O que o Stokais não é
- Não é ERP pesado nem sistema contábil.
- Não é marketplace: o catálogo leva o pedido para o WhatsApp da loja.
- Não é um app que a loja personaliza por inteiro (a identidade é fixa; a única
  personalização é a cor do catálogo que vai pro cliente).

---

## 5. Módulos e telas

Navegação mobile-first: 4 itens na barra inferior (Início, Vendas, Produtos,
Análises) e uma folha "Mais" agrupada por seção.

### Operação
- **Início / Painel** — visão do negócio: KPIs (lucro, total em vendas, qtd,
  margem) com comparação de período, meta, "ocultar valores", atalho de nova venda.
- **Produtos** — cards com foto, preço, estoque e margem; chips de atalho (sem
  estoque, estoque baixo, nunca vendido, arquivados); ações por item (vender,
  ficha, entrada de estoque, histórico, editar, arquivar); importação por CSV e
  leitor de código de barras.
- **Categorias, Canais, Formas de pagamento** — cadastros de apoio à venda.
- **Serviços** — orçamentos e ordens de serviço que **não movimentam estoque/caixa
  até virarem venda**; aprovação pública pelo cliente e conversão em venda.
- **Vendas** — histórico + nova venda (carrinho), com canal, pagamento e cliente.
- **Pedidos** — pedidos vindos do catálogo público.

### Financeiro & dados
- **Financeiro / Fluxo de caixa** — entradas, saídas, saldo, lançamento manual,
  extrato em PDF.
- **Contas a receber / a pagar** — devedores, vencimentos, recebimentos.
- **Gastos** — despesas por categoria e período.
- **Análises** — indicadores de eficiência (margens, CMV, taxas) com explicação.
- **Relatórios** — ranking de produtos, evolução, comparativos, PDF/CSV.

### Catálogo & marketing
- **Catálogos** — um ou mais catálogos públicos, com prévia e link personalizado.
- **Desempenho do catálogo** — visitas, pedidos e conversão.
- **Comunidade** — grupos de WhatsApp.
- **Parceiro** — indique e ganhe.
- **Tutoriais** — central de dicas e vídeos.

### Cadastros & conta
- **Clientes, Fornecedores, Minha loja/Perfil, Planos.**

---

## 6. Diferenciais

- **Lucro automático** por venda, produto e período.
- **Catálogo → pedido no WhatsApp** sem marketplace no meio.
- **Catálogo em PDF** e arte de produto prontos para divulgar.
- **Cor do catálogo com contraste automático** (testada em 4.096 cores).
- **Mobile-first de verdade**, pensado para quem trabalha do celular.

---

## 7. Planos

Modelo de assinatura com teste grátis, sem cartão de crédito, com recursos
liberados por plano (análises, catálogo, serviços, parceiro, organização).
Pagamento integrado (Mercado Pago).

---

## 8. Identidade visual (resumo)

Dark nativo, estilo fintech: fundo escuro, ciano da marca, verde para lucro,
rosa para negativo, tipografia Inter, cantos arredondados. Detalhes completos de
tokens, componentes e regras em `stokais-design.md`.

---

## 9. Tom de voz

Direto, honesto e encorajador. Fala a língua de quem vende, sem jargão técnico.

Exemplos (reais, da landing e dos textos do produto):
- "Cadastre quanto pagou e por quanto vendeu. O lucro aparece sozinho."
- "Cada venda baixa o estoque na hora. Você vê o que está acabando antes de faltar."
- "Quanto entrou, quanto sobrou e de onde veio cada venda."

Evitar: termos técnicos, promessas exageradas e tom de "palestra de coach".

---

## 10. Stack

- Front-end: React + Vite. Back-end: Node.js + Express. Banco: MongoDB (Mongoose).
- Auth com JWT; segurança com helmet e rate limit.
- Imagens via ImageKit + Sharp; PDFs com jsPDF/html2canvas; QR codes.
- Testes de back-end por módulo (cash flow, catálogo, comunidade, pagamentos, etc.).
- Deploy no Render; health check em `/api/saude`.

---

## 11. Sucesso (como saber que está bom)

- A pessoa abre o app e sabe, em segundos, o lucro do período.
- Registrar uma venda é rápido e baixa o estoque sozinho.
- O catálogo gera pedido no WhatsApp sem fricção.
- Nada de valor exige sair para uma planilha.
