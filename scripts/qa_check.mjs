#!/usr/bin/env node
/**
 * Automated Quality Gate for Cozy Clean House — Rug Spa 3D
 *
 * Zero external dependencies. Runs in <1 second:
 *   1. ES Module syntax validation across all Rug Spa JS files
 *   2. Static relative asset & module link integrity check
 *   3. Rug catalog, stage preset & texture file validation
 *   4. Wash physics regression simulation (dirty -> vacuum -> foam -> scrub -> rinse -> squeegee -> dryer)
 *
 * Usage:
 *   node scripts/qa_check.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const RUG_SPA_DIR = path.join(ROOT, 'public', 'games', 'rug-spa');

const failures = [];
let checksPassed = 0;

function pass(msg) {
  checksPassed++;
  console.log(`  ✓ ${msg}`);
}

function fail(msg) {
  failures.push(msg);
  console.error(`  ✗ ${msg}`);
}

function walkFiles(dir, extFilter) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, extFilter));
    } else if (!extFilter || extFilter(full)) {
      out.push(full);
    }
  }
  return out;
}

// =========================================================
// 1. STRICT ES MODULE SYNTAX & NAMED-IMPORT VALIDATION
// =========================================================
console.log('\n[1/4] Checking strict ES Module syntax & named imports...');
const jsFiles = walkFiles(RUG_SPA_DIR, f => f.endsWith('.js') || f.endsWith('.mjs')).sort();
const fileSourceMap = new Map();
const exportMap = new Map();

for (const file of jsFiles) {
  const src = fs.readFileSync(file, 'utf8');
  fileSourceMap.set(file, src);
  try {
    execFileSync(process.execPath, ['--input-type=module', '--check'], { input: src, stdio: ['pipe', 'pipe', 'pipe'] });
    pass(path.relative(ROOT, file));
  } catch (err) {
    fail(`ESM syntax error in ${path.relative(ROOT, file)}: ${err.stderr?.toString().trim() || err.message}`);
  }
  const exportsSet = new Set();
  for (const m of src.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)) {
    exportsSet.add(m[1]);
  }
  for (const m of src.matchAll(/\bexport\s*\{([^}]+)\}/g)) {
    for (const part of m[1].split(',')) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const alias = cleaned.split(/\s+as\s+/).pop().trim();
      if (alias) exportsSet.add(alias);
    }
  }
  exportMap.set(file, exportsSet);
}

let importLinkErrors = 0;
const namedImportRe = /import\s*\{([^}]+)\}\s*from\s*['"`]((?:\.\/|\.\.\/)+[^'"`?]+)(?:\?[^'"`]*)?['"`]/g;
for (const [file, src] of fileSourceMap.entries()) {
  const dir = path.dirname(file);
  for (const m of src.matchAll(namedImportRe)) {
    const target = path.resolve(dir, m[2]);
    if (!exportMap.has(target)) continue; // vendor or non-local module
    const targetExports = exportMap.get(target);
    for (const part of m[1].split(',')) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const origName = cleaned.split(/\s+as\s+/)[0].trim();
      if (origName && !targetExports.has(origName)) {
        importLinkErrors++;
        fail(`Missing named export "${origName}" in ${path.relative(ROOT, target)} (imported by ${path.relative(ROOT, file)})`);
      }
    }
  }
}
if (importLinkErrors === 0) {
  pass('All local ES Module named imports match actual target exports');
}

// =========================================================
// 2. STATIC RELATIVE ASSET & SCRIPT PATH INTEGRITY
// =========================================================
console.log('\n[2/4] Verifying relative asset & module links...');
const scanFiles = [
  path.join(ROOT, 'public/index.html'),
  path.join(RUG_SPA_DIR, 'index.html'),
  path.join(RUG_SPA_DIR, 'studio.html'),
  path.join(RUG_SPA_DIR, 'styles/rug-spa.css'),
  ...jsFiles
];
const assetRe = /(?:['"`]|url\(\s*['"`]?)((?:\.\/|\.\.\/)+[^'"`\s?#$)]+?\.(?:js|css|webp|png|jpg|jpeg|glb|json|html))(?:\?[^'"`\s)]*)?(?:['"`]|\s*\))/g;
const vendorImportRe = /\bfrom\s*['"`]((?:\.\/|\.\.\/)+[^'"`\s?#$]+?\.js)['"`]/g;
const checkedRefs = new Set();
let missingCount = 0;

for (const vendorFile of [path.join(ROOT, 'public/vendor/GLTFLoader.js')]) {
  const text = fs.readFileSync(vendorFile, 'utf8');
  const dir = path.dirname(vendorFile);
  for (const match of text.matchAll(vendorImportRe)) {
    const rel = match[1];
    const resolved = path.resolve(dir, rel);
    const key = `${path.relative(ROOT, vendorFile)} -> ${rel}`;
    if (checkedRefs.has(key)) continue;
    checkedRefs.add(key);
    if (!fs.existsSync(resolved)) {
      missingCount++;
      fail(`Broken vendor import: ${key} (missing ${path.relative(ROOT, resolved)})`);
    }
  }
}

for (const file of scanFiles) {
  const text = fs.readFileSync(file, 'utf8');
  const dir = path.dirname(file);
  for (const match of text.matchAll(assetRe)) {
    const rel = match[1];
    if (rel.includes('${')) continue; // template literal path checked via catalog below
    const resolved = path.resolve(dir, rel);
    const key = `${path.relative(ROOT, file)} -> ${rel}`;
    if (checkedRefs.has(key)) continue;
    checkedRefs.add(key);
    if (!fs.existsSync(resolved)) {
      missingCount++;
      fail(`Broken reference: ${key} (missing ${path.relative(ROOT, resolved)})`);
    }
  }
}
if (missingCount === 0) {
  pass(`All ${checkedRefs.size} static relative file references resolve cleanly on disk`);
}

// =========================================================
// 3. RUG CATALOG, STAGE PRESETS & TEXTURE SCHEMA VALIDATION
// =========================================================
console.log('\n[3/4] Validating rug catalog & stage presets...');
const mockThree = {
  Color: class Color {
    constructor(hex) { this.hex = hex; }
  },
  DataTexture: class DataTexture {
    constructor(data, width, height) {
      this.image = { data, width, height };
      this.needsUpdate = false;
    }
    dispose() {}
  },
  RGBAFormat: 1023,
  UnsignedByteType: 1009,
  LinearFilter: 1006,
  ClampToEdgeWrapping: 1001,
  NoColorSpace: ''
};

const catalogMod = await import(pathToFileURL(path.join(RUG_SPA_DIR, 'rug-catalog.js')).href);
const presetsMod = await import(pathToFileURL(path.join(RUG_SPA_DIR, 'stage-presets.js')).href);

const {
  MATERIAL_PRESETS,
  DETAIL_SPECS,
  OVERLOCK_SPEC,
  DEFAULT_STAGE_CONFIG,
  RUG_ENTRIES,
  resolveRugCatalog
} = catalogMod;
const { LIGHT_PRESET_KEYS, FLOOR_PRESETS } = presetsMod;

const checkAsset = (label, relPath) => {
  const cleanRel = String(relPath).split('?')[0].split('#')[0];
  const full = path.resolve(RUG_SPA_DIR, cleanRel);
  if (!fs.existsSync(full)) {
    fail(`Missing ${label}: ${relPath}`);
    return false;
  }
  return true;
};

for (const [k, spec] of Object.entries(DETAIL_SPECS)) {
  checkAsset(`detail[${k}].height`, spec.height);
  checkAsset(`detail[${k}].normal`, spec.normal);
}
checkAsset('overlock.albedo', OVERLOCK_SPEC.albedo);
checkAsset('overlock.height', OVERLOCK_SPEC.height);
checkAsset('overlock.normal', OVERLOCK_SPEC.normal);

const resolvedRugs = resolveRugCatalog(mockThree);
if (resolvedRugs.length !== RUG_ENTRIES.length) {
  fail(`Resolved rug count (${resolvedRugs.length}) !== RUG_ENTRIES (${RUG_ENTRIES.length})`);
}

for (const rug of resolvedRugs) {
  const st = { ...DEFAULT_STAGE_CONFIG, ...(rug.stage || {}) };
  if (!MATERIAL_PRESETS[rug.pipeline]) {
    fail(`Rug "${rug.id}" references unknown material preset "${rug.pipeline}"`);
  }
  if (!LIGHT_PRESET_KEYS.includes(st.light)) {
    fail(`Rug "${rug.id}" has invalid stage.light "${st.light}"`);
  }
  if (!FLOOR_PRESETS[st.floor]) {
    fail(`Rug "${rug.id}" has invalid stage.floor "${st.floor}"`);
  }
  if (st.pileLength < 0.4 || st.pileLength > 2.2) {
    fail(`Rug "${rug.id}" pileLength out of bounds: ${st.pileLength}`);
  }
  checkAsset(`rug[${rug.id}].albedo`, rug.albedo);
  if (rug.thumb) checkAsset(`rug[${rug.id}].thumb`, rug.thumb);
  checkAsset(`rug[${rug.id}].normal`, rug.normal);
  if (rug.height) checkAsset(`rug[${rug.id}].height`, rug.height);
  if (rug.alpha) checkAsset(`rug[${rug.id}].alpha`, rug.alpha);
  if (rug.goldMask) checkAsset(`rug[${rug.id}].goldMask`, rug.goldMask);
  if (rug.contour) checkAsset(`rug[${rug.id}].contour`, rug.contour);
}
pass(`Validated ${resolvedRugs.length} catalog rugs, ${LIGHT_PRESET_KEYS.length} light presets & ${Object.keys(FLOOR_PRESETS).length} floor presets`);

// =========================================================
// 4. WASH PHYSICS REGRESSION SUITE
// =========================================================
console.log('\n[4/4] Running wash physics regression simulation...');
const washMod = await import(pathToFileURL(path.join(RUG_SPA_DIR, 'wash-sim-engine.js')).href);
const surf = washMod.createWashSurface(mockThree, 4.5, 3.0, null);

function sweepEntireRug(toolKey, dt = 0.08, passes = 2) {
  let lastRes = null;
  for (let p = 0; p < passes; p++) {
    for (let row = 0; row <= 6; row++) {
      const v = row / 6;
      for (let col = 0; col < 6; col++) {
        const u0 = col / 6;
        const u1 = (col + 1) / 6;
        lastRes = surf.applyTool(u0, v, u1, v, toolKey, 1.0, dt);
      }
    }
  }
  surf.recomputeStats(0, 0);
  return lastRes;
}

// 4a. Dirty preset baseline
surf.applyDirtyPreset(18.5, 0.94, { mud: 1.0, stain: 1.0, grime: 1.0, dust: 1.0 });
surf.recomputeStats(0, 0);
if (surf.state.cleanPct >= 60 || surf.state.mudAvg < 0.05 || surf.state.dustAvg < 0.05) {
  fail(`Dirty preset too weak: cleanPct=${surf.state.cleanPct}, mudAvg=${surf.state.mudAvg.toFixed(3)}, dustAvg=${surf.state.dustAvg.toFixed(3)}`);
} else {
  pass(`Dirty preset populated (clean=${surf.state.cleanPct}%, mud=${(surf.state.mudAvg * 100).toFixed(1)}%, dust=${(surf.state.dustAvg * 100).toFixed(1)}%)`);
}

// 4b. Spot-finder locates a real dirty spot before cleaning
const dirtySpot = surf.findWorstRemainingSpot(null);
if (!dirtySpot || !Number.isFinite(dirtySpot.x) || !Number.isFinite(dirtySpot.z) || !dirtySpot.toolKey) {
  fail(`findWorstRemainingSpot failed on dirty rug: ${JSON.stringify(dirtySpot)}`);
} else {
  pass(`Spot-finder located worst dirty spot (${dirtySpot.kind}, tool=${dirtySpot.toolKey})`);
}

// 4c. Scrubbing dry mud without foam must require foam first
const dryScrubRes = surf.applyTool(0.5, 0.5, 0.55, 0.5, 'scrub', 1.0, 0.05);
if (!dryScrubRes.needsFoam) {
  fail('Expected dry rotary scrub without foam to flag needsFoam=true');
} else {
  pass('Dry rotary scrub correctly enforces foam-first rule (needsFoam=true)');
}

// 4d. Vacuum removes dry dust and immediately lifts cleanliness off 0% even after a partial stroke with debris
surf.recomputeStats(200, 200);
const cleanInitial = surf.state.cleanPct;
const dustBefore = surf.state.dustAvg;
for (let col = 0; col < 6; col++) {
  surf.applyTool(col / 6, 0.5, (col + 1) / 6, 0.5, 'vacuum', 1.0, 0.08);
}
surf.recomputeStats(150, 200);
const cleanAfterPartialVac = surf.state.cleanPct;
if (cleanAfterPartialVac <= cleanInitial) {
  fail(`Partial early vacuum stuck at ${cleanAfterPartialVac}% (initial=${cleanInitial}%)`);
} else {
  pass(`Early vacuum stroke responds immediately (${cleanInitial}% -> ${cleanAfterPartialVac}% at 150/200 debris)`);
}
sweepEntireRug('vacuum', 0.08, 2);
const cleanAfterVac = surf.state.cleanPct;
if (surf.state.dustAvg > dustBefore * 0.25) {
  fail(`Vacuum failed to clear dust: before=${dustBefore.toFixed(3)}, after=${surf.state.dustAvg.toFixed(3)}`);
} else {
  pass(`Vacuum cleared dry dust (${(dustBefore * 100).toFixed(1)}% -> ${(surf.state.dustAvg * 100).toFixed(1)}%, clean ${cleanInitial}% -> ${cleanAfterVac}%)`);
}

// 4e. Foam -> Scrub -> Rinse must NEVER regress cleanPct backward, and Squeegee leaves wrung damp fibers!
sweepEntireRug('foam', 0.09, 2);
const cleanAfterFoam = surf.state.cleanPct;
const hasFoamFlag = surf.state.hasActiveFoam;
sweepEntireRug('scrub', 0.09, 3);
const cleanAfterScrub = surf.state.cleanPct;
sweepEntireRug('rinse', 0.09, 3);
const cleanAfterRinse = surf.state.cleanPct;

if (cleanAfterFoam < cleanAfterVac || !hasFoamFlag) {
  fail(`Foam regressed cleanliness or missed hasActiveFoam: vac=${cleanAfterVac}% -> foam=${cleanAfterFoam}%, hasActiveFoam=${hasFoamFlag}`);
} else if (cleanAfterScrub < cleanAfterFoam || cleanAfterRinse < cleanAfterScrub) {
  fail(`Scrub/rinse regressed cleanliness: foam=${cleanAfterFoam}% -> scrub=${cleanAfterScrub}% -> rinse=${cleanAfterRinse}%`);
} else {
  pass(`Monotonic non-regressing progress verified (vac ${cleanAfterVac}% -> foam ${cleanAfterFoam}% -> scrub ${cleanAfterScrub}% -> rinse ${cleanAfterRinse}%)`);
}

sweepEntireRug('squeegee', 0.09, 2);
const wetAfterSq = surf.state.wetAvg;
const dryAfterSq = surf.state.dryPct;
if (wetAfterSq < 0.35 || wetAfterSq > 0.72 || dryAfterSq >= 85) {
  fail(`Squeegee residual wetness out of target range: wetAvg=${wetAfterSq.toFixed(3)}, dryPct=${dryAfterSq}%`);
} else {
  pass(`Squeegee leaves wrung damp wool for dryer (wetAvg=${(wetAfterSq * 100).toFixed(1)}%, dryPct=${dryAfterSq}%)`);
}

const dampSpot = surf.findWorstRemainingSpot(null);
if (!dampSpot || dampSpot.kind !== 'wet' || dampSpot.toolKey !== 'dryer') {
  fail(`Expected spot-finder to recommend dryer after squeegee, got ${JSON.stringify(dampSpot)}`);
} else {
  pass('Spot-finder correctly highlights damp wool for dryer after squeegee');
}

// 4f. Warm-air dryer brings rug to crisp dry >= 97% and clears spot-finder
sweepEntireRug('dryer', 0.12, 4);
if (surf.state.dryPct < 97 || surf.state.hasVisibleWet) {
  fail(`Dryer failed to finish drying: dryPct=${surf.state.dryPct}%, hasVisibleWet=${surf.state.hasVisibleWet}`);
} else {
  pass(`Dryer restores crisp dry fluff (dryPct=${surf.state.dryPct}%, hasVisibleWet=${surf.state.hasVisibleWet})`);
}

const cleanSpot = surf.findWorstRemainingSpot(null);
if (cleanSpot !== null) {
  fail(`Expected findWorstRemainingSpot() === null on spotless dry rug, got ${JSON.stringify(cleanSpot)}`);
} else {
  pass('Spot-finder returns null once rug is 100% clean and dry');
}

// 4f-2. Leaving a single un-dried damp patch (~1-2% of rug) must NOT prematurely complete!
surf.applyTool(0.76, 0.24, 0.80, 0.28, 'rinse', 0.7, 0.06);
surf.recomputeStats(0, 0);
const leftoverWetSpot = surf.findWorstRemainingSpot(null);
if (!surf.state.hasVisibleWet || surf.state.dryPct >= 97 || leftoverWetSpot?.kind !== 'wet') {
  fail(`Single un-dried damp patch loophole: hasVisibleWet=${surf.state.hasVisibleWet}, dryPct=${surf.state.dryPct}%, spot=${JSON.stringify(leftoverWetSpot)}`);
} else {
  pass(`Single un-dried patch blocks premature completion (dryPct=${surf.state.dryPct}%, hasVisibleWet=true, spot=wet)`);
}
for (let p = 0; p < 5; p++) {
  surf.applyTool(0.72, 0.22, 0.84, 0.30, 'dryer', 1.0, 0.12);
}
surf.recomputeStats(0, 0);
if (surf.state.hasVisibleWet || surf.state.dryPct < 97) {
  fail(`Drying the last damp patch failed to clear hasVisibleWet: dryPct=${surf.state.dryPct}%, hasVisibleWet=${surf.state.hasVisibleWet}`);
} else {
  pass(`Drying that last damp patch cleanly completes (dryPct=${surf.state.dryPct}%, hasVisibleWet=false)`);
}

// 4g. Freeform cross-tool sandbox physics (dry scrub, dryer dust blow, wet-vac water extraction)
surf.applyDirtyPreset(22.3, 0.92, { mud: 1.0, stain: 1.0, grime: 1.0, dust: 1.0 });
surf.recomputeStats(0, 0);
const dust0 = surf.state.dustAvg;
sweepEntireRug('scrub', 0.08, 1);
if (surf.state.foamAvg > 0.001 || surf.state.dustAvg >= dust0) {
  fail(`Dry scrub cross-tool physics failed: foamAvg=${surf.state.foamAvg.toFixed(4)}, dust ${dust0.toFixed(3)} -> ${surf.state.dustAvg.toFixed(3)}`);
} else {
  pass(`Dry scrub loosens dry dust (${(dust0 * 100).toFixed(1)}% -> ${(surf.state.dustAvg * 100).toFixed(1)}%) with zero fake foam`);
}

const dustAfterDryScrub = surf.state.dustAvg;
sweepEntireRug('dryer', 0.08, 1);
if (surf.state.dustAvg >= dustAfterDryScrub) {
  fail(`Dryer failed to blow away loose dry dust: ${dustAfterDryScrub.toFixed(3)} -> ${surf.state.dustAvg.toFixed(3)}`);
} else {
  pass(`Dryer blows away loose dry dust (${(dustAfterDryScrub * 100).toFixed(1)}% -> ${(surf.state.dustAvg * 100).toFixed(1)}%)`);
}

sweepEntireRug('rinse', 0.08, 2);
const waterBeforeVac = surf.state.waterAvg;
sweepEntireRug('vacuum', 0.08, 1);
if (waterBeforeVac > 0.01 && surf.state.waterAvg >= waterBeforeVac) {
  fail(`Wet/dry vacuum failed to extract surface water: ${waterBeforeVac.toFixed(3)} -> ${surf.state.waterAvg.toFixed(3)}`);
} else {
  pass(`Wet/dry vacuum draws up surface water (${(waterBeforeVac * 100).toFixed(1)}% -> ${(surf.state.waterAvg * 100).toFixed(1)}%)`);
}

// 4h. Wave B indoor story recipes: distinct per-rug debris profiles & alpha-aware shaped-rug stain coverage
const storyProfiles = new Set(resolvedRugs.map(r => r.stage?.debrisProfile).filter(Boolean));
if (storyProfiles.size < 5) {
  fail(`Expected 5 distinct indoor story debrisProfile recipes, found ${storyProfiles.size}`);
} else {
  pass(`All ${storyProfiles.size} catalog rugs define distinct indoor story debris recipes (${[...storyProfiles].join(', ')})`);
}
const bearAlpha = (u, v) => (Math.hypot(u - 0.5, v - 0.5) < 0.42 ? 1.0 : 0.0);
const bearSurf = washMod.createWashSurface(mockThree, 3.9, 3.9, bearAlpha);
bearSurf.applyDirtyPreset(31.2, 0.94, { mud: 0.82, stain: 1.45, grime: 0.88, dust: 0.86, stainHue: 'berry' });
bearSurf.recomputeStats(0, 0);
const bearHeavyAvg = (bearSurf.state.mudAvg + bearSurf.state.stainAvg + bearSurf.state.grimeAvg) / 3;
if (bearHeavyAvg < 0.16 || bearSurf.state.cleanPct >= 40) {
  fail(`Bear shaped-rug dirt coverage too weak: heavyAvg=${(bearHeavyAvg * 100).toFixed(1)}%, cleanPct=${bearSurf.state.cleanPct}%`);
} else {
  pass(`Bear shaped-rug natural full-face dirt verified (heavyAvg=${(bearHeavyAvg * 100).toFixed(1)}%, clean=${bearSurf.state.cleanPct}%)`);
}

// 4i. Wave C tactile feedback: foam visibly browns on dirt & rinsing flushes muddy runoff plumes
for (let k = 0; k < 4; k++) {
  bearSurf.applyTool(0.32, 0.45, 0.68, 0.45, 'foam', 1.0, 0.08);
}
for (let k = 0; k < 4; k++) {
  bearSurf.applyTool(0.32, 0.45, 0.68, 0.45, 'scrub', 1.0, 0.08);
}
const bWash = bearSurf.texture.image.data;
let maxSlurry = 0;
for (let i = 2; i < bWash.length; i += 4) {
  if (bWash[i] > maxSlurry) maxSlurry = bWash[i];
}
bearSurf.applyTool(0.32, 0.45, 0.68, 0.45, 'rinse', 1.0, 0.08);
const bWater = bearSurf.waterTexture.image.data;
let maxWaterDirty = 0;
for (let i = 1; i < bWater.length; i += 4) {
  if (bWater[i] > maxWaterDirty) maxWaterDirty = bWater[i];
}
if (maxSlurry < 90 || maxWaterDirty < 60) {
  fail(`Wave C dirty-suds / muddy-rinse feedback too weak: maxSlurry=${maxSlurry}/255, maxWaterDirty=${maxWaterDirty}/255`);
} else {
  pass(`Wave C dirty-suds browning & muddy rinse runoff verified (peak slurry=${Math.round(maxSlurry / 2.55)}%, muddy runoff=${Math.round(maxWaterDirty / 2.55)}%)`);
}

// 4j. Finite soap conservation: spraying one small dot of foam and scrubbing across the rug must NOT create infinite foam!
bearSurf.resetClean();
bearSurf.applyTool(0.18, 0.50, 0.20, 0.50, 'foam', 0.65, 0.08);
bearSurf.recomputeStats(0, 0);
const foamAfterDot = bearSurf.state.foamAvg;
// Scrub from the small dot all the way across the bare rug to x=0.88
for (let p = 0; p < 3; p++) {
  bearSurf.applyTool(0.18, 0.50, 0.88, 0.50, 'scrub', 1.0, 0.14);
}
bearSurf.recomputeStats(0, 0);
const foamAfterLongScrub = bearSurf.state.foamAvg;
// Sample far-right bare side (u=0.82, v=0.50): should have almost zero foam once brush soap ran out!
const farIdx = (Math.round((0.5 * 0.84 + 0.08) * 255) * 256 + Math.round((0.82 * 0.84 + 0.08) * 255)) * 4;
const farFoam = bearSurf.texture.image.data[farIdx + 1] / 255;
if (foamAfterLongScrub > foamAfterDot * 2.8 || farFoam > 0.15) {
  fail(`Infinite brush foam bug detected: dotFoam=${(foamAfterDot * 100).toFixed(2)}% -> longScrub=${(foamAfterLongScrub * 100).toFixed(2)}%, farSide=${(farFoam * 100).toFixed(1)}%`);
} else {
  pass(`Finite brush soap verified (small dot ${(foamAfterDot * 100).toFixed(2)}% -> dragged scrub ${(foamAfterLongScrub * 100).toFixed(2)}%, far side ${(farFoam * 100).toFixed(1)}%)`);
}


// 4k. Spot-finder vs completion consistency & floor-apron puddle cleanup on shaped rugs
bearSurf.resetClean();
bearSurf.applyTool(0.42, 0.45, 0.58, 0.45, 'foam', 0.4, 0.05);
bearSurf.recomputeStats(0, 0);
if (bearSurf.state.hasVisibleFoam) {
  const foamSpot = bearSurf.findWorstRemainingSpot(null);
  if (!foamSpot || foamSpot.kind !== 'foam') {
    fail(`Spot-finder missed completion-blocking foam: hasVisibleFoam=true, spot=${JSON.stringify(foamSpot)}`);
  } else {
    pass('Spot-finder stays synchronized with completion-blocking foam');
  }
}
bearSurf.applyTool(0.05, 0.05, 0.12, 0.12, 'rinse', 1.0, 0.1);
bearSurf.clearFloorApronResiduals();
const cornerWater = bearSurf.waterTexture.image.data[(Math.round(0.08 * 255) * 256 + Math.round(0.08 * 255)) * 4];
if (cornerWater !== 0) {
  fail(`clearFloorApronResiduals left apron water=${cornerWater}/255 outside shaped rug`);
} else {
  pass('Shaped-rug floor-apron muddy water cleanly cleared on completion');
}

// 4l. Public shareability & non-blocking font hygiene check
const publicHtmlFiles = [
  path.join(ROOT, 'public/index.html'),
  path.join(RUG_SPA_DIR, 'index.html')
];
let shareIssues = 0;
for (const htmlPath of publicHtmlFiles) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const rel = path.relative(ROOT, htmlPath);
  if (/fonts\.googleapis\.com/i.test(html)) {
    shareIssues++;
    fail(`Render-blocking Google Fonts link found in ${rel}`);
  }
  for (const needle of ['og:image', 'twitter:card', 'apple-touch-icon', 'viewport-fit=cover']) {
    if (!html.includes(needle)) {
      shareIssues++;
      fail(`Missing "${needle}" metadata in ${rel}`);
    }
  }
}
const studioHtml = fs.readFileSync(path.join(RUG_SPA_DIR, 'studio.html'), 'utf8');
if (!studioHtml.includes('noindex')) {
  shareIssues++;
  fail('studio.html is missing noindex robots meta tag');
}
for (const reqFile of [
  'public/assets/ui/og_cover.jpg',
  'public/assets/ui/apple-touch-icon.png',
  'public/favicon.ico',
  'public/manifest.webmanifest',
  'public/robots.txt',
  'public/sitemap.xml',
  'public/404.html'
]) {
  if (!fs.existsSync(path.join(ROOT, reqFile))) {
    shareIssues++;
    fail(`Missing required public launch asset: ${reqFile}`);
  }
}
if (shareIssues === 0) {
  pass('Public share metadata, non-blocking fonts, OG cover, favicons & robots/sitemap verified');
}

// =========================================================
// SUMMARY
// =========================================================
console.log('');
if (failures.length > 0) {
  console.error(`QA FAILED (${failures.length} failure(s), ${checksPassed} passed).`);
  process.exit(1);
}
console.log(`ALL QA CHECKS PASSED (${checksPassed} checks, 0 failures)!`);
