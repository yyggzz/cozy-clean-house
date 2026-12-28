/**
 * Milestone B UI Controller:
 *   1. Concept B Frosted-Glass Boutique Completion Showcase Modal
 *      (2s automatic smooth BEFORE -> AFTER wipe loop + timeline bar + stats + download/groom/next)
 *   2. Refreshed Rug Souvenir Album Wall Modal (2-column gallery with live hover preview & download)
 */

import { formatSouvenirDate, downloadSouvenirCardPng } from './player-progress-store.js?v=1';

export function createMilestoneUI({ onGoGroom, onNextRug }) {
  const modal = document.getElementById('celebrationModal');
  const closeBtn = document.getElementById('celebCloseBtn');
  const titleEl = document.getElementById('celebRugTitle');
  const beforeImg = document.getElementById('celebBeforeImg');
  const afterImg = document.getElementById('celebAfterImg');
  const wipeWrap = document.getElementById('celebAfterClip');
  const wipeLine = document.getElementById('celebWipeLine');
  const timelineFill = document.getElementById('celebTimelineFill');
  const timelineDot = document.getElementById('celebTimelineDot');
  const stageBadge = document.getElementById('celebStageBadge');
  const statDebris = document.getElementById('celebStatDebris');
  const statCount = document.getElementById('celebStatCount');
  const downloadBtn = document.getElementById('celebDownloadBtn');
  const groomBtn = document.getElementById('celebGroomBtn');
  const nextBtn = document.getElementById('celebNextBtn');

  const albumBtn = document.getElementById('playAlbumBtn');
  const albumBadge = document.getElementById('playAlbumBadge');
  const albumModal = document.getElementById('albumModal');
  const albumCloseBtn = document.getElementById('albumCloseBtn');
  const albumGrid = document.getElementById('albumGrid');
  const albumSub = document.getElementById('albumSub');

  let activeEntry = null;
  let albumEntries = [];
  let animRaf = 0;
  let animStart = 0;
  let isModalOpen = false;
  let openedFromAlbum = false;

  // Smooth 2.0s wipe sweep (0->100%) + 0.9s calm pause on spotless AFTER + 0.45s cross-reset on BEFORE
  const SWEEP_MS = 2000;
  const HOLD_AFTER_MS = 950;
  const HOLD_BEFORE_MS = 450;
  const CYCLE_MS = HOLD_BEFORE_MS + SWEEP_MS + HOLD_AFTER_MS;

  function applyWipeProgress(p) {
    const clamped = Math.max(0, Math.min(1, p));
    const pct = clamped * 100;
    if (wipeWrap) {
      // Reveal AFTER from left to right (matches glowing wipe line gliding left -> right)
      wipeWrap.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    }
    if (wipeLine) {
      wipeLine.style.left = `${pct}%`;
      const edgeFade = clamped > 0.015 && clamped < 0.985 ? 1 : 0;
      wipeLine.style.opacity = String(edgeFade);
    }
    if (timelineFill) timelineFill.style.width = `${pct}%`;
    if (timelineDot) timelineDot.style.left = `${pct}%`;
    if (stageBadge) {
      if (clamped < 0.14) stageBadge.textContent = 'BEFORE · 清洗前';
      else if (clamped > 0.86) stageBadge.textContent = 'AFTER · 焕然一新';
      else stageBadge.textContent = 'BEFORE → AFTER';
    }
  }

  function tickWipe(now) {
    if (!isModalOpen) return;
    const elapsed = (now - animStart) % CYCLE_MS;
    let p = 0;
    if (elapsed < HOLD_BEFORE_MS) {
      p = 0;
    } else if (elapsed < HOLD_BEFORE_MS + SWEEP_MS) {
      const t = (elapsed - HOLD_BEFORE_MS) / SWEEP_MS;
      // Smooth sine ease-in-out
      p = 0.5 - 0.5 * Math.cos(Math.PI * t);
    } else {
      p = 1;
    }
    applyWipeProgress(p);
    animRaf = requestAnimationFrame(tickWipe);
  }

  function openCelebration(entry, { fromAlbum = false } = {}) {
    if (!modal || !entry) return;
    activeEntry = entry;
    openedFromAlbum = fromAlbum;
    if (titleEl) titleEl.textContent = entry.rugName || entry.rugShort || '地毯已焕新';
    if (beforeImg) beforeImg.src = entry.beforeDataUrl || entry.afterDataUrl || '';
    if (afterImg) afterImg.src = entry.afterDataUrl || entry.beforeDataUrl || '';
    if (statDebris) {
      statDebris.textContent = entry.debrisCleared > 0 ? `清理 ${entry.debrisCleared} 杂物` : '深度洁净';
    }
    if (statCount) {
      statCount.textContent = `已焕新 ×${entry.cleanCount || 1}`;
    }
    if (groomBtn) groomBtn.style.display = fromAlbum ? 'none' : '';
    if (nextBtn) nextBtn.style.display = fromAlbum ? 'none' : '';

    isModalOpen = true;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    animStart = performance.now();
    cancelAnimationFrame(animRaf);
    applyWipeProgress(0);
    animRaf = requestAnimationFrame(tickWipe);
  }

  function closeCelebration() {
    if (!modal) return;
    isModalOpen = false;
    cancelAnimationFrame(animRaf);
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function renderAlbumGrid() {
    if (albumBadge) {
      const n = albumEntries.length;
      albumBadge.textContent = String(n);
      albumBadge.classList.toggle('visible', n > 0);
    }
    if (albumSub) {
      albumSub.textContent = albumEntries.length > 0
        ? `全部收藏 · 已焕新 (${albumEntries.length})`
        : '洗净并烘干任意地毯后，自动收录前后对比纪念照';
    }
    if (!albumGrid) return;

    if (!albumEntries.length) {
      albumGrid.innerHTML = `
        <div class="album-empty">
          <div class="album-empty-icon">📸</div>
          <div class="album-empty-title">焕新相册还是空的</div>
          <div class="album-empty-desc">亲手洗净并烘干第一张地毯，就会自动拍下同机位 Before / After 纪念照收藏在这里 ✨</div>
        </div>
      `;
      return;
    }

    albumGrid.innerHTML = '';
    albumEntries.forEach(entry => {
      const card = document.createElement('article');
      card.className = 'album-card';
      card.innerHTML = `
        <div class="album-card-photo">
          <img class="album-photo-after" src="${entry.afterDataUrl || ''}" alt="${entry.rugName || ''}" />
          <img class="album-photo-before" src="${entry.beforeDataUrl || entry.afterDataUrl || ''}" alt="" />
          <span class="album-ba-chip">BEFORE → AFTER</span>
        </div>
        <div class="album-card-meta">
          <div class="album-card-row">
            <span class="album-card-title">${entry.rugName || entry.rugShort || '地毯'}</span>
            <span class="album-stamp">已焕新${entry.cleanCount > 1 ? ` ×${entry.cleanCount}` : ''}</span>
          </div>
          <div class="album-card-sub">
            <span>${formatSouvenirDate(entry.cleanedAt)} 焕新成功</span>
            <button class="album-dl-btn" type="button" title="下载 Before / After 纪念图" aria-label="下载纪念图">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
            </button>
          </div>
        </div>
      `;

      const photoBox = card.querySelector('.album-card-photo');
      photoBox?.addEventListener('click', () => {
        closeAlbum();
        openCelebration(entry, { fromAlbum: true });
      });
      card.querySelector('.album-card-title')?.addEventListener('click', () => {
        closeAlbum();
        openCelebration(entry, { fromAlbum: true });
      });
      card.querySelector('.album-dl-btn')?.addEventListener('click', e => {
        e.stopPropagation();
        downloadSouvenirCardPng(entry).catch(err => console.warn('[Album] Download failed:', err));
      });

      albumGrid.appendChild(card);
    });
  }

  function setAlbumEntries(entries) {
    albumEntries = Array.isArray(entries) ? [...entries] : [];
    renderAlbumGrid();
  }

  function upsertAlbumEntry(entry) {
    if (!entry || !entry.rugId) return;
    const idx = albumEntries.findIndex(e => e.rugId === entry.rugId);
    if (idx >= 0) albumEntries[idx] = entry;
    else albumEntries.unshift(entry);
    albumEntries.sort((a, b) => (b.cleanedAt || 0) - (a.cleanedAt || 0));
    renderAlbumGrid();
  }

  function openAlbum() {
    if (!albumModal) return;
    closeCelebration();
    renderAlbumGrid();
    albumModal.classList.add('open');
    albumModal.setAttribute('aria-hidden', 'false');
  }

  function closeAlbum() {
    if (!albumModal) return;
    albumModal.classList.remove('open');
    albumModal.setAttribute('aria-hidden', 'true');
  }

  closeBtn?.addEventListener('click', () => {
    const reopenAlbum = openedFromAlbum;
    closeCelebration();
    if (reopenAlbum) openAlbum();
  });
  modal?.addEventListener('click', e => {
    if (e.target === modal) {
      const reopenAlbum = openedFromAlbum;
      closeCelebration();
      if (reopenAlbum) openAlbum();
    }
  });
  downloadBtn?.addEventListener('click', () => {
    if (activeEntry) {
      downloadSouvenirCardPng(activeEntry).catch(err => console.warn('[Celebration] Download failed:', err));
    }
  });
  groomBtn?.addEventListener('click', () => {
    closeCelebration();
    if (typeof onGoGroom === 'function') onGoGroom();
  });
  nextBtn?.addEventListener('click', () => {
    closeCelebration();
    if (typeof onNextRug === 'function') onNextRug();
  });

  albumBtn?.addEventListener('click', openAlbum);
  albumCloseBtn?.addEventListener('click', closeAlbum);
  albumModal?.addEventListener('click', e => {
    if (e.target === albumModal) closeAlbum();
  });

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (isModalOpen) closeCelebration();
      else if (albumModal?.classList.contains('open')) closeAlbum();
    }
  });

  return {
    openCelebration,
    closeCelebration,
    openAlbum,
    closeAlbum,
    setAlbumEntries,
    upsertAlbumEntry
  };
}
