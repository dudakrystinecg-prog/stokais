# Stokais — design.md

> Documento de implementação visual e regras de frontend. Referência operacional
> para qualquer pessoa ou agente que criar, editar ou revisar telas do Stokais.
>
> **Regra principal:** o Stokais tem identidade fixa (dark, fintech). O usuário
> não personaliza as telas internas. O objetivo não é copiar pixels: é
> reconstruir **o sistema visual que gera as telas**, nunca trocar por um
> template genérico de framework.

---

# 0. Ordem de prioridade

Quando houver dúvida ou conflito entre decisões de interface, seguir esta ordem:

1. Decisões já consolidadas no produto (telas existentes).
2. Tokens semânticos deste documento (`frontend/src/styles/tema.css`).
3. Regras de composição, responsividade e componentes deste documento.
4. Padrões existentes no código.
5. Defaults da biblioteca/framework.

## Regra de fidelidade

Ao implementar ou revisar uma tela: preservar composição, hierarquia, densidade,
a relação entre fundo e superfícies, o protagonismo do número (lucro), a
linguagem de raio e o uso do ciano/verde. Adaptar responsivamente **reorganizando**,
nunca só encolhendo a versão desktop.

---

# 1. Direção visual

Dark nativo, estilo **fintech**: sério com o dinheiro, limpo e silencioso ao
redor do conteúdo. A interface deve parecer: escura, estável, confiável,
organizada, moderna e leve de usar.

A personalidade vem de:

- fundo bem escuro com superfícies levemente mais claras (cards);
- o **ciano** da marca para ação e navegação;
- o **verde** reservado para lucro e valores positivos;
- números grandes com protagonismo (`tabular-nums`);
- geometria arredondada e sombras suaves, sem brilho exagerado.

## Evitar

- Fundos claros ou cards brancos nas telas internas.
- Usar o verde para qualquer coisa que não seja valor positivo/lucro.
- Gradientes chamativos, neon ou sombras duras.
- Mais de uma cor de destaque competindo com o ciano.

---

# 2. Design tokens (primitivos)

Fonte única de cores, fontes e medidas: `frontend/src/styles/tema.css`. Nenhum
outro arquivo de estilo declara cor; todos usam estas variáveis.

## Superfícies
| Token | Valor |
|---|---|
| `--cor-fundo` | `#121212` |
| `--cor-superficie` | `#1A1A24` |
| `--cor-superficie-2` | `#22222E` |
| `--cor-superficie-3` | `#2A2A38` |
| `--cor-linha` | `rgba(255,255,255,.06)` |
| `--cor-linha-forte` | `rgba(255,255,255,.12)` |
| `--cor-sobreposicao` | `rgba(5,5,10,.72)` |
| `--cor-fundo-vidro` | `rgba(18,18,18,.85)` |
| `--cor-superficie-vidro` | `rgba(26,26,36,.92)` |

## Marca (ciano)
| Token | Valor |
|---|---|
| `--cor-primaria` | `#00D4FF` |
| `--cor-primaria-hover` | `#4DE1FF` |
| `--cor-primaria-suave` | `rgba(0,212,255,.12)` |
| `--cor-primaria-brilho` | `rgba(0,212,255,.28)` |
| `--cor-sobre-primaria` | `#041219` |

## Semânticas
| Token | Valor | Uso |
|---|---|---|
| `--cor-lucro` | `#00FA9A` | Lucro, positivos |
| `--cor-lucro-suave` | `rgba(0,250,154,.10)` | Fundo de sucesso |
| `--cor-sobre-lucro` | `#03150D` | Texto sobre verde |
| `--cor-negativo` | `#FF5C77` | Prejuízo, esgotado, erro |
| `--cor-negativo-suave` | `rgba(255,92,119,.12)` | Fundo de erro |
| `--cor-sobre-negativo` | `#1A0508` | Texto sobre rosa |

## Texto
| Token | Valor | Uso |
|---|---|---|
| `--cor-texto` | `#F5F5F5` | Principal |
| `--cor-texto-2` | `#A0A0A0` | Secundário |
| `--cor-texto-3` | `#8A8A94` | Dicas, placeholders |

