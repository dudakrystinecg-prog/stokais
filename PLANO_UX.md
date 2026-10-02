# Plano de UX do Stokais — reorganização de navegação e telas

## Status final — 30/09/2026

Plano concluído no código local. Foram entregues: navegação agrupada e mobile-first; remoção da Galeria da interface; central inicial de ações; Produtos com resumo, filtros e ações; Vendas com filtros; Análises e Relatórios ampliados; cadastros dedicados; Financeiro avançado; Comunidade; Tutoriais; múltiplos catálogos com prévia e desempenho; Serviços com orçamentos, aprovação pública, OS, PDFs e conversão em venda. O catálogo público agora registra o aceite das condições antes do pedido.

Pendências fora do escopo de implementação: testes manuais em dispositivos reais, preenchimento do conteúdo editorial e validação do pagamento com transações reais de produção.

Objetivo: reorganizar o Stokais numa estrutura de menus e telas mais completa e
clara (inspirada em padrões consolidados de aplicativos de gestão do segmento), **mantendo
a identidade visual do Stokais** (cores cyan/lucro verde, cards, barra inferior
no celular). Usamos como referência a **organização e o conjunto de funcionalidades** do mercado — nunca
código, textos ou artes de terceiros. Cada tela é implementada do zero no
design do Stokais.

Princípios:
- **Mobile-first**: barra inferior com as 4 principais + folha "Mais" com o resto agrupado.
- **Identidade Stokais**: nada de mudar paleta, tipografia ou componentes base.
- **Preservar tudo que já existe** e a compatibilidade com dados atuais.
- **Sair**: Galeria (já removida do menu). **Entrar**: Comunidade (grupos de WhatsApp).
- Backend das novidades fica para um **plano separado** (ver seção final).

---

## 1. Arquitetura de navegação alvo

Referência de arquitetura comum em aplicativos de gestão (grupos do menu lateral):
`Menu principal` (Dashboard, Produtos, Categorias, Vendas, Serviços, Canais,
Pagamentos) · `Financeiro & dados` (Fluxo de caixa, Contas a receber, Gastos,
Analytics, Relatórios) · `Marketing & suporte` (Catálogos, Analytics de
Catálogo, Loja, Indique e Ganhe, Tutoriais) · `Cadastros` (Clientes,
Fornecedores) · `Configuração` (Perfil).

### Proposta para o Stokais

**Barra inferior (celular) / topo da lateral (PC) — 4 + Mais**
- Início · Vendas · Produtos · Análises · **Mais**

**Dentro de "Mais" (folha no celular) / lateral agrupada (PC):**

- **Operação**
  - Produtos · Categorias · **Serviços** *(novo)* · Vendas · Pedidos · Canais · Formas de pagamento
- **Financeiro & dados**
  - Financeiro (Fluxo de caixa) · Contas a receber · Contas a pagar · Gastos · Análises · Relatórios
- **Catálogo & marketing**
  - Loja / Catálogos · Desempenho do catálogo · **Comunidade (grupos de WhatsApp)** *(novo/reformulado)* · Parceiro (Indique e ganhe) · **Tutoriais** *(novo)*
- **Cadastros & conta**
  - Clientes · Fornecedores · Minha loja · Planos

Observações:
- No celular, a folha "Mais" passa a ter **subtítulos de seção** (hoje é lista plana).
- Categorias e Canais/Pagamentos hoje vivem dentro de "Cadastros" no Stokais;
  a proposta é **promover** Categorias, Canais e Formas de pagamento a itens próprios
  (como em sistemas completos de gestão), mantendo o "Cadastros" como agrupador quando fizer sentido.

---

## 2. Inventário de telas (o que cada uma faz)

Legenda de status no Stokais: ✅ já existe · 🟡 existe parcial · 🆕 novo.

### Operação

- **Início / Dashboard** ✅🟡 — visão do negócio. Trazer do modelo observado:
  checklist de "primeiros passos" (cadastrar produto → registrar venda → publicar
  catálogo), 4 KPIs com "vs período anterior" (Lucro líquido, Total em vendas,
  Qtd vendida, Margem), seletor de período no topo, "Definir meta", "Ocultar
  valores", atalho "Nova venda". Stokais já tem parte disso.
