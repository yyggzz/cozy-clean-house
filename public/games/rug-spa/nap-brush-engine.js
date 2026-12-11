// =========================================================
// COZY CLEAN HOUSE — Interactive 2D Nap Direction & Bristle Furrow Engine
// Encodes continuous UNNORMALIZED 2D fiber tilt vectors (tx, tz) in R,G
// so opposing strokes blend smoothly through upright (0,0) with ZERO seam tears!
// R: tx in [-1, 1] -> [1..255] (exact 128 = 0.0 upright)
// G: tz in [-1, 1] -> [1..255] (exact 128 = 0.0 upright)
// B: organic cloud variance / compression
// A: fine parallel bristle rake grooves (128 = neutral)
// =========================================================

export const NAP_TEX_SIZE = 512;

export const BRUSH_TOOLS = {
  palm: {
    id: 'palm',
    label: '🖐️ 掌心抚摸',
    radiusWorld: 0.54,
    acrossScale: 0.96,  // Natural hand width across stroke
    alongScale: 1.24,   // Soft elongated sweeping trail
    strength: 0.56,
    targetMag: 0.86,
    grooveAmp: 0.05,    // Almost zero harsh grooves — silky organic finger waves instead
    fingerWaves: 0.16,  // Subtle organic finger-pressure cloud modulation
    bristleFreq: 16,
    edgeNoise: 0.22,    // Cloudy feathered non-circular velvet boundary!
    softness: 0.92
  },
  brush: {
    id: 'brush',
    label: '🪥 猪鬃软刷',
    radiusWorld: 0.36,
    acrossScale: 0.98,  // Matches oval boar-bristle brush pad
    alongScale: 0.72,
    strength: 0.74,
    targetMag: 0.92,
    grooveAmp: 0.34,
    fingerWaves: 0.04,
    bristleFreq: 42,
    edgeNoise: 0.14,
    softness: 0.62
  },
  comb: {
    id: 'comb',
    label: '🪮 精细梳毛',
    radiusWorld: 0.30,
    acrossScale: 1.06,  // Wide flat carpet groomer bar across teeth
    alongScale: 0.36,   // Narrow front-to-back like a real comb
    strength: 0.88,
    targetMag: 0.96,
    grooveAmp: 0.66,
    fingerWaves: 0.0,
    bristleFreq: 66,
    edgeNoise: 0.07,
    softness: 0.38
  }
};

export const BRUSH_SIZE_MULTS = {
  sm: 0.68,
  md: 1.0,
  lg: 1.48
};

