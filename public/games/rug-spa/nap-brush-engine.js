// =========================================================
// COZY CLEAN HOUSE — Interactive 2D Nap Direction & Bristle Furrow Engine
// - Unnormalized 2D fiber tilt vectors (tx, tz) in R,G (exact 128 = 0.0 upright)
// - Distance-normalized Gaussian flow: identical silky-soft edge whether dragging fast or slow (ZERO hard arcs!)
// - Three distinct tactile tools:
//     * palm  (🖐️ 抚摸): Zero grooves (irons out comb tracks), pure Gaussian cloud velvet sheen
//     * brush (🪥 软刷): Fine dense boar-bristle plush smoothing with subtle silky fiber grain
//     * comb  (🪮 梳毛): Wide-spaced bold rhythmic carpet-groomer teeth furrows (viral Zen stripes!)
// =========================================================

export const NAP_TEX_SIZE = 512;

export const BRUSH_TOOLS = {
  palm: {
    id: 'palm',
    label: '🖐️ 掌心抚摸',
    radiusWorld: 0.62,
    acrossScale: 1.0,
    alongScale: 1.12,
    flowGain: 0.72,     // Distance-normalized silky flow
    targetMag: 0.88,
    gaussSharp: 4.8,    // Pure Gaussian feather: 0.008 at edge -> ZERO visible arc/circle!
    grooveAmp: 0.0,     // Pure silky cloud: actively smooths away old comb grooves!
    bristleFreq: 18,
    edgeNoise: 0.0
  },
  brush: {
    id: 'brush',
    label: '🪥 猪鬃软刷',
    radiusWorld: 0.38,
    acrossScale: 0.98,  // Matches oval boar-bristle brush pad
    alongScale: 0.76,
    flowGain: 0.92,
    targetMag: 0.92,
    gaussSharp: 3.8,
    grooveAmp: 0.28,    // Fine soft dense boar-bristle micro-sheen
    bristleFreq: 56,    // High-frequency fine bristles
    edgeNoise: 0.08
  },
  comb: {
    id: 'comb',
    label: '🪮 精细梳毛',
    radiusWorld: 0.34,
    acrossScale: 1.12,  // Wide flat carpet groomer bar across teeth
    alongScale: 0.34,   // Narrow front-to-back like a real comb
    flowGain: 1.18,
    targetMag: 0.96,
    gaussSharp: 2.6,    // Crisp groomer ribbon
    grooveAmp: 0.92,    // Bold unmistakable deep parallel comb-tooth furrows!
    bristleFreq: 24,    // Wide spaced teeth (~7-9 clearly readable tracks per comb pass!)
    edgeNoise: 0.03
  }
};

export const BRUSH_SIZE_MULTS = {
  sm: 0.68,
  md: 1.0,
  lg: 1.48
};

