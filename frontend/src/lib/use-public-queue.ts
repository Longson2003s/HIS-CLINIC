'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PublicQueueSnapshot } from '@/types/queue.types';

export function usePublicQueue(initial?: PublicQueueSnapshot | null) {
  const [queue, setQueue] = useState<PublicQueueSnapshot | null>(initial ?? null);
  const [connected, setConnected] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/queue/public', { cache: 'no-store' });
      if (!res.ok) {
        setConnected(false);
        return;
      }
      const data = (await res.json()) as PublicQueueSnapshot;
      setQueue(data);
      setConnected(true);
    } catch {
      setConnected(false);
    }
  }, []);

  useEffect(() => {
    void refresh();

    const source = new EventSource('/api/queue/stream');
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (event) => {
      try {
        setQueue(JSON.parse(event.data) as PublicQueueSnapshot);
        setConnected(true);
      } catch {
        // ignore malformed frames
      }
    };

    const poll = window.setInterval(() => {
      void refresh();
    }, 3000);

    return () => {
      source.close();
      window.clearInterval(poll);
    };
  }, [refresh]);

  return { queue, connected, refresh };
}
