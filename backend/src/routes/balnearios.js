import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const balneariosRouter = Router();

balneariosRouter.get('/', async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  const { cityId } = req.query;
  const list = await prisma.balneario.findMany({
    where: cityId ? { cityId: String(cityId) } : undefined,
    orderBy: { name: 'asc' },
    include: { city: { select: { id: true, name: true } } }
  });
  res.json(list);
});

balneariosRouter.post('/', authMiddleware, requireRole('admin'), async (req, res) => {
  const { cityId, name, freight } = req.body;
  if (!name || freight == null) {
    return res.status(400).json({ error: 'Nome e valor do frete obrigatórios' });
  }
  const balneario = await prisma.balneario.create({
    data: {
      cityId: cityId || null,
      name: String(name).trim(),
      freight: Number(freight)
    },
    include: { city: { select: { id: true, name: true } } }
  });
  res.status(201).json(balneario);
});

balneariosRouter.patch('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const { cityId, name, freight } = req.body;
  const balneario = await prisma.balneario.update({
    where: { id: req.params.id },
    data: {
      ...(cityId !== undefined && { cityId: cityId || null }),
      ...(name != null && { name: String(name).trim() }),
      ...(freight != null && { freight: Number(freight) })
    },
    include: { city: { select: { id: true, name: true } } }
  });
  res.json(balneario);
});

balneariosRouter.delete('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  await prisma.balneario.delete({ where: { id: req.params.id } });
  res.status(204).send();
});

/** Frete por id da área (uso no client) */
balneariosRouter.get('/freight', async (req, res) => {
  const { zoneId, balneario } = req.query;
  if (zoneId) {
    const z = await prisma.balneario.findUnique({
      where: { id: String(zoneId) },
      include: { city: { select: { name: true } } }
    });
    if (!z) return res.status(404).json({ error: 'Área não encontrada' });
    return res.json({ freight: z.freight, balneario: z.name, city: z.city?.name ?? null });
  }
  if (balneario) {
    const b = await prisma.balneario.findFirst({
      where: { name: { contains: String(balneario) } }
    });
    return res.json({ freight: b ? b.freight : 0, balneario: b?.name ?? null });
  }
  return res.status(400).json({ error: 'Informe zoneId ou balneario' });
});
