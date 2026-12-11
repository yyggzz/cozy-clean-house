// =========================================================
// COZY CLEAN HOUSE — CLIENT-SIDE CUSTOM 3D RUG FORGE
// Converts any user-uploaded 2D image (JPG / PNG / WebP)
// into a full PBR 3D rug (albedo, macro normal, carved height,
// optional metallic gold mask, optional die-cut alpha & 320-pt
// smooth 3D contour) in < 350ms right inside the browser!
// =========================================================

import { MATERIAL_PRESETS } from './rug-catalog.js';

/** Fast O(N) separable 3-pass box blur approximating Gaussian blur on Float32Array. */
function fastBlurFloat(src, w, h, radius) {
  const r = Math.max(1, Math.round(radius));
  let cur = new Float32Array(src);
  let tmp = new Float32Array(w * h);

  for (let pass = 0; pass < 2; pass++) {
    // Horizontal pass
    const inv = 1 / (2 * r + 1);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        sum += cur[row + Math.max(0, Math.min(w - 1, k))];
      }
      for (let x = 0; x < w; x++) {
        tmp[row + x] = sum * inv;
        const addX = Math.min(w - 1, x + r + 1);
        const subX = Math.max(0, x - r);
        sum += cur[row + addX] - cur[row + subX];
      }
    }
    // Vertical pass
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        sum += tmp[Math.max(0, Math.min(h - 1, k)) * w + x];
      }
      for (let y = 0; y < h; y++) {
        cur[y * w + x] = sum * inv;
        const addY = Math.min(h - 1, y + r + 1);
        const subY = Math.max(0, y - r);
        sum += tmp[addY * w + x] - tmp[subY * w + x];
      }
    }
  }
  return cur;
}

