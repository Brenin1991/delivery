import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const citiesRouter = Router();

citiesRouter.get('/', async (_, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  const list = await prisma.city.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { balnearios: { orderBy: { name: 'asc' } } }
  });
  res.json(list);
});

citiesRouter.post('/', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, sortOrder } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Nome da cidade obrigatório' });
  }
  const city = await prisma.city.create({
    data: { name: String(name).trim(), sortOrder: Number(sortOrder) || 0 }
  });
  res.status(201).json(city);
});

citiesRouter.patch('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, sortOrder } = req.body;
  const city = await prisma.city.update({
    where: { id: req.params.id },
    data: {
      ...(name != null && { name: String(name).trim() }),
      ...(sortOrder != null && { sortOrder: Number(sortOrder) })
    }
  });
  res.json(city);
});

citiesRouter.delete('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  await prisma.city.delete({ where: { id: req.params.id } });
  res.status(204).send();
});
