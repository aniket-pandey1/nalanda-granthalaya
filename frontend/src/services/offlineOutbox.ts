export type OfflineQueueKind = 'stocktake_scan' | 'kiosk_checkout';

export interface OfflineQueuedAction {
  id: string;
  kind: OfflineQueueKind;
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

const DB_NAME = 'nalanda_offline_outbox';
const STORE_NAME = 'actions';
const LS_FALLBACK_KEY = 'nalanda_offline_outbox_v1';

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLs(): OfflineQueuedAction[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueuedAction[]) : [];
  } catch {
    return [];
  }
}

function writeLs(items: OfflineQueuedAction[]) {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export async function listQueuedOfflineActions(): Promise<OfflineQueuedAction[]> {
  const idb = await openIdb();
  if (!idb) return readLs();
  return new Promise((resolve) => {
    const tx = idb.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as OfflineQueuedAction[]) ?? []);
    req.onerror = () => resolve(readLs());
  });
}

export async function enqueueOfflineAction(
  kind: OfflineQueueKind,
  payload: Record<string, unknown>
): Promise<OfflineQueuedAction> {
  const item: OfflineQueuedAction = {
    id: `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  const idb = await openIdb();
  if (!idb) {
    const next = [...readLs(), item];
    writeLs(next);
    return item;
  }
  return new Promise((resolve) => {
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve(item);
    tx.onerror = () => {
      writeLs([...readLs(), item]);
      resolve(item);
    };
  });
}

export async function removeQueuedOfflineAction(id: string): Promise<void> {
  const idb = await openIdb();
  if (!idb) {
    writeLs(readLs().filter((x) => x.id !== id));
    return;
  }
  return new Promise((resolve) => {
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function updateQueuedOfflineAction(item: OfflineQueuedAction): Promise<void> {
  const idb = await openIdb();
  if (!idb) {
    writeLs(readLs().map((x) => (x.id === item.id ? item : x)));
    return;
  }
  return new Promise((resolve) => {
    const tx = idb.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
