export interface CacheStats {
  hits: number;
  misses: number;
  writes: number;
  evictions: number;
  size: number;
  maxEntries: number;
}

export interface CacheStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlMs: number): Promise<void>;
  del(key: string): Promise<void>;
  deleteByPrefix(prefix: string): Promise<void>;
  clear(): Promise<void>;
  getStats(): CacheStats;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

/**
 * Bounded LRU + TTL in-memory cache store suitable for single-instance modular monoliths,
 * paired cleanly with prefix invalidation for ACL-scoped read models.
 */
export class MemoryCacheStore implements CacheStore {
  private readonly store = new Map<string, CacheEntry>();
  private hits = 0;
  private misses = 0;
  private writes = 0;
  private evictions = 0;

  constructor(private readonly maxEntries = 1000) {}

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }

    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      this.misses += 1;
      return null;
    }

    // Refresh insertion order for LRU eviction behavior
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    if (ttlMs <= 0) {
      return;
    }

    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const now = Date.now();
      for (const [k, existing] of this.store.entries()) {
        if (now >= existing.expiresAt) {
          this.store.delete(k);
        }
      }
      if (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey !== undefined) {
          this.store.delete(oldestKey);
          this.evictions += 1;
        }
      }
    }

    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
    this.writes += 1;
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  async clear(): Promise<void> {
    this.store.clear();
  }

  getStats(): CacheStats {
    return {
      hits: this.hits,
      misses: this.misses,
      writes: this.writes,
      evictions: this.evictions,
      size: this.store.size,
      maxEntries: this.maxEntries,
    };
  }
}

export const NOOP_CACHE_STORE: CacheStore = {
  get: async () => null,
  set: async () => {},
  del: async () => {},
  deleteByPrefix: async () => {},
  clear: async () => {},
  getStats: () => ({ hits: 0, misses: 0, writes: 0, evictions: 0, size: 0, maxEntries: 0 }),
};

export function createDefaultCacheStore(): CacheStore {
  return new MemoryCacheStore(1000);
}

export function workspacePagesCacheKey(workspaceId: string, userId: string): string {
  return `ws-pages:${workspaceId}:${userId}`;
}

export function workspacePagesCachePrefix(workspaceId: string): string {
  return `ws-pages:${workspaceId}:`;
}