- **Produtos** ✅🟡 — hoje em cards (manter). Adicionar: **chips de atalho** (Sem
  estoque, Estoque baixo, Nunca vendido, Arquivados), **cards-resumo** (valor em
  custo, valor em venda, margem média, lucro potencial) e ações por item
  (Vender, Ver ficha, Entrada de estoque, Histórico, Editar, Arquivar). Exportar
  já existe.
- **Categorias** 🆕 (promover a tela própria) — grade de categorias com contagem
  de produtos, criar/editar/excluir. Hoje o Stokais tem categorias como campo;
  faltaria a tela de gestão.
- **Serviços** 🆕 — **maior novidade**: orçamentos e ordens de serviço (OS) que
  **não movimentam estoque/caixa até virarem venda**. Abas Orçamentos / OS,
  filtros por status (rascunho, enviado, aprovado, recusado, expirado), busca por
  número/cliente/equipamento. *Decisão de produto + backend.*
- **Vendas** ✅ — histórico + nova venda (carrinho). Adicionar filtros (período,
  canal, pagamento, categoria) e busca ampla no padrão mobile (chips/bottom-sheet).
- **Pedidos** ✅ — pedidos do catálogo, um diferencial do Stokais como módulo
  separado. Manter.
- **Canais de venda** 🟡 — hoje em Cadastros. Promover a tela: cards por canal
  (Instagram, Loja física, Mercado Livre, Shopee, WhatsApp…), criar/editar/excluir.
- **Formas de pagamento** 🟡 — hoje em Cadastros. Tela com taxas por método
  (%, fixa, prazo). Stokais já tem os dados de taxa.

### Financeiro & dados

- **Financeiro / Fluxo de caixa** ✅🟡 — Stokais já tem caixa (entrou/saiu/saldo),
  contas a receber e a pagar (compras). Aproximar do modelo: KPIs (Saldo no
  período, Saldo em caixa, Entradas, Saídas, Impacto no lucro), **lançamento
  manual**, extrato PDF, filtros (tipo, origem, categoria) e um **interruptor
  "incluir fluxo financeiro no lucro"** (compras/despesas/ajustes entram ou não
  no lucro do Dashboard/Analytics). *Interligações exigem backend.*
- **Contas a receber** ✅ — abas Devedores / Histórico / Relatório, KPIs (Total
  pendente, Recebido hoje, Vence esta semana, Atrasados), lista por vencimento.
  Stokais já tem a base.
- **Contas a pagar** ✅ — já existe (compras de estoque em aberto). Manter/alinhar.
- **Gastos** ✅ — KPIs (Total, Lançamentos, Maior categoria, Média), categorias de
  gasto, período, busca. Stokais já tem; alinhar KPIs.
- **Análises / Analytics** ✅🟡 — Stokais já tem dashboard rico. Ideias a somar:
  bloco de **indicadores de eficiência** (margem bruta, após taxas, operacional,
  líquida, CMV % receita, despesas % receita, taxas % receita) e **giro/ciclo**
  (estoque e recebíveis vs ritmo do período), cada indicador com "o que significa".
- **Relatórios** ✅ — Stokais já tem PDF/CSV, ranking do mês, evolução. Somar:
  comparativo "mês vs mês", top 5 produtos, lucro por categoria, vendas por canal/dia.

### Catálogo & marketing

- **Loja / Catálogos** ✅🟡 — Stokais tem catálogo público + pedidos. Ideias:
  permitir **mais de um catálogo**, preview desktop/mobile, link público
  personalizado, aceite de termos de uso da loja.
- **Desempenho do catálogo** 🟡 — visitas, pedidos, conversão (Stokais já coleta
  parte via CatalogStat). Consolidar numa tela.
- **Comunidade (grupos de WhatsApp)** 🆕 — *pedido do usuário*: página com grupos
  de WhatsApp (oficiais e do parceiro que indicou), entrar no grupo, etc. Stokais
  já tem uma base de "Comunidade"; reformular para focar em grupos de WhatsApp.
