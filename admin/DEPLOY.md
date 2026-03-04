# Deploy do admin (painel) no Fly.io

App estático (Vite + React) servido com nginx.

## Pré-requisitos

- Backend e client já deployados no Fly.
- [Fly CLI](https://fly.io/docs/hands-on/install-flyctl/) instalado e logado.

## 1. Configurar URLs no fly.toml

As URLs são definidas **em tempo de build**. Edite `fly.toml` em `[build.args]`:

```toml
[build]
  [build.args]
    VITE_API_URL = "https://SEU-BACKEND.fly.dev"
    VITE_CLIENT_URL = "https://SEU-CLIENT.fly.dev"
```

- **VITE_API_URL:** URL do backend (chamadas de API e Socket.IO).
- **VITE_CLIENT_URL:** URL do client (links “Abrir pedido na loja” em Pedidos/Entregas).

Exemplo com os nomes atuais:

```toml
VITE_API_URL = "https://delivery-backend-white-hill-4570.fly.dev"
VITE_CLIENT_URL = "https://delivery-client.fly.dev"
```

## 2. Launch (primeira vez)

Na pasta do admin:

```bash
cd admin
fly launch --no-deploy
```

- Nome do app: pode manter ou mudar (ex.: `delivery-admin`).
- Região: ex. `gru` (São Paulo).

## 3. Deploy

```bash
fly deploy
```

## 4. Depois do deploy

- URL do admin: `https://<seu-app>.fly.dev`
- No backend, defina `ADMIN_URL` para CORS e qualquer uso futuro:

```bash
cd backend
fly secrets set ADMIN_URL="https://delivery-admin-green-brook-3631.fly.dev/"
```

(Use o hostname real do seu app admin.)

## Comandos úteis

| Comando      | Descrição   |
|-------------|-------------|
| `fly deploy` | Novo deploy |
| `fly logs`   | Logs        |
| `fly open`   | Abre a URL  |