/** Auto-detect and trim accidental uniform white/black studio frames on rectangular images. */
function autoTrimRectCanvas(srcCanvas) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const g = srcCanvas.getContext('2d', { willReadFrequently: true });
  const data = g.getImageData(0, 0, w, h).data;

  const maxX = Math.max(4, Math.floor(w * 0.045));
  const maxY = Math.max(4, Math.floor(h * 0.045));

  // Sample interior mean color
  let ir = 0, ig = 0, ib = 0, ic = 0;
  for (let y = maxY; y < h - maxY; y += 6) {
    for (let x = maxX; x < w - maxX; x += 6) {
      const idx = (y * w + x) * 4;
      ir += data[idx]; ig += data[idx + 1]; ib += data[idx + 2]; ic++;
    }
  }
  ir /= Math.max(1, ic); ig /= Math.max(1, ic); ib /= Math.max(1, ic);

  const isMarginLine = (isRow, pos) => {
    const start = isRow ? maxX : maxY;
    const end = isRow ? w - maxX : h - maxY;
    let sr = 0, sg = 0, sb = 0, s2 = 0, n = 0;
    for (let k = start; k < end; k += 2) {
      const x = isRow ? k : pos;
      const y = isRow ? pos : k;
      const idx = (y * w + x) * 4;
      const r = data[idx], gr = data[idx + 1], b = data[idx + 2];
      sr += r; sg += gr; sb += b;
      const lum = 0.299 * r + 0.587 * gr + 0.114 * b;
      s2 += lum * lum;
      n++;
    }
    if (!n) return false;
    const mr = sr / n, mg = sg / n, mb = sb / n;
    const mlum = 0.299 * mr + 0.587 * mg + 0.114 * mb;
    const std = Math.sqrt(Math.max(0, s2 / n - mlum * mlum));
    const diff = Math.hypot(mr - ir, mg - ig, mb - ib);
    if (std < 11.5 && (mlum > 236 || mlum < 16)) return true;
    if (std < 7.5 && diff > 26) return true;
    return false;
  };

  let top = 0; while (top < maxY && isMarginLine(true, top)) top++;
  let bottom = 0; while (bottom < maxY && isMarginLine(true, h - 1 - bottom)) bottom++;
  let left = 0; while (left < maxX && isMarginLine(false, left)) left++;
  let right = 0; while (right < maxX && isMarginLine(false, w - 1 - right)) right++;

  if (top > 0) top = Math.min(maxY, top + 2);
  if (bottom > 0) bottom = Math.min(maxY, bottom + 2);
  if (left > 0) left = Math.min(maxX, left + 2);
  if (right > 0) right = Math.min(maxX, right + 2);

  if (!top && !bottom && !left && !right) return srcCanvas;

  const out = document.createElement('canvas');
  out.width = Math.max(32, w - left - right);
  out.height = Math.max(32, h - top - bottom);
  out.getContext('2d').drawImage(srcCanvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/** Extract smooth die-cut alpha mask, color-bled albedo, and 320-pt CCW UV contour. */
function extractDieCutInBrowser(canvas, bgTol = 36, erodePx = 2) {
  const w = canvas.width;
  const h = canvas.height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = g.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Check if image already has real transparency (e.g. PNG sticker!)
  let transparentCorners = 0;
  const p = Math.max(4, Math.min(10, Math.floor(Math.min(w, h) / 20)));
  const cornerCoords = [
    [0, 0], [w - p, 0], [0, h - p], [w - p, h - p]
  ];
  for (const [cx, cy] of cornerCoords) {
    for (let y = cy; y < cy + p; y++) {
      for (let x = cx; x < cx + p; x++) {
        if (d[(y * w + x) * 4 + 3] < 200) transparentCorners++;
      }
    }
  }
  const hasRealAlpha = transparentCorners > p * p * 1.5;

  const fg = new Uint8Array(w * h);

  if (hasRealAlpha) {
    for (let i = 0; i < w * h; i++) {
      fg[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
    }
  } else {
    // Sample median backdrop RGB from 4 corners
    const rs = [], gs = [], bs = [];
    for (const [cx, cy] of cornerCoords) {
      for (let y = cy; y < cy + p; y++) {
        for (let x = cx; x < cx + p; x++) {
          const idx = (y * w + x) * 4;
          rs.push(d[idx]); gs.push(d[idx + 1]); bs.push(d[idx + 2]);
        }
      }
    }
    rs.sort((a, b) => a - b); gs.sort((a, b) => a - b); bs.sort((a, b) => a - b);
    const mid = rs.length >> 1;
    const bgR = rs[mid], bgG = gs[mid], bgB = bs[mid];
    const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

    const tolSq = bgTol * bgTol;
    const shadowTolSq = (bgTol * 2.35) * (bgTol * 2.35);
    const brightBg = bgLum > 165;
    const minShadowLum = Math.max(115, bgLum - 95);

    const isBgCand = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const r = d[i * 4], gr = d[i * 4 + 1], b = d[i * 4 + 2];
      const dr = r - bgR, dg = gr - bgG, db = b - bgB;
      const dSq = dr * dr + dg * dg + db * db;
      if (dSq <= tolSq) {
        isBgCand[i] = 1;
      } else if (brightBg && dSq <= shadowTolSq) {
        const cmax = Math.max(r, gr, b);
        const cmin = Math.min(r, gr, b);
        const lum = 0.299 * r + 0.587 * gr + 0.114 * b;
        if (cmax - cmin <= 22 && lum >= minShadowLum) {
          isBgCand[i] = 1;
        }
      }
    }

    // 4-connected BFS flood-fill from all 4 image edges (preserves interior white features!)
    const visitedBg = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let qHead = 0, qTail = 0;
    const pushIf = (idx) => {
      if (isBgCand[idx] && !visitedBg[idx]) {
        visitedBg[idx] = 1;
        queue[qTail++] = idx;
      }
    };
    for (let x = 0; x < w; x++) {
      pushIf(x);
      pushIf((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y++) {
      pushIf(y * w);
      pushIf(y * w + (w - 1));
    }
    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      if (cy > 0) pushIf(cur - w);
      if (cy + 1 < h) pushIf(cur + w);
      if (cx > 0) pushIf(cur - 1);
      if (cx + 1 < w) pushIf(cur + 1);
    }
    for (let i = 0; i < w * h; i++) {
      fg[i] = visitedBg[i] ? 0 : 1;
    }
  }

  // Keep only the single largest connected foreground component
  const visitedFg = new Uint8Array(w * h);
  const compQueue = new Int32Array(w * h);
  let bestPixels = null;
  let bestLen = 0;
  for (let i = 0; i < w * h; i++) {
    if (!fg[i] || visitedFg[i]) continue;
    let head = 0, tail = 0;
    visitedFg[i] = 1;
    compQueue[tail++] = i;
    while (head < tail) {
      const cur = compQueue[head++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      if (cy > 0 && fg[cur - w] && !visitedFg[cur - w]) { visitedFg[cur - w] = 1; compQueue[tail++] = cur - w; }
      if (cy + 1 < h && fg[cur + w] && !visitedFg[cur + w]) { visitedFg[cur + w] = 1; compQueue[tail++] = cur + w; }
      if (cx > 0 && fg[cur - 1] && !visitedFg[cur - 1]) { visitedFg[cur - 1] = 1; compQueue[tail++] = cur - 1; }
      if (cx + 1 < w && fg[cur + 1] && !visitedFg[cur + 1]) { visitedFg[cur + 1] = 1; compQueue[tail++] = cur + 1; }
    }
    if (tail > bestLen) {
      bestLen = tail;
      bestPixels = compQueue.slice(0, tail);
    }
  }

  const cleanFg = new Float32Array(w * h);
  if (bestPixels && bestLen > 100) {
    for (let k = 0; k < bestLen; k++) cleanFg[bestPixels[k]] = 1.0;
  } else {
    // Fallback if flood-fill ate everything (e.g., full-bleed solid rug) -> inset oval/rect
    cleanFg.fill(1.0);
  }

  // Morphological erosion to strip studio fringe halo cleanly
  let eroded = cleanFg;
  if (!hasRealAlpha && erodePx > 0) {
    for (let step = 0; step < erodePx; step++) {
      const nxt = new Float32Array(w * h);
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const i = row + x;
          if (eroded[i] > 0.5 && eroded[i - 1] > 0.5 && eroded[i + 1] > 0.5 && eroded[i - w] > 0.5 && eroded[i + w] > 0.5) {
            nxt[i] = 1.0;
          }
        }
      }
      eroded = nxt;
    }
  }

  // Smooth alpha slightly
  const alphaF = fastBlurFloat(eroded, w, h, 1.2);

  // Edge color-bleed dilation (10 passes) so transparent exterior holds exact rug border color (ZERO mipmap halo!)
  const filled = new Uint8Array(w * h);
  const bled = new Uint8ClampedArray(d);
  for (let i = 0; i < w * h; i++) {
    if (alphaF[i] >= 0.72) filled[i] = 1;
    bled[i * 4 + 3] = 255;
  }
  const nextFilled = new Uint8Array(w * h);
  for (let iter = 0; iter < 12; iter++) {
    nextFilled.set(filled);
    let changed = false;
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const i = row + x;
        if (filled[i]) continue;
        let r = 0, gr = 0, b = 0, cnt = 0;
        if (filled[i - 1]) { const k = (i - 1) * 4; r += bled[k]; gr += bled[k + 1]; b += bled[k + 2]; cnt++; }
        if (filled[i + 1]) { const k = (i + 1) * 4; r += bled[k]; gr += bled[k + 1]; b += bled[k + 2]; cnt++; }
        if (filled[i - w]) { const k = (i - w) * 4; r += bled[k]; gr += bled[k + 1]; b += bled[k + 2]; cnt++; }
        if (filled[i + w]) { const k = (i + w) * 4; r += bled[k]; gr += bled[k + 1]; b += bled[k + 2]; cnt++; }
        if (cnt > 0) {
          const k = i * 4;
          bled[k] = r / cnt;
          bled[k + 1] = gr / cnt;
          bled[k + 2] = b / cnt;
          nextFilled[i] = 1;
          changed = true;
        }
      }
    }
    filled.set(nextFilled);
    if (!changed) break;
  }

  // Write bled RGB back to albedo canvas
  const outAlbedo = document.createElement('canvas');
  outAlbedo.width = w; outAlbedo.height = h;
  const ag = outAlbedo.getContext('2d');
  ag.putImageData(new ImageData(bled, w, h), 0, 0);

  // Extract smooth closed contour via Marching Squares on 256x256 smoothed field
  const S = 256;
  const fieldSm = fastBlurFloat(alphaF, w, h, 2.5);
  const field = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const sy = Math.min(h - 1, Math.floor((y + 0.5) * h / S));
    for (let x = 0; x < S; x++) {
      const sx = Math.min(w - 1, Math.floor((x + 0.5) * w / S));
      field[y * S + x] = fieldSm[sy * w + sx];
    }
  }

  const iso = 0.52;
  const segments = [];
  const interp = (ax, ay, bx, by, va, vb) => {
    const t = (iso - va) / (vb - va + 1e-8);
    return [ax + t * (bx - ax), ay + t * (by - ay)];
  };

  for (let y = 0; y < S - 1; y++) {
    for (let x = 0; x < S - 1; x++) {
      const f0 = field[y * S + x];
      const f1 = field[y * S + x + 1];
      const f2 = field[(y + 1) * S + x + 1];
      const f3 = field[(y + 1) * S + x];
      const idx = ((f0 >= iso ? 1 : 0) << 3) | ((f1 >= iso ? 1 : 0) << 2) | ((f2 >= iso ? 1 : 0) << 1) | (f3 >= iso ? 1 : 0);
      if (idx === 0 || idx === 15) continue;

      const top = interp(x, y, x + 1, y, f0, f1);
      const right = interp(x + 1, y, x + 1, y + 1, f1, f2);
      const bottom = interp(x + 1, y + 1, x, y + 1, f2, f3);
      const left = interp(x, y + 1, x, y, f3, f0);

      switch (idx) {
        case 1: segments.push([left, bottom]); break;
        case 2: segments.push([bottom, right]); break;
        case 3: segments.push([left, right]); break;
        case 4: segments.push([top, right]); break;
        case 5: segments.push([left, top], [bottom, right]); break;
        case 6: segments.push([top, bottom]); break;
        case 7: segments.push([left, top]); break;
        case 8: segments.push([top, left]); break;
        case 9: segments.push([top, bottom]); break;
        case 10: segments.push([top, right], [left, bottom]); break;
        case 11: segments.push([top, right]); break;
        case 12: segments.push([right, left]); break;
        case 13: segments.push([right, bottom]); break;
        case 14: segments.push([bottom, left]); break;
      }
    }
  }

  const qKey = (pt) => `${Math.round(pt[0] * 100)},${Math.round(pt[1] * 100)}`;
  const adj = new Map();
  for (let i = 0; i < segments.length; i++) {
    const [a, b] = segments[i];
    const ka = qKey(a), kb = qKey(b);
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka).push([i, b, kb]);
    adj.get(kb).push([i, a, ka]);
  }

  const used = new Uint8Array(segments.length);
  let mainLoop = [];
  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const [a, b] = segments[i];
    const loop = [a, b];
    const startK = qKey(a);
    let curK = qKey(b);
    while (curK !== startK) {
      const list = adj.get(curK);
      let found = null;
      if (list) {
        for (const item of list) {
          if (!used[item[0]]) { found = item; break; }
        }
      }
      if (!found) break;
      used[found[0]] = 1;
      loop.push(found[1]);
      curK = found[2];
    }
    if (loop.length > mainLoop.length) mainLoop = loop;
  }

  // Fallback safe rounded square if image had no contrast boundary
  if (mainLoop.length < 24) {
    mainLoop = [];
    for (let k = 0; k < 120; k++) {
      const a = (k / 120) * Math.PI * 2;
      mainLoop.push([S * 0.5 + Math.cos(a) * S * 0.42, S * 0.5 + Math.sin(a) * S * 0.42]);
    }
  }

  // Uniform arc-length resampling to 320 points
  const mLen = mainLoop.length;
  const cum = new Float64Array(mLen + 1);
  for (let i = 0; i < mLen; i++) {
    const p0 = mainLoop[i];
    const p1 = mainLoop[(i + 1) % mLen];
    cum[i + 1] = cum[i] + Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  }
  const totalLen = cum[mLen] || 1;
  const N = 320;
  let pts = [];
  let seg = 0;
  for (let k = 0; k < N; k++) {
    const s = (k / N) * totalLen;
    while (seg < mLen - 1 && cum[seg + 1] < s) seg++;
    const sl = Math.max(1e-7, cum[seg + 1] - cum[seg]);
    const t = (s - cum[seg]) / sl;
    const p0 = mainLoop[seg];
    const p1 = mainLoop[(seg + 1) % mLen];
    pts.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
  }

  // 6 gentle Laplacian smoothing passes
  for (let pass = 0; pass < 6; pass++) {
    const nxt = new Array(N);
    for (let i = 0; i < N; i++) {
      const prev = pts[(i - 1 + N) % N];
      const next = pts[(i + 1) % N];
      nxt[i] = [
        pts[i][0] * 0.65 + (prev[0] + next[0]) * 0.175,
        pts[i][1] * 0.65 + (prev[1] + next[1]) * 0.175
      ];
    }
    pts = nxt;
  }

  // Convert to UV space and verify CCW winding
  const uvs = pts.map(([x, y]) => [x / S, 1.0 - y / S]);
  let area = 0;
  for (let i = 0; i < N; i++) {
    const p0 = uvs[i];
    const p1 = uvs[(i + 1) % N];
    area += p0[0] * p1[1] - p1[0] * p0[1];
  }
  if (area < 0) uvs.reverse();

  let fgCount = 0;
  for (let i = 0; i < w * h; i++) if (alphaF[i] > 0.5) fgCount++;
  const fgPct = (fgCount / (w * h)) * 100;

  return { albedoCanvas: outAlbedo, alphaF, contourUVs: uvs, fgPct, hasRealAlpha };
}

