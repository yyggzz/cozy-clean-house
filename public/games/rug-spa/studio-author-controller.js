// =========================================================
// COZY CLEAN HOUSE — Developer Studio Stage, Material & Dirt Authoring Controller
// Extracted from rug-spa-app.js to isolate studio-only UI controls cleanly.
// =========================================================

export function createStudioAuthorController(ctx) {
  const {
    IS_STUDIO_MODE,
    DEFAULT_STAGE_CONFIG,
    RUGS,
    stageStore,
    getActiveRugIndex,
    getWorkingStage,
    setWorkingStage,
    isStageDirty,
    setStageDirty,
    getActiveWashSurface,
    getActiveDebrisField,
    getDefaultStageForRug,
    getEffectiveStage,
    hasSavedStageOverride,
    applyStageEnvironment,
    applyStageDirtToRug,
    applyFloorPreset,
    applyReliefValue,
    applyPileLengthValue,
    applyPileGrainValue,
    applySheenMultValue,
    setLightPreset,
    setSunAngleDeg,
    updateLighting,
    syncContactShadowOffset,
    recomputeActiveWashStats,
    syncWashProgressUI,
    buildRugDock,
    showStageToast,
    isForgeOpen
  } = ctx;

  let studioDesignTab = 'material'; // 'material' (clean rug + texture/light) | 'dirt' (live dirty preview + publish)

  const studioPaneMaterial = document.getElementById('studioPaneMaterial');
  const studioPaneDirt = document.getElementById('studioPaneDirt');
  const studioPreviewLabel = document.getElementById('studioPreviewLabel');
  const stageSaveDot = document.getElementById('stageSaveDot');
  const dirtMudSlider = document.getElementById('dirtMudSlider');
  const dirtStainSlider = document.getElementById('dirtStainSlider');
  const dirtGrimeSlider = document.getElementById('dirtGrimeSlider');
  const dirtDustSlider = document.getElementById('dirtDustSlider');
  const dirtDebrisSlider = document.getElementById('dirtDebrisSlider');
  const stageSetCamBtn = document.getElementById('stageSetCamBtn');
  const stagePublishedChk = document.getElementById('stagePublishedChk');

  function syncStudioPreviewState() {
    const activeWashSurface = getActiveWashSurface();
    if (!IS_STUDIO_MODE || !activeWashSurface) return;
    const rug = RUGS[getActiveRugIndex()];
    const activeDebrisField = getActiveDebrisField();
    if (studioDesignTab === 'material' || isForgeOpen() || rug?.isDraft) {
      activeWashSurface.resetClean();
      if (activeDebrisField) activeDebrisField.clearAll();
      recomputeActiveWashStats();
      syncWashProgressUI(false);
    } else {
      applyStageDirtToRug(getWorkingStage());
    }
  }

  function setStudioDesignTab(nextTab) {
    if (!IS_STUDIO_MODE) return;
    studioDesignTab = nextTab === 'dirt' ? 'dirt' : 'material';
    document.querySelectorAll('[data-studio-tab]').forEach(btn => {
      const isActive = btn.dataset.studioTab === studioDesignTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    if (studioPaneMaterial) studioPaneMaterial.classList.toggle('hidden', studioDesignTab !== 'material');
    if (studioPaneDirt) studioPaneDirt.classList.toggle('hidden', studioDesignTab !== 'dirt');
    if (studioPreviewLabel) {
      studioPreviewLabel.textContent = studioDesignTab === 'material' ? '✨ 洁净原貌预览' : '🧪 实时脏污预览';
    }
    syncStudioPreviewState();
  }

  function syncStageAuthorUI() {
    if (!IS_STUDIO_MODE) return;
    const st = getWorkingStage() || DEFAULT_STAGE_CONFIG;
    const mudPct = Math.round((st.mud ?? 1.0) * 100);
    const stainPct = Math.round((st.stain ?? 1.0) * 100);
    const grimePct = Math.round((st.grime ?? 1.0) * 100);
    const dustPct = Math.round((st.dust ?? 1.0) * 100);
    const debrisPct = Math.round((st.debrisDensity ?? 0.92) * 100);

    if (dirtMudSlider) dirtMudSlider.value = String(mudPct);
    if (dirtStainSlider) dirtStainSlider.value = String(stainPct);
    if (dirtGrimeSlider) dirtGrimeSlider.value = String(grimePct);
    if (dirtDustSlider) dirtDustSlider.value = String(dustPct);
    if (dirtDebrisSlider) dirtDebrisSlider.value = String(debrisPct);

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('dirtMudVal', `${mudPct}%`);
    setTxt('dirtStainVal', `${stainPct}%`);
    setTxt('dirtGrimeVal', `${grimePct}%`);
    setTxt('dirtDustVal', `${dustPct}%`);
    setTxt('dirtDebrisVal', `${debrisPct}%`);

    if (stageSetCamBtn) {
      stageSetCamBtn.textContent = st.defaultCam === 'top' ? '📐 默认: 俯视' : '📐 默认: 立体';
    }
    if (stagePublishedChk) {
      stagePublishedChk.checked = st.published !== false;
    }
    if (stageSaveDot) {
      if (isStageDirty()) {
        stageSaveDot.textContent = '未保存';
        stageSaveDot.classList.remove('saved');
      } else {
        const curRug = RUGS[getActiveRugIndex()];
        stageSaveDot.textContent = hasSavedStageOverride(curRug?.id) ? '已保存' : '预设';
        stageSaveDot.classList.add('saved');
      }
    }
  }

  function markStageDirty() {
    if (!IS_STUDIO_MODE) return;
    setStageDirty(true);
    syncStageAuthorUI();
  }

  function saveCurrentStageConfig(silent = false) {
    const rug = RUGS[getActiveRugIndex()];
    if (!rug || rug.isDraft) return;
    stageStore.saveOverride(rug.id, getWorkingStage());
    setStageDirty(false);
    syncStageAuthorUI();
    buildRugDock();
    if (!silent) {
      showStageToast(`💾 已保存「${rug.short}」的质感与脏污配置`);
    }
  }

  if (IS_STUDIO_MODE) {
    document.querySelectorAll('[data-studio-tab]').forEach(btn => {
      btn.addEventListener('click', () => setStudioDesignTab(btn.dataset.studioTab));
    });

    let dirtLiveTimer = null;
    const scheduleDirtApply = () => {
      clearTimeout(dirtLiveTimer);
      dirtLiveTimer = setTimeout(() => {
        if (studioDesignTab === 'dirt') {
          applyStageDirtToRug(getWorkingStage());
        }
      }, 45);
    };

    const bindDirtSlider = (slider, field, valId) => {
      if (!slider) return;
      slider.addEventListener('input', () => {
        const pct = Number(slider.value);
        getWorkingStage()[field] = pct / 100;
        const el = document.getElementById(valId);
        if (el) el.textContent = `${pct}%`;
        markStageDirty();
        scheduleDirtApply();
      });
    };
    bindDirtSlider(dirtMudSlider, 'mud', 'dirtMudVal');
    bindDirtSlider(dirtStainSlider, 'stain', 'dirtStainVal');
    bindDirtSlider(dirtGrimeSlider, 'grime', 'dirtGrimeVal');
    bindDirtSlider(dirtDustSlider, 'dust', 'dirtDustVal');
    bindDirtSlider(dirtDebrisSlider, 'debrisDensity', 'dirtDebrisVal');

    document.getElementById('stageRollSeedBtn')?.addEventListener('click', () => {
      const ws = getWorkingStage();
      ws.dirtSeed = Number((Math.random() * 500 + 1).toFixed(2));
      markStageDirty();
      if (studioDesignTab === 'dirt') applyStageDirtToRug(ws);
    });

    stageSetCamBtn?.addEventListener('click', () => {
      const ws = getWorkingStage();
      const curCam = document.querySelector('[data-cam].active')?.dataset.cam;
      ws.defaultCam = curCam === 'top' ? 'top' : (ws.defaultCam === 'top' ? 'front' : 'top');
      const targetBtn = document.querySelector(`[data-cam="${ws.defaultCam}"]`);
      if (targetBtn) targetBtn.click();
      markStageDirty();
    });

    stagePublishedChk?.addEventListener('change', () => {
      getWorkingStage().published = stagePublishedChk.checked;
      markStageDirty();
    });

    document.getElementById('stageSaveBtn')?.addEventListener('click', () => {
      saveCurrentStageConfig(false);
    });

    document.getElementById('stageResetBtn')?.addEventListener('click', () => {
      const rug = RUGS[getActiveRugIndex()];
      if (!rug) return;
      stageStore.deleteOverride(rug.id);
      const nextStage = { ...getDefaultStageForRug(rug) };
      setWorkingStage(nextStage);
      setStageDirty(false);
      applyStageEnvironment(nextStage);
      syncStudioPreviewState();
      syncStageAuthorUI();
      buildRugDock();
      showStageToast(`↺ 已恢复「${rug.short}」为默认预设`);
    });

    document.getElementById('previewPlayerBtn')?.addEventListener('click', () => {
      if (isStageDirty()) saveCurrentStageConfig(true);
      const rug = RUGS[getActiveRugIndex()];
      const ws = getWorkingStage();
      const canTarget = rug && !rug.isDraft && ws.published !== false;
      const url = canTarget ? `./index.html?rug=${encodeURIComponent(rug.id)}` : './index.html';
      window.open(url, '_blank', 'noopener');
      if (rug && ws.published === false) {
        showStageToast('💡 本毯未勾选「上架到玩家页」，玩家页将显示已上架地毯');
      }
    });

    document.getElementById('exportAllStageBtn')?.addEventListener('click', async () => {
      if (isStageDirty()) saveCurrentStageConfig(true);
      const out = {};
      RUGS.forEach(r => {
        if (r.isDraft) return;
        out[r.id] = getEffectiveStage(r);
      });
      const text = JSON.stringify(out, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        showStageToast(`📋 已复制全部 ${Object.keys(out).length} 张地毯配置 JSON`);
      } catch (_) {
        window.prompt('复制以下配置 JSON（可直接用于更新 rug-catalog.js）：', text);
      }
    });
  }

  document.querySelectorAll('[data-light]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!IS_STUDIO_MODE) return;
      setLightPreset(btn.dataset.light);
      getWorkingStage().light = btn.dataset.light;
      updateLighting();
      document.querySelectorAll('[data-light]').forEach(b => b.classList.toggle('active', b === btn));
      markStageDirty();
    });
  });

  document.querySelectorAll('[data-floor]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!IS_STUDIO_MODE) return;
      getWorkingStage().floor = btn.dataset.floor;
      applyFloorPreset(btn.dataset.floor, false).catch(err => console.warn('[Floor] Switch failed:', err));
      markStageDirty();
    });
  });

  document.getElementById('sunAngleSlider')?.addEventListener('input', e => {
    if (!IS_STUDIO_MODE) return;
    const deg = Number(e.target.value);
    setSunAngleDeg(deg);
    getWorkingStage().sunAngle = deg;
    const sunVal = document.getElementById('sunVal');
    if (sunVal) sunVal.textContent = `${deg}°`;
    updateLighting();
    syncContactShadowOffset();
    markStageDirty();
  });

  document.getElementById('reliefSlider')?.addEventListener('input', e => {
    if (!IS_STUDIO_MODE) return;
    const pct = Number(e.target.value);
    getWorkingStage().relief = pct / 100;
    applyReliefValue(pct / 100);
    markStageDirty();
  });

  document.getElementById('pileLengthSlider')?.addEventListener('input', e => {
    if (!IS_STUDIO_MODE) return;
    const pct = Number(e.target.value);
    getWorkingStage().pileLength = pct / 100;
    applyPileLengthValue(pct / 100);
    markStageDirty();
  });

  document.getElementById('pileGrainSlider')?.addEventListener('input', e => {
    if (!IS_STUDIO_MODE) return;
    const pct = Number(e.target.value);
    getWorkingStage().pileGrain = pct / 100;
    applyPileGrainValue(pct / 100);
    markStageDirty();
  });

  document.getElementById('sheenMultSlider')?.addEventListener('input', e => {
    if (!IS_STUDIO_MODE) return;
    const pct = Number(e.target.value);
    getWorkingStage().sheenMult = pct / 100;
    applySheenMultValue(pct / 100);
    markStageDirty();
  });

  return {
    getStudioDesignTab: () => studioDesignTab,
    syncStudioPreviewState,
    setStudioDesignTab,
    syncStageAuthorUI,
    markStageDirty,
    saveCurrentStageConfig
  };
}
