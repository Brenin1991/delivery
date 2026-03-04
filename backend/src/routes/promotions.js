import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const promotionsRouter = Router();

const now = () => new Date();

promotionsRouter.get('/', async (_, res) => {
  const promotions = await prisma.promotion.findMany({
    where: {
      active: true,
      validFrom: { lte: now() },
      validUntil: { gte: now() }
    },
    include: { products: { include: { product: true } } },
    orderBy: { validUntil: 'asc' }
  });
  res.json(promotions);
});

promotionsRouter.get('/admin', authMiddleware, requireRole('admin', 'attendant'), async (_, res) => {
  const promotions = await prisma.promotion.findMany({
    include: { products: { include: { product: true } } },
    orderBy: { validUntil: 'desc' }
  });
  res.json(promotions);
});

promotionsRouter.post('/', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, description, discountType, discountValue, validFrom, validUntil, productIds } = req.body;
  if (!name || !discountType || discountValue == null || !validFrom || !validUntil) {
    return res.status(400).json({ error: 'Dados da promoção incompletos' });
  }
  const promotion = await prisma.promotion.create({
    data: {
      name,
      description: description || null,
      discountType,
      discountValue: Number(discountValue),
      validFrom: new Date(validFrom),
      validUntil: new Date(validUntil),
      products: productIds?.length
        ? { create: productIds.map((productId) => ({ productId })) }
        : undefined
    },
    include: { products: { include: { product: true } } }
  });
  res.status(201).json(promotion);
});

promotionsRouter.patch('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, description, discountType, discountValue, validFrom, validUntil, active, productIds } = req.body;
  if (productIds && Array.isArray(productIds)) {
    await prisma.promotionProduct.deleteMany({ where: { promotionId: req.params.id } });
    if (productIds.length) {
      await prisma.promotionProduct.createMany({
        data: productIds.map((productId) => ({ promotionId: req.params.id, productId }))
      });
    }
  }
  const promotion = await prisma.promotion.update({
    where: { id: req.params.id },
    data: {
      ...(name != null && { name }),
      ...(description !== undefined && { description }),
      ...(discountType != null && { discountType }),
      ...(discountValue != null && { discountValue: Number(discountValue) }),
      ...(validFrom != null && { validFrom: new Date(validFrom) }),
      ...(validUntil != null && { validUntil: new Date(validUntil) }),
      ...(active !== undefined && { active })
    },
    include: { products: { include: { product: true } } }
  });
  res.json(promotion);
});

promotionsRouter.delete('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  await prisma.promotion.update({
    where: { id: req.params.id },
    data: { active: false }
  });
  res.status(204).send();
});
