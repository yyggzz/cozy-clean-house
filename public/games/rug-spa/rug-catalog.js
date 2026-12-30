// =========================================================
// COZY CLEAN HOUSE — RUG SPA MATERIAL PRESETS & CATALOG
// Single source of truth for all 3 PBR material pipelines
// and data-driven rug entries. Adding a new rug only needs
// a 6–8 line entry in RUG_ENTRIES!
// =========================================================

export const DETAIL_SPECS = {
  tufted: {
    height: '../../assets/textures/detail/tufted_height.webp',
    normal: '../../assets/textures/detail/tufted_normal.webp'
  },
  velvet: {
    height: '../../assets/textures/detail/velvet_height.webp',
    normal: '../../assets/textures/detail/velvet_normal.webp'
  },
  persian: {
    height: '../../assets/textures/detail/persian_height.webp',
    normal: '../../assets/textures/detail/persian_normal.webp'
  }
};

export const OVERLOCK_SPEC = {
  albedo: '../../assets/textures/detail/overlock_albedo.webp',
  height: '../../assets/textures/detail/overlock_height.webp',
  normal: '../../assets/textures/detail/overlock_normal.webp'
};

/**
 * Reusable physical material baselines.
 * All physical scales (detailDensity, thickness, bindingRadius, stitch pitch)
 * are calibrated in world units (1 unit ≈ 53 cm) so rugs of any size/aspect
 * keep identical real-world wool grain & yarn stitch proportions.
 */
export const MATERIAL_PRESETS = {
  tufted: {
    pipeline: 'tufted',
    matType: 0,
    defaultTag: '簇绒管线 · 3D 立体锁边',
    thickness: 0.082,
    cornerRadius: 0.052,
    bevelWidth: 0.042,
    edgeFuzz: 0.0014,
    bindingRadius: 0.044,
    bindingStitchFreq: 1.48,
    bindingOrganic: 0.011,
    stitchBump: 0.0042,
    detailDensity: 0.933, // tiles per world unit -> 4.5x3.0 => [4.2, 2.8]
    pomScale: 0.009,
    detailNormalStr: 1.05,
    macroNormalStr: 0.88,
    detailAoStr: 0.24,
    sheen: 0.62,
    sheenColorHex: 0xfff5e4,
    diecutOverrides: {
      defaultTag: '簇绒管线 · 3D 异形锁边',
      cornerRadius: 0.0,
      bevelWidth: 0.032,
      edgeFuzz: 0.05,
      bindingRadius: 0.040,
      bindingStitchFreq: 1.56,
      bindingOrganic: 0.004,
      stitchBump: 0.0038
    }
  },

  velvet: {
    pipeline: 'velvet',
    matType: 1,
    defaultTag: '丝绒管线 · 精工滚边',
    thickness: 0.038,
    cornerRadius: 0.024,
    bevelWidth: 0.024,
    edgeFuzz: 0.0005,
    bindingRadius: 0.021,
    bindingStitchFreq: 2.55,
    bindingOrganic: 0.004,
    stitchBump: 0.0018,
    detailDensity: 1.111, // tiles per world unit -> 4.5x3.0 => [5.0, 3.33]
    pomScale: 0.0028,
    detailNormalStr: 0.52,
    macroNormalStr: 0.52,
    detailAoStr: 0.11,
    sheen: 1.0,
    sheenColorHex: 0x7ac4ff,
    diecutOverrides: {
      defaultTag: '丝绒管线 · 异形滚边',
      cornerRadius: 0.0,
      bevelWidth: 0.020,
      bindingRadius: 0.020,
      bindingStitchFreq: 2.60,
      bindingOrganic: 0.003,
      stitchBump: 0.0016
    }
  },

  persian: {
    pipeline: 'persian',
    matType: 2,
    defaultTag: '波斯管线 · 手工包边流苏',
    thickness: 0.042,
    cornerRadius: 0.014,
    bevelWidth: 0.022,
    edgeFuzz: 0.0005,
    bindingRadius: 0.020,
    bindingStitchFreq: 2.35,
    bindingOrganic: 0.007,
    stitchBump: 0.0018,
    detailDensity: 1.222, // tiles per world unit -> 4.5x3.0 => [5.5, 3.67]
    pomScale: 0.006,
    detailNormalStr: 0.98,
    macroNormalStr: 0.62,
    detailAoStr: 0.22,
    sheen: 0.48,
    sheenColorHex: 0xffe0be,
    diecutOverrides: {
      defaultTag: '波斯管线 · 异形编织',
      cornerRadius: 0.0,
      bindingRadius: 0.019,
      bindingOrganic: 0.004
    }
  }
};

