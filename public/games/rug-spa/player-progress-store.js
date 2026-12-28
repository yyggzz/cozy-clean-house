/**
 * Player Progress & Refreshed Rug Souvenir Album Store
 *
 * - localStorage ('cozy_clean_player_progress_v1'):
 *     Per-rug completion badges, total clean count, lastCleanedAt, lastDebrisCleared
 * - IndexedDB ('CozyCleanRugAlbumDB'):
 *     Lightweight Before/After WebP souvenir snapshots (~35-55 KB each) so refreshing
 *     the browser keeps the entire Refreshed Album intact without filling localStorage.
 */

export const PLAYER_PROGRESS_KEY = 'cozy_clean_player_progress_v1';
const ALBUM_DB_NAME = 'CozyCleanRugAlbumDB';
const ALBUM_DB_VERSION = 1;
const ALBUM_STORE_NAME = 'souvenirs';

function openAlbumDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(ALBUM_DB_NAME, ALBUM_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ALBUM_STORE_NAME)) {
        db.createObjectStore(ALBUM_STORE_NAME, { keyPath: 'rugId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function formatSouvenirDate(ts) {
  const d = new Date(ts || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

export function createPlayerProgressStore() {
  let progress = {};
  try {
    const raw = localStorage.getItem(PLAYER_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') progress = parsed;
    }
  } catch (_) {}

  function persistProgress() {
    try {
      localStorage.setItem(PLAYER_PROGRESS_KEY, JSON.stringify(progress));
    } catch (_) {}
  }

  function getRugProgress(rugId) {
    return (rugId && progress[rugId]) || null;
  }

  function getAllProgress() {
    return { ...progress };
  }

  function recordCompletion(rugId, { debrisCleared = 0 } = {}) {
    if (!rugId) return null;
    const prev = progress[rugId] || { completed: false, cleanCount: 0 };
    const next = {
      completed: true,
      cleanCount: (prev.cleanCount || 0) + 1,
      lastCleanedAt: Date.now(),
      lastDebrisCleared: Math.max(0, Math.round(debrisCleared))
    };
    progress[rugId] = next;
    persistProgress();
    return next;
  }

  async function saveSouvenir(record) {
    if (!record || !record.rugId) return;
    try {
      const db = await openAlbumDb();
      if (!db) return;
      await new Promise((resolve, reject) => {
        const tx = db.transaction(ALBUM_STORE_NAME, 'readwrite');
        tx.objectStore(ALBUM_STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('[AlbumStore] Failed to save souvenir:', err);
    }
  }

  async function loadAllSouvenirs() {
    try {
      const db = await openAlbumDb();
      if (!db) return [];
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(ALBUM_STORE_NAME, 'readonly');
        const req = tx.objectStore(ALBUM_STORE_NAME).getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result : [];
          rows.sort((a, b) => (b.cleanedAt || 0) - (a.cleanedAt || 0));
          resolve(rows);
        };
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('[AlbumStore] Failed to load souvenirs:', err);
      return [];
    }
  }

  return {
    getRugProgress,
    getAllProgress,
    recordCompletion,
    saveSouvenir,
    loadAllSouvenirs
  };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Compose a boutique gallery-grade dual Before/After souvenir card PNG and download it.
 */
export async function downloadSouvenirCardPng(entry) {
  if (!entry || !entry.afterDataUrl) return;
  const W = 1480;
  const H = 860;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Warm Scandinavian cotton-linen gallery backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#f7f3ec');
  bgGrad.addColorStop(1, '#ede5d9');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Inner gallery card surface
  ctx.save();
  ctx.shadowColor = 'rgba(42, 31, 18, 0.12)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  drawRoundedRectPath(ctx, 48, 42, W - 96, H - 84, 30);
  ctx.fillStyle = '#fcfaf6';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(130, 112, 92, 0.18)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 48, 42, W - 96, H - 84, 30);
  ctx.stroke();

  // Header
  ctx.fillStyle = '#2b241d';
  ctx.font = '800 34px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(`✨ ${entry.rugName || entry.rugShort || '地毯焕新纪念'}`, 92, 114);

  ctx.fillStyle = '#786a5c';
  ctx.font = '600 20px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
  const metaParts = [
    formatSouvenirDate(entry.cleanedAt),
    entry.debrisCleared > 0 ? `清理 ${entry.debrisCleared} 件杂物` : '深度洁净 100%',
    `已焕新 ×${entry.cleanCount || 1}`
  ];
  ctx.fillText(metaParts.join('  ·  '), 92, 152);

  // Subtle teal stamp on top-right
  const stampText = '洁净 100% · 已焕新';
  ctx.font = '800 20px "PingFang SC", system-ui, sans-serif';
  const stW = ctx.measureText(stampText).width + 36;
  drawRoundedRectPath(ctx, W - 92 - stW, 82, stW, 44, 22);
  ctx.fillStyle = 'rgba(20, 120, 108, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 120, 108, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#14786c';
  ctx.fillText(stampText, W - 92 - stW + 18, 111);

  // Two side-by-side 4:3 frames (BEFORE & AFTER)
  const frameY = 186;
  const frameW = 632;
  const frameH = 474;
  const gap = 32;
  const leftX = 92;
  const rightX = leftX + frameW + gap;

  const drawPhotoFrame = async (dataUrl, x, badgeText, badgeBg, badgeFg) => {
    ctx.save();
    drawRoundedRectPath(ctx, x, frameY, frameW, frameH, 20);
    ctx.clip();
    if (dataUrl) {
      try {
        const img = await loadImage(dataUrl);
        const scale = Math.max(frameW / img.width, frameH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, x + (frameW - dw) * 0.5, frameY + (frameH - dh) * 0.5, dw, dh);
      } catch (_) {
        ctx.fillStyle = '#e6dfd3';
        ctx.fillRect(x, frameY, frameW, frameH);
      }
    } else {
      ctx.fillStyle = '#e6dfd3';
      ctx.fillRect(x, frameY, frameW, frameH);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(43, 36, 29, 0.10)';
    ctx.lineWidth = 2;
    drawRoundedRectPath(ctx, x, frameY, frameW, frameH, 20);
    ctx.stroke();

    // Label pill
    ctx.font = '800 18px system-ui, -apple-system, sans-serif';
    const bw = ctx.measureText(badgeText).width + 28;
    drawRoundedRectPath(ctx, x + 18, frameY + 18, bw, 36, 18);
    ctx.fillStyle = badgeBg;
    ctx.fill();
    ctx.fillStyle = badgeFg;
    ctx.fillText(badgeText, x + 32, frameY + 42);
  };

  await drawPhotoFrame(entry.beforeDataUrl || entry.afterDataUrl, leftX, 'BEFORE · 清洗前', 'rgba(43, 36, 29, 0.72)', '#fffaf3');
  await drawPhotoFrame(entry.afterDataUrl, rightX, 'AFTER · 焕然一新', 'rgba(20, 120, 108, 0.88)', '#ffffff');

  // Footer
  ctx.fillStyle = '#8b7d6f';
  ctx.font = '600 18px "PingFang SC", system-ui, sans-serif';
  ctx.fillText('🫧 解压清洁屋 · Cozy Clean House · 3D 地毯洗护工坊', 92, H - 86);

  const link = document.createElement('a');
  const safeId = String(entry.rugId || 'rug').replace(/[^a-z0-9_-]/gi, '_');
  link.download = `cozy-clean-${safeId}-${formatSouvenirDate(entry.cleanedAt)}.png`;
  link.href = c.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  link.remove();
}
