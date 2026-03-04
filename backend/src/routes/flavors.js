import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const flavorsRouter = Router();

flavorsRouter.get('/', async (_, res) => {
  const list = await prisma.flavor.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  res.json(list);
});

flavorsRouter.post('/', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, sortOrder } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Nome do sabor obrigatório' });
  }
  const flavor = await prisma.flavor.create({
    data: { name: String(name).trim(), sortOrder: Number(sortOrder) || 0 },
  });
  res.status(201).json(flavor);
});

flavorsRouter.patch('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, sortOrder } = req.body;
  const flavor = await prisma.flavor.update({
    where: { id: req.params.id },
    data: {
      ...(name != null && { name: String(name).trim() }),
      ...(sortOrder != null && { sortOrder: Number(sortOrder) }),
    },
  });
  res.json(flavor);
});

flavorsRouter.delete('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  await prisma.flavor.delete({ where: { id: req.params.id } });
  res.status(204).send();
});
