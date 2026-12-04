import { useEffect, useRef, useState } from 'react';
import {
  getApiBaseUrl,
  getStoredTokens,
  refreshSessionTokens,
} from '../services/api-client';
import { LocationPoint } from '../services/mobiguard.api';

export type LocationStreamState = 'idle' | 'connecting' | 'live' | 'reconnecting';

export function useLocationStream(
  deviceId: string | null,
  enabled: boolean,
  handlers: {
    onSnapshot?: (location: LocationPoint | null) => void;
    onLocation?: (location: LocationPoint) => void;
  },
): {
  streamState: LocationStreamState;
  lastEventAt: string | null;
} {
  const [streamState, setStreamState] = useState<LocationStreamState>('idle');
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!enabled || !deviceId) {
      setStreamState('idle');
      return;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    let reconnectTimer: number | undefined;

    const dispatchSseBlock = (block: string) => {
      const lines = block.split(/\r?\n/);
      let eventName = 'message';
      const dataLines: string[] = [];

      for (const line of lines) {
        if (!line || line.startsWith(':')) continue;
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length === 0) return;
      try {
        const parsed = JSON.parse(dataLines.join('\n')) as unknown;
        setLastEventAt(new Date().toISOString());
        if (eventName === 'snapshot') {
          const snap = parsed as { location?: LocationPoint | null };
          handlersRef.current.onSnapshot?.(snap.location ?? null);
        } else if (eventName === 'location' && parsed) {
          handlersRef.current.onLocation?.(parsed as LocationPoint);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    const connectLoop = async (delayMs = 0) => {
      if (cancelled) return;
      if (delayMs > 0) {
        await new Promise<void>((res) => {
          reconnectTimer = window.setTimeout(res, delayMs);
        });
      }
      if (cancelled) return;

      let tokens = getStoredTokens();
      if (!tokens?.accessToken) {
        setStreamState('idle');
        return;
      }

      setStreamState((prev) => (prev === 'live' ? 'reconnecting' : 'connecting'));
      activeController = new AbortController();

      try {
        let response = await fetch(
          `${getApiBaseUrl()}/devices/${deviceId}/locations/stream`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${tokens.accessToken}`,
              Accept: 'text/event-stream',
            },
            signal: activeController.signal,
          },
        );

        if (response.status === 401 && tokens.refreshToken && !cancelled) {
          const refreshed = await refreshSessionTokens();
          if (refreshed?.accessToken) {
            tokens = refreshed;
            response = await fetch(
              `${getApiBaseUrl()}/devices/${deviceId}/locations/stream`,
              {
                method: 'GET',
                headers: {
                  Authorization: `Bearer ${tokens.accessToken}`,
                  Accept: 'text/event-stream',
                },
                signal: activeController.signal,
              },
            );
          }
        }

        if (!response.ok || !response.body) {
          if (!cancelled) {
            setStreamState('reconnecting');
            void connectLoop(2500);
          }
          return;
        }

        setStreamState('live');
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            if (frame.trim().length > 0) {
              dispatchSseBlock(frame);
            }
          }
        }

        if (!cancelled) {
          void connectLoop(350);
        }
      } catch {
        if (!cancelled) {
          setStreamState('reconnecting');
          void connectLoop(2500);
        }
      }
    };

    void connectLoop(0);

    return () => {
      cancelled = true;
      if (reconnectTimer !== undefined) {
        window.clearTimeout(reconnectTimer);
      }
      activeController?.abort();
      setStreamState('idle');
    };
  }, [deviceId, enabled]);

  return { streamState, lastEventAt };
}
