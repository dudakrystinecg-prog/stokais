# Roteiro de evolução do Stokais

## Status final — 30/09/2026

As etapas funcionais 0 a 9 deste roteiro foram concluídas no código local, incluindo Tutoriais, importação e edição em massa. Os planos comerciais passaram a ser Grátis, Essencial, Profissional e Plus, com Checkout Pro implementado. As lacunas descritas abaixo são mantidas como histórico do planejamento e não representam mais o estado atual do código.

A etapa 10 está tecnicamente preparada: 143 testes de backend, 37 testes de frontend, build de produção e auditoria das dependências de produção aprovados. A validação com o banco e dispositivos reais será feita pelo proprietário após o primeiro deploy, seguindo [`CHECKLIST_PUBLICACAO.md`](CHECKLIST_PUBLICACAO.md).

Este é o roteiro combinado para cobrir as necessidades de vendedores que usam aplicativos de gestão do segmento, com experiência própria e mais simples no celular. A implementação é local; testar, apresentar ao proprietário e obter aprovação explícita são requisitos antes de publicar.

## Onde paramos

| Etapa | Entrega | Estado |
| --- | --- | --- |
| 0 | Início com ações rápidas e Análises separadas | Implementada localmente; falta revisão integrada no celular |
| 1 | Categorias, fornecedores, canais de venda e formas de pagamento | Implementada localmente; falta teste com banco real |
| 2 | Produto com fornecedor, SKU, código de barras, marca, unidade, localização e estoque mínimo | Implementada localmente; falta teste com banco real |
| 3 | Variações, fotos e histórico de estoque | Implementada localmente: variantes com estoque/preço/SKU, fotos extras, histórico, venda, estorno e arquivamento; falta teste integrado com banco real e revisão mobile |
| 4 | Carrinho de vendas com vários produtos | Implementado localmente: busca, quantidades, desconto, frete e custos opcionais, baixa/estorno transacionais, histórico e relatórios adaptados; falta teste com banco real e revisão mobile |
| 5 | Pagamentos avançados (taxas, dividido, fiado, parcelas, recibo PDF) | Quase completo localmente: taxas no lucro, pagamento dividido/fiado/parcelado, recebimentos parciais e recibo PDF; falta validação com banco real |
| 6 | Financeiro integrado (caixa, contas a receber e a pagar) | Implementado localmente: entradas, gastos, compras de estoque, pagamentos parciais, contas a receber e contas a pagar, sem transformar simples ajustes de estoque em saída financeira. Falta validação com banco real |
| 7 | Catálogo, loja e pedidos | Pedidos do catálogo implementados e revisados localmente: validação de disponibilidade e conversão transacional em venda. Identidade visual do catálogo parcial; falta validação com banco real |
| 8 | Relatórios e análises avançadas | Quase completo localmente: PDF, **CSV**, ranking do mês, evolução, **estoque investido**, **produtos sem giro** e **sugestões práticas** (regras determinísticas). Falta validação com banco real. Ver "Lacunas conhecidas" |
| 9 | Ferramentas de produtividade (código de barras, importação, edição em massa) | Implementada localmente: leitor de código de barras, exportação/importação CSV e edição em massa. Falta validação com banco real e revisão mobile |
| 10 | Testes com banco real, migração e lançamento gradual | Pendente — nada validado com banco real nem publicado |

Os cadastros de canais e pagamentos são opções internas. Não são integração automática com marketplace, banco ou WhatsApp. O código de barras é armazenado e pode ser lido pela câmera em navegadores compatíveis; a importação usa arquivos CSV.

> **Importante:** nada nas etapas 5–8 foi testado com banco de dados real nem publicado. "Implementado localmente" significa que passa em testes locais (unitários e com banco em memória) e no build, mas ainda depende de validação com dados reais antes de qualquer deploy.

## Lacunas conhecidas (ainda não feitas)

- ~~Exportação CSV dos relatórios~~ — **feito** (relatório do mês e produtos), com serializador testado.
- ~~Estoque investido nos relatórios~~ — **feito** (custo por variação quando houver).
- ~~Produtos sem giro dentro de Relatórios~~ — **feito** (distingue "nunca vendido" de "sem vender há N dias").
- ~~Sugestões práticas baseadas em cálculos (sem IA)~~ — **feito** (regras determinísticas, sem alarme sem dados).
- ~~Leitor de código de barras pela câmera~~ — **feito** (API nativa BarcodeDetector, com fallback para digitação).
- ~~Importação de produtos (CSV)~~ — **feito**, com pré-validação e resultado por linha.
- ~~Edição em massa de produtos~~ — **feito**, com campos permitidos e escopo por proprietário.
- ~~Margem após taxas/descontos consolidada em Relatórios~~ — **feito**.
- ~~CSV de contas a receber e a pagar~~ — **feito**.
- **Testes integrados com banco real e revisão mobile** de todas as etapas (revisão mobile desta rodada foi por build + inspeção; falta live nos 4 tamanhos).

## Compra/reposição de estoque no fluxo de caixa — implementada localmente

- `StockPurchase` registra fornecedor, itens, variações, quantidades, custos, total, vencimento e pagamentos.
- A criação da compra atualiza estoque e histórico na mesma transação e atualiza o custo atual do produto/variação.
- Compras pagas entram como saída na data do pagamento; compras em aberto aparecem em contas a pagar e aceitam pagamentos parciais.
- Cancelamento sem pagamentos reverte o estoque quando ainda há saldo suficiente. Compras com pagamentos são bloqueadas até existir um fluxo próprio de devolução financeira.
- A reposição simples continua separada e sem efeito no caixa, atendendo ajustes, devoluções e brindes sem criar despesas falsas.
- Ainda falta validação com banco real, dados antigos e uso mobile.

