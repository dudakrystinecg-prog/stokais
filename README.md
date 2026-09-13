# Stokais

**Gestão de estoque, vendas e lucros de alta performance para empreendedores e pequenos negócios.**

[stokais.com.br](https://stokais.com.br)

Controle de estoque, lucro calculado automaticamente, balanço mensal,
catálogo público compartilhável e catálogo em PDF para enviar por WhatsApp.

---

## Como o projeto está organizado

```
meu-app-negocio/                (pasta local; o produto se chama Stokais)
│
├── backend/                  ← A API (faz as contas, guarda os dados)
│   ├── src/
│   │   ├── config/db.js          conexão com o banco de dados
│   │   ├── models/               formato dos dados (usuário, produto, venda...)
│   │   ├── middleware/           login, upload de fotos, erros
│   │   ├── controllers/          regras do negócio
│   │   ├── routes/index.js       todos os endereços da API
│   │   └── server.js             liga o servidor
│   ├── uploads/                  fotos enviadas
│   └── .env                      senhas e configurações (NÃO compartilhe)
│
└── frontend/                 ← O app (o que a pessoa vê e clica)
    ├── src/
    │   ├── styles/tema.css       ★ TODAS as cores, fontes e medidas
    │   ├── utils/cores.js        ★ cor do catálogo + contraste automático
    │   ├── api/client.js         conversa com o backend
    │   ├── components/           peças reutilizáveis (ícones, logo, cards)
    │   ├── pages/                cada tela do app
    │   ├── utils/gerarPdf.js     monta o catálogo em PDF
    │   └── App.jsx               qual endereço abre qual tela
    └── index.html
```

---

## Identidade visual

O Stokais tem **identidade fixa**: dark mode nativo, estilo fintech. O usuário
não personaliza as telas internas.

### Onde mudar as cores do app

**Um único arquivo:** [`frontend/src/styles/tema.css`](frontend/src/styles/tema.css).
Nenhum outro arquivo de estilo declara cor — todos usam as variáveis de lá.

| Token | Cor | Uso |
|---|---|---|
| `--cor-fundo` | `#121212` | Fundo principal |
| `--cor-superficie` | `#1A1A24` | Cards |
| `--cor-primaria` | `#00D4FF` | Marca, botões, links |
| `--cor-lucro` | `#00FA9A` | Lucro e valores positivos |
| `--cor-negativo` | `#FF5C77` | Prejuízo, esgotado, alertas |
| `--cor-texto` | `#F5F5F5` | Texto principal |
| `--cor-texto-2` | `#A0A0A0` | Texto secundário |

Todos os pares de texto/fundo passam do contraste mínimo WCAG de **4,5:1**.
Os valores medidos estão anotados no topo do `tema.css` — se trocar uma cor,
confira o contraste antes de publicar.

### A única personalização: a cor do catálogo

No **Perfil → Cor do catálogo**, cada loja escolhe uma cor de destaque
(10 prontas ou personalizada). Ela aparece **apenas** no material que vai
para os clientes:

- **Catálogo público** — faixa do topo, preços, botões "Pedir" e "Fazer pedido"
- **PDF do catálogo** — faixa do topo, preços e marcador do rodapé
- **Card de produto** — preço e faixa do rodapé com nome da loja e contato

O restante fica neutro e escuro. As regras ficam em
[`frontend/src/utils/cores.js`](frontend/src/utils/cores.js), usadas igualmente
pelo catálogo e pelo PDF:

- **Texto sobre a cor:** escolhe automaticamente claro ou escuro, pelo maior contraste
- **Cor de tom médio:** ajusta levemente a faixa até o texto ficar legível
- **Cor escura demais:** clareia só o preço, para aparecer sobre o fundo escuro

Testado em 4.096 cores: todas ficaram com contraste ≥ 4,5:1.

A cor é validada também no servidor (formato `#RRGGBB`), para nenhum valor
inválido chegar à página pública.

---

## O que você precisa instalado

| Programa | Para quê |
|---|---|
| Node.js (v20 ou mais novo) | roda o backend e o frontend |
| npm | instala as bibliotecas |
| Git | versiona o código |
| MongoDB Atlas (nuvem) | guarda os dados — banco `stokais` |

---

## Testando a conexão com o banco

```bash
cd backend
npm run testar-banco
```

Testa **conectar → gravar → ler → apagar**. Se falhar, a mensagem explica o que fazer.

---

## Como rodar o app

Dois terminais abertos ao mesmo tempo.

**Terminal 1 — API:**

```bash
cd backend
npm run dev
```

Deve aparecer `MongoDB conectado` e `Stokais API rodando em http://localhost:5000`.

**Terminal 2 — app:**

```bash
cd frontend
npm run dev
```

O navegador abre em `http://localhost:5173`.

> Para testar no **celular**: mesma rede Wi-Fi. Descubra o IP do PC com
> `ipconfig`, troque `localhost` pelo IP nos dois `.env` e rode o frontend
> com `npm run dev -- --host`.

---

## Dados de demonstração

```bash
cd backend
npm run demo           # cria 14 produtos, 5 meses de vendas, galeria e grupos
npm run demo:limpar    # apaga só o que o demo criou
```

---

## Como funciona o balanço mensal

Cada clique em **Vender** cria um registro em `backend/src/models/Sale.js`
com a **data** da venda. O balanço do mês soma os registros do dia 1 ao
último dia do mês.

- As setas do painel navegam por qualquer mês passado
- A variação compara com o mês anterior
- O botão × ao lado de uma venda **desfaz** e devolve as unidades ao estoque

> O preço é **copiado** no momento da venda. Mudar o preço depois não altera
> o histórico.

---

## Compartilhamento no WhatsApp

Duas formas, para duas situações:

### 1. Link do catálogo — para mostrar tudo

Em **Minha loja** (completo) e no topo de **Produtos** (compacto):

- **Copiar link do catálogo**
- **Enviar no WhatsApp** — abre `https://wa.me/?text=` com uma mensagem pronta e editável.
  O link fica sempre na última linha, porque é dele que o WhatsApp monta a prévia.

**Prévia bonita ao colar o link (Open Graph).** O WhatsApp não executa JavaScript: ele lê
só o HTML cru. Por isso as meta tags (nome da loja, descrição, foto) são inseridas pelo
**servidor**, antes de a página sair:

| Onde | Quem insere |
|---|---|
| Desenvolvimento (`localhost:5173`) | plugin em `frontend/vite.config.js` |
| Produção (`stokais.com.br`) | `backend/src/server.js`, servindo `frontend/dist` |

A imagem da prévia (`/api/publico/catalogo/<loja>/og.jpg`) é a foto do produto **mais
vendido**, recortada em 1200×630 e comprimida para **menos de 300 KB** — o WhatsApp
costuma ignorar imagens maiores. Loja sem fotos recebe uma capa com a cor da loja.

> **Importante:** a prévia só aparece de verdade quando o site estiver publicado num
> endereço acessível pela internet (`https://`). O WhatsApp não consegue ler `localhost`.
> Para conferir antes de publicar, use o depurador do Facebook
> (developers.facebook.com/tools/debug), que lê as mesmas tags.

### 2. Card de produto — quando o cliente pergunta de um item

Em **Produtos → Gerar card**: imagem quadrada **1080×1080** com foto grande, nome,
preço de venda, nome da loja e contato, na cor de destaque da loja.

- Legenda só aparece se estiver preenchida; sem ela, a foto cresce e não sobra espaço.
- **Compartilhar** envia a imagem direto para WhatsApp, Status ou Instagram
  (celular, com o site em `https://` ou `localhost`).
- **Baixar imagem** funciona em qualquer navegador.

Gerado em `frontend/src/utils/gerarCard.js` com html2canvas. Cuidados já tratados:
a foto é baixada como dados locais (evita bloqueio de exportação), recortada antes da
captura (o html2canvas não entende `object-fit`) e textos longos são medidos e encurtados.

O **PDF do catálogo** continua disponível em Minha loja e no próprio catálogo.

---

## Como publicar (produção)

```bash
cd frontend
npm run build
```

Com a pasta `frontend/dist` criada, o backend passa a entregar o site inteiro
(`npm start` dentro de `backend`). No `backend/.env` de produção:

```
CLIENT_URL=https://stokais.com.br
URL_PUBLICA_API=https://stokais.com.br
```

No `frontend/.env`, antes do build: `VITE_API_URL=https://stokais.com.br`.

---

## Onde está a proteção do custo e do lucro

1. **`backend/src/controllers/publicController.js`** — o catálogo público usa
   `.select('nome legenda fotoUrl precoVenda categoria')`. `precoCusto`
   **não sai do servidor**.

2. **`backend/src/controllers/productController.js`** — toda busca filtra por
   `{ dono: req.user._id }`. Ninguém vê produto de outra pessoa.

3. **`frontend/src/utils/gerarPdf.js`** — usa os dados da rota pública, que já
   vêm sem custo.

---

## O que já está pronto

| # | Funcionalidade | Status |
|---|---|---|
| 1 | Login e cadastro | ✅ |
| 2 | Produtos com foto e lucro automático | ✅ |
| 3 | Painel privado | ✅ |
| 4 | Catálogo público compartilhável (sem custo/lucro) | ✅ |
| 5 | Catálogo em PDF | ✅ |
| 6 | Perfil da loja + cor do catálogo | ✅ |
| 7 | Comunidade (grupos de WhatsApp) | ✅ |
| 8 | Galeria de marketing compartilhada | ✅ |
| 9 | Balanço mensal com navegação entre meses | ✅ |
| 10 | Identidade Stokais (dark mode, tokens, ícones) | ✅ |
| 11 | Compartilhamento: link com prévia no WhatsApp + card de produto | ✅ |
| — | Base do modelo de negócio (teste, planos, indicação) | ✅ estrutura pronta |
| — | Cobrança de R$ 10/mês (pagamento real) | ⏳ próxima etapa |

---

## Como virar administrador

Depois de criar a conta, dentro da pasta `backend` (troque o e-mail):

```bash
node -e "require('dns').setServers(['8.8.8.8']);import('dotenv/config').then(async()=>{const m=await import('mongoose');await m.default.connect(process.env.MONGO_URI);const U=(await import('./src/models/User.js')).default;const r=await U.updateOne({email:'seu@email.com'},{isAdmin:true});console.log(r.modifiedCount?'Pronto, voce e admin!':'E-mail nao encontrado.');process.exit(0)})"
```

Saia e entre de novo — a aba **Administração** aparece no menu.

---

## Nunca compartilhe

`backend/.env` tem a senha do banco e a chave de segurança. Ele está no
`.gitignore` e não vai para o GitHub.
