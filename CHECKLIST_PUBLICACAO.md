# Checklist de publicação do Stokais

Versão preparada em 30/09/2026. Este documento é a referência para colocar a versão atual no ar sem perder dados.

## 1. Variáveis obrigatórias no Render

Configure no serviço web, sem colocar os valores no Git:

> Segurança: gere uma nova chave privada do ImageKit antes da publicação, porque uma chave anterior foi compartilhada em conversa. Atualize o Render com a chave nova e revogue a antiga. Também troque senhas de outros serviços que tenham sido compartilhadas ou reutilizadas.

- `MONGO_URI`: conexão de produção do MongoDB Atlas.
- `JWT_SECRET`: segredo aleatório com pelo menos 32 caracteres.
- `JWT_EXPIRES`: `30d`.
- `CLIENT_URL`: `https://stokais.com.br`.
- `URL_PUBLICA_API`: `https://stokais.com.br`.
- `IMAGEKIT_ID`: `stokais`.
- `IMAGEKIT_URL_ENDPOINT`: `https://ik.imagekit.io/stokais`.
- `IMAGEKIT_PRIVATE_KEY`: chave privada do ImageKit.
- `IMAGEKIT_PASTA`: `stokais` (os produtos ficam em `stokais/produtos`).
- `MERCADOPAGO_ACCESS_TOKEN`: Access Token de produção.
- `MERCADOPAGO_WEBHOOK_SECRET`: assinatura secreta do webhook de produção.
- `CADASTRO_ABERTO`: `nao` enquanto o lançamento for fechado; `sim` quando abrir ao público.
- `CODIGO_CONVITE`: obrigatório, com 8 ou mais caracteres, quando o cadastro estiver fechado.
- `ADMIN_EMAIL`: usado apenas pelo comando controlado de promoção de administrador.
- `TRIAL_DIAS_PADRAO`: `15`.
- `LIMITE_USUARIOS_PIONEIROS`: `100`.
- `NODE_ENV`: `production`.

`MERCADOPAGO_PUBLIC_KEY` e Client ID não são necessários no Checkout Pro atual, pois o checkout é criado no servidor e aberto pela URL segura retornada pelo Mercado Pago.

## 2. Mercado Pago

- Webhook de produção: `https://stokais.com.br/api/pagamentos/webhook`.
- Evento habilitado: **Pagamentos**.
- Usar credenciais e assinatura secreta do modo de produção.
- O webhook valida a assinatura, confere o pagamento diretamente no Mercado Pago, compara o valor e processa aprovações de forma transacional e idempotente.

## 3. Migração dos catálogos antigos

Depois de criar um backup do MongoDB, abra o Shell do serviço no Render:

```bash
cd backend
npm run migrar:catalogos
```

Esse primeiro comando é somente uma simulação. Confira se `erros` é zero. Para aplicar:

```bash
cd backend
npm run migrar:catalogos -- --apply
```

A migração é idempotente: contas que já têm catálogo principal são ignoradas.

## 4. Imagens

Novos uploads são recortados ao centro em 1200×1200, convertidos para WebP e enviados para `stokais/produtos`. A URL de entrega mantém otimização automática do ImageKit.

O script abaixo só deve ser executado se ainda existirem URLs do Cloudinary ou arquivos antigos do ImageKit sem a otimização atual:

```bash
cd backend
npm run migrar:imagekit
```

Esse script altera URLs no banco e, portanto, exige backup prévio.

## 5. Verificações depois do deploy

- Abrir `/api/saude` e confirmar resposta saudável.
- Criar uma conta de teste e confirmar os 15 dias de avaliação.
- Enviar uma imagem retangular e conferir o produto quadrado.
- Abrir e compartilhar um catálogo.
- Enviar um pedido aceitando as condições do catálogo.
- Criar orçamento, compartilhar o link, aprovar e converter em OS e venda.
- Fazer um pagamento real de menor valor disponível e confirmar a liberação automática.
- Conferir o pagamento no painel administrativo.
- Conferir no celular se não existe rolagem horizontal indevida.

## 6. Retorno seguro

Se houver falha após a publicação, use o rollback do Render para voltar ao deploy anterior. Não reverta o banco sem avaliar primeiro os registros criados após o deploy. As migrações desta versão são aditivas e preservam os campos antigos.
