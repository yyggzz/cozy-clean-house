// =========================================================
// COZY CLEAN HOUSE — Live 3D Preview Custom Rug Forge Controller
//   - Non-blocking left drawer: 3D canvas stays 100% live!
//   - Instant debounced re-forge on every material/slider change
//   - Full Create / Re-Edit / Delete / Cancel-Revert & IndexedDB Restore lifecycle
// =========================================================

import { forgeCustomRug } from './custom-rug-forge.js';
import {
  encodeImageForStorage,
  saveCustomRugRecord,
  deleteCustomRugRecord,
  loadAllCustomRugRecords
} from './custom-rug-store.js';

export function createForgeController(ctx) {
  const {
    THREE,
    IS_STUDIO_MODE,
    REQUESTED_RUG_ID,
    RUGS,
    rugCache,
    napCache,
    washCache,
    debrisCache,
    stageStore,
    maxAniso,
    getRoundedContactTex,
    makeShapedContactShadowTex,
    getActiveRugIndex,
    setActiveRugIndex,
    getEffectiveStage,
    hasSavedStageOverride,
    buildRugDock,
    showRug,
    updateInfoUI,
    syncStudioPreviewState
  } = ctx;

  const forgeDrawer = document.getElementById('customRugDrawer');
  const forgeDropzone = document.getElementById('forgeDropzone');
  const forgeFileInput = document.getElementById('forgeFileInput');
  const forgePreviewImg = document.getElementById('forgePreviewImg');
  const forgeFileMeta = document.getElementById('forgeFileMeta');
  const forgeNameInput = document.getElementById('forgeNameInput');
  const forgeThickSlider = document.getElementById('forgeThickSlider');
  const forgeBindSlider = document.getElementById('forgeBindSlider');
  const forgeReliefSlider = document.getElementById('forgeReliefSlider');
  const forgeTextileSlider = document.getElementById('forgeTextileSlider');
  const forgeGrainSlider = document.getElementById('forgeGrainSlider');
  const forgeBgTolSlider = document.getElementById('forgeBgTolSlider');
  const forgeBgTolWrap = document.getElementById('forgeBgTolWrap');
  const forgeGoldChk = document.getElementById('forgeGoldChk');
  const forgeFringeChk = document.getElementById('forgeFringeChk');
  const forgeFringeWrap = document.getElementById('forgeFringeWrap');
  const forgeOrganicChk = document.getElementById('forgeOrganicChk');
  const forgeStatus = document.getElementById('forgeStatus');
  const saveForgeBtn = document.getElementById('saveForgeBtn');
  const deleteForgeBtn = document.getElementById('deleteForgeBtn');

  let customRugSeq = 1;
  let livePreviewTimer = null;
  const forgeState = {
    mode: 'create',         // 'create' | 'edit'
    previousRugIndex: 0,    // restored on cancel in create mode
    targetIndex: null,      // index in RUGS currently previewing live
    originalSnapshot: null, // saved customParams snapshot for revert on cancel in edit mode
    dirty: false,
    img: null,
    preset: 'tufted',
    shape: 'rect'
  };

  function disposeBundleTextures(bundle) {
    if (!bundle || !bundle.isCustomBundle) return;
    ['albedo', 'normal', 'alpha', 'height', 'goldMask'].forEach(k => {
      if (bundle[k]?.dispose) bundle[k].dispose();
    });
    if (bundle.alpha && bundle.contactShadow?.dispose) {
      bundle.contactShadow.dispose();
    }
  }

  function collectCurrentForgeParams() {
    return {
      img: forgeState.img,
      name: forgeNameInput.value.trim() || `定制地毯 #${customRugSeq}`,
      preset: forgeState.preset,
      shape: forgeState.shape,
      thicknessMult: Number(forgeThickSlider.value) / 100,
      bindingMult: Number(forgeBindSlider.value) / 100,
      reliefStrMult: Number(forgeReliefSlider.value) / 100,
      textileAmt: Number(forgeTextileSlider.value) / 100,
      grainScale: Number(forgeGrainSlider.value) / 100,
      hasGoldMask: forgeGoldChk.checked,
      hasFringe: forgeFringeChk.checked,
      organicWave: forgeOrganicChk.checked,
      bgTolerance: Number(forgeBgTolSlider.value)
    };
  }

  function syncForgeUI() {
    document.querySelectorAll('[data-forge-preset]').forEach(b => {
      b.classList.toggle('active', b.dataset.forgePreset === forgeState.preset);
    });
    document.querySelectorAll('[data-forge-shape]').forEach(b => {
      b.classList.toggle('active', b.dataset.forgeShape === forgeState.shape);
    });
    const isDiecut = forgeState.shape === 'diecut';
    forgeBgTolWrap.style.display = isDiecut ? 'flex' : 'none';
    forgeFringeWrap.style.opacity = isDiecut ? '0.45' : '1';
    forgeFringeChk.disabled = isDiecut;
    if (isDiecut) forgeFringeChk.checked = false;

    document.getElementById('forgeTextileVal').textContent = `${forgeTextileSlider.value}%`;
    document.getElementById('forgeGrainVal').textContent = `${forgeGrainSlider.value}%`;
    document.getElementById('forgeThickVal').textContent = `${forgeThickSlider.value}%`;
    document.getElementById('forgeBindVal').textContent = `${forgeBindSlider.value}%`;
    document.getElementById('forgeReliefVal').textContent = `${forgeReliefSlider.value}%`;
    document.getElementById('forgeBgTolVal').textContent = `${forgeBgTolSlider.value}`;

    saveForgeBtn.disabled = !forgeState.img;
    saveForgeBtn.textContent = forgeState.mode === 'edit' ? '✅ 保存修改' : '✅ 保存入库';
    deleteForgeBtn.style.display = forgeState.mode === 'edit' ? 'inline-flex' : 'none';
  }

  async function applyLiveForge(params, { animatePop = false, markDraft = false } = {}) {
    if (!params?.img) return;
    const t0 = performance.now();

    let rugId;
    let idx = forgeState.targetIndex;
    if (idx !== null && RUGS[idx]) {
      rugId = RUGS[idx].id;
    } else {
      rugId = `custom_${customRugSeq++}`;
    }

    const { rugConfig, assetBundle, stats } = forgeCustomRug({
      ...params,
      id: rugId,
      THREE,
      maxAniso,
      getRoundedContactTex,
      makeShapedContactShadowTex
    });
    rugConfig.isDraft = Boolean(markDraft);

    if (rugCache.has(rugId)) {
      disposeBundleTextures(rugCache.get(rugId));
    }
    rugCache.set(rugId, assetBundle);

    if (idx !== null && RUGS[idx]) {
      RUGS[idx] = rugConfig;
    } else {
      RUGS.push(rugConfig);
      idx = RUGS.length - 1;
      forgeState.targetIndex = idx;
    }

    buildRugDock();
    await showRug(idx, { animatePop, preserveEnv: true });

    const ms = Math.round(performance.now() - t0);
    const extras = [];
    if (params.hasGoldMask) extras.push(`金线 ${stats.goldPct.toFixed(1)}%`);
    if (params.shape === 'diecut') extras.push(`主体 ${stats.fgPct.toFixed(0)}%`);
    forgeStatus.textContent = `✨ 实时 3D 预览已更新 (${ms}ms${extras.length ? ' · ' + extras.join(' · ') : ''})，可直接拖转右侧视角或点「锁边特写」`;
  }

  function scheduleLivePreview(delayMs = 110) {
    if (!forgeState.img) return;
    forgeState.dirty = true;
    clearTimeout(livePreviewTimer);
    forgeStatus.textContent = '⏳ 正在同步 3D 实时预览…';
    livePreviewTimer = setTimeout(() => {
      applyLiveForge(collectCurrentForgeParams(), {
        animatePop: false,
        markDraft: forgeState.mode === 'create'
      }).catch(err => {
        console.error(err);
        forgeStatus.textContent = '预览更新失败，请尝试换图或微调抠图容差';
      });
    }, delayMs);
  }

  function setForgeImage(img, fileLabel = '', triggerLive = true) {
    forgeState.img = img;
    forgePreviewImg.src = img.src;
    forgeDropzone.classList.add('has-image');
    forgeFileMeta.style.display = 'block';
    forgeFileMeta.textContent = `${img.naturalWidth || img.width} × ${img.naturalHeight || img.height} px · 点击可重新换图`;
    if (!forgeNameInput.value.trim()) {
      const clean = fileLabel.replace(/\.[^.]+$/, '').slice(0, 14);
      forgeNameInput.value = clean || `定制地毯 #${customRugSeq}`;
    }
    syncForgeUI();
    if (triggerLive) {
      forgeState.dirty = true;
      applyLiveForge(collectCurrentForgeParams(), {
        animatePop: true,
        markDraft: forgeState.mode === 'create'
      }).catch(err => {
        console.error(err);
        forgeStatus.textContent = '预览生成失败，请换一张图片试试';
      });
    }
  }

  function loadForgeFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      forgeStatus.textContent = '请上传有效的图片文件（JPG / PNG / WebP）';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setForgeImage(img, file.name || '', true);
      img.onerror = () => { forgeStatus.textContent = '图片读取失败，请换一张试试'; };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  async function openForgeDrawer(editIndex = null) {
    // If already open with an unsaved draft, cleanly discard previous session first
    if (forgeDrawer.classList.contains('open')) {
      await cancelForgeDrawer({ restorePrev: false });
    }
    clearTimeout(livePreviewTimer);
    forgeState.previousRugIndex = getActiveRugIndex();
    forgeState.dirty = false;

    if (editIndex !== null && RUGS[editIndex]?.customParams) {
      const p = RUGS[editIndex].customParams;
      forgeState.mode = 'edit';
      forgeState.targetIndex = editIndex;
      forgeState.originalSnapshot = { ...p };
      forgeState.preset = p.preset;
      forgeState.shape = p.shape;
      forgeNameInput.value = p.name;
      forgeThickSlider.value = Math.round(p.thicknessMult * 100);
      forgeBindSlider.value = Math.round(p.bindingMult * 100);
      forgeReliefSlider.value = Math.round(p.reliefStrMult * 100);
      forgeTextileSlider.value = Math.round((p.textileAmt ?? 1.0) * 100);
      forgeGrainSlider.value = Math.round((p.grainScale ?? 1.0) * 100);
      forgeBgTolSlider.value = p.bgTolerance;
      forgeGoldChk.checked = p.hasGoldMask;
      forgeFringeChk.checked = p.hasFringe;
      forgeOrganicChk.checked = p.organicWave;
      setForgeImage(p.img, p.name, false);
      if (getActiveRugIndex() !== editIndex) await showRug(editIndex);
      forgeStatus.textContent = '已进入实时编辑模式：改动任意材质/滑块都会在右侧 3D 实时生效';
    } else {
      forgeState.mode = 'create';
      forgeState.targetIndex = null;
      forgeState.originalSnapshot = null;
      forgeState.img = null;
      forgeState.preset = 'tufted';
      forgeState.shape = 'rect';
      forgeDropzone.classList.remove('has-image');
      forgePreviewImg.removeAttribute('src');
      forgeFileMeta.style.display = 'none';
      forgeNameInput.value = '';
      forgeThickSlider.value = 100;
      forgeBindSlider.value = 100;
      forgeReliefSlider.value = 100;
      forgeTextileSlider.value = 100;
      forgeGrainSlider.value = 100;
      forgeBgTolSlider.value = 36;
      forgeGoldChk.checked = false;
      forgeFringeChk.checked = false;
      forgeOrganicChk.checked = true;
      forgeFileInput.value = '';
      forgeStatus.textContent = '上传或粘贴平面图，右侧 3D 舞台会立即实时预览效果';
    }

    syncForgeUI();
    forgeDrawer.classList.add('open');
    document.body.classList.add('forge-open');
  }

  function hideForgeDrawer() {
    clearTimeout(livePreviewTimer);
    forgeDrawer.classList.remove('open');
    document.body.classList.remove('forge-open');
  }

  async function cancelForgeDrawer({ restorePrev = true } = {}) {
    clearTimeout(livePreviewTimer);
    const mode = forgeState.mode;
    const tIdx = forgeState.targetIndex;
    const prevIdx = forgeState.previousRugIndex;
    const snap = forgeState.originalSnapshot;
    const wasDirty = forgeState.dirty;

    hideForgeDrawer();
    forgeState.targetIndex = null;
    forgeState.originalSnapshot = null;
    forgeState.dirty = false;

    if (mode === 'create' && tIdx !== null && RUGS[tIdx]?.isDraft) {
      const draftId = RUGS[tIdx].id;
      if (rugCache.has(draftId)) {
        disposeBundleTextures(rugCache.get(draftId));
        rugCache.delete(draftId);
      }
      RUGS.splice(tIdx, 1);
      buildRugDock();
      if (restorePrev) {
        const safeIdx = Math.max(0, Math.min(prevIdx, RUGS.length - 1));
        await showRug(safeIdx);
      }
    } else if (mode === 'edit' && wasDirty && snap && tIdx !== null && RUGS[tIdx]) {
      // Revert edited custom rug cleanly back to its original snapshot!
      forgeState.targetIndex = tIdx;
      await applyLiveForge(snap, { animatePop: false, markDraft: false });
      forgeState.targetIndex = null;
    }
    if (IS_STUDIO_MODE) syncStudioPreviewState();
  }

  async function saveForgeDrawer() {
    if (!forgeState.img) return;
    clearTimeout(livePreviewTimer);
    const params = collectCurrentForgeParams();
    await applyLiveForge(params, { animatePop: false, markDraft: false });
    const savedIdx = forgeState.targetIndex;
    if (savedIdx !== null && RUGS[savedIdx]) {
      const rug = RUGS[savedIdx];
      rug.isDraft = false;
      // Persist cleanly into browser IndexedDB so custom rugs survive page reloads!
      const imageDataUrl = encodeImageForStorage(params.img, params.shape);
      await saveCustomRugRecord({
        id: rug.id,
        name: params.name,
        preset: params.preset,
        shape: params.shape,
        thicknessMult: params.thicknessMult,
        bindingMult: params.bindingMult,
        reliefStrMult: params.reliefStrMult,
        textileAmt: params.textileAmt,
        grainScale: params.grainScale,
        hasGoldMask: params.hasGoldMask,
        hasFringe: params.hasFringe,
        organicWave: params.organicWave,
        bgTolerance: params.bgTolerance,
        imageDataUrl,
        createdAt: rug.createdAt || Date.now()
      });
    }
    hideForgeDrawer();
    forgeState.targetIndex = null;
    forgeState.originalSnapshot = null;
    forgeState.dirty = false;
    buildRugDock();
    if (savedIdx !== null && RUGS[savedIdx]) {
      updateInfoUI(RUGS[savedIdx], savedIdx);
      const dock = document.getElementById('rugDock');
      dock?.scrollTo({ top: dock.scrollHeight, behavior: 'smooth' });
    }
  }

  async function deleteCustomRug(idx) {
    const rug = RUGS[idx];
    if (!rug || !rug.isCustom) return;

    // If deleting the rug currently open in the drawer, close drawer cleanly first
    if (forgeDrawer.classList.contains('open') && forgeState.targetIndex === idx) {
      hideForgeDrawer();
      forgeState.targetIndex = null;
      forgeState.originalSnapshot = null;
      forgeState.dirty = false;
    }

    if (rugCache.has(rug.id)) {
      disposeBundleTextures(rugCache.get(rug.id));
      rugCache.delete(rug.id);
    }
    if (napCache.has(rug.id)) {
      napCache.get(rug.id).dispose();
      napCache.delete(rug.id);
    }
    if (washCache.has(rug.id)) {
      washCache.get(rug.id).dispose();
      washCache.delete(rug.id);
    }
    if (debrisCache.has(rug.id)) {
      debrisCache.get(rug.id).field.dispose();
      debrisCache.delete(rug.id);
    }
    deleteCustomRugRecord(rug.id).catch(() => {});
    if (hasSavedStageOverride(rug.id)) {
      stageStore.deleteOverride(rug.id);
    }

    const activeIdx = getActiveRugIndex();
    const wasActive = (idx === activeIdx);
    RUGS.splice(idx, 1);

    if (forgeState.targetIndex !== null && forgeState.targetIndex > idx) {
      forgeState.targetIndex--;
    }

    const nextActive = Math.max(0, Math.min(wasActive ? idx - 1 : (activeIdx > idx ? activeIdx - 1 : activeIdx), RUGS.length - 1));
    setActiveRugIndex(nextActive);
    buildRugDock();

    if (wasActive) {
      await showRug(nextActive);
    } else {
      updateInfoUI(RUGS[nextActive], nextActive);
    }
  }

  async function restoreSavedCustomRugs() {
    const records = await loadAllCustomRugRecords();
    if (!records.length) return;
    for (const rec of records) {
      const m = /^custom_(\d+)$/.exec(rec.id || '');
      if (m) customRugSeq = Math.max(customRugSeq, Number(m[1]) + 1);
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = rec.imageDataUrl;
      }).catch(() => null);
      if (!img) continue;

      const { rugConfig, assetBundle } = forgeCustomRug({
        img,
        id: rec.id,
        name: rec.name,
        preset: rec.preset || 'tufted',
        shape: rec.shape || 'rect',
        thicknessMult: rec.thicknessMult ?? 1.0,
        bindingMult: rec.bindingMult ?? 1.0,
        reliefStrMult: rec.reliefStrMult ?? 1.0,
        textileAmt: rec.textileAmt ?? 1.0,
        grainScale: rec.grainScale ?? 1.0,
        hasGoldMask: Boolean(rec.hasGoldMask),
        hasFringe: Boolean(rec.hasFringe),
        organicWave: rec.organicWave !== false,
        bgTolerance: rec.bgTolerance ?? 36,
        THREE,
        maxAniso,
        getRoundedContactTex,
        makeShapedContactShadowTex
      });
      rugConfig.createdAt = rec.createdAt || Date.now();
      rugCache.set(rugConfig.id, assetBundle);
      RUGS.push(rugConfig);
    }
    buildRugDock();
    if (REQUESTED_RUG_ID && RUGS[getActiveRugIndex()]?.id !== REQUESTED_RUG_ID) {
      const customIdx = RUGS.findIndex(r => r.id === REQUESTED_RUG_ID);
      if (customIdx >= 0 && (IS_STUDIO_MODE || getEffectiveStage(RUGS[customIdx]).published !== false)) {
        await showRug(customIdx, { animatePop: false });
      }
    }
  }

  document.getElementById('openForgeTopBtn')?.addEventListener('click', () => openForgeDrawer(null));
  document.getElementById('editCustomBtn')?.addEventListener('click', () => {
    const idx = getActiveRugIndex();
    if (RUGS[idx]?.isCustom) openForgeDrawer(idx);
  });
  document.getElementById('deleteCustomBtn')?.addEventListener('click', () => {
    const idx = getActiveRugIndex();
    if (RUGS[idx]?.isCustom) deleteCustomRug(idx);
  });
  if (deleteForgeBtn) {
    deleteForgeBtn.onclick = () => {
      if (forgeState.mode === 'edit' && forgeState.targetIndex !== null) {
        deleteCustomRug(forgeState.targetIndex);
      }
    };
  }
  document.getElementById('closeForgeBtn')?.addEventListener('click', () => cancelForgeDrawer({ restorePrev: true }));
  document.getElementById('cancelForgeBtn')?.addEventListener('click', () => cancelForgeDrawer({ restorePrev: true }));
  if (saveForgeBtn) saveForgeBtn.onclick = saveForgeDrawer;

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && forgeDrawer?.classList.contains('open')) {
      cancelForgeDrawer({ restorePrev: true });
    }
  });

  // Clipboard paste support while drawer is open!
  window.addEventListener('paste', e => {
    if (!forgeDrawer?.classList.contains('open')) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) loadForgeFile(file);
        break;
      }
    }
  });

  forgeDropzone?.addEventListener('click', () => forgeFileInput.click());
  forgeDropzone?.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); forgeFileInput.click(); }
  });
  forgeFileInput?.addEventListener('change', e => {
    if (e.target.files?.[0]) loadForgeFile(e.target.files[0]);
  });
  forgeDropzone?.addEventListener('dragover', e => {
    e.preventDefault();
    forgeDropzone.classList.add('dragover');
  });
  forgeDropzone?.addEventListener('dragleave', () => forgeDropzone.classList.remove('dragover'));
  forgeDropzone?.addEventListener('drop', e => {
    e.preventDefault();
    forgeDropzone.classList.remove('dragover');
    if (e.dataTransfer?.files?.[0]) loadForgeFile(e.dataTransfer.files[0]);
  });

  document.querySelectorAll('[data-forge-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      forgeState.preset = btn.dataset.forgePreset;
      if (forgeState.preset === 'velvet') {
        forgeGoldChk.checked = true;
        forgeFringeChk.checked = false;
      } else if (forgeState.preset === 'persian') {
        forgeGoldChk.checked = false;
        if (forgeState.shape === 'rect') forgeFringeChk.checked = true;
      } else {
        forgeGoldChk.checked = false;
        forgeFringeChk.checked = false;
      }
      syncForgeUI();
      scheduleLivePreview(20);
    });
  });

  document.querySelectorAll('[data-forge-shape]').forEach(btn => {
    btn.addEventListener('click', () => {
      forgeState.shape = btn.dataset.forgeShape;
      syncForgeUI();
      scheduleLivePreview(25);
    });
  });

  [forgeTextileSlider, forgeGrainSlider, forgeThickSlider, forgeBindSlider, forgeReliefSlider, forgeBgTolSlider].forEach(sl => {
    sl?.addEventListener('input', () => {
      syncForgeUI();
      scheduleLivePreview(120);
    });
  });

  [forgeGoldChk, forgeFringeChk, forgeOrganicChk].forEach(chk => {
    chk?.addEventListener('change', () => {
      syncForgeUI();
      scheduleLivePreview(25);
    });
  });

  forgeNameInput?.addEventListener('input', () => {
    forgeState.dirty = true;
    if (forgeState.targetIndex !== null && RUGS[forgeState.targetIndex]) {
      const nextName = forgeNameInput.value.trim() || RUGS[forgeState.targetIndex].name;
      RUGS[forgeState.targetIndex].name = nextName;
      RUGS[forgeState.targetIndex].short = nextName.slice(0, 6);
      if (RUGS[forgeState.targetIndex].customParams) {
        RUGS[forgeState.targetIndex].customParams.name = nextName;
      }
      buildRugDock();
    }
  });

  return {
    openForgeDrawer,
    cancelForgeDrawer,
    deleteCustomRug,
    restoreSavedCustomRugs,
    isForgeOpen: () => Boolean(forgeDrawer?.classList.contains('open')),
    getTargetIndex: () => forgeState.targetIndex
  };
}
