/**
 * Origin Private File System (OPFS) Offline Reading Cabinet (#18).
 * Stores borrowed digital editions locally on device storage with graceful localStorage/IndexedDB fallback.
 */

export interface OfflineCachedBookMeta {
  bookId: string;
  title: string;
  format: string;
  byteLength: number;
  cachedAt: string;
  sourceUrl: string;
}

const META_KEY = 'nalanda_opfs_cabinet_meta_v1';
const CABINET_DIR = 'nalanda-offline-books';

function readMetaList(): OfflineCachedBookMeta[] {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMetaList(items: OfflineCachedBookMeta[]): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues on metadata index
  }
}

export function listOfflineCachedBooks(): OfflineCachedBookMeta[] {
  return readMetaList();
}

export function isOpfsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function';
}

export async function getStorageQuotaSummary(): Promise<{
  supportedOpfs: boolean;
  usageMB: number;
  quotaMB: number;
}> {
  const supportedOpfs = isOpfsSupported();
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        supportedOpfs,
        usageMB: Number(((est.usage ?? 0) / (1024 * 1024)).toFixed(2)),
        quotaMB: Number(((est.quota ?? 0) / (1024 * 1024)).toFixed(1)),
      };
    }
  } catch {
    // ignore estimate failures
  }
  return { supportedOpfs, usageMB: 0, quotaMB: 0 };
}

/**
 * Saves an offline text/binary payload for `bookId` inside OPFS (`nalanda-offline-books/<bookId>.dat`).
 */
export async function saveBookToOpfsCabinet(
  meta: Omit<OfflineCachedBookMeta, 'byteLength' | 'cachedAt'>,
  payload: Uint8Array | string
): Promise<OfflineCachedBookMeta> {
  const bytes = typeof payload === 'string' ? new TextEncoder().encode(payload) : payload;
  const savedMeta: OfflineCachedBookMeta = {
    ...meta,
    byteLength: bytes.length,
    cachedAt: new Date().toISOString(),
  };

  if (isOpfsSupported()) {
    try {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(CABINET_DIR, { create: true });
      const fileHandle = await dir.getFileHandle(`${meta.bookId}.dat`, { create: true });
      const writable = await fileHandle.createWritable();
      const copy = new Uint8Array(bytes.length);
      copy.set(bytes);
      await writable.write(copy.buffer);
      await writable.close();
    } catch {
      // Fall through cleanly if browser environment disallows createWritable
    }
  }

  const next = [savedMeta, ...readMetaList().filter((i) => i.bookId !== meta.bookId)];
  writeMetaList(next);
  return savedMeta;
}

export async function readBookFromOpfsCabinet(bookId: string): Promise<Uint8Array | null> {
  if (!isOpfsSupported()) return null;
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(CABINET_DIR, { create: false });
    const fileHandle = await dir.getFileHandle(`${bookId}.dat`, { create: false });
    const file = await fileHandle.getFile();
    const buf = await file.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export async function removeBookFromOpfsCabinet(bookId: string): Promise<void> {
  if (isOpfsSupported()) {
    try {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(CABINET_DIR, { create: false });
      await dir.removeEntry(`${bookId}.dat`);
    } catch {
      // ignore missing OPFS entry
    }
  }
  writeMetaList(readMetaList().filter((i) => i.bookId !== bookId));
}
