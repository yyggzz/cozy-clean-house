/**
 * Milestone B UI Controller — Concept B: Hardcover Linen Bookcloth & Woven Label Edition
 *   1. Hardcover Bookcloth Completion Card:
 *      - Unhurried single LEFT -> RIGHT reveal: 1.15s calm BEFORE view -> 2.4s silky wipe -> settles at AFTER
 *      - Dual interactive scrubbing: drag directly on the recessed photo window OR the debossed brass slider rail
 *      - One-click Replay button (↻ 重播) + ArrowLeft/ArrowRight fine scrubbing
 *   2. Unified Hardcover Bookcloth Souvenir Album Wall Modal
 */

import { formatSouvenirDate, downloadSouvenirCardPng } from './player-progress-store.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createMilestoneUI({ onGoGroom, onNextRug }) {
  const modal = document.getElementById('celebrationModal');
  const closeBtn = document.getElementById('celebCloseBtn');
  const titleEl = document.getElementById('celebRugTitle');
  const atelierNoEl = document.getElementById('celebAtelierNo');
  const photoStage = document.getElementById('celebCompareStage');
  const beforeImg = document.getElementById('celebBeforeImg');
  const afterImg = document.getElementById('celebAfterImg');
  const wipeWrap = document.getElementById('celebAfterClip');
  const wipeLine = document.getElementById('celebWipeLine');
  const dragKnob = document.getElementById('celebDragKnob');
  const timelineTrack = document.getElementById('celebTimelineTrack');
  const timelineFill = document.getElementById('celebTimelineFill');
  const timelineDot = document.getElementById('celebTimelineDot');
  const replayBtn = document.getElementById('celebReplayBtn');
  const ledgerDate = document.getElementById('celebLedgerDate');
  const ledgerDebris = document.getElementById('celebStatDebris');
  const ledgerCount = document.getElementById('celebStatCount');
  const actionsRow = document.getElementById('celebActionsRow');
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
  let animHoldMs = 1150;
  let isModalOpen = false;
  let openedFromAlbum = false;
  // currentProgress: 0 = 100% BEFORE, 1 = 100% AFTER (sweeps naturally LEFT -> RIGHT!)
  let currentProgress = 1;
  let introPlaying = false;

  const HOLD_BEFORE_MS = 1150;
  const REPLAY_HOLD_MS = 340;
  const SWEEP_MS = 2400;

  function applyWipeProgress(p) {
    const clamped = Math.max(0, Math.min(1, p));
    currentProgress = clamped;
    const pct = clamped * 100;

    if (wipeWrap) {
      // Reveal sparkling AFTER smoothly from LEFT -> RIGHT!
      wipeWrap.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    }
    if (wipeLine) {
      wipeLine.style.left = `${pct}%`;
      const lineVisible = clamped > 0.008 && clamped < 0.992;
      wipeLine.style.opacity = lineVisible ? '1' : '0';
    }
    if (dragKnob) {
      dragKnob.style.left = `${pct}%`;
      const showKnob = clamped > 0.012 && clamped < 0.988;
      dragKnob.classList.toggle('settled', !showKnob);
    }
    if (timelineFill) timelineFill.style.width = `${pct}%`;
    if (timelineDot) timelineDot.style.left = `${pct}%`;
    if (timelineTrack) timelineTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
  }

  function stopIntroAnimation() {
    introPlaying = false;
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
  }

  function tickSingleSweep(now) {
    if (!isModalOpen || !introPlaying) return;
    const elapsed = now - animStart;
    if (elapsed < animHoldMs) {
      applyWipeProgress(0);
      animRaf = requestAnimationFrame(tickSingleSweep);
      return;
    }
    const t = Math.min(1, (elapsed - animHoldMs) / SWEEP_MS);
    // Silky sine ease-in-out sweeping LEFT -> RIGHT
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
    applyWipeProgress(eased);
    if (t < 1) {
      animRaf = requestAnimationFrame(tickSingleSweep);
    } else {
      introPlaying = false;
      animRaf = 0;
    }
  }

  function startSingleSweep(holdMs = HOLD_BEFORE_MS) {
    stopIntroAnimation();
    introPlaying = true;
    animHoldMs = holdMs;
    animStart = performance.now();
    applyWipeProgress(0);
    animRaf = requestAnimationFrame(tickSingleSweep);
  }

  // Interactive manual scrubbing on BOTH recessed photo window AND debossed brass slider rail
  function bindScrubSurface(el) {
    if (!el) return;
    let dragging = false;

    const updateFromClientX = clientX => {
      const rect = el.getBoundingClientRect();
      if (!rect || rect.width <= 1) return;
      const ratio = (clientX - rect.left) / rect.width;
      applyWipeProgress(ratio);
    };

    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      stopIntroAnimation();
      dragging = true;
      el.classList.add('scrubbing');
      if (photoStage) photoStage.classList.add('scrubbing');
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      updateFromClientX(e.clientX);
    });

    el.addEventListener('pointermove', e => {
      if (!dragging) return;
      e.preventDefault();
      updateFromClientX(e.clientX);
    });

    const endDrag = e => {
      if (!dragging) return;
      dragging = false;
      el.classList.remove('scrubbing');
      if (photoStage) photoStage.classList.remove('scrubbing');
      try {
        if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
      } catch (_) {}
    };

    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
  }

  bindScrubSurface(photoStage);
  bindScrubSurface(timelineTrack);

  function openCelebration(entry, { fromAlbum = false } = {}) {
    if (!modal || !entry) return;
    activeEntry = entry;
    openedFromAlbum = fromAlbum;

    if (titleEl) titleEl.textContent = entry.rugName || entry.rugShort || '地毯已焕新';
    if (atelierNoEl) {
      const idx = Math.max(1, albumEntries.findIndex(e => e.rugId === entry.rugId) + 1);
      const serial = String(idx).padStart(2, '0');
      atelierNoEl.textContent = `ATELIER NO.${serial}`;
    }
    if (beforeImg) beforeImg.src = entry.beforeDataUrl || entry.afterDataUrl || '';
    if (afterImg) afterImg.src = entry.afterDataUrl || entry.beforeDataUrl || '';
    if (ledgerDate) ledgerDate.textContent = formatSouvenirDate(entry.cleanedAt);
    if (ledgerDebris) {
      ledgerDebris.textContent = entry.debrisCleared > 0 ? `清理 ${entry.debrisCleared} 处杂物` : '深层净洗';
    }
    if (ledgerCount) {
      ledgerCount.textContent = `第 ${entry.cleanCount || 1} 次焕新`;
    }

    if (groomBtn) groomBtn.style.display = fromAlbum ? 'none' : '';
    if (nextBtn) nextBtn.style.display = fromAlbum ? 'none' : '';
    if (actionsRow) actionsRow.classList.toggle('single-action', fromAlbum);

    isModalOpen = true;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');

    // Calm 1.15s BEFORE hold -> smooth 2.4s LEFT -> RIGHT wipe -> settle cleanly at AFTER
    startSingleSweep(HOLD_BEFORE_MS);
  }

  replayBtn?.addEventListener('click', () => {
    if (isModalOpen) startSingleSweep(REPLAY_HOLD_MS);
  });

  function closeCelebration() {
    if (!modal) return;
    isModalOpen = false;
    stopIntroAnimation();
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
        ? `精装藏册 · 已收录 ${albumEntries.length} 张焕新地毯`
        : '洗净并烘干任意地毯后，自动收录同机位前后对比纪念照';
    }
    if (!albumGrid) return;

    if (!albumEntries.length) {
      albumGrid.innerHTML = `
        <div class="album-empty">
          <div class="album-empty-icon">🧵</div>
          <div class="album-empty-title">焕新相册还是空的</div>
          <div class="album-empty-desc">亲手洗净并烘干第一张地毯，就会自动拍下同机位对比纪念照装订在这里</div>
        </div>
      `;
      return;
    }

    albumGrid.innerHTML = '';
    albumEntries.forEach((entry, idx) => {
      const serial = String(idx + 1).padStart(2, '0');
      const safeTitle = escapeHtml(entry.rugName || entry.rugShort || '地毯');
      const safeCount = Number(entry.cleanCount) > 1 ? ` ×${Number(entry.cleanCount)}` : '';
      const safeDebris = Math.max(0, Number(entry.debrisCleared) || 0);
      const card = document.createElement('article');
      card.className = 'album-card';
      card.innerHTML = `
        <div class="album-photo-window">
          <div class="album-card-photo">
            <img class="album-photo-after" alt="" />
            <img class="album-photo-before" alt="" />
            <span class="album-ba-chip">NO.${serial} · 对比</span>
          </div>
        </div>
        <div class="album-card-meta">
          <div class="album-card-row">
            <span class="album-card-title">${safeTitle}</span>
            <span class="album-stamp">已焕新${safeCount}</span>
          </div>
          <div class="album-card-sub">
            <span>${escapeHtml(formatSouvenirDate(entry.cleanedAt))} · 清理 ${safeDebris} 处</span>
            <button class="album-dl-btn" type="button" title="保存纪念图" aria-label="保存纪念图">
              <svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
            </button>
          </div>
        </div>
      `;
      const afterEl = card.querySelector('.album-photo-after');
      const beforeEl = card.querySelector('.album-photo-before');
      if (afterEl) {
        afterEl.src = entry.afterDataUrl || '';
        afterEl.alt = entry.rugName || entry.rugShort || '地毯';
      }
      if (beforeEl) {
        beforeEl.src = entry.beforeDataUrl || entry.afterDataUrl || '';
      }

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
    } else if (isModalOpen && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      stopIntroAnimation();
      const step = e.shiftKey ? 0.12 : 0.05;
      applyWipeProgress(currentProgress + (e.key === 'ArrowRight' ? step : -step));
    }
  });

  return {
    openCelebration,
    closeCelebration,
    openAlbum,
    closeAlbum,
    setAlbumEntries,
    upsertAlbumEntry,
    isAnyModalOpen: () => Boolean(isModalOpen || albumModal?.classList.contains('open'))
  };
}