// Material physical pliability: Velvet bends silkily with minimal harsh groove, Wool holds plush rakes, Persian is dense.
const MAT_PLIABILITY = [
  { gain: 0.90, maxMag: 0.92, grooveMult: 1.00 }, // 0: Tufted Wool
  { gain: 1.05, maxMag: 0.96, grooveMult: 0.45 }, // 1: Silk Velvet (silky smooth, zero clay scratches!)
  { gain: 0.76, maxMag: 0.82, grooveMult: 0.65 }  // 2: Persian Weave
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function encodeSigned8(v) {
  // Exact 128 == 0.0, [-1, 1] -> [1, 255]
  return clamp(Math.round(128 + clamp(v, -1, 1) * 127), 1, 255);
}

// Smooth organic 2D fBm-like cloud noise (continuous, fast, zero grid artifacts)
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
 * Stores unnormalized 2D fiber tilt vector (fTx, fTz) so any overlapping/opposing strokes
 * blend seamlessly through (0,0) upright fibers without any seam or discontinuity!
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
  function resetNatural(dirX = 0.14, dirZ = -0.99, strength = 0.28, groove = 0.0) {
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
   * Scruffle the rug with continuous domain-warped organic velvet clouds & sweeping handprints
   * (zero hard geometric circles — looks like real tousled luxury velvet/wool!).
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

        // Domain-warped fluid turbulence creates authentic cloudy silk-velvet tussles!
        const warpX = organicNoise(wx * 0.85 + s1, wz * 0.85 - s2) * 0.85;
        const warpZ = organicNoise(wx * 0.85 - s2, wz * 0.85 + s1) * 0.85;
        const px = wx + warpX;
        const pz = wz + warpZ;

        const tx = organicNoise(px * 1.15 + s1, pz * 1.15 + 2.7);
        const tz = organicNoise(px * 1.15 - 3.4, pz * 1.15 + s2);

        // Clamp inside unit disk smoothly while preserving smooth zero crossings (upright fibers)
        const mag = Math.hypot(tx, tz);
        const scale = mag > 0.0001 ? Math.min(matP.maxMag * 0.92, mag * 1.18) / mag : 0;
        fTx[idx] = tx * scale;
        fTz[idx] = tz * scale;
        fGrv[idx] = organicNoise(px * 4.5, pz * 4.5) * 0.18 * matP.grooveMult;
      }
    }
    syncBufferRegion(0, 0, S - 1, S - 1);
  }

  /**
   * Trigger a silky smooth animated full-rug comb pass!
   */
  function startSmoothSweep(dirX = 0.0, dirZ = -1.0, withGrooves = true) {
    state.sweepAnim = {
      progress: 0,
      lastRow: -1,
      dirX,
      dirZ,
      withGrooves
    };
  }

  /**
   * Advance the animated smooth comb sweep inside the render loop.
   */
  function updateSweep(dt) {
    const anim = state.sweepAnim;
    if (!anim) return false;
    anim.progress = Math.min(1, anim.progress + dt * 1.65);
    const targetRow = Math.floor(anim.progress * (S - 1));
    const startRow = Math.max(0, anim.lastRow + 1);
    const matP = MAT_PLIABILITY[state.matType] || MAT_PLIABILITY[0];

    if (targetRow >= startRow) {
      for (let y = startRow; y <= targetRow; y++) {
        const v = y / (S - 1);
        const wz = (0.5 - v) * depthWorld;
        for (let x = 0; x < S; x++) {
          const u = x / (S - 1);
          const wx = (u - 0.5) * widthWorld;
          const idx = y * S + x;
          // Slight natural velvet cloud shimmer even when combed smooth!
          const cloud = organicNoise(wx * 2.2, wz * 2.2) * 0.08;
          const mag = clamp(0.76 * matP.maxMag + cloud, 0.2, 0.95);
          fTx[idx] = anim.dirX * mag;
          fTz[idx] = anim.dirZ * mag;
          fGrv[idx] = anim.withGrooves
            ? Math.sin(wx * 48.0) * 0.18 * matP.grooveMult
            : 0.0;
        }
      }
      syncBufferRegion(0, startRow, S - 1, targetRow);
      anim.lastRow = targetRow;
    }

    if (anim.progress >= 1) {
      state.sweepAnim = null;
      return false;
    }
    return true;
  }

  /**
   * Paint a continuous directional nap stroke between two UV points on the rug.
   * Uses an organic anisotropic footprint (oval palm cloud / boar brush pad / wide comb bar)
   * and continuous unnormalized vector blending for 100% seamless velvet transitions!
   */
  function stampStroke(u0, v0, u1, v1, toolKey = 'brush', sizeMult = 1.0, pressure = 1.0) {
    const tool = BRUSH_TOOLS[toolKey] || BRUSH_TOOLS.brush;
    const matP = MAT_PLIABILITY[state.matType] || MAT_PLIABILITY[0];

    // World displacement vector (note: +v is -Z on our rotated rug plane!)
    const worldDx = (u1 - u0) * state.widthWorld;
    const worldDz = -(v1 - v0) * state.depthWorld;
    const distWorld = Math.hypot(worldDx, worldDz);
    if (distWorld < 0.0025) return 0;

    const dirX = worldDx / distWorld;
    const dirZ = worldDz / distWorld;
    // Perpendicular unit vector in world XZ
    const perpX = -dirZ;
    const perpZ = dirX;

    const baseR = tool.radiusWorld * sizeMult;
    const rAcross = baseR * tool.acrossScale;
    const rAlong = baseR * tool.alongScale;
    const boundR = Math.max(rAcross, rAlong) * (1.0 + tool.edgeNoise);

    // Tight step spacing so elongated palm/comb footprints sweep seamlessly without beads!
    const stepWorld = Math.max(0.014, Math.min(rAcross, rAlong) * 0.24);
    const steps = Math.max(1, Math.min(54, Math.ceil(distWorld / stepWorld)));

    const radPxX = Math.ceil((boundR / Math.max(0.1, state.widthWorld)) * S) + 1;
    const radPxY = Math.ceil((boundR / Math.max(0.1, state.depthWorld)) * S) + 1;

    let minX = S - 1, minY = S - 1, maxX = 0, maxY = 0;

    // Scale per-stamp blend smoothly so multiple overlapping stamps build natural velvet saturation
    const stepBlend = clamp(tool.strength * matP.gain * pressure * 0.34, 0.04, 0.58);
    const targetMag = clamp(tool.targetMag * matP.maxMag, 0.2, 0.98);
    const grooveScale = tool.grooveAmp * matP.grooveMult;
    const freq = tool.bristleFreq / Math.max(0.65, Math.sqrt(sizeMult));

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

          // Project into stroke-local (across, along) frame -> directional hand/brush/comb shape!
          const localAcross = dxW * perpX + dzW * perpZ;
          const localAlong  = dxW * dirX + dzW * dirZ;
          const worldX = (pu - 0.5) * state.widthWorld;

          // Organic feathered velvet noise breaks up any geometric circle/ellipse outline!
          const nEdge = tool.edgeNoise > 0
            ? organicNoise(worldX * 5.2, worldZ * 5.2) * tool.edgeNoise
            : 0;

          const nxA = localAcross / rAcross;
          const nzA = localAlong / rAlong;
          const rNorm = Math.hypot(nxA, nzA) + nEdge;
          if (rNorm >= 1.0) continue;

          // Extra silky cosine-bell falloff for palm, crisper flat core for comb
          const edge = clamp(1.0 - rNorm, 0, 1);
          const smoothBell = edge * edge * (3.0 - 2.0 * edge);
          let falloff = Math.pow(smoothBell, 0.55 + tool.softness * 0.95);

          // Subtle natural finger/palm pressure bands when stroking with palm!
          if (tool.fingerWaves > 0) {
            const fingerBand = 1.0 + Math.cos(nxA * Math.PI * 3.2) * tool.fingerWaves * edge;
            falloff = clamp(falloff * fingerBand, 0, 1);
          }

          const w = clamp(falloff * stepBlend, 0, 0.85);
          if (w <= 0.002) continue;

          const idx = rowBase + px;
          // Subtle micro-cloud organic variance inside the stroke so velvet never looks like flat plastic!
          const microCloud = 1.0 + organicNoise(worldX * 7.8, worldZ * 7.8) * 0.11;
          const goalTx = dirX * targetMag * microCloud;
          const goalTz = dirZ * targetMag * microCloud;

          // CONTINUOUS UNNORMALIZED VECTOR BLENDING — smoothly passes through (0,0) upright fibers!
          let nextTx = fTx[idx] + (goalTx - fTx[idx]) * w;
          let nextTz = fTz[idx] + (goalTz - fTz[idx]) * w;
          const len = Math.hypot(nextTx, nextTz);
          if (len > 0.99) {
            nextTx = (nextTx / len) * 0.99;
            nextTz = (nextTz / len) * 0.99;
          }
          fTx[idx] = nextTx;
          fTz[idx] = nextTz;

          // Parallel bristle rake grooves (almost zero on palm, crisp on comb/brush)
          if (grooveScale > 0.01) {
            const acrossWorld = worldX * perpX + worldZ * perpZ;
            const alongWorld = worldX * dirX + worldZ * dirZ;
            const microWave = Math.sin(acrossWorld * freq + Math.sin(alongWorld * 4.2) * 0.32);
            const fineSub = Math.sin(acrossWorld * freq * 2.13 + 1.1) * 0.25;
            const targetGroove = (microWave * 0.78 + fineSub) * grooveScale * smoothBell;
            fGrv[idx] = fGrv[idx] + (targetGroove - fGrv[idx]) * clamp(w * 1.35, 0, 0.92);
          } else {
            // Palm gently smooths away old harsh comb grooves!
            fGrv[idx] *= (1.0 - w * 0.85);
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
