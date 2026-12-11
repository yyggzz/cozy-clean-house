// =========================================================
// COZY CLEAN HOUSE — Interactive 2D Nap Direction & Bristle Furrow Engine
// Encodes per-texel carpet fiber tilt (R=dirX, G=dirZ), nap strength (B),
// and fine parallel bristle rake grooves (A) in a real-time 512x512 RGBA DataTexture.
// =========================================================

export const NAP_TEX_SIZE = 512;

export const BRUSH_TOOLS = {
  palm: {
    id: 'palm',
    label: '🖐️ 掌心抚摸',
    radiusWorld: 0.48,
    strength: 0.62,
    grooveAmp: 0.08,
    bristleFreq: 18,
    softness: 0.72
  },
  brush: {
    id: 'brush',
    label: '🪥 猪鬃软刷',
    radiusWorld: 0.34,
    strength: 0.86,
    grooveAmp: 0.42,
    bristleFreq: 42,
    softness: 0.44
  },
  comb: {
    id: 'comb',
    label: '🪮 精细梳毛',
    radiusWorld: 0.28,
    strength: 0.96,
    grooveAmp: 0.78,
    bristleFreq: 68,
    softness: 0.28
  }
};

export const BRUSH_SIZE_MULTS = {
  sm: 0.68,
  md: 1.0,
  lg: 1.48
};

// Material physical pliability: Velvet bends dramatically, Tufted Wool holds deep rakes, Persian is dense & short.
const MAT_PLIABILITY = [
  { gain: 0.92, maxStr: 0.92, grooveMult: 1.05 }, // 0: Tufted Wool
  { gain: 1.15, maxStr: 1.00, grooveMult: 0.72 }, // 1: Silk Velvet
  { gain: 0.76, maxStr: 0.80, grooveMult: 0.68 }  // 2: Persian Weave
];

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Create a self-contained dynamic Nap Map surface for a rug.
 * Stores float working buffers for silky smooth directional vector blending,
 * and packs dirty regions into a Three.js DataTexture.
 */
