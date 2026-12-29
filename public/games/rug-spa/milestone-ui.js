/**
 * Milestone B UI Controller — Raw Woven Linen Atelier Edition
 *   1. Linen-stitched Completion Showcase Card:
 *      - Single smooth 1.85s BEFORE -> AFTER intro sweep that settles calmly at AFTER (no endless loop!)
 *      - Direct interactive pointer scrubbing on BOTH the Before/After photo curtain (< > brass knob)
 *        AND the brushed-brass scrub rail underneath (plus ArrowLeft / ArrowRight fine adjustment)
 *   2. Refreshed Rug Souvenir Album Wall Modal (matching Linen Atelier craft cards)
 */

import { formatSouvenirDate, downloadSouvenirCardPng } from './player-progress-store.js?v=3';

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
  const stageBadge = document.getElementById('celebStageBadge');
  const replayBtn = document.getElementById('celebReplayBtn');
  const ledgerDate = document.getElementById('celebLedgerDate');
  const ledgerDebris = document.getElementById('celebStatDebris');
  const ledgerCount = document.getElementById('celebStatCount');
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
  let animHoldMs = 1250;
  let isModalOpen = false;
  let openedFromAlbum = false;
  let currentProgress = 1;
  let introPlaying = false;

  // Unhurried, crystal-clear single reveal: 1.25s calm BEFORE view -> 2.5s silky wipe -> rest peacefully at AFTER
  const HOLD_BEFORE_MS = 1250;
  const REPLAY_HOLD_MS = 380;
  const SWEEP_MS = 2500;

  function applyWipeProgress(p) {
    const clamped = Math.max(0, Math.min(1, p));
    currentProgress = clamped;
    const pct = clamped * 100;

    if (wipeWrap) {
      // Reveal AFTER from left to right
      wipeWrap.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    }
    if (wipeLine) {
      wipeLine.style.left = `${pct}%`;
      const lineVisible = clamped > 0.006 && clamped < 0.994;
      wipeLine.style.opacity = lineVisible ? '1' : '0';
    }
    if (dragKnob) {
      dragKnob.style.left = `${pct}%`;
      const showKnob = clamped > 0.01 && clamped < 0.99;
      dragKnob.classList.toggle('settled', !showKnob);
    }
    if (timelineFill) timelineFill.style.width = `${pct}%`;
    if (timelineDot) timelineDot.style.left = `${pct}%`;
    if (timelineTrack) timelineTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
    if (stageBadge) {
      if (clamped < 0.08) stageBadge.textContent = 'BEFORE · 清洗前';
      else if (clamped > 0.92) stageBadge.textContent = 'AFTER · 焕然一新';
      else stageBadge.textContent = 'BEFORE → AFTER';
    }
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
    // Smooth sine ease-in-out so start & finish glide effortlessly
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

  // Interactive manual scrubbing on BOTH photo curtain and brass scrub rail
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
      atelierNoEl.textContent = `ATELIER SOUVENIR · NO.${serial}`;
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

    isModalOpen = true;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');

    // Play the calm 1.25s BEFORE -> 2.5s silky reveal ONCE, then rest peacefully at AFTER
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
        ? `工坊手工藏册 · 已收录 ${albumEntries.length} 张焕新地毯`
        : '洗净并烘干任意地毯后，自动收录同机位 Before / After 纪念照';
    }
    if (!albumGrid) return;

    if (!albumEntries.length) {
      albumGrid.innerHTML = `
        <div class="album-empty">
          <div class="album-empty-icon">🧵</div>
          <div class="album-empty-title">焕新藏册还是空的</div>
          <div class="album-empty-desc">亲手洗净并烘干第一张地毯，就会自动拍下同机位 Before / After 纪念照装裱在这里</div>
        </div>
      `;
      return;
    }

    albumGrid.innerHTML = '';
    albumEntries.forEach((entry, idx) => {
      const serial = String(idx + 1).padStart(2, '0');
      const card = document.createElement('article');
      card.className = 'album-card';
      card.innerHTML = `
        <div class="album-card-photo">
          <img class="album-photo-after" src="${entry.afterDataUrl || ''}" alt="${entry.rugName || ''}" />
          <img class="album-photo-before" src="${entry.beforeDataUrl || entry.afterDataUrl || ''}" alt="" />
          <span class="album-ba-chip">NO.${serial} · 对比</span>
        </div>
        <div class="album-card-meta">
          <div class="album-card-row">
            <span class="album-card-title">${entry.rugName || entry.rugShort || '地毯'}</span>
            <span class="album-stamp">已焕新${entry.cleanCount > 1 ? ` ×${entry.cleanCount}` : ''}</span>
          </div>
          <div class="album-card-sub">
            <span>${formatSouvenirDate(entry.cleanedAt)} · 清理 ${entry.debrisCleared || 0} 处</span>
            <button class="album-dl-btn" type="button" title="保存 Before / After 纪念图" aria-label="保存纪念图">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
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
    upsertAlbumEntry
  };
}
