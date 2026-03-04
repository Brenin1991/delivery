import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

export const reportsRouter = Router();

function parseDate(str) {
  if (!str) return null;
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

/** Todos os relatórios exigem admin/attendant e aceitam ?from= e ?to= (ISO date) */
reportsRouter.use(authMiddleware, requireRole('admin', 'attendant'));

reportsRouter.get('/summary', async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  const where = {};
  if (from) where.createdAt = { ...where.createdAt, gte: startOfDay(from) };
  if (to) where.createdAt = { ...where.createdAt, lte: endOfDay(to) };

  const delivered = { ...where, status: 'delivered' };
  const [totalOrders, deliveredOrders, deliveredRevenue] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.count({ where: delivered }),
    prisma.order.aggregate({ where: delivered, _sum: { total: true, freight: true, subtotal: true } })
  ]);

  const revenue = deliveredRevenue._sum.total ?? 0;
  const freightTotal = deliveredRevenue._sum.freight ?? 0;
  const ticketMedio = deliveredOrders > 0 ? revenue / deliveredOrders : 0;

  res.json({
    totalPedidos: totalOrders,
    pedidosEntregues: deliveredOrders,
    faturamento: revenue,
    totalFrete: freightTotal,
    subtotal: deliveredRevenue._sum.subtotal ?? 0,
    ticketMedio: Math.round(ticketMedio * 100) / 100,
  });
});

reportsRouter.get('/top-items', async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const orderWhere = { status: 'delivered' };
  if (from) orderWhere.createdAt = { ...orderWhere.createdAt, gte: startOfDay(from) };
  if (to) orderWhere.createdAt = { ...orderWhere.createdAt, lte: endOfDay(to) };
  const where = { order: orderWhere };

  const items = await prisma.orderItem.groupBy({
    by: ['name'],
    where,
    _sum: { quantity: true, total: true },
    _count: true,
    orderBy: { _sum: { quantity: 'desc' } },
    take: limit,
  });

  res.json(items.map((i) => ({
    name: i.name,
    quantity: i._sum.quantity ?? 0,
    total: i._sum.total ?? 0,
    orders: i._count,
  })));
});

reportsRouter.get('/by-period', async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  const group = req.query.group === 'month' ? 'month' : 'day';
  const where = { status: 'delivered' };
  if (from) where.createdAt = { ...where.createdAt, gte: startOfDay(from) };
  if (to) where.createdAt = { ...where.createdAt, lte: endOfDay(to) };

  const orders = await prisma.order.findMany({
    where,
    select: { total: true, freight: true, createdAt: true },
  });

  const byKey = {};
  for (const o of orders) {
    const d = new Date(o.createdAt);
    const key = group === 'month'
      ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      : d.toISOString().slice(0, 10);
    if (!byKey[key]) byKey[key] = { period: key, total: 0, freight: 0, count: 0 };
    byKey[key].total += o.total;
    byKey[key].freight += o.freight;
    byKey[key].count += 1;
  }

  res.json(Object.values(byKey).sort((a, b) => a.period.localeCompare(b.period)));
});

reportsRouter.get('/by-payment', async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  const where = { status: 'delivered' };
  if (from) where.createdAt = { ...where.createdAt, gte: startOfDay(from) };
  if (to) where.createdAt = { ...where.createdAt, lte: endOfDay(to) };

  const list = await prisma.order.groupBy({
    by: ['paymentMethod'],
    where,
    _sum: { total: true },
    _count: true,
  });

  const labels = { money: 'Dinheiro', card: 'Cartão', pix: 'PIX' };
  res.json(list.map((i) => ({
    paymentMethod: i.paymentMethod,
    label: labels[i.paymentMethod] || i.paymentMethod,
    total: i._sum.total ?? 0,
    count: i._count,
  })));
});

reportsRouter.get('/by-zone', async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  const where = { status: 'delivered' };
  if (from) where.createdAt = { ...where.createdAt, gte: startOfDay(from) };
  if (to) where.createdAt = { ...where.createdAt, lte: endOfDay(to) };

  const list = await prisma.order.groupBy({
    by: ['city', 'balneario'],
    where,
    _count: true,
    _sum: { total: true },
  });

  const rows = list
    .filter((i) => i.city || i.balneario)
    .map((i) => ({
      city: i.city || '—',
      balneario: i.balneario || '—',
      deliveries: i._count,
      total: i._sum.total ?? 0,
    }))
    .sort((a, b) => b.deliveries - a.deliveries);

  res.json(rows);
});

