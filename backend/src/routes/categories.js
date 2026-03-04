import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const categoriesRouter = Router();

categoriesRouter.get('/', async (_, res) => {
  const list = await prisma.category.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
  });
  res.json(list);
});

categoriesRouter.post('/', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, sortOrder } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Nome da categoria obrigatório' });
  }
  const category = await prisma.category.create({
    data: {
      name: name.trim(),
      sortOrder: sortOrder != null ? Number(sortOrder) : 0
    }
  });
  res.status(201).json(category);
});

categoriesRouter.patch('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, sortOrder } = req.body;
  const category = await prisma.category.update({
    where: { id: req.params.id },
    data: {
      ...(name !== undefined && { name: name.trim() }),
      ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) })
    }
  });
  res.json(category);
});

categoriesRouter.delete('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  await prisma.category.delete({ where: { id: req.params.id } });
  res.status(204).send();
});