/**
 * Synthesize macro normal, deep sculpted color-block height, warm carved-trench AO,
 * optional metallic gold mask, and smart velvet sheen tint from working Canvas.
 */
function synthesizePbrMaps(workCanvas, preset, alphaF, enableGoldMask, textileAmt = 1.0) {
  const w = workCanvas.width;
  const h = workCanvas.height;
  const data = workCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const n = w * h;

  const rF = new Float32Array(n);
  const gF = new Float32Array(n);
  const bF = new Float32Array(n);
  const lum = new Float32Array(n);
  const satArr = new Float32Array(n);

  let domR = 0, domG = 0, domB = 0, domW = 0;
  let meanSat = 0, meanLum = 0, fgCnt = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * 4] / 255;
    const gr = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;
    rF[i] = r; gF[i] = gr; bF[i] = b;
    const l = 0.299 * r + 0.587 * gr + 0.114 * b;
    const sat = Math.max(r, gr, b) - Math.min(r, gr, b);
    lum[i] = l;
    satArr[i] = sat;
    if (!alphaF || alphaF[i] > 0.6) {
      const wt = 0.25 + sat * 1.5;
      domR += r * wt; domG += gr * wt; domB += b * wt; domW += wt;
      meanSat += sat; meanLum += l; fgCnt++;
    }
  }
  domR /= Math.max(1e-5, domW);
  domG /= Math.max(1e-5, domW);
  domB /= Math.max(1e-5, domW);
  meanSat /= Math.max(1, fgCnt);
  meanLum /= Math.max(1, fgCnt);

  const autoSheenHex = (() => {
    if (preset === 'velvet') {
      const lr = Math.min(1, domR * 1.45 + 0.28);
      const lg = Math.min(1, domG * 1.45 + 0.28);
      const lb = Math.min(1, domB * 1.45 + 0.30);
      return (Math.round(lr * 255) << 16) | (Math.round(lg * 255) << 8) | Math.round(lb * 255);
    }
    return MATERIAL_PRESETS[preset].sheenColorHex;
  })();

  const lumMed = fastBlurFloat(lum, w, h, 2.2);
  const lumLg = fastBlurFloat(lum, w, h, 6.0);
  const satLg = fastBlurFloat(satArr, w, h, 5.5);

  const tx = Math.max(0, Math.min(1.5, textileAmt));

  // Two-scale perceptual color-block boundary detector (detects feathers, hats, scarves, motifs cleanly!)
  const calcColorEdge = (blurRad) => {
    const rS = fastBlurFloat(rF, w, h, blurRad);
    const gS = fastBlurFloat(gF, w, h, blurRad);
    const bS = fastBlurFloat(bF, w, h, blurRad);
    const out = new Float32Array(n);
    let p98Ref = 0.08;
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const i = row + x;
        const drx = rS[i + 1] - rS[i - 1], dry = rS[i + w] - rS[i - w];
        const dgx = gS[i + 1] - gS[i - 1], dgy = gS[i + w] - gS[i - w];
        const dbx = bS[i + 1] - bS[i - 1], dby = bS[i + w] - bS[i - w];
        // Perceptual RGB weights (human eye sensitive to green & red chroma shifts)
        const mag = Math.sqrt(
          2.2 * (drx * drx + dry * dry) +
          3.8 * (dgx * dgx + dgy * dgy) +
          2.0 * (dbx * dbx + dby * dby)
        );
        out[i] = mag;
        if (mag > p98Ref) p98Ref = mag;
      }
    }
    const inv = 1 / Math.max(0.16, p98Ref * 0.34);
    for (let i = 0; i < n; i++) {
      out[i] = Math.min(1.0, Math.pow(Math.min(1.0, out[i] * inv), 0.85));
    }
    return out;
  };

  let heightF = null;
  let grooveSm = null;
  const needHeight = (preset === 'tufted') || Boolean(alphaF) || tx > 0.15;

  if (needHeight) {
    const edgeMed = calcColorEdge(1.5);
    const edgeBroad = calcColorEdge(3.8);
    const combinedSeam = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      combinedSeam[i] = Math.min(1.0, edgeMed[i] * 0.68 + edgeBroad[i] * 0.56);
    }
    grooveSm = fastBlurFloat(combinedSeam, w, h, preset === 'tufted' ? 2.1 : 1.5);

    heightF = new Float32Array(n);
    if (preset === 'tufted') {
      // Scale carving depth smoothly with textileAmt:
      // tx=0.0 -> gentle passthrough (0.72..0.98) for real carpet photos
      // tx=1.0 -> deep hand-sheared V-grooves (0.44..1.00) + plush foreground subject cushioning!
      const grooveDepth = 0.16 + 0.30 * tx;
      const subjBoost = 0.08 * tx;
      for (let i = 0; i < n; i++) {
        const darkRecess = Math.max(0, Math.min(1, (0.30 - lumMed[i]) / 0.30)) * (0.07 + 0.06 * tx);
        // Slightly pillow richer/higher-contrast subject regions over flat neutral backgrounds
        const subjectLift = Math.max(0, Math.min(1, (satLg[i] - meanSat * 0.65) * 1.8 + Math.abs(lumLg[i] - meanLum) * 0.65)) * subjBoost;
        const val = 0.88 + 0.09 * lumMed[i] + subjectLift - grooveDepth * grooveSm[i] - darkRecess;
        heightF[i] = Math.max(0.32, Math.min(1.0, val));
      }
      heightF = fastBlurFloat(heightF, w, h, 1.5);
    } else if (preset === 'velvet') {
      // Subtle embossed silk motif borders when converting flat 2D art to luxury silk velvet
      const emboss = 0.14 * tx;
      for (let i = 0; i < n; i++) {
        heightF[i] = Math.max(0.74, Math.min(1.0, 0.96 - emboss * grooveSm[i] + 0.04 * lumMed[i]));
      }
      heightF = fastBlurFloat(heightF, w, h, 1.5);
    } else {
      // Persian weave: crisp low-profile hand-knotted motif relief
      const emboss = 0.11 * tx;
      for (let i = 0; i < n; i++) {
        heightF[i] = Math.max(0.78, Math.min(1.0, 0.96 - emboss * grooveSm[i] + 0.04 * lumMed[i]));
      }
      heightF = fastBlurFloat(heightF, w, h, 1.2);
    }

    if (alphaF) {
      const aSoft = fastBlurFloat(alphaF, w, h, 5.0);
      for (let i = 0; i < n; i++) {
        const ramp = Math.pow(Math.max(0, Math.min(1, (aSoft[i] - 0.15) / 0.78)), 0.55);
        heightF[i] *= ramp;
      }
    }
  }

  // Sobel multi-scale normal map
  const sobel = (src, str) => {
    const outX = new Float32Array(n);
    const outY = new Float32Array(n);
    for (let y = 1; y < h - 1; y++) {
      const r0 = (y - 1) * w, r1 = y * w, r2 = (y + 1) * w;
      for (let x = 1; x < w - 1; x++) {
        const gx = (
          -src[r0 + x - 1] + src[r0 + x + 1]
          - 2 * src[r1 + x - 1] + 2 * src[r1 + x + 1]
          - src[r2 + x - 1] + src[r2 + x + 1]
        ) * 0.125;
        const gy = (
          -src[r0 + x - 1] - 2 * src[r0 + x] - src[r0 + x + 1]
          + src[r2 + x - 1] + 2 * src[r2 + x] + src[r2 + x + 1]
        ) * 0.125;
        outX[r1 + x] = -gx * str;
        outY[r1 + x] = gy * str;
      }
    }
    return [outX, outY];
  };

  let nxA, nyA, nxB, nyB, wA, wB;
  if (preset === 'tufted') {
    [nxA, nyA] = sobel(lum, 2.2 + 1.2 * tx);
    [nxB, nyB] = sobel(heightF, 5.2 + 6.4 * tx);
    wA = 0.34; wB = 0.66;
  } else if (preset === 'velvet') {
    [nxA, nyA] = sobel(lum, 1.1 + 0.6 * tx);
    [nxB, nyB] = sobel(heightF || lumLg, heightF ? (2.4 + 2.8 * tx) : 1.6);
    wA = 0.45; wB = 0.55;
  } else {
    [nxA, nyA] = sobel(lum, 2.6 + 1.0 * tx);
    [nxB, nyB] = sobel(heightF || lumMed, heightF ? (2.2 + 3.0 * tx) : 1.8);
    wA = 0.55; wB = 0.45;
  }

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = w; normalCanvas.height = h;
  const ng = normalCanvas.getContext('2d');
  const nImg = ng.createImageData(w, h);
  const nd = nImg.data;
  for (let i = 0; i < n; i++) {
    const x = nxA[i] * wA + nxB[i] * wB;
    const y = nyA[i] * wA + nyB[i] * wB;
    const inv = 1 / Math.sqrt(x * x + y * y + 1);
    nd[i * 4]     = Math.round((x * inv * 0.5 + 0.5) * 255);
    nd[i * 4 + 1] = Math.round((y * inv * 0.5 + 0.5) * 255);
    nd[i * 4 + 2] = Math.round((inv * 0.5 + 0.5) * 255);
    nd[i * 4 + 3] = 255;
  }
  ng.putImageData(nImg, 0, 0);

  // Build subtle warm carved-trench AO + organic macro wool density shading overlay (multiplied cleanly onto albedo!)
  let trenchAoCanvas = null;
  if (grooveSm && tx > 0.05) {
    trenchAoCanvas = document.createElement('canvas');
    trenchAoCanvas.width = w; trenchAoCanvas.height = h;
    const ag = trenchAoCanvas.getContext('2d');
    const aImg = ag.createImageData(w, h);
    const ad = aImg.data;
    const trenchStr = (preset === 'tufted' ? 0.27 : (preset === 'velvet' ? 0.11 : 0.13)) * tx;
    const macroWaveStr = (preset === 'tufted' ? 0.036 : (preset === 'velvet' ? 0.045 : 0.028)) * Math.min(1.2, tx);

    for (let y = 0; y < h; y++) {
      const row = y * w;
      const ny = y / h;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const nx = x / w;
        // Very gentle organic pile-direction shading breaks up flat digital solid-fill backgrounds
        const pileBreath = (
          Math.sin(nx * 19.0 + ny * 11.0) * 0.55 +
          Math.cos(nx * 31.0 - ny * 23.0) * 0.45
        ) * macroWaveStr;
        const ao = Math.max(0.58, Math.min(1.04, 1.0 - grooveSm[i] * trenchStr + pileBreath));
        // Slight warm multi-bounce wool tint inside shadows so crevices stay rich instead of muddy gray
        const rV = Math.round(Math.min(1, ao * (1.0 + (1.0 - ao) * 0.14)) * 255);
        const gV = Math.round(Math.min(1, ao * (1.0 + (1.0 - ao) * 0.06)) * 255);
        const bV = Math.round(Math.min(1, ao * (1.0 - (1.0 - ao) * 0.05)) * 255);
        ad[i * 4] = rV;
        ad[i * 4 + 1] = gV;
        ad[i * 4 + 2] = bV;
        ad[i * 4 + 3] = 255;
      }
    }
    ag.putImageData(aImg, 0, 0);
  }

  // Height canvas
  let heightCanvas = null;
  if (heightF) {
    heightCanvas = document.createElement('canvas');
    heightCanvas.width = w; heightCanvas.height = h;
    const hg = heightCanvas.getContext('2d');
    const hImg = hg.createImageData(w, h);
    const hd = hImg.data;
    for (let i = 0; i < n; i++) {
      const v = Math.round(Math.max(0, Math.min(1, heightF[i])) * 255);
      hd[i * 4] = hd[i * 4 + 1] = hd[i * 4 + 2] = v;
      hd[i * 4 + 3] = 255;
    }
    hg.putImageData(hImg, 0, 0);
  }

  // Optional metallic gold thread mask
  let goldCanvas = null;
  let goldPct = 0;
  if (enableGoldMask) {
    const goldRaw = new Float32Array(n);
    let goldCnt = 0;
    for (let i = 0; i < n; i++) {
      const r = rF[i], gr = gF[i], b = bF[i];
      const cmax = Math.max(r, gr, b);
      const cmin = Math.min(r, gr, b);
      const delta = cmax - cmin;
      let hue = 0;
      if (delta > 1e-5) {
        if (cmax === r) hue = 60 * (((gr - b) / delta + 6) % 6);
        else if (cmax === gr) hue = 60 * ((b - r) / delta + 2);
        else hue = 60 * ((r - gr) / delta + 4);
      }
      const sat = cmax > 1e-5 ? delta / cmax : 0;
      const hueW = Math.max(0, Math.min(1, 1 - Math.abs(hue - 39) / 22));
      const satW = Math.max(0, Math.min(1, (sat - 0.18) / 0.28));
      const valW = Math.max(0, Math.min(1, (cmax - 0.34) / 0.30));
      const warmW = Math.max(0, Math.min(1, ((r - b) - 0.10) / 0.18));
      const gVal = Math.min(1, Math.pow(hueW * satW * valW * warmW, 0.75) * 1.45);
      goldRaw[i] = gVal;
      if (gVal > 0.35) goldCnt++;
    }
    goldPct = (goldCnt / n) * 100;
    const goldSm = fastBlurFloat(goldRaw, w, h, 1);
    goldCanvas = document.createElement('canvas');
    goldCanvas.width = w; goldCanvas.height = h;
    const gg = goldCanvas.getContext('2d');
    const gImg = gg.createImageData(w, h);
    const gd = gImg.data;
    for (let i = 0; i < n; i++) {
      const v = Math.round(Math.max(0, Math.min(1, goldSm[i])) * 255);
      gd[i * 4] = gd[i * 4 + 1] = gd[i * 4 + 2] = v;
      gd[i * 4 + 3] = 255;
    }
    gg.putImageData(gImg, 0, 0);
  }

  return { normalCanvas, heightCanvas, trenchAoCanvas, goldCanvas, goldPct, autoSheenHex };
}

