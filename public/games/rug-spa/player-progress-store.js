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

let albumDbPromise = null;

function openAlbumDb() {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (albumDbPromise) return albumDbPromise;
  albumDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(ALBUM_DB_NAME, ALBUM_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ALBUM_STORE_NAME)) {
        db.createObjectStore(ALBUM_STORE_NAME, { keyPath: 'rugId' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        albumDbPromise = null;
      };
      db.onclose = () => {
        albumDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      albumDbPromise = null;
      reject(req.error);
    };
  });
  return albumDbPromise;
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
 * Compose a Raw Woven Linen Atelier dual Before/After souvenir card PNG and download it.
 */
export async function buildSouvenirCardPng(entry) {
  if (!entry || !entry.afterDataUrl) return;
  const W = 1480;
  const H = 880;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Outer warm workbench backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#e5d9c5');
  bgGrad.addColorStop(1, '#d6c6ad');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Inner Raw Woven Linen Card with soft drop shadow
  const cardX = 44;
  const cardY = 40;
  const cardW = W - 88;
  const cardH = H - 80;

  ctx.save();
  ctx.shadowColor = 'rgba(34, 22, 10, 0.24)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 16;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = '#ede3d1';
  ctx.fill();
  ctx.restore();

  // Fill card with actual photographed woven linen tile (fallback to warm oat-linen if unavailable)
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.clip();
  try {
    const linenTile = await loadImage('../../assets/ui/linen_fabric_tile.webp');
    const pat = ctx.createPattern(linenTile, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(cardX, cardY, cardW, cardH);
    }
  } catch (_) {}
  // Subtle warm studio vignette
  const vig = ctx.createRadialGradient(W * 0.5, H * 0.35, 160, W * 0.5, H * 0.5, W * 0.65);
  vig.addColorStop(0, 'rgba(255, 251, 242, 0.16)');
  vig.addColorStop(1, 'rgba(84, 58, 30, 0.16)');
  ctx.fillStyle = vig;
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.restore();

  // Hem edge border
  ctx.strokeStyle = 'rgba(132, 102, 68, 0.42)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.stroke();

  // Hand-sewn alternating terracotta & sage running-stitch border around inner margin
  const m = 22;
  const sx0 = cardX + m;
  const sy0 = cardY + m;
  const sx1 = cardX + cardW - m;
  const sy1 = cardY + cardH - m;
  const drawStitchEdge = (x0, y0, x1, y1, horizontal) => {
    const len = horizontal ? (x1 - x0) : (y1 - y0);
    const step = 30;
    const stitchLen = 18;
    const count = Math.floor(len / step);
    const pad = (len - count * step + (step - stitchLen)) * 0.5;
    for (let i = 0; i < count; i++) {
      const a = pad + i * step;
      const b = a + stitchLen;
      const isTerra = i % 2 === 0;
      const px0 = horizontal ? x0 + a : x0;
      const py0 = horizontal ? y0 : y0 + a;
      const px1 = horizontal ? x0 + b : x0;
      const py1 = horizontal ? y0 : y0 + b;
      // Needle holes
      ctx.fillStyle = 'rgba(67, 43, 22, 0.52)';
      ctx.beginPath(); ctx.arc(px0, py0, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px1, py1, 1.8, 0, Math.PI * 2); ctx.fill();
      // Drop shadow
      ctx.strokeStyle = 'rgba(38, 22, 10, 0.28)';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px0 + 0.8, py0 + 1.5); ctx.lineTo(px1 + 0.8, py1 + 1.5); ctx.stroke();
      // Yarn thread
      ctx.strokeStyle = isTerra ? '#b5513a' : '#276457';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(px1, py1); ctx.stroke();
      // Top highlight
      ctx.strokeStyle = isTerra ? 'rgba(232,159,135,0.68)' : 'rgba(120,186,169,0.62)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(px0 + (horizontal ? 2 : -0.6), py0 + (horizontal ? -0.8 : 2)); ctx.lineTo(px1 + (horizontal ? -2 : -0.6), py1 + (horizontal ? -0.8 : -2)); ctx.stroke();
    }
  };
  drawStitchEdge(sx0 + 18, sy0, sx1 - 18, sy0, true);
  drawStitchEdge(sx0 + 18, sy1, sx1 - 18, sy1, true);
  drawStitchEdge(sx0, sy0 + 18, sx0, sy1 - 18, false);
  drawStitchEdge(sx1, sy0 + 18, sx1, sy1 - 18, false);

  // Header kicker + serif rug title
  ctx.fillStyle = '#82694f';
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('ATELIER SOUVENIR  ·  织 物 洗 护 工 坊', 102, 114);

  ctx.fillStyle = '#2b2016';
  ctx.font = '800 38px "Songti SC", "Noto Serif SC", "STSong", Georgia, serif';
  ctx.fillText(entry.rugName || entry.rugShort || '地毯焕新纪念', 102, 162);

  // Hand-stamped circular teal ink seal (multiplied onto linen!)
  ctx.save();
  ctx.translate(W - 156, 134);
  ctx.rotate(-0.15);
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = 'rgba(25, 104, 90, 0.86)';
  ctx.fillStyle = 'rgba(25, 104, 90, 0.86)';
  ctx.lineWidth = 3;
  ctx.setLineDash([24, 3, 14, 2, 30, 3]);
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([7, 4]);
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 45, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(0, 0, 31, 0, Math.PI * 2); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 21px "Songti SC", "Noto Serif SC", "STSong", Georgia, serif';
  ctx.fillText('焕新', 0, -2);
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('100% 洁净', 0, 17);
  ctx.restore();

  // Two side-by-side cotton-matted 4:3 frames (BEFORE & AFTER)
  const frameY = 204;
  const frameW = 620;
  const frameH = 465;
  const gap = 36;
  const leftX = 102;
  const rightX = leftX + frameW + gap;

  const drawPhotoFrame = async (dataUrl, x, badgeText, badgeBg, badgeFg) => {
    // Cotton passe-partout mat
    ctx.save();
    ctx.shadowColor = 'rgba(42, 26, 10, 0.16)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    drawRoundedRectPath(ctx, x - 9, frameY - 9, frameW + 18, frameH + 18, 18);
    ctx.fillStyle = '#faf5eb';
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(118, 90, 58, 0.28)';
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, x - 9, frameY - 9, frameW + 18, frameH + 18, 18);
    ctx.stroke();

    ctx.save();
    drawRoundedRectPath(ctx, x, frameY, frameW, frameH, 11);
    ctx.clip();
    if (dataUrl) {
      try {
        const img = await loadImage(dataUrl);
        const scale = Math.max(frameW / img.width, frameH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, x + (frameW - dw) * 0.5, frameY + (frameH - dh) * 0.5, dw, dh);
      } catch (_) {
        ctx.fillStyle = '#e0d6c6';
        ctx.fillRect(x, frameY, frameW, frameH);
      }
    } else {
      ctx.fillStyle = '#e0d6c6';
      ctx.fillRect(x, frameY, frameW, frameH);
    }
    ctx.restore();

    // Label tag
    ctx.font = '800 17px system-ui, -apple-system, sans-serif';
    const bw = ctx.measureText(badgeText).width + 26;
    drawRoundedRectPath(ctx, x + 16, frameY + 16, bw, 34, 8);
    ctx.fillStyle = badgeBg;
    ctx.fill();
    ctx.fillStyle = badgeFg;
    ctx.fillText(badgeText, x + 29, frameY + 39);
  };

  await drawPhotoFrame(entry.beforeDataUrl || entry.afterDataUrl, leftX, 'BEFORE · 清洗前', 'rgba(43, 32, 22, 0.78)', '#fffaf0');
  await drawPhotoFrame(entry.afterDataUrl, rightX, 'AFTER · 焕然一新', 'rgba(25, 104, 90, 0.90)', '#ffffff');

  // Quiet dashed ledger footer
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.30)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(102, H - 144);
  ctx.lineTo(W - 102, H - 144);
  ctx.stroke();
  ctx.setLineDash([]);

  const metaParts = [
    formatSouvenirDate(entry.cleanedAt),
    entry.debrisCleared > 0 ? `清理 ${entry.debrisCleared} 处杂物` : '深层净洗',
    `第 ${entry.cleanCount || 1} 次焕新`
  ];
  ctx.fillStyle = '#5b4734';
  ctx.font = '700 20px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(metaParts.join('   ·   '), 102, H - 102);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#82694f';
  ctx.font = '700 18px "Songti SC", "Noto Serif SC", Georgia, serif';
  ctx.fillText('解压清洁屋 · Cozy Clean House', W - 102, H - 102);

  const safeId = String(entry.rugId || 'rug').replace(/[^a-z0-9_-]/gi, '_');
  const filename = `cozy-clean-${safeId}-${formatSouvenirDate(entry.cleanedAt)}.png`;
  const dataUrl = c.toDataURL('image/png');
  const blob = await new Promise(resolve => {
    try {
      c.toBlob(b => resolve(b || null), 'image/png');
    } catch (_) {
      resolve(null);
    }
  });
  return { blob, dataUrl, filename };
}