export function createNapSurface(THREE, widthWorld, depthWorld, matType = 0) {
  const S = NAP_TEX_SIZE;
  const count = S * S;
  const rgba = new Uint8Array(count * 4);
  // Float working buffers (dx, dz in [-1,1], strength in [0,1], groove in [-1,1])
  const fDx = new Float32Array(count);
  const fDz = new Float32Array(count);
  const fStr = new Float32Array(count);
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
    fDx,
    fDz,
    fStr,
    fGrv,
    dirty: false,
    // Animated full-rug comb sweep state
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
        rgba[o]     = Math.round((fDx[idx] * 0.5 + 0.5) * 255);
        rgba[o + 1] = Math.round((fDz[idx] * 0.5 + 0.5) * 255);
        rgba[o + 2] = Math.round(clamp01(fStr[idx]) * 255);
        rgba[o + 3] = Math.round(clamp01(fGrv[idx] * 0.5 + 0.5) * 255);
      }
    }
    texture.needsUpdate = true;
  }

  /**
   * Initialize with natural subtle woven/tufted nap flow so the rug already has gentle organic sheen.
   */
  function resetNatural(dirX = 0.18, dirZ = 0.98, strength = 0.34, groove = 0.0) {
    state.sweepAnim = null;
    const len = Math.hypot(dirX, dirZ) || 1;
    const ndx = dirX / len;
    const ndz = dirZ / len;
    for (let y = 0; y < S; y++) {
      const v = y / (S - 1);
      for (let x = 0; x < S; x++) {
        const u = x / (S - 1);
        const idx = y * S + x;
        // Very subtle natural factory pile undulation
        const swirl =
          Math.sin(u * 5.2 + v * 3.4) * 0.10 +
          Math.cos(u * 8.1 - v * 6.7) * 0.07;
        const ang = Math.atan2(ndz, ndx) + swirl;
        fDx[idx] = Math.cos(ang);
        fDz[idx] = Math.sin(ang);
        fStr[idx] = clamp01(strength + Math.sin(u * 7.3 - v * 4.9) * 0.06);
        fGrv[idx] = groove * Math.sin((u * widthWorld * ndz - v * depthWorld * ndx) * 34.0);
      }
    }
    syncBufferRegion(0, 0, S - 1, S - 1);
  }

  /**
   * Scruffle the rug with realistic organic brushed patches in varying directions,
   * creating that irresistible "messy velvet/wool rug begging to be combed smooth!" look.
   */
  function scruffle(seed = Math.random() * 100) {
    state.sweepAnim = null;
    // Create 14 overlapping natural hand/foot swirl patches
    const patches = [];
    for (let i = 0; i < 16; i++) {
      const a = hash2(i + 1.3, seed) * Math.PI * 2;
      patches.push({
        u: 0.10 + hash2(i * 3.1, seed + 7.2) * 0.80,
        v: 0.10 + hash2(i * 5.7, seed + 13.4) * 0.80,
        r: 0.14 + hash2(i * 2.3, seed + 19.8) * 0.20,
        dx: Math.cos(a),
        dz: Math.sin(a),
        str: 0.62 + hash2(i * 7.1, seed + 3.9) * 0.34
      });
    }

    const aspect = widthWorld / Math.max(0.1, depthWorld);
    for (let y = 0; y < S; y++) {
      const v = y / (S - 1);
      for (let x = 0; x < S; x++) {
        const u = x / (S - 1);
        const idx = y * S + x;
        let wx = Math.sin(u * 6.5 + seed) * 0.45;
        let wz = Math.cos(v * 5.8 - seed * 0.7) * 0.45;
        let wSum = 0.45;
        let maxStr = 0.45;

        for (let p = 0; p < patches.length; p++) {
          const pt = patches[p];
          const du = (u - pt.u) * aspect;
          const dv = v - pt.v;
          const d = Math.hypot(du, dv) / pt.r;
          if (d < 1.0) {
            const w = (1.0 - d * d) * (1.0 - d * d);
            wx += pt.dx * w * 1.4;
            wz += pt.dz * w * 1.4;
            wSum += w * 1.4;
            maxStr = Math.max(maxStr, pt.str * (0.45 + 0.55 * w));
          }
        }
        const len = Math.hypot(wx, wz) || 1;
        fDx[idx] = wx / len;
        fDz[idx] = wz / len;
        fStr[idx] = clamp01(maxStr);
        // Light tousled texture variation
        fGrv[idx] = (Math.sin(u * 42 + v * 28 + seed) * Math.cos(u * 23 - v * 39)) * 0.35;
      }
    }
    syncBufferRegion(0, 0, S - 1, S - 1);
  }

  /**
   * Trigger a silky smooth animated top-to-bottom full-rug comb pass!
   */
  function startSmoothSweep(dirX = 0.0, dirZ = 1.0, withGrooves = true) {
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
   * Returns true while actively sweeping.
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
        for (let x = 0; x < S; x++) {
          const u = x / (S - 1);
          const idx = y * S + x;
          fDx[idx] = anim.dirX;
          fDz[idx] = anim.dirZ;
          fStr[idx] = 0.78 * matP.maxStr;
          fGrv[idx] = anim.withGrooves
            ? Math.sin(u * state.widthWorld * 52.0) * 0.22 * matP.grooveMult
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
   * u in [0,1] maps to world X (-W/2 .. +W/2)
   * v in [0,1] maps to world Z (+D/2 .. -D/2)  (note: Three.js PlaneGeometry rotated -PI/2 has v=1 at -Z, v=0 at +Z!)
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
    // Perpendicular unit vector in world XZ for authentic parallel bristle tracks
    const perpX = -dirZ;
    const perpZ = dirX;

    const radiusW = tool.radiusWorld * sizeMult;
    const stepWorld = Math.max(0.015, radiusW * 0.22);
    const steps = Math.max(1, Math.min(48, Math.ceil(distWorld / stepWorld)));

    const radU = radiusW / Math.max(0.1, state.widthWorld);
    const radV = radiusW / Math.max(0.1, state.depthWorld);
    const radPxX = Math.ceil(radU * S) + 1;
    const radPxY = Math.ceil(radV * S) + 1;

    let minX = S - 1, minY = S - 1, maxX = 0, maxY = 0;
    const blendRate = clamp01(tool.strength * matP.gain * pressure * 0.56);
    const targetStr = clamp01((0.76 + 0.24 * tool.strength) * matP.maxStr);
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
        const rowBase = py * S;
        for (let px = x0; px <= x1; px++) {
          const pu = px / (S - 1);
          const dxW = (pu - cu) * state.widthWorld;
          const rNorm = Math.hypot(dxW, dzW) / radiusW;
          if (rNorm >= 1.0) continue;

          // Smooth organic brush profile (flatter center for comb/brush, soft pillow for palm)
          const edge = 1.0 - rNorm;
          const falloff = Math.pow(edge, 1.0 + tool.softness * 1.4) * (3.0 - 2.0 * edge);
          const w = clamp01(falloff * blendRate);
          if (w <= 0.002) continue;

          const idx = rowBase + px;
          // Blend existing fiber tilt vector smoothly toward new stroke direction
          const curStr = fStr[idx];
          const nx = fDx[idx] * curStr * (1.0 - w) + dirX * targetStr * w;
          const nz = fDz[idx] * curStr * (1.0 - w) + dirZ * targetStr * w;
          const nLen = Math.hypot(nx, nz);

          if (nLen > 0.001) {
            fDx[idx] = nx / nLen;
            fDz[idx] = nz / nLen;
          } else {
            fDx[idx] = dirX;
            fDz[idx] = dirZ;
          }
          // Combing reinforces nap strength toward targetStr
          fStr[idx] = clamp01(curStr + (targetStr - curStr) * w * 1.15);

          // Parallel bristle rake groove aligned strictly perpendicular to stroke motion!
          const worldX = (pu - 0.5) * state.widthWorld;
          const worldZ = (0.5 - pv) * state.depthWorld;
          const across = worldX * perpX + worldZ * perpZ;
          const along = worldX * dirX + worldZ * dirZ;
          const microWave = Math.sin(across * freq + Math.sin(along * 4.5) * 0.35);
          const fineSub = Math.sin(across * freq * 2.13 + 1.1) * 0.28;
          const targetGroove = (microWave * 0.78 + fineSub) * grooveScale * (0.45 + 0.55 * (1.0 - rNorm));
          fGrv[idx] = fGrv[idx] * (1.0 - w * 1.15) + targetGroove * (w * 1.15);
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

  // Initialize with a natural gentle factory nap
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
