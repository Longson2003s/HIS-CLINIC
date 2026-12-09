interface CacheEntry<T = unknown> {
  data: T;
  updatedAt: number;
}

const store = new Map<string, CacheEntry>();

export function getCached<T>(key: string, maxAgeMs?: number): T | undefined {
  const entry = store.get(key);
  if (!entry) return undefined;
  if (maxAgeMs !== undefined && Date.now() - entry.updatedAt > maxAgeMs) {
    return undefined;
  }
  return entry.data as T;
}

export function isCacheFresh(key: string, ttlMs: number): boolean {
  const entry = store.get(key);
  if (!entry) return false;
  return Date.now() - entry.updatedAt <= ttlMs;
}

export function setCached<T>(key: string, data: T): T {
  store.set(key, { data, updatedAt: Date.now() });
  return data;
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
}