## O que falta, na ordem combinada

### 3. Concluir produtos e estoque — validação pendente

- Variações de cor, tamanho ou modelo, cada uma com SKU, preço e estoque próprios quando necessário — implementadas localmente, ainda sem validação integrada com banco real.
- Múltiplas fotos do produto, com foto opcional por variação, preservando fotos antigas — implementadas localmente.
- Conferir histórico de movimentações e transações de venda/estorno com banco real; testar concorrência, saldo insuficiente e compatibilidade com produtos existentes.
- Manter cadastro simples por padrão; detalhes avançados ficam recolhidos.

### 4. Novo sistema de vendas — implementado localmente, validação pendente

- Carrinho com vários produtos, pesquisa rápida e quantidades editáveis.
- Cliente e canal opcionais; data, observação, desconto, frete e outros custos quando aplicáveis.
- Baixar estoque de todos os itens uma única vez e permitir cancelamento/estorno consistente.
- Preservar o histórico das vendas antigas, que têm um produto por registro.

### 5. Pagamentos avançados

- Taxas de pagamento aplicadas ao lucro; pagamento dividido, fiado, parcelas, vencimentos e recebimentos parciais.
- Recibo compartilhável/PDF. Campos adicionais aparecem apenas quando a forma de pagamento exigir.

### 6. Financeiro integrado

- Contas a receber e fluxo de caixa simples: o que entrou, saiu e ainda vai entrar.
- Conectar vendas, recebimentos, gastos e compras de estoque sem contar valores duas vezes.
- Distinguir lucro da venda de dinheiro disponível no caixa.

### 7. Catálogo, loja e pedidos

- Continuar com a loja-catálogo e o fechamento da conversa pelo WhatsApp; não criar checkout online agora.
- Organizar produtos em seções de categoria e manter a busca.
- Identidade visual: logo, cor e capa opcional enviada pelo vendedor ou escolhida entre modelos prontos de promoção.
- Registrar pedidos iniciados no catálogo em uma caixa de entrada com estados; pedido iniciado não é venda concluída.
- Integrar o pedido ao novo carrinho de vendas quando o vendedor o confirmar.

### 8. Relatórios e análises avançadas

- **Feito (local, sem banco real):** exportação em **PDF e CSV** do relatório do mês; **estoque investido** (custo parado, usando o custo da variação quando houver); **produtos sem giro** (com custo investido e distinção "nunca vendido" × "sem vender há N dias"); **sugestões práticas** com regras determinísticas (estoque baixo, estoque parado, concentração em um produto, margem baixa e contas a receber atrasadas), sem apresentar alarme quando faltam dados; ranking de produtos do mês e evolução de meses.
- Cálculos ficam em funções puras testadas (`frontend/src/utils/relatorioInsights.js`, `frontend/src/utils/gerarCsv.js`).
- **Pendente:** validação com banco real e revisão dos resultados com dados reais.

### 9. Ferramentas de produtividade

- **Feito (local):** **leitor de código de barras** reutilizável (`frontend/src/components/LeitorCodigoBarras.jsx`) com a API nativa `BarcodeDetector` (sem biblioteca pesada), câmera pedida só ao clicar e sempre encerrada ao fechar/ler/desmontar, com fallback claro para digitação e mensagem quando o navegador não suporta. Integrado no formulário de produto e na busca de Produtos (não em Vendas, por coordenação). **Exportação CSV de produtos** pronta.
- **Feito (local):** importação de produtos por CSV com prévia, validação, detecção de conflitos, modos ignorar/atualizar, limite de tamanho e resultado por linha, apoiada por endpoints em lote no servidor.
- **Feito (local):** seleção e edição em massa de categoria, visibilidade, arquivamento e estoque mínimo, com validação de propriedade e campos permitidos no servidor.
- Melhorias de velocidade e mobile em andamento: **code splitting por rota** (React.lazy) reduziu o pacote principal de ~809 KB para ~256 KB; `aria-label` em botões só com ícone e área de toque de 44 px nos novos controles. Tutoriais e automações seguem pendentes.

### 10. Testes, migração e lançamento gradual

- Testar as jornadas completas com banco real e dados antigos; medir custo, desempenho e erros.
- Corrigir falhas antes de liberar recursos em produção. Nenhum deploy sem aprovação explícita.

### Planos comerciais — definir junto ao lançamento dos recursos

- Hoje há Essencial (R$ 10) e Profissional (R$ 29) definidos no app, mas a cobrança real ainda não está ativa.
- Estudar um terceiro plano para operações maiores somente quando houver recursos próprios funcionando; preço preliminar, não anunciado nem fixado.
- Não retirar recursos já prometidos de um plano para fabricar diferença entre planos. Decidir limites após medir Render, banco, ImageKit, cobrança, impostos e suporte.

### Integrações externas e IA — depois do núcleo acima

- Integrações automáticas com marketplaces, pagamentos externos e WhatsApp dependem de demanda, APIs e custo de operação; não confundir com os cadastros internos da etapa 1.
- IA no app ou no WhatsApp fica por último. Não é dependência de catálogo, vendas, financeiro nem dos três planos.

## Próximo recorte de implementação

Validar com banco de teste as jornadas completas de venda, pagamentos, pedidos, compras, contas a pagar/receber, cancelamentos e concorrência; depois revisar as telas no celular. Em seguida, concluir importação CSV, edição em massa, margem consolidada nos relatórios e CSV financeiro.
