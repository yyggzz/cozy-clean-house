---
name: rug-asset-pipeline
description: End-to-end photorealistic 3D rug creation pipeline for Cozy Clean House (Rug Spa 3D). Covers Nano Banana top-down prompt recipes for all 3 PBR material pipelines (tufted wool, silk velvet + metallic gold, hand-knotted Persian weave), automated PBR map + die-cut 3D contour extraction via scripts/process_rug.py, visual QA checks, and zero-overfitting registration in rug-catalog.js. Activate whenever adding, generating, or refining rugs in Cozy Clean House.
---

# Cozy Clean House — 3D PBR Rug Asset Pipeline

Use this skill whenever designing, generating, processing, or registering a new rug for **《解压清洁屋》 (`yyggzz/cozy-clean-house`) — Rug Spa 3D**.

The engine already ships with **3 reusable physical material shaders** (`RUG_VERT`/`RUG_FRAG`), a **multi-part 3D swept undercut overlock binding collar** (`BINDING_VERT`/`BINDING_FRAG`), a **recessed dark woven canvas backing plate**, and **real photographed Persian cotton fringes**. Adding a new rug requires **zero shader edits** and **zero per-rug parameter hand-tuning**.

---

## 1. Choose the Material Preset & Archetype

All shared physical constants live in `public/games/rug-spa/rug-catalog.js` (`MATERIAL_PRESETS`):

| Preset | `matType` | Best For | Default 3D Edge | Optional Flags |
| :--- | :---: | :--- | :--- | :--- |
| `tufted` | `0` | Hand-tufted sculpted wool rugs (cute illustrations, pop art, painterly florals, die-cut characters) | Chunky 3-ply merino whipstitch collar (auto color-matched to border) | `--shape diecut` (`alpha` + `contour.json`), `hasHeight: true` |
| `velvet` | `1` | Luxury silk velvet rugs (Art Deco, celestial, botanical, jewel-tone) | Sleek fine-serged satin cord piping | `--gold-mask` (`hasGoldMask: true`), optional `overrides: { sheenColorHex }` matched to velvet hue |
| `persian` | `2` | Hand-knotted traditional Persian / Oriental / Kilim woven rugs | Slim overcast wool selvedge + slim fringe heading | `hasFringe: true` (attaches real photographed cotton fringes on left/right ends) |

> **Physical scale invariance:** `detailRepeat` is computed automatically from `size: [width, depth]` × `preset.detailDensity` (`1 world unit ≈ 53 cm`), and `edgeLookAt` is auto-derived from the rug bounds or die-cut contour. Never hardcode per-rug shader constants.

---

## 2. Step 1 — Generate Source Art with `generate_image` (Nano Banana)

Always match the aspect ratio and framing strictly to the rug archetype so `scripts/process_rug.py` produces spotless maps on the first pass.

### A. Rectangular Sculpted Tufted Wool (`preset: 'tufted'`, `shape: 'rect'`, AspectRatio `'3:2'`)
Prompt template:
> Ultra-high-resolution orthographic 90-degree straight top-down flat-lay studio photograph of a luxury hand-tufted wool rug, filling 100% of the frame edge-to-edge with zero floor visible, zero borders, zero margins, and zero fringes. Design: **[SUBJECT & COLOR PALETTE]**. Thick plush cut-pile merino wool texture with crisp hand-sheared sculpted V-grooves carved between color blocks, rich individual wool yarn tuft grain, soft diffused even top-down studio lighting with zero vignette and zero perspective distortion, 8k textile macro photography.

### B. Irregular Die-Cut Tufted Rug (`preset: 'tufted'`, `shape: 'diecut'`, AspectRatio `'1:1'`)
Prompt template:
> Ultra-high-resolution orthographic 90-degree straight top-down flat-lay studio photograph of a cute die-cut irregular shaped hand-tufted wool rug of **[SUBJECT]**, centered with a generous 14% clean margin on all four sides, isolated on a completely flat, uniform, shadowless pure `#FFFFFF` white studio backdrop with zero cast shadow on the floor. Thick plush sculpted cut-pile wool texture with crisp carved relief grooves and a neat, continuous colored wool border (NOT pure white) around the entire outer silhouette so it separates cleanly from the white background. Soft even top-down lighting, 8k macro textile detail.

*Critical die-cut rule:* Always include a distinct colored outer border (caramel, sage, warm cream, terracotta, navy, etc.) rather than pure `#FFFFFF` white on the silhouette edge, so border flood-fill never eats into the rug.

### C. Silk Velvet + Metallic Gold (`preset: 'velvet'`, `shape: 'rect'`, AspectRatio `'3:2'`)
Prompt template:
> Ultra-high-resolution orthographic 90-degree straight top-down flat-lay studio photograph of an opulent luxury silk velvet rug filling 100% of the frame edge-to-edge with zero floor visible, zero white border, zero margins, and zero fringes. Deep rich **[JEWEL COLOR: e.g. emerald green / burgundy wine / midnight indigo]** brushed silk velvet base inlaid with crisp luminous antique metallic gold-thread **[MOTIF/PATTERN]** linework. Fine directional silk velvet micro-pile texture, subtle luminous sheen, soft uniform top-down studio lighting with zero vignette and zero perspective distortion, 8k textile photography.

