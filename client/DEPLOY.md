# Deploy do client (loja) no Fly.io

App estático (Vite + React) servido com nginx.

## Pré-requisitos

- Backend já deployado no Fly (o client chama a API).
- [Fly CLI](https://fly.io/docs/hands-on/install-flyctl/) instalado e logado.

## 1. Configurar URL do backend

A URL da API é definida **em tempo de build** (Vite usa `VITE_API_URL`).

Edite `fly.toml` e defina a URL real do seu backend em `[build.args]`:

```toml
[build]
  [build.args]
    VITE_API_URL = "https://SEU-BACKEND.fly.dev"
```

Exemplo: se o backend é `delivery-backend-white-hill-4570.fly.dev`, use:

```toml
VITE_API_URL = "https://delivery-backend-white-hill-4570.fly.dev"
```

## 2. Launch (primeira vez)

Na pasta do client:

```bash
cd client
fly launch --no-deploy
```

- Nome do app: pode manter ou mudar (ex.: `delivery-client`).
- Região: ex. `gru` (São Paulo).
- Não rode deploy ainda.

## 3. Deploy

```bash
fly deploy
```

O build vai usar o `VITE_API_URL` do `fly.toml` para gerar o bundle.

## 4. Depois do deploy

- URL do client: `https://<seu-app>.fly.dev`
- Confirme no backend (Fly Dashboard ou `fly secrets set`) que `CLIENT_URL` está apontando para essa URL do client.

## CORS

O backend já usa `CLIENT_URL` para CORS. Depois de subir o client, defina no backend:

```bash
cd backend
fly secrets set CLIENT_URL="https://delivery-client.fly.dev"
```

(Use o hostname real do seu app client.)

## Comandos úteis

| Comando        | Descrição        |
|----------------|------------------|
| `fly deploy`   | Novo deploy      |
| `fly logs`     | Logs             |
| `fly open`     | Abre a URL do app|
