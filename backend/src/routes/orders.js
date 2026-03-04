import { Router } from 'express';
import crypto from 'crypto';
import { prisma } from '../db.js';
import { authMiddleware, requireRole, optionalAuth } from '../middleware/auth.js';
import { emitNewOrder, emitOrderUpdate, emitTableOrderUpdate, emitTableClosed } from '../socket.js';

export const ordersRouter = Router();

function getOrderInclude() {
  return {
    items: {
      include: {
        product: { select: { name: true } },
        combo: {
          include: {
            items: { include: { product: { select: { name: true } } } }
          }
        }
      }
    },
    customer: { select: { id: true, phone: true, name: true } },
    deliveryUser: { select: { id: true, phone: true, name: true } },
    table: { select: { id: true, name: true } },
  };
}

ordersRouter.post('/', optionalAuth, async (req, res) => {
  const {
    customerPhone,
    customerName,
    paymentMethod,
    address,
    complement,
    city,
    neighborhood,
    balneario,
    deliveryZoneId,
    latitude,
    longitude,
    notes,
    items: itemsPayload,
    freight,
    tableId,
  } = req.body;

  const isTableOrder = !!tableId;

  if (isTableOrder) {
    if (!itemsPayload?.length) return res.status(400).json({ error: 'Itens obrigatórios' });
    const table = await prisma.table.findUnique({ where: { id: tableId } });
    if (!table) return res.status(400).json({ error: 'Mesa não encontrada' });
    // Permite múltiplos pedidos abertos na mesma mesa (ex.: nova rodada); no PDV fecha todos juntos.
  } else {
    if (!customerPhone || !paymentMethod || !address || !itemsPayload?.length) {
      return res.status(400).json({ error: 'Telefone, forma de pagamento, endereço e itens obrigatórios' });
    }
  }

  let cityName = city || null;
  let balnearioName = balneario || null;
  let freightValue = Number(freight) || 0;
  let zone = null;

  if (!isTableOrder && deliveryZoneId) {
    zone = await prisma.balneario.findUnique({
      where: { id: String(deliveryZoneId) },
      include: { city: { select: { name: true } } }
    });
    if (!zone) return res.status(400).json({ error: 'Área de entrega inválida' });
    cityName = zone.city?.name ?? null;
    balnearioName = zone.name;
    freightValue = zone.freight;
  }

  const normalizedPhone = isTableOrder ? '' : String(customerPhone).replace(/\D/g, '');
  let customerId = req.userId || null;
  if (!isTableOrder && !customerId) {
    const existing = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
    if (existing && existing.role === 'customer') customerId = existing.id;
  }

  let subtotal = 0;
  const orderItems = itemsPayload.map((item) => {
    const total = item.quantity * item.unitPrice;
    subtotal += total;
    return {
      productId: item.productId || null,
      comboId: item.comboId || null,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total,
      sizeId: item.sizeId || null,
      sizeName: item.sizeName || null,
      flavors: item.flavors ? JSON.stringify(item.flavors) : null,
      comboCustomization: item.comboCustomization ? JSON.stringify(item.comboCustomization) : null
    };
  });

  const total = subtotal + (isTableOrder ? 0 : freightValue);

  const table = isTableOrder ? await prisma.table.findUnique({ where: { id: tableId } }) : null;
  const orderData = isTableOrder
    ? {
        customerId: null,
        customerPhone: '',
        customerName: table?.name || `Mesa ${tableId}`,
        tableId,
        status: 'pending',
        paymentMethod: paymentMethod || 'money',
        subtotal,
        freight: 0,
        total,
        address: 'Consumo no local',
        complement: null,
        city: null,
        neighborhood: null,
        balneario: null,
        latitude: null,
        longitude: null,
        notes: notes || null,
        items: { create: orderItems },
      }
    : {
        customerId,
        customerPhone: normalizedPhone,
        customerName: customerName || null,
        status: 'pending',
        paymentMethod,
        subtotal,
        freight: freightValue,
        total,
        address,
        complement: complement || null,
        city: cityName,
        neighborhood: neighborhood || null,
        balneario: balnearioName,
        latitude: latitude != null ? Number(latitude) : null,
        longitude: longitude != null ? Number(longitude) : null,
        notes: notes || null,
        items: { create: orderItems },
      };

  const order = await prisma.order.create({
    data: orderData,
    include: getOrderInclude()
  });

  if (!isTableOrder && customerId) {
    await prisma.user.update({
      where: { id: customerId },
      data: {
        lastAddress: address,
        lastComplement: complement || null,
        lastPaymentMethod: paymentMethod,
        ...(zone && {
          lastCityId: zone.cityId,
          lastDeliveryZoneId: deliveryZoneId,
        }),
      },
    });
  }

  const io = req.app.get('io');
  if (isTableOrder && io) {
    emitTableOrderUpdate(io, order);
    emitNewOrder(io, order);
  } else if (io) {
    emitNewOrder(io, order);
  }

  res.status(201).json(order);
});

