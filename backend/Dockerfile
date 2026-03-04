# Backend delivery - Node 20 (Debian) para Prisma + SQLite compatível com OpenSSL
# Alpine usa musl + OpenSSL 3 e o engine do Prisma quebra (libssl.so.1.1); Debian resolve.
FROM node:20-bookworm-slim

WORKDIR /app

# dumb-init + OpenSSL (Prisma engine precisa de libssl)
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# Dependências (backend não tem package-lock próprio em monorepo; usa npm install)
COPY package.json ./
RUN npm install --omit=dev

# Prisma (schema + generate) — no Debian gera binário compatível com OpenSSL 3
COPY prisma ./prisma/
RUN npx prisma generate

# Código
COPY src ./src/

# Inicialização: cria /data/uploads, aplica schema no DB, inicia app
RUN echo '#!/bin/sh' > /start.sh && \
    echo 'set -e' >> /start.sh && \
    echo 'if [ -n "$DATA_DIR" ]; then mkdir -p "$DATA_DIR/uploads"; fi' >> /start.sh && \
    echo 'npx prisma db push --accept-data-loss 2>/dev/null || true' >> /start.sh && \
    echo 'exec node src/index.js' >> /start.sh && \
    chmod +x /start.sh

EXPOSE 8080

ENTRYPOINT ["dumb-init", "--"]
CMD ["/start.sh"]
