'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createSnapshotVersionGuard } from '@/lib/queue-snapshot-guard';
import type { PublicQueueSnapshot } from '@/types/queue.types';

export function usePublicQueue(initial?: PublicQueueSnapshot | null) {
  const [queue, setQueue] = useState<PublicQueueSnapshot | null>(initial ?? null);
  const [connected, setConnected] = useState(false);
  const guardRef = useRef(createSnapshotVersionGuard());
  const sseOpenRef = useRef(false);

  const refresh = useCallback(async () => {
    const pollEpoch = guardRef.current.beginPoll();
    try {
      const res = await fetch('/api/v1/queue/public', { cache: 'no-store' });
      if (!res.ok) {
        if (!sseOpenRef.current) setConnected(false);
        return;
      }
      const data = (await res.json()) as PublicQueueSnapshot;
      if (!guardRef.current.canApplyPoll(pollEpoch)) {
        return;
      }
      setQueue(data);
      setConnected(true);
    } catch {
      if (!sseOpenRef.current) setConnected(false);
    }
  }, []);

  useEffect(() => {
    void refresh();

    const source = new EventSource('/api/queue/stream');
    source.onopen = () => {
      sseOpenRef.current = true;
      setConnected(true);
    };
    source.onerror = () => {
      sseOpenRef.current = false;
      setConnected(false);
    };
    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as PublicQueueSnapshot;
        guardRef.current.markSseReceived();
        sseOpenRef.current = true;
        setQueue(parsed);
        setConnected(true);
      } catch {
        // ignore malformed frames
      }
    };

    const poll = window.setInterval(() => {
      if (sseOpenRef.current && source.readyState === EventSource.OPEN) {
        return;
      }
      void refresh();
    }, 3000);

    return () => {
      sseOpenRef.current = false;
      source.close();
      window.clearInterval(poll);
    };
  }, [refresh]);

  return { queue, connected, refresh };
}
