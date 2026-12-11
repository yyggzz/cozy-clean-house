// =========================================================
// COZY CLEAN HOUSE — Step 3: 2D Mud, Foam, Slurry Bow-Wave & Wet-to-Dry Fluid Engine
// Encodes per-texel cleaning physics in a real-time 256x256 RGBA DataTexture:
//   R = mud     (0..1): Thick dried/wet earth, coffee & dust crust embedded in fibers
//   G = foam    (0..1): Volumetric soap suds (piles up into 3D bow-wave in front of squeegee!)
//   B = slurry  (0..1): Dirtiness of surface foam/water (0 = snow-white suds, 1 = muddy brown wash!)
//   A = wetness (0..1): Deep fiber saturation (dark rich wet sheen -> airy bright dry fluff)
// =========================================================

export const WASH_TEX_SIZE = 256;

export const WASH_TOOLS = {
  foam: {
    id: 'foam',
    label: '🫧 泡沫',
    radiusWorld: 0.44,
    acrossScale: 1.0,
    alongScale: 1.0,
    hint: '🫧 按住喷洒绵密泡沫并软化干泥块 · 随后可用圆刷起泡或刮水板推走'
  },
  scrub: {
    id: 'scrub',
    label: '🌀 圆刷',
    radiusWorld: 0.42,
    acrossScale: 1.0,
    alongScale: 1.0,
    hint: '🌀 电动圆刷强力起泡瓦解厚泥，把污垢揉成棕褐色脏泡沫'
  },
  squeegee: {
    id: 'squeegee',
    label: '🪒 刮水',
    radiusWorld: 0.56,
    acrossScale: 1.38, // Wide metallic carpet squeegee blade!
    alongScale: 0.34,
    hint: '🪒 沿任意方向推刮！脏泡沫和污水会在刮刀前方堆起浪涌并被推离毯面'
  },
  rinse: {
    id: 'rinse',
    label: '🚿 水枪',
    radiusWorld: 0.34,
    acrossScale: 1.18, // Crisp fan-jet pressure washer spray!
    alongScale: 0.52,
    hint: '🚿 高压扇形水柱强力冲净残余泥渍与泡沫，露出清澈湿润底色'
  },
  dryer: {
    id: 'dryer',
    label: '💨 烘干',
    radiusWorld: 0.54,
    acrossScale: 1.0,
    alongScale: 1.0,
    hint: '💨 暖风烘干湿润纤维，感受地毯从深色水光变回蓬松干爽的治愈瞬间'
  }
};

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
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
 * Create a self-contained 2D wash/fluid simulation surface for a rug.
 */
