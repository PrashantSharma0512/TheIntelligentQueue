'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, WS_URL, type LiveQueueState } from './client';

export function useRealtimeQueue() {
  const [data, setData] = useState<LiveQueueState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const refresh = useCallback(async () => {
    try {
      const state = await api.getQueue();
      setData(state);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load queue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;

    function connect() {
      if (!isMounted) return;
      try {
        const ws = new WebSocket(WS_URL);
        wsRef.current = ws;

        ws.onopen = () => {
          if (isMounted) setConnected(true);
        };

        ws.onmessage = () => {
          if (isMounted) refresh();
        };

        ws.onclose = () => {
          if (isMounted) {
            setConnected(false);
            reconnectTimer = setTimeout(connect, 3000);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setConnected(false);
      }
    }

    connect();

    // Periodic 15s refresh keeps aging scores and ETAs fresh
    const interval = setInterval(refresh, 15000);

    return () => {
      isMounted = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(interval);
      wsRef.current?.close();
    };
  }, [refresh]);

  return { data, loading, error, connected, refresh };
}