// Material physical pliability:
const MAT_PLIABILITY = [
  { gain: 0.94, maxMag: 0.94, grooveMult: 1.05 }, // 0: Tufted Wool (plush deep comb grooves)
  { gain: 1.06, maxMag: 0.96, grooveMult: 0.72 }, // 1: Silk Velvet (luminous silky flow + crisp comb tracks when combed)
  { gain: 0.80, maxMag: 0.84, grooveMult: 0.78 }  // 2: Persian Weave
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function encodeSigned8(v) {
  // Exact 128 == 0.0, [-1, 1] -> [1, 255]
  return clamp(Math.round(128 + clamp(v, -1, 1) * 127), 1, 255);
}

// Smooth organic 2D fBm-like cloud noise
function organicNoise(x, y) {
  return (
    Math.sin(x * 1.9 + y * 1.3) * 0.42 +
    Math.cos(x * 3.1 - y * 2.7 + 0.8) * 0.30 +
    Math.sin(x * 5.7 + y * 4.9 - 1.4) * 0.18 +
    Math.cos(x * 9.3 - y * 8.1 + 2.1) * 0.10
  );
}

/**
 * Create a self-contained dynamic Nap Map surface for a rug.
 */
export function createNapSurface(THREE, widthWorld, depthWorld, matType = 0) {
  const S = NAP_TEX_SIZE;
  const count = S * S;
  const rgba = new Uint8Array(count * 4);

  // Continuous unnormalized 2D tilt vector (|t| <= 1) + fine bristle groove in [-1, 1]
  const fTx = new Float32Array(count);
  const fTz = new Float32Array(count);
  const fGrv = new Float32Array(count);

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
    matType,
    texture,
    rgba,
    fTx,
    fTz,
    fGrv,
    sweepAnim: null
  };

  function syncBufferRegion(x0, y0, x1, y1) {
    const cx0 = Math.max(0, x0 | 0);
    const cy0 = Math.max(0, y0 | 0);
    const cx1 = Math.min(S - 1, x1 | 0);
    const cy1 = Math.min(S - 1, y1 | 0);
    for (let y = cy0; y <= cy1; y++) {
      let idx = y * S + cx0;
      let o = idx * 4;
      for (let x = cx0; x <= cx1; x++, idx++, o += 4) {
        const tx = fTx[idx];
        const tz = fTz[idx];
        const mag = Math.min(1.0, Math.hypot(tx, tz));
        rgba[o]     = encodeSigned8(tx);
        rgba[o + 1] = encodeSigned8(tz);
        rgba[o + 2] = Math.round(mag * 255);
        rgba[o + 3] = encodeSigned8(fGrv[idx]);
      }
    }
    texture.needsUpdate = true;
  }

  /**
   * Initialize with natural subtle woven/tufted nap flow so the rug already has gentle organic sheen.
   */
  function resetNatural(dirX = -0.18, dirZ = -0.98, strength = 0.28, groove = 0.0) {
    state.sweepAnim = null;
    const len = Math.hypot(dirX, dirZ) || 1;
    const ndx = dirX / len;
    const ndz = dirZ / len;
    for (let y = 0; y < S; y++) {
      const v = y / (S - 1);
      const wz = (0.5 - v) * depthWorld;
      for (let x = 0; x < S; x++) {
        const u = x / (S - 1);
        const wx = (u - 0.5) * widthWorld;
        const idx = y * S + x;
        const n1 = organicNoise(wx * 1.15, wz * 1.15);
        const n2 = organicNoise(wx * 2.4 + 4.1, wz * 2.4 - 2.3);
        const mag = clamp(strength + n1 * 0.09, 0.05, 0.95);
        const ang = Math.atan2(ndz, ndx) + n2 * 0.16;
        fTx[idx] = Math.cos(ang) * mag;
        fTz[idx] = Math.sin(ang) * mag;
        fGrv[idx] = groove * Math.sin((wx * ndz - wz * ndx) * 34.0);
      }
    }
    syncBufferRegion(0, 0, S - 1, S - 1);
  }

  /**
   * Scruffle the rug with continuous domain-warped organic velvet clouds (zero circular blobs).
   */
  function scruffle(seed = Math.random() * 100) {
    state.sweepAnim = null;
    const matP = MAT_PLIABILITY[state.matType] || MAT_PLIABILITY[0];
    const s1 = seed * 0.73;
    const s2 = seed * 1.37 + 5.2;

    for (let y = 0; y < S; y++) {
      const v = y / (S - 1);
      const wz = (0.5 - v) * depthWorld;
      for (let x = 0; x < S; x++) {
        const u = x / (S - 1);
        const wx = (u - 0.5) * widthWorld;
        const idx = y * S + x;

        const warpX = organicNoise(wx * 0.85 + s1, wz * 0.85 - s2) * 0.85;
        const warpZ = organicNoise(wx * 0.85 - s2, wz * 0.85 + s1) * 0.85;
        const px = wx + warpX;
        const pz = wz + warpZ;

        const tx = organicNoise(px * 1.15 + s1, pz * 1.15 + 2.7);
        const tz = organicNoise(px * 1.15 - 3.4, pz * 1.15 + s2);

        const mag = Math.hypot(tx, tz);
        const scale = mag > 0.0001 ? Math.min(matP.maxMag * 0.92, mag * 1.18) / mag : 0;
        fTx[idx] = tx * scale;
        fTz[idx] = tz * scale;
        fGrv[idx] = organicNoise(px * 4.2, pz * 4.2) * 0.16 * matP.grooveMult;
      }
    }
    syncBufferRegion(0, 0, S - 1, S - 1);
  }

  /**
   * Trigger a silky animated full-rug comb pass sweeping VISIBLY in the combed direction!
   * Note: v=0 is front (+Z, bottom on screen); v=1 is back (-Z, top on screen).
   * - dirZ < 0 (向上顺毛): sweeps bottom-to-top (y: 0 -> S-1)
   * - dirZ > 0 (向下逆毛): sweeps top-to-bottom (y: S-1 -> 0)
   */
  function startSmoothSweep(dirX = 0.0, dirZ = -1.0, toolKey = 'brush') {
    const sweepUp = dirZ <= 0;
    state.sweepAnim = {
      progress: 0,
      lastStep: -1,
      dirX,
      dirZ,
      sweepUp,
      toolKey
    };
  }

  /**
   * Advance the animated smooth comb sweep inside the render loop.
   */
  function updateSweep(dt) {
    const anim = state.sweepAnim;
    if (!anim) return false;
    anim.progress = Math.min(1, anim.progress + dt * 1.55);
    const targetStep = Math.floor(anim.progress * (S - 1));
    const startStep = Math.max(0, anim.lastStep + 1);
    const matP = MAT_PLIABILITY[state.matType] || MAT_PLIABILITY[0];
    const tool = BRUSH_TOOLS[anim.toolKey] || BRUSH_TOOLS.brush;

    if (targetStep >= startStep) {
      let minY = S - 1;
      let maxY = 0;
      for (let st = startStep; st <= targetStep; st++) {
        // Visibly sweep from bottom->top when brushing UP (dirZ < 0), or top->bottom when brushing DOWN (dirZ > 0)!
        const y = anim.sweepUp ? st : (S - 1 - st);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const v = y / (S - 1);
        const wz = (0.5 - v) * depthWorld;
        for (let x = 0; x < S; x++) {
          const u = x / (S - 1);
          const wx = (u - 0.5) * widthWorld;
          const idx = y * S + x;
          const cloud = organicNoise(wx * 2.1, wz * 2.1) * 0.06;
          const mag = clamp(0.84 * matP.maxMag + cloud, 0.25, 0.96);
          fTx[idx] = anim.dirX * mag;
          fTz[idx] = anim.dirZ * mag;
          if (tool.grooveAmp > 0.01) {
            fGrv[idx] = Math.sin(wx * tool.bristleFreq) * tool.grooveAmp * 0.65 * matP.grooveMult;
          } else {
            fGrv[idx] = 0.0;
          }
        }
      }
      syncBufferRegion(0, minY, S - 1, maxY);
      anim.lastStep = targetStep;
    }

    if (anim.progress >= 1) {
      state.sweepAnim = null;
      return false;
    }
    return true;
  }

  /**
   * Paint a continuous directional nap stroke between two UV points on the rug.
   * Uses distance-normalized Gaussian flow so slow/fast strokes and curved turns
   * NEVER build up a hard circular/oval arc edge!
   */
  function stampStroke(u0, v0, u1, v1, toolKey = 'brush', sizeMult = 1.0, pressure = 1.0) {
    const tool = BRUSH_TOOLS[toolKey] || BRUSH_TOOLS.brush;
    const matP = MAT_PLIABILITY[state.matType] || MAT_PLIABILITY[0];

    // World displacement vector (+v is -Z on rotated rug plane)
    const worldDx = (u1 - u0) * state.widthWorld;
    const worldDz = -(v1 - v0) * state.depthWorld;
    const distWorld = Math.hypot(worldDx, worldDz);
    if (distWorld < 0.002) return 0;

    const dirX = worldDx / distWorld;
    const dirZ = worldDz / distWorld;
    const perpX = -dirZ;
    const perpZ = dirX;

    const baseR = tool.radiusWorld * sizeMult;
    const rAcross = baseR * tool.acrossScale;
    const rAlong = baseR * tool.alongScale;
    const boundR = Math.max(rAcross, rAlong) * (1.0 + tool.edgeNoise);

    const stepWorld = Math.max(0.014, Math.min(rAcross, rAlong) * 0.22);
    const steps = Math.max(1, Math.min(54, Math.ceil(distWorld / stepWorld)));
    const actualSubStep = distWorld / steps;

    // KEY ANTI-ARC FIX: normalize per-stamp flow strictly by actual world distance moved!
    // Prevents slow dragging from over-stamping the outer feather into a hard circle/arc!
    const distNormFlow = clamp(actualSubStep / (rAlong * 0.48), 0.012, 1.0);
    const stepBlend = clamp(tool.flowGain * matP.gain * pressure * distNormFlow * 0.52, 0.008, 0.62);

    const radPxX = Math.ceil((boundR / Math.max(0.1, state.widthWorld)) * S) + 1;
    const radPxY = Math.ceil((boundR / Math.max(0.1, state.depthWorld)) * S) + 1;

    let minX = S - 1, minY = S - 1, maxX = 0, maxY = 0;

    const targetMag = clamp(tool.targetMag * matP.maxMag, 0.2, 0.98);
    const grooveScale = tool.grooveAmp * matP.grooveMult;
    const freq = tool.bristleFreq / Math.max(0.68, Math.sqrt(sizeMult));
    const sharp = tool.gaussSharp;
    const edgeFloor = Math.exp(-sharp);
    const edgeNorm = 1.0 / Math.max(0.001, 1.0 - edgeFloor);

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
        const dzW = -(pv - cv) * state.depthWorld;
        const worldZ = (0.5 - pv) * state.depthWorld;
        const rowBase = py * S;

        for (let px = x0; px <= x1; px++) {
          const pu = px / (S - 1);
          const dxW = (pu - cu) * state.widthWorld;

          const localAcross = dxW * perpX + dzW * perpZ;
          const localAlong  = dxW * dirX + dzW * dirZ;
          const worldX = (pu - 0.5) * state.widthWorld;

          const nEdge = tool.edgeNoise > 0
            ? organicNoise(worldX * 5.0, worldZ * 5.0) * tool.edgeNoise
            : 0;

          const nxA = localAcross / rAcross;
          const nzA = localAlong / rAlong;
          const r2 = nxA * nxA + nzA * nzA;
          if (r2 >= 1.0) continue;

          const rEff = clamp(Math.sqrt(r2) + nEdge, 0, 1);
          if (rEff >= 1.0) continue;

          // Pure smooth Gaussian bell -> feathers cleanly to exact 0.000 at rEff=1.0 (zero hard rim!)
          const g = Math.max(0, (Math.exp(-rEff * rEff * sharp) - edgeFloor) * edgeNorm);
          const w = clamp(g * stepBlend, 0, 0.85);
          if (w <= 0.0008) continue;

          const idx = rowBase + px;
          const microCloud = 1.0 + organicNoise(worldX * 7.2, worldZ * 7.2) * 0.09;
          const goalTx = dirX * targetMag * microCloud;
          const goalTz = dirZ * targetMag * microCloud;

          // Continuous unnormalized tilt vector blend
          let nextTx = fTx[idx] + (goalTx - fTx[idx]) * w;
          let nextTz = fTz[idx] + (goalTz - fTz[idx]) * w;
          const len = Math.hypot(nextTx, nextTz);
          if (len > 0.99) {
            nextTx = (nextTx / len) * 0.99;
            nextTz = (nextTz / len) * 0.99;
          }
          fTx[idx] = nextTx;
          fTz[idx] = nextTz;

          if (grooveScale > 0.01) {
            const acrossWorld = worldX * perpX + worldZ * perpZ;
            const alongWorld = worldX * dirX + worldZ * dirZ;
            // For comb: crisp sculpted V-grooves; for brush: subtle dense bristle grain
            const rawWave = Math.sin(acrossWorld * freq + Math.sin(alongWorld * 3.5) * 0.18);
            const shapedWave = toolKey === 'comb'
              ? Math.sign(rawWave) * Math.pow(Math.abs(rawWave), 0.72)
              : rawWave * 0.75 + Math.sin(acrossWorld * freq * 2.13 + 1.1) * 0.25;
            const targetGroove = shapedWave * grooveScale * g;
            const gRate = toolKey === 'comb' ? clamp(w * 2.4, 0, 0.96) : clamp(w * 1.4, 0, 0.88);
            fGrv[idx] = fGrv[idx] + (targetGroove - fGrv[idx]) * gRate;
          } else {
            // Palm gently irons out previous brush/comb tracks into pure smooth silk!
            fGrv[idx] *= (1.0 - clamp(w * 1.8, 0, 0.92));
          }
        }
      }
    }

    if (maxX >= minX && maxY >= minY) {
      syncBufferRegion(minX, minY, maxX, maxY);
    }
    return distWorld;
  }

  function dispose() {
    texture.dispose();
  }

  resetNatural();

  return {
    state,
    texture,
    resetNatural,
    scruffle,
    startSmoothSweep,
    updateSweep,
    stampStroke,
    dispose
  };
}