export function isInAppWebView() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /MicroMessenger|WeChat|XiaoHongShu|xhslink|QQ\/|Weibo|DingTalk|Instagram|TikTok|BytedanceWebview|Douyin|FBAN|FBAV|Line\//i.test(ua);
}

export async function downloadSouvenirCardPng(entry, { forceDirectDownload = false } = {}) {
  const rendered = await buildSouvenirCardPng(entry);
  if (!rendered) return null;
  const { blob, dataUrl, filename } = rendered;
  const rugTitle = entry?.rugName || entry?.rugShort || '手工地毯';
  const shareUrl = typeof window !== 'undefined' ? window.location.href : 'https://cozy-clean-house.tjzhangyige.workers.dev/games/rug-spa/';
  const isTouchDevice = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

  // 1. On mobile touch browsers (outside forceDirectDownload), try native OS Share Sheet first
  if (!forceDirectDownload && isTouchDevice && blob && typeof File !== 'undefined' && navigator.share && navigator.canShare) {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${rugTitle} · 焕新前后对比纪念照`,
          text: `刚在解压清洁屋洗好一张「${rugTitle}」，超解压！`,
          url: shareUrl
        });
        return { mode: 'shared', dataUrl, filename };
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { mode: 'cancelled', dataUrl, filename };
      }
      // Fall through to long-press preview / download
    }
  }

  // 2. Inside WeChat / Xiaohongshu / in-app WebViews (or touch fallback), show long-pressable preview image
  if (!forceDirectDownload && (isInAppWebView() || isTouchDevice)) {
    return { mode: 'preview', dataUrl, filename };
  }

  // 3. Desktop & direct download path using Blob ObjectURL (avoids huge data: URL limits)
  const link = document.createElement('a');
  let objectUrl = null;
  if (blob && typeof URL !== 'undefined' && URL.createObjectURL) {
    objectUrl = URL.createObjectURL(blob);
    link.href = objectUrl;
  } else {
    link.href = dataUrl;
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (objectUrl) {
    setTimeout(() => {
      try { URL.revokeObjectURL(objectUrl); } catch (_) {}
    }, 4000);
  }
  return { mode: 'downloaded', dataUrl, filename };
}

export async function shareOrCopyGameLink({
  title = '解压清洁屋 · 3D 地毯深层洗护',
  text = '发现一个超解压的 3D 洗地毯小游戏，打开即玩，戴上耳机听泡沫和水流声太治愈了！',
  url = (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : 'https://cozy-clean-house.tjzhangyige.workers.dev/games/rug-spa/')
} = {}) {
  const isTouchDevice = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  if (isTouchDevice && navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      return 'copied';
    }
  } catch (_) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    return 'copied';
  } catch (_) {
    return 'failed';
  }
}