---

# 3. Regra de uso da cor

- **Ciano:** marca, botão primário, links, item de menu ativo, foco, chips
  ativos, info. É a única cor de ação.
- **Verde (lucro):** exclusivo de valor positivo e sucesso (lucro, recebido,
  WhatsApp). Nunca como enfeite.
- **Rosa (negativo):** prejuízo, esgotado, erro e ação destrutiva.
- **Fundo + superfície:** o contraste entre `--cor-fundo` e `--cor-superficie`
  cria a profundidade; cards sobem de nível com `superficie-2` e `-3`.

---

# 4. Tipografia

- **Família:** `Inter`, fallback `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`.
- **Escala:** `--texto-xs` 11 · `--texto-sm` 13 · `--texto-md` 15 (base) ·
  `--texto-lg` 18 · `--texto-xl` 24. Números: 22 (cards) e 32 (número principal).
- **Pesos:** 400 corpo, 500 rótulos/labels, 600 ênfase/botões, 700 títulos de página.
- **Hierarquia:** título de página em 24/700 com `letter-spacing: -0.025em`;
  corpo 15/400 com `line-height: 1.5`; rótulos 13/500 em `--cor-texto-2`.
- **Números:** sempre `font-variant-numeric: tabular-nums` (extrato bancário).
- **Inputs:** `font-size: 16px` obrigatório (evita o zoom automático do iPhone).

---

# 5. Spacing

Sistema baseado em múltiplos de 4. Valores recorrentes no código:

- Dentro de componentes: `6–12px` (gaps de ícone/texto, itens de lista).
- Entre campos: `14–16px`.
- Padding de card: `20px`; de campo/input: `12px 14px`; de botão: `11px 18px`.
- Entre seções/cards de página: `16–24px`.
- Cabeçalho de página: margem inferior `24px`.

Use `gap` em flex/grid em vez de margens soltas.

---

# 6. Radius

| Token | Valor | Uso |
|---|---|---|
| `--raio-sm` | `8px` | Chips pequenos, botão pequeno, ícones-quadro |
| `--raio-md` | `12px` | Botões, inputs, cards menores, modais internos |
| `--raio-lg` | `16px` | Cards, modal, estado vazio |
| `--raio-pilula` | `999px` | Chips, etiquetas, filtros |

---

# 7. Superfícies, bordas e sombras

- **Nível 0 — canvas:** `--cor-fundo`.
- **Nível 1 — card:** `--cor-superficie` + `--sombra-card`.
- **Nível 2 — bloco dentro de card / campo:** `--cor-superficie-2`.
- **Nível 3 — hover/ativo:** `--cor-superficie-3`.
- **Bordas:** `--cor-linha` (sutil) e `--cor-linha-forte` (contorno de campo em hover).
- **Sombras:** `--sombra-card` (`0 1px 0 rgba(255,255,255,.03) inset, 0 8px 24px rgba(0,0,0,.35)`),
  `--sombra-modal` (`0 24px 64px rgba(0,0,0,.6)`), `--sombra-flutuante` (`0 10px 30px rgba(0,0,0,.5)`).

---

# 8. Iconografia

- SVGs de traço: `.icone-svg` com `stroke: currentColor`, `fill: none`,
  `stroke-width: 1.8`, `linecap/linejoin: round`, tamanho `1em`.
- Tamanhos por contexto: menu mobile 21px, menu desktop 18px, botão 17px.

---

# 9. Mobile-first (regra obrigatória)

O Stokais é usado principalmente no celular. Sempre implementar e validar o
mobile primeiro, depois expandir para desktop.

- Número principal da tela sempre visível sem rolar.
- Ações principais na barra inferior; o resto na folha "Mais".
- `input` em 16px; alvos de toque ≥ 44px.

---

# 10. Breakpoints

- **≥ 900px:** layout desktop. Barra superior some, menu vira **barra lateral**
  de `240px` (`--largura-menu-desktop`).
- **< 900px:** layout mobile com **barra superior** (sticky, vidro, blur 12px) e
  **menu inferior** fixo.
