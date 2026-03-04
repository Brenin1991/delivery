import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { prisma } from './db.js';

export function setupSocket(io) {
  io.on('connection', (socket) => {
    const token = socket.handshake.auth?.token;
    let userId = null;
    let role = null;

    if (token) {
      try {
        const payload = jwt.verify(token, config.jwtSecret);
        userId = payload.userId;
        role = payload.role;
      } catch {}
    }

    socket.on('join:kitchen', () => {
      if (role === 'kitchen' || role === 'admin' || role === 'attendant') {
        socket.join('kitchen');
      }
    });

    socket.on('join:admin', () => {
      if (role === 'admin' || role === 'attendant') {
        socket.join('admin');
      }
    });

    socket.on('join:delivery', () => {
      if (role === 'delivery' || role === 'admin') {
        socket.join('delivery');
      }
    });

    socket.on('join:tables', () => {
      if (role === 'admin' || role === 'attendant' || role === 'kitchen') {
        socket.join('tables');
      }
    });

    socket.on('order:track', (orderId) => {
      socket.join(`order:${orderId}`);
    });
  });
}

export function emitNewOrder(io, order) {
  io.to('admin').to('kitchen').emit('order:new', order);
}

export function emitOrderUpdate(io, order) {
  io.to('admin').to('kitchen').to('delivery').emit('order:updated', order);
  io.to(`order:${order.id}`).emit('order:status', order);
}

export function emitTableOrderUpdate(io, order) {
  io.to('admin').to('kitchen').emit('table:order_updated', order);
  if (order?.tableId) io.to('tables').emit('table:order_updated', order);
}

export function emitTableClosed(io, tableId, order) {
  io.to('admin').to('kitchen').emit('table:closed', { tableId, order });
  io.to('tables').emit('table:closed', { tableId, order });
}
