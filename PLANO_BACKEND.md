# Plano de Back-end do Stokais — novas telas e módulos

## Status final — 30/09/2026

Plano concluído no código local. CRUDs promovidos, Comunidade, Tutoriais, indicadores, fluxo de caixa, múltiplos catálogos e Serviços foram implementados com isolamento por loja e testes de banco. Conversões que movimentam estoque usam transações. O Checkout Pro possui webhook assinado, conferência do valor e aprovação transacional/idempotente. A migração de catálogos é aditiva, tem simulação e é idempotente.

Antes da publicação restam apenas os procedimentos operacionais descritos em [`CHECKLIST_PUBLICACAO.md`](CHECKLIST_PUBLICACAO.md): backup, configuração dos segredos, simulação/aplicação da migração e testes manuais de produção.

Documento de planejamento (não é implementação). Descreve os modelos, endpoints,
regras e migrações necessários para dar suporte às telas propostas em
[PLANO_UX.md](PLANO_UX.md). Nenhum código ou conteúdo de terceiros é copiado; aqui descrevemos o que o
**Stokais** precisaria construir, seguindo as convenções que o projeto já usa.

## Princípios
- **Multi-tenant por `dono`**: toda consulta e escrita filtra por `dono: req.user._id`.
- **Compatibilidade**: nada quebra os dados atuais; mudanças são aditivas e com
  valores padrão. Vendas antigas (1 produto por registro) continuam válidas.
- **Sem dupla contagem financeira**: distinguir lucro (contábil) de caixa (dinheiro).
- **Transações** (`session.withTransaction`) sempre que mexer em estoque + venda/compra
  juntos; `create(array, { session, ordered: true })`.
- **Datas e valores**: rejeitar data futura onde não faz sentido; dinheiro em centavos
  nos cálculos (utilitários `valoresVenda.js`/`periodo.js` já existentes).
- **Padrão de rotas**: `routes/index.js` + `protegido` + `assinaturaAtiva`.
- **Testes**: unitários (regras puras) + integração com banco em memória
  (`mongodb-memory-server`) para fluxos com transação.

## Estado atual (confirmar no código antes de cada etapa)
Já existem (modelos): `User`, `Product` (com variações), `Sale` (itens, pagamentos),
`Order` (pedidos do catálogo), `Expense`, `Client`, `Category`, `PaymentMethod`,
`SalesChannel`, `Supplier`, `StockMovement`, `CatalogStat`, `Community`,
`StockPurchase`/compras + contas a pagar (adicionados recentemente). Ou seja,
boa parte dos "cadastros" já tem modelo — falta, em alguns casos, **CRUD dedicado
e telas**.

---

## 1. Cadastros promovidos a telas próprias (baixo esforço)
Categorias, Canais, Formas de pagamento e Fornecedores **já possuem modelo**.
O que falta é garantir CRUD completo e contadores de uso.

- **Endpoints (por recurso):**
  - `GET /api/<recurso>` (lista do dono, com contagem de uso quando fizer sentido)
  - `POST /api/<recurso>` · `PUT /api/<recurso>/:id` · `DELETE /api/<recurso>/:id`
- **Regras:**
  - Não excluir item em uso sem aviso (ex.: categoria com produtos, canal com vendas);
    oferecer "inativar" em vez de excluir, ou reatribuir.
  - `PaymentMethod`: manter taxa percentual, taxa fixa e prazo de recebimento.
- **Migração:** nenhuma (dados já existem). Só backfill de `ativo=true` se faltar.
- **Risco:** baixo.

---

## 2. Serviços — Orçamentos e Ordens de Serviço (esforço alto)
Maior módulo novo. Orçamento/OS **não movimentam estoque nem caixa** até virarem venda.

- **Modelos novos:**
  - `Quote` (orçamento): `dono`, `numero` (sequencial por dono), `cliente`/`nomeCliente`,
    `itens` (produto/serviço, descrição, quantidade, preço), `descontos`, `total`,
    `status` (`rascunho|enviado|aprovado|recusado|expirado`), `validade`, `observacao`, timestamps.
  - `ServiceOrder` (OS): campos de `Quote` + `equipamento`, `defeito/diagnostico`,
    `mao_de_obra`, `status` de execução, e vínculo opcional ao `Quote` de origem.
  - (Opcional) `Service` (catálogo de serviços): nome, preço, duração.
- **Endpoints:** CRUD de `quotes` e `service-orders`; ação **converter em venda**
  (`POST /api/quotes/:id/converter` / `.../service-orders/:id/converter`) que cria a
  `Sale` na mesma transação e marca o orçamento/OS como convertido (espelha o padrão
  já usado em pedidos → venda).
- **Regras:** numeração sequencial por dono; expirar por `validade`; só converter
  status aprovado; conversão baixa estoque (se houver produtos) via transação.
- **Migração:** nenhuma (modelos novos).
- **Risco:** alto (fluxo + conversão transacional). Fazer por último.

---

## 3. Financeiro avançado (esforço médio/alto)
Aproximar o Fluxo de Caixa do modelo desejado, sem quebrar os números atuais.