- Ajustes finos: `620px` (filtros/pedidos), `560px` (modal e `linha-campos` viram
  1 coluna), `480px` (cartões financeiros em 1 coluna).

---

# 11. Grid e layout de conteúdo

- **Mobile:** `.conteudo` com padding `20px 16px (menu+28)`, largura máx `1180px`.
- **Desktop:** `.conteudo` com `margin-left: 240px` e coluna centralizada de até
  `1120px` (padding lateral calculado, não margem por bloco).
- `linha-campos`: grid `1fr 1fr` (vira 1 coluna < 560px).
- Todo filho de flex/grid que segura texto/tabela recebe `min-width: 0`.

---

# 12. Estrutura desktop (barra lateral)

Ordem: **logo + período** no topo → **itens de menu** (agrupados por seção:
Operação, Financeiro & dados, Catálogo & marketing, Cadastros & conta) →
**rodapé** com usuário e "Sair".

- Item ativo: fundo `--cor-superficie`, texto claro, **barra lateral de 3px**
  em ciano à esquerda (`::before`), ícone em ciano.

---

# 13. Estrutura mobile (barra superior + menu inferior)

- **Barra superior** (sticky, `--cor-fundo-vidro`, blur 12px): marca + mês corrente
  (em ciano, `tabular-nums`).
- **Menu inferior** (fixo, `--cor-superficie-vidro`, blur 14px): 4 itens,
  ícone 21px + rótulo curto 10.5px, item ativo em ciano.
- **Safe area:** o menu inferior adiciona `env(safe-area-inset-bottom)` ao padding.

---

# 14. Navegação mobile

- 4 itens principais na barra inferior (Início, Vendas, Produtos, Análises).
- "Mais" abre uma folha agrupada por seção com subtítulos.
- Rótulo curto no celular (`.rotulo-curto`), rótulo longo no desktop (`.rotulo-longo`).

---

# 15. Imagens e mídia

- Fotos de produto têm protagonismo nos cards e no catálogo.
- `img { max-width: 100%; display: block }` global.
- Processamento no servidor (Sharp/ImageKit); otimização de imagem no cliente antes do upload.
- Leitor de código de barras: área `aspect-ratio: 4/3`, fundo preto, mira em ciano.

---

# 16. Arquitetura de componentes

- **Reutilização:** um componente para cada papel (botão, campo, card, chip,
  etiqueta, modal, estado vazio, carregando, aviso). Variações por classe, não por cópia.
- **Componentes não sabem onde estão:** recebem dados por props e se adaptam ao
  contêiner; nada de largura fixa que quebre em outra tela.
- **Não abstrair cedo demais:** só vira componente o que repete de fato.

---

# 17. Buttons

Classe base `.btn` (inline-flex, `gap 8px`, `radius md`, `padding 11px 18px`,
peso 600, `min-height 44px`, transição 0.15s, `:active` escala 0.98).

| Variante | Fundo | Texto |
|---|---|---|
| `.btn-primario` | ciano | `--cor-sobre-primaria`; hover: ring `0 0 0 4px suave` |
| `.btn-secundario` | `superficie-2` + borda | texto claro |
| `.btn-fantasma` | transparente | `--cor-texto-2` |
| `.btn-perigo` | `negativo-suave` | rosa (hover inverte) |
| `.btn-sucesso` / `.btn-whatsapp` | verde/suave | verde/`sobre-lucro` |

Tamanhos: `.btn-pequeno` (36px), padrão (44px), `.btn-grande` (52px),
`.btn-bloco` (100%), `.btn-icone` (38px quadrado).

---

# 18. Inputs

- `input/textarea/select`: largura 100%, `padding 12px 14px`, `radius md`,
  `font-size 16px`, fundo `superficie-2`, borda `--cor-linha`.
- **Foco:** borda ciano + `box-shadow 0 0 0 3px primária-suave` (sem outline).
- **Hover:** borda `--cor-linha-forte`.
- Label 13/500 em `--cor-texto-2`; dica 12px em `--cor-texto-3`.
- `textarea` com `resize: vertical`, mínimo 90px.

---

# 19. Chips, tags e badges

