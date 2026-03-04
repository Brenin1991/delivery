import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { config } from './config.js';
import { authRouter } from './routes/auth.js';
import { productsRouter } from './routes/products.js';
import { combosRouter } from './routes/combos.js';
import { promotionsRouter } from './routes/promotions.js';
import { ordersRouter } from './routes/orders.js';
import { balneariosRouter } from './routes/balnearios.js';
import { categoriesRouter } from './routes/categories.js';
import { citiesRouter } from './routes/cities.js';
import { flavorsRouter } from './routes/flavors.js';
import { reportsRouter } from './routes/reports.js';
import { settingsRouter } from './routes/settings.js';
import { tablesRouter } from './routes/tables.js';
import { uploadRouter } from './routes/upload.js';
import { setupSocket } from './socket.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsPath = config.dataDir
  ? path.join(config.dataDir, 'uploads')
  : path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}
const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: process.env.NODE_ENV === 'production'
      ? [config.clientUrl, config.adminUrl]
      : true
  }
});

app.use(cors({ origin: [config.clientUrl, config.adminUrl] }));
app.use(express.json());

app.use('/uploads', express.static(uploadsPath));
app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);
app.use('/api/combos', combosRouter);
app.use('/api/promotions', promotionsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/balnearios', balneariosRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/cities', citiesRouter);
app.use('/api/flavors', flavorsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/tables', tablesRouter);
app.use('/api/upload', uploadRouter);

app.get('/api/health', (_, res) => res.json({ ok: true }));

app.set('io', io);
setupSocket(io);

httpServer.listen(config.port, () => {
  console.log(`Backend rodando em http://localhost:${config.port}`);
});