- **Lançamento manual de caixa:**
  - Novo modelo `CashEntry` (ou estender o que já existir): `dono`, `tipo`
    (`entrada|saida`), `valor`, `data`, `categoria`, `descricao`, `origem` (`manual`),
    `impactaLucro` (bool). Endpoints CRUD `/api/caixa/lancamentos`.
- **Interruptor "incluir fluxo financeiro no lucro":**
  - Preferência por usuário (`User.incluirFluxoNoLucro`, padrão `false`).
  - Quando ligado, compras/despesas/ajustes entram no lucro do Dashboard/Analytics/Relatórios.
  - **Cuidado com dupla contagem**: definir claramente o que já está no lucro da venda
    (custo do produto) versus o que é despesa operacional/compra.
- **Extrato / consolidação:** endpoint que unifica vendas, recebimentos, gastos,
  compras e lançamentos manuais num único fluxo por período (fonte única de verdade
  para o caixa), reutilizando `utils/periodo.js`.
- **Migração:** adicionar campos com padrão; recomputar nada retroativo sem opt-in.
- **Risco:** médio/alto (consistência financeira). Exige testes de "não dupla contagem".

---

## 4. Catálogos múltiplos e desempenho (esforço médio)
Hoje há um catálogo por loja + `CatalogStat`.

- **Modelo:** `Catalog` (`dono`, `slug`, `nome`, `tema/capa`, `produtos[]` ou filtro,
  `ativo`, `limiteProdutos`). Permitir mais de um catálogo por loja (respeitando limite do plano).
- **Endpoints:** CRUD de catálogos; rota pública por `slug` (já existe padrão em
  `publicController`); registrar visita/pedido por catálogo.
- **Desempenho:** consolidar `CatalogStat` por catálogo (visitas, pedidos, conversão).
- **Migração:** transformar o catálogo único atual no primeiro `Catalog` do dono.
- **Risco:** médio (rota pública + migração de slug).

---

## 5. Comunidade — grupos de WhatsApp (esforço baixo/médio)
Reaproveitar/estender o modelo `Community` já existente.

- **Modelo:** `CommunityGroup`: `titulo`, `descricao`, `linkWhatsApp`, `imagem?`,
  `escopo` (`oficial` | `parceiro`), `donoParceiro?`, `ativo`, `ordem`.
- **Endpoints:** `GET /api/comunidade` (grupos oficiais + do parceiro que indicou o
  usuário); administração dos grupos oficiais por admin; parceiros gerenciam os seus.
- **Regras:** validar URL de convite do WhatsApp; nunca expor dados de outros donos.
- **Migração:** aposentar a Galeria (manter dados/endpoints, apenas fora da interface).
- **Risco:** baixo.

---

## 6. Tutoriais (esforço baixo)
Conteúdo de apoio (dicas/artigos + vídeos).

- **Modelo:** `Tutorial`: `titulo`, `resumo`, `conteudo` (markdown), `categoria`
  (Segurança/Financeiro/Marketing/Logística/Atendimento), `tempoLeitura`, `videoUrl?`,
  `publicado`, `ordem`. Gerido por admin.
- **Endpoints:** `GET /api/tutoriais` (lista/busca/categoria) e CRUD admin.
- **Risco:** baixo (conteúdo, sem impacto financeiro).

---

## 7. Enriquecimentos que podem ser só cálculo (sem modelo novo)
- **Analytics — indicadores de eficiência/giro** (margem bruta/após taxas/operacional/
  líquida, CMV %, despesas %, taxas %, giro de estoque, ciclo de recebíveis): derivar
  de `Sale`/`Expense`/`Product` já existentes; expor num endpoint de indicadores.
- **Relatórios — comparativos** (mês vs mês, top produtos, por canal/dia): agregações
  sobre dados atuais.
- **Produtos — cards-resumo** (valor investido/potencial/margem): já calculável.
- **Dashboard — checklist de onboarding**: derivar de "tem produto? tem venda? tem catálogo?".

---

## 8. Ordem sugerida de back-end
1. CRUDs de cadastros promovidos (Categorias, Canais, Pagamentos, Fornecedores).
2. Comunidade (grupos de WhatsApp) + Tutoriais (baixo risco, alto valor percebido).
3. Endpoints de indicadores (Analytics/Relatórios) e cards-resumo (só agregação).
4. Financeiro avançado (lançamento manual + flag de lucro + extrato consolidado).
5. Catálogos múltiplos + desempenho.
6. Serviços (orçamentos/OS) — por último, por ser o maior.

## 9. Segurança, testes e migração
- **Segurança:** tudo sob `protegido`/`assinaturaAtiva`; escopo por `dono`; validar
  entradas (valores, datas, URLs); rate limit onde for público.
- **Testes:** regras puras (unitário) + integração com banco em memória para
  conversões e fluxo de caixa (garantir **não dupla contagem**).
- **Migração:** sempre aditiva, com padrão seguro; validar com **banco real e dados
  antigos** antes de publicar; nenhum deploy sem autorização.
- **Planos/permissões:** respeitar limites por plano (produtos, catálogos, recursos)
  sem remover nada já prometido.

> Documento de planejamento. A implementação será feita em etapas, com o método do
> projeto (planejar → local → testar → revisar → publicar só com autorização) e em
> coordenação com quem estiver no backend (Codex).