- **Etiqueta** (`.etiqueta`): pílula, 11px/600, uppercase, `letter-spacing .06em`.
  Variantes: primária (ciano suave), lucro (verde suave), negativo (rosa suave).
- **Filtro-chip** (`.filtro-chip`): pílula com borda; estado `.ativo` em ciano
  sólido; contador (`.filtro-contagem`) em bolha.

---

# 20. Cards

- `.cartao`: `--cor-superficie`, `radius lg`, `padding 20px`, `--sombra-card`.
- **KPI / financeiro:** `.fin-cartao` em `superficie-2`, número 20/700 com
  `letter-spacing -.02em`, rótulo 13 em `--cor-texto-2`.
- **Cartão de produto:** foto, preço (em ciano ou na cor do catálogo no material
  público), margem e estoque; suporte a seleção em massa (checkbox + outline ciano).

---

# 21. Auth / Login

- `.tela-entrada`: tela cheia centralizada, fundo = `radial-gradient` ciano suave
  no topo + `--cor-fundo`.
- `.caixa-entrada`: largura máx `420px`; logo 38px; título 22px.

---

# 22. A única personalização: a cor do catálogo

No **Perfil → Cor do catálogo**, a loja escolhe uma cor de destaque (10 prontas
ou personalizada). Aparece **só** no material do cliente (catálogo público, PDF,
card de produto). As telas internas não mudam.

Regras em `frontend/src/utils/cores.js` (usadas igualmente pelo catálogo e pelo PDF):

- **Texto sobre a cor:** claro ou escuro pelo maior contraste.
- **Tom médio:** ajusta a faixa até o texto ficar legível.
- **Cor escura demais:** clareia só o preço.

Testado em **4.096 cores**: todas com contraste ≥ 4,5:1. Validada também no
servidor (formato `#RRGGBB`).

---

# 23. Estados obrigatórios

Toda lista/tela prevê: **carregando**, **vazio**, **erro** e **conteúdo**.

- **Carregando** (`.carregando`): spinner (`.girando`, 28px, borda ciano no topo,
  giro 0.7s) + texto.
- **Vazio** (`.vazio`): ícone em quadro 56px, título 16/600, texto 14,
  centralizado, padding generoso.
- **Avisos** (`.aviso`): erro/alerta (rosa suave), sucesso (verde suave),
  info (ciano suave).

---

# 24. Motion

- Transições padrão `0.15s ease` (cor, borda, fundo, sombra).
- `:active` em botões: `transform: scale(0.98)` (0.1s).
- Spinner `0.7s linear infinite`.
- Respeitar `prefers-reduced-motion`.

---

# 25. Hover, focus e active

- **Hover:** sobe de superfície (`superficie-2`/`-3`) ou escurece/realça borda.
- **Focus:** `:focus-visible` com `outline: 2px solid ciano, offset 2px`; campos
  usam o ring de 3px.
- **Active:** leve escala para dar resposta tátil.

---

# 26. Acessibilidade

- Contrastes medidos (sobre `#1A1A24`): texto 15,8:1 · secundário 6,6:1 ·
  terciário 5,0:1 · ciano 9,7:1 · lucro 12,4:1 · negativo 5,8:1. Mínimo 4,5:1.
- **Nunca comunicar só por cor:** status sempre tem rótulo/ícone além da cor.
- Alvos de toque ≥ 44px; foco sempre visível.
- `::selection` em `--cor-primaria-brilho`.

---

# 27. Modais

- `.modal-fundo`: overlay `--cor-sobreposicao` + `blur(6px)`, z-index 100,
  rolagem própria.
- `.modal-caixa`: `--cor-superficie`, borda, `radius lg`, `--sombra-modal`,
  máx `520px`, `max-height 92vh`. Em < 560px ocupa quase a tela toda.

---

# 28. CSS e tokens (regras de código)

- Cor, fonte e medida **sempre** via variáveis de `tema.css`. Mudou lá, mudou no app.
- Cuidado com especificidade: evitar classes que se anulam (ex.: margens de seção
  que quebram a centralização do `.conteudo`).
- `tabular-nums` em todo número que alinha em coluna.
- `min-width: 0` em filhos de flex/grid com conteúdo que pode transbordar.
