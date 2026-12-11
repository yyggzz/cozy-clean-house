#!/usr/bin/env python3
"""
Cozy Clean House — Automated PBR Rug Asset Pipeline (`scripts/process_rug.py`)

Converts any raw Nano Banana / photographed rug image into production WebGL PBR maps:
  - <id>_albedo.webp   (sRGB color, auto-trimmed & edge-dilated for zero mipmap halo)
  - <id>_normal.webp   (tangent-space macro normal calibrated per material preset)
  - <id>_height.webp   (sculpted carved tufted relief / die-cut height map)
  - <id>_alpha.webp    (die-cut smooth alpha cutout, when --shape diecut)
  - <id>_contour.json  (360-pt smooth closed UV loop for 3D swept binding collar)
  - <id>_gold.webp     (metallic gold thread mask, when --gold-mask)
  - Visual 2x2 QA contact sheet (--preview) for 1-second inspection

Usage:
  python3 scripts/process_rug.py raw.jpg --id monet_lily --preset tufted --shape rect
  python3 scripts/process_rug.py raw.jpg --id corgi_rug  --preset tufted --shape diecut
  python3 scripts/process_rug.py raw.jpg --id emerald    --preset velvet --shape rect --gold-mask
  python3 scripts/process_rug.py raw.jpg --id Shiraz     --preset persian --shape rect
"""

import argparse
import collections
import json
import math
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def auto_trim_margins(img: Image.Image, max_frac: float = 0.045) -> tuple[Image.Image, tuple[int, int, int, int]]:
    """Trim accidental uniform studio/white borders from rectangular rugs."""
    arr = np.asarray(img, dtype=np.float32)
    h, w, _ = arr.shape
    max_x = max(4, int(w * max_frac))
    max_y = max(4, int(h * max_frac))

    # Interior reference color near inner border ring
    inner = arr[max_y:h - max_y, max_x:w - max_x]
    inner_mean = inner.mean(axis=(0, 1))

    def is_margin_line(line: np.ndarray) -> bool:
        std = float(line.std())
        mean_rgb = line.mean(axis=0)
        lum = float(0.299 * mean_rgb[0] + 0.587 * mean_rgb[1] + 0.114 * mean_rgb[2])
        diff = float(np.linalg.norm(mean_rgb - inner_mean))
        # Uniform white/black frame or flat backdrop strip distinctly different from carpet
        if std < 11.0 and (lum > 236.0 or lum < 16.0):
            return True
        if std < 7.5 and diff > 26.0:
            return True
        return False

    top = 0
    while top < max_y and is_margin_line(arr[top, max_x:w - max_x]):
        top += 1
    bottom = 0
    while bottom < max_y and is_margin_line(arr[h - 1 - bottom, max_x:w - max_x]):
        bottom += 1
    left = 0
    while left < max_x and is_margin_line(arr[max_y:h - max_y, left]):
        left += 1
    right = 0
    while right < max_x and is_margin_line(arr[max_y:h - max_y, w - 1 - right]):
        right += 1

    # Add 2px safety shave on any side where a margin was detected
    if top > 0:
        top = min(max_y, top + 2)
    if bottom > 0:
        bottom = min(max_y, bottom + 2)
    if left > 0:
        left = min(max_x, left + 2)
    if right > 0:
        right = min(max_x, right + 2)

    if top or bottom or left or right:
        img = img.crop((left, top, w - right, h - bottom))
    return img, (left, top, right, bottom)


def compute_sobel_normal(height: np.ndarray, strength: float) -> np.ndarray:
    """Compute tangent-space normal (nx, ny, nz) in [-1, 1] from [0, 1] height map."""
    hp = np.pad(height, ((1, 1), (1, 1)), mode='edge')
    gx = (
        -1.0 * hp[:-2, :-2] + 1.0 * hp[:-2, 2:]
        - 2.0 * hp[1:-1, :-2] + 2.0 * hp[1:-1, 2:]
        - 1.0 * hp[2:, :-2] + 1.0 * hp[2:, 2:]
    ) / 8.0
    gy = (
        -1.0 * hp[:-2, :-2] - 2.0 * hp[:-2, 1:-1] - 1.0 * hp[:-2, 2:]
        + 1.0 * hp[2:, :-2] + 2.0 * hp[2:, 1:-1] + 1.0 * hp[2:, 2:]
    ) / 8.0
    nx = -gx * strength
    ny = gy * strength
    nz = np.ones_like(nx)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    return np.stack([nx * inv, ny * inv, nz * inv], axis=-1)