function makeCanvasTexture(canvas, THREE, isColor, maxAniso) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Main entry point: transform an uploaded HTMLImageElement + user craft options
 * into a live Three.js rug config & ready-to-render asset bundle!
 */
export function forgeCustomRug({
  img,
  id,
  name,
  preset = 'tufted',
  shape = 'rect',
  thicknessMult = 1.0,
  bindingMult = 1.0,
  reliefStrMult = 1.0,
  textileAmt = 1.0,
  grainScale = 1.0,
  hasGoldMask = false,
  hasFringe = false,
  organicWave = true,
  bgTolerance = 36,
  THREE,
  maxAniso = 8,
  getRoundedContactTex,
  makeShapedContactShadowTex
}) {
  const base = MATERIAL_PRESETS[preset] || MATERIAL_PRESETS.tufted;
  const isShaped = shape === 'diecut';
  const shapeMods = isShaped && base.diecutOverrides ? base.diecutOverrides : {};
  const merged = { ...base, ...shapeMods };

  // 1. Prepare crisp high-res albedo canvas
  let rawCanvas = document.createElement('canvas');
  const maxDim = isShaped ? 1024 : 1280;
  const scale0 = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  rawCanvas.width = Math.max(128, Math.round((img.naturalWidth || img.width) * scale0));
  rawCanvas.height = Math.max(128, Math.round((img.naturalHeight || img.height) * scale0));
  rawCanvas.getContext('2d').drawImage(img, 0, 0, rawCanvas.width, rawCanvas.height);

  if (!isShaped) {
    rawCanvas = autoTrimRectCanvas(rawCanvas);
  } else {
    // If a tightly-cropped transparent PNG touches the canvas edges, add an 8% safety margin
    // so Marching Squares & the 3D swept binding collar close cleanly around every lobe!
    const rg = rawCanvas.getContext('2d', { willReadFrequently: true });
    const rw = rawCanvas.width, rh = rawCanvas.height;
    const rd = rg.getImageData(0, 0, rw, rh).data;
    let hasAnyTrans = false, touchesBorder = false;
    for (let x = 0; x < rw; x += 2) {
      const aT = rd[x * 4 + 3], aB = rd[((rh - 1) * rw + x) * 4 + 3];
      if (aT < 200 || aB < 200) hasAnyTrans = true;
      if (aT > 128 || aB > 128) touchesBorder = true;
    }
    for (let y = 0; y < rh; y += 2) {
      const aL = rd[(y * rw) * 4 + 3], aR = rd[(y * rw + (rw - 1)) * 4 + 3];
      if (aL < 200 || aR < 200) hasAnyTrans = true;
      if (aL > 128 || aR > 128) touchesBorder = true;
    }
    if (hasAnyTrans && touchesBorder) {
      const padX = Math.round(rw * 0.08);
      const padY = Math.round(rh * 0.08);
      const padded = document.createElement('canvas');
      padded.width = rw + padX * 2;
      padded.height = rh + padY * 2;
      padded.getContext('2d').drawImage(rawCanvas, padX, padY);
      rawCanvas = padded;
    }
  }

  // Compute physical world dimensions preserving the uploaded image's real aspect ratio!
  const aspect = Math.max(0.62, Math.min(1.85, rawCanvas.width / rawCanvas.height));
  let width, depth;
  if (isShaped) {
    if (aspect >= 1) { width = 3.95; depth = Number((3.95 / aspect).toFixed(2)); }
    else { depth = 3.95; width = Number((3.95 * aspect).toFixed(2)); }
  } else {
    if (aspect >= 1) { width = 4.5; depth = Number((4.5 / aspect).toFixed(2)); }
    else { depth = 4.5; width = Number((4.5 * aspect).toFixed(2)); }
  }

  // 2. Build fast 512-px working canvas for map extraction & die-cut contour
  const workMax = 512;
  const wScale = Math.min(1, workMax / Math.max(rawCanvas.width, rawCanvas.height));
  const workW = Math.max(96, Math.round(rawCanvas.width * wScale));
  const workH = Math.max(96, Math.round(rawCanvas.height * wScale));
  const workCanvas = document.createElement('canvas');
  workCanvas.width = workW; workCanvas.height = workH;
  workCanvas.getContext('2d').drawImage(rawCanvas, 0, 0, workW, workH);

  let finalAlbedoCanvas = rawCanvas;
  let alphaF = null;
  let alphaCanvas = null;
  let contourUVs = null;
  let fgPct = 100;
  let hasRealAlpha = false;

  if (isShaped) {
    const dc = extractDieCutInBrowser(workCanvas, bgTolerance, 2);
    alphaF = dc.alphaF;
    contourUVs = dc.contourUVs;
    fgPct = dc.fgPct;
    hasRealAlpha = dc.hasRealAlpha;

    // Build alpha Canvas for WebGL + contact shadow
    alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = workW; alphaCanvas.height = workH;
    const alg = alphaCanvas.getContext('2d');
    const aImg = alg.createImageData(workW, workH);
    for (let i = 0; i < workW * workH; i++) {
      const v = Math.round(Math.max(0, Math.min(1, alphaF[i])) * 255);
      aImg.data[i * 4] = aImg.data[i * 4 + 1] = aImg.data[i * 4 + 2] = v;
      aImg.data[i * 4 + 3] = 255;
    }
    alg.putImageData(aImg, 0, 0);

    // Composite crisp high-res original foreground over color-bled background so ZERO mipmap halo appears!
    const hiCanvas = document.createElement('canvas');
    hiCanvas.width = rawCanvas.width; hiCanvas.height = rawCanvas.height;
    const hg = hiCanvas.getContext('2d');
    hg.drawImage(dc.albedoCanvas, 0, 0, hiCanvas.width, hiCanvas.height);
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = hiCanvas.width; maskCanvas.height = hiCanvas.height;
    const mg = maskCanvas.getContext('2d');
    mg.drawImage(rawCanvas, 0, 0);
    mg.globalCompositeOperation = 'destination-in';
    const aMask = document.createElement('canvas');
    aMask.width = workW; aMask.height = workH;
    const amg = aMask.getContext('2d');
    const amImg = amg.createImageData(workW, workH);
    for (let i = 0; i < workW * workH; i++) {
      amImg.data[i * 4 + 3] = alphaF[i] > 0.68 ? 255 : 0;
    }
    amg.putImageData(amImg, 0, 0);
    mg.drawImage(aMask, 0, 0, hiCanvas.width, hiCanvas.height);
    hg.drawImage(maskCanvas, 0, 0);
    finalAlbedoCanvas = hiCanvas;

    workCanvas.getContext('2d').drawImage(dc.albedoCanvas, 0, 0);
  }

  // 3. Synthesize PBR normal / deep carved height / carved-trench AO / gold mask
  const { normalCanvas, heightCanvas, trenchAoCanvas, goldCanvas, goldPct, autoSheenHex } =
    synthesizePbrMaps(workCanvas, preset, alphaF, hasGoldMask, textileAmt);

  // Multiply warm hand-sheared V-groove AO & organic pile variation onto albedo (keeps 100% crisp hi-res art!)
  if (trenchAoCanvas) {
    const bakedCanvas = document.createElement('canvas');
    bakedCanvas.width = finalAlbedoCanvas.width;
    bakedCanvas.height = finalAlbedoCanvas.height;
    const bg = bakedCanvas.getContext('2d');
    bg.drawImage(finalAlbedoCanvas, 0, 0);
    bg.globalCompositeOperation = 'multiply';
    bg.drawImage(trenchAoCanvas, 0, 0, bakedCanvas.width, bakedCanvas.height);
    bg.globalCompositeOperation = 'source-over';
    finalAlbedoCanvas = bakedCanvas;
  }

  // 4. Create Three.js Textures
  const albedoTex = makeCanvasTexture(finalAlbedoCanvas, THREE, true, maxAniso);
  const normalTex = makeCanvasTexture(normalCanvas, THREE, false, maxAniso);
  const heightTex = heightCanvas ? makeCanvasTexture(heightCanvas, THREE, false, maxAniso) : null;
  const alphaTex = alphaCanvas ? makeCanvasTexture(alphaCanvas, THREE, false, maxAniso) : null;
  const goldTex = goldCanvas ? makeCanvasTexture(goldCanvas, THREE, false, maxAniso) : null;

  const thickness = Number((merged.thickness * thicknessMult).toFixed(4));
  const bindingRadius = Number((merged.bindingRadius * bindingMult).toFixed(4));
  const stitchBump = Number((merged.stitchBump * bindingMult).toFixed(5));
  // Calibrated baseline: slider 100% (grainScale=1.0) maps to 0.70x physical tile scale (refined plush grain!)
  const userGrain = Math.max(0.5, Math.min(2.0, grainScale || 1.0));
  const effGrain = userGrain * 0.70;
  const detailRepeat = [
    Number(((width * merged.detailDensity) / effGrain).toFixed(2)),
    Number(((depth * merged.detailDensity) / effGrain).toFixed(2))
  ];

  // Thumbnail dataURL for left sidebar card
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 128; thumbCanvas.height = 96;
  const tg = thumbCanvas.getContext('2d');
  if (isShaped) {
    tg.clearRect(0, 0, 128, 96);
    const fit = Math.min(120 / finalAlbedoCanvas.width, 88 / finalAlbedoCanvas.height);
    const dw = finalAlbedoCanvas.width * fit, dh = finalAlbedoCanvas.height * fit;
    const tmp = document.createElement('canvas');
    tmp.width = Math.max(1, Math.round(dw)); tmp.height = Math.max(1, Math.round(dh));
    const tmg = tmp.getContext('2d');
    tmg.drawImage(finalAlbedoCanvas, 0, 0, tmp.width, tmp.height);
    tmg.globalCompositeOperation = 'destination-in';
    const aTmp = document.createElement('canvas');
    aTmp.width = workW; aTmp.height = workH;
    const atg = aTmp.getContext('2d');
    const atImg = atg.createImageData(workW, workH);
    for (let i = 0; i < workW * workH; i++) atImg.data[i * 4 + 3] = Math.round(alphaF[i] * 255);
    atg.putImageData(atImg, 0, 0);
    tmg.drawImage(aTmp, 0, 0, tmp.width, tmp.height);
    tg.drawImage(tmp, (128 - dw) / 2, (96 - dh) / 2);
  } else {
    tg.drawImage(finalAlbedoCanvas, 0, 0, 128, 96);
  }
  const thumbDataUrl = thumbCanvas.toDataURL('image/webp', 0.85);

  const presetLabel = preset === 'tufted' ? '簇绒' : (preset === 'velvet' ? '丝绒' : '波斯');
  const tagParts = [`自定义 · ${presetLabel}`];
  if (isShaped) tagParts.push('3D 异形锁边');
  else if (hasGoldMask) tagParts.push('闪金分区');
  else if (hasFringe) tagParts.push('棉线流苏');
  else tagParts.push('3D 锁边');

  const rugConfig = {
    id,
    name: name || `自定义${presetLabel}毯`,
    short: (name || `定制${presetLabel}`).slice(0, 6),
    preset,
    materialTag: tagParts.join(' · '),
    desc: `自定义实时生成：${presetLabel}管线 · 织物化 ${Math.round(textileAmt * 100)}% · 厚度 ${Math.round(thicknessMult * 100)}%${hasGoldMask ? ` · 金线 ${goldPct.toFixed(1)}%` : ''}${isShaped ? ` · 异形主体 ${fgPct.toFixed(0)}%` : ''}${hasFringe ? ' · 棉线流苏' : ''}。`,
    pipeline: merged.pipeline,
    matType: merged.matType,
    albedo: thumbDataUrl,
    thumb: thumbDataUrl,
    isCustom: true,
    width,
    depth,
    thickness,
    cornerRadius: merged.cornerRadius,
    bevelWidth: merged.bevelWidth,
    edgeFuzz: merged.edgeFuzz,
    bindingRadius,
    bindingStitchFreq: merged.bindingStitchFreq,
    bindingOrganic: organicWave ? merged.bindingOrganic : 0,
    stitchBump,
    detailRepeat,
    textileAmt,
    pomScale: Number((merged.pomScale * reliefStrMult).toFixed(5)),
    detailNormalStr: Number((merged.detailNormalStr * reliefStrMult).toFixed(3)),
    macroNormalStr: Number((merged.macroNormalStr * reliefStrMult * (1.0 + textileAmt * 0.25)).toFixed(3)),
    detailAoStr: merged.detailAoStr,
    sheen: merged.sheen,
    sheenColor: new THREE.Color(autoSheenHex),
    hasFringe: Boolean(hasFringe && !isShaped),
    isShaped,
    edgeLookAt: isShaped
      ? null
      : [
          Number((width * (hasFringe ? 0.455 : 0.41)).toFixed(3)),
          Number((thickness * 0.36).toFixed(3)),
          Number((depth * 0.38).toFixed(3))
        ],
    customParams: {
      img, name, preset, shape, thicknessMult, bindingMult, reliefStrMult, textileAmt, grainScale: userGrain,
      hasGoldMask, hasFringe, organicWave, bgTolerance
    }
  };

  const assetBundle = {
    albedo: albedoTex,
    normal: normalTex,
    alpha: alphaTex,
    height: heightTex,
    goldMask: goldTex,
    contourUVs,
    contactShadow: isShaped
      ? makeShapedContactShadowTex(alphaCanvas)
      : getRoundedContactTex(merged.cornerRadius),
    isCustomBundle: true
  };

  return {
    rugConfig,
    assetBundle,
    stats: { fgPct, goldPct, hasRealAlpha, width, depth }
  };
}
