/**
 * Milestone B UI Controller — Concept B: Hardcover Linen Bookcloth & Woven Label Edition
 *   1. Hardcover Bookcloth Completion Card:
 *      - Unhurried single LEFT -> RIGHT reveal: 1.15s calm BEFORE view -> 2.4s silky wipe -> settles at AFTER
 *      - Dual interactive scrubbing: drag directly on the recessed photo window OR the debossed brass slider rail
 *      - One-click Replay button (↻ 重播) + ArrowLeft/ArrowRight fine scrubbing
 *   2. Unified Hardcover Bookcloth Souvenir Album Wall Modal
 */

import { formatSouvenirDate, downloadSouvenirCardPng, shareOrCopyGameLink } from './player-progress-store.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createMilestoneUI({ onGoGroom, onNextRug, getCatalogRugs, onSelectRug, onToast } = {}) {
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
  const albumShareLinkBtn = document.getElementById('albumShareLinkBtn');

  const exportModal = document.getElementById('souvenirExportModal');
  const exportCloseBtn = document.getElementById('souvenirExportCloseBtn');
  const exportPreviewImg = document.getElementById('souvenirExportImg');
  const exportShareLinkBtn = document.getElementById('souvenirExportShareBtn');
  const exportForceDlBtn = document.getElementById('souvenirExportForceDlBtn');

  let activeEntry = null;
  let exportEntry = null;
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
      const catalog = typeof getCatalogRugs === 'function' ? (getCatalogRugs() || []) : [];
      const catIdx = catalog.findIndex(r => r.id === entry.rugId);
      const idx = catIdx >= 0 ? catIdx + 1 : Math.max(1, albumEntries.findIndex(e => e.rugId === entry.rugId) + 1);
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
    const entryById = new Map(albumEntries.map(e => [e.rugId, e]));
    const catalog = typeof getCatalogRugs === 'function' ? (getCatalogRugs() || []) : [];
    const seenIds = new Set();
    const slots = [];

    // Preserve catalog order so the archive doubles as a tactile rug collection book
    catalog.forEach(rug => {
      seenIds.add(rug.id);
      slots.push({ rug, entry: entryById.get(rug.id) || null });
    });
    // Include any completed custom/archived rugs not in current published catalog
    albumEntries.forEach(entry => {
      if (!seenIds.has(entry.rugId)) {
        slots.push({ rug: null, entry });
      }
    });

    const doneCount = albumEntries.length;
    const totalCount = Math.max(doneCount, slots.length);

    if (albumBadge) {
      albumBadge.textContent = String(doneCount);
      albumBadge.classList.toggle('visible', doneCount > 0);
    }
    if (albumSub) {
      albumSub.textContent = totalCount > 0
        ? `精装图鉴 · 已焕新 ${doneCount} / ${totalCount} 张手工地毯`
        : '洗净并烘干任意地毯后，自动收录同机位前后对比纪念照';
    }
    if (!albumGrid) return;

    albumGrid.innerHTML = '';
    slots.forEach((slot, idx) => {
      const serial = String(idx + 1).padStart(2, '0');
      const { rug, entry } = slot;

      if (entry) {
        const safeTitle = escapeHtml(entry.rugName || rug?.name || entry.rugShort || '地毯');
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
          handleSouvenirExport(entry);
        });

        albumGrid.appendChild(card);
      } else if (rug) {
        const safeTitle = escapeHtml(rug.name || rug.short || '地毯');
        const card = document.createElement('article');
        card.className = 'album-card locked';
        card.innerHTML = `
          <div class="album-photo-window">
            <div class="album-card-photo album-photo-locked">
              <img class="album-silhouette-img${rug.isShaped ? ' shaped' : ''}" alt="" />
              <div class="album-locked-veil">
                <span class="album-locked-mark">待焕新</span>
                <span class="album-locked-hint">点击前往洗护</span>
              </div>
              <span class="album-ba-chip">NO.${serial} · 未收录</span>
            </div>
          </div>
          <div class="album-card-meta">
            <div class="album-card-row">
              <span class="album-card-title">${safeTitle}</span>
              <span class="album-stamp pending">待焕新</span>
            </div>
            <div class="album-card-sub">
              <span>洗净烘干后自动收录对比纪念照</span>
              <span class="album-go-link">去洗护 →</span>
            </div>
          </div>
        `;
        const silImg = card.querySelector('.album-silhouette-img');
        if (silImg) {
          silImg.src = rug.thumb || rug.albedo || '';
          silImg.alt = rug.name || rug.short || '地毯';
        }
        const openRug = () => {
          closeAlbum();
          if (typeof onSelectRug === 'function') onSelectRug(rug.id);
        };
        card.querySelector('.album-card-photo')?.addEventListener('click', openRug);
        card.querySelector('.album-card-title')?.addEventListener('click', openRug);
        card.querySelector('.album-go-link')?.addEventListener('click', openRug);
        albumGrid.appendChild(card);
      }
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

  function openExportPreview(entry, dataUrl) {
    if (!exportModal || !exportPreviewImg) return;
    exportEntry = entry;
    exportPreviewImg.src = dataUrl || '';
    exportModal.classList.add('open');
    exportModal.setAttribute('aria-hidden', 'false');
  }

  function closeExportPreview() {
    if (!exportModal) return;
    exportModal.classList.remove('open');
    exportModal.setAttribute('aria-hidden', 'true');
  }

  async function handleSouvenirExport(entry, opts = {}) {
    if (!entry) return;
    try {
      const res = await downloadSouvenirCardPng(entry, opts);
      if (!res) return;
      if (res.mode === 'preview') {
        openExportPreview(entry, res.dataUrl);
      } else if (res.mode === 'shared') {
        if (typeof onToast === 'function') onToast('✨ 已唤起系统分享纪念卡');
      } else if (res.mode === 'downloaded') {
        if (typeof onToast === 'function') onToast('📸 已保存高清前后对比纪念图');
      }
    } catch (err) {
      console.warn('[Souvenir] Export failed:', err);
      if (typeof onToast === 'function') onToast('纪念图导出失败，请稍后重试');
    }
  }

  function flashShareBtnCopied(btn, label = '已复制链接') {
    if (!btn) return;
    if (!btn.dataset.origHtml) {
      btn.dataset.origHtml = btn.innerHTML;
    }
    clearTimeout(btn._copiedTimer);
    btn.classList.add('copied');
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg><span>${label}</span>`;
    btn._copiedTimer = setTimeout(() => {
      btn.classList.remove('copied');
      if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml;
    }, 2200);
  }

  async function handleShareGameLink(triggerBtn = null) {
    const res = await shareOrCopyGameLink();
    if (res === 'copied') {
      flashShareBtnCopied(triggerBtn, '已复制链接');
      if (typeof onToast === 'function') {
        onToast('🔗 链接已复制，发给朋友就能打开玩', 2600);
      }
    } else if (res === 'shared') {
      flashShareBtnCopied(triggerBtn, '已分享');
      if (typeof onToast === 'function') {
        onToast('✨ 已分享给好友', 2200);
      }
    } else if (res === 'failed' && typeof onToast === 'function') {
      onToast('请复制浏览器地址栏链接分享给好友', 2800);
    }
  }

  function dismissCelebration() {
    const reopenAlbum = openedFromAlbum;
    closeCelebration();
    if (reopenAlbum) openAlbum();
  }

  closeBtn?.addEventListener('click', dismissCelebration);
  modal?.addEventListener('click', e => {
    if (e.target === modal) dismissCelebration();
  });
  downloadBtn?.addEventListener('click', () => {
    if (activeEntry) handleSouvenirExport(activeEntry);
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
  albumShareLinkBtn?.addEventListener('click', () => handleShareGameLink(albumShareLinkBtn));
  albumModal?.addEventListener('click', e => {
    if (e.target === albumModal) closeAlbum();
  });

  exportCloseBtn?.addEventListener('click', closeExportPreview);
  exportModal?.addEventListener('click', e => {
    if (e.target === exportModal) closeExportPreview();
  });
  exportShareLinkBtn?.addEventListener('click', () => handleShareGameLink(exportShareLinkBtn));
  exportForceDlBtn?.addEventListener('click', () => {
    if (exportEntry) handleSouvenirExport(exportEntry, { forceDirectDownload: true });
  });

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (exportModal?.classList.contains('open')) closeExportPreview();
      else if (isModalOpen) dismissCelebration();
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
    closeExportPreview,
    setAlbumEntries,
    upsertAlbumEntry,
    isAnyModalOpen: () => Boolean(
      isModalOpen ||
      albumModal?.classList.contains('open') ||
      exportModal?.classList.contains('open')
    )
  };
}