def gaussian_blur_np(arr: np.ndarray, radius: float) -> np.ndarray:
    """Gaussian blur a [0, 1] float32 2D array via Pillow."""
    u8 = np.clip(arr * 255.0, 0, 255).astype(np.uint8)
    blurred = Image.fromarray(u8, mode='L').filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(blurred, dtype=np.float32) / 255.0


def build_macro_maps(rgb_f: np.ndarray, preset: str, alpha_f: np.ndarray | None = None):
    """
    Generate preset-calibrated macro normal map and (for tufted/diecut) carved height map.
    """
    lum = 0.299 * rgb_f[:, :, 0] + 0.587 * rgb_f[:, :, 1] + 0.114 * rgb_f[:, :, 2]

    # Color-block boundary detector for authentic tufted hand-sheared V-grooves
    r_sm = gaussian_blur_np(rgb_f[:, :, 0], 2.2)
    g_sm = gaussian_blur_np(rgb_f[:, :, 1], 2.2)
    b_sm = gaussian_blur_np(rgb_f[:, :, 2], 2.2)

    def grad_mag(ch):
        p = np.pad(ch, ((1, 1), (1, 1)), mode='edge')
        dx = p[1:-1, 2:] - p[1:-1, :-2]
        dy = p[2:, 1:-1] - p[:-2, 1:-1]
        return np.hypot(dx, dy)

    color_edge = np.sqrt(grad_mag(r_sm) ** 2 + grad_mag(g_sm) ** 2 + grad_mag(b_sm) ** 2)
    # Normalize color-block seam strength cleanly
    edge_p98 = float(np.percentile(color_edge, 98.5)) + 1e-5
    seam = np.clip(color_edge / max(edge_p98, 0.12), 0.0, 1.0)
    seam_smooth = gaussian_blur_np(seam, 2.0)

    lum_med = gaussian_blur_np(lum, 2.5)
    lum_lg = gaussian_blur_np(lum, 7.0)

    if preset == 'tufted':
        # Plump wool interior (0.86..0.98) with subtle carved V-grooves at color transitions (~0.68..0.82)
        base_relief = 0.86 + 0.12 * lum_med - 0.16 * seam_smooth
        # Dark outlines (eyes, stems, borders) slightly recessed like real tufted shearing
        dark_recess = np.clip((0.32 - lum_med) / 0.32, 0.0, 1.0) * 0.08
        height_f = np.clip(base_relief - dark_recess, 0.52, 0.99)
        height_f = gaussian_blur_np(height_f, 1.6)

        # Multi-scale macro normal combining fine tuft micro-bumps + carved V-grooves
        n_fine = compute_sobel_normal(lum, 2.2)
        n_carve = compute_sobel_normal(height_f, 5.2)
        n = n_fine * 0.45 + n_carve * 0.55
        n_len = np.linalg.norm(n, axis=-1, keepdims=True) + 1e-8
        normal_rgb = (n / n_len) * 0.5 + 0.5

    elif preset == 'velvet':
        height_f = None
        # Soft silky plush undulations — zero harsh tufted carving
        n_fine = compute_sobel_normal(lum, 1.1)
        n_soft = compute_sobel_normal(lum_lg, 1.6)
        n = n_fine * 0.55 + n_soft * 0.45
        n_len = np.linalg.norm(n, axis=-1, keepdims=True) + 1e-8
        normal_rgb = (n / n_len) * 0.5 + 0.5

    else:  # persian
        height_f = None
        # Crisp fine hand-knotted weave relief
        n_fine = compute_sobel_normal(lum, 2.6)
        n_med = compute_sobel_normal(lum_med, 1.8)
        n = n_fine * 0.65 + n_med * 0.35
        n_len = np.linalg.norm(n, axis=-1, keepdims=True) + 1e-8
        normal_rgb = (n / n_len) * 0.5 + 0.5

    # For die-cut rugs, always generate a distance-ramped height map so edges tuck cleanly into the 3D collar
    if alpha_f is not None:
        if height_f is None:
            height_f = np.full_like(lum, 0.95, dtype=np.float32)
        # Soft inward bevel from alpha silhouette
        alpha_soft = gaussian_blur_np(alpha_f, 5.5)
        edge_ramp = np.clip((alpha_soft - 0.15) / 0.78, 0.0, 1.0) ** 0.55
        height_f = np.clip(height_f * edge_ramp, 0.0, 1.0)

    return normal_rgb, height_f


