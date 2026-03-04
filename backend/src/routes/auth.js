import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const authRouter = Router();

/** Normaliza telefone: só dígitos; se 10 ou 11 dígitos (BR sem 55), adiciona 55 para buscar/criar de forma consistente */
function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) return '55' + digits;
  return digits;
}

authRouter.post('/login', async (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) {
    return res.status(400).json({ error: 'Telefone e senha obrigatórios' });
  }
  const user = await prisma.user.findUnique({
    where: { phone: normalizePhone(phone) }
  });
  if (!user || !user.password) {
    return res.status(401).json({ error: 'Credenciais inválidas' });
  }
  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(401).json({ error: 'Credenciais inválidas' });
  const token = jwt.sign(
    { userId: user.id, role: user.role },
    config.jwtSecret,
    { expiresIn: '7d' }
  );
  res.json({ token, user: { id: user.id, phone: user.phone, name: user.name, role: user.role } });
});

authRouter.post('/identify', async (req, res) => {
  const { phone } = req.body;
  const normalized = normalizePhone(phone);
  const digitsOnly = String(phone || '').replace(/\D/g, '');
  if (!normalized.length || normalized.length < 10) {
    return res.status(400).json({ error: 'Telefone obrigatório' });
  }
  const user = await prisma.user.findFirst({
    where: {
      role: 'customer',
      OR: [
        { phone: normalized },
        ...(digitsOnly !== normalized ? [{ phone: digitsOnly }] : [])
      ]
    },
    select: {
      id: true,
      phone: true,
      name: true,
      lastAddress: true,
      lastComplement: true,
      lastCityId: true,
      lastDeliveryZoneId: true,
      lastPaymentMethod: true,
    }
  });
  if (user) {
    const token = jwt.sign(
      { userId: user.id, role: user.role },
      config.jwtSecret,
      { expiresIn: '7d' }
    );
    return res.json({
      found: true,
      token,
      customer: {
        id: user.id,
        phone: user.phone,
        name: user.name,
        lastAddress: user.lastAddress ?? null,
        lastComplement: user.lastComplement ?? null,
        lastCityId: user.lastCityId ?? null,
        lastDeliveryZoneId: user.lastDeliveryZoneId ?? null,
        lastPaymentMethod: user.lastPaymentMethod ?? null,
      }
    });
  }
  res.json({ found: false });
});

authRouter.post('/register-customer', async (req, res) => {
  const { phone, name } = req.body;
  const normalized = normalizePhone(phone);
  const digitsOnly = String(phone || '').replace(/\D/g, '');
  if (!normalized.length || normalized.length < 10) {
    return res.status(400).json({ error: 'Telefone obrigatório' });
  }
  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { phone: normalized },
        ...(digitsOnly !== normalized ? [{ phone: digitsOnly }] : [])
      ]
    }
  });
  if (existing) {
    const token = jwt.sign(
      { userId: existing.id, role: existing.role },
      config.jwtSecret,
      { expiresIn: '7d' }
    );
    return res.json({
      token,
      customer: {
        id: existing.id,
        phone: existing.phone,
        name: existing.name,
        lastAddress: existing.lastAddress ?? null,
        lastComplement: existing.lastComplement ?? null,
        lastCityId: existing.lastCityId ?? null,
        lastDeliveryZoneId: existing.lastDeliveryZoneId ?? null,
        lastPaymentMethod: existing.lastPaymentMethod ?? null,
      }
    });
  }
  const user = await prisma.user.create({
    data: {
      phone: normalized,
      name: name || null,
      role: 'customer'
    }
  });
  const token = jwt.sign(
    { userId: user.id, role: user.role },
    config.jwtSecret,
    { expiresIn: '7d' }
  );
  res.status(201).json({
    token,
    customer: {
      id: user.id,
      phone: user.phone,
      name: user.name,
      lastAddress: null,
      lastComplement: null,
      lastCityId: null,
      lastDeliveryZoneId: null,
      lastPaymentMethod: null,
    }
  });
});

authRouter.get('/me', authMiddleware, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { id: true, phone: true, name: true, role: true }
  });
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });
  res.json(user);
});

authRouter.get('/staff', authMiddleware, requireRole('admin'), async (req, res) => {
  const { role } = req.query;
  const where = role ? { role } : { role: { in: ['admin', 'attendant', 'kitchen', 'delivery'] } };
  const users = await prisma.user.findMany({
    where,
    select: { id: true, phone: true, name: true, role: true },
    orderBy: [{ role: 'asc' }, { name: 'asc' }]
  });
  res.json(users);
});

authRouter.post('/staff', authMiddleware, requireRole('admin'), async (req, res) => {
  const { phone, name, password, role } = req.body;
  const normalized = normalizePhone(phone);
  if (!normalized || !password || !['admin', 'attendant', 'kitchen', 'delivery'].includes(role)) {
    return res.status(400).json({ error: 'Dados inválidos' });
  }
  const hash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      phone: normalized,
      name: name || null,
      password: hash,
      role
    },
    select: { id: true, phone: true, name: true, role: true }
  });
  res.status(201).json(user);
});
