import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const productsRouter = Router();

productsRouter.get('/', async (_, res) => {
  const products = await prisma.product.findMany({
    where: { active: true, comboOnly: false },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
    include: { sizes: { orderBy: { sortOrder: 'asc' } } },
  });
  res.json(products);
});

/** Lista produtos para montar combo escolha: inclui exclusivos para combo (não aparece no cardápio) */
productsRouter.get('/for-combo', async (_, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
    include: { sizes: { orderBy: { sortOrder: 'asc' } } },
  });
  res.json(products);
});

/** Lista produtos para tela Mesas (garçom): admin/attendant/kitchen, ativos, não exclusivos de combo (igual ao client) */
productsRouter.get('/for-mesas', authMiddleware, requireRole('admin', 'attendant', 'kitchen'), async (_, res) => {
  const products = await prisma.product.findMany({
    where: { active: true, comboOnly: false },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
    include: { sizes: { orderBy: { sortOrder: 'asc' } } },
  });
  res.json(products);
});

productsRouter.get('/admin', authMiddleware, requireRole('admin', 'attendant'), async (_, res) => {
  const products = await prisma.product.findMany({
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
    include: {
      sizes: { orderBy: { sortOrder: 'asc' } },
      comboItems: { include: { combo: true } },
    },
  });
  res.json(products);
});

productsRouter.get('/:id', async (req, res) => {
  const product = await prisma.product.findUnique({
    where: { id: req.params.id },
    include: {
      sizes: { orderBy: { sortOrder: 'asc' } },
      promotions: { include: { promotion: true } },
    },
  });
  if (!product) return res.status(404).json({ error: 'Produto não encontrado' });
  res.json(product);
});

productsRouter.post('/', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, description, price, category, imageUrl, maxFlavors, comboOnly, sizes: sizesPayload } = req.body;
  if (!name || price == null || !category) {
    return res.status(400).json({ error: 'Nome, preço e categoria obrigatórios' });
  }
  const product = await prisma.product.create({
    data: {
      name,
      description: description || null,
      price: Number(price),
      category,
      imageUrl: imageUrl || null,
      maxFlavors: maxFlavors != null ? Number(maxFlavors) : null,
      comboOnly: comboOnly === true,
      sizes: Array.isArray(sizesPayload) && sizesPayload.length > 0
        ? {
            create: sizesPayload.map((s, i) => ({
              name: String(s.name || '').trim(),
              slices: Number(s.slices) || 6,
              maxFlavors: Math.max(1, Number(s.maxFlavors) || 1),
              price: Number(s.price),
              sortOrder: Number(s.sortOrder) ?? i,
            })),
          }
        : undefined,
    },
    include: { sizes: { orderBy: { sortOrder: 'asc' } } },
  });
  res.status(201).json(product);
});

productsRouter.patch('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, description, price, category, imageUrl, maxFlavors, active, comboOnly, sizes: sizesPayload } = req.body;
  if (sizesPayload && Array.isArray(sizesPayload)) {
    await prisma.productSize.deleteMany({ where: { productId: req.params.id } });
    if (sizesPayload.length > 0) {
      await prisma.productSize.createMany({
        data: sizesPayload.map((s, i) => ({
          productId: req.params.id,
          name: String(s.name || '').trim(),
          slices: Number(s.slices) || 6,
          maxFlavors: Math.max(1, Number(s.maxFlavors) || 1),
          price: Number(s.price),
          sortOrder: Number(s.sortOrder) ?? i,
        })),
      });
    }
  }
  const product = await prisma.product.update({
    where: { id: req.params.id },
    data: {
      ...(name != null && { name }),
      ...(description !== undefined && { description }),
      ...(price != null && { price: Number(price) }),
      ...(category != null && { category }),
      ...(imageUrl !== undefined && { imageUrl }),
      ...(maxFlavors !== undefined && { maxFlavors }),
      ...(active !== undefined && { active }),
      ...(comboOnly !== undefined && { comboOnly: comboOnly === true }),
    },
    include: { sizes: { orderBy: { sortOrder: 'asc' } } },
  });
  res.json(product);
});

productsRouter.delete('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  await prisma.product.update({
    where: { id: req.params.id },
    data: { active: false }
  });
  res.status(204).send();
});
