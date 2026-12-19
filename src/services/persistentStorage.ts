// 브라우저 재시작 이후에도 설정(API 키 등)과 무료 TTS 모델을 안전하게 유지하기 위한
// 다중 영구 저장소(IndexedDB + Cache API/localStorage + Cookie 보조 + navigator.storage.persist) 유틸리티

const SETTINGS_DB_NAME = 'delta_listening_studio_db';
const SETTINGS_DB_VERSION = 1;
const SETTINGS_STORE_NAME = 'settings';

const MODEL_CACHE_DB_NAME = 'delta_kokoro_model_cache_v1';
const MODEL_CACHE_DB_VERSION = 1;
const MODEL_CACHE_STORE_NAME = 'assets';

export interface StoredModelAsset {
  url: string;
  blob: Blob;
  contentType: string;
  size: number;
  savedAt: number;
}

export interface StoredModelAssetMeta {
  url: string;
  size: number;
  savedAt: number;
}

let persistPromise: Promise<boolean> | null = null;
let settingsDbPromise: Promise<IDBDatabase | null> | null = null;
let modelCacheDbPromise: Promise<IDBDatabase | null> | null = null;

export function isFileProtocolEnv(): boolean {
  try {
    return typeof window !== 'undefined' && window.location?.protocol === 'file:';
  } catch {
    return false;
  }
}

/**
 * 브라우저가 저장 공간 부족 시 IndexedDB / Cache API를 자동 삭제하지 않도록 영구 저장 권한을 요청합니다.
 */
export function requestPersistentStorage(): Promise<boolean> {
  if (persistPromise) return persistPromise;
  persistPromise = (async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
        return false;
      }
      const alreadyPersisted = navigator.storage.persisted
        ? await navigator.storage.persisted().catch(() => false)
        : false;
      if (alreadyPersisted) return true;
      return await navigator.storage.persist().catch(() => false);
    } catch {
      return false;
    }
  })();
  return persistPromise;
}

function openDb(
  name: string,
  version: number,
  storeName: string,
  keyPath?: string
): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(name, version);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(storeName)) {
            if (keyPath) {
              db.createObjectStore(storeName, { keyPath });
            } else {
              db.createObjectStore(storeName);
            }
          }
        } catch {
          // ignore upgrade errors
        }
      };
      req.onsuccess = () => resolve(req.result);
    } catch {
      resolve(null);
    }
  });
}

function getSettingsDb(): Promise<IDBDatabase | null> {
  if (!settingsDbPromise) {
    settingsDbPromise = openDb(
      SETTINGS_DB_NAME,
      SETTINGS_DB_VERSION,
      SETTINGS_STORE_NAME
    );
  }
  return settingsDbPromise;
}

function getModelCacheDb(): Promise<IDBDatabase | null> {
  if (!modelCacheDbPromise) {
    modelCacheDbPromise = openDb(
      MODEL_CACHE_DB_NAME,
      MODEL_CACHE_DB_VERSION,
      MODEL_CACHE_STORE_NAME,
      'url'
    );
  }
  return modelCacheDbPromise;
}

export async function idbGetSetting(key: string): Promise<string | null> {
  try {
    const db = await getSettingsDb();
    if (!db) return null;
    return await new Promise<string | null>((resolve) => {
      try {
        const tx = db.transaction(SETTINGS_STORE_NAME, 'readonly');
        const store = tx.objectStore(SETTINGS_STORE_NAME);
        const req = store.get(key);
        req.onerror = () => resolve(null);
        req.onsuccess = () =>
          resolve(typeof req.result === 'string' ? req.result : null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

export async function idbSetSetting(key: string, value: string): Promise<void> {
  try {
    const db = await getSettingsDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(SETTINGS_STORE_NAME, 'readwrite');
        const store = tx.objectStore(SETTINGS_STORE_NAME);
        const req = value ? store.put(value, key) : store.delete(key);
        req.onerror = () => resolve();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // ignore storage errors
  }
}

function canUseCookies(): boolean {
  try {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return false;
    }
    const proto = window.location?.protocol;
    return proto === 'http:' || proto === 'https:';
  } catch {
    return false;
  }
}

export function readCookieValue(name: string): string {
  if (!canUseCookies()) return '';
  try {
    const encodedName = encodeURIComponent(name) + '=';
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(encodedName)) {
        return decodeURIComponent(trimmed.slice(encodedName.length));
      }
    }
    return '';
  } catch {
    return '';
  }
}

export function writeCookieValue(
  name: string,
  value: string,
  maxAgeSec = 31536000
): void {
  if (!canUseCookies()) return;
  try {
    const isSecure = window.location?.protocol === 'https:';
    const secureFlag = isSecure ? '; Secure' : '';
    const encName = encodeURIComponent(name);
    if (!value) {
      document.cookie = `${encName}=; path=/; max-age=0; SameSite=Lax${secureFlag}`;
    } else {
      document.cookie = `${encName}=${encodeURIComponent(
        value
      )}; path=/; max-age=${maxAgeSec}; SameSite=Lax${secureFlag}`;
    }
  } catch {
    // ignore cookie errors
  }
}

export async function idbGetModelAsset(
  url: string
): Promise<StoredModelAsset | null> {
  try {
    const db = await getModelCacheDb();
    if (!db) return null;
    return await new Promise<StoredModelAsset | null>((resolve) => {
      try {
        const tx = db.transaction(MODEL_CACHE_STORE_NAME, 'readonly');
        const store = tx.objectStore(MODEL_CACHE_STORE_NAME);
        const req = store.get(url);
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          const val = req.result as StoredModelAsset | undefined;
          if (val && val.blob instanceof Blob && val.blob.size > 0) {
            resolve(val);
          } else {
            resolve(null);
          }
        };
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  }
}

export async function idbPutModelAsset(record: StoredModelAsset): Promise<void> {
  try {
    const db = await getModelCacheDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(MODEL_CACHE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(MODEL_CACHE_STORE_NAME);
        const req = store.put(record);
        req.onerror = () => resolve();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // ignore quota / storage errors
  }
}

export async function idbListModelAssetsMeta(): Promise<StoredModelAssetMeta[]> {
  try {
    const db = await getModelCacheDb();
    if (!db) return [];
    return await new Promise<StoredModelAssetMeta[]>((resolve) => {
      const items: StoredModelAssetMeta[] = [];
      try {
        const tx = db.transaction(MODEL_CACHE_STORE_NAME, 'readonly');
        const store = tx.objectStore(MODEL_CACHE_STORE_NAME);
        const req = store.openCursor();
        req.onerror = () => resolve(items);
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve(items);
            return;
          }
          const val = cursor.value as Partial<StoredModelAsset> | undefined;
          if (val && typeof val.url === 'string') {
            items.push({
              url: val.url,
              size: typeof val.size === 'number' ? val.size : val.blob?.size || 0,
              savedAt: typeof val.savedAt === 'number' ? val.savedAt : 0,
            });
          }
          cursor.continue();
        };
      } catch {
        resolve(items);
      }
    });
  } catch {
    return [];
  }
}

export async function idbClearModelAssets(): Promise<void> {
  try {
    const db = await getModelCacheDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(MODEL_CACHE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(MODEL_CACHE_STORE_NAME);
        const req = store.clear();
        req.onerror = () => resolve();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // ignore clear errors
  }
}