export function createWashSurface(THREE, widthWorld, depthWorld, alphaSampler = null) {
  const S = WASH_TEX_SIZE;
  const count = S * S;
  const rgba = new Uint8Array(count * 4);

  const fMud = new Float32Array(count);
  const fFoam = new Float32Array(count);
  const fSlurry = new Float32Array(count);
  const fWet = new Float32Array(count);

  // Scratch buffers for fluid advection / bow-wave pushing & gentle diffusion
  const tmpFoam = new Float32Array(count);
  const tmpSlurry = new Float32Array(count);
  const tmpWet = new Float32Array(count);

  // Precompute valid rug pixel mask (respects die-cut Bear / custom silhouettes!)
  const validMask = new Uint8Array(count);
  let validCount = 0;
  for (let y = 0; y < S; y++) {
    const v = y / (S - 1);
    for (let x = 0; x < S; x++) {
      const u = x / (S - 1);
      const ok = !alphaSampler || alphaSampler(u, v) >= 0.45;
      validMask[y * S + x] = ok ? 1 : 0;
      if (ok) validCount++;
    }
  }
  if (validCount < 16) validCount = count;

  const texture = new THREE.DataTexture(rgba, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.colorSpace = THREE.NoColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;

  const state = {
    size: S,
    widthWorld,
    depthWorld,
    texture,
    rgba,
    fMud,
    fFoam,
    fSlurry,
    fWet,
    dirtyRatio: 0,
    cleanPct: 100,
    dryPct: 100,
    wetAvg: 0,
    foamAvg: 0,
    runoffEnergy: 0,    // Tracks dirty water/foam pushed off rug edges for floor drain runoff!
    runoffSlurry: 0,
    completedNotified: false,
    simAccum: 0
  };

  function syncAll() {
    for (let i = 0, o = 0; i < count; i++, o += 4) {
      rgba[o]     = Math.round(clamp01(fMud[i]) * 255);
      rgba[o + 1] = Math.round(clamp01(fFoam[i]) * 255);
      rgba[o + 2] = Math.round(clamp01(fSlurry[i]) * 255);
      rgba[o + 3] = Math.round(clamp01(fWet[i]) * 255);
    }
    texture.needsUpdate = true;
  }

  function syncRegion(x0, y0, x1, y1) {
    const cx0 = Math.max(0, x0 | 0);
    const cy0 = Math.max(0, y0 | 0);
    const cx1 = Math.min(S - 1, x1 | 0);
    const cy1 = Math.min(S - 1, y1 | 0);
    for (let y = cy0; y <= cy1; y++) {
      let idx = y * S + cx0;
      let o = idx * 4;
      for (let x = cx0; x <= cx1; x++, idx++, o += 4) {
        rgba[o]     = Math.round(clamp01(fMud[idx]) * 255);
        rgba[o + 1] = Math.round(clamp01(fFoam[idx]) * 255);
        rgba[o + 2] = Math.round(clamp01(fSlurry[idx]) * 255);
        rgba[o + 3] = Math.round(clamp01(fWet[idx]) * 255);
      }
    }
    texture.needsUpdate = true;
  }

  function recomputeStats() {
    let mudSum = 0;
    let foamSum = 0;
    let slurrySum = 0;
    let wetSum = 0;
    // Stride 2 for ultra-fast (<0.1ms) live progress bar updates
    let samples = 0;
    for (let y = 0; y < S; y += 2) {
      const row = y * S;
      for (let x = 0; x < S; x += 2) {
        const idx = row + x;
        if (!validMask[idx]) continue;
        mudSum += fMud[idx];
        foamSum += fFoam[idx];
        slurrySum += fSlurry[idx] * Math.max(fFoam[idx], fWet[idx] * 0.6);
        wetSum += fWet[idx];
        samples++;
      }
    }
    const denom = Math.max(1, samples);
    const mudAvg = mudSum / denom;
    const foamAvg = foamSum / denom;
    const slurryAvg = slurrySum / denom;
    const wetAvg = wetSum / denom;

    // Cleanliness combines mud removal (primary) + rinsing off leftover foam/slurry!
    const grime = Math.min(1.0, mudAvg * 1.45 + foamAvg * 0.55 + slurryAvg * 0.65);
    state.dirtyRatio = grime;
    state.cleanPct = Math.round(clamp01(1.0 - grime) * 100);
    state.wetAvg = wetAvg;
    state.foamAvg = foamAvg;
    state.dryPct = Math.round(clamp01(1.0 - wetAvg) * 100);
    return state;
  }

  /**
   * Reset rug to 100% spotless dry condition.
   */
  function resetClean() {
    fMud.fill(0);
    fFoam.fill(0);
    fSlurry.fill(0);
    fWet.fill(0);
    state.runoffEnergy = 0;
    state.runoffSlurry = 0;
    state.completedNotified = true;
    syncAll();
    recomputeStats();
  }

  /**
   * Generate a realistic, super-satisfying multi-layer dirty rug makeover:
   *  - Thick caked mud patches & footprints
   *  - Dusty traffic wear across the center
   *  - Spilled coffee/tea stain rings
   */
  function applyDirtyPreset(seed = 1.0, intensity = 1.0) {
    fFoam.fill(0);
    fSlurry.fill(0);
    fWet.fill(0);
    state.runoffEnergy = 0;
    state.runoffSlurry = 0;
    state.completedNotified = false;

    const aspect = widthWorld / Math.max(0.1, depthWorld);
    // Generate 10 organic mud splats + 3 coffee/mud ring spills
    const blobs = [];
    for (let i = 0; i < 11; i++) {
      blobs.push({
        u: 0.12 + hash1(seed * 13.7 + i * 3.1) * 0.76,
        v: 0.12 + hash1(seed * 29.3 + i * 5.3) * 0.76,
        r: 0.11 + hash1(seed * 7.1 + i * 7.9) * 0.18,
        str: (0.65 + hash1(seed * 19.1 + i * 2.7) * 0.45) * intensity,
        ring: i >= 8
      });
    }

    for (let y = 0; y < S; y++) {
      const v = y / (S - 1);
      const wz = (0.5 - v) * depthWorld;
      for (let x = 0; x < S; x++) {
        const u = x / (S - 1);
        const wx = (u - 0.5) * widthWorld;
        const idx = y * S + x;

        // Subtle overall attic dust & muddy foot-traffic layer
        const warpX = fbm2(wx * 0.9, wz * 0.9, seed) * 0.42;
        const warpZ = fbm2(wx * 0.9 + 5.1, wz * 0.9 - 3.4, seed + 2.1) * 0.42;
        const baseDust = clamp01((0.36 + fbm2((wx + warpX) * 1.15, (wz + warpZ) * 1.15, seed + 4.0) * 0.34) * intensity);

        let mud = baseDust * 0.62;
        for (let b = 0; b < blobs.length; b++) {
          const bl = blobs[b];
          const du = (u - bl.u) * aspect;
          const dv = v - bl.v;
          const n = fbm2(wx * 3.2 + b, wz * 3.2 - b, seed) * 0.045;
          const d = (Math.hypot(du, dv) + n) / bl.r;
          if (d < 1.15) {
            if (bl.ring) {
              // Coffee/mud puddle ring with darker dried rim!
              const fill = clamp01(1.0 - d) * 0.48;
              const rim = Math.exp(-Math.pow((d - 0.76) * 5.2, 2)) * 0.65;
              mud = Math.max(mud, (fill + rim) * bl.str);
            } else {
              const core = clamp01(1.0 - d * d);
              mud = Math.max(mud, Math.pow(core, 0.72) * bl.str);
            }
          }
        }

        // Fine crusty mud clumping variation
        const clumps = fbm2(wx * 7.5, wz * 7.5, seed + 9.2) * 0.16;
        fMud[idx] = clamp01(mud + (mud > 0.15 ? clumps : 0));
        // A few spots slightly damp muddy
        fWet[idx] = fMud[idx] > 0.72 ? (fMud[idx] - 0.72) * 0.55 : 0.0;
      }
    }

    syncAll();
    recomputeStats();
  }

  /**
   * Apply an interactive cleaning tool stroke between (u0,v0) and (u1,v1).
   * Supports continuous hold-spray (when u0==u1, v0==v1 for foam/rinse/dryer)
   * and directional bow-wave advection for squeegee!
   * Returns { pushedAmount, dirtyLoad, contact } for driving ASMR & particles.
   */
  function applyTool(u0, v0, u1, v1, toolKey, sizeMult = 1.0, dtSec = 0.016) {
    const tool = WASH_TOOLS[toolKey];
    if (!tool) return { pushedAmount: 0, dirtyLoad: 0, contact: false };

    const worldDx = (u1 - u0) * widthWorld;
    const worldDz = -(v1 - v0) * depthWorld;
    const distWorld = Math.hypot(worldDx, worldDz);

    // Squeegee needs motion to push a bow wave; spray/scrub/dryer also work while hovering & pressing!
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
    const boundR = Math.max(rAcross, rAlong) * 1.35;

    const stepWorld = Math.max(0.018, Math.min(rAcross, rAlong) * 0.28);
    const steps = distWorld > 0.002 ? Math.max(1, Math.min(36, Math.ceil(distWorld / stepWorld))) : 1;
    const subDt = Math.min(0.05, Math.max(0.004, dtSec)) / steps;

    const radPxX = Math.ceil((boundR / Math.max(0.1, widthWorld)) * S) + 2;
    const radPxY = Math.ceil((boundR / Math.max(0.1, depthWorld)) * S) + 2;

    let minX = S - 1, minY = S - 1, maxX = 0, maxY = 0;
    let dirtyAccum = 0;
    let pushedAccum = 0;
    let hitCells = 0;

    // For squeegee: convert push direction into texel offset ahead of the blade!
    // Remember: +u is +X, +v is -Z -> dy_texel = -dirZ!
    const pushTexX = dirX * (rAlong * 1.45 / Math.max(0.1, widthWorld)) * S;
    const pushTexY = -dirZ * (rAlong * 1.45 / Math.max(0.1, depthWorld)) * S;

    for (let st = 1; st <= steps; st++) {
      const t = st / steps;
      const cu = u0 + (u1 - u0) * t;
      const cv = v0 + (v1 - v0) * t;

      const cx = Math.round(cu * (S - 1));
      const cy = Math.round(cv * (S - 1));
      const x0 = Math.max(0, cx - radPxX);
      const x1 = Math.min(S - 1, cx + radPxX);
      const y0 = Math.max(0, cy - radPxY);
      const y1 = Math.min(S - 1, cy + radPxY);

      if (x0 < minX) minX = x0;
      if (x1 > maxX) maxX = x1;
      if (y0 < minY) minY = y0;
      if (y1 > maxY) maxY = y1;

      for (let py = y0; py <= y1; py++) {
        const pv = py / (S - 1);
        const dzW = -(pv - cv) * depthWorld;
        const rowBase = py * S;

        for (let px = x0; px <= x1; px++) {
          const pu = px / (S - 1);
          const dxW = (pu - cu) * widthWorld;

          const localAcross = dxW * perpX + dzW * perpZ;
          const localAlong = dxW * dirX + dzW * dirZ;
          const nxA = localAcross / rAcross;
          const nzA = localAlong / rAlong;
          const r2 = nxA * nxA + nzA * nzA;
          if (r2 >= 1.0) continue;

          const falloff = (1.0 - r2) * (1.0 - r2);
          const idx = rowBase + px;
          hitCells++;

          if (toolKey === 'foam') {
            // Sprays soaking soapy water + fluffy snow-white foam + softens dry mud!
            const rate = falloff * Math.min(1.0, subDt * 6.5 + 0.08);
            const prevFoam = fFoam[idx];
            const addedFoam = (1.0 - prevFoam) * rate * 0.85;
            fFoam[idx] = clamp01(prevFoam + addedFoam);
            fWet[idx] = clamp01(fWet[idx] + rate * 0.92);
            // Fresh white foam dilutes slurry brightness cleanly while picking up a hint of mud
            const mudTint = fMud[idx] * 0.28;
            fSlurry[idx] = clamp01(fSlurry[idx] * (1.0 - rate * 0.55) + mudTint * rate * 0.55);
            // Mild soaking loosens top dust slightly
            fMud[idx] = clamp01(fMud[idx] - rate * 0.05);
            dirtyAccum += fMud[idx];
          } else if (toolKey === 'scrub') {
            // Spinning electric brush: agitates mud into thick brown muddy lather!
            const rate = falloff * Math.min(1.0, subDt * 8.5 + 0.12);
            const mud = fMud[idx];
            const wet = fWet[idx];
            // Wet/soapy mud dissolves 2.2x faster than dry mud, encouraging realistic soak->scrub flow!
            const loosen = mud * rate * (0.42 + wet * 0.58 + fFoam[idx] * 0.35);
            fMud[idx] = clamp01(mud - loosen);
            // Agitation whips up rich creamy lather that turns chocolate-brown from the dissolved mud!
            const latherBoost = (0.35 + wet * 0.65) * rate * 0.62;
            const nextFoam = clamp01(fFoam[idx] + latherBoost + loosen * 0.85);
            const mudLoad = clamp01(fSlurry[idx] + loosen * 1.85);
            fFoam[idx] = nextFoam;
            fSlurry[idx] = mudLoad;
            fWet[idx] = clamp01(wet + rate * 0.32);
            dirtyAccum += mud + mudLoad * 0.5;
          } else if (toolKey === 'squeegee') {
            // PHYSICAL BOW-WAVE ADVECTION!
            // Scrapes foam, slurry & excess water off the blade contact zone and piles it directly AHEAD!
            const scrape = falloff * 0.86;
            const takeFoam = fFoam[idx] * scrape;
            const takeSlurry = fSlurry[idx];
            const excessWet = Math.max(0, fWet[idx] - 0.36) * falloff * 0.62;
            // Squeegee also strips away softened surface mud!
            const takeMud = fMud[idx] * (0.18 + fWet[idx] * 0.55 + fFoam[idx] * 0.35) * falloff * 0.55;

            fFoam[idx] = clamp01(fFoam[idx] - takeFoam);
            fMud[idx] = clamp01(fMud[idx] - takeMud);
            fWet[idx] = clamp01(fWet[idx] - excessWet);
            if (fFoam[idx] < 0.05) {
              fSlurry[idx] *= (1.0 - scrape * 0.82);
            }

            const waveMass = takeFoam + takeMud * 0.95 + excessWet * 0.35;
            if (waveMass > 0.002) {
              pushedAccum += waveMass;
              dirtyAccum += takeSlurry * takeFoam + takeMud;
              const destX = Math.round(px + pushTexX);
              const destY = Math.round(py + pushTexY);

              if (destX >= 0 && destX < S && destY >= 0 && destY < S) {
                const dIdx = destY * S + destX;
                const oldF = fFoam[dIdx];
                const newF = clamp01(oldF + waveMass * 0.92);
                // Preserve weighted slurry color in the piling bow wave!
                const incomingSlurry = clamp01(takeSlurry + takeMud * 1.4);
                fSlurry[dIdx] = clamp01(
                  (fSlurry[dIdx] * oldF + incomingSlurry * waveMass * 0.92) / Math.max(0.01, oldF + waveMass * 0.92)
                );
                fFoam[dIdx] = newF;
                fWet[dIdx] = clamp01(fWet[dIdx] + excessWet * 0.72);
                if (destX < minX) minX = destX;
                if (destX > maxX) maxX = destX;
                if (destY < minY) minY = destY;
                if (destY > maxY) maxY = destY;
              } else {
                // Pushed straight off the rug edge -> feeds floor dirty-water runoff toward drain!
                state.runoffEnergy = Math.min(1.0, state.runoffEnergy + waveMass * 0.012);
                state.runoffSlurry = clamp01(state.runoffSlurry * 0.92 + Math.max(takeSlurry, takeMud) * 0.08);
              }
            }
          } else if (toolKey === 'rinse') {
            // High-pressure fan water jet: blasts mud, foam & slurry cleanly away, leaves sparkling deep wet rug!
            const rate = falloff * Math.min(1.0, subDt * 12.0 + 0.16);
            const oldFoam = fFoam[idx];
            const oldMud = fMud[idx];
            fFoam[idx] = clamp01(oldFoam - rate * 1.25);
            fSlurry[idx] = clamp01(fSlurry[idx] - rate * 1.35);
            fMud[idx] = clamp01(oldMud - rate * 0.78);
            fWet[idx] = clamp01(fWet[idx] + rate * 0.95);
            dirtyAccum += oldFoam + oldMud;
            // Water spray splashes gentle runoff onto the wash-bay floor
            if (oldFoam + oldMud > 0.06) {
              state.runoffEnergy = Math.min(1.0, state.runoffEnergy + rate * 0.0009);
              state.runoffSlurry = clamp01(state.runoffSlurry * 0.96 + (fSlurry[idx] * 0.7 + oldMud * 0.5) * 0.04);
            }
          } else if (toolKey === 'dryer') {
            // Warm spa air dryer: rapidly evaporates wetness so dark wet carpet fluffs bright & dry!
            const rate = falloff * Math.min(1.0, subDt * 9.5 + 0.10);
            fWet[idx] = clamp01(fWet[idx] - rate * 0.95);
            // Blowing warm air also dissipates tiny residual bubbles
            fFoam[idx] = clamp01(fFoam[idx] - rate * 0.25);
            pushedAccum += fWet[idx] * rate;
          }
        }
      }
    }

    if (maxX >= minX && maxY >= minY) {
      syncRegion(minX, minY, maxX, maxY);
    }

    return {
      pushedAmount: pushedAccum / Math.max(1, hitCells),
      dirtyLoad: dirtyAccum / Math.max(1, hitCells),
      contact: hitCells > 0
    };
  }

  /**
   * Gentle real-time fluid relaxation (soft foam spreading, natural slow wicking, drain runoff decay).
   * Runs at ~20Hz throttled so CPU cost is tiny (<0.4ms avg) and motion stays silky smooth!
   */
  function stepFluid(dt) {
    // Decay floor drain runoff smoothly as it drains into the steel floor grate
    state.runoffEnergy = Math.max(0, state.runoffEnergy - dt * 0.075);

    state.simAccum += dt;
    if (state.simAccum < 0.055) return false;
    const stepDt = Math.min(0.12, state.simAccum);
    state.simAccum = 0;

    // Quick active check: skip full pass if completely dry & spotless
    let hasActiveFluid = false;
    for (let i = 0; i < count; i += 19) {
      if (fFoam[i] > 0.015 || fWet[i] > 0.015) {
        hasActiveFluid = true;
        break;
      }
    }
    if (!hasActiveFluid) return false;

    const foamDiff = Math.min(0.20, stepDt * 2.2);
    const wetDiff = Math.min(0.14, stepDt * 1.1);
    const evap = stepDt * 0.008; // Very gentle natural drying

    tmpFoam.set(fFoam);
    tmpSlurry.set(fSlurry);
    tmpWet.set(fWet);

    for (let y = 1; y < S - 1; y++) {
      const row = y * S;
      for (let x = 1; x < S - 1; x++) {
        const i = row + x;
        const cF = tmpFoam[i];
        const cW = tmpWet[i];
        if (cF < 0.005 && cW < 0.005) continue;

        // 4-neighbor smooth relaxation so squeegee bow-wave ridges look like real viscous suds!
        const avgF = (tmpFoam[i - 1] + tmpFoam[i + 1] + tmpFoam[i - S] + tmpFoam[i + S]) * 0.25;
        const avgS = (tmpSlurry[i - 1] + tmpSlurry[i + 1] + tmpSlurry[i - S] + tmpSlurry[i + S]) * 0.25;
        const avgW = (tmpWet[i - 1] + tmpWet[i + 1] + tmpWet[i - S] + tmpWet[i + S]) * 0.25;

        fFoam[i] = clamp01(cF + (avgF - cF) * foamDiff);
        fSlurry[i] = clamp01(tmpSlurry[i] + (avgS - tmpSlurry[i]) * foamDiff);
        fWet[i] = clamp01(cW + (avgW - cW) * wetDiff - evap);
      }
    }

    syncAll();
    recomputeStats();
    return true;
  }

  function dispose() {
    texture.dispose();
  }

  return {
    state,
    texture,
    resetClean,
    applyDirtyPreset,
    applyTool,
    stepFluid,
    recomputeStats,
    dispose
  };
}
