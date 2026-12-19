'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, WS_URL, type LiveQueueState } from './client';

export function useRealtimeQueue(initialData: LiveQueueState | null = null) {
  const [data, setData] = useState<LiveQueueState | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasInitialDataRef = useRef(Boolean(initialData));

  const refresh = useCallback(() => {
    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    const req = (async () => {
      try {
        const state = await api.getQueue();
        setData(state);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load queue');
      } finally {
        setLoading(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = req;
    return req;
  }, []);

  const scheduleRefresh = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      refresh();
    }, 120);
  }, [refresh]);

  useEffect(() => {
    if (!hasInitialDataRef.current) {
      refresh();
    }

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
          if (isMounted) scheduleRefresh();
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

    // Periodic 30s fallback refresh keeps aging scores and ETAs fresh
    const interval = setInterval(refresh, 30000);

    return () => {
      isMounted = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      clearInterval(interval);
      wsRef.current?.close();
    };
  }, [refresh, scheduleRefresh]);

  return { data, loading, error, connected, refresh };
}
