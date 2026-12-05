import type {
  ArtworkSlotKey,
  HomepageConfig,
  NormalizedCatalogue,
  StoredArtworkAsset,
} from '../types/catalogue';

const DB_NAME = 'deenflix_studio_db';
const DB_VERSION = 1;
const STORE_DRAFTS = 'drafts';
const STORE_ARTWORK = 'artwork';

export const MAX_ARTWORK_BYTES = 5 * 1024 * 1024; // 5 MB proposed default
export const ALLOWED_ARTWORK_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface StudioDraftSnapshot {
  id: 'active';
  catalogue: NormalizedCatalogue;
  homepage: HomepageConfig;
  savedAt: string;
}

function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ARTWORK)) {
        db.createObjectStore(STORE_ARTWORK, { keyPath: 'assetId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function saveStudioDraft(
  catalogue: NormalizedCatalogue,
  homepage: HomepageConfig
): Promise<string> {
  const db = await openStudioDb();
  const savedAt = new Date().toISOString();
  const snapshot: StudioDraftSnapshot = {
    id: 'active',
    catalogue,
    homepage,
    savedAt,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    tx.objectStore(STORE_DRAFTS).put(snapshot);
    tx.oncomplete = () => {
      db.close();
      resolve(savedAt);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save Studio draft to IndexedDB.'));
    };
  });
}

export async function loadStudioDraft(): Promise<StudioDraftSnapshot | null> {
  try {
    const db = await openStudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DRAFTS, 'readonly');
      const req = tx.objectStore(STORE_DRAFTS).get('active');
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StudioDraftSnapshot | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to load Studio draft.'));
      };
    });
  } catch {
    return null;
  }
}

export async function clearStudioDraft(): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DRAFTS, 'readwrite');
    tx.objectStore(STORE_DRAFTS).delete('active');
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function saveArtworkAsset(asset: StoredArtworkAsset): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ARTWORK, 'readwrite');
    tx.objectStore(STORE_ARTWORK).put(asset);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to store artwork blob in IndexedDB.'));
    };
  });
}

export async function getArtworkAsset(assetId: string): Promise<StoredArtworkAsset | null> {
  try {
    const db = await openStudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ARTWORK, 'readonly');
      const req = tx.objectStore(STORE_ARTWORK).get(assetId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredArtworkAsset | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function getAllArtworkAssets(): Promise<StoredArtworkAsset[]> {
  try {
    const db = await openStudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ARTWORK, 'readonly');
      const req = tx.objectStore(STORE_ARTWORK).getAll();
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StoredArtworkAsset[] | undefined) ?? []);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function deleteArtworkAsset(assetId: string): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ARTWORK, 'readwrite');
    tx.objectStore(STORE_ARTWORK).delete(assetId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function clearAllArtworkAssets(): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ARTWORK, 'readwrite');
    tx.objectStore(STORE_ARTWORK).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export interface ArtworkValidationResult {
  valid: boolean;
  error?: string;
  width?: number;
  height?: number;
}

export function validateArtworkFileBasics(file: {
  type: string;
  size: number;
  name?: string;
}): ArtworkValidationResult {
  if (!ALLOWED_ARTWORK_MIMES.has(file.type)) {
    return {
      valid: false,
      error: `Unsupported image format "${file.type || 'unknown'}". Upload JPG, PNG, or WebP.`,
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'Image file is empty.' };
  }
  if (file.size > MAX_ARTWORK_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `Image is ${mb} MB, exceeding the 5 MB limit.`,
    };
  }
  return { valid: true };
}

/**
 * Decodes an uploaded File to confirm real image content and optionally optimizes to WebP.
 */
export async function processAndOptimizeArtworkFile(
  file: File,
  contentId: string,
  slot: ArtworkSlotKey,
  episodeId?: string,
  attributionNote?: string
): Promise<StoredArtworkAsset> {
  const basic = validateArtworkFileBasics(file);
  if (!basic.valid) {
    throw new Error(basic.error);
  }

  // Decode image to verify it is genuinely decodable
  const objectUrl = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('File could not be decoded as a valid image.'));
      el.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const maxDims: Record<ArtworkSlotKey, { w: number; h: number }> = {
    backdrop: { w: 1920, h: 1080 },
    thumbnail: { w: 1280, h: 720 },
    poster: { w: 900, h: 1350 },
    episode: { w: 960, h: 540 },
  };
  const limit = maxDims[slot];
  let targetW = img.naturalWidth;
  let targetH = img.naturalHeight;

  if (targetW > limit.w || targetH > limit.h) {
    const scale = Math.min(limit.w / targetW, limit.h / targetH);
    targetW = Math.max(1, Math.round(targetW * scale));
    targetH = Math.max(1, Math.round(targetH * scale));
  }

  let outputBlob: Blob = file;
  let outputMime = file.type;
  let ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';

  try {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const webpBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.86)
      );
      if (webpBlob && webpBlob.size > 0 && webpBlob.type === 'image/webp') {
        outputBlob = webpBlob;
        outputMime = 'image/webp';
        ext = 'webp';
      }
    }
  } catch {
    // Keep original validated blob if canvas encoding is unavailable
  }

  const safeContent = contentId.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  const epPart = episodeId
    ? `-${episodeId.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`
    : '';
  const assetId = `${safeContent}-${slot}${epPart}`;
  const fileName = `${assetId}.${ext}`;

  const asset: StoredArtworkAsset = {
    assetId,
    contentId,
    slot,
    episodeId,
    fileName,
    mimeType: outputMime,
    sizeBytes: outputBlob.size,
    width: targetW,
    height: targetH,
    blob: outputBlob,
    attributionNote: attributionNote?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };

  await saveArtworkAsset(asset);
  return asset;
}

export function buildExportedArtworkRelativePath(fileName: string): string {
  return `/assets/artwork/${fileName}`;
}