ordersRouter.get('/my', authMiddleware, async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { customerId: req.userId },
    include: getOrderInclude(),
    orderBy: { createdAt: 'desc' }
  });
  res.json(orders);
});

ordersRouter.get('/track/:id', async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: getOrderInclude()
  });
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado' });
  res.json(order);
});

/** Pedidos em aberto da mesa (para garçom/admin). Retorna array; no PDV fecha todos juntos. */
ordersRouter.get('/by-table/:tableId', authMiddleware, requireRole('admin', 'attendant', 'kitchen'), async (req, res) => {
  const orders = await prisma.order.findMany({
    where: {
      tableId: req.params.tableId,
      status: { notIn: ['delivered', 'cancelled'] },
    },
    include: getOrderInclude(),
    orderBy: { createdAt: 'asc' },
  });
  res.json(orders);
});

/** Lista todos os pedidos (delivery + mesa) para admin/attendant */
ordersRouter.get('/admin', authMiddleware, requireRole('admin', 'attendant', 'kitchen', 'delivery'), async (req, res) => {
  const { status } = req.query;
  const where = status ? { status } : {};
  const orders = await prisma.order.findMany({
    where,
    include: getOrderInclude(),
    orderBy: { createdAt: 'desc' }
  });
  res.json(orders);
});

ordersRouter.get('/kitchen', authMiddleware, requireRole('admin', 'attendant', 'kitchen'), async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { status: { in: ['confirmed', 'preparing'] } },
    include: getOrderInclude(),
    orderBy: { createdAt: 'asc' }
  });
  res.json(orders);
});

/** Lista pedidos para entregador — apenas pedidos de delivery (exclui pedidos de mesa) */
ordersRouter.get('/delivery', authMiddleware, requireRole('admin', 'attendant', 'delivery'), async (req, res) => {
  const where = {
    tableId: null,
    status: { in: ['ready', 'out_for_delivery'] }
  };
  if (req.userRole === 'delivery') {
    if (!req.userId) return res.status(403).json({ error: 'Usuário não identificado' });
    where.deliveryUserId = req.userId;
  }
  const orders = await prisma.order.findMany({
    where,
    include: getOrderInclude(),
    orderBy: { createdAt: 'asc' }
  });
  res.json(orders);
});

/** Adicionar itens a um pedido de mesa (permitido até fechar a conta: pending, confirmed, preparing) */
ordersRouter.patch('/:id/items', authMiddleware, requireRole('admin', 'attendant', 'kitchen'), async (req, res) => {
  const orderId = req.params.id;
  const { items: itemsPayload } = req.body;
  if (!itemsPayload?.length) return res.status(400).json({ error: 'Itens obrigatórios' });

  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true, table: true },
  });
  if (!existing) return res.status(404).json({ error: 'Pedido não encontrado' });
  if (!existing.tableId) return res.status(400).json({ error: 'Só é possível adicionar itens a pedidos de mesa' });
  const canAddItems = ['pending', 'confirmed', 'preparing'].includes(existing.status);
  if (!canAddItems) {
    return res.status(400).json({ error: 'Conta já fechada. Não é possível adicionar itens.' });
  }

  let addSubtotal = 0;
  const newItems = itemsPayload.map((item) => {
    const total = item.quantity * item.unitPrice;
    addSubtotal += total;
    return {
      orderId,
      productId: item.productId || null,
      comboId: item.comboId || null,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total,
      sizeId: item.sizeId || null,
      sizeName: item.sizeName || null,
      flavors: item.flavors ? JSON.stringify(item.flavors) : null,
      comboCustomization: item.comboCustomization ? JSON.stringify(item.comboCustomization) : null,
    };
  });

  await prisma.orderItem.createMany({ data: newItems });
  const newSubtotal = existing.subtotal + addSubtotal;
  const newTotal = newSubtotal + (existing.freight || 0);
  const order = await prisma.order.update({
    where: { id: orderId },
    data: { subtotal: newSubtotal, total: newTotal },
    include: getOrderInclude(),
  });
  const io = req.app.get('io');
  if (io) {
    emitTableOrderUpdate(io, order);
    emitOrderUpdate(io, order);
  }
  res.json(order);
});

