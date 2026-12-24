#!/usr/bin/env python3
"""
Photorealistic 3D Solid Debris PBR Processor for Cozy Clean House (Pure NumPy + Pillow).
Processes Nano Banana macro photography sheets into zero-halo RGBA WebP atlases
and crisp multi-scale tangent-space Normal Maps under public/assets/textures/debris/.
"""
import os
import numpy as np
from PIL import Image, ImageFilter

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/03419d5e-5978-4896-8e5e-91890d595ff1"
OUT_DIR = "/home/antigravity/yyggzz/cozy-clean-house/public/assets/textures/debris"


def blur_f32(arr2d, radius):
    im = Image.fromarray(np.clip(arr2d * 255.0, 0, 255).astype(np.uint8), "L")
    im = im.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.array(im, dtype=np.float32) / 255.0


def blur_rgb_f32(arr3d, radius):
    im = Image.fromarray(np.clip(arr3d * 255.0, 0, 255).astype(np.uint8), "RGB")
    im = im.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.array(im, dtype=np.float32) / 255.0


def erode_mask(mask_bool, size=3):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), "L")
    im = im.filter(ImageFilter.MinFilter(size=size))
    return np.array(im) > 127


def dilate_mask(mask_bool, size=3):
    im = Image.fromarray((mask_bool.astype(np.uint8) * 255), "L")
    im = im.filter(ImageFilter.MaxFilter(size=size))
    return np.array(im) > 127


