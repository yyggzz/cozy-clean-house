// =========================================================
// COZY CLEAN HOUSE — Step 3A: Layered Dirt, Dry Dust, Embedded Stains & 2D Wash Fluid Engine
// Maintains TWO synchronized 256x256 RGBA DataTextures:
//   1. uWashMap (Fluid & Mud Crust):
//      R = mud     (0..1): Thick dry-cracked mud crust -> wet glossy mud when soaked
//      G = foam    (0..1): Volumetric soap suds (piles up in 3D bow-wave ahead of squeegee!)
//      B = slurry  (0..1): Dirtiness of foam/water (0 = snow-white suds, 1 = dark muddy wash!)
//      A = wetness (0..1): Deep fiber saturation (dark wet sheen -> bright airy dry fluff!)
//   2. uDirtMap (Step 3A Layered Dust & Chemical Stains):
//      R = dust    (0..1): Dry airborne dust & fine sand veil (instant vivid reveal with vacuum!
//                          Wetting before vacuuming turns dry dust into muddy slurry!)
//      G = stain   (0..1): Deep fiber-dyed coffee / tea / wine rings (zero thickness; dissolves via foam+scrub!)
//      B = grime   (0..1): Dark sticky oily / mossy grime (high scrub resistance, turns foam extra dark!)
//      A = tintVar (0..1): Organic stain hue variation (espresso coffee vs amber tea vs dark berry/wine)
// =========================================================

export const WASH_TEX_SIZE = 256;
// 16% canvas margin on all 4 sides (~23.5% rug-width apron) so thick foam & water
// naturally spill off the rug edge onto the wooden/tile studio floor (ZERO straight edge cutoff!)
export const WASH_PAD = 0.16;
export const WASH_INNER_SPAN = 1.0 - 2.0 * WASH_PAD;
export const WASH_SPAN_MULT = 1.0 / WASH_INNER_SPAN;

