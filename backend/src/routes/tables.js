import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const tablesRouter = Router();

tablesRouter.get('/', authMiddleware, requireRole('admin', 'attendant', 'kitchen'), async (req, res) => {
  const tables = await prisma.table.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  res.json(tables);
});

tablesRouter.post('/', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, sortOrder } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Nome da mesa é obrigatório' });
  }
  const table = await prisma.table.create({
    data: {
      name: name.trim(),
      sortOrder: Number(sortOrder) || 0,
    },
  });
  res.status(201).json(table);
});

tablesRouter.patch('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, sortOrder } = req.body;
  const data = {};
  if (name !== undefined) data.name = String(name).trim();
  if (sortOrder !== undefined) data.sortOrder = Number(sortOrder) || 0;
  const table = await prisma.table.update({
    where: { id: req.params.id },
    data,
  });
  res.json(table);
});

tablesRouter.delete('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const openOrder = await prisma.order.findFirst({
    where: {
      tableId: req.params.id,
      status: { notIn: ['delivered', 'cancelled'] },
    },
  });
  if (openOrder) {
    return res.status(400).json({ error: 'Mesa possui pedido em aberto. Feche o pedido antes de excluir a mesa.' });
  }
  await prisma.table.delete({ where: { id: req.params.id } });
  res.status(204).send();
});
