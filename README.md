# Milene & Gustavo

Site de casamento com frontend preservado e API Node.js/Express, PostgreSQL e Prisma.

## Estrutura

- `index.html`, `assets/`: site responsivo e seus recursos visuais.
- `admin.html`: painel administrativo servido pelo mesmo host; os dados vêm de rotas protegidas no servidor.
- `backend/src/`: API REST, validações e regras de pedido.
- `backend/prisma/`: modelo de dados e migrations PostgreSQL.

## Requisitos e instalação local

Use Node.js 22 LTS e PostgreSQL 14 ou superior.

```sh
npm install
cp backend/.env.example backend/.env
# Edite backend/.env e configure DATABASE_URL e os dados iniciais do administrador.
npm run db:generate
npm run db:migrate:dev
npm run dev
```

Abra `http://localhost:3000`. A API e os arquivos do site são servidos pelo mesmo processo. `/health` verifica o servidor e a conexão ao PostgreSQL.

## Variáveis de ambiente

| Variável | Uso |
| --- | --- |
| `PORT` | Porta HTTP (Railway fornece este valor). |
| `DATABASE_URL` | URL PostgreSQL usada pelo Prisma. |
| `CORS_ORIGINS` | Origens adicionais autorizadas, separadas por vírgula. O mesmo domínio não precisa ser listado. |
| `TRUST_PROXY` | Use `true` somente atrás de proxy confiável; habilita IP correto para rate limit. |
| `ADMIN_EMAIL` | E-mail do administrador inicial. |
| `ADMIN_PASSWORD_HASH` | Hash bcrypt da senha inicial; nunca use a senha em texto claro. |
| `ADMIN_SESSION_SECRET` | Segredo aleatório longo para assinar sessões administrativas. |
| `MERCADOPAGO_ACCESS_TOKEN` | Reservado para a integração de checkout hospedado. Ainda não usado para criar cobranças. |
| `MERCADOPAGO_WEBHOOK_SECRET` | Segredo de assinatura do webhook do Mercado Pago. |
| `PIX_QR_ENABLED` | Habilita QR Pix estático por pedido somente quando `true`. O padrão é desligado. |
| `PIX_KEY` | Chave Pix de recebimento; configure somente como variável secreta no Railway. |
| `PIX_MERCHANT_NAME` | Nome apresentado no payload Pix (até 25 caracteres). O Itaú pode exibir o nome oficial da chave. |
| `PIX_MERCHANT_CITY` | Cidade do recebedor (até 15 caracteres). |
| `NODE_ENV` | Defina `production` no deploy para ativar cookie `Secure`. |

Gere hash e segredo localmente, sem os adicionar ao Git:

```sh
node -e "console.log(require('bcryptjs').hashSync('troque-por-uma-senha-forte', 12))"
openssl rand -base64 48
```

Na primeira inicialização, `ADMIN_EMAIL` e `ADMIN_PASSWORD_HASH` criam ou atualizam o registro em `AdminUser`. Acesse `https://seu-dominio/admin.html` para autenticar.

## Banco e migrations

O schema usa `AdminUser`, `Guest`, `Rsvp`, `Message`, `Gift`, `Order`, `OrderItem` e `Payment`. Valores monetários são armazenados em centavos inteiros. No desenvolvimento, `npm run db:migrate:dev` cria uma migration. Em produção, `npm run db:migrate` aplica somente migrations versionadas.

## API

- `GET /health`, `GET /api/gifts`
- `POST /api/rsvps`: cria ou atualiza RSVP por telefone normalizado.
- `POST /api/messages`: registra mensagem para moderação.
- `POST /api/orders`: recebe IDs e quantidades; nomes e preços são lidos do catálogo do servidor. Contribuição livre aceita centavos inteiros.
- `POST /api/payments/mercadopago/webhook`: exige assinatura HMAC válida e permanece sem confirmar o pagamento até integrar a consulta à API oficial.
- `/api/admin/*`: exige sessão HTTP-only autenticada; inclui indicadores, convidados, RSVPs, mensagens, pedidos, pagamentos e catálogo.

O catálogo inicial é semeado na inicialização e as mudanças administrativas persistem no banco. O frontend usa a API no mesmo domínio. Para hospedagem separada, configure `apiBaseUrl` em `assets/js/config.js` e `CORS_ORIGINS` no servidor.

## Railway e domínio

1. Crie um projeto Railway, adicione PostgreSQL e conecte este repositório usando a raiz do projeto (onde está `railway.json`).
2. No serviço web, configure `NODE_ENV=production`, `DATABASE_URL` com a referência do PostgreSQL (`${{Postgres.DATABASE_URL}}`), `TRUST_PROXY=true`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` e `ADMIN_SESSION_SECRET`.
3. Para o teste Pix, configure `PIX_QR_ENABLED=true`, `PIX_KEY` com a chave Itaú da conta que receberá, além de `PIX_MERCHANT_NAME` e `PIX_MERCHANT_CITY`. Nunca adicione a chave ao JavaScript do site, ao Git ou a este README.
4. `railpack.json` fixa Node 22; o build executa `npm run build` para gerar o Prisma Client. `npm start` aplica as migrations antes de abrir a porta HTTP. Configure `/health` como health check nas configurações do serviço; `railway.json` mantém essa configuração para serviços existentes que ainda aceitam Config as Code. Os eventos JSON (`api_listening`, `http_request`, `order_created` e `api_error`) aparecem em Deployments → Logs; não registram nomes, telefone, mensagem, chave Pix ou corpo das requisições.
5. O backend também serve `index.html` e `admin.html`. Para o primeiro teste, use o domínio Railway como endereço do site para manter API e painel no mesmo domínio. Se hospedar o frontend separado, configure `apiBaseUrl` em `assets/js/config.js` com a URL HTTPS do backend e `CORS_ORIGINS` com a origem HTTPS exata do site.
6. Adicione o domínio personalizado em Settings → Domains e configure os registros DNS indicados pela Railway. Depois da propagação, use somente HTTPS.

Nunca publique arquivos `.env`, tokens ou hashes privados. `.gitignore` exclui os arquivos de ambiente.

## Pagamentos e pendências externas

Quando `PIX_QR_ENABLED=true`, o servidor monta um QR Pix estático com o valor calculado pelo catálogo do backend e uma referência por pedido. O app Itaú pode ler o QR, mas a geração não usa uma API Itaú nem verifica o crédito. O Pix é uma transferência real para `PIX_KEY`, não é sandbox: confira o favorecido e o valor antes de pagar. O pedido e o pagamento ficam `PENDING`; confirmem o crédito no app Itaú e não considerem o pedido pago automaticamente. Ainda não há webhook nem reconciliação automática. Mantenha `PIX_QR_ENABLED=false` até configurar a chave correta e estarem prontos para receber transferências reais.

A integração Mercado Pago segue desabilitada; criar checkout e verificar notificações exige implementar consulta server-to-server da API oficial e testes sandbox antes de ativar pagamentos.

O painel protege consultas e mudanças com autenticação do servidor. As mensagens começam ocultas e precisam de aprovação. Dados de telefone e observações de convidados são pessoais; defina quem terá acesso e um prazo de retenção operacional compatível com a LGPD antes de abrir as confirmações ao público.

## Testes

`npm test` executa a suíte automatizada. Testes que acessam PostgreSQL requerem uma base dedicada configurada em `TEST_DATABASE_URL`; nunca aponte testes para dados de produção. O estado atual de execução e as dependências externas estão registrados na entrega desta etapa.