- **Parceiro / Indique e ganhe** ✅ — já existe no Stokais. Manter.
- **Tutoriais** 🆕 — central de dicas + vídeos: busca, categorias (Segurança,
  Financeiro, Marketing, Logística, Atendimento), artigos curtos ("x min de
  leitura") e link para canal de vídeos. Apoia o onboarding.

### Cadastros & conta

- **Clientes** ✅ — lista com busca (nome/telefone/documento), novo cliente,
  vínculo com vendas (fiado/parcelado). Stokais já tem.
- **Fornecedores** 🟡 — hoje campo do produto/compra. Promover a tela: lista com
  busca, filtros (Ativos/Pendentes/Inativos), nome/CNPJ/categoria/cidade-UF/status.
- **Minha loja / Perfil** ✅ — dados da loja, catálogo, conta.
- **Planos** ✅ — já ajustado (4 planos).

---

## 3. O que muda em relação ao Stokais de hoje

**Novas telas (frontend + backend):**
- Serviços (orçamentos/OS) — grande.
- Categorias (tela de gestão) — pequena/média.
- Tutoriais — média (conteúdo).
- Comunidade com grupos de WhatsApp — média (reformular a existente).
- Fornecedores (tela dedicada) — média.

**Telas a enriquecer (maior parte só frontend, alguns cálculos no backend):**
- Dashboard (checklist, KPIs vs período, meta em destaque).
- Produtos (chips de atalho + cards-resumo).
- Vendas (filtros + busca).
- Analytics (indicadores de eficiência/giro).
- Financeiro (lançamento manual, extrato PDF, interruptor de lucro).
- Loja/Catálogo (múltiplos catálogos, preview, termos).

**Sai:** Galeria (já fora do menu; rota ainda redireciona — pode ser aposentada).

**Mantém a identidade:** cores, tipografia, componentes, barra inferior, cards.

---

## 4. Fases sugeridas (frontend)

**Fase 1 — Reorganização de navegação (baixo risco, alto impacto visual)**
1. Agrupar a folha "Mais" e a lateral em seções (Operação / Financeiro & dados /
   Catálogo & marketing / Cadastros & conta).
2. Promover Categorias, Canais e Formas de pagamento a itens de menu.
3. Remover de vez a Galeria (rota + página), mantendo endpoints no backend intactos.

**Fase 2 — Enriquecer telas existentes (frontend, com dados atuais)**
4. Produtos: chips de atalho + cards-resumo.
5. Dashboard: checklist de primeiros passos + KPIs "vs período" + meta em destaque.
6. Vendas: filtros e busca.
7. Analytics/Relatórios: indicadores extras e comparativos.

**Fase 3 — Telas novas leves**
8. Categorias (gestão) · Fornecedores (tela) · Tutoriais · Comunidade (grupos WhatsApp).

**Fase 4 — Módulos grandes (dependem de backend)**
9. Serviços (orçamentos/OS).
10. Financeiro avançado (lançamento manual, interruptor de lucro, extrato).
11. Loja/Catálogos múltiplos.

Cada fase segue o método do projeto: planejar → implementar local → testar
(inclusive celular) → revisar → publicar só com autorização.

---

## 5. Notas de mobile
- A folha "Mais" ganha subtítulos de seção (rolagem vertical, sem rolagem lateral).
- Telas de "tabela" do modelo de referência (Produtos, Fluxo de caixa, Fornecedores)
  no Stokais viram **cards/listas empilhadas** no celular — não copiar a tabela densa.
- Áreas de toque ≥ 44px, `aria-label` em botões só-ícone, estados de carregamento.

---

## 6. Próximo passo: plano de backend (separado)
As novidades abaixo exigirão um **PLANO_BACKEND.md** próprio (modelos, endpoints,
regras, migração), a ser feito depois com o Codex:
- **Serviços**: modelos de orçamento e OS, status, conversão em venda.
- **Categorias / Canais / Formas de pagamento / Fornecedores**: já existem como
  dados; avaliar endpoints de CRUD dedicados se forem promovidos a telas próprias.
- **Financeiro avançado**: lançamento manual no caixa, flag "incluir fluxo no lucro",
  extrato, interligação sem dupla contagem.
- **Catálogos múltiplos** e **desempenho do catálogo** consolidado.
- **Tutoriais** (conteúdo) e **Comunidade** (grupos de WhatsApp): modelo de conteúdo/links.

> Este documento é de UX/organização. Nenhum código, texto ou arte de terceiros foi
> copiado; as telas são implementadas na identidade própria do Stokais.