/** Fechar toda a conta da mesa (todos os pedidos abertos). Retorna objeto combinado para recibo. */
ordersRouter.post('/close-table-all', authMiddleware, requireRole('admin', 'attendant'), async (req, res) => {
  const { tableId, paymentMethod } = req.body || {};
  if (!tableId) return res.status(400).json({ error: 'tableId obrigatório' });
  const openOrders = await prisma.order.findMany({
    where: { tableId, status: { notIn: ['delivered', 'cancelled'] } },
    include: getOrderInclude(),
    orderBy: { createdAt: 'asc' },
  });
  if (openOrders.length === 0) return res.status(400).json({ error: 'Nenhum pedido em aberto nesta mesa' });
  const validPayment = ['money', 'card', 'pix'].includes(paymentMethod) ? paymentMethod : openOrders[0].paymentMethod;
  const io = req.app.get('io');
  const closedOrders = [];
  for (const ord of openOrders) {
    const updated = await prisma.order.update({
      where: { id: ord.id },
      data: { status: 'delivered', paymentMethod: validPayment },
      include: getOrderInclude(),
    });
    closedOrders.push(updated);
    if (io) {
      emitTableClosed(io, updated.tableId, updated);
      emitOrderUpdate(io, updated);
    }
  }
  const table = closedOrders[0]?.table;
  const allItems = closedOrders.flatMap((o) => (o.items || []).map((i) => ({ ...i, orderId: o.id })));
  const total = closedOrders.reduce((s, o) => s + Number(o.total || 0), 0);
  const combined = {
    id: closedOrders[0]?.id,
    tableId,
    table,
    customerName: table?.name || `Mesa ${tableId}`,
    items: allItems,
    total,
    subtotal: total,
    freight: 0,
    status: 'delivered',
    paymentMethod: validPayment,
    _combined: true,
    _orderIds: closedOrders.map((o) => o.id),
  };
  res.json(combined);
});

/** Fechar conta de um pedido de mesa (marca como entregue). */
ordersRouter.post('/:id/close-table', authMiddleware, requireRole('admin', 'attendant'), async (req, res) => {
  const orderId = req.params.id;
  const { paymentMethod } = req.body || {};
  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    include: getOrderInclude(),
  });
  if (!existing) return res.status(404).json({ error: 'Pedido não encontrado' });
  if (!existing.tableId) return res.status(400).json({ error: 'Não é um pedido de mesa' });
  if (existing.status === 'delivered' || existing.status === 'cancelled') {
    return res.status(400).json({ error: 'Pedido já está fechado' });
  }

  const validPayment = ['money', 'card', 'pix'].includes(paymentMethod) ? paymentMethod : existing.paymentMethod;
  const order = await prisma.order.update({
    where: { id: orderId },
    data: { status: 'delivered', paymentMethod: validPayment },
    include: getOrderInclude(),
  });
  const io = req.app.get('io');
  if (io) {
    emitTableClosed(io, order.tableId, order);
    emitOrderUpdate(io, order);
  }
  res.json(order);
});