/**
 * Default per-rug stage & dirt level configuration.
 * Tunable per rug inside studio.html and locked automatically in the public player page.
 */
export const DEFAULT_STAGE_CONFIG = {
  floor: 'terrazzo',
  light: 'morning',
  sunAngle: 38,
  relief: 1.0,
  pileLength: 1.0,
  pileGrain: 1.0,
  sheenMult: 1.0,
  defaultCam: 'front',
  dirtSeed: 12.4,
  dirtIntensity: 0.94,
  mud: 1.0,
  stain: 1.0,
  grime: 1.0,
  dust: 1.0,
  debrisDensity: 0.92,
  published: true
};

/**
 * Concise rug catalog — adding a new rug only requires adding an entry here
 * after running `scripts/process_rug.py`.
 */
export const RUG_ENTRIES = [
  {
    id: 'cat',
    name: '治愈橘猫簇绒毯',
    short: '橘猫簇绒',
    preset: 'tufted',
    shape: 'rect',
    size: [4.5, 3.0],
    hasHeight: true,
    desc: '真 3D 雕刻厚垫 + 多部件立体拷边毛线环 + 底层防滑帆布背衬：斜绞羊毛锁边饱满卷入底部，自然垂落微起伏。',
    stage: {
      floor: 'oak',
      light: 'morning',
      sunAngle: 38,
      relief: 1.0,
      defaultCam: 'front',
      dirtSeed: 18.5,
      dirtIntensity: 0.92,
      mud: 0.56,
      stain: 1.15,
      grime: 0.65,
      dust: 0.92,
      debrisDensity: 0.88,
      debrisProfile: 'pet',
      stainHue: 'coffee',
      published: true
    }
  },
  {
    id: 'bear',
    name: '发芽小熊异形毯',
    short: '发芽小熊',
    preset: 'tufted',
    shape: 'diecut',
    size: [3.9, 3.9],
    hasHeight: true,
    desc: '沿小熊与嫩芽真实轮廓扫描生成的 3D 立体包边毛线环 + 隐藏帆布底衬：耳朵与圆脸边缘全程柔暖米白羊毛密实拷边。',
    overrides: {
      bindingRadius: 0.028,
      stitchBump: 0.0022,
      bindingTintHex: 0xf2e7d5,
      bindingTintAmt: 0.76
    },
    stage: {
      floor: 'terrazzo',
      light: 'morning',
      sunAngle: 44,
      relief: 1.0,
      defaultCam: 'front',
      dirtSeed: 31.2,
      dirtIntensity: 0.86,
      mud: 0.42,
      stain: 0.95,
      grime: 0.45,
      dust: 0.76,
      debrisDensity: 0.82,
      debrisProfile: 'playroom',
      stainHue: 'berry',
      protectCenter: true,
      published: true
    }
  },
  {
    id: 'artdeco',
    name: 'Art Deco 蓝金丝绒毯',
    short: '午夜蓝丝绒',
    preset: 'velvet',
    shape: 'rect',
    size: [4.5, 3.0],
    hasGoldMask: true,
    assetVer: 3,
    desc: '真丝天鹅绒 + 金线金属反光分离遮罩，配以纤细精致的午夜蓝缎面密针锁边滚条，柔光扫过丝滑利落。',
    stage: {
      floor: 'slate',
      light: 'studio',
      sunAngle: 52,
      relief: 1.0,
      defaultCam: 'front',
      dirtSeed: 47.6,
      dirtIntensity: 0.90,
      mud: 0.28,
      stain: 1.22,
      grime: 0.78,
      dust: 1.02,
      debrisDensity: 0.78,
      debrisProfile: 'salon',
      stainHue: 'wine',
      published: true
    }
  },
  {
    id: 'retro',
    name: '复古波普波浪格毯',
    short: '波普波浪格',
    preset: 'tufted',
    shape: 'rect',
    size: [4.5, 3.0],
    hasHeight: true,
    materialTag: '簇绒管线 · 配色锁边',
    desc: '厚实雕塑剪花簇绒 + 分段随色 3D 粗羊毛锁边：每段毛线环自动衔接边缘波浪色块，底部内卷贴地自然成影。',
    overrides: {
      thickness: 0.085,
      macroNormalStr: 0.96,
      sheen: 0.56,
      sheenColorHex: 0xffebd0
    },
    stage: {
      floor: 'oak',
      light: 'morning',
      sunAngle: 34,
      relief: 1.04,
      defaultCam: 'front',
      dirtSeed: 63.8,
      dirtIntensity: 0.94,
      mud: 0.80,
      stain: 0.92,
      grime: 0.78,
      dust: 0.96,
      debrisDensity: 0.92,
      debrisProfile: 'entryway',
      stainHue: 'tea',
      published: true
    }
  },
  {
    id: 'persian',
    name: '红蓝宝石波斯绒毯',
    short: '波斯宝石毯',
    preset: 'persian',
    shape: 'rect',
    size: [4.5, 3.0],
    hasFringe: true,
    desc: '紧实薄绒手工打结织毯：长边配纤细暗红手工缠绕锁边，短边下摆自然伸出实拍级打结棉线流苏。',
    stage: {
      floor: 'terrazzo',
      light: 'morning',
      sunAngle: 42,
      relief: 1.0,
      defaultCam: 'front',
      dirtSeed: 84.1,
      dirtIntensity: 0.95,
      mud: 0.62,
      stain: 0.96,
      grime: 0.95,
      dust: 1.15,
      debrisDensity: 0.86,
      debrisProfile: 'attic',
      stainHue: 'tea',
      published: true
    }
  }
];

