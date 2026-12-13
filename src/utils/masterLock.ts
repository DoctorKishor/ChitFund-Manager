export type ClientGateStatus = 'checking' | 'live' | 'locked' | 'offline';

export interface StorageLike {
  clear(): void;
}

export interface CacheStorageLike {
  keys(): Promise<string[]>;
  delete(cacheName: string): Promise<boolean>;
}

export interface ServiceWorkerRegistrationLike {
  unregister(): Promise<boolean>;
}

export interface ServiceWorkerContainerLike {
  getRegistrations(): Promise<readonly ServiceWorkerRegistrationLike[]>;
}

export interface IDBDatabaseInfoLike {
  name?: string;
}

export interface IDBFactoryLike {
  databases?: () => Promise<IDBDatabaseInfoLike[]>;
  deleteDatabase(name: string): unknown;
}

export interface WipeEnvironment {
  localStorage?: StorageLike;
  sessionStorage?: StorageLike;
  caches?: CacheStorageLike;
  serviceWorker?: ServiceWorkerContainerLike;
  indexedDB?: IDBFactoryLike;
  signOutLocal?: () => Promise<unknown>;
}

const GATE_STATUS_PATH = '/__gate/status';
const DEFAULT_TIMEOUT_MS = 4000;

export async function fetchGateStatus(
  fetchImpl?: typeof fetch,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<'live' | 'locked' | 'offline'> {
  const fetcher = fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) {
    return 'offline';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetcher(GATE_STATUS_PATH, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (res.status === 403 || res.status === 404) {
      return 'locked';
    }

    if (res.status !== 200) {
      return 'offline';
    }

    let payload: unknown;
    try {
      payload = await res.json();
    } catch {
      return 'offline';
    }

    if (payload && typeof payload === 'object' && 'state' in payload) {
      const state = (payload as { state?: unknown }).state;
      if (state === 'live') return 'live';
      if (state === 'locked') return 'locked';
    }

    return 'offline';
  } catch {
    return 'offline';
  } finally {
    clearTimeout(timer);
  }
}

export async function wipeLocalAppData(env: WipeEnvironment = {}): Promise<void> {
  if (env.signOutLocal) {
    try {
      await env.signOutLocal();
    } catch {
      // Ignore auth sign-out errors during fail-closed wipe
    }
  }

  try {
    const storage = env.localStorage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    storage?.clear();
  } catch {
    // Ignore localStorage access errors
  }

  try {
    const storage = env.sessionStorage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined);
    storage?.clear();
  } catch {
    // Ignore sessionStorage access errors
  }

  try {
    const cacheStorage = env.caches ?? (typeof caches !== 'undefined' ? caches : undefined);
    if (cacheStorage) {
      const keys = await cacheStorage.keys();
      await Promise.all(keys.map((key) => cacheStorage.delete(key).catch(() => false)));
    }
  } catch {
    // Ignore CacheStorage errors
  }

  try {
    const sw = env.serviceWorker ?? (typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined);
    if (sw) {
      const registrations = await sw.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister().catch(() => false)));
    }
  } catch {
    // Ignore ServiceWorker unregistration errors
  }

  try {
    const idb = env.indexedDB ?? (typeof indexedDB !== 'undefined' ? indexedDB : undefined);
    if (idb && typeof idb.databases === 'function') {
      const dbs = await idb.databases();
      for (const db of dbs) {
        if (db?.name) {
          try {
            idb.deleteDatabase(db.name);
          } catch {
            // Ignore per-database deletion errors
          }
        }
      }
    }
  } catch {
    // Ignore IndexedDB errors
  }
}
