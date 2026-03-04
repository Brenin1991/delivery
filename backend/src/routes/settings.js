import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const settingsRouter = Router();

settingsRouter.post(
  '/reset',
  authMiddleware,
  requireRole('admin'),
  async (req, res) => {
    const { password, reset } = req.body;
    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Senha obrigatória para resetar dados.' });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { password: true },
    });
    if (!user?.password) {
      return res.status(401).json({ error: 'Usuário sem senha configurada.' });
    }
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: 'Senha incorreta.' });
    }

    const opts = reset && typeof reset === 'object' ? reset : {};
    const doOrders = opts.orders === true;
    const doProducts = opts.products === true;
    const doCategories = opts.categories === true;
    const doFlavors = opts.flavors === true;
    const doCombos = opts.combos === true;
    const doPromotions = opts.promotions === true;
    const doCities = opts.cities === true;
    const doAll = opts.all === true;

    if (!doOrders && !doProducts && !doCategories && !doFlavors && !doCombos && !doPromotions && !doCities && !doAll) {
      return res.status(400).json({ error: 'Selecione ao menos uma opção para resetar.' });
    }

    const runOrders = doOrders || doAll;
    const runProducts = doProducts || doAll;
    const runCategories = doCategories || doAll;
    const runFlavors = doFlavors || doAll;
    const runCombos = doCombos || doAll;
    const runPromotions = doPromotions || doAll;
    const runCities = doCities || doAll;

    try {
      await prisma.$transaction(async (tx) => {
        if (runOrders) {
          await tx.delivery.deleteMany({});
          await tx.orderItem.deleteMany({});
          await tx.order.deleteMany({});
        }
        if (runProducts) {
          await tx.orderItem.updateMany({ data: { productId: null } });
          await tx.comboItem.deleteMany({});
          await tx.promotionProduct.deleteMany({});
          await tx.productSize.deleteMany({});
          await tx.product.deleteMany({});
        }
        if (runCategories) {
          await tx.category.deleteMany({});
        }
        if (runFlavors) {
          await tx.flavor.deleteMany({});
        }
        if (runCombos) {
          await tx.comboItem.deleteMany({});
          await tx.combo.deleteMany({});
        }
        if (runPromotions) {
          await tx.promotionProduct.deleteMany({});
          await tx.promotion.deleteMany({});
        }
        if (runCities) {
          await tx.balneario.updateMany({ data: { cityId: null } });
          await tx.city.deleteMany({});
        }
      });
    } catch (err) {
      console.error('Settings reset error:', err);
      return res.status(500).json({ error: 'Erro ao resetar dados. Tente novamente.' });
    }

    res.json({ ok: true, message: 'Dados resetados com sucesso.' });
  }
);