/** Marcar comanda impressa (pedido de mesa): atualiza quantos itens já foram enviados à cozinha */
ordersRouter.patch('/:id/comanda-printed', authMiddleware, requireRole('admin', 'attendant', 'kitchen'), async (req, res) => {
  const orderId = req.params.id;
  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!existing) return res.status(404).json({ error: 'Pedido não encontrado' });
  if (!existing.tableId) return res.status(400).json({ error: 'Não é um pedido de mesa' });
  const count = existing.items?.length ?? 0;
  const order = await prisma.order.update({
    where: { id: orderId },
    data: { comandaPrintedItemsCount: count },
    include: getOrderInclude(),
  });
  const io = req.app.get('io');
  if (io) emitTableOrderUpdate(io, order);
  res.json(order);
});

ordersRouter.patch('/:id/status', authMiddleware, requireRole('admin', 'attendant', 'kitchen', 'delivery'), async (req, res) => {
  const { status } = req.body;
  const allowed = ['pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'served', 'delivered', 'cancelled'];
  if (!status || !allowed.includes(status)) {
    return res.status(400).json({ error: 'Status inválido' });
  }
  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { status },
    include: getOrderInclude()
  });
  const io = req.app.get('io');
  if (io) {
    emitOrderUpdate(io, order);
    if (order.tableId) emitTableOrderUpdate(io, order);
  }
  res.json(order);
});

ordersRouter.patch('/:id/assign-delivery', authMiddleware, requireRole('admin', 'attendant'), async (req, res) => {
  const { deliveryUserId } = req.body;
  if (!deliveryUserId) return res.status(400).json({ error: 'Entregador obrigatório' });
  const deliveryToken = crypto.randomBytes(24).toString('hex');
  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { deliveryUserId, deliveryToken, status: 'ready' },
    include: getOrderInclude()
  });
  const io = req.app.get('io');
  if (io) emitOrderUpdate(io, order);
  res.json({ ...order, deliveryToken });
});

/** Link entregador: visualizar pedido por token (sem login) */
ordersRouter.get('/delivery-view/:orderId', async (req, res) => {
  const { orderId } = req.params;
  const { token } = req.query;
  if (!token) return res.status(400).json({ error: 'Token obrigatório' });
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: getOrderInclude()
  });
  if (!order || order.deliveryToken !== token || !order.deliveryUserId) {
    return res.status(404).json({ error: 'Link inválido ou expirado' });
  }
  res.json({
    id: order.id,
    status: order.status,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    address: order.address,
    complement: order.complement,
    city: order.city,
    balneario: order.balneario,
    notes: order.notes,
    latitude: order.latitude,
    longitude: order.longitude,
    items: order.items,
    paymentMethod: order.paymentMethod,
  });
});

/** Link entregador: iniciar entrega (marca como "saiu para entrega") */
ordersRouter.patch('/delivery-view/:orderId/start', async (req, res) => {
  const { orderId } = req.params;
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Token obrigatório' });
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: getOrderInclude()
  });
  if (!order || order.deliveryToken !== token || !order.deliveryUserId) {
    return res.status(404).json({ error: 'Link inválido ou expirado' });
  }
  if (order.status === 'delivered') {
    return res.json(order);
  }
  if (order.status !== 'ready' && order.status !== 'out_for_delivery') {
    return res.status(400).json({ error: 'Pedido ainda não está pronto para entrega' });
  }
  const updated = await prisma.order.update({
    where: { id: orderId },
    data: { status: 'out_for_delivery' },
    include: getOrderInclude()
  });
  const io = req.app.get('io');
  if (io) emitOrderUpdate(io, updated);
  res.json(updated);
});

/** Link entregador: marcar entrega como concluída */
ordersRouter.patch('/delivery-view/:orderId/complete', async (req, res) => {
  const { orderId } = req.params;
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Token obrigatório' });
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: getOrderInclude()
  });
  if (!order || order.deliveryToken !== token || !order.deliveryUserId) {
    return res.status(404).json({ error: 'Link inválido ou expirado' });
  }
  if (order.status === 'delivered') {
    return res.json(order);
  }
  const updated = await prisma.order.update({
    where: { id: orderId },
    data: { status: 'delivered' },
    include: getOrderInclude()
  });
  const io = req.app.get('io');
  if (io) emitOrderUpdate(io, updated);
  res.json(updated);
});

ordersRouter.get('/:id', authMiddleware, requireRole('admin', 'attendant', 'kitchen', 'delivery'), async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: getOrderInclude()
  });
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado' });
  res.json(order);
});
