import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const combosRouter = Router();

function uniqueChoiceSlots(slots) {
  if (!Array.isArray(slots)) return [];
  const seen = new Set();
  return slots.filter((s) => {
    const id = s.id || `${s.sortOrder}-${s.label}-${s.category}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

combosRouter.get('/', async (_, res) => {
  const combos = await prisma.combo.findMany({
    where: { active: true },
    include: {
      items: { include: { product: { include: { sizes: { orderBy: { sortOrder: 'asc' } } } } } },
      choiceSlots: { orderBy: { sortOrder: 'asc' } },
    },
    orderBy: { name: 'asc' }
  });
  const normalized = combos.map((c) => (c.choiceSlots ? { ...c, choiceSlots: uniqueChoiceSlots(c.choiceSlots) } : c));
  res.json(normalized);
});

combosRouter.get('/admin', authMiddleware, requireRole('admin', 'attendant'), async (_, res) => {
  const combos = await prisma.combo.findMany({
    include: {
      items: { include: { product: true } },
      choiceSlots: { orderBy: { sortOrder: 'asc' } },
    },
    orderBy: { name: 'asc' }
  });
  const normalized = combos.map((c) => (c.choiceSlots ? { ...c, choiceSlots: uniqueChoiceSlots(c.choiceSlots) } : c));
  res.json(normalized);
});

/** Combos para tela Mesas (garçom): inclui product.sizes e choiceSlots */
combosRouter.get('/for-mesas', authMiddleware, requireRole('admin', 'attendant', 'kitchen'), async (_, res) => {
  const combos = await prisma.combo.findMany({
    where: { active: true },
    include: {
      items: { include: { product: { include: { sizes: { orderBy: { sortOrder: 'asc' } } } } } },
      choiceSlots: { orderBy: { sortOrder: 'asc' } },
    },
    orderBy: { name: 'asc' }
  });
  const normalized = combos.map((c) => (c.choiceSlots ? { ...c, choiceSlots: uniqueChoiceSlots(c.choiceSlots) } : c));
  res.json(normalized);
});

combosRouter.get('/:id', async (req, res) => {
  const combo = await prisma.combo.findUnique({
    where: { id: req.params.id },
    include: {
      items: { include: { product: { include: { sizes: { orderBy: { sortOrder: 'asc' } } } } } },
      choiceSlots: { orderBy: { sortOrder: 'asc' } },
    }
  });
  if (!combo) return res.status(404).json({ error: 'Combo não encontrado' });
  if (combo.choiceSlots) combo.choiceSlots = uniqueChoiceSlots(combo.choiceSlots);
  res.json(combo);
});

combosRouter.post('/', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, description, price, priceMode, imageUrl, comboType, items, choiceSlots: choiceSlotsPayload } = req.body;
  if (!name) return res.status(400).json({ error: 'Nome obrigatório' });
  const typeChoice = comboType === 'choice';
  const mode = priceMode === 'from_items' ? 'from_items' : 'fixed';
  if (mode === 'fixed' && price == null) return res.status(400).json({ error: 'Preço obrigatório quando o preço é fixo' });
  if (typeChoice && (!choiceSlotsPayload || !choiceSlotsPayload.length)) return res.status(400).json({ error: 'Combo tipo escolha precisa de pelo menos um passo (ex: Escolha sua bebida)' });
  const combo = await prisma.combo.create({
    data: {
      name,
      description: description || null,
      price: mode === 'fixed' ? Number(price) : 0,
      priceMode: mode,
      comboType: typeChoice ? 'choice' : 'fixed',
      imageUrl: imageUrl || null,
      items: !typeChoice && items?.length
        ? { create: items.map((i) => ({ productId: i.productId, quantity: i.quantity ?? 1 })) }
        : undefined,
      choiceSlots: typeChoice && choiceSlotsPayload?.length
        ? { create: choiceSlotsPayload.map((s, i) => ({ label: String(s.label || '').trim() || `Escolha ${i + 1}`, category: String(s.category || '').trim() || 'Outro', sortOrder: i, maxSelections: Math.max(1, Number(s.maxSelections) || 1), required: s.required !== false })) }
        : undefined,
    },
    include: { items: { include: { product: true } }, choiceSlots: { orderBy: { sortOrder: 'asc' } } }
  });
  res.status(201).json(combo);
});

combosRouter.patch('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  const { name, description, price, priceMode, imageUrl, active, comboType, items, choiceSlots: choiceSlotsPayload } = req.body;
  const typeChoice = comboType === 'choice';
  if (comboType !== undefined) {
    if (typeChoice) await prisma.comboItem.deleteMany({ where: { comboId: req.params.id } });
    else await prisma.comboChoiceSlot.deleteMany({ where: { comboId: req.params.id } });
  }
  if (items && Array.isArray(items) && !typeChoice) {
    await prisma.comboItem.deleteMany({ where: { comboId: req.params.id } });
    if (items.length) {
      await prisma.comboItem.createMany({
        data: items.map((i) => ({ comboId: req.params.id, productId: i.productId, quantity: i.quantity ?? 1 }))
      });
    }
  }
  if (choiceSlotsPayload !== undefined && Array.isArray(choiceSlotsPayload)) {
    await prisma.comboChoiceSlot.deleteMany({ where: { comboId: req.params.id } });
    if (choiceSlotsPayload.length) {
      await prisma.comboChoiceSlot.createMany({
        data: choiceSlotsPayload.map((s, i) => ({
          comboId: req.params.id,
          label: String(s.label || '').trim() || `Escolha ${i + 1}`,
          category: String(s.category || '').trim() || 'Outro',
          sortOrder: i,
          maxSelections: Math.max(1, Number(s.maxSelections) || 1),
          required: s.required !== false,
        }))
      });
    }
  }
  const updateData = {
    ...(name != null && { name }),
    ...(description !== undefined && { description }),
    ...(imageUrl !== undefined && { imageUrl }),
    ...(active !== undefined && { active }),
    ...(comboType !== undefined && { comboType: typeChoice ? 'choice' : 'fixed' }),
  };
  if (priceMode !== undefined) {
    const mode = priceMode === 'from_items' ? 'from_items' : 'fixed';
    updateData.priceMode = mode;
    if (mode === 'from_items') updateData.price = 0;
    else if (price != null) updateData.price = Number(price);
  } else if (price != null) {
    updateData.price = Number(price);
  }
  const combo = await prisma.combo.update({
    where: { id: req.params.id },
    data: updateData,
    include: { items: { include: { product: true } }, choiceSlots: { orderBy: { sortOrder: 'asc' } } }
  });
  res.json(combo);
});

combosRouter.delete('/:id', authMiddleware, requireRole('admin'), async (req, res) => {
  await prisma.combo.update({
    where: { id: req.params.id },
    data: { active: false }
  });
  res.status(204).send();
});