/**
 * Resolve a concise RUG_ENTRIES item into a complete runtime config for Three.js.
 */
export function resolveRugCatalog(THREE) {
  return RUG_ENTRIES.map(entry => {
    const base = MATERIAL_PRESETS[entry.preset];
    if (!base) {
      throw new Error(`Unknown rug material preset: "${entry.preset}" on rug "${entry.id}"`);
    }
    const isShaped = entry.shape === 'diecut';
    const shapeMods = isShaped && base.diecutOverrides ? base.diecutOverrides : {};
    const merged = {
      ...base,
      ...shapeMods,
      ...(entry.overrides || {})
    };

    const [width, depth] = entry.size || (isShaped ? [3.9, 3.9] : [4.5, 3.0]);
    const assetBase = entry.assetBase || `../../assets/textures/rugs/${entry.id}`;
    const verQ = entry.assetVer ? `?v=${entry.assetVer}` : '';

    // Scale micro-detail repeat linearly with physical world size so grain stays physically consistent!
    const detailRepeat = merged.detailRepeat || [
      Number((width * merged.detailDensity).toFixed(2)),
      Number((depth * merged.detailDensity).toFixed(2))
    ];

    // Auto-compute default front-right corner focus for rectangular rugs (diecut rugs refine from contour!)
    const defaultLook = isShaped
      ? null
      : [
          Number((width * (entry.hasFringe ? 0.455 : 0.41)).toFixed(3)),
          Number((merged.thickness * 0.36).toFixed(3)),
          Number((depth * 0.38).toFixed(3))
        ];

    return {
      id: entry.id,
      name: entry.name,
      short: entry.short,
      preset: entry.preset,
      materialTag: entry.materialTag || merged.defaultTag,
      desc: entry.desc,
      pipeline: merged.pipeline,
      matType: merged.matType,
      albedo: `${assetBase}_albedo.webp${verQ}`,
      thumb: `${assetBase}_thumb.webp${verQ}`,
      normal: `${assetBase}_normal.webp${verQ}`,
      height: entry.hasHeight ? `${assetBase}_height.webp${verQ}` : null,
      alpha: isShaped ? `${assetBase}_alpha.webp${verQ}` : null,
      contourUrl: isShaped ? `${assetBase}_contour.json${verQ}` : null,
      goldMask: entry.hasGoldMask ? `${assetBase}_gold.webp${verQ}` : null,
      width,
      depth,
      thickness: merged.thickness,
      cornerRadius: merged.cornerRadius,
      bevelWidth: merged.bevelWidth,
      edgeFuzz: merged.edgeFuzz,
      bindingRadius: merged.bindingRadius,
      bindingStitchFreq: merged.bindingStitchFreq,
      bindingOrganic: merged.bindingOrganic,
      stitchBump: merged.stitchBump,
      bindingTint: new THREE.Color(merged.bindingTintHex ?? 0xffffff),
      bindingTintAmt: merged.bindingTintAmt ?? 0.0,
      detailRepeat,
      pomScale: merged.pomScale,
      detailNormalStr: merged.detailNormalStr,
      macroNormalStr: merged.macroNormalStr,
      detailAoStr: merged.detailAoStr,
      sheen: merged.sheen,
      sheenColor: new THREE.Color(merged.sheenColorHex),
      hasFringe: Boolean(entry.hasFringe),
      isShaped,
      edgeLookAt: entry.edgeLookAt || defaultLook,
      stage: {
        ...DEFAULT_STAGE_CONFIG,
        ...(entry.stage || {})
      }
    };
  });
}
