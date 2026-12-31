import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { io } from 'socket.io-client';
import { useCurrentUser } from '../auth/useAuth';
import { NOTIFICATIONS_QUERY_KEY } from '../collaboration/useCollaboration';
import type { SocketClientLike } from './realtime.types';

export interface SocketContextValue {
  socket: SocketClientLike | null;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  isConnected: false,
});

interface SocketProviderProps {
  children: ReactNode;
  socketOverride?: SocketClientLike | null;
}

/**
 * Maintains an authenticated Socket.IO connection tied to the current session cookie
 * and invalidates notification counts automatically on incoming server pushes.
 */
export function SocketProvider({ children, socketOverride }: SocketProviderProps) {
  const { data: currentUser } = useCurrentUser();
  const queryClient = useQueryClient();
  const [socket, setSocket] = useState<SocketClientLike | null>(socketOverride ?? null);
  const [isConnected, setIsConnected] = useState<boolean>(socketOverride?.connected ?? false);

  useEffect(() => {
    if (socketOverride !== undefined) {
      setSocket(socketOverride);
      setIsConnected(Boolean(socketOverride?.connected));

      if (!socketOverride) return;

      const handleConnect = () => setIsConnected(true);
      const handleDisconnect = () => setIsConnected(false);
      const handleNotificationNew = () => {
        void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      };

      socketOverride.on('connect', handleConnect);
      socketOverride.on('disconnect', handleDisconnect);
      socketOverride.on('notification:new', handleNotificationNew);

      return () => {
        socketOverride.off('connect', handleConnect);
        socketOverride.off('disconnect', handleDisconnect);
        socketOverride.off('notification:new', handleNotificationNew);
      };
    }

    if (!currentUser?.id) {
      setSocket(null);
      setIsConnected(false);
      return;
    }

    const client = io({
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
    }) as unknown as SocketClientLike;

    const handleConnect = () => setIsConnected(true);
    const handleDisconnect = () => setIsConnected(false);
    const handleNotificationNew = () => {
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    };

    client.on('connect', handleConnect);
    client.on('disconnect', handleDisconnect);
    client.on('notification:new', handleNotificationNew);

    setSocket(client);
    setIsConnected(client.connected);

    return () => {
      client.off('connect', handleConnect);
      client.off('disconnect', handleDisconnect);
      client.off('notification:new', handleNotificationNew);
      client.disconnect();
      setSocket(null);
      setIsConnected(false);
    };
  }, [currentUser?.id, queryClient, socketOverride]);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket(): SocketContextValue {
  return useContext(SocketContext);
}
