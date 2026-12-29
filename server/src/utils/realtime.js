import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { userFromToken } from '../middleware/auth.js';

let io = null;

export function initRealtime(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.clientUrls, credentials: true } });
  io.use(async (socket, next) => {
    try {
      const user = await userFromToken(socket.handshake.auth?.token);
      if (!user) return next(new Error('unauthorized'));
      socket.data.user = user;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });
  io.on('connection', (socket) => {
    const u = socket.data.user;
    socket.join('all');
    socket.join(`user:${u._id}`);
    socket.join(`role:${u.role}`);
  });
  return io;
}

/**
 * Tell connected clients that a data area changed. Clients re-fetch through the
 * normal (permission-checked) API, so no private data is pushed over the socket.
 */
export function emitChange(...topics) {
  io?.to('all').emit('data:changed', { topics, at: Date.now() });
}

export function emitToUser(userId, event, payload) {
  io?.to(`user:${userId}`).emit(event, payload);
}
