# Deploy do backend no Fly.io (com persistência)

Banco SQLite e imagens (uploads) ficam em um **volume** para não se perder entre deploys.

## Pré-requisitos

- [Fly CLI](https://fly.io/docs/hands-on/install-flyctl/) instalado e logado (`fly auth login`).

## 1. Primeiro deploy (launch)

Na pasta do backend:

```bash
cd backend
fly launch --no-deploy
```

- Escolha o nome do app (ou use o de `fly.toml`: `delivery-backend`).
- Escolha a região (ex.: `gru` para São Paulo).
- Não rode deploy ainda (`--no-deploy`).

## 2. Criar volume persistente

O `fly.toml` já espera um volume chamado `backend_data` em `/data`. Crie na **mesma região** do app:

```bash
fly volumes create backend_data --region gru --size 1
```

(`gru` = São Paulo; troque se tiver escolhido outra região no `fly launch`.)

## 3. Secrets (obrigatórios)

Defina as variáveis sensíveis e de ambiente:

```bash
fly secrets set DATABASE_URL="file:/data/dev.db"
fly secrets set JWT_SECRET="sua-chave-secreta-muito-segura-e-longa"
fly secrets set CLIENT_URL="https://seu-client.fly.dev"
fly secrets set ADMIN_URL="https://seu-admin.fly.dev"
```

- `CLIENT_URL` e `ADMIN_URL`: URLs finais do front e do admin (com `https://`).
- Não use valores de desenvolvimento em produção.

## 4. Deploy

```bash
fly deploy
```

O start script:

1. Cria `/data/uploads` se existir `DATA_DIR`.
2. Roda `prisma db push` (cria/atualiza as tabelas no SQLite do volume).
3. Sobe o servidor na porta 8080.

## 5. Seed (admin e dados iniciais)

O deploy **não** roda o seed. Para criar o usuário admin e dados iniciais (categorias, áreas, produtos de exemplo), rode o seed **dentro** da máquina:

```bash
fly ssh console -a delivery-backend-white-hill-4570 -C "node prisma/seed.js"
```

(Substitua pelo nome do seu app se for diferente.)

Isso cria o admin **5511999999999** / **admin123**. Depois disso o login no painel passa a funcionar.

## 6. Verificar

- Logs: `fly logs`
- Status: `fly status`
- Abra: `https://<seu-app>.fly.dev/api/health` → deve retornar `{"ok":true}`.

## Comandos úteis

| Comando | Descrição |
|--------|-----------|
| `fly deploy` | Novo deploy |
| `fly logs` | Logs em tempo real |
| `fly ssh console` | Shell no container (o DB fica em `/data/dev.db`) |
| `fly volumes list` | Listar volumes |
| `fly secrets list` | Listar secrets (valores não são exibidos) |

## Região e volume

- O volume é por região. Se mudar de região, crie um novo volume na nova região e atualize `fly.toml` se mudar o nome.
- Backup: você pode tirar snapshot do volume pelo painel Fly ou API; o SQLite está em `/data/dev.db` e as imagens em `/data/uploads/`.
