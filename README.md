# Sistema de Gerenciamento de Pedidos

Sistema para restaurantes, lanchonetes e pizzarias com **backend Node.js**, **cliente React** (pedidos do cliente) e **admin React/Electron** (gestão + impressão de comanda).

## Estrutura

- **backend** – API REST + Socket.IO (Node, Express, Prisma, SQLite)
- **client** – App do cliente em React (Vite) – cardápio, carrinho, checkout, acompanhamento
- **admin** – Painel admin em React (Vite) + Electron para acesso à impressora (comanda)

## Pré-requisitos

- Node.js 18+
- npm ou yarn

## Instalação e execução

### 1. Instalar dependências (na raiz)

```bash
npm install
```

### 2. Backend

```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
node prisma/seed.js
npm run dev
```

O backend sobe em **http://localhost:4000**.

### 3. Cliente (app do cliente)

Em outro terminal:

```bash
cd client
npm install
npm run dev
```

Cliente em **http://localhost:5173**.

### 4. Admin (painel do restaurante)

Em outro terminal:

```bash
cd admin
npm install
npm run dev
```

Admin em **http://localhost:5174**.

Para abrir o admin no **Electron** (com impressão de comanda em impressora térmica):

**Na raiz do projeto:** (recomendado — sobe Vite e Electron juntos)

```bash
npm run admin:electron:dev
```

**Dentro da pasta admin:** (ou use dois terminais)

```bash
cd admin
npm run electron:dev
```

Se o admin estiver aberto só no **navegador** (http://localhost:5174), o botão **Imprimir comanda** continua funcionando: abre uma nova aba com a comanda e a caixa de impressão do navegador.

## Login admin (seed)

- **Telefone:** 5511999999999  
- **Senha:** admin123  

## Casos de Uso implementados

### Cliente (UC01–UC13)

- Acessar plataforma, cardápio e promoções  
- Iniciar pedido, selecionar combo, sabores, bebidas  
- Identificar por telefone, endereço, localização (snapshot)  
- Frete por balneário, forma de pagamento, confirmar pedido  
- Acompanhar status do pedido (tempo real via Socket.IO)  

### Restaurante / Admin (UC14–UC22)

- Cadastrar produtos, combos, vincular produtos a combos  
- Criar promoções  
- Receber pedidos em tempo real  
- Alterar status, imprimir comanda (Electron), enviar para cozinha e para entregador  

### Cozinha (UC23–UC24)

- Visualizar pedidos em preparo  
- Atualizar status para “Pronto para entrega”  

### Entregador (UC25–UC27)

- Receber pedido para entrega  
- Acessar endereço e link para mapa (Google Maps)  
- Atualizar status (saiu para entrega / entregue)  

## Rodar local vs Fly.io (não conflitam)

- **Local:** cada app usa o próprio `.env` (e os valores padrão no código). Nada do Fly é lido.
- **Fly.io:** usa `fly.toml`, secrets e build args só no deploy. O `.env` do seu PC não vai para o Fly.

Para rodar **tudo em localhost** sem mudar nada do que já está no Fly:

1. **Backend:** `backend/.env` com `DATABASE_URL="file:./dev.db"`, `PORT=4000`, `CLIENT_URL=http://localhost:5173`, `ADMIN_URL=http://localhost:5174`. Não defina `DATA_DIR` (deixe só no Fly).
2. **Client:** pode usar `client/.env` com `VITE_API_URL=http://localhost:4000` ou deixar em branco (o código já usa esse default).
3. **Admin:** pode usar `admin/.env` com `VITE_API_URL=http://localhost:4000` e `VITE_CLIENT_URL=http://localhost:5173` ou deixar em branco (defaults já são esses).

Copie os `.env.example` para `.env` em cada pasta e ajuste só se precisar. O que está no `fly.toml` e nos secrets do Fly continua valendo só no deploy.

## Variáveis de ambiente

### Backend (`backend/.env`)

- `DATABASE_URL` – SQLite: `file:./dev.db`  
- `JWT_SECRET` – Chave para JWT  
- `PORT` – Porta do servidor (ex.: 4000)  
- `CLIENT_URL`, `ADMIN_URL` – Origens permitidas (CORS)  
- `DATA_DIR` – Só no Fly (ex.: `/data`). Não use em local.

### Cliente (`client/.env`)

- `VITE_API_URL` – Base da API (ex.: `http://localhost:4000`). Default no código já é localhost.

### Admin (`admin/.env`)

- `VITE_API_URL` – Base da API (ex.: `http://localhost:4000`)  
- `VITE_CLIENT_URL` – URL do client (ex.: `http://localhost:5173`) para links “Abrir na loja”  

## API (resumo)

- `POST /api/auth/login` – Login staff  
- `POST /api/auth/identify` – Identificar cliente por telefone  
- `POST /api/auth/register-customer` – Cadastro rápido cliente  
- `GET/POST /api/products`, `GET/POST /api/combos`, `GET/POST /api/promotions`  
- `GET/POST /api/balnearios`, `GET /api/balnearios/freight?balneario=...`  
- `POST /api/orders` – Criar pedido  
- `GET /api/orders/my` – Meus pedidos (cliente autenticado)  
- `GET /api/orders/track/:id` – Acompanhar pedido (público)  
- `GET /api/orders/admin`, `PATCH /api/orders/:id/status`, `PATCH /api/orders/:id/assign-delivery`  
- `GET /api/orders/kitchen`, `GET /api/orders/delivery`  

Socket.IO: eventos `order:new`, `order:updated`, `order:status`; salas `admin`, `kitchen`, `delivery`, `order:${id}`.
