// =========================================================
// COZY CLEAN HOUSE — INDEXEDDB PERSISTENCE FOR CUSTOM RUGS
// Stores user-created 3D rugs locally in the browser
// (source image DataURL + all material & craft parameters)
// so custom rugs survive page reloads with zero backend!
// =========================================================

const DB_NAME = 'cozy_clean_house_rugs_v1';
const STORE_NAME = 'custom_rugs';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

/** Compress uploaded HTMLImageElement to a clean WebP/PNG DataURL for compact IndexedDB storage. */
export function encodeImageForStorage(img, shape = 'rect') {
  const maxDim = shape === 'diecut' ? 1024 : 1280;
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDim / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(64, Math.round(w0 * scale));
  c.height = Math.max(64, Math.round(h0 * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  // WebP preserves transparency (alpha channel for die-cut PNG stickers!) at tiny file size
  const webp = c.toDataURL('image/webp', 0.90);
  if (webp.startsWith('data:image/webp')) return webp;
  return shape === 'diecut' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.90);
}

export async function saveCustomRugRecord(record) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('[CustomRugStore] Save skipped:', err);
  }
}

export async function deleteCustomRugRecord(id) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('[CustomRugStore] Delete skipped:', err);
  }
}

export async function loadAllCustomRugRecords() {
  try {
    const db = await openDB();
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    return rows;
  } catch (err) {
    console.warn('[CustomRugStore] Load skipped:', err);
    return [];
  }
}
