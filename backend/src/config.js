/** Em produção (ex.: Fly.io), use DATA_DIR=/data com volume montado para persistência */
export const config = {
  port: process.env.PORT || 4000,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  adminUrl: process.env.ADMIN_URL || 'http://localhost:5174',
  /** Diretório persistente para DB e uploads (ex.: /data no Fly.io) */
  dataDir: process.env.DATA_DIR || null,
};
