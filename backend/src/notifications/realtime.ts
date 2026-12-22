import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { getSession } from '../auth/session.js';
import { isAllowedOrigin } from '../auth/origin.js';

let io: Server | undefined;

export function startRealtime(server: HttpServer) {
  io = new Server(server, {
    allowRequest: (request, callback) => callback(null, isAllowedOrigin(request.headers.origin)),
  });
  io.on('connection', (socket) => {
    // Only the signed session cookie determines the personal room.
    const session = getSession(socket.request);
    if (session) {
      const room = `user:${session.userId}`;
      socket.join(room);
      const timer = setTimeout(() => { void socket.leave(room); }, Math.max(0, session.expiresAt - Date.now()));
      socket.once('disconnect', () => clearTimeout(timer));
    }
    const flightId = Number(socket.handshake.query.flightId);
    if (Number.isInteger(flightId) && flightId > 0 && flightId <= 2147483647) {
      socket.join(`flight:${flightId}`);
    }
  });
}

export function notifyFlightChanged(flightId: number) {
  io?.to(`flight:${flightId}`).emit('flight:changed', flightId);
}

export function notifyBookingChanged(userId: number | null) {
  if (userId !== null) io?.to(`user:${userId}`).emit('booking:changed');
}

export function notifyUser(userId: number) {
  // The actual notification is fetched through the authenticated REST API.
  io?.to(`user:${userId}`).emit('notification:changed');
}
