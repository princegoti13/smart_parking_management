import React, { createContext, useContext, useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./AuthContext";
import { getAccessToken } from "@/services/api";

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
}

const SocketContext = createContext<SocketContextValue>({ socket: null, connected: false });

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
        setConnected(false);
      }
      return;
    }

    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const token = getAccessToken();
    const s = io(socketUrl, {
      withCredentials: true,
      auth: token ? { token } : undefined,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000
    });

    s.on("connect", () => {
      setConnected(true);
      // Refresh database-backed state on reconnection
      queryClient.invalidateQueries();
    });

    s.on("disconnect", () => setConnected(false));

    const invalidateKeys = [
      "slots",
      "locations",
      "admin-dashboard",
      "guard-dashboard",
      "user-dashboard",
      "bookings",
      "sessions",
      "notifications",
      "incidents",
      "complaints",
      "messages"
    ];

    const events = [
      "slot:updated",
      "vehicle:entry",
      "vehicle:exit",
      "booking:created",
      "booking:cancelled",
      "payment:confirmed",
      "notification:new",
      "complaint:created",
      "incident:created",
      "message:new"
    ];

    for (const ev of events) {
      s.on(ev, () => {
        for (const k of invalidateKeys) {
          queryClient.invalidateQueries({ queryKey: [k] });
        }
      });
    }

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [user?._id]);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