export const WASH_TOOLS = {
  vacuum: {
    id: 'vacuum',
    label: '🧹 吸尘',
    radiusWorld: 0.44,
    acrossScale: 1.28, // Wide flat LED cordless vacuum head!
    alongScale: 0.56,
    hint: '🧹 先干吸！吸飞 3D 枯叶/泥块/毛絮，并一口气吸净发灰干尘露出本色'
  },
  foam: {
    id: 'foam',
    label: '🫧 泡沫',
    radiusWorld: 0.56,
    acrossScale: 0.80,
    alongScale: 0.76,
    hint: '🫧 喷淋绵密泡沫：软化干裂泥壳、乳化咖啡渍与油垢（未吸的干灰遇水会变泥浆哦）'
  },
  scrub: {
    id: 'scrub',
    label: '🌀 圆刷',
    radiusWorld: 0.35,
    acrossScale: 1.0,
    alongScale: 1.0,
    hint: '🌀 喷完泡沫后用圆刷旋转揉搓！瓦解干裂泥壳、咖啡渍与油垢并搅出细腻湿润脏泡'
  },
  rinse: {
    id: 'rinse',
    label: '🚿 冲水',
    radiusWorld: 0.42,
    acrossScale: 1.32,
    alongScale: 0.58,
    hint: '🚿 高压扇形水枪冲走满毯脏泡与泥水，清澈水流漫过毯面并顺边缘流向地板'
  },
  squeegee: {
    id: 'squeegee',
    label: '🪒 刮水',
    radiusWorld: 0.56,
    acrossScale: 1.38,
    alongScale: 0.34,
    hint: '🪒 一刀推刮挤净积水与残泡！推起晶莹立体水浪滚向毯边排走，刮过即现清爽绒面'
  },
  dryer: {
    id: 'dryer',
    label: '💨 烘干',
    radiusWorld: 0.54,
    acrossScale: 1.0,
    alongScale: 1.0,
    hint: '💨 暖风吹干残余水汽，感受地毯从深色水光变回蓬松干爽绒面'
  }
};

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampSigned(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

function fbm2(x, y, seed = 0) {
  return (
    Math.sin(x * 1.7 + y * 1.1 + seed) * 0.42 +
    Math.cos(x * 3.3 - y * 2.9 + seed * 1.7) * 0.28 +
    Math.sin(x * 6.8 + y * 5.4 - seed * 0.9) * 0.18 +
    Math.cos(x * 12.1 - y * 10.7 + seed * 2.3) * 0.12
  );
}

function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Create a self-contained multi-layer dirt + 2D wash/fluid + shallow-water flow simulation surface for a rug.
 */
export function createWashSurface(THREE, widthWorld, depthWorld, alphaSampler = null) {
  const S = WASH_TEX_SIZE;
  const count = S * S;

  // Texture 1: Wash fluid & mud crust
  const rgba = new Uint8Array(count * 4);
  const fMud = new Float32Array(count);
  const fFoam = new Float32Array(count);
  const fSlurry = new Float32Array(count);
  const fWet = new Float32Array(count);

  // Texture 2: Dry dust, embedded coffee/wine stain rings, oily grime, stain tint variation
  const dirtRgba = new Uint8Array(count * 4);
  const fDust = new Float32Array(count);
  const fStain = new Float32Array(count);
  const fGrime = new Float32Array(count);
  const fTintVar = new Float32Array(count);

  // Texture 4 (Topic 2): Free flowing liquid water sheet, turbidity & 2D horizontal flow velocity!
  //   R = fWater      (0..1): Standing/flowing glossy water film & thick squeegee bow-wave ridge
  //   G = fWaterDirty (0..1): Water turbidity (0 = crystal clear aqua, 1 = muddy soapy latte runoff)
  //   B = fFlowX      (0.5 ± 0.5): Horizontal velocity in +X (right)
  //   A = fFlowZ      (0.5 ± 0.5): Horizontal velocity in +Z (toward viewer)
  const waterRgba = new Uint8Array(count * 4);
  const fWater = new Float32Array(count);
  const fWaterDirty = new Float32Array(count);
  const fFlowX = new Float32Array(count);
  const fFlowZ = new Float32Array(count);

  // Scratch buffers for fluid diffusion & semi-Lagrangian water advection
  const tmpFoam = new Float32Array(count);
  const tmpSlurry = new Float32Array(count);
  const tmpWet = new Float32Array(count);
  const tmpWater = new Float32Array(count);
  const tmpWaterDirty = new Float32Array(count);
  const tmpFlowX = new Float32Array(count);
  const tmpFlowZ = new Float32Array(count);

  const extW = widthWorld * WASH_SPAN_MULT;
  const extD = depthWorld * WASH_SPAN_MULT;

  // Valid rug mask (respects die-cut Bear / custom silhouettes AND excludes the outer floor spillover apron!)
  const validMask = new Uint8Array(count);
  const rugElev = new Float32Array(count);
  let validCount = 0;
  for (let y = 0; y < S; y++) {
    const vC = y / (S - 1);
    const vRug = (vC - WASH_PAD) / WASH_INNER_SPAN;
    for (let x = 0; x < S; x++) {
      const uC = x / (S - 1);
      const uRug = (uC - WASH_PAD) / WASH_INNER_SPAN;
      const inRug = uRug >= 0 && uRug <= 1 && vRug >= 0 && vRug <= 1;
      const ok = inRug && (!alphaSampler || alphaSampler(uRug, vRug) >= 0.45);
      const idx = y * S + x;
      validMask[idx] = ok ? 1 : 0;
      rugElev[idx] = ok ? 1.0 : 0.0;
      if (ok) validCount++;
    }
  }
  if (validCount < 16) validCount = count;

  // Blur rug elevation 3x to compute downhill gravity vectors right at the rug-to-floor drop-off!
  const tmpElev = new Float32Array(count);
  for (let pass = 0; pass < 3; pass++) {
    tmpElev.set(rugElev);
    for (let y = 1; y < S - 1; y++) {
      const row = y * S;
      for (let x = 1; x < S - 1; x++) {
        const i = row + x;
        rugElev[i] = (tmpElev[i] * 2.0 + tmpElev[i - 1] + tmpElev[i + 1] + tmpElev[i - S] + tmpElev[i + S]) / 6.0;
      }
    }
  }
  const edgeSlopeX = new Float32Array(count);
  const edgeSlopeZ = new Float32Array(count);
  for (let y = 1; y < S - 1; y++) {
    const row = y * S;
    for (let x = 1; x < S - 1; x++) {
      const i = row + x;
      // Downhill direction: -grad(rugElev). Note texel +y = +v = -worldZ, so downhill +Z = +(elev[y+1] - elev[y-1])
      edgeSlopeX[i] = -(rugElev[i + 1] - rugElev[i - 1]);
      edgeSlopeZ[i] = (rugElev[i + S] - rugElev[i - S]);
    }
  }

  const makeTex = (buf, size = S) => {
    const t = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
    return t;
  };

  // Texture 3: Directional curved bristle-comb groove trail carved into whipped creamy foam slurry!
  const grooveRgba = new Uint8Array(count * 4);
  const fGrooveRidge = new Float32Array(count);
  const fGrooveStr = new Float32Array(count);
  const fGrooveDx = new Float32Array(count);
  const fGrooveDz = new Float32Array(count);

  // Texture 5 (Water Engine v2): 128x128 Symplectic 2D Shallow-Water Wave Heightfield!
  //   R = waveH  (0.5 ± 0.5): Real propagating wave elevation
  //   G = dH/dx  (0.5 ± 0.5): Smooth analytical wave normal slope X
  //   B = dH/dz  (0.5 ± 0.5): Smooth analytical wave normal slope Z
  //   A = agit   (0..1):      High-energy turbulent splash & aerated impact agitation
  const W_SZ = 128;
  const wCount = W_SZ * W_SZ;
  const waveRgba = new Uint8Array(wCount * 4);
  const fWaveH = new Float32Array(wCount);
  const fWaveV = new Float32Array(wCount);
  const fWaveAgit = new Float32Array(wCount);
  const tmpWaveH = new Float32Array(wCount);
  let wavePhase = 0;

  const texture = makeTex(rgba, S);
  const dirtTexture = makeTex(dirtRgba, S);
  const grooveTexture = makeTex(grooveRgba, S);
  const waterTexture = makeTex(waterRgba, S);
  const waveTexture = makeTex(waveRgba, W_SZ);

  const state = {
    size: S,
    waveSize: W_SZ,
    washPad: WASH_PAD,
    spanMult: WASH_SPAN_MULT,
    widthWorld,
    depthWorld,
    extWidthWorld: extW,
    extDepthWorld: extD,
    texture,
    dirtTexture,
    grooveTexture,
    waterTexture,
    waveTexture,
    rgba,
    dirtRgba,
    grooveRgba,
    waterRgba,
    waveRgba,
    fMud,
    fFoam,
    fSlurry,
    fWet,
    fDust,
    fStain,
    fGrime,
    fTintVar,
    fGrooveRidge,
    fGrooveStr,
    fWater,
    fWaterDirty,
    fFlowX,
    fFlowZ,
    dirtyRatio: 0,
    dirtyBaselineScore: 0,
    baselineHasDebris: false,
    dirtCleanPct: 100,
    cleanPct: 100,
    dryPct: 100,
    dustAvg: 0,
    mudAvg: 0,
    stainAvg: 0,
    grimeAvg: 0,
    wetAvg: 0,
    foamAvg: 0,
    waterAvg: 0,
    hasActiveFoam: false,
    hasActiveWater: false,
    runoffEnergy: 0,
    runoffSlurry: 0,
    completedNotified: false,
    simAccum: 0
  };

  // Live bristle reservoir for the rotary scrubber (picks up soap/water from wet spots and spreads organically!)
  let scrubSoapCarry = 0;
  let scrubWetCarry = 0;
  let scrubSlurryCarry = 0;

  function syncWaveTexture() {
    for (let y = 0; y < W_SZ; y++) {
      const row = y * W_SZ;
      const yM = Math.max(0, y - 1) * W_SZ;
      const yP = Math.min(W_SZ - 1, y + 1) * W_SZ;
      for (let x = 0; x < W_SZ; x++) {
        const i = row + x;
        const xM = Math.max(0, x - 1);
        const xP = Math.min(W_SZ - 1, x + 1);
        const dhdx = clampSigned((fWaveH[row + xP] - fWaveH[row + xM]) * 2.4);
        // Note texel +y = +v = -worldZ -> dH/dZ = -(h[y+1] - h[y-1])
        const dhdz = clampSigned(-(fWaveH[yP + x] - fWaveH[yM + x]) * 2.4);
        const o = i * 4;
        waveRgba[o]     = Math.round(clamp01(fWaveH[i] * 0.5 + 0.5) * 255);
        waveRgba[o + 1] = Math.round(clamp01(dhdx * 0.5 + 0.5) * 255);
        waveRgba[o + 2] = Math.round(clamp01(dhdz * 0.5 + 0.5) * 255);
        waveRgba[o + 3] = Math.round(clamp01(fWaveAgit[i]) * 255);
      }
    }
    waveTexture.needsUpdate = true;
  }

  function injectWaveImpulse(cuC, cvC, rAcrossW, rAlongW, dirX, dirZ, perpX, perpZ, strength, agitAmt) {
    const radW = Math.max(rAcrossW, rAlongW) * 1.15;
    const wxC = cuC * (W_SZ - 1);
    const wyC = cvC * (W_SZ - 1);
    const rPxX = Math.max(2, Math.ceil((radW / Math.max(0.1, extW)) * W_SZ));
    const rPxY = Math.max(2, Math.ceil((radW / Math.max(0.1, extD)) * W_SZ));
    const x0 = Math.max(1, Math.floor(wxC - rPxX));
    const x1 = Math.min(W_SZ - 2, Math.ceil(wxC + rPxX));
    const y0 = Math.max(1, Math.floor(wyC - rPxY));
    const y1 = Math.min(W_SZ - 2, Math.ceil(wyC + rPxY));
    wavePhase += 0.92;
    for (let y = y0; y <= y1; y++) {
      const dzW = -(y / (W_SZ - 1) - cvC) * extD;
      const row = y * W_SZ;
      for (let x = x0; x <= x1; x++) {
        const dxW = (x / (W_SZ - 1) - cuC) * extW;
        const la = (dxW * perpX + dzW * perpZ) / Math.max(0.05, rAcrossW);
        const lb = (dxW * dirX + dzW * dirZ) / Math.max(0.05, rAlongW);
        const d2 = la * la + lb * lb;
        if (d2 >= 1.0) continue;
        const fall = (1.0 - d2);
        const idx = row + x;
        // High-frequency turbulent jet ripple oscillation so water visibly bursts into concentric waves!
        const osc = Math.sin(la * 7.5 + wavePhase * 2.1) * 0.55 + Math.cos(lb * 9.0 - wavePhase * 2.9) * 0.45;
        fWaveV[idx] = clampSigned(fWaveV[idx] + strength * fall * (0.45 + osc * 0.85));
        fWaveAgit[idx] = clamp01(Math.max(fWaveAgit[idx], agitAmt * fall * (0.65 + 0.35 * Math.abs(osc))));
      }
    }
  }

  function syncAll() {
    for (let i = 0, o = 0; i < count; i++, o += 4) {
      rgba[o]     = Math.round(clamp01(fMud[i]) * 255);
      rgba[o + 1] = Math.round(clamp01(fFoam[i]) * 255);
      rgba[o + 2] = Math.round(clamp01(fSlurry[i]) * 255);
      rgba[o + 3] = Math.round(clamp01(fWet[i]) * 255);

      dirtRgba[o]     = Math.round(clamp01(fDust[i]) * 255);
      dirtRgba[o + 1] = Math.round(clamp01(fStain[i]) * 255);
      dirtRgba[o + 2] = Math.round(clamp01(fGrime[i]) * 255);
      dirtRgba[o + 3] = Math.round(clamp01(fTintVar[i]) * 255);

      grooveRgba[o]     = Math.round(clamp01(fGrooveRidge[i]) * 255);
      grooveRgba[o + 1] = Math.round(clamp01(fGrooveStr[i]) * 255);
      grooveRgba[o + 2] = Math.round(clamp01(fGrooveDx[i] * 0.5 + 0.5) * 255);
      grooveRgba[o + 3] = Math.round(clamp01(fGrooveDz[i] * 0.5 + 0.5) * 255);

      waterRgba[o]     = Math.round(clamp01(fWater[i]) * 255);
      waterRgba[o + 1] = Math.round(clamp01(fWaterDirty[i]) * 255);
      waterRgba[o + 2] = Math.round(clamp01(fFlowX[i] * 0.5 + 0.5) * 255);
      waterRgba[o + 3] = Math.round(clamp01(fFlowZ[i] * 0.5 + 0.5) * 255);
    }
    texture.needsUpdate = true;
    dirtTexture.needsUpdate = true;
    grooveTexture.needsUpdate = true;
    waterTexture.needsUpdate = true;
    syncWaveTexture();
  }

  function syncRegion(x0, y0, x1, y1, dirtyWash = true, dirtyDirt = true, dirtyGroove = false, dirtyWater = false) {
    const cx0 = Math.max(0, x0 | 0);
    const cy0 = Math.max(0, y0 | 0);
    const cx1 = Math.min(S - 1, x1 | 0);
    const cy1 = Math.min(S - 1, y1 | 0);
    for (let y = cy0; y <= cy1; y++) {
      let idx = y * S + cx0;
      let o = idx * 4;
      for (let x = cx0; x <= cx1; x++, idx++, o += 4) {
        if (dirtyWash) {
          rgba[o]     = Math.round(clamp01(fMud[idx]) * 255);
          rgba[o + 1] = Math.round(clamp01(fFoam[idx]) * 255);
          rgba[o + 2] = Math.round(clamp01(fSlurry[idx]) * 255);
          rgba[o + 3] = Math.round(clamp01(fWet[idx]) * 255);
        }
        if (dirtyDirt) {
          dirtRgba[o]     = Math.round(clamp01(fDust[idx]) * 255);
          dirtRgba[o + 1] = Math.round(clamp01(fStain[idx]) * 255);
          dirtRgba[o + 2] = Math.round(clamp01(fGrime[idx]) * 255);
          dirtRgba[o + 3] = Math.round(clamp01(fTintVar[idx]) * 255);
        }
        if (dirtyGroove) {
          grooveRgba[o]     = Math.round(clamp01(fGrooveRidge[idx]) * 255);
          grooveRgba[o + 1] = Math.round(clamp01(fGrooveStr[idx]) * 255);
          grooveRgba[o + 2] = Math.round(clamp01(fGrooveDx[idx] * 0.5 + 0.5) * 255);
          grooveRgba[o + 3] = Math.round(clamp01(fGrooveDz[idx] * 0.5 + 0.5) * 255);
        }
        if (dirtyWater) {
          waterRgba[o]     = Math.round(clamp01(fWater[idx]) * 255);
          waterRgba[o + 1] = Math.round(clamp01(fWaterDirty[idx]) * 255);
          waterRgba[o + 2] = Math.round(clamp01(fFlowX[idx] * 0.5 + 0.5) * 255);
          waterRgba[o + 3] = Math.round(clamp01(fFlowZ[idx] * 0.5 + 0.5) * 255);
        }
      }
    }
    if (dirtyWash) texture.needsUpdate = true;
    if (dirtyDirt) dirtTexture.needsUpdate = true;
    if (dirtyGroove) grooveTexture.needsUpdate = true;
    if (dirtyWater) waterTexture.needsUpdate = true;
  }

  function recomputeStats(debrisRemaining = 0, debrisTotal = 0) {
    let mudSum = 0, foamSum = 0, slurrySum = 0, wetSum = 0, waterSum = 0;
    let dustSum = 0, stainSum = 0, grimeSum = 0;
    let visibleDirtSpots = 0, visibleFoamSpots = 0, visibleWetSpots = 0, heavyWetSpots = 0;
    let samples = 0;
    for (let y = 0; y < S; y += 2) {
      const row = y * S;
      for (let x = 0; x < S; x += 2) {
        const idx = row + x;
        if (!validMask[idx]) continue;
        const m = fMud[idx];
        const f = fFoam[idx];
        const sl = fSlurry[idx];
        const w = fWet[idx];
        const l = fWater[idx];
        const du = fDust[idx];
        const st = fStain[idx];
        const gr = fGrime[idx];

        mudSum += m >= 0.012 ? m : 0;
        foamSum += f >= 0.012 ? f : 0;
        slurrySum += sl * Math.max(f, w * 0.6);
        wetSum += w;
        waterSum += l;
        dustSum += du >= 0.015 ? du : 0;
        stainSum += st >= 0.012 ? st : 0;
        grimeSum += gr >= 0.012 ? gr : 0;

        // Track clearly visible local patches so global averaging never hides obvious leftover dirt, foam, or damp spots
        if (m > 0.24 || st > 0.26 || gr > 0.24 || du > 0.36) visibleDirtSpots++;
        if (f > 0.28) visibleFoamSpots++;
        if (w > 0.18 || l > 0.10) visibleWetSpots++;
        if (w > 0.34 || l > 0.16) heavyWetSpots++;
        samples++;
      }
    }
    const denom = Math.max(1, samples);
    const mudAvg = mudSum / denom;
    const foamAvg = foamSum / denom;
    const slurryAvg = slurrySum / denom;
    const wetAvg = wetSum / denom;
    const waterAvg = waterSum / denom;
    const dustAvg = dustSum / denom;
    const stainAvg = stainSum / denom;
    const grimeAvg = grimeSum / denom;
    const debrisFrac = debrisTotal > 0 ? debrisRemaining / debrisTotal : 0;

    const dirtySpotRatio = visibleDirtSpots / denom;
    const foamSpotRatio = visibleFoamSpots / denom;
    const wetSpotRatio = visibleWetSpots / denom;
    const heavyWetRatio = heavyWetSpots / denom;
    // Balanced cozy thresholds: catches any obvious palm-sized dirty/foamy/damp patch, while forgiving tiny <0.5% micro-edges
    const hasVisibleDirt = dirtySpotRatio > 0.0045;
    const hasVisibleFoam = foamSpotRatio > 0.0055 || foamAvg > 0.028;
    const hasVisibleWet = wetSpotRatio > 0.0060 || heavyWetRatio > 0.0018 || wetAvg > 0.032 || waterAvg > 0.012;

    // Pure dirt & solid debris remaining (EXCLUDES active soap foam & emulsified slurry so foaming/scrubbing NEVER regresses progress!)
    const rawDirt =
      debrisFrac * 0.24 +
      dustAvg * 0.65 +
      mudAvg * 1.25 +
      stainAvg * 1.05 +
      grimeAvg * 1.15 +
      dirtySpotRatio * 0.30;
    if (
      rawDirt > 0.05 &&
      (state.dirtyBaselineScore <= 0 || (debrisTotal > 0 && debrisRemaining === debrisTotal && !state.baselineHasDebris))
    ) {
      state.dirtyBaselineScore = Math.max(0.75, rawDirt);
      if (debrisTotal > 0) state.baselineHasDebris = true;
    }
    const dirtTotal = state.dirtyBaselineScore > 0
      ? clamp01(rawDirt / state.dirtyBaselineScore)
      : clamp01(rawDirt);
    const dirtCleanPct = Math.floor(clamp01(1.0 - dirtTotal) * 100);

    // Smooth non-regressing ceiling when foam covers the rug:
    // Progress reflects true dissolved dirt underneath (never drops backward when spraying/scrubbing!)
    // and smoothly glides 88% -> 95% as the player rinses off remaining suds.
    const foamLoad = clamp01(foamAvg * 2.2 + foamSpotRatio * 0.9);
    const foamCap = hasVisibleFoam ? Math.round(95 - foamLoad * 7) : 100;
    let cleanPct = Math.min(dirtCleanPct, foamCap);
    if ((hasVisibleDirt || hasVisibleFoam || debrisRemaining > 0) && cleanPct >= 99) {
      cleanPct = 98;
    }

    let dryPct = Math.floor(clamp01(1.0 - Math.max(wetAvg * 1.15, waterAvg * 0.95, wetSpotRatio * 0.55)) * 100);
    if (hasVisibleWet && dryPct >= 97) {
      dryPct = 96;
    }

    state.dirtyRatio = dirtTotal;
    state.dirtCleanPct = dirtCleanPct;
    state.cleanPct = cleanPct;
    state.dustAvg = dustAvg;
    state.mudAvg = mudAvg;
    state.stainAvg = stainAvg;
    state.grimeAvg = grimeAvg;
    state.wetAvg = wetAvg;
    state.foamAvg = foamAvg;
    state.waterAvg = waterAvg;
    state.hasVisibleDirt = hasVisibleDirt;
    state.hasVisibleFoam = hasVisibleFoam;
    state.hasVisibleWet = hasVisibleWet;
    state.hasActiveFoam = hasVisibleFoam || foamAvg > 0.002;
    state.dryPct = dryPct;
    return state;
  }

  function resetClean() {
    fMud.fill(0);
    fFoam.fill(0);
    fSlurry.fill(0);
    fWet.fill(0);
    fDust.fill(0);
    fStain.fill(0);
    fGrime.fill(0);
    fTintVar.fill(0.5);
    fGrooveRidge.fill(0.5);
    fGrooveStr.fill(0);
    fGrooveDx.fill(0);
    fGrooveDz.fill(0);
    fWater.fill(0);
    fWaterDirty.fill(0);
    fFlowX.fill(0);
    fFlowZ.fill(0);
    fWaveH.fill(0);
    fWaveV.fill(0);
    fWaveAgit.fill(0);
    state.dirtyBaselineScore = 0;
    state.baselineHasDebris = false;
    state.hasActiveFoam = false;
    state.hasActiveWater = false;
    state.runoffEnergy = 0;
    state.runoffSlurry = 0;
    state.completedNotified = true;
    scrubSoapCarry = 0;
    scrubWetCarry = 0;
    scrubSlurryCarry = 0;
    syncAll();
    recomputeStats(0, 0);
  }

  /**
   * Generate a richly layered, realistic multi-material dirty carpet makeover:
   *  1. Full-coverage dusty attic veil + sand pockets (dry dull look -> instant vacuum reveal!)
   *  2. Distinct thick dry-cracked mud crust patches (Voronoi cracks when dry!)
   *  3. Distinct soaked coffee / tea / berry-wine capillary stain rings (fiber-dyed, no thickness!)
   *  4. Sticky dark oily / mossy grime smudges
   */
  function applyDirtyPreset(seed = 1.0, intensity = 1.0, layers = null) {
    fFoam.fill(0);
    fSlurry.fill(0);
    fWet.fill(0);
    fWater.fill(0);
    fWaterDirty.fill(0);
    fFlowX.fill(0);
    fFlowZ.fill(0);
    fWaveH.fill(0);
    fWaveV.fill(0);
    fWaveAgit.fill(0);
    state.dirtyBaselineScore = 0;
    state.baselineHasDebris = false;
    state.hasActiveFoam = false;
    state.hasActiveWater = false;
    state.runoffEnergy = 0;
    state.runoffSlurry = 0;
    state.completedNotified = false;
    scrubSoapCarry = 0;
    scrubWetCarry = 0;
    scrubSlurryCarry = 0;

    const mudMult = Math.max(0, Number(layers?.mud ?? 1.0));
    const stainMult = Math.max(0, Number(layers?.stain ?? 1.0));
    const grimeMult = Math.max(0, Number(layers?.grime ?? 1.0));
    const dustMult = Math.max(0, Number(layers?.dust ?? 1.0));
    const stainHue = String(layers?.stainHue || 'mixed');

    const aspect = widthWorld / Math.max(0.1, depthWorld);

    // Helper: ensure dirt patches land INSIDE shaped-rug alpha silhouettes (never wasted in transparent corners!)
    const pickStoryPoint = (seedOffset) => {
      for (let attempt = 0; attempt < 24; attempt++) {
        const s = seedOffset + attempt * 19.37;
        const u = 0.14 + hash1(s * 13.7 + 1.1) * 0.72;
        const v = 0.14 + hash1(s * 29.3 + 4.7) * 0.72;
        if (alphaSampler && alphaSampler(u, v) < 0.65) continue;
        return { u, v };
      }
      const ang = hash1(seedOffset * 7.3) * Math.PI * 2;
      const rad = 0.18;
      return {
        u: clamp01(0.5 + (Math.cos(ang) * rad) / Math.max(0.5, aspect)),
        v: clamp01(0.5 + Math.sin(ang) * rad)
      };
    };

    const pickStainTint = (r) => {
      if (stainHue === 'coffee') return 0.06 + r * 0.36;
      if (stainHue === 'tea') return 0.34 + r * 0.32;
      if (stainHue === 'berry') return 0.58 + r * 0.40;
      if (stainHue === 'wine') return 0.66 + r * 0.34;
      return r;
    };

    // 1. Organic fiber-seeping earthy patches (soft feathered edges, never hard biscuit pads!)
    const mudPatches = [];
    if (mudMult > 0.001) {
      for (let i = 0; i < 5; i++) {
        const pt = pickStoryPoint(seed * 1.13 + i * 3.17 + 11.0);
        mudPatches.push({
          u: pt.u,
          v: pt.v,
          r: 0.125 + hash1(seed * 7.1 + i * 7.9) * 0.115,
          str: (0.76 + hash1(seed * 19.1 + i * 2.7) * 0.28) * intensity * mudMult
        });
      }
    }

    // 2. Embedded coffee / tea / berry / red-wine liquid spill rings (5 distinct rings!)
    const stainRings = [];
    if (stainMult > 0.001) {
      for (let i = 0; i < 5; i++) {
        const pt = pickStoryPoint(seed * 2.31 + i * 6.73 + 41.0);
        stainRings.push({
          u: pt.u,
          v: pt.v,
          r: 0.11 + hash1(seed * 31.7 + i * 8.3) * 0.115,
          str: (0.80 + hash1(seed * 17.3 + i * 3.9) * 0.32) * intensity * stainMult,
          tint: pickStainTint(hash1(seed * 61.1 + i * 11.3))
        });
      }
    }

    // 3. Soft indoor charcoal/oil grime smudges (4 patches)
    const grimeSpots = [];
    if (grimeMult > 0.001) {
      for (let i = 0; i < 4; i++) {
        const pt = pickStoryPoint(seed * 3.71 + i * 5.91 + 71.0);
        grimeSpots.push({
          u: pt.u,
          v: pt.v,
          r: 0.11 + hash1(seed * 23.9 + i * 4.3) * 0.105,
          str: (0.70 + hash1(seed * 37.1 + i * 2.3) * 0.32) * intensity * grimeMult
        });
      }
    }

    // 4. Stratified dry dust drifts & trodden traffic lane (distinct thick powdery piles vs. light airy areas!)
    const dustDrifts = [];
    const laneAngle = (hash1(seed * 13.7 + 5.1) - 0.5) * 1.35;
    const laneCos = Math.cos(laneAngle);
    const laneSin = Math.sin(laneAngle);
    const laneOffset = (hash1(seed * 29.3 + 2.7) - 0.5) * 0.28;
    if (dustMult > 0.001) {
      // 5 organic heavy dust-drift pockets (some near edges/corners, some along story zones)
      for (let i = 0; i < 5; i++) {
        const pt = pickStoryPoint(seed * 4.19 + i * 7.37 + 91.0);
        dustDrifts.push({
          u: pt.u,
          v: pt.v,
          r: 0.14 + hash1(seed * 19.7 + i * 6.1) * 0.15,
          str: (0.62 + hash1(seed * 43.1 + i * 3.7) * 0.38)
        });
      }
    }

    for (let y = 0; y < S; y++) {
      const vC = y / (S - 1);
      const v = (vC - WASH_PAD) / WASH_INNER_SPAN;
      const wz = (0.5 - v) * depthWorld;
      for (let x = 0; x < S; x++) {
        const uC = x / (S - 1);
        const u = (uC - WASH_PAD) / WASH_INNER_SPAN;
        const wx = (u - 0.5) * widthWorld;
        const idx = y * S + x;

        if (u < -0.02 || u > 1.02 || v < -0.02 || v > 1.02) {
          fDust[idx] = 0;
          fMud[idx] = 0;
          fStain[idx] = 0;
          fGrime[idx] = 0;
          fTintVar[idx] = 0.5;
          fWet[idx] = 0;
          continue;
        }

        const warpX = fbm2(wx * 0.9, wz * 0.9, seed) * 0.38;
        const warpZ = fbm2(wx * 0.9 + 5.1, wz * 0.9 - 3.4, seed + 2.1) * 0.38;

        // Layer A: Realistic stratified dry dust — light breathable pockets + trodden traffic lane + thick chalky drifts!
        if (dustMult <= 0.001) {
          fDust[idx] = 0;
        } else {
          // 1) Low airy ambient settling (varies naturally from near-bare 0.06 to light 0.28)
          const nMacro = fbm2((wx + warpX) * 1.15, (wz + warpZ) * 1.15, seed + 3.2);
          const lightVeil = clamp01(0.14 + nMacro * 0.16);

          // 2) Sweeping organic foot-traffic dust lane across the rug
          const cu = u - 0.5;
          const cv = v - 0.5;
          const laneWarp = fbm2(wx * 1.45, wz * 1.45, seed + 12.7) * 0.14;
          const laneDist = Math.abs(cu * laneSin + cv * laneCos - laneOffset + laneWarp);
          const laneBand = Math.pow(clamp01(1.0 - laneDist / 0.28), 1.65) * (0.28 + 0.16 * clamp01(nMacro * 0.5 + 0.5));

          // 3) Concentrated thick powdery dust drifts & lint-sand pockets
          let driftAcc = 0;
          for (let i = 0; i < dustDrifts.length; i++) {
            const dp = dustDrifts[i];
            const du = (u - dp.u) * aspect;
            const dv = v - dp.v;
            const nEdge = fbm2(wx * 2.4 + i * 3.1, wz * 2.4 - i * 2.7, seed + 6.4) * 0.095;
            const nGrain = fbm2(wx * 7.8 - i * 1.9, wz * 7.8 + i * 4.1, seed + 15.2) * 0.045;
            const dd = (Math.hypot(du, dv) + nEdge + nGrain) / dp.r;
            if (dd < 1.24) {
              const core = clamp01(1.0 - dd / 1.24);
              const soft = core * core * (3.0 - 2.0 * core);
              driftAcc = Math.max(driftAcc, Math.pow(soft, 1.08) * dp.str);
            }
          }

          // 4) Subtle corner/perimeter dust settling (where indoor air slows near edges)
          const edgeR = Math.hypot((u - 0.5) * 1.85, (v - 0.5) * 1.85);
          const cornerSettle = Math.pow(clamp01((edgeR - 0.62) / 0.58), 1.8) * (0.14 + 0.14 * clamp01(nMacro * 0.5 + 0.5));

          // 5) Fine gritty sand-grain micro-clumping (amplified inside thicker drifts)
          const fineSand = fbm2(wx * 6.8, wz * 6.8, seed + 8.1) * (0.07 + driftAcc * 0.11);

          const rawDust = lightVeil + laneBand * 0.85 + driftAcc * 0.82 + cornerSettle + fineSand;
          fDust[idx] = clamp01(rawDust * 0.94 * intensity * dustMult);
        }

        // Layer B: Organic fiber-wicking earthy seepage (smooth multi-scale feathery falloff, ZERO hard step cliff!)
        let mud = 0;
        for (let i = 0; i < mudPatches.length; i++) {
          const mp = mudPatches[i];
          const du = (u - mp.u) * aspect;
          const dv = v - mp.v;
          const nCoarse = fbm2(wx * 2.8 + i * 2.1, wz * 2.8 - i * 1.7, seed) * 0.085;
          const nFiber = fbm2(wx * 9.6 - i * 3.3, wz * 9.6 + i * 2.5, seed + 4.3) * 0.042;
          const d = (Math.hypot(du, dv) + nCoarse + nFiber) / mp.r;
          if (d < 1.18) {
            const core = clamp01(1.0 - d / 1.18);
            const feathered = core * core * (3.0 - 2.0 * core);
            mud = Math.max(mud, Math.pow(feathered, 1.15) * mp.str);
          }
        }
        if (mudMult <= 0.001) {
          fMud[idx] = 0;
        } else {
          const grainMod = 0.82 + fbm2(wx * 8.4, wz * 8.4, seed + 9.2) * 0.32;
          fMud[idx] = clamp01(mud * grainMod);
        }

        // Layer C: Capillary-ring coffee / tea / berry / wine stains soaked into fibers
        let stain = 0;
        let tintAcc = 0.35;
        for (let i = 0; i < stainRings.length; i++) {
          const sr = stainRings[i];
          const du = (u - sr.u) * aspect;
          const dv = v - sr.v;
          const n = fbm2(wx * 4.2 + i * 3.7, wz * 4.2 - i * 2.3, seed + 5.0) * 0.042;
          const d = (Math.hypot(du, dv) + n) / sr.r;
          if (d < 1.15) {
            // Classic capillary coffee-ring profile: translucent tinted pool + crisp darker dried ring rim!
            const pool = clamp01(1.0 - d * 0.90) * 0.56;
            const ringRim = Math.exp(-Math.pow((d - 0.80) * 5.8, 2)) * 0.82;
            const sVal = clamp01((pool + ringRim) * sr.str);
            if (sVal > stain) {
              stain = sVal;
              tintAcc = sr.tint;
            }
          }
        }
        fStain[idx] = stain;
        fTintVar[idx] = tintAcc;

        // Layer D: Soft dark indoor grime smudges
        let grime = 0;
        for (let i = 0; i < grimeSpots.length; i++) {
          const gs = grimeSpots[i];
          const du = (u - gs.u) * aspect;
          const dv = v - gs.v;
          const n = fbm2(wx * 3.6 + i * 4.1, wz * 3.6 + i * 2.9, seed + 12.0) * 0.055;
          const d = (Math.hypot(du, dv) + n) / gs.r;
          if (d < 1.08) {
            const c = clamp01(1.0 - d / 1.08);
            grime = Math.max(grime, c * c * (3.0 - 2.0 * c) * gs.str);
          }
        }
        fGrime[idx] = clamp01(grime);

        // Keep initial mud dry so user sees dramatic dry-cracked clay -> wet dark mud softening when spraying foam!
        fWet[idx] = 0.0;
      }
    }

    syncAll();
    recomputeStats();
  }

  /**
   * Apply any Step 3A / Step 3 wash tool stroke between (u0,v0) and (u1,v1).
   */
  function applyTool(u0, v0, u1, v1, toolKey, sizeMult = 1.0, dtSec = 0.016) {
    const tool = WASH_TOOLS[toolKey];
    if (!tool) return { pushedAmount: 0, dirtyLoad: 0, contact: false };

    const worldDx = (u1 - u0) * widthWorld;
    const worldDz = -(v1 - v0) * depthWorld;
    const distWorld = Math.hypot(worldDx, worldDz);

    const isDirectional = toolKey === 'squeegee';
    if (isDirectional && distWorld < 0.0025) {
      return { pushedAmount: 0, dirtyLoad: 0, contact: false };
    }

    const dirX = distWorld > 0.0005 ? worldDx / distWorld : 0;
    const dirZ = distWorld > 0.0005 ? worldDz / distWorld : -1;
    const perpX = -dirZ;
    const perpZ = dirX;

    const baseR = tool.radiusWorld * sizeMult;
    const rAcross = baseR * tool.acrossScale;
    const rAlong = baseR * tool.alongScale;
    const isHaloTool = toolKey === 'foam' || toolKey === 'scrub' || toolKey === 'rinse';
    const boundR = Math.max(rAcross, rAlong) * (isHaloTool ? 1.54 : 1.35);

    const stepWorld = Math.max(0.018, Math.min(rAcross, rAlong) * 0.28);
    const steps = distWorld > 0.002 ? Math.max(1, Math.min(36, Math.ceil(distWorld / stepWorld))) : 1;
    const subDt = Math.min(0.05, Math.max(0.004, dtSec)) / steps;

    const radPxX = Math.ceil((boundR / Math.max(0.1, extW)) * S) + 2;
    const radPxY = Math.ceil((boundR / Math.max(0.1, extD)) * S) + 2;

    let minX = S - 1, minY = S - 1, maxX = 0, maxY = 0;
    let dirtyAccum = 0;
    let pushedAccum = 0;
    let wetFoamAccum = 0;
    let hitCells = 0;
    let dryScrubHits = 0;
    let waterOnlyScrubHits = 0;
    let touchedWash = false;
    let touchedDirt = false;
    let touchedGroove = false;
    let touchedWater = false;

    // Switching to another tool (e.g. rinse/squeegee/vacuum/dryer) clears residual bristle carry
    // so ghost detergent can never reappear when returning to the rotary scrubber later.
    if (toolKey !== 'scrub') {
      scrubSoapCarry = 0;
      scrubWetCarry = 0;
      scrubSlurryCarry = 0;
    }

    const pushTexX = dirX * (rAlong * 1.60 / Math.max(0.1, extW)) * S;
    const pushTexY = -dirZ * (rAlong * 1.60 / Math.max(0.1, extD)) * S;

    for (let st = 1; st <= steps; st++) {
      const t = st / steps;
      const cu = u0 + (u1 - u0) * t;
      const cv = v0 + (v1 - v0) * t;
      const cuC = cu * WASH_INNER_SPAN + WASH_PAD;
      const cvC = cv * WASH_INNER_SPAN + WASH_PAD;

      const cx = Math.round(cuC * (S - 1));
      const cy = Math.round(cvC * (S - 1));
      const x0 = Math.max(0, cx - radPxX);
      const x1 = Math.min(S - 1, cx + radPxX);
      const y0 = Math.max(0, cy - radPxY);
      const y1 = Math.min(S - 1, cy + radPxY);

      if (x0 < minX) minX = x0;
      if (x1 > maxX) maxX = x1;
      if (y0 < minY) minY = y0;
      if (y1 > maxY) maxY = y1;

      // Sample surface foam under vacuum nozzle so rolling over thick foam can push subtle side-flank beads
      let vacFoamLocal = 0;
      if (toolKey === 'vacuum') {
        let sumF = 0, nSamp = 0;
        for (let py = y0; py <= y1; py += 2) {
          const pvC = py / (S - 1);
          const dzW = -(pvC - cvC) * extD;
          const rowBase = py * S;
          for (let px = x0; px <= x1; px += 2) {
            const puC = px / (S - 1);
            const dxW = (puC - cuC) * extW;
            const la = (dxW * perpX + dzW * perpZ) / rAcross;
            const lb = (dxW * dirX + dzW * dirZ) / rAlong;
            if (la * la + lb * lb < 1.0) {
              sumF += fFoam[rowBase + px];
              nSamp++;
            }
          }
        }
        if (nSamp > 0) vacFoamLocal = sumF / nSamp;
      }

      // For rotary scrubber: sample soap/water currently under the spinning bristles so the brush
      // physically picks up ACTUAL detergent & moisture (plain water NEVER invents soap!).
      if (toolKey === 'scrub') {
        let sumW = 0, sumF = 0, sumS = 0, nSamp = 0;
        for (let py = y0; py <= y1; py += 2) {
          const pvC = py / (S - 1);
          const dzW = -(pvC - cvC) * extD;
          const rowBase = py * S;
          for (let px = x0; px <= x1; px += 2) {
            const puC = px / (S - 1);
            const dxW = (puC - cuC) * extW;
            const nr2 = (dxW * dxW + dzW * dzW) / Math.max(0.001, rAcross * rAcross);
            if (nr2 < 1.0) {
              const ii = rowBase + px;
              sumW += Math.max(fWet[ii], fWater[ii]);
              sumF += fFoam[ii];
              sumS += fSlurry[ii];
              nSamp++;
            }
          }
        }
        if (nSamp > 0) {
          const avgW = sumW / nSamp;
          const avgF = sumF / nSamp;
          const avgS = sumS / nSamp;
          const stepMove = distWorld / Math.max(1, steps);
          const moveDrain = Math.min(0.28, stepMove * 1.9);
          scrubWetCarry = Math.min(1.0, Math.max(scrubWetCarry * (0.90 - moveDrain * 0.35), avgW * 0.96));
          if (avgW < 0.01 && scrubWetCarry < 0.04) scrubWetCarry = 0;
          // Realistic finite detergent carry: bristles absorb real soap (<=0.90x, NEVER self-amplifying!)
          // and deplete quickly once dragged onto bare carpet (~1-1.5 brush widths of natural trailing suds).
          const soapDecay = avgF < 0.06 ? Math.max(0.42, 0.72 - moveDrain) : 0.84;
          scrubSoapCarry = Math.min(0.88, Math.max(scrubSoapCarry * soapDecay, avgF * 0.90));
          if (avgF < 0.02 && scrubSoapCarry < 0.06) scrubSoapCarry = 0;
          scrubSlurryCarry = clamp01(scrubSlurryCarry * 0.84 + avgS * 0.16);
        }
      }

      for (let py = y0; py <= y1; py++) {
        const pvC = py / (S - 1);
        const pv = (pvC - WASH_PAD) / WASH_INNER_SPAN;
        const dzW = -(pvC - cvC) * extD;
        const rowBase = py * S;

        for (let px = x0; px <= x1; px++) {
          const puC = px / (S - 1);
          const pu = (puC - WASH_PAD) / WASH_INNER_SPAN;
          const dxW = (puC - cuC) * extW;

          const localAcross = dxW * perpX + dzW * perpZ;
          const localAlong = dxW * dirX + dzW * dirZ;
          const nxA = localAcross / rAcross;
          const nzA = localAlong / rAlong;
          const r2 = nxA * nxA + nzA * nzA;
          const idx = rowBase + px;

          // Physical outer rim:
          // - Foam cannon: water wicks slightly beyond + wispy translucent edge suds + thin soapy sheen
          // - Rotary brush: redistributes a modest foam rim strictly bounded by actual carried soap (no infinite foam!)
          // - High-pressure rinse: expanding radial water-flood apron + outward flow impulse!
          // - Vacuum nozzle: rubber side skirts gently push a subtle bead of displaced foam along left/right edges
          if (r2 >= 1.0) {
            if (toolKey === 'foam' && r2 < 1.52) {
              const haloF = 1.0 - (r2 - 1.0) / 0.52;
              const haloRate = haloF * haloF * Math.min(1.0, subDt * 7.5 + 0.12);
              fWet[idx] = clamp01(fWet[idx] + haloRate * 0.72);
              fWater[idx] = clamp01(Math.max(fWater[idx], haloF * 0.16) + haloRate * 0.06);
              if (r2 < 1.24) {
                const mistF = 1.0 - (r2 - 1.0) / 0.24;
                const mistNoise = 0.55 + 0.45 * fbm2(pu * 14.0, pv * 14.0, 2.3);
                fFoam[idx] = clamp01(fFoam[idx] + mistF * mistF * haloRate * 0.34 * mistNoise);
              }
              touchedWash = true;
              touchedWater = true;
            } else if (toolKey === 'scrub' && r2 < 1.66 && scrubSoapCarry > 0.10) {
              const rimT = (r2 - 1.0) / 0.66;
              const rimBell = Math.sin(rimT * Math.PI);
              const rimRate = rimBell * rimBell * Math.min(1.0, subDt * 7.5 + 0.11);
              const wallNoise = 0.78 + 0.34 * fbm2(pu * 9.5, pv * 9.5, 3.7);
              const rimCap = clamp01(scrubSoapCarry * 0.82 * wallNoise);
              const plowPush = Math.max(0, rimCap - fFoam[idx]) * rimRate * 0.56;
              fFoam[idx] = clamp01(fFoam[idx] + plowPush);
              fWet[idx] = clamp01(fWet[idx] + rimRate * scrubWetCarry * 0.42);
              fWater[idx] = clamp01(fWater[idx] + rimRate * scrubWetCarry * 0.16);
              fWaterDirty[idx] = clamp01(fWaterDirty[idx] * 0.82 + scrubSlurryCarry * 0.18);
              if (plowPush > 0.001) {
                fSlurry[idx] = clamp01(fSlurry[idx] * (1.0 - plowPush * 0.45) + scrubSlurryCarry * plowPush * 0.45);
              }
              fGrooveStr[idx] *= (1.0 - rimRate * 0.55);
              touchedWash = true;
              touchedGroove = true;
              touchedWater = true;
            } else if (toolKey === 'scrub' && r2 < 1.62 && scrubWetCarry > 0.08) {
              // Water-only wet brushing gently splashes moisture outward without generating any soap foam
              const rimT = (r2 - 1.0) / 0.62;
              const rimBell = Math.sin(rimT * Math.PI);
              const rimRate = rimBell * rimBell * Math.min(1.0, subDt * 7.5 + 0.12);
              fWet[idx] = clamp01(fWet[idx] + rimRate * scrubWetCarry * 0.36);
              fWater[idx] = clamp01(fWater[idx] + rimRate * scrubWetCarry * 0.10);
              touchedWash = true;
              touchedWater = true;
            } else if (toolKey === 'rinse' && r2 < 2.35) {
              const floodT = 1.0 - (r2 - 1.0) / 1.35;
              const floodRate = floodT * floodT * Math.min(1.0, subDt * 11.5 + 0.18);
              const invLen = 1.0 / Math.max(0.05, Math.hypot(dxW, dzW));
              const outX = dxW * invLen;
              const outZ = dzW * invLen;
              fWater[idx] = clamp01(fWater[idx] + floodRate * 0.58);
              fWet[idx] = clamp01(fWet[idx] + floodRate * 0.72);
              fFlowX[idx] = clampSigned(fFlowX[idx] * 0.76 + (outX * 0.68 + dirX * 0.32) * floodT * 0.65);
              fFlowZ[idx] = clampSigned(fFlowZ[idx] * 0.76 + (outZ * 0.68 + dirZ * 0.32) * floodT * 0.65);
              touchedWash = true;
              touchedWater = true;
            } else if (toolKey === 'vacuum' && r2 < 1.56 && vacFoamLocal > 0.16 && Math.abs(nxA) > 0.52) {
              const edgeT = (r2 - 1.0) / 0.56;
              const edgeBell = Math.sin(edgeT * Math.PI);
              const flankMask = clamp01((Math.abs(nxA) - 0.52) / 0.48);
              const edgeRate = edgeBell * edgeBell * flankMask * Math.min(1.0, subDt * 9.0 + 0.14);
              const sideNoise = 0.80 + 0.30 * fbm2(pu * 11.5, pv * 11.5, 6.1);
              fFoam[idx] = clamp01(fFoam[idx] + edgeRate * vacFoamLocal * 0.30 * sideNoise);
              touchedWash = true;
            }
            continue;
          }

          const falloff = (1.0 - r2) * (1.0 - r2);
          hitCells++;

          if (toolKey === 'vacuum') {
            const vacRate = falloff * Math.min(1.0, subDt * 18.0 + 0.32);
            const oldDust = fDust[idx];
            if (oldDust > 0.002) {
              const dryFactor = 1.0 - fWet[idx] * 0.75;
              // Thin dust clears effortlessly in 1 crisp sweep; thick powdery drifts peel away with tactile weight!
              const thicknessResist = 1.0 - clamp01((oldDust - 0.45) / 0.55) * 0.24;
              const removed = oldDust * vacRate * 1.52 * dryFactor * thicknessResist;
              fDust[idx] = clamp01(oldDust - removed);
              dirtyAccum += removed;
              touchedDirt = true;
            }
            if (fMud[idx] > 0.05 && fWet[idx] < 0.25) {
              fMud[idx] = clamp01(fMud[idx] - vacRate * 0.04);
              touchedWash = true;
            }
            // Realistic domestic cordless vacuum vs. wet foam (Option A):
            // Sucks away a large portion of surface fluffy foam (carving a clear thinned suction lane)
            // down to a damp residual froth film, while leaving deep moisture/soap for rinse + squeegee!
            const oldFoam = fFoam[idx];
            if (oldFoam > 0.08) {
              const foamResidualFloor = 0.14 + 0.08 * fbm2(pu * 13.0, pv * 13.0, 4.1);
              if (oldFoam > foamResidualFloor) {
                const excessFoam = oldFoam - foamResidualFloor;
                const suckedFoam = excessFoam * vacRate * 1.18;
                fFoam[idx] = clamp01(oldFoam - suckedFoam);
                wetFoamAccum += suckedFoam;
                dirtyAccum += suckedFoam * 0.45;
                touchedWash = true;
              }
              if (fGrooveStr[idx] > 0.01) {
                fGrooveStr[idx] *= (1.0 - vacRate * 0.85);
                touchedGroove = true;
              }
              if (fWet[idx] > 0.28) {
                fWet[idx] = clamp01(fWet[idx] - (fWet[idx] - 0.28) * vacRate * 0.24);
                touchedWash = true;
              }
            }
            // Wet-dry suction: vacuuming over pooled surface water realistically draws up excess puddle film
            if (fWater[idx] > 0.04) {
              const suckedW = fWater[idx] * vacRate * 0.48;
              fWater[idx] = clamp01(fWater[idx] - suckedW);
              wetFoamAccum += suckedW * 0.65;
              touchedWater = true;
            }
          } else if (toolKey === 'foam') {
            touchedWash = true;
            touchedGroove = true;
            state.hasActiveFoam = true;
            const rate = falloff * Math.min(1.0, subDt * 15.0 + 0.24);
            const prevFoam = fFoam[idx];
            // High-flow lush billowy snow-foam cannon output
            const puffNoise = 0.86 + 0.22 * fbm2(pu * 10.5, pv * 10.5, 1.9);
            const sprayTarget = clamp01(0.94 * puffNoise);
            if (prevFoam < sprayTarget) {
              fFoam[idx] = clamp01(prevFoam + (sprayTarget - prevFoam) * rate * 1.18);
            }
            // Fresh thick sprayed foam gently blankets over any old brush grooves
            fGrooveStr[idx] *= (1.0 - rate * 0.65);
            fWet[idx] = clamp01(fWet[idx] + rate * 0.98);

            // REAL PHYSICS LINKAGE: spraying liquid foam onto un-vacuumed dry dust turns it into muddy slurry!
            const oldDust = fDust[idx];
            if (oldDust > 0.01) {
              const turnMud = oldDust * rate * 0.85;
              fDust[idx] = clamp01(oldDust - turnMud);
              fMud[idx] = clamp01(fMud[idx] + turnMud * 0.36);
              fSlurry[idx] = clamp01(fSlurry[idx] + turnMud * 0.42);
              touchedDirt = true;
            } else {
              // Freshly sprayed snow-foam starts crisp & white; only a tiny soft trace starts wicking at the base
              // (real gradual soak-up happens gently in stepFluid(), and full browning happens when scrubbing!)
              const mudTint = clamp01(fMud[idx] * 0.14 + fGrime[idx] * 0.12 + fStain[idx] * 0.08);
              fSlurry[idx] = clamp01(fSlurry[idx] * (1.0 - rate * 0.22) + mudTint * rate * 0.18);
            }
            fMud[idx] = clamp01(fMud[idx] - rate * 0.06);
            if (fStain[idx] > 0.01) {
              fStain[idx] = clamp01(fStain[idx] - rate * 0.08);
              touchedDirt = true;
            }
            dirtyAccum += fMud[idx] + fStain[idx] * 0.5 + fGrime[idx] * 0.6;
          } else if (toolKey === 'scrub') {
            const rate = falloff * Math.min(1.0, subDt * 10.2 + 0.15);
            const mud = fMud[idx];
            const wet = Math.max(fWet[idx], fWater[idx]);
            const foam = fFoam[idx];
            const effectiveWet = Math.max(wet, scrubWetCarry * falloff * 0.86);
            const effectiveSoap = Math.max(foam, scrubSoapCarry * falloff * 0.82);

            if (effectiveWet < 0.05 && effectiveSoap < 0.04) {
              // STATE 1: Dry carpet scrub — zero fake foam, physically brushes loose dry dust & brittle dried mud crust!
              dryScrubHits++;
              if (mud > 0.01) {
                fMud[idx] = clamp01(mud - mud * rate * 0.28);
                touchedWash = true;
              }
              if (fDust[idx] > 0.01) {
                fDust[idx] = clamp01(fDust[idx] - fDust[idx] * rate * 0.52);
                touchedDirt = true;
              }
              dirtyAccum += mud * 0.45 + fDust[idx] * 0.35;
            } else if (effectiveSoap < 0.04) {
              // STATE 2: Water-only wet scrub (no detergent!) — ZERO soap foam generated,
              // genuinely loosens damp mud & light stains via bristle agitation + water!
              waterOnlyScrubHits++;
              touchedWash = true;
              const wetBoost = 0.56 + effectiveWet * 0.58;
              const loosenMud = mud * rate * wetBoost;
              fMud[idx] = clamp01(mud - loosenMud);

              let loosenChem = 0;
              if (fStain[idx] > 0.005 || fGrime[idx] > 0.005 || fDust[idx] > 0.005) {
                const lStain = fStain[idx] * rate * (0.36 + effectiveWet * 0.28);
                const lGrime = fGrime[idx] * rate * (0.34 + effectiveWet * 0.26);
                const lDust  = fDust[idx] * rate * 1.05;
                fStain[idx] = clamp01(fStain[idx] - lStain);
                fGrime[idx] = clamp01(fGrime[idx] - lGrime);
                fDust[idx]  = clamp01(fDust[idx] - lDust);
                loosenChem = lStain * 0.65 + lGrime * 0.90 + lDust * 0.50;
                touchedDirt = true;
              }

              // Stir damp water film & tint water turbidity with loosened mud (strictly NO fFoam!)
              const mudSuspended = loosenMud * 1.45 + loosenChem * 0.85;
              if (fWater[idx] > 0.015 || mudSuspended > 0.004) {
                fWater[idx] = clamp01(Math.max(fWater[idx], effectiveWet * 0.22 * falloff) + mudSuspended * 0.14);
                fWaterDirty[idx] = clamp01(fWaterDirty[idx] * 0.88 + mudSuspended * 0.95 + mud * rate * 0.35);
                const invLen = 1.0 / Math.max(0.04, Math.hypot(dxW, dzW));
                const swirlX = (-dzW * invLen) * 0.45 + dirX * 0.55;
                const swirlZ = (dxW * invLen) * 0.45 + dirZ * 0.55;
                fFlowX[idx] = clampSigned(fFlowX[idx] * 0.72 + swirlX * falloff * 0.36);
                fFlowZ[idx] = clampSigned(fFlowZ[idx] * 0.72 + swirlZ * falloff * 0.36);
                touchedWater = true;
              }
              fWet[idx] = clamp01(Math.max(fWet[idx], effectiveWet * 0.94));
              dirtyAccum += mud * 0.75 + loosenChem + fWaterDirty[idx] * 0.35;
            } else {
              // STATE 3: Soapy foam scrub — rich lather whipping & deep surfactant stain/oil emulsification
              touchedWash = true;
              touchedGroove = true;
              const soapPresence = clamp01((effectiveSoap - 0.04) / 0.24);
              const moisture = clamp01(effectiveWet * 0.85 + effectiveSoap * 1.35);
              const soapBoost = 0.78 + effectiveWet * 0.85 + effectiveSoap * 0.95;

              const loosenMud = mud * rate * soapBoost;
              fMud[idx] = clamp01(mud - loosenMud);

              let loosenChem = 0;
              if (fStain[idx] > 0.005 || fGrime[idx] > 0.005 || fDust[idx] > 0.005) {
                const lStain = fStain[idx] * rate * (0.68 + effectiveSoap * 1.08 + effectiveWet * 0.58);
                const lGrime = fGrime[idx] * rate * (0.64 + effectiveSoap * 1.04 + effectiveWet * 0.54);
                const lDust  = fDust[idx] * rate * 1.20;
                fStain[idx] = clamp01(fStain[idx] - lStain);
                fGrime[idx] = clamp01(fGrime[idx] - lGrime);
                fDust[idx]  = clamp01(fDust[idx] - lDust);
                loosenChem = lStain * 1.05 + lGrime * 1.50 + lDust * 0.70;
                touchedDirt = true;
              }

              const rDist = Math.sqrt(r2);
              const organicEdge = 0.88 + 0.24 * fbm2(pu * 13.0, pv * 13.0, 4.1);
              // Gentle rotary trough (0.68 center -> 0.96 whipped outer crest) so scrubbing whips plush lather
              // instead of thinning out sprayed foam!
              const bowlFactor = rDist < 0.72 ? (0.68 + rDist * 0.24) : (0.85 + (rDist - 0.72) * 0.42);
              // Modest realistic aeration (~1.35x existing soap): sprayed areas whip into thick creamy suds,
              // while dragging far onto bare carpet still depletes naturally!
              const soapBudget = Math.min(0.96, Math.max(foam, effectiveSoap) * 1.35);
              const latherTarget = clamp01(Math.min(soapBudget, bowlFactor * (0.62 + moisture * 0.38) * organicEdge));
              const latherStep = rate * 0.82 * moisture;
              fFoam[idx] = clamp01(foam + (latherTarget - foam) * latherStep + (loosenMud + loosenChem) * 0.14 * soapPresence);

              if (distWorld > 0.006) {
                const nA = fbm2(localAcross * 18.0 + cu * 19.0, localAlong * 3.5 + cv * 19.0, 2.7);
                const nB = fbm2(localAcross * 32.0 - cu * 11.0, localAlong * 5.0 + cv * 13.0, 6.3);
                const organicStreak = clamp01(0.5 + nA * 0.34 + nB * 0.22);
                const gBlend = Math.min(1.0, falloff * 0.55);
                fGrooveRidge[idx] = fGrooveRidge[idx] * (1.0 - gBlend) + organicStreak * gBlend;
                fGrooveStr[idx] = clamp01(fGrooveStr[idx] * (1.0 - gBlend * 0.3) + falloff * 0.75 * gBlend);
                fGrooveDx[idx] = fGrooveDx[idx] * (1.0 - gBlend) + dirX * gBlend;
                fGrooveDz[idx] = fGrooveDz[idx] * (1.0 - gBlend) + dirZ * gBlend;
              } else {
                const softWhip = clamp01(0.5 + fbm2(pu * 24.0, pv * 24.0, 8.2) * 0.35);
                const gBlend = Math.min(1.0, falloff * 0.25);
                fGrooveRidge[idx] = fGrooveRidge[idx] * (1.0 - gBlend) + softWhip * gBlend;
                fGrooveStr[idx] *= (1.0 - falloff * 0.25);
              }

              // Vivid emulsification: lifted mud & stains visibly turn white foam into marbled cappuccino-brown suds!
              let slurryVal = clamp01(fSlurry[idx] + loosenMud * 2.55 + loosenChem * 2.15);
              if (px > 0 && px < S - 1 && py > 0 && py < S - 1) {
                const nAvg = (fSlurry[idx - 1] + fSlurry[idx + 1] + fSlurry[idx - S] + fSlurry[idx + S]) * 0.25;
                slurryVal = slurryVal * 0.54 + nAvg * 0.30 + scrubSlurryCarry * 0.16;
              }
              fSlurry[idx] = clamp01(slurryVal);
              fWet[idx] = clamp01(Math.max(fWet[idx], effectiveWet * 0.96) + rate * 0.44 * moisture);
              dirtyAccum += mud + loosenChem + fSlurry[idx] * 0.50;
            }
          } else if (toolKey === 'squeegee') {
            touchedWash = true;
            touchedGroove = true;
            touchedWater = true;
            const scrape = falloff * 0.98;
            const takeFoam = fFoam[idx] * scrape;
            const takeSlurry = fSlurry[idx];
            const takeWater = fWater[idx] * falloff * 0.98;
            const takeWaterDirty = fWaterDirty[idx];
            // Squeezing the heavy rubber blade carves a crisp clean line: scrapes away standing glossy water
            // and leaves wrung-out matte-damp wool (~52% deep fiber moisture) ready for the Warm-Air Dryer!
            const pressedFiberWater = Math.max(0, fWet[idx] - 0.52) * falloff * 0.92;
            const takeMud = fMud[idx] * (0.06 + fWet[idx] * 0.22 + fFoam[idx] * 0.16) * falloff * 0.32;

            fFoam[idx] = clamp01(fFoam[idx] - takeFoam);
            fMud[idx] = clamp01(fMud[idx] - takeMud);
            fWet[idx] = clamp01(fWet[idx] - pressedFiberWater);
            fWater[idx] = clamp01(fWater[idx] - takeWater);
            fGrooveStr[idx] *= (1.0 - scrape);
            fFlowX[idx] = clampSigned(fFlowX[idx] * 0.4 + dirX * falloff * 0.55);
            fFlowZ[idx] = clampSigned(fFlowZ[idx] * 0.4 + dirZ * falloff * 0.55);
            if (fFoam[idx] < 0.08) {
              fSlurry[idx] *= (1.0 - scrape * 0.92);
            }
            if (fDust[idx] > 0.01) {
              // Rubber blade sweeps both wet dust and loose dry surface dust!
              const dustSweep = fWet[idx] > 0.20 ? 0.58 : 0.34;
              fDust[idx] *= (1.0 - falloff * dustSweep);
              touchedDirt = true;
            }
            if (fGrime[idx] > 0.01 && fWet[idx] > 0.20) {
              fGrime[idx] *= (1.0 - falloff * 0.06);
              touchedDirt = true;
            }

            const foamWave = takeFoam + takeMud * 0.85;
            const liquidWave = takeWater + pressedFiberWater * 0.96;
            const waveMass = foamWave + liquidWave;
            if (waveMass > 0.002) {
              pushedAccum += waveMass;
              const incomingDirt = clamp01(
                takeSlurry * (takeFoam > 0.02 ? 0.92 : 0.42) +
                takeWaterDirty * 0.82 +
                takeMud * 1.65
              );
              dirtyAccum += incomingDirt * waveMass;

              const destX = Math.round(px + pushTexX);
              const destY = Math.round(py + pushTexY);

              if (destX >= 1 && destX < S - 1 && destY >= 1 && destY < S - 1) {
                const dIdx = destY * S + destX;
                if (foamWave > 0.001) {
                  const oldF = fFoam[dIdx];
                  const addF = foamWave * 0.94;
                  const newF = clamp01(oldF + addF);
                  fSlurry[dIdx] = clamp01(
                    (fSlurry[dIdx] * oldF + incomingDirt * addF) / Math.max(0.01, oldF + addF)
                  );
                  fFoam[dIdx] = newF;
                  fGrooveStr[dIdx] *= 0.30;
                }
                if (liquidWave > 0.001) {
                  const oldL = fWater[dIdx];
                  const addL = liquidWave * 1.12;
                  fWater[dIdx] = clamp01(oldL + addL);
                  fWaterDirty[dIdx] = clamp01(
                    (fWaterDirty[dIdx] * oldL + incomingDirt * addL) / Math.max(0.01, oldL + addL)
                  );
                  fFlowX[dIdx] = clampSigned(fFlowX[dIdx] * 0.40 + dirX * Math.min(1.0, 0.62 + waveMass * 0.85));
                  fFlowZ[dIdx] = clampSigned(fFlowZ[dIdx] * 0.40 + dirZ * Math.min(1.0, 0.62 + waveMass * 0.85));
                }
                fWet[dIdx] = clamp01(fWet[dIdx] + pressedFiberWater * 0.75);
                if (!validMask[dIdx]) {
                  state.runoffEnergy = Math.min(1.0, state.runoffEnergy + waveMass * 0.009);
                  state.runoffSlurry = clamp01(state.runoffSlurry * 0.93 + incomingDirt * 0.07);
                }
                if (destX < minX) minX = destX;
                if (destX > maxX) maxX = destX;
                if (destY < minY) minY = destY;
                if (destY > maxY) maxY = destY;
              } else {
                state.runoffEnergy = Math.min(1.0, state.runoffEnergy + waveMass * 0.020);
                state.runoffSlurry = clamp01(state.runoffSlurry * 0.90 + incomingDirt * 0.10);
              }
            }
          } else if (toolKey === 'rinse') {
            touchedWash = true;
            touchedGroove = true;
            touchedWater = true;
            const rate = falloff * Math.min(1.0, subDt * 13.0 + 0.20);
            const oldFoam = fFoam[idx];
            const oldMud = fMud[idx];
            const oldSlurry = fSlurry[idx];

            // High-pressure crystal-clear fan jet floods clean glistening water & hydro-blasts foam, loose dust & mud!
            const clearedFoam = Math.min(oldFoam, rate * 1.72);
            fFoam[idx] = clamp01(oldFoam - clearedFoam);
            fSlurry[idx] = clamp01(oldSlurry - rate * 1.75);
            fMud[idx] = clamp01(oldMud - rate * 0.58);
            fWet[idx] = clamp01(fWet[idx] + rate * 1.05);
            fGrooveStr[idx] *= (1.0 - rate * 1.45);

            const addCleanWater = rate * 1.18;
            const oldW = fWater[idx];
            // Flushing dirty foam or mud generates an immediate warm brown dirty-water plume that clears under clean rinse!
            const dirtFlush = clamp01(oldMud * 0.95 + oldSlurry * Math.max(oldFoam, 0.35) * 1.35 + fGrime[idx] * 0.45);
            fWater[idx] = clamp01(oldW + addCleanWater);
            fWaterDirty[idx] = clamp01(
              (fWaterDirty[idx] * oldW * 0.58 + dirtFlush * rate * 1.25) / Math.max(0.05, oldW + addCleanWater * 1.15)
            );

            const invLen = 1.0 / Math.max(0.04, Math.hypot(dxW, dzW));
            const blastX = (dxW * invLen) * 0.62 + dirX * 0.38;
            const blastZ = (dzW * invLen) * 0.62 + dirZ * 0.38;
            fFlowX[idx] = clampSigned(fFlowX[idx] * 0.50 + blastX * falloff * 0.95);
            fFlowZ[idx] = clampSigned(fFlowZ[idx] * 0.50 + blastZ * falloff * 0.95);

            if (clearedFoam > 0.015 || oldMud > 0.02 || dirtFlush > 0.05) {
              const bx = Math.round(px + blastX * 5.2);
              const by = Math.round(py - blastZ * 5.2);
              if (bx >= 1 && bx < S - 1 && by >= 1 && by < S - 1) {
                const bIdx = by * S + bx;
                fFoam[bIdx] = clamp01(fFoam[bIdx] + clearedFoam * 0.32);
                if (clearedFoam > 0.015) {
                  fSlurry[bIdx] = clamp01(Math.max(fSlurry[bIdx], oldSlurry * 0.92));
                }
                fWater[bIdx] = clamp01(fWater[bIdx] + rate * 0.42);
                fWaterDirty[bIdx] = clamp01(fWaterDirty[bIdx] * 0.52 + Math.max(dirtFlush, oldSlurry * 0.95, oldMud) * 0.68);
                fFlowX[bIdx] = clampSigned(fFlowX[bIdx] * 0.58 + blastX * 0.62);
                fFlowZ[bIdx] = clampSigned(fFlowZ[bIdx] * 0.58 + blastZ * 0.62);
                if (bx < minX) minX = bx;
                if (bx > maxX) maxX = bx;
                if (by < minY) minY = by;
                if (by > maxY) maxY = by;
              }
            }

            if (fDust[idx] > 0.005 || fStain[idx] > 0.005 || fGrime[idx] > 0.005) {
              fDust[idx]  = clamp01(fDust[idx] - rate * 1.45);
              fStain[idx] = clamp01(fStain[idx] - rate * 0.18);
              fGrime[idx] = clamp01(fGrime[idx] - rate * 0.22);
              touchedDirt = true;
            }
            dirtyAccum += oldFoam + oldMud * 0.55;
            if (oldFoam + oldMud * 0.55 > 0.04 || fWater[idx] > 0.35) {
              state.runoffEnergy = Math.min(1.0, state.runoffEnergy + rate * 0.0016);
              state.runoffSlurry = clamp01(state.runoffSlurry * 0.94 + (oldSlurry * 0.82 + oldMud * 0.55) * 0.06);
            }
          } else if (toolKey === 'dryer') {
            touchedWash = true;
            touchedWater = true;
            const rate = falloff * Math.min(1.0, subDt * 7.8 + 0.08);
            const oldWet = fWet[idx];
            const oldWater = fWater[idx];
            fWet[idx] = clamp01(oldWet - rate * 0.86);
            fWater[idx] = clamp01(oldWater - rate * 1.65);
            fFoam[idx] = clamp01(fFoam[idx] - rate * 0.25);
            // Warm air jet also blows away light loose dry surface dust!
            if (fDust[idx] > 0.01 && oldWet < 0.18) {
              fDust[idx] = clamp01(fDust[idx] - rate * 0.48);
              touchedDirt = true;
            }
            pushedAccum += (oldWet + oldWater) * rate;
          }
        }
      }
    }

    if (maxX >= minX && maxY >= minY) {
      syncRegion(minX, minY, maxX, maxY, touchedWash, touchedDirt, touchedGroove, touchedWater);
      if (touchedWater) {
        state.hasActiveWater = true;
        const endCuC = u1 * WASH_INNER_SPAN + WASH_PAD;
        const endCvC = v1 * WASH_INNER_SPAN + WASH_PAD;
        if (toolKey === 'rinse') {
          injectWaveImpulse(endCuC, endCvC, rAcross * 1.12, rAlong * 0.95, dirX, dirZ, perpX, perpZ, 0.42, 0.96);
          syncWaveTexture();
        } else if (toolKey === 'squeegee' && pushedAccum > 0.05) {
          const leadCu = endCuC + dirX * (rAlong * 1.35 / Math.max(0.1, extW));
          const leadCv = endCvC - dirZ * (rAlong * 1.35 / Math.max(0.1, extD));
          injectWaveImpulse(leadCu, leadCv, rAcross * 1.05, rAlong * 0.72, dirX, dirZ, perpX, perpZ, 0.34, 0.65);
          syncWaveTexture();
        } else if (toolKey === 'scrub' && waterOnlyScrubHits > 0) {
          injectWaveImpulse(endCuC, endCvC, rAcross * 0.88, rAlong * 0.88, dirX, dirZ, perpX, perpZ, 0.14, 0.42);
          syncWaveTexture();
        }
      }
    }

    return {
      pushedAmount: pushedAccum / Math.max(1, hitCells),
      dirtyLoad: dirtyAccum / Math.max(1, hitCells),
      wetFoamLoad: wetFoamAccum / Math.max(1, hitCells),
      contact: hitCells > 0,
      needsFoam: toolKey === 'scrub' && hitCells > 0 && dryScrubHits > hitCells * 0.70,
      needsSoap: toolKey === 'scrub' && hitCells > 0 && waterOnlyScrubHits > hitCells * 0.65
    };
  }

  function stepFluid(dt) {
    state.runoffEnergy = Math.max(0, state.runoffEnergy - dt * 0.075);

    // 1. High-frame-rate 128x128 Symplectic Shallow-Water Wave Equation (strict CFL c2=0.20 < 0.25!)
    //    Propagates crisp real ripples & impact splash agitation across wet regions every frame (<0.25ms!)
    let waveActive = false;
    for (let i = 0; i < wCount; i += 13) {
      if (Math.abs(fWaveH[i]) > 0.004 || Math.abs(fWaveV[i]) > 0.004 || fWaveAgit[i] > 0.01) {
        waveActive = true;
        break;
      }
    }
    if (waveActive) {
      const waveDamp = Math.exp(-dt * 4.4);
      const agitDecay = Math.exp(-dt * 5.8);
      const c2 = 0.205; // strictly below 0.25 CFL stability bound for 4-neighbor discrete Laplacian!
      tmpWaveH.set(fWaveH);
      for (let y = 1; y < W_SZ - 1; y++) {
        const row = y * W_SZ;
        const sy = Math.min(S - 1, y * 2) * S;
        for (let x = 1; x < W_SZ - 1; x++) {
          const i = row + x;
          const localWater = fWater[sy + Math.min(S - 1, x * 2)];
          if (localWater < 0.012) {
            fWaveH[i] *= 0.72;
            fWaveV[i] *= 0.65;
            fWaveAgit[i] *= agitDecay;
            continue;
          }
          const lap = tmpWaveH[i - 1] + tmpWaveH[i + 1] + tmpWaveH[i - W_SZ] + tmpWaveH[i + W_SZ] - 4.0 * tmpWaveH[i];
          const vNext = clampSigned((fWaveV[i] + lap * c2) * waveDamp);
          const hNext = clampSigned(tmpWaveH[i] + vNext);
          fWaveV[i] = vNext;
          fWaveH[i] = hNext;
          fWaveAgit[i] *= agitDecay;
        }
      }
      syncWaveTexture();
    }

    state.simAccum += dt;
    // Tick 256x256 liquid flow & foam relaxation at ~30 Hz
    if (state.simAccum < 0.033) return false;
    const stepDt = Math.min(0.08, state.simAccum);
    state.simAccum = 0;

    let hasActiveFluid = false;
    let anyWater = false;
    for (let i = 0; i < count; i += 17) {
      if (fWater[i] > 0.008) {
        anyWater = true;
        hasActiveFluid = true;
        break;
      }
      if (fFoam[i] > 0.012 || fWet[i] > 0.012) {
        hasActiveFluid = true;
      }
    }
    state.hasActiveWater = anyWater || waveActive;
    if (!hasActiveFluid) return false;

    const foamDiff = Math.min(0.16, stepDt * 1.9);
    const wetDiff = Math.min(0.11, stepDt * 0.95);
    const waterDiffRug = Math.min(0.28, stepDt * 5.2);
    const waterDiffFloor = Math.min(0.42, stepDt * 9.0);
    // Natural slow ambient evaporation inside damp wool (so the Warm-Air Dryer is the real hero!),
    // while thin spilled moisture on the hard studio floor still dries cleanly.
    const evapRug = stepDt * 0.0012;
    const evapFloor = stepDt * 0.015;
    const advScale = stepDt * 38.0; // texels per unit velocity
    const flowDamp = Math.max(0.0, 1.0 - stepDt * 2.8);

    tmpFoam.set(fFoam);
    tmpSlurry.set(fSlurry);
    tmpWet.set(fWet);
    tmpWater.set(fWater);
    tmpWaterDirty.set(fWaterDirty);
    tmpFlowX.set(fFlowX);
    tmpFlowZ.set(fFlowZ);

    for (let y = 1; y < S - 1; y++) {
      const row = y * S;
      const borderY = Math.min(y, S - 1 - y);
      for (let x = 1; x < S - 1; x++) {
        const i = row + x;
        const cF = tmpFoam[i];
        const cW = tmpWet[i];
        const cL = tmpWater[i];
        if (cF < 0.004 && cW < 0.004 && cL < 0.004) {
          if (tmpWater[i - 1] + tmpWater[i + 1] + tmpWater[i - S] + tmpWater[i + S] < 0.012) continue;
        }

        const avgF = (tmpFoam[i - 1] + tmpFoam[i + 1] + tmpFoam[i - S] + tmpFoam[i + S]) * 0.25;
        const avgS = (tmpSlurry[i - 1] + tmpSlurry[i + 1] + tmpSlurry[i - S] + tmpSlurry[i + S]) * 0.25;
        const avgW = (tmpWet[i - 1] + tmpWet[i + 1] + tmpWet[i - S] + tmpWet[i + S]) * 0.25;
        const avgL = (tmpWater[i - 1] + tmpWater[i + 1] + tmpWater[i - S] + tmpWater[i + S]) * 0.25;
        const avgLD = (tmpWaterDirty[i - 1] + tmpWaterDirty[i + 1] + tmpWaterDirty[i - S] + tmpWaterDirty[i + S]) * 0.25;

        const onFloor = !validMask[i];
        const localDiff = onFloor ? Math.min(0.24, foamDiff * 1.35) : foamDiff;
        const floorMelt = onFloor ? (cF < 0.14 ? stepDt * 0.045 : stepDt * 0.012) : 0;

        const borderDist = Math.min(borderY, Math.min(x, S - 1 - x));
        const edgeFade = borderDist < 9 ? (borderDist / 9.0) : 1.0;

        const vx = clampSigned(tmpFlowX[i] * flowDamp + edgeSlopeX[i] * stepDt * 4.4 * (cL > 0.04 ? 1.0 : 0.2));
        const vz = clampSigned(tmpFlowZ[i] * flowDamp + edgeSlopeZ[i] * stepDt * 4.4 * (cL > 0.04 ? 1.0 : 0.2));

        let advL = cL;
        let advLD = tmpWaterDirty[i];
        if (Math.abs(vx) > 0.015 || Math.abs(vz) > 0.015) {
          const srcX = Math.max(1, Math.min(S - 2, x - vx * advScale));
          const srcY = Math.max(1, Math.min(S - 2, y + vz * advScale));
          const ix = srcX | 0;
          const iy = srcY | 0;
          const fx = srcX - ix;
          const fy = srcY - iy;
          const j00 = iy * S + ix;
          const j10 = j00 + 1;
          const j01 = j00 + S;
          const j11 = j01 + 1;
          const sampleL =
            (tmpWater[j00] * (1 - fx) + tmpWater[j10] * fx) * (1 - fy) +
            (tmpWater[j01] * (1 - fx) + tmpWater[j11] * fx) * fy;
          const sampleLD =
            (tmpWaterDirty[j00] * (1 - fx) + tmpWaterDirty[j10] * fx) * (1 - fy) +
            (tmpWaterDirty[j01] * (1 - fx) + tmpWaterDirty[j11] * fx) * fy;
          advL = cL * 0.40 + sampleL * 0.60;
          advLD = tmpWaterDirty[i] * 0.45 + sampleLD * 0.55;
        }

        const wDiff = onFloor ? waterDiffFloor : waterDiffRug;
        // Porous carpet sponge physics: free surface water rapidly soaks DOWN into carpet fibers (~2s)
        // leaving sharp, richly dark saturated wet wool (ZERO lingering jelly!), while non-porous oak/slate
        // floor retains crisp shimmering puddles that slowly spread and drain!
        const liquidDrain = onFloor ? (stepDt * 0.036) : (stepDt * (0.28 + advL * 0.24));
        const soakedIntoRug = onFloor ? 0.0 : Math.min(advL, liquidDrain);
        const nextL = clamp01((advL + (avgL - advL) * wDiff - liquidDrain) * edgeFade);
        const nextLD = clamp01(advLD + (avgLD - advLD) * (wDiff * 0.85));

        fWater[i] = nextL;
        fWaterDirty[i] = nextLD;
        fFlowX[i] = vx;
        fFlowZ[i] = vz;

        fFoam[i] = clamp01((cF + (avgF - cF) * localDiff - floorMelt) * edgeFade);
        // Gentle diffused capillary wicking: resting white foam slowly softens into a pale warm cream veil
        // over muddy/stained patches (soft cloud blur, NEVER an instant sharp stain stamp — deep browning happens on scrub!)
        const slurryDiff = Math.min(0.42, localDiff * 2.2 + (cF > 0.12 ? stepDt * 1.4 : 0));
        let nextS = tmpSlurry[i] + (avgS - tmpSlurry[i]) * slurryDiff;
        if (!onFloor && cF > 0.14) {
          const soakCap = clamp01(fMud[i] * 0.28 + fGrime[i] * 0.24 + fStain[i] * 0.16);
          if (soakCap > nextS) {
            nextS += (soakCap - nextS) * Math.min(0.18, stepDt * 0.24);
          }
        }
        fSlurry[i] = clamp01(nextS);
        const wetBase = onFloor
          ? (cW + (avgW - cW) * wetDiff - evapFloor)
          : Math.max(cW + (avgW - cW) * wetDiff - evapRug + soakedIntoRug * 0.85, nextL * 0.78);
        fWet[i] = clamp01(wetBase * edgeFade);
      }
    }

    syncRegion(0, 0, S - 1, S - 1, true, false, false, true);
    return true;
  }

  /**
   * Locate the most noticeable remaining uncleaned/foamy/wet spot on the rug
   * for pure visual halo guidance (zero auto-clean cheating!).
   */
  function findWorstRemainingSpot(debrisField = null) {
    if (debrisField && debrisField.state.remaining > 0 && typeof debrisField.findRemainingSpot === 'function') {
      const ds = debrisField.findRemainingSpot();
      if (ds) {
        return {
          x: ds.x,
          z: ds.z,
          u: ds.x / Math.max(0.1, widthWorld) + 0.5,
          v: 0.5 - ds.z / Math.max(0.1, depthWorld),
          kind: 'debris',
          toolKey: 'vacuum',
          label: '残留杂物 · 用 🧹 吸尘 吸净'
        };
      }
    }

    let bestDirtScore = 0;
    let bestDirtIdx = -1;
    let bestDirtKind = 'mud';
    let bestFoamScore = 0;
    let bestFoamIdx = -1;
    let bestWetScore = 0;
    let bestWetIdx = -1;

    const stride = 2;
    for (let y = 0; y < S; y += stride) {
      const row = y * S;
      for (let x = 0; x < S; x += stride) {
        const i = row + x;
        if (!validMask[i]) continue;
        const mud = fMud[i];
        const stain = fStain[i];
        const grime = fGrime[i];
        const dust = fDust[i];
        const foam = fFoam[i];
        const wet = fWet[i];
        const water = fWater[i];

        const dScore = mud * 1.45 + stain * 1.25 + grime * 1.35 + dust * 0.90;
        if (dScore > bestDirtScore) {
          bestDirtScore = dScore;
          bestDirtIdx = i;
          if (dust > Math.max(mud, stain, grime) * 1.15) bestDirtKind = 'dust';
          else if (mud >= stain && mud >= grime) bestDirtKind = 'mud';
          else if (grime >= stain) bestDirtKind = 'grime';
          else bestDirtKind = 'stain';
        }
        if (foam > bestFoamScore) {
          bestFoamScore = foam;
          bestFoamIdx = i;
        }
        const wScore = water * 1.6 + wet;
        if (wScore > bestWetScore) {
          bestWetScore = wScore;
          bestWetIdx = i;
        }
      }
    }

    const idxToSpot = (idx, kind, toolKey, label) => {
      const py = Math.floor(idx / S);
      const px = idx - py * S;
      const uC = px / (S - 1);
      const vC = py / (S - 1);
      const uRug = Math.max(0, Math.min(1, (uC - WASH_PAD) / WASH_INNER_SPAN));
      const vRug = Math.max(0, Math.min(1, (vC - WASH_PAD) / WASH_INNER_SPAN));
      return {
        x: (uRug - 0.5) * widthWorld,
        z: (0.5 - vRug) * depthWorld,
        u: uRug,
        v: vRug,
        kind,
        toolKey,
        label
      };
    };

    const dirtBlocked = state.hasVisibleDirt || (state.dirtCleanPct ?? state.cleanPct) < 99;
    if (bestDirtIdx >= 0 && (bestDirtScore > 0.085 || (dirtBlocked && bestDirtScore > 0.01))) {
      if (bestDirtKind === 'dust') {
        return idxToSpot(bestDirtIdx, 'dust', 'vacuum', '残留干灰 · 用 🧹 吸尘 吸净');
      }
      const needFoam = fFoam[bestDirtIdx] < 0.08;
      return idxToSpot(
        bestDirtIdx,
        bestDirtKind,
        needFoam ? 'foam' : 'scrub',
        needFoam ? '残留顽固污渍 · 先喷 🫧 泡沫 再 🌀 圆刷' : '残留顽固污渍 · 用 🌀 圆刷 揉搓瓦解'
      );
    }

    if (bestFoamIdx >= 0 && (bestFoamScore > 0.14 || (state.hasVisibleFoam && bestFoamScore > 0.012))) {
      return idxToSpot(bestFoamIdx, 'foam', 'rinse', '残留泡沫 · 用 🚿 冲水 或 🪒 刮水 冲净');
    }

    if (bestWetIdx >= 0 && (bestWetScore > 0.18 || state.hasVisibleWet || state.dryPct < 97)) {
      const hasStanding = fWater[bestWetIdx] > 0.14 || fWet[bestWetIdx] > 0.68;
      return idxToSpot(
        bestWetIdx,
        'wet',
        hasStanding ? 'squeegee' : 'dryer',
        hasStanding ? '局部积水较湿 · 先用刮水器再烘干' : '局部未干水汽 · 用暖风烘干机吹至蓬松'
      );
    }

    return null;
  }

  function clearFloorApronResiduals() {
    let changed = false;
    for (let i = 0, o = 0; i < count; i++, o += 4) {
      if (validMask[i]) continue;
      if (fWater[i] > 0 || fWaterDirty[i] > 0 || fFoam[i] > 0 || fSlurry[i] > 0 || fWet[i] > 0) {
        fWater[i] = 0;
        fWaterDirty[i] = 0;
        fFoam[i] = 0;
        fSlurry[i] = 0;
        fWet[i] = 0;
        fFlowX[i] = 0;
        fFlowZ[i] = 0;
        rgba[o + 1] = 0;
        rgba[o + 2] = 0;
        rgba[o + 3] = 0;
        waterRgba[o] = 0;
        waterRgba[o + 1] = 0;
        waterRgba[o + 2] = 128;
        waterRgba[o + 3] = 128;
        changed = true;
      }
    }
    if (changed) {
      state.runoffEnergy = 0;
      state.runoffSlurry = 0;
      texture.needsUpdate = true;
      waterTexture.needsUpdate = true;
    }
  }

  function dispose() {
    texture.dispose();
    dirtTexture.dispose();
    grooveTexture.dispose();
    waterTexture.dispose();
    waveTexture.dispose();
  }

  return {
    state,
    texture,
    dirtTexture,
    grooveTexture,
    waterTexture,
    waveTexture,
    resetClean,
    applyDirtyPreset,
    applyTool,
    stepFluid,
    recomputeStats,
    findWorstRemainingSpot,
    clearFloorApronResiduals,
    dispose
  };
}