def extract_gold_mask(rgb_f: np.ndarray) -> np.ndarray:
    """Extract metallic gold/brass thread mask for silk velvet rugs."""
    r, g, b = rgb_f[:, :, 0], rgb_f[:, :, 1], rgb_f[:, :, 2]
    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    delta = cmax - cmin

    # Hue in degrees [0, 360)
    hue = np.zeros_like(cmax)
    mask_r = (delta > 1e-5) & (cmax == r)
    mask_g = (delta > 1e-5) & (cmax == g) & (~mask_r)
    mask_b = (delta > 1e-5) & (~mask_r) & (~mask_g)
    hue[mask_r] = (60.0 * (((g[mask_r] - b[mask_r]) / delta[mask_r]) % 6.0))
    hue[mask_g] = (60.0 * (((b[mask_g] - r[mask_g]) / delta[mask_g]) + 2.0))
    hue[mask_b] = (60.0 * (((r[mask_b] - g[mask_b]) / delta[mask_b]) + 4.0))

    sat = np.where(cmax > 1e-5, delta / np.maximum(cmax, 1e-5), 0.0)
    val = cmax

    # Warm gold / champagne / antique brass signature:
    # Hue ~ 18..58 deg, warm R >= G > B, sufficient brightness & chroma
    hue_w = np.clip(1.0 - np.abs(hue - 39.0) / 22.0, 0.0, 1.0)
    sat_w = np.clip((sat - 0.18) / 0.28, 0.0, 1.0)
    val_w = np.clip((val - 0.34) / 0.30, 0.0, 1.0)
    warm_w = np.clip(((r - b) - 0.10) / 0.18, 0.0, 1.0)

    gold = np.clip((hue_w * sat_w * val_w * warm_w) ** 0.75 * 1.45, 0.0, 1.0)
    gold = gaussian_blur_np(gold, 0.8)
    return np.clip(gold, 0.0, 1.0)


