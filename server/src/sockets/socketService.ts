import { Server as HttpServer } from "http";
import { Server as SocketServer, Socket } from "socket.io";
import { env } from "../config/env.js";
import { verifyAccessToken } from "../middleware/auth.js";
import { User } from "../models/User.js";

let ioInstance: SocketServer | null = null;

function parseCookieHeader(header?: string): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k) result[k] = decodeURIComponent(v.join("="));
  }
  return result;
}

export function initSocketServer(httpServer: HttpServer): SocketServer {
  ioInstance = new SocketServer(httpServer, {
    cors: {
      origin: env.CLIENT_URL.split(",").map((s) => s.trim()),
      credentials: true
    }
  });

  ioInstance.use(async (socket: Socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token as string | undefined;
      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const token = authToken || cookies.accessToken;

      if (!token) {
        return next(new Error("Authentication required for Socket.IO connection"));
      }

      const decoded = verifyAccessToken(token);
      const user = await User.findOne({ _id: decoded.sub, isDeleted: false });
      if (!user || user.accountStatus !== "ACTIVE") {
        return next(new Error("User account inactive or not found"));
      }

      socket.data.userId = user._id.toString();
      socket.data.role = user.role;
      socket.data.assignedLocation = user.assignedLocation?.toString();
      next();
    } catch {
      next(new Error("Invalid Socket.IO authentication token"));
    }
  });

  ioInstance.on("connection", (socket: Socket) => {
    const { userId, role, assignedLocation } = socket.data;
    socket.join(`user:${userId}`);
    socket.join(`role:${role}`);

    if (role === "SECURITY_GUARD" && assignedLocation) {
      socket.join(`location:${assignedLocation}`);
    }

    socket.on("subscribe:location", (locationId: string) => {
      if (!locationId) return;
      if (role === "SECURITY_GUARD" && assignedLocation && locationId !== assignedLocation) {
        return; // Guards cannot subscribe to unassigned locations
      }
      socket.join(`location:${locationId}`);
    });

    socket.on("unsubscribe:location", (locationId: string) => {
      if (locationId) socket.leave(`location:${locationId}`);
    });
  });

  return ioInstance;
}

export function getSocketServer(): SocketServer | null {
  return ioInstance;
}

export function emitSlotUpdate(locationId: string, payload: Record<string, unknown>) {
  if (!ioInstance) return;
  ioInstance.to("role:ADMIN").emit("slot:updated", { locationId, ...payload });
  ioInstance.to(`location:${locationId}`).emit("slot:updated", { locationId, ...payload });
  ioInstance.to("role:USER").emit("slot:updated", { locationId, ...payload });
}

export function emitLocationEvent(locationId: string, event: string, payload: Record<string, unknown>) {
  if (!ioInstance) return;
  ioInstance.to("role:ADMIN").emit(event, { locationId, ...payload });
  ioInstance.to(`location:${locationId}`).emit(event, { locationId, ...payload });
}

export function emitUserEvent(userId: string, event: string, payload: Record<string, unknown>) {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

export function emitAdminEvent(event: string, payload: Record<string, unknown>) {
  if (!ioInstance) return;
  ioInstance.to("role:ADMIN").emit(event, payload);
}
