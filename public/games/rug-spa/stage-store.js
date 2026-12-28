/**
 * Per-Rug Stage & Authoring Persistence Store
 *
 * Manages per-rug environment, pile texture, dirt recipe, and publish overrides
 * in localStorage so Developer Studio edits flow seamlessly into Player Mode.
 * Designed as the single storage entry point for future Milestone B/C player saves.
 */

export const STAGE_STORAGE_KEY = 'cozy_clean_rug_stage_v1';
export const FLOOR_KEY = 'cozy_clean_floor';
export const THEME_KEY = 'cozy_clean_theme';

export function hashStringSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Number((((h >>> 0) % 997) / 17.0 + 1.3).toFixed(2));
}

export function createStageStore(defaultStageConfig) {
  let overrides = {};
  try {
    const raw = localStorage.getItem(STAGE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') overrides = parsed;
    }
  } catch (_) {}

  function persist() {
    try {
      localStorage.setItem(STAGE_STORAGE_KEY, JSON.stringify(overrides));
    } catch (_) {}
  }

  function getDefaultStageForRug(rug) {
    const base = {
      ...defaultStageConfig,
      dirtSeed: hashStringSeed(rug?.id || 'rug'),
      published: rug?.isCustom ? false : true
    };
    return { ...base, ...(rug?.stage || {}) };
  }

  function getEffectiveStage(rug) {
    const def = getDefaultStageForRug(rug);
    const ov = rug?.id ? overrides[rug.id] : null;
    return ov ? { ...def, ...ov } : def;
  }

  function hasOverride(rugId) {
    return Boolean(rugId && Object.prototype.hasOwnProperty.call(overrides, rugId));
  }

  function saveOverride(rugId, workingStage) {
    if (!rugId || !workingStage) return;
    overrides[rugId] = {
      floor: workingStage.floor,
      light: workingStage.light,
      sunAngle: Math.round(workingStage.sunAngle),
      relief: Number((workingStage.relief ?? 1.0).toFixed(2)),
      pileLength: Number((workingStage.pileLength ?? 1.0).toFixed(2)),
      pileGrain: Number((workingStage.pileGrain ?? 1.0).toFixed(2)),
      sheenMult: Number((workingStage.sheenMult ?? 1.0).toFixed(2)),
      defaultCam: workingStage.defaultCam === 'top' ? 'top' : 'front',
      dirtSeed: Number((workingStage.dirtSeed ?? 12.4).toFixed(2)),
      dirtIntensity: Number((workingStage.dirtIntensity ?? 0.94).toFixed(2)),
      mud: Number((workingStage.mud ?? 1.0).toFixed(2)),
      stain: Number((workingStage.stain ?? 1.0).toFixed(2)),
      grime: Number((workingStage.grime ?? 1.0).toFixed(2)),
      dust: Number((workingStage.dust ?? 1.0).toFixed(2)),
      debrisDensity: Number((workingStage.debrisDensity ?? 0.92).toFixed(2)),
      published: Boolean(workingStage.published)
    };
    persist();
  }

  function deleteOverride(rugId) {
    if (!rugId) return;
    delete overrides[rugId];
    persist();
  }

  return {
    getDefaultStageForRug,
    getEffectiveStage,
    hasOverride,
    saveOverride,
    deleteOverride
  };
}
