# Stokais

**SaaS de gestão de estoque, vendas e lucro para quem vende por conta própria.**
A pessoa cadastra quanto pagou e por quanto vendeu, e o lucro aparece sozinho —
venda por venda, mês a mês.

> **No ar:** [stokais.com.br](https://stokais.com.br) · ainda em evolução.
> Portfólio: **https://dudakrystinecg-prog.github.io**

![Tela de análises: lucro líquido, ritmo do mês e saúde do negócio](docs/screenshots/analises.png)

---

## O problema

Quem vende sozinho (revenda, pequeno negócio) raramente sabe o lucro real de
cada venda — some custo, frete, desconto e vira conta de cabeça. O Stokais faz
essa conta automaticamente e ainda transforma o estoque em catálogo pronto pra
mandar no WhatsApp.

## Principais funcionalidades

- **Lucro automático por venda** — cadastra custo e preço, o lucro aparece sozinho.
- **Estoque que se atualiza** — cada venda baixa as unidades; dá pra desfazer.
- **Balanço mensal** — navega por qualquer mês e compara com o anterior.
- **Catálogo público compartilhável** + **catálogo em PDF** pra enviar no WhatsApp.
- **Card de produto** (imagem 1080×1080) pronto pra Status/Instagram.
- **Planos e assinatura** com Mercado Pago (teste grátis, liberação automática).

| Produtos — estoque e margem | Vendas — histórico e lucro |
|---|---|
| ![Tela de produtos](docs/screenshots/produtos.png) | ![Tela de vendas](docs/screenshots/vendas.png) |

## Stack

- **Front-end:** React + Vite (mobile-first, dark mode nativo)
- **Back-end:** Node.js + Express
- **Banco:** MongoDB (Atlas)
- **Pagamentos:** Mercado Pago (Checkout Pro)
- **Auth:** login com JWT + autenticação em dois fatores

## Destaques técnicos

- **Custo e lucro nunca saem do servidor:** o catálogo público só expõe os
  campos permitidos; `precoCusto` não é enviado ao cliente.
- **Prévia bonita no WhatsApp (Open Graph):** como o WhatsApp lê só o HTML cru,
  as meta tags (nome, descrição, foto do mais vendido em 1200×630 < 300 KB) são
  injetadas **no servidor** antes de a página sair.
- **Cor do catálogo validada:** contraste WCAG ≥ 4,5:1 testado em 4.096 cores,
  com ajuste automático de texto claro/escuro.
- **Isolamento por usuário:** toda busca filtra por dono — ninguém vê dado de
  outra loja.

## Meu papel

Estou construindo o produto de ponta a ponta com apoio de IA: front-end,
back-end, modelo de dados, integração de pagamento e a identidade visual — e
estudando o código e a segurança por trás de tudo que vai pro ar.

## Rodando localmente

Precisa de Node.js 20+ e uma string de conexão do MongoDB Atlas.

```bash
# back-end
cd backend && npm install && npm run dev
# front-end (outro terminal)
cd frontend && npm install && npm run dev
```

Guia completo (ambiente, banco, publicação, detalhes de cada feature):
[`DESENVOLVIMENTO.md`](DESENVOLVIMENTO.md).

---

Feito por **Eduarda Krystine** · [Portfólio](https://dudakrystinecg-prog.github.io) · [LinkedIn](https://www.linkedin.com/in/eduardakrystine/)