def make_normal_map(rgb_f, strength=3.0, fine_weight=0.55):
    """Multi-scale tangent-space normal map from grayscale micro-relief."""
    lum = 0.299 * rgb_f[..., 0] + 0.587 * rgb_f[..., 1] + 0.114 * rgb_f[..., 2]
    h_fine = lum - blur_f32(lum, 1.0)
    h_med = blur_f32(lum, 1.2) - blur_f32(lum, 4.5)
    height = h_fine * fine_weight + h_med * (1.0 - fine_weight) + lum * 0.28

    gy, gx = np.gradient(height)
    nx = -gx * strength
    ny = gy * strength
    nz = np.ones_like(nx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    out = np.stack([
        (nx / norm * 0.5 + 0.5),
        (ny / norm * 0.5 + 0.5),
        (nz / norm * 0.5 + 0.5),
    ], axis=-1)
    return np.clip(out * 255.0, 0, 255).astype(np.uint8)


def extract_opaque_quadrant(q_rgb, sat_boost=1.06, shadow_cut=0.16):
    """
    Extract crisp opaque botanical/wood/crumb item from white studio background,
    eliminating faint lightbox drop shadows AND decontaminating anti-aliased edges
    so zero white halo ever appears on dark velvet or Persian rugs!
    """
    f = q_rgb.astype(np.float32) / 255.0
    lum = 0.299 * f[..., 0] + 0.587 * f[..., 1] + 0.114 * f[..., 2]
    sat = np.max(f, axis=-1) - np.min(f, axis=-1)

    # Subtle grey drop shadows on white lightbox are neutral (very low saturation) & moderately bright;
    # real dried leaves, bark twigs, pine needles & toasted crumbs have warm chroma (sat) OR deep darkness!
    is_grey_shadow = (lum > 0.52) & (sat < 0.095)
    bg_score = (1.0 - lum) * 0.72 + sat * 2.25
    solid = (bg_score > shadow_cut) & (~is_grey_shadow)

    # Clean tiny isolated noise specks via morphological opening, then trim 1px outer fringe
    solid = dilate_mask(erode_mask(solid, size=3), size=3)
    solid_tight = erode_mask(solid, size=3)

    # Crisp 0.8px anti-aliased alpha edge
    alpha = blur_f32(solid_tight.astype(np.float32), radius=0.75)
    alpha = np.clip((alpha - 0.18) / 0.65, 0.0, 1.0)

    # Bleed pure interior subject RGB cleanly across the thin AA border to guarantee ZERO white outline!
    inner = erode_mask(solid_tight, size=5)
    decontam = f.copy()
    if inner.any():
        inner_f = inner.astype(np.float32)[..., None]
        num = blur_rgb_f32(f * inner_f, radius=4.5)
        den = np.maximum(blur_f32(inner.astype(np.float32), radius=4.5)[..., None], 1e-4)
        bled = np.clip(num / den, 0.0, 1.0)
        edge_band = (alpha > 0.005) & (~inner)
        decontam[edge_band] = bled[edge_band]

    if sat_boost != 1.0:
        l_d = (0.299 * decontam[..., 0] + 0.587 * decontam[..., 1] + 0.114 * decontam[..., 2])[..., None]
        decontam = np.clip(l_d + (decontam - l_d) * sat_boost, 0.0, 1.0)

    rgba = np.concatenate([
        np.clip(decontam * 255.0, 0, 255).astype(np.uint8),
        np.clip(alpha * 255.0, 0, 255).astype(np.uint8)[..., None]
    ], axis=-1)
    return rgba, decontam


def extract_wispy_fur_quadrant(q_rgb):
    """
    Delicate soft-alpha white-matte extraction for wispy ginger/cream pet fur tuft!
    Recovers true un-premultiplied hair strand color so fine hairs glow softly with zero white halo.
    """
    f = q_rgb.astype(np.float32) / 255.0
    lum = 0.299 * f[..., 0] + 0.587 * f[..., 1] + 0.114 * f[..., 2]
    sat = np.max(f, axis=-1) - np.min(f, axis=-1)

    darkness = np.clip(0.972 - lum, 0.0, 1.0)
    raw_a = np.clip(darkness * 3.0 + sat * 2.8 - 0.07, 0.0, 1.0)
    H, W = raw_a.shape
    yy, xx = np.mgrid[0:H, 0:W]
    rad = np.sqrt(((xx - W * 0.5) / (W * 0.45)) ** 2 + ((yy - H * 0.5) / (H * 0.45)) ** 2)
    vign = np.clip(1.0 - np.maximum(0.0, rad - 0.72) / 0.28, 0.0, 1.0)
    alpha = np.clip(raw_a * vign, 0.0, 0.92)

    a_safe = np.maximum(alpha[..., None], 0.18)
    hair_rgb = np.clip((f - (1.0 - alpha[..., None])) / a_safe, 0.0, 1.0)
    hair_rgb = np.clip(hair_rgb * 0.94 + np.array([0.05, 0.035, 0.018]), 0.0, 1.0)

    rgba = np.concatenate([
        np.clip(hair_rgb * 255.0, 0, 255).astype(np.uint8),
        np.clip(alpha * 255.0, 0, 255).astype(np.uint8)[..., None]
    ], axis=-1)
    return rgba, hair_rgb


def process_2x2_atlas(src_path, out_prefix, quadrant_modes, size=1024, normal_strength=3.4):
    img = Image.open(src_path).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    arr = np.array(img)
    half = size // 2

    out_rgba = np.zeros((size, size, 4), dtype=np.uint8)
    out_norm = np.zeros((size, size, 3), dtype=np.uint8)
    out_norm[..., 0] = 128
    out_norm[..., 1] = 128
    out_norm[..., 2] = 255

    coords = [(0, 0), (0, half), (half, 0), (half, half)]
    for (r0, c0), mode in zip(coords, quadrant_modes):
        q = arr[r0:r0 + half, c0:c0 + half]
        if mode == "fur":
            q_rgba, q_rgb_f = extract_wispy_fur_quadrant(q)
            q_n = make_normal_map(q_rgb_f, strength=1.8, fine_weight=0.7)
        elif mode == "crumb":
            q_rgba, q_rgb_f = extract_opaque_quadrant(q, sat_boost=1.08, shadow_cut=0.18)
            q_n = make_normal_map(q_rgb_f, strength=4.2, fine_weight=0.6)
        elif mode == "twig":
            q_rgba, q_rgb_f = extract_opaque_quadrant(q, sat_boost=1.06, shadow_cut=0.18)
            q_n = make_normal_map(q_rgb_f, strength=4.6, fine_weight=0.65)
        else:  # leaf
            q_rgba, q_rgb_f = extract_opaque_quadrant(q, sat_boost=1.06, shadow_cut=0.17)
            q_n = make_normal_map(q_rgb_f, strength=normal_strength, fine_weight=0.58)
        out_rgba[r0:r0 + half, c0:c0 + half] = q_rgba
        out_norm[r0:r0 + half, c0:c0 + half] = q_n

    alb_path = os.path.join(OUT_DIR, f"{out_prefix}_albedo.webp")
    nrm_path = os.path.join(OUT_DIR, f"{out_prefix}_normal.webp")
    Image.fromarray(out_rgba, "RGBA").save(alb_path, "WEBP", quality=92, method=6)
    Image.fromarray(out_norm, "RGB").save(nrm_path, "WEBP", quality=90, method=6)
    print(f"Saved {alb_path} ({os.path.getsize(alb_path)/1024:.1f} KB) & {nrm_path} ({os.path.getsize(nrm_path)/1024:.1f} KB)")


def process_soil_pbr(src_path, size=512):
    img = Image.open(src_path).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    f = np.array(img).astype(np.float32) / 255.0
    f = np.clip((f - 0.5) * 1.12 + 0.5, 0.0, 1.0)
    norm = make_normal_map(f, strength=5.5, fine_weight=0.62)

    alb_path = os.path.join(OUT_DIR, "soil_albedo.webp")
    nrm_path = os.path.join(OUT_DIR, "soil_normal.webp")
    Image.fromarray((f * 255).astype(np.uint8), "RGB").save(alb_path, "WEBP", quality=90, method=6)
    Image.fromarray(norm, "RGB").save(nrm_path, "WEBP", quality=90, method=6)
    print(f"Saved {alb_path} ({os.path.getsize(alb_path)/1024:.1f} KB) & {nrm_path} ({os.path.getsize(nrm_path)/1024:.1f} KB)")


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    process_2x2_atlas(
        os.path.join(ART_DIR, "debris_leaves_atlas_1798151843784.jpg"),
        "leaves_atlas",
        ["leaf", "leaf", "leaf", "leaf"],
        size=1024,
        normal_strength=3.4,
    )
    process_2x2_atlas(
        os.path.join(ART_DIR, "debris_twigs_fuzz_atlas_1798151845886.jpg"),
        "extras_atlas",
        ["twig", "twig", "fur", "crumb"],
        size=1024,
        normal_strength=4.2,
    )
    process_soil_pbr(
        os.path.join(ART_DIR, "debris_soil_clod_pbr_1798151847786.jpg"),
        size=512,
    )