### D. Hand-Knotted Persian Weave (`preset: 'persian'`, `shape: 'rect'`, AspectRatio `'3:2'`)
Prompt template:
> Ultra-high-resolution orthographic 90-degree straight top-down flat-lay studio photograph of an authentic fine hand-knotted Persian wool carpet filling 100% of the frame edge-to-edge with zero floor visible, zero fringes (fringes are added in 3D separately), and zero margins. Intricate symmetrical **[MEDALLION / FLORAL / GEOMETRIC]** traditional Persian weave in **[COLOR PALETTE]** with crisp ornamental border frames, visible fine woven knot grid texture, soft even diffused top-down lighting, zero vignette, 8k archival textile photography.

---

## 3. Step 2 — Process into PBR Maps with `scripts/process_rug.py`

Run the repo's automated pipeline script from the repository root (`/home/antigravity/yyggzz/cozy-clean-house`):

```bash
# Rectangular tufted rug (generates albedo, normal, height)
python3 scripts/process_rug.py <raw_image_path> \
  --id <rug_id> --preset tufted --shape rect

# Irregular die-cut tufted rug (generates albedo, normal, height, alpha, contour.json)
python3 scripts/process_rug.py <raw_image_path> \
  --id <rug_id> --preset tufted --shape diecut

# Silk velvet rug with metallic gold thread mask (generates albedo, normal, gold)
python3 scripts/process_rug.py <raw_image_path> \
  --id <rug_id> --preset velvet --shape rect --gold-mask

# Hand-knotted Persian rug (generates albedo, normal)
python3 scripts/process_rug.py <raw_image_path> \
  --id <rug_id> --preset persian --shape rect
```

### Mandatory Visual QA Inspection
Immediately inspect `/tmp/<rug_id>_qa.jpg` using `view_file` before committing:
1. **Panel 1 (Albedo + Contour)**: For `rect`, verify zero white/black studio margins remain. For `diecut`, verify the red contour line hugs the entire outer silhouette tightly with zero stray islands or missing lobes.
2. **Panel 2 (Macro Normal)**: Verify clean, natural relief without blocky noise.
3. **Panel 3 (Carved Height / Gold Overlay)**: For `tufted`, verify color boundaries have gentle carved grooves. For `--gold-mask`, verify bright amber highlights ONLY the gold metallic threads and not the velvet background.
4. **Panel 4 (Stone Cutout Check / Corner Zoom)**: For `diecut`, verify **ZERO white studio halo** against the simulated terrazzo gray stone; if any halo remains, re-run with `--bg-tol 44 --erode 3` (or `--no-shadow-strip` if a pale gray carpet edge was over-trimmed).

---

## 4. Step 3 — Register in `public/games/rug-spa/rug-catalog.js`

Append the concise entry printed by `scripts/process_rug.py` to `RUG_ENTRIES` in `public/games/rug-spa/rug-catalog.js`:

```js
  {
    id: '<rug_id>',
    name: '<中文全称>',
    short: '<4-5字简称>',
    preset: 'tufted', // 'tufted' | 'velvet' | 'persian'
    shape: 'rect',    // 'rect' | 'diecut'
    size: [4.5, 3.0], // [3.9, 3.9] for square diecut
    hasHeight: true,  // true for tufted & all diecut rugs
    // hasGoldMask: true, // for velvet with metallic gold
    // hasFringe: true,   // for persian with cotton fringes
    // overrides: { sheenColorHex: 0x7af5c4 }, // optional velvet sheen tint matched to colorway
    desc: '<简短材质与工艺描述>'
  }
```

---

## 5. Step 4 — Validate & Deploy

1. Validate ES module syntax on both `rug-catalog.js` and `index.html`:
   ```bash
   node --input-type=module --check < public/games/rug-spa/rug-catalog.js
   python3 -c "import re, subprocess; m=re.search(r'<script type=\"module\">(.*?)</script>', open('public/games/rug-spa/index.html').read(), re.S); p=subprocess.run(['node','--input-type=module','--check'], input=m.group(1), text=True, capture_output=True); assert p.returncode==0, p.stderr; print('OK')"
   ```
2. Check asset sizes (`ls -lh public/assets/textures/rugs/<rug_id>_*`) — each `.webp` should stay compact (~150–450 KB) and `contour.json` ~5–6 KB.
3. Commit `public/games/rug-spa/rug-catalog.js` and `public/assets/textures/rugs/<rug_id>_*`, then push to `origin main` (auto-deploys to Cloudflare Workers in ~25s).

---

## 6. Hard-Won Craft Guardrails (Never Regress)

- **No Shell Texturing on `tufted`, `velvet`, or `persian`**: Multi-layer GPU Shell Texturing looks like spiky grass/sea-urchins on cut-pile wool, silk velvet, and flat Persian weaves. Only ever consider Shell Texturing if creating a dedicated 4th `shag` (long shaggy fur) pipeline.
- **No 50/50 Cross-Fade on Micro-Detail Maps**: Always preserve native `1024×1024` detail maps with `THREE.MirroredRepeatWrapping` and symmetric Sobel padding; cross-fade blending creates permanent blurry double-exposure.
- **True 3D Multi-Part Edges Only**: Never expose raw fragment-discarded alpha edges or stretched vertical displaced walls. Every rug (rectangular and die-cut) must be wrapped by the 3D undercut swept binding collar + recessed dark canvas backing.
- **Zero External CDN Dependencies**: Keep Three.js and all textures local inside `public/` for reliable global Cloudflare Workers delivery.
