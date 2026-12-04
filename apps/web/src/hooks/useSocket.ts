import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getStoredTokens } from '../services/api-client';
import { LocationPoint } from '../services/mobiguard.api';

export interface SocketHandlers {
  onLocationUpdated?: (point: LocationPoint) => void;
  onDeviceOnline?: (payload: {
    deviceId: string;
    deviceCode: string;
    lastSeenAt: string;
  }) => void;
  onPermissionChanged?: (payload: {
    deviceId: string;
    foregroundPermissionGranted: boolean;
    backgroundPermissionGranted: boolean;
    gpsEnabled: boolean;
  }) => void;
  onRecoveryUpdated?: () => void;
}

export function useMobiGuardSocket(
  enabled: boolean,
  subscribedDeviceId: string | null,
  handlers: SocketHandlers,
): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const tokens = getStoredTokens();
    if (!tokens?.accessToken) {
      return;
    }

    const wsBase =
      (import.meta.env.VITE_WS_URL as string | undefined)?.replace(/\/$/, '') ||
      '';
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1');
    if (!wsBase && !isLocalHost) {
      setConnected(false);
      return;
    }

    const socket = io(`${wsBase}/ws`, {
      auth: { token: tokens.accessToken },
      transports: ['websocket'],
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('device.location.updated', (point: LocationPoint) => {
      handlersRef.current.onLocationUpdated?.(point);
    });
    socket.on('device.online', (payload) => {
      handlersRef.current.onDeviceOnline?.(payload);
    });
    socket.on('device.location.permission_changed', (payload) => {
      handlersRef.current.onPermissionChanged?.(payload);
    });
    socket.on('recovery.case.created', () => {
      handlersRef.current.onRecoveryUpdated?.();
    });
    socket.on('recovery.case.updated', () => {
      handlersRef.current.onRecoveryUpdated?.();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [enabled]);

  useEffect(() => {
    if (connected && subscribedDeviceId && socketRef.current) {
      socketRef.current.emit('device:subscribe', {
        deviceId: subscribedDeviceId,
      });
    }
  }, [connected, subscribedDeviceId]);

  return { connected };
}