def extract_diecut_mask_and_contour(
    rgb_u8: np.ndarray,
    bg_tol: float = 36.0,
    erode_px: int = 2,
    strip_neutral_shadow: bool = True
):
    """
    Border flood-fill background cutout (int32-safe!) + edge color bleed dilation
    + smooth 360-point marching-squares closed UV contour extraction.
    """
    h, w, _ = rgb_u8.shape
    rgb_i32 = rgb_u8.astype(np.int32)

    # Sample 4 corners (12x12 each) to identify studio backdrop color
    p = min(14, h // 16, w // 16)
    corners = np.concatenate([
        rgb_i32[:p, :p].reshape(-1, 3),
        rgb_i32[:p, -p:].reshape(-1, 3),
        rgb_i32[-p:, :p].reshape(-1, 3),
        rgb_i32[-p:, -p:].reshape(-1, 3),
    ], axis=0)
    bg_rgb = np.median(corners, axis=0).astype(np.int32)
    bg_lum = 0.299 * bg_rgb[0] + 0.587 * bg_rgb[1] + 0.114 * bg_rgb[2]
    print(f'  Detected die-cut backdrop RGB={bg_rgb.tolist()}, lum={bg_lum:.1f}')

    # Precompute per-pixel Euclidean RGB distance from backdrop (int32 prevents uint8 wrap!)
    diff = rgb_i32 - bg_rgb[None, None, :]
    dist_sq = diff[:, :, 0] ** 2 + diff[:, :, 1] ** 2 + diff[:, :, 2] ** 2
    tol_sq = int(bg_tol * bg_tol)

    # Optional neutral studio shadow absorption on bright white/gray backdrops
    is_bg_cand = dist_sq <= tol_sq
    if strip_neutral_shadow and bg_lum > 165:
        cmax = rgb_i32.max(axis=2)
        cmin = rgb_i32.min(axis=2)
        chroma = cmax - cmin
        lum = (rgb_i32[:, :, 0] * 30 + rgb_i32[:, :, 1] * 59 + rgb_i32[:, :, 2] * 11) // 100
        # Soft neutral studio shadow directly outside carpet on bright seamless studio floor
        shadow_cand = (chroma <= 22) & (lum >= max(115, int(bg_lum - 95))) & (dist_sq <= int((bg_tol * 2.4) ** 2))
        is_bg_cand = is_bg_cand | shadow_cand

    # 4-connected BFS flood-fill starting from all 4 image edges (protects white interior features!)
    visited_bg = np.zeros((h, w), dtype=bool)
    q = collections.deque()
    for x in range(w):
        if is_bg_cand[0, x] and not visited_bg[0, x]:
            visited_bg[0, x] = True
            q.append((0, x))
        if is_bg_cand[h - 1, x] and not visited_bg[h - 1, x]:
            visited_bg[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(1, h - 1):
        if is_bg_cand[y, 0] and not visited_bg[y, 0]:
            visited_bg[y, 0] = True
            q.append((y, 0))
        if is_bg_cand[y, w - 1] and not visited_bg[y, w - 1]:
            visited_bg[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and not visited_bg[cy - 1, cx] and is_bg_cand[cy - 1, cx]:
            visited_bg[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and not visited_bg[cy + 1, cx] and is_bg_cand[cy + 1, cx]:
            visited_bg[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and not visited_bg[cy, cx - 1] and is_bg_cand[cy, cx - 1]:
            visited_bg[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and not visited_bg[cy, cx + 1] and is_bg_cand[cy, cx + 1]:
            visited_bg[cy, cx + 1] = True
            q.append((cy, cx + 1))

    fg = ~visited_bg

    # Keep only the largest connected foreground component (eliminates stray specks)
    visited_fg = np.zeros((h, w), dtype=bool)
    best_comp = []
    ys, xs = np.nonzero(fg)
    # Fast BFS over foreground pixels
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited_fg[sy, sx]:
            continue
        comp = [(sy, sx)]
        visited_fg[sy, sx] = True
        head = 0
        while head < len(comp):
            cy, cx = comp[head]
            head += 1
            if cy > 0 and fg[cy - 1, cx] and not visited_fg[cy - 1, cx]:
                visited_fg[cy - 1, cx] = True
                comp.append((cy - 1, cx))
            if cy + 1 < h and fg[cy + 1, cx] and not visited_fg[cy + 1, cx]:
                visited_fg[cy + 1, cx] = True
                comp.append((cy + 1, cx))
            if cx > 0 and fg[cy, cx - 1] and not visited_fg[cy, cx - 1]:
                visited_fg[cy, cx - 1] = True
                comp.append((cy, cx - 1))
            if cx + 1 < w and fg[cy, cx + 1] and not visited_fg[cy, cx + 1]:
                visited_fg[cy, cx + 1] = True
                comp.append((cy, cx + 1))
        if len(comp) > len(best_comp):
            best_comp = comp

    clean_fg = np.zeros((h, w), dtype=np.uint8)
    for cy, cx in best_comp:
        clean_fg[cy, cx] = 255

    alpha_img = Image.fromarray(clean_fg, mode='L')
    # Erode slightly to kill studio backdrop fringe, then tiny feather
    if erode_px > 0:
        alpha_img = alpha_img.filter(ImageFilter.MinFilter(size=erode_px * 2 + 1))
    alpha_img = alpha_img.filter(ImageFilter.GaussianBlur(radius=1.1))
    alpha_u8 = np.asarray(alpha_img, dtype=np.uint8)
    alpha_f = alpha_u8.astype(np.float32) / 255.0

    # Dilate solid foreground edge colors into transparent exterior so WebGL mipmaps NEVER bleed white halo!
    solid = alpha_u8 >= 190
    dilated = rgb_u8.copy()
    filled = solid.copy()
    for _ in range(14):
        need = ~filled
        if not np.any(need):
            break
        acc_rgb = np.zeros((h, w, 3), dtype=np.float32)
        acc_cnt = np.zeros((h, w), dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sy0, sy1 = max(0, -dy), min(h, h - dy)
            sx0, sx1 = max(0, -dx), min(w, w - dx)
            ty0, ty1 = max(0, dy), min(h, h + dy)
            tx0, tx1 = max(0, dx), min(w, w + dx)
            m = filled[sy0:sy1, sx0:sx1]
            acc_rgb[ty0:ty1, tx0:tx1] += dilated[sy0:sy1, sx0:sx1] * m[:, :, None]
            acc_cnt[ty0:ty1, tx0:tx1] += m
        upd = need & (acc_cnt > 0)
        if not np.any(upd):
            break
        dilated[upd] = np.clip(acc_rgb[upd] / acc_cnt[upd, None], 0, 255).astype(np.uint8)
        filled[upd] = True

    # Extract smooth 360-point closed contour via Marching Squares at iso = 0.52
    S = 512
    field = np.asarray(
        alpha_img.filter(ImageFilter.GaussianBlur(radius=2.0)).resize((S, S), Image.Resampling.BILINEAR),
        dtype=np.float32
    ) / 255.0

    iso = 0.52
    segments = []
    for y in range(S - 1):
        for x in range(S - 1):
            f0, f1, f2, f3 = field[y, x], field[y, x + 1], field[y + 1, x + 1], field[y + 1, x]
            idx = ((f0 >= iso) << 3) | ((f1 >= iso) << 2) | ((f2 >= iso) << 1) | int(f3 >= iso)
            if idx == 0 or idx == 15:
                continue

            def interp(a, b, va, vb):
                t = (iso - va) / (vb - va + 1e-8)
                return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))

            top = interp((x, y), (x + 1, y), f0, f1)
            right = interp((x + 1, y), (x + 1, y + 1), f1, f2)
            bottom = interp((x + 1, y + 1), (x, y + 1), f2, f3)
            left = interp((x, y + 1), (x, y), f3, f0)
            table = {
                1: [(left, bottom)],
                2: [(bottom, right)],
                3: [(left, right)],
                4: [(top, right)],
                5: [(left, top), (bottom, right)],
                6: [(top, bottom)],
                7: [(left, top)],
                8: [(top, left)],
                9: [(top, bottom)],
                10: [(top, right), (left, bottom)],
                11: [(top, right)],
                12: [(right, left)],
                13: [(right, bottom)],
                14: [(bottom, left)],
            }
            for seg_a, seg_b in table[idx]:
                segments.append((seg_a, seg_b))

    def qkey(pt):
        return (round(pt[0] * 100), round(pt[1] * 100))

    adj = {}
    for i, (pa, pb) in enumerate(segments):
        ka, kb = qkey(pa), qkey(pb)
        adj.setdefault(ka, []).append((i, pa, pb, kb))
        adj.setdefault(kb, []).append((i, pb, pa, ka))

    used = set()
    loops = []
    for i, (pa, pb) in enumerate(segments):
        if i in used:
            continue
        used.add(i)
        loop = [pa, pb]
        cur_k = qkey(pb)
        start_k = qkey(pa)
        while cur_k != start_k:
            nxt = None
            for edge_i, _, b, kb in adj.get(cur_k, []):
                if edge_i not in used:
                    nxt = (edge_i, b, kb)
                    break
            if nxt is None:
                break
            used.add(nxt[0])
            loop.append(nxt[1])
            cur_k = nxt[2]
        loops.append(loop)

    loops.sort(key=len, reverse=True)
    if not loops or len(loops[0]) < 24:
        raise RuntimeError('Failed to extract valid closed contour! Check --bg-tol or input image.')
    main_loop = np.array(loops[0], dtype=np.float64)

    # Resample uniformly by arc length to 360 points
    diffs = np.diff(np.vstack([main_loop, main_loop[0]]), axis=0)
    seg_lens = np.hypot(diffs[:, 0], diffs[:, 1])
    cum = np.concatenate([[0.0], np.cumsum(seg_lens)])
    total_len = cum[-1]
    n_pts = 360
    target_s = np.linspace(0, total_len, n_pts, endpoint=False)
    pts = np.zeros((n_pts, 2), dtype=np.float64)
    for k, s in enumerate(target_s):
        idx = min(int(np.searchsorted(cum, s, side='right')) - 1, len(main_loop) - 1)
        t = (s - cum[idx]) / max(seg_lens[idx], 1e-8)
        p0 = main_loop[idx]
        p1 = main_loop[(idx + 1) % len(main_loop)]
        pts[k] = p0 + t * (p1 - p0)

    # 6 gentle Laplacian passes remove pixel stair-stepping while preserving crisp scallops/ears
    for _ in range(6):
        pts = pts * 0.65 + 0.175 * (np.roll(pts, 1, axis=0) + np.roll(pts, -1, axis=0))

    uvs = np.stack([pts[:, 0] / S, 1.0 - pts[:, 1] / S], axis=-1)
    area = 0.5 * np.sum(uvs[:, 0] * np.roll(uvs[:, 1], -1) - np.roll(uvs[:, 0], -1) * uvs[:, 1])
    if area < 0:
        uvs = uvs[::-1]
        pts = pts[::-1]

    fg_pct = float(np.mean(alpha_f > 0.5) * 100.0)
    print(f'  Die-cut foreground coverage: {fg_pct:.1f}%, contour points: {len(uvs)}')
    return dilated, alpha_f, uvs, pts


def build_qa_sheet(
    albedo_u8: np.ndarray,
    normal_rgb: np.ndarray,
    height_f: np.ndarray | None,
    gold_f: np.ndarray | None,
    alpha_f: np.ndarray | None,
    contour_pts_512: np.ndarray | None,
    out_path: str
):
    """Build a crisp 2x2 visual inspection contact sheet."""
    tw, th = 512, 384
    panel1 = Image.fromarray(albedo_u8).resize((tw, th), Image.Resampling.LANCZOS)
    if contour_pts_512 is not None:
        d1 = ImageDraw.Draw(panel1)
        poly = [(float(x * tw / 512.0), float(y * th / 512.0)) for x, y in contour_pts_512]
        poly.append(poly[0])
        d1.line(poly, fill=(255, 45, 45), width=3)

    panel2 = Image.fromarray(np.clip(normal_rgb * 255, 0, 255).astype(np.uint8)).resize((tw, th), Image.Resampling.LANCZOS)

    if gold_f is not None:
        # Highlight extracted metallic gold mask in bright amber over darkened albedo
        dark_a = (albedo_u8.astype(np.float32) * 0.30)
        overlay = dark_a.copy()
        overlay[:, :, 0] = np.clip(dark_a[:, :, 0] + gold_f * 255.0, 0, 255)
        overlay[:, :, 1] = np.clip(dark_a[:, :, 1] + gold_f * 205.0, 0, 255)
        overlay[:, :, 2] = np.clip(dark_a[:, :, 2] + gold_f * 50.0, 0, 255)
        panel3 = Image.fromarray(overlay.astype(np.uint8)).resize((tw, th), Image.Resampling.LANCZOS)
    elif height_f is not None:
        panel3 = Image.fromarray(np.clip(height_f * 255, 0, 255).astype(np.uint8), mode='L').convert('RGB').resize((tw, th), Image.Resampling.LANCZOS)
    else:
        panel3 = panel1.copy()

    if alpha_f is not None:
        # Simulated warm terrazzo floor preview to verify ZERO white halo around cutout!
        bg = np.full_like(albedo_u8, [188, 181, 170], dtype=np.float32)
        comp = albedo_u8.astype(np.float32) * alpha_f[:, :, None] + bg * (1.0 - alpha_f[:, :, None])
        panel4 = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8)).resize((tw, th), Image.Resampling.LANCZOS)
    else:
        # 2.5x zoomed bottom-right corner border crop to inspect trim cleanliness
        h, w, _ = albedo_u8.shape
        cw, ch = w // 3, h // 3
        corner = Image.fromarray(albedo_u8[h - ch:, w - cw:])
        panel4 = corner.resize((tw, th), Image.Resampling.LANCZOS)

    sheet = Image.new('RGB', (tw * 2, th * 2), (24, 24, 24))
    sheet.paste(panel1, (0, 0))
    sheet.paste(panel2, (tw, 0))
    sheet.paste(panel3, (0, th))
    sheet.paste(panel4, (tw, th))
    draw = ImageDraw.Draw(sheet)
    labels = [
        (8, 8, '1. ALBEDO' + (' + CONTOUR' if contour_pts_512 is not None else '')),
        (tw + 8, 8, '2. MACRO NORMAL'),
        (8, th + 8, '3. GOLD MASK OVERLAY' if gold_f is not None else ('3. CARVED HEIGHT' if height_f is not None else '3. ALBEDO')),
        (tw + 8, th + 8, '4. STONE CUTOUT CHECK' if alpha_f is not None else '4. CORNER BORDER ZOOM')
    ]
    for lx, ly, text in labels:
        draw.rectangle([lx - 3, ly - 2, lx + len(text) * 7 + 8, ly + 14], fill=(15, 15, 18))
        draw.text((lx + 2, ly), text, fill=(245, 245, 245))

    sheet.save(out_path, quality=92)
    print(f'  Saved 2x2 visual QA sheet: {out_path}')


def parse_size(size_str: str, shape: str, src_size: tuple[int, int]) -> tuple[int, int]:
    if size_str == 'auto':
        if shape == 'diecut':
            return (1024, 1024)
        w, h = src_size
        if w >= h:
            return (1536, max(512, int(round(1536 * h / w / 16) * 16)))
        return (max(512, int(round(1536 * w / h / 16) * 16)), 1536)
    parts = size_str.lower().split('x')
    return (int(parts[0]), int(parts[1]))


def main():
    ap = argparse.ArgumentParser(description='Cozy Clean House PBR Rug Asset Processor')
    ap.add_argument('input', help='Path to raw rug image (.jpg/.png/.webp)')
    ap.add_argument('--id', required=True, help='Unique rug ID slug (e.g. monet_lily, corgi_butt)')
    ap.add_argument('--preset', required=True, choices=['tufted', 'velvet', 'persian'], help='Material pipeline preset')
    ap.add_argument('--shape', default='rect', choices=['rect', 'diecut'], help='Rectangular or irregular die-cut rug')
    ap.add_argument('--gold-mask', action='store_true', help='Extract metallic gold thread mask (<id>_gold.webp)')
    ap.add_argument('--crop-border', default='auto', help='Auto margin trim ("auto") or fixed px int (e.g. "0", "8")')
    ap.add_argument('--size', default='auto', help='Output texture size WxH or "auto" (1536x1024 rect / 1024x1024 diecut)')
    ap.add_argument('--bg-tol', type=float, default=36.0, help='Flood-fill RGB color tolerance for diecut background')
    ap.add_argument('--erode', type=int, default=2, help='Halo erosion radius in px for diecut alpha')
    ap.add_argument('--no-shadow-strip', action='store_true', help='Disable neutral studio floor shadow absorption for diecut')
    ap.add_argument('--out-dir', default='public/assets/textures/rugs', help='Output directory for WebP/JSON assets')
    ap.add_argument('--preview', default=None, help='Path for 2x2 QA contact sheet (default: /tmp/<id>_qa.jpg)')
    args = ap.parse_args()

    if not os.path.exists(args.input):
        sys.exit(f'Input file not found: {args.input}')

    os.makedirs(args.out_dir, exist_ok=True)
    img = Image.open(args.input).convert('RGB')
    print(f'[{args.id}] Loaded {args.input} ({img.size[0]}x{img.size[1]}), preset={args.preset}, shape={args.shape}')

    # 1. Border trimming
    if args.shape == 'rect':
        if args.crop_border == 'auto':
            img, trimmed = auto_trim_margins(img)
            if any(trimmed):
                print(f'  Auto-trimmed studio margins (L,T,R,B) = {trimmed} -> {img.size[0]}x{img.size[1]}')
        else:
            px = int(args.crop_border)
            if px > 0:
                w, h = img.size
                img = img.crop((px, px, w - px, h - px))
                print(f'  Fixed border crop {px}px -> {img.size[0]}x{img.size[1]}')

    # 2. Target resolution resize
    out_w, out_h = parse_size(args.size, args.shape, img.size)
    img = img.resize((out_w, out_h), Image.Resampling.LANCZOS)
    rgb_u8 = np.asarray(img, dtype=np.uint8)

    # 3. Die-cut cutout + edge color bleed + closed 3D binding contour
    alpha_f = None
    contour_uvs = None
    contour_pts = None
    if args.shape == 'diecut':
        rgb_u8, alpha_f, contour_uvs, contour_pts = extract_diecut_mask_and_contour(
            rgb_u8,
            bg_tol=args.bg_tol,
            erode_px=args.erode,
            strip_neutral_shadow=not args.no_shadow_strip
        )

    rgb_f = rgb_u8.astype(np.float32) / 255.0

    # 4. Macro normal & height maps
    normal_rgb, height_f = build_macro_maps(rgb_f, args.preset, alpha_f=alpha_f)

    # 5. Optional gold metallic mask
    gold_f = None
    if args.gold_mask:
        gold_f = extract_gold_mask(rgb_f)
        gold_pct = float(np.mean(gold_f > 0.35) * 100.0)
        print(f'  Metallic gold thread coverage: {gold_pct:.1f}%')

    # 6. Write production assets
    base = os.path.join(args.out_dir, args.id)
    Image.fromarray(rgb_u8).save(f'{base}_albedo.webp', quality=92)
    Image.fromarray(np.clip(normal_rgb * 255, 0, 255).astype(np.uint8)).save(f'{base}_normal.webp', quality=90)
    generated = [f'{args.id}_albedo.webp', f'{args.id}_normal.webp']

    if height_f is not None:
        Image.fromarray(np.clip(height_f * 255, 0, 255).astype(np.uint8), mode='L').save(f'{base}_height.webp', quality=90)
        generated.append(f'{args.id}_height.webp')

    if alpha_f is not None:
        alpha_u8 = np.clip(alpha_f * 255, 0, 255).astype(np.uint8)
        Image.fromarray(alpha_u8, mode='L').save(f'{base}_alpha.webp', quality=92)
        generated.append(f'{args.id}_alpha.webp')
        # Also save a crisp cropped transparent RGBA thumbnail for sidebar UI (no color-bleed backdrop!)
        ys, xs = np.nonzero(alpha_u8 > 25)
        if len(ys) > 0:
            y0, y1 = int(ys.min()), int(ys.max())
            x0, x1 = int(xs.min()), int(xs.max())
            pad = int(max(x1 - x0, y1 - y0) * 0.05)
            x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
            x1, y1 = min(rgb_u8.shape[1], x1 + pad), min(rgb_u8.shape[0], y1 + pad)
            rgba_crop = Image.merge('RGBA', (*Image.fromarray(rgb_u8).split(), Image.fromarray(alpha_u8, mode='L'))).crop((x0, y0, x1, y1))
            rgba_crop.thumbnail((160, 160), Image.Resampling.LANCZOS)
            thumb = Image.new('RGBA', (160, 160), (0, 0, 0, 0))
            thumb.paste(rgba_crop, ((160 - rgba_crop.width) // 2, (160 - rgba_crop.height) // 2), rgba_crop)
            thumb.save(f'{base}_thumb.webp', quality=90)
            generated.append(f'{args.id}_thumb.webp')

    if contour_uvs is not None:
        with open(f'{base}_contour.json', 'w') as f:
            json.dump([[round(float(u), 4), round(float(v), 4)] for u, v in contour_uvs], f, separators=(',', ':'))
        generated.append(f'{args.id}_contour.json')

    if gold_f is not None:
        Image.fromarray(np.clip(gold_f * 255, 0, 255).astype(np.uint8), mode='L').save(f'{base}_gold.webp', quality=90)
        generated.append(f'{args.id}_gold.webp')

    print('  Wrote:', ', '.join(generated))

    # 7. Save 2x2 QA preview
    qa_path = args.preview or f'/tmp/{args.id}_qa.jpg'
    build_qa_sheet(rgb_u8, normal_rgb, height_f, gold_f, alpha_f, contour_pts, qa_path)

    # 8. Print ready-to-paste catalog snippet
    world_size = '[3.9, 3.9]' if args.shape == 'diecut' else (
        f'[4.5, {round(4.5 * out_h / out_w, 2)}]'
    )
    print('\n--- Ready-to-paste entry for public/games/rug-spa/rug-catalog.js ---')
    print(f"""  {{
    id: '{args.id}',
    name: '<中文全称>',
    short: '<4-5字简称>',
    preset: '{args.preset}',
    shape: '{args.shape}',
    size: {world_size},{chr(10) + '    hasHeight: true,' if height_f is not None else ''}{chr(10) + '    hasGoldMask: true,' if gold_f is not None else ''}{chr(10) + '    hasFringe: true,' if args.preset == 'persian' and args.shape == 'rect' else ''}
    desc: '<材质与图案描述>'
  }},""")


if __name__ == '__main__':
    main()