reportsRouter.get('/by-delivery-user', async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  const where = { status: 'delivered', deliveryUserId: { not: null } };
  if (from) where.createdAt = { ...where.createdAt, gte: startOfDay(from) };
  if (to) where.createdAt = { ...where.createdAt, lte: endOfDay(to) };

  const list = await prisma.order.groupBy({
    by: ['deliveryUserId'],
    where,
    _count: true,
    _sum: { total: true, freight: true },
  });

  const userIds = [...new Set(list.map((i) => i.deliveryUserId).filter(Boolean))];
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true, phone: true },
      })
    : [];
  const userMap = Object.fromEntries(users.map((u) => [u.id, u]));

  res.json(
    list.map((i) => ({
      deliveryUserId: i.deliveryUserId,
      deliveryUserName: userMap[i.deliveryUserId]?.name || userMap[i.deliveryUserId]?.phone || '—',
      deliveries: i._count,
      total: i._sum.total ?? 0,
      freight: i._sum.freight ?? 0,
    })).sort((a, b) => b.deliveries - a.deliveries)
  );
});

/** Controle de custos: hoje só faturamento vs frete (sem custo de produto cadastrado) */
reportsRouter.get('/costs', async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  const where = { status: 'delivered' };
  if (from) where.createdAt = { ...where.createdAt, gte: startOfDay(from) };
  if (to) where.createdAt = { ...where.createdAt, lte: endOfDay(to) };

  const agg = await prisma.order.aggregate({
    where,
    _sum: { total: true, freight: true, subtotal: true },
    _count: true,
  });

  res.json({
    faturamento: agg._sum.total ?? 0,
    subtotal: agg._sum.subtotal ?? 0,
    totalFrete: agg._sum.freight ?? 0,
    pedidos: agg._count,
    observacao: 'Custos de produção não cadastrados no sistema. Inclua em Produtos/Combos para relatório completo.',
  });
});

/** Vendas por mesa / PDV: pedidos de mesa (tableId preenchido) entregues/fechados no período */
reportsRouter.get('/by-table', async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  const where = { status: 'delivered', tableId: { not: null } };
  if (from) where.createdAt = { ...where.createdAt, gte: startOfDay(from) };
  if (to) where.createdAt = { ...where.createdAt, lte: endOfDay(to) };

  const list = await prisma.order.groupBy({
    by: ['tableId'],
    where,
    _sum: { total: true },
    _count: true,
  });

  const tableIds = list.map((i) => i.tableId).filter(Boolean);
  const tables = tableIds.length
    ? await prisma.table.findMany({
        where: { id: { in: tableIds } },
        select: { id: true, name: true },
      })
    : [];
  const tableMap = Object.fromEntries(tables.map((t) => [t.id, t]));

  const rows = list
    .map((i) => ({
      tableId: i.tableId,
      tableName: tableMap[i.tableId]?.name || i.tableId,
      count: i._count,
      total: i._sum.total ?? 0,
    }))
    .sort((a, b) => (a.tableName || '').localeCompare(b.tableName || ''));

  res.json(rows);
});

/** Histórico de vendas (mesas): lista de pedidos de mesa fechados no período */
reportsRouter.get('/table-history', async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  const where = { status: 'delivered', tableId: { not: null } };
  if (from) where.createdAt = { ...where.createdAt, gte: startOfDay(from) };
  if (to) where.createdAt = { ...where.createdAt, lte: endOfDay(to) };

  const orders = await prisma.order.findMany({
    where,
    select: {
      id: true,
      tableId: true,
      total: true,
      paymentMethod: true,
      createdAt: true,
      table: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const labels = { money: 'Dinheiro', card: 'Cartão', pix: 'PIX' };
  res.json(
    orders.map((o) => ({
      id: o.id,
      tableId: o.tableId,
      tableName: o.table?.name || o.tableId || '—',
      total: o.total,
      paymentMethod: labels[o.paymentMethod] || o.paymentMethod,
      createdAt: o.createdAt,
    }))
  );
});
