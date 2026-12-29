import * as THREE from '../../vendor/three.module.min.js';
import { DETAIL_SPECS, OVERLOCK_SPEC, DEFAULT_STAGE_CONFIG, resolveRugCatalog } from './rug-catalog.js';
import { forgeCustomRug } from './custom-rug-forge.js';
import {
  encodeImageForStorage,
  saveCustomRugRecord,
  deleteCustomRugRecord,
  loadAllCustomRugRecords
} from './custom-rug-store.js';
import {
  createNapSurface,
  BRUSH_TOOLS,
  BRUSH_SIZE_MULTS,
  NAP_TEX_SIZE
} from './nap-brush-engine.js';
import {
  createWashSurface,
  WASH_TOOLS,
  WASH_TEX_SIZE
} from './wash-sim-engine.js';
import { createWashTools3D } from './wash-tools-3d.js';
import { createDebrisField } from './debris-3d-engine.js';
import { createFoamBlanket } from './foam-3d-engine.js';
import { createWaterSheet } from './water-3d-engine.js';
import { createAsmrAudioEngine } from './asmr-audio.js';
import { STAGE_STORAGE_KEY, FLOOR_KEY, THEME_KEY, hashStringSeed, createStageStore } from './stage-store.js';
import { createLightPresets, FLOOR_PRESETS, buildFloorRoughnessTex, buildCourtyardDapplePlane, buildFloorDrain } from './stage-presets.js';
import { RUG_VERT, RUG_FRAG, BINDING_VERT, BINDING_FRAG } from './shaders/rug-shaders.js';
import { createRugGeometryBuilders } from './rug-geometry.js';
import { createGroomTools3D } from './groom-tools-3d.js';
import { createPlayerProgressStore } from './player-progress-store.js';
import { createMilestoneUI } from './milestone-ui.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// =========================================================
// 0. DUAL-PAGE MODE (DEVELOPER STUDIO VS PUBLIC PLAYER GAME)
// =========================================================
const URL_PARAMS = new URLSearchParams(window.location.search);
const IS_STUDIO_MODE = URL_PARAMS.get('mode') === 'studio';
const REQUESTED_RUG_ID = URL_PARAMS.get('rug') || '';
document.documentElement.dataset.appMode = IS_STUDIO_MODE ? 'studio' : 'play';
if (!IS_STUDIO_MODE && window.innerWidth <= 720) {
  document.body.classList.add('rail-collapsed');
}

const stageStore = createStageStore(DEFAULT_STAGE_CONFIG);
const getDefaultStageForRug = rug => stageStore.getDefaultStageForRug(rug);
const getEffectiveStage = rug => stageStore.getEffectiveStage(rug);
const hasSavedStageOverride = rugId => stageStore.hasOverride(rugId);

let workingStage = { ...DEFAULT_STAGE_CONFIG };
let stageDirty = false;
let stageToastTimer = null;

function showStageToast(msg) {
  const el = document.getElementById('stageToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(stageToastTimer);
  stageToastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

const PLAYER_MAT_LABELS = {
  tufted: '簇绒厚垫',
  velvet: '真丝丝绒',
  persian: '手工波斯毯'
};

// =========================================================
// 1. DATA-DRIVEN MATERIAL PRESETS & RUG CATALOG
//    matType 0 = Sculpted Tufted Wool (3D carved relief + wool nub POM)
//    matType 1 = Silk Velvet + Metallic Gold Thread Mask
//    matType 2 = Hand-Knotted Low-Pile Persian Weave
// =========================================================
const RUGS = resolveRugCatalog(THREE);

// =========================================================
// 2. THREE.JS SCENE & RENDERER
// =========================================================
const canvas = document.getElementById('webglCanvas');
const stageWrap = document.getElementById('stageWrap');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

let webglContextLost = false;
let lowPerfMode = false;
let emaFrameMs = 16.7;
let slowFrameStreak = 0;

canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  webglContextLost = true;
  if (typeof showStageToast === 'function') {
    showStageToast('⚠️ 图形渲染暂停，正在等待浏览器恢复…');
  }
});

canvas.addEventListener('webglcontextrestored', () => {
  webglContextLost = false;
  if (activeWashSurface) {
    if (activeWashSurface.washTex) activeWashSurface.washTex.needsUpdate = true;
    if (activeWashSurface.dirtTex) activeWashSurface.dirtTex.needsUpdate = true;
    if (activeWashSurface.waterTex) activeWashSurface.waterTex.needsUpdate = true;
  }
  if (activeNapSurface?.napTex) activeNapSurface.napTex.needsUpdate = true;
  if (typeof showStageToast === 'function') {
    showStageToast('✨ 3D 画面已自动恢复');
  }
});

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfcac1);
scene.fog = new THREE.Fog(0xcfcac1, 11, 21);

const camera = new THREE.PerspectiveCamera(35, 1, 0.08, 60);

// Procedural Photography Studio Softbox Environment (gives honed terrazzo tiles & steel drain realistic sheen!)
function createStudioEnvironment() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x8c9098);
  const addPanel = (color, intensity, pos, rot, size) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    envScene.add(m);
  };
  // Bright sunlit tall studio window on one side (plus dark mullion contrast rib for crisp product reflections!)
  addPanel(0xfff4df, 4.0, [6.5, 4.5, 4.0], [0, -Math.PI / 2.6, 0], [8, 6]);
  addPanel(0x282b30, 0.5, [6.2, 4.5, 4.1], [0, -Math.PI / 2.6, 0], [0.55, 6.2]);
  // Soft overhead skylight panel
  addPanel(0xf5f8ff, 1.6, [0, 8.5, 0], [Math.PI / 2, 0, 0], [9, 9]);
  // Warm sunlit cream/oatmeal floor bounce underneath (harmonizes tools with the warm plush rugs!)
  addPanel(0xd8c3a5, 0.95, [0, -4.2, 0], [-Math.PI / 2, 0, 0], [14, 14]);
  // Cool shaded opposite wall + dark contrast strip for natural metallic & glass definition
  addPanel(0x464d58, 0.75, [-7, 3.5, -4], [0, Math.PI / 2.5, 0], [10, 6]);
  addPanel(0x1f2328, 0.4, [-2.5, 6.8, -4.5], [Math.PI / 3, 0, 0], [8, 2.2]);
  const tex = pmrem.fromScene(envScene, 0.038).texture;
  pmrem.dispose();
  return tex;
}
scene.environment = createStudioEnvironment();
scene.environmentIntensity = 0.72;

// =========================================================
// 3. STUDIO LIGHTING RIG (SUNBEAM POOL + SOFT WINDOW SHADOWS)
// =========================================================
const hemiLight = new THREE.HemisphereLight(0xf6f8fc, 0x8e887e, 0.50);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 22;
const sc = 4.2;
keyLight.shadow.camera.left = -sc;
keyLight.shadow.camera.right = sc;
keyLight.shadow.camera.top = sc;
keyLight.shadow.camera.bottom = -sc;
keyLight.shadow.bias = -0.00018;
keyLight.shadow.normalBias = 0.002;
keyLight.shadow.radius = 5.5;
scene.add(keyLight);

// Warm sunlit window pool casting rich natural light gradient across the terrazzo floor!
const windowSpot = new THREE.SpotLight(0xffe9c2, 22, 18, Math.PI / 4.2, 0.88, 1.5);
windowSpot.position.set(4.5, 4.8, 3.2);
windowSpot.target.position.set(-0.3, 0, -0.2);
scene.add(windowSpot);
scene.add(windowSpot.target);

const fillLight = new THREE.DirectionalLight(0xcfe0ff, 0.42);
fillLight.position.set(-5, 5, -4);
scene.add(fillLight);

const LIGHT_PRESETS = createLightPresets(THREE);


const savedFloor = localStorage.getItem(FLOOR_KEY);
let currentFloorPreset = FLOOR_PRESETS[savedFloor] ? savedFloor : 'terrazzo';
let currentLightPreset = 'morning';
let sunAngleDeg = 38;
let reliefMult = 1.0;
let pileLengthMult = 1.0;
let pileGrainMult = 1.0;
let sheenMultVal = 1.0;

const supportsHalfFloatRT = Boolean(
  renderer.capabilities.isWebGL2 || renderer.extensions.get('OES_texture_half_float')
);
const drawBufSize = new THREE.Vector2(1024, 768);
const waterRefractRT = new THREE.WebGLRenderTarget(768, 576, {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  format: THREE.RGBAFormat,
  type: supportsHalfFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType,
  depthBuffer: true
});

const sharedUniforms = {
  uLightDir: { value: new THREE.Vector3(0.6, 0.6, 0.5).normalize() },
  uLightColor: { value: new THREE.Color(0xfff1d6) },
  uLightIntensity: { value: 1.25 },
  uAmbientColor: { value: new THREE.Color(0xc5c4be) },
  uAmbientIntensity: { value: 0.52 },
  uReliefMult: { value: 1.0 },
  uPileLength: { value: 1.0 },
  uPileGrain: { value: 1.0 },
  uSheenMult: { value: 1.0 },
  uBrushPos: { value: new THREE.Vector2(99, 99) },
  uBrushRadius: { value: 0.34 },
  uBrushPress: { value: 0.0 },
  uInspectMode: { value: 0.0 },
  uTime: { value: 0.0 },
  uSweepProgress: { value: -0.5 },
  uSweepStrength: { value: 0.0 },
  uSceneTex: { value: waterRefractRT.texture },
  uResolution: { value: drawBufSize }
};

function updateLighting() {
  const p = LIGHT_PRESETS[currentLightPreset];
  const fp = FLOOR_PRESETS[currentFloorPreset] || FLOOR_PRESETS.terrazzo;
  const horizonBg = fp.fog?.[currentLightPreset] ?? p.bg;
  scene.background.setHex(horizonBg);
  scene.fog.color.setHex(horizonBg);
  keyLight.color.copy(p.keyColor);
  keyLight.intensity = p.keyInt;
  hemiLight.intensity = p.hemiInt;
  fillLight.intensity = p.fillInt;
  scene.environmentIntensity = p.envInt;
  renderer.toneMappingExposure = p.exposure;

  const rad = (sunAngleDeg * Math.PI) / 180;
  keyLight.position.set(
    Math.cos(rad) * p.keyDist,
    p.keyElev,
    Math.sin(rad) * p.keyDist
  );

  // Sync warm window sunbeam pool with the sun direction!
  windowSpot.color.setHex(p.spotColor);
  windowSpot.intensity = p.spotInt;
  windowSpot.position.set(
    Math.cos(rad) * (p.keyDist * 0.82),
    p.keyElev * 1.15,
    Math.sin(rad) * (p.keyDist * 0.82)
  );
  windowSpot.target.position.set(-Math.cos(rad) * 0.45, 0, -Math.sin(rad) * 0.45);
  windowSpot.target.updateMatrixWorld();

  sharedUniforms.uLightDir.value.copy(keyLight.position).normalize();
  sharedUniforms.uLightColor.value.copy(p.keyColor);
  sharedUniforms.uLightIntensity.value = p.keyInt * 0.68;
  sharedUniforms.uAmbientColor.value.copy(p.ambientColor);
  sharedUniforms.uAmbientIntensity.value = p.hemiInt * 0.96;
}
updateLighting();

// =========================================================
// 4. ARCHITECTURAL STUDIO FLOOR PRESETS & WASH-BAY DRAIN
// =========================================================
const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
const texLoader = new THREE.TextureLoader();

function loadTex(url, isColor = true, wrapMode = false) {
  return new Promise((resolve, reject) => {
    texLoader.load(
      url,
      tex => {
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = maxAniso;
        if (wrapMode === 'mirror') {
          tex.wrapS = THREE.MirroredRepeatWrapping;
          tex.wrapT = THREE.MirroredRepeatWrapping;
        } else if (wrapMode) {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
        }
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}


const floorMat = new THREE.MeshStandardMaterial({
  color: 0xf4f2ed,
  roughness: 1.0,
  metalness: 0.05,
  normalScale: new THREE.Vector2(0.85, 0.85)
});
const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), floorMat);
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.receiveShadow = true;
scene.add(floorMesh);

const courtyardDappleMesh = buildCourtyardDapplePlane(THREE);
scene.add(courtyardDappleMesh);

// Shared photographic macro garden-soil PBR textures for hyper-realistic thick mud crusts on all rugs!
const sharedSoilLoader = new THREE.TextureLoader();
const sharedSoilAlbedo = sharedSoilLoader.load('../../assets/textures/debris/soil_albedo.webp?v=1');
sharedSoilAlbedo.colorSpace = THREE.SRGBColorSpace;
sharedSoilAlbedo.wrapS = sharedSoilAlbedo.wrapT = THREE.RepeatWrapping;
sharedSoilAlbedo.anisotropy = 8;
const sharedSoilNormal = sharedSoilLoader.load('../../assets/textures/debris/soil_normal.webp?v=1');
sharedSoilNormal.colorSpace = THREE.NoColorSpace;
sharedSoilNormal.wrapS = sharedSoilNormal.wrapT = THREE.RepeatWrapping;
sharedSoilNormal.anisotropy = 8;

const floorDrain = buildFloorDrain(THREE);
scene.add(floorDrain);

const floorCache = new Map();
let floorApplySeq = 0;
async function applyFloorPreset(key, persist = true) {
  const preset = FLOOR_PRESETS[key] || FLOOR_PRESETS.terrazzo;
  const resolvedKey = FLOOR_PRESETS[key] ? key : 'terrazzo';
  const seq = ++floorApplySeq;
  currentFloorPreset = resolvedKey;
  document.querySelectorAll('[data-floor]').forEach(b => {
    b.classList.toggle('active', b.dataset.floor === resolvedKey);
  });
  if (persist) {
    try { localStorage.setItem(FLOOR_KEY, resolvedKey); } catch (_) {}
  }

  let bundle = floorCache.get(resolvedKey);
  if (!bundle) {
    const [albedo, normal] = await Promise.all([
      loadTex(preset.albedo, true, true),
      loadTex(preset.normal, false, true)
    ]);
    albedo.repeat.set(preset.repeat, preset.repeat);
    normal.repeat.set(preset.repeat, preset.repeat);
    const roughness = buildFloorRoughnessTex(THREE, albedo.image, preset, maxAniso);
    bundle = { albedo, normal, roughness };
    floorCache.set(resolvedKey, bundle);
  }
  if (seq !== floorApplySeq) return;

  floorMat.map = bundle.albedo;
  floorMat.normalMap = bundle.normal;
  floorMat.roughnessMap = bundle.roughness;
  floorMat.color.setHex(preset.color);
  floorMat.metalness = preset.metalness;
  floorMat.normalScale.set(preset.normalScale, preset.normalScale);
  floorMat.needsUpdate = true;

  floorDrain.visible = Boolean(preset.showDrain);
  updateLighting();
}

// =========================================================
// 5 & 6. MODULAR 3D CARPET SHADERS & GEOMETRY BUILDERS
// =========================================================
const {
  backingMaterial,
  getRoundedContactTex,
  makeShapedContactShadowTex,
  createFringesGroup,
  organicEdgeDisplacement,
  buildRugContour,
  buildBindingCollarGeometry,
  buildBackingMesh
} = createRugGeometryBuilders(THREE, { loadTex });

// =========================================================
// 7. ASSET LOADER & RUG BUILDER
// =========================================================
const rugRoot = new THREE.Group();
scene.add(rugRoot);
const debrisRoot = new THREE.Group();
scene.add(debrisRoot);

const detailCache = {};
let overlockCache = null;
const rugCache = new Map();
const napCache = new Map();
const washCache = new Map();
const debrisCache = new Map();
const dummyWhiteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
const dummyBlackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
dummyWhiteTex.needsUpdate = true;
dummyBlackTex.needsUpdate = true;

let rugPopAnim = 1;
let activeRugIndex = 0;
let activeContactMesh = null;
let activeRugMesh = null;
let activeNapSurface = null;
let activeWashSurface = null;
let activeDebrisField = null;
let activeFoamBlanket = null;
let activeWaterSheet = null;
let uvInspectEnabled = false;
let uvInspectSmooth = 0.0;
let activeAlphaSampler = null;
let activeRugThickness = 0.08;

function getOrCreateNapSurface(rug, topW, topD) {
  const existing = napCache.get(rug.id);
  if (
    existing &&
    Math.abs(existing.state.widthWorld - topW) < 0.02 &&
    Math.abs(existing.state.depthWorld - topD) < 0.02 &&
    existing.state.matType === rug.matType
  ) {
    return existing;
  }
  if (existing) existing.dispose();
  const surf = createNapSurface(THREE, topW, topD, rug.matType);
  napCache.set(rug.id, surf);
  return surf;
}

function applyStageDirtToRug(stageCfg, overrideSeed = null) {
  if (!activeWashSurface) return;
  const st = stageCfg || workingStage || DEFAULT_STAGE_CONFIG;
  const seed = overrideSeed !== null ? overrideSeed : (st.dirtSeed ?? 12.4);
  activeWashSurface.applyDirtyPreset(seed, st.dirtIntensity ?? 0.94, {
    mud: st.mud ?? 1.0,
    stain: st.stain ?? 1.0,
    grime: st.grime ?? 1.0,
    dust: st.dust ?? 1.0
  });
  if (activeDebrisField) {
    activeDebrisField.syncPileHeight(getEffectivePileTopY(activeRugThickness, 0.92));
    activeDebrisField.populate(seed + 3.1, st.debrisDensity ?? 0.92);
  }
  recomputeActiveWashStats();
  syncWashProgressUI(false);
}

function getOrCreateWashSurface(rug, topW, topD, alphaSampler, startClean = false, stageCfg = null) {
  const existing = washCache.get(rug.id);
  if (
    existing &&
    Math.abs(existing.state.widthWorld - topW) < 0.02 &&
    Math.abs(existing.state.depthWorld - topD) < 0.02
  ) {
    return existing;
  }
  if (existing) existing.dispose();
  const surf = createWashSurface(THREE, topW, topD, alphaSampler);
  if (startClean || rug.isDraft) {
    surf.resetClean();
  } else {
    const st = stageCfg || getEffectiveStage(rug);
    surf.applyDirtyPreset(st.dirtSeed ?? hashStringSeed(rug.id), st.dirtIntensity ?? 0.94, {
      mud: st.mud ?? 1.0,
      stain: st.stain ?? 1.0,
      grime: st.grime ?? 1.0,
      dust: st.dust ?? 1.0
    });
  }
  washCache.set(rug.id, surf);
  return surf;
}

function getOrCreateDebrisField(rug, topW, topD, alphaSampler, startClean = false, stageCfg = null) {
  const pileY = 0.002 + rug.thickness * reliefMult * 0.92;
  const existing = debrisCache.get(rug.id);
  if (
    existing &&
    Math.abs(existing.widthWorld - topW) < 0.02 &&
    Math.abs(existing.depthWorld - topD) < 0.02
  ) {
    existing.field.syncPileHeight(pileY);
    return existing.field;
  }
  if (existing) existing.field.dispose();
  const field = createDebrisField(THREE, topW, topD, pileY, alphaSampler);
  if (startClean || rug.isDraft) {
    field.clearAll();
  } else {
    const st = stageCfg || getEffectiveStage(rug);
    field.populate((st.dirtSeed ?? hashStringSeed(rug.id)) + 3.1, st.debrisDensity ?? 0.92);
  }
  debrisCache.set(rug.id, { field, widthWorld: topW, depthWorld: topD });
  return field;
}

function recomputeActiveWashStats() {
  if (!activeWashSurface) return;
  const rem = activeDebrisField ? activeDebrisField.state.remaining : 0;
  const tot = activeDebrisField ? activeDebrisField.state.total : 0;
  activeWashSurface.recomputeStats(rem, tot);
}

const playerProgressStore = createPlayerProgressStore();
const rugProgressMap = new Map(); // rugId -> { pct: number, done: boolean }
const rugSessionMap = new Map(); // rugId -> { initialDebris, beforeDataUrl, seenFoam, mDebris, mDirt, mFoam, mComplete }

let milestoneBannerTimer = null;
function showMilestoneBanner(text) {
  if (IS_STUDIO_MODE || !text) return;
  const el = document.getElementById('milestoneBanner');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(milestoneBannerTimer);
  milestoneBannerTimer = setTimeout(() => el.classList.remove('show'), 2100);
}

// Warm golden diagonal shimmer wave across 3D carpet tufts on each cleared wash milestone!
const sweepAnim = { active: false, elapsed: 0, dur: 1.75 };
function triggerMilestoneSweep(stageIdx, bannerText) {
  if (IS_STUDIO_MODE) return;
  sweepAnim.active = true;
  sweepAnim.elapsed = 0;
  sweepAnim.dur = stageIdx >= 3 ? 1.75 : 0.85;
  asmrAudio.playMilestoneChime(stageIdx);
  if (bannerText) showMilestoneBanner(bannerText);
}

// 3D Pure-Visual Remaining-Spot Pulse Ring (glowing teal-and-cream double halo hovering over last dirty spot!)
const spotGuideGroup = new THREE.Group();
spotGuideGroup.visible = false;
const spotOuterMat = new THREE.MeshBasicMaterial({
  color: 0x3ecfb8,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
  side: THREE.DoubleSide
});
const spotInnerMat = new THREE.MeshBasicMaterial({
  color: 0xfff8ea,
  transparent: true,
  opacity: 0.92,
  depthWrite: false,
  side: THREE.DoubleSide
});
const spotWaveMat = new THREE.MeshBasicMaterial({
  color: 0x56dec7,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  side: THREE.DoubleSide
});
const spotOuterGeo = new THREE.RingGeometry(0.24, 0.285, 48);
spotOuterGeo.rotateX(-Math.PI / 2);
const spotInnerGeo = new THREE.RingGeometry(0.18, 0.21, 48);
spotInnerGeo.rotateX(-Math.PI / 2);
const spotWaveGeo = new THREE.RingGeometry(0.26, 0.31, 48);
spotWaveGeo.rotateX(-Math.PI / 2);
const spotOuterRing = new THREE.Mesh(spotOuterGeo, spotOuterMat);
const spotInnerRing = new THREE.Mesh(spotInnerGeo, spotInnerMat);
const spotWaveRing = new THREE.Mesh(spotWaveGeo, spotWaveMat);
spotGuideGroup.add(spotOuterRing, spotInnerRing, spotWaveRing);
scene.add(spotGuideGroup);

const spotPulseAnim = { active: false, elapsed: 0, dur: 2.7, x: 0, z: 0 };
function triggerSpotPulse(wx, wz) {
  spotPulseAnim.active = true;
  spotPulseAnim.elapsed = 0;
  spotPulseAnim.x = wx;
  spotPulseAnim.z = wz;
  spotGuideGroup.position.set(wx, getEffectivePileTopY(activeRugThickness, 0.96) + 0.018, wz);
  spotGuideGroup.visible = true;
}

// Same-Angle Magazine-Framed Offscreen Snapshotter (zero tool occlusion, pixel-aligned BEFORE & AFTER!)
const snapCanvas = document.createElement('canvas');
snapCanvas.width = 640;
snapCanvas.height = 480;
const snapCtx = snapCanvas.getContext('2d');
const snapCam = new THREE.PerspectiveCamera(34, 4 / 3, 0.08, 60);

function captureRugSnapshot(rug, { hideFoam = false } = {}) {
  if (!rug || !renderer || !renderer.domElement) return null;
  const domW = renderer.domElement.width || 640;
  const domH = renderer.domElement.height || 480;
  if (domW < 40 || domH < 40) return null;

  // Match live canvas aspect so we never resize WebGL buffer, then center-crop exact 4:3 framing!
  const canvasAspect = domW / domH;
  snapCam.aspect = canvasAspect;
  snapCam.updateProjectionMatrix();

  const phi = 0.72; // crisp boutique elevated front-angled framing
  const halfV = Math.tan((snapCam.fov * Math.PI) / 360);
  // Fit strictly within the inner 4:3 crop window regardless of ultrawide or portrait browser shape!
  const cropAspect = 4 / 3;
  const effHalfH = canvasAspect >= cropAspect ? halfV * cropAspect : halfV * canvasAspect;
  const effHalfV = canvasAspect >= cropAspect ? halfV : halfV * (canvasAspect / cropAspect);
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const padW = rug.width * (rug.hasFringe ? 1.24 : 1.15);
  const padD = rug.depth * 1.18;
  const rW = (padW * 0.5) / Math.max(0.15, effHalfH);
  const rD = (padD * 0.5 * cosP) / Math.max(0.15, effHalfV) + padD * 0.42 * sinP;
  const r = Math.max(rW, rD, 3.6);

  snapCam.position.set(0, 0.04 + r * cosP, r * sinP);
  snapCam.lookAt(0, 0.04, 0);
  snapCam.updateMatrixWorld();

  // Temporarily hide tools, transient steam/sparkle particles, droplets, runoff, pulse ring, UV mode & shimmer sweep
  const prevWashVis = washTools3D?.root?.visible ?? false;
  const prevParticlesVis = washTools3D?.particles?.visible ?? false;
  const prevDropsVis = washTools3D?.waterDropletsMesh?.visible ?? false;
  const prevRunoffVis = washTools3D?.runoffMesh?.visible ?? false;
  const prevFoamVis = activeFoamBlanket?.mesh?.visible ?? false;
  const prevGroomVis = spaToolVis?.root?.visible ?? false;
  const prevSpotVis = spotGuideGroup.visible;
  const prevRugScaleY = rugRoot.scale.y;
  const prevRugScaleX = rugRoot.scale.x;
  const prevDebrisScaleY = debrisRoot.scale.y;
  const prevInspect = sharedUniforms.uInspectMode.value;
  const prevSweep = sharedUniforms.uSweepStrength.value;

  if (washTools3D?.root) washTools3D.root.visible = false;
  if (washTools3D?.particles) washTools3D.particles.visible = false;
  if (washTools3D?.waterDropletsMesh) washTools3D.waterDropletsMesh.visible = false;
  if (washTools3D?.runoffMesh) washTools3D.runoffMesh.visible = false;
  if (hideFoam && activeFoamBlanket?.mesh) activeFoamBlanket.mesh.visible = false;
  if (spaToolVis?.root) spaToolVis.root.visible = false;
  spotGuideGroup.visible = false;
  rugRoot.scale.set(1, 1, 1);
  debrisRoot.scale.set(1, 1, 1);
  sharedUniforms.uInspectMode.value = 0.0;
  sharedUniforms.uSweepStrength.value = 0.0;

  let dataUrl = null;
  try {
    renderer.render(scene, snapCam);
    let sx = 0, sy = 0, sw = domW, sh = domH;
    if (canvasAspect > cropAspect) {
      sw = Math.round(domH * cropAspect);
      sx = Math.round((domW - sw) * 0.5);
    } else {
      sh = Math.round(domW / cropAspect);
      sy = Math.round((domH - sh) * 0.5);
    }
    snapCtx.clearRect(0, 0, snapCanvas.width, snapCanvas.height);
    snapCtx.drawImage(renderer.domElement, sx, sy, sw, sh, 0, 0, snapCanvas.width, snapCanvas.height);
    dataUrl = snapCanvas.toDataURL('image/webp', 0.84);
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      dataUrl = snapCanvas.toDataURL('image/jpeg', 0.85);
    }
  } catch (err) {
    console.warn('[Snapshot] Capture failed:', err);
  } finally {
    if (washTools3D?.root) washTools3D.root.visible = prevWashVis;
    if (washTools3D?.particles) washTools3D.particles.visible = prevParticlesVis;
    if (washTools3D?.waterDropletsMesh) washTools3D.waterDropletsMesh.visible = prevDropsVis;
    if (washTools3D?.runoffMesh) washTools3D.runoffMesh.visible = prevRunoffVis;
    if (hideFoam && activeFoamBlanket?.mesh) activeFoamBlanket.mesh.visible = prevFoamVis;
    if (spaToolVis?.root) spaToolVis.root.visible = prevGroomVis;
    spotGuideGroup.visible = prevSpotVis;
    rugRoot.scale.set(prevRugScaleX, prevRugScaleY, prevRugScaleX);
    debrisRoot.scale.set(prevRugScaleX, prevDebrisScaleY, prevRugScaleX);
    sharedUniforms.uInspectMode.value = prevInspect;
    sharedUniforms.uSweepStrength.value = prevSweep;
    // Immediately restore live player frame in the same synchronous tick -> zero flicker!
    renderer.render(scene, camera);
  }
  return dataUrl;
}

function initRugSession(rug, forceReset = false) {
  if (!rug || IS_STUDIO_MODE) return null;
  if (!forceReset && rugSessionMap.has(rug.id)) {
    return rugSessionMap.get(rug.id);
  }
  const initDebris = activeDebrisField ? activeDebrisField.state.total : 0;
  const session = {
    rugId: rug.id,
    initialDebris: initDebris,
    beforeDataUrl: null,
    seenFoam: false,
    mDebris: initDebris === 0,
    mDirt: false,
    mFoam: false,
    mComplete: false
  };
  rugSessionMap.set(rug.id, session);
  return session;
}

function captureBeforeSnapshotForCurrentRug() {
  if (IS_STUDIO_MODE) return;
  const rug = RUGS[activeRugIndex];
  if (!rug) return;
  const session = rugSessionMap.get(rug.id);
  if (!session || session.beforeDataUrl) return;
  // Wait one paint frame so textures & debris matrices are fully uploaded before grabbing BEFORE frame
  requestAnimationFrame(() => {
    if (RUGS[activeRugIndex]?.id !== rug.id) return;
    if (session.beforeDataUrl) return;
    session.beforeDataUrl = captureRugSnapshot(rug);
  });
}

let celebrateOpenTimer = null;
const milestoneUI = createMilestoneUI({
  onGoGroom: () => setStudioMode('groom'),
  onNextRug: () => goToNextPublishedRug()
});

function syncRugCardBadge(rugId, pct, done) {
  if (!rugId) return;
  const saved = !IS_STUDIO_MODE ? playerProgressStore.getRugProgress(rugId) : null;
  const effectiveDone = Boolean(done || (saved?.completed && pct === 0));
  rugProgressMap.set(rugId, { pct, done: effectiveDone });
  const badge = document.querySelector(`.rug-clean-badge[data-rug-badge="${CSS.escape(rugId)}"]`);
  if (!badge) return;
  if (effectiveDone) {
    badge.textContent = '✨ 已焕新';
    badge.classList.add('visible', 'done');
  } else if (pct > 0) {
    badge.textContent = `${pct}%`;
    badge.classList.add('visible');
    badge.classList.remove('done');
  } else {
    badge.classList.remove('visible', 'done');
  }
}

function setRecommendedRackTool(toolKey) {
  document.querySelectorAll('#playWashRack .rack-tool-btn').forEach(btn => {
    btn.dataset.recommended = (toolKey && btn.dataset.tool === toolKey) ? 'true' : 'false';
  });
}

function syncWashProgressUI(triggerCelebrate = false) {
  if (!activeWashSurface) return;
  const st = activeWashSurface.state;
  const remDebris = activeDebrisField ? activeDebrisField.state.remaining : 0;
  const stubbornDirt = st.mudAvg + st.stainAvg * 0.85 + (st.grimeAvg || 0) * 0.95;
  const isDirtCleared = st.cleanPct >= 99 && !st.hasVisibleDirt && remDebris === 0;
  const isCleanEnough = isDirtCleared && !st.hasVisibleFoam;
  const isDryEnough = st.dryPct >= 96 && !st.hasVisibleWet;
  const isSparkling = isCleanEnough && isDryEnough;

  const curRug = RUGS[activeRugIndex];
  const session = (!IS_STUDIO_MODE && curRug) ? rugSessionMap.get(curRug.id) : null;
  if (session && (st.foamAvg > 0.04 || st.hasVisibleFoam)) {
    session.seenFoam = true;
  }

  let shortHint = '';

  if (isSparkling) {
    shortHint = '✨ 焕然一新！';
    if (triggerCelebrate && !st.completedNotified) {
      st.completedNotified = true;
      if (session) {
        session.mComplete = true;
      }
      setRecommendedRackTool(null);
      // Gently clear active drag & lift tool out of the way so the player savors the spotless rug unobstructed
      if (!IS_STUDIO_MODE) {
        dragMode = null;
        brushRuntime.pressing = false;
        brushRuntime.hovering = false;
        brushRuntime.lastUv = null;
        brushRuntime.lastWorld = null;
        brushRuntime.targetTilt = 0;
        setActiveToolVisShown(false);
        asmrAudio.stopStroke();
        refreshCanvasCursor();
      }
      triggerMilestoneSweep(3, null);
      if (curRug) {
        const sparkY = 0.012 + getEffectivePileTopY(curRug.thickness, 1.0);
        washTools3D.triggerCleanSparkles(curRug.width, curRug.depth, sparkY, 48);
        setTimeout(() => {
          if (RUGS[activeRugIndex]?.id === curRug.id) {
            washTools3D.triggerCleanSparkles(curRug.width, curRug.depth, sparkY + 0.02, 34);
          }
        }, 820);
        if (!IS_STUDIO_MODE) {
          const debrisCleared = session ? session.initialDebris : (activeDebrisField?.state?.total || 0);
          const rec = playerProgressStore.recordCompletion(curRug.id, { debrisCleared });
          const afterDataUrl = captureRugSnapshot(curRug, { hideFoam: true });
          const souvenir = {
            rugId: curRug.id,
            rugName: curRug.name,
            rugShort: curRug.short,
            beforeDataUrl: session?.beforeDataUrl || afterDataUrl,
            afterDataUrl,
            cleanedAt: rec?.lastCleanedAt || Date.now(),
            debrisCleared,
            cleanCount: rec?.cleanCount || 1
          };
          playerProgressStore.saveSouvenir(souvenir);
          milestoneUI.upsertAlbumEntry(souvenir);
          clearTimeout(celebrateOpenTimer);
          // Give the player 2.45 full seconds to admire the sunlit shimmer & sparkles before gently unfolding the craft card
          celebrateOpenTimer = setTimeout(() => {
            if (RUGS[activeRugIndex]?.id === curRug.id) {
              milestoneUI.openCelebration(souvenir, { fromAlbum: false });
            }
          }, 2450);
        }
      }
    }
  } else {
    // Calm, observational status only (no unsolicited mid-wash popups, chimes, or forced tool order!)
    if (isCleanEnough && !isDryEnough) {
      shortHint = `洁净 ${st.cleanPct}% · 干爽 ${st.dryPct}%`;
    } else if (remDebris > 0) {
      shortHint = `杂物 ${remDebris} · 洁净 ${st.cleanPct}%`;
    } else if (st.foamAvg > 0.03 || st.hasVisibleFoam) {
      shortHint = `洁净 ${st.cleanPct}% · 尚有浮沫`;
    } else if (stubbornDirt > 0.045 || st.hasVisibleDirt) {
      shortHint = `洁净 ${st.cleanPct}% · 干爽 ${st.dryPct}%`;
    } else {
      shortHint = `洁净 ${st.cleanPct}% · 干爽 ${st.dryPct}%`;
    }
  }

  // Sync boutique Top-Center Player Progress HUD + Left-Rail Rug Badge
  const playHud = document.getElementById('playStatusHud');
  if (playHud) {
    const displayPct = isSparkling ? 100 : Math.min(99, Math.max(0, Math.round(st.cleanPct)));
    const showSpotHint = !IS_STUDIO_MODE && studioMode === 'wash' && !isSparkling && displayPct >= 90;
    playHud.classList.toggle('sparkle', isSparkling);
    const spotBtn = document.getElementById('playSpotFinderBtn');
    if (spotBtn) spotBtn.classList.toggle('spot-hint', showSpotHint);
    const pctEl = document.getElementById('playProgPct');
    if (pctEl) pctEl.textContent = `${displayPct}%`;
    const ringEl = document.getElementById('playProgRing');
    if (ringEl) {
      const circum = 56.55;
      ringEl.style.strokeDashoffset = (circum * (1 - displayPct / 100)).toFixed(2);
    }
    const hintEl = document.getElementById('playStepHint');
    if (hintEl) {
      if (uvInspectEnabled) {
        hintEl.textContent = '🔦 验污中：橙红=污渍 · 金黄=干灰杂物 · 青蓝=残泡水汽';
      } else if (studioMode === 'groom') {
        hintEl.textContent = '🧶 顺毛理绒中 · 轻滑绒面梳出丝绒光影';
      } else if (showSpotHint) {
        hintEl.textContent = `${shortHint} · 点圆环找残污`;
      } else {
        hintEl.textContent = shortHint;
      }
    }
    const doneActs = document.getElementById('playDoneActions');
    if (doneActs) doneActs.classList.toggle('visible', isSparkling);
    if (studioMode !== 'wash' || isSparkling) {
      setRecommendedRackTool(null);
    }

    if (curRug) syncRugCardBadge(curRug.id, displayPct, isSparkling);
  }
}

function getAlphaSampler(alphaTex) {
  if (!alphaTex || !alphaTex.image) return null;
  if (alphaTex.userData?.alphaSampler) return alphaTex.userData.alphaSampler;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.drawImage(alphaTex.image, 0, 0, S, S);
  const data = g.getImageData(0, 0, S, S).data;
  const sampler = (u, v) => {
    const px = Math.max(0, Math.min(S - 1, Math.round(u * (S - 1))));
    const py = Math.max(0, Math.min(S - 1, Math.round((1 - v) * (S - 1))));
    return data[(py * S + px) * 4] / 255;
  };
  alphaTex.userData = alphaTex.userData || {};
  alphaTex.userData.alphaSampler = sampler;
  return sampler;
}

const detailInflight = new Map();
let overlockInflight = null;

async function ensureOverlockMaps() {
  if (overlockCache) return overlockCache;
  if (overlockInflight) return overlockInflight;
  overlockInflight = Promise.all([
    loadTex(OVERLOCK_SPEC.albedo, false, true),
    loadTex(OVERLOCK_SPEC.height, false, true),
    loadTex(OVERLOCK_SPEC.normal, false, true)
  ]).then(([ovAlbedo, ovHeight, ovNormal]) => {
    [ovAlbedo, ovHeight, ovNormal].forEach(t => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.needsUpdate = true;
    });
    overlockCache = { albedo: ovAlbedo, height: ovHeight, normal: ovNormal };
    return overlockCache;
  }).finally(() => {
    overlockInflight = null;
  });
  return overlockInflight;
}

async function ensureDetailPipeline(pipelineKey) {
  const key = DETAIL_SPECS[pipelineKey] ? pipelineKey : 'tufted';
  if (detailCache[key]) return detailCache[key];
  if (detailInflight.has(key)) return detailInflight.get(key);
  const spec = DETAIL_SPECS[key];
  const p = Promise.all([
    loadTex(spec.height, false, 'mirror'),
    loadTex(spec.normal, false, 'mirror')
  ]).then(([height, normal]) => {
    const entry = { height, normal };
    detailCache[key] = entry;
    return entry;
  }).finally(() => {
    detailInflight.delete(key);
  });
  detailInflight.set(key, p);
  return p;
}

async function loadDetailMaps(pipelineKey = 'tufted') {
  await Promise.all([
    ensureOverlockMaps(),
    ensureDetailPipeline(pipelineKey)
  ]);
}

const rugAssetInflight = new Map();
async function ensureRugAssets(rug) {
  if (rugCache.has(rug.id)) return rugCache.get(rug.id);
  if (rugAssetInflight.has(rug.id)) return rugAssetInflight.get(rug.id);
  const p = (async () => {
    const [albedo, normal, alpha, height, goldMask, contourUVs] = await Promise.all([
      loadTex(rug.albedo, true),
      loadTex(rug.normal, false),
      rug.alpha ? loadTex(rug.alpha, false) : Promise.resolve(null),
      rug.height ? loadTex(rug.height, false) : Promise.resolve(null),
      rug.goldMask ? loadTex(rug.goldMask, false) : Promise.resolve(null),
      rug.contourUrl ? fetch(rug.contourUrl).then(r => r.json()) : Promise.resolve(null)
    ]);
    const bundle = {
      albedo, normal, alpha, height, goldMask, contourUVs,
      contactShadow: alpha ? makeShapedContactShadowTex(alpha.image) : getRoundedContactTex(rug.cornerRadius)
    };
    rugCache.set(rug.id, bundle);
    return bundle;
  })().finally(() => {
    rugAssetInflight.delete(rug.id);
  });
  rugAssetInflight.set(rug.id, p);
  return p;
}

function syncContactShadowOffset() {
  if (!activeContactMesh) return;
  const L = sharedUniforms.uLightDir.value;
  const shift = Math.min(0.052, activeRugThickness * 0.36);
  activeContactMesh.position.x = -L.x * shift;
  activeContactMesh.position.z = -L.z * shift;
}

function clearRugRoot() {
  while (rugRoot.children.length > 0) {
    const obj = rugRoot.children[0];
    rugRoot.remove(obj);
    obj.traverse(child => {
      if (child.geometry) child.geometry.dispose();
      if (child.material && child.material !== backingMaterial) {
        // Preserve shared cached fringe materials (they use map from fringeMatPromise)
        if (!child.userData?.sharedMaterial && child.material.dispose) {
          child.material.dispose();
        }
      }
    });
  }
}

let studioDesignTab = 'material'; // 'material' (clean rug + texture/light) | 'dirt' (live dirty preview + publish)

function getEffectivePileTopY(thickness = activeRugThickness, ratio = 0.92) {
  const liftMult = 0.86 + 0.14 * pileLengthMult;
  const extraPlush = (pileLengthMult - 1.0) * 0.020;
  return Math.max(0.004, 0.002 + thickness * reliefMult * liftMult * ratio + extraPlush);
}

function syncActiveLayerHeights() {
  if (activeDebrisField) {
    activeDebrisField.syncPileHeight(getEffectivePileTopY(activeRugThickness, 0.92));
  }
  if (activeWaterSheet) {
    activeWaterSheet.setPileBaseY(getEffectivePileTopY(activeRugThickness, 0.87));
  }
  if (activeFoamBlanket) {
    activeFoamBlanket.syncPileHeight(getEffectivePileTopY(activeRugThickness, 0.88));
  }
}

function applyReliefValue(val) {
  reliefMult = Math.max(0.3, Math.min(1.8, Number(val) || 1.0));
  sharedUniforms.uReliefMult.value = reliefMult;
  const pct = Math.round(reliefMult * 100);
  const sl = document.getElementById('reliefSlider');
  const lb = document.getElementById('reliefVal');
  if (sl) sl.value = String(pct);
  if (lb) lb.textContent = `${pct}%`;
  syncActiveLayerHeights();
}

function applyPileLengthValue(val) {
  pileLengthMult = Math.max(0.4, Math.min(2.2, Number(val) || 1.0));
  sharedUniforms.uPileLength.value = pileLengthMult;
  const pct = Math.round(pileLengthMult * 100);
  const sl = document.getElementById('pileLengthSlider');
  const lb = document.getElementById('pileLengthVal');
  if (sl) sl.value = String(pct);
  if (lb) lb.textContent = `${pct}%`;
  syncActiveLayerHeights();
}

function applyPileGrainValue(val) {
  pileGrainMult = Math.max(0.6, Math.min(1.6, Number(val) || 1.0));
  sharedUniforms.uPileGrain.value = pileGrainMult;
  const pct = Math.round(pileGrainMult * 100);
  const sl = document.getElementById('pileGrainSlider');
  const lb = document.getElementById('pileGrainVal');
  if (sl) sl.value = String(pct);
  if (lb) lb.textContent = `${pct}%`;
}

function applySheenMultValue(val) {
  sheenMultVal = Math.max(0.3, Math.min(1.8, Number(val) || 1.0));
  sharedUniforms.uSheenMult.value = sheenMultVal;
  const pct = Math.round(sheenMultVal * 100);
  const sl = document.getElementById('sheenMultSlider');
  const lb = document.getElementById('sheenMultVal');
  if (sl) sl.value = String(pct);
  if (lb) lb.textContent = `${pct}%`;
}

function applyStageEnvironment(stageCfg) {
  const st = stageCfg || DEFAULT_STAGE_CONFIG;
  currentLightPreset = LIGHT_PRESETS[st.light] ? st.light : 'morning';
  sunAngleDeg = Number.isFinite(Number(st.sunAngle)) ? Number(st.sunAngle) : 38;
  applyReliefValue(st.relief ?? 1.0);
  applyPileLengthValue(st.pileLength ?? 1.0);
  applyPileGrainValue(st.pileGrain ?? 1.0);
  applySheenMultValue(st.sheenMult ?? 1.0);

  document.querySelectorAll('[data-light]').forEach(b => {
    b.classList.toggle('active', b.dataset.light === currentLightPreset);
  });
  const sunSl = document.getElementById('sunAngleSlider');
  const sunLb = document.getElementById('sunVal');
  if (sunSl) sunSl.value = String(Math.round(sunAngleDeg));
  if (sunLb) sunLb.textContent = `${Math.round(sunAngleDeg)}°`;

  updateLighting();
  syncContactShadowOffset();

  const targetFloor = FLOOR_PRESETS[st.floor] ? st.floor : 'terrazzo';
  if (targetFloor !== currentFloorPreset || !floorMat.map) {
    applyFloorPreset(targetFloor, false).catch(err => console.warn('[Floor] Stage apply failed:', err));
  } else {
    document.querySelectorAll('[data-floor]').forEach(b => {
      b.classList.toggle('active', b.dataset.floor === targetFloor);
    });
  }
}

let showRugSeq = 0;
async function showRug(index, opts = {}) {
  const reqSeq = ++showRugSeq;
  const animatePop = opts.animatePop !== false;
  const preserveEnv = Boolean(opts.preserveEnv);
  const rug = RUGS[index];
  if (!rug) return;
  activeRugIndex = index;
  activeRugThickness = rug.thickness;

  const stage = getEffectiveStage(rug);
  if (!preserveEnv) {
    workingStage = { ...stage };
    stageDirty = false;
    applyStageEnvironment(workingStage);
    if (typeof syncStageAuthorUI === 'function') syncStageAuthorUI();
  }

  updateInfoUI(rug, index);

  const [assets, detail] = await Promise.all([
    ensureRugAssets(rug),
    ensureDetailPipeline(rug.pipeline),
    ensureOverlockMaps()
  ]);
  if (reqSeq !== showRugSeq) return;
  if (!detail) return;

  clearRugRoot();

  // Build unified organic 3D perimeter contour shared across Backing + 3D Binding Collar + Top Pile
  const contour = buildRugContour(rug, assets.contourUVs);

  // Auto-compute front-right edge focus target for die-cut rugs from their real 3D contour!
  if (!rug.edgeLookAt && contour.stations.length) {
    let best = contour.stations[0];
    let bestScore = -Infinity;
    for (const s of contour.stations) {
      const score = s.x * 0.85 + s.z;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    rug.edgeLookAt = [
      best.x - best.ox * 0.14,
      rug.thickness * 0.36,
      best.z - best.oz * 0.14
    ];
  }

  // 1A. Unshifted 360-degree tight contact occlusion crease directly under the tucked binding collar
  const creaseW = rug.isShaped ? rug.width * 1.024 : (rug.width + rug.bindingRadius * 1.2) / 0.875;
  const creaseD = rug.isShaped ? rug.depth * 1.024 : (rug.depth + rug.bindingRadius * 1.2) / 0.875;
  const baseCreaseMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(creaseW, creaseD),
    new THREE.MeshBasicMaterial({
      map: assets.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.68
    })
  );
  baseCreaseMesh.rotation.x = -Math.PI / 2;
  baseCreaseMesh.position.y = 0.0012;
  rugRoot.add(baseCreaseMesh);

  // 1B. Sun-tracked soft ambient penumbra shadow
  const contactW = rug.isShaped ? rug.width * 1.032 : (rug.width + rug.bindingRadius * 1.6) / 0.875;
  const contactD = rug.isShaped ? rug.depth * 1.032 : (rug.depth + rug.bindingRadius * 1.6) / 0.875;
  const contactMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(contactW, contactD),
    new THREE.MeshBasicMaterial({
      map: assets.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.40
    })
  );
  contactMesh.rotation.x = -Math.PI / 2;
  contactMesh.position.y = 0.0010;
  activeContactMesh = contactMesh;
  syncContactShadowOffset();
  rugRoot.add(contactMesh);

  // 2. Recessed Dark Woven Anti-Slip Canvas Backing Plate (visible at low angles + casts grounded floor shadow!)
  const backingMesh = buildBackingMesh(rug, contour);
  rugRoot.add(backingMesh);

  // 3. True Multi-Part 3D Swept Overlock / Whipstitch Binding Collar (with real undercut + twisted yarn maps!)
  const bindingGeo = buildBindingCollarGeometry(rug, contour);
  const bindingMat = new THREE.ShaderMaterial({
    vertexShader: BINDING_VERT,
    fragmentShader: BINDING_FRAG,
    uniforms: {
      uAlbedo: { value: assets.albedo },
      uOverlockAlbedo: { value: overlockCache.albedo },
      uOverlockHeight: { value: overlockCache.height },
      uOverlockNormal: { value: overlockCache.normal },
      uThickness: { value: rug.thickness },
      uReliefMult: sharedUniforms.uReliefMult,
      uPileLength: sharedUniforms.uPileLength,
      uStitchBump: { value: rug.stitchBump },
      uMatType: { value: rug.matType },
      uSheen: { value: rug.sheen },
      uSheenMult: sharedUniforms.uSheenMult,
      uSheenColor: { value: rug.sheenColor },
      uLightDir: sharedUniforms.uLightDir,
      uLightColor: sharedUniforms.uLightColor,
      uLightIntensity: sharedUniforms.uLightIntensity,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uAmbientIntensity: sharedUniforms.uAmbientIntensity
    },
    side: THREE.FrontSide,
    shadowSide: THREE.DoubleSide
  });
  const bindingMesh = new THREE.Mesh(bindingGeo, bindingMat);
  bindingMesh.castShadow = true;
  rugRoot.add(bindingMesh);

  // 4. Sculpted Top Pile Mesh (tucks cleanly INSIDE the inner shoulder of the 3D binding collar!)
  const segX = rug.isShaped ? 200 : 220;
  const segZ = rug.isShaped ? 200 : 148;
  const topW = rug.isShaped ? rug.width : rug.width - rug.bindingRadius * 0.45;
  const topD = rug.isShaped ? rug.depth : rug.depth - rug.bindingRadius * 0.45;
  const rugGeo = new THREE.PlaneGeometry(topW, topD, segX, segZ);
  rugGeo.rotateX(-Math.PI / 2);

  if (!rug.isShaped) {
    const pos = rugGeo.attributes.position;
    const uvAttr = rugGeo.attributes.uv;
    const hx = topW * 0.5;
    const hz = topD * 0.5;
    const cr = Math.max(0.015, rug.cornerRadius * topD);
    const innerX = hx - cr;
    const innerZ = hz - cr;
    for (let i = 0; i < pos.count; i++) {
      let px = pos.getX(i);
      let pz = pos.getZ(i);
      const ax = Math.abs(px);
      const az = Math.abs(pz);
      if (ax > innerX && az > innerZ) {
        const u = (ax - innerX) / cr;
        const v = (az - innerZ) / cr;
        const ex = u * Math.sqrt(Math.max(0, 1 - 0.5 * v * v));
        const ez = v * Math.sqrt(Math.max(0, 1 - 0.5 * u * u));
        px = Math.sign(px) * (innerX + ex * cr);
        pz = Math.sign(pz) * (innerZ + ez * cr);
      }
      // Sync subtle organic edge wave seamlessly with the 3D binding collar!
      if (rug.bindingOrganic > 0) {
        const rx = Math.abs(px) / hx;
        const rz = Math.abs(pz) / hz;
        const edgeWeight = Math.max(0, Math.min(1, (Math.max(rx, rz) - 0.45) / 0.55));
        if (edgeWeight > 0) {
          const smoothW = edgeWeight * edgeWeight * (3 - 2 * edgeWeight);
          const wave = organicEdgeDisplacement(px, pz, rug.bindingOrganic) * smoothW;
          const len = Math.hypot(px / hx, pz / hz) || 1;
          px += (px / hx / len) * wave;
          pz += (pz / hz / len) * wave;
        }
      }
      pos.setX(i, px);
      pos.setZ(i, pz);
      uvAttr.setXY(i, px / topW + 0.5, -pz / topD + 0.5);
    }
    pos.needsUpdate = true;
    uvAttr.needsUpdate = true;
  }

  const napSurface = getOrCreateNapSurface(rug, topW, topD);
  activeNapSurface = napSurface;
  activeAlphaSampler = rug.isShaped ? getAlphaSampler(assets.alpha) : null;
  const inForge = document.getElementById('customRugDrawer')?.classList.contains('open');
  const startClean = Boolean(inForge) || (IS_STUDIO_MODE && studioDesignTab === 'material');
  const washSurface = getOrCreateWashSurface(rug, topW, topD, activeAlphaSampler, startClean, stage);
  activeWashSurface = washSurface;

  // Mount this rug's 3D physical solid debris field cleanly inside sibling debrisRoot!
  while (debrisRoot.children.length > 0) debrisRoot.remove(debrisRoot.children[0]);
  activeDebrisField = getOrCreateDebrisField(rug, topW, topD, activeAlphaSampler, startClean, stage);
  activeDebrisField.setInspectMode(uvInspectEnabled);
  debrisRoot.add(activeDebrisField.group);
  washTools3D.resetVacuumBin();
  if (IS_STUDIO_MODE) {
    if (startClean || rug.isDraft) {
      activeWashSurface.resetClean();
      activeDebrisField.clearAll();
    } else {
      applyStageDirtToRug(workingStage);
    }
  } else {
    initRugSession(rug, false);
    spotPulseAnim.active = false;
    spotGuideGroup.visible = false;
  }
  recomputeActiveWashStats();
  syncWashProgressUI(false);

  const rugMat = new THREE.ShaderMaterial({
    vertexShader: RUG_VERT,
    fragmentShader: RUG_FRAG,
    uniforms: {
      uAlbedo: { value: assets.albedo },
      uNormal: { value: assets.normal },
      uAlpha: { value: assets.alpha || dummyWhiteTex },
      uHeightMap: { value: assets.height || dummyWhiteTex },
      uHasHeightMap: { value: assets.height ? 1.0 : 0.0 },
      uGoldMask: { value: assets.goldMask || dummyBlackTex },
      uDetailHeight: { value: detail.height },
      uDetailNormal: { value: detail.normal },
      uNapMap: { value: napSurface.texture },
      uNapTexSize: { value: NAP_TEX_SIZE },
      uWashMap: { value: washSurface.texture },
      uWashTexSize: { value: WASH_TEX_SIZE },
      uWashPad: { value: washSurface.state.washPad || 0.0 },
      uDirtMap: { value: washSurface.dirtTexture },
      uSoilMap: { value: sharedSoilAlbedo },
      uSoilNormalMap: { value: sharedSoilNormal },

      uIsShaped: { value: rug.isShaped ? 1.0 : 0.0 },
      uMatType: { value: rug.matType },
      uAspect: { value: topW / topD },
      uThickness: { value: rug.thickness },
      uCornerRadius: { value: rug.cornerRadius },
      uBevelWidth: { value: rug.bevelWidth },
      uEdgeFuzz: { value: rug.edgeFuzz },
      uReliefMult: sharedUniforms.uReliefMult,
      uPileLength: sharedUniforms.uPileLength,
      uPileGrain: sharedUniforms.uPileGrain,
      uSheenMult: sharedUniforms.uSheenMult,
      uBrushPos: sharedUniforms.uBrushPos,
      uBrushRadius: sharedUniforms.uBrushRadius,
      uBrushPress: sharedUniforms.uBrushPress,
      uInspectMode: sharedUniforms.uInspectMode,
      uTime: sharedUniforms.uTime,
      uSweepProgress: sharedUniforms.uSweepProgress,
      uSweepStrength: sharedUniforms.uSweepStrength,
      uDetailRepeat: { value: new THREE.Vector2(rug.detailRepeat[0], rug.detailRepeat[1]) },
      uPomScale: { value: rug.pomScale },
      uDetailNormalStr: { value: rug.detailNormalStr },
      uMacroNormalStr: { value: rug.macroNormalStr },
      uDetailAoStr: { value: rug.detailAoStr },
      uSheen: { value: rug.sheen },
      uSheenColor: { value: rug.sheenColor },
      uTextileAmt: { value: rug.textileAmt || 0.0 },

      uLightDir: sharedUniforms.uLightDir,
      uLightColor: sharedUniforms.uLightColor,
      uLightIntensity: sharedUniforms.uLightIntensity,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uAmbientIntensity: sharedUniforms.uAmbientIntensity
    },
    side: THREE.DoubleSide
  });

  const rugMesh = new THREE.Mesh(rugGeo, rugMat);
  rugMesh.position.y = 0.0015;
  activeRugMesh = rugMesh;
  rugRoot.add(rugMesh);

  // Dedicated 3D Flowing Liquid Water Sheet, Ripples, Caustics & Floor Spillover Puddles (Topic 2!)
  activeWaterSheet = createWaterSheet(THREE, {
    widthWorld: topW,
    depthWorld: topD,
    washSurface,
    alphaTex: assets.alpha || dummyWhiteTex,
    isShaped: Boolean(rug.isShaped),
    aspect: topW / topD,
    cornerRadius: rug.cornerRadius,
    pileBaseY: getEffectivePileTopY(rug.thickness, 0.87),
    sharedUniforms
  });
  rugRoot.add(activeWaterSheet.mesh);

  // Dedicated Continuous 3D Volumetric Soap-Foam Blanket (floats cleanly ON TOP of the flowing water sheet!)
  activeFoamBlanket = createFoamBlanket(THREE, {
    widthWorld: topW,
    depthWorld: topD,
    washSurface,
    alphaTex: assets.alpha || dummyWhiteTex,
    isShaped: Boolean(rug.isShaped),
    aspect: topW / topD,
    cornerRadius: rug.cornerRadius,
    pileBaseY: getEffectivePileTopY(rug.thickness, 0.88),
    sharedUniforms
  });
  rugRoot.add(activeFoamBlanket.mesh);

  if (rug.hasFringe) {
    const fringes = await createFringesGroup(rug.width, rug.depth);
    if (reqSeq !== showRugSeq) {
      fringes.traverse(c => { if (c.geometry) c.geometry.dispose(); });
      return;
    }
    fringes.traverse(c => { c.userData.sharedMaterial = true; });
    rugRoot.add(fringes);
  }

  // Sync camera focus & auto-fit distance cleanly for portrait, square, and landscape rugs!
  const activeCamBtn = document.querySelector('[data-cam].active');
  const activeCamKey = activeCamBtn?.dataset.cam;
  const desiredCam = (stage.defaultCam === 'top' || stage.defaultCam === 'front') ? stage.defaultCam : 'front';
  if (IS_STUDIO_MODE && activeCamKey === 'edge' && rug.edgeLookAt) {
    camState.targetLookX = rug.edgeLookAt[0];
    camState.targetLookY = rug.edgeLookAt[1];
    camState.targetLookZ = rug.edgeLookAt[2];
  } else if (!preserveEnv && !(IS_STUDIO_MODE && (activeCamKey === 'macro' || activeCamKey === 'edge'))) {
    const p = CAM_PRESETS[desiredCam];
    camState.targetTheta = p.theta;
    camState.targetPhi = p.phi;
    camState.targetRadius = computeFitRadius(rug, p.phi);
    camState.targetLookX = 0;
    camState.targetLookY = 0.05;
    camState.targetLookZ = 0;
    document.querySelectorAll('[data-cam]').forEach(b => {
      b.classList.toggle('active', b.dataset.cam === desiredCam);
    });
  } else if (activeCamKey === 'front' || activeCamKey === 'top') {
    camState.targetRadius = computeFitRadius(rug, CAM_PRESETS[activeCamKey].phi);
    camState.targetLookX = 0;
    camState.targetLookY = 0.05;
    camState.targetLookZ = 0;
  }

  if (animatePop) {
    rugPopAnim = 0;
  } else {
    rugPopAnim = 1;
    rugRoot.scale.set(1, 1, 1);
  }
  if (!IS_STUDIO_MODE) {
    captureBeforeSnapshotForCurrentRug();
  }
}

// =========================================================
// 8. AUTO-FIT CAMERA + FULL ORBIT, PAN & MACRO ZOOM CONTROLS
//    - Left drag: Orbit (or Pan when '🖐️ 拖移' is toggled on)
//    - Right drag / Middle drag / Shift+Left / Space+Left: Pan
//    - Wheel / Two-finger pinch: Zoom (up to 14.5 for tall rugs)
// =========================================================
const CAM_PRESETS = {
  front: { theta: 0.0,  phi: 0.64, radius: 6.15, autoFit: true, look: [0, 0.05, 0] },
  top:   { theta: 0.0,  phi: 0.03, radius: 6.55, autoFit: true, look: [0, 0.05, 0] },
  macro: { theta: 0.0,  phi: 0.88, radius: 2.35, autoFit: false, look: [0, 0.05, 0] },
  edge:  { theta: 0.56, phi: 1.08, radius: 1.08, autoFit: false, look: null }
};

function computeFitRadius(rug, phi) {
  if (!rug) return 6.4;
  const halfV = Math.tan((camera.fov * Math.PI) / 360);
  const aspect = Math.max(0.65, camera.aspect || 1.5);
  const padW = rug.width + (rug.hasFringe ? 0.62 : 0.36);
  const padD = rug.depth + 0.36;
  const apparentH = padD * Math.max(0.45, Math.cos(phi)) + rug.thickness * 1.5;
  const rV = (apparentH * 0.63) / halfV;
  const rH = (padW * 0.68) / (halfV * aspect);
  return Math.max(5.8, Math.min(13.2, Math.max(rV, rH)));
}

const camState = {
  theta: CAM_PRESETS.front.theta,
  phi: CAM_PRESETS.front.phi,
  radius: CAM_PRESETS.front.radius,
  lookX: 0, lookY: 0.05, lookZ: 0,
  targetTheta: CAM_PRESETS.front.theta,
  targetPhi: CAM_PRESETS.front.phi,
  targetRadius: CAM_PRESETS.front.radius,
  targetLookX: 0, targetLookY: 0.05, targetLookZ: 0
};

// =========================================================
// 8B. STEP 2: 3D TACTILE SPA TOOLS + NAP BRUSHING + ASMR AUDIO
// =========================================================
const asmrAudio = createAsmrAudioEngine();
let activeTool = 'brush'; // 'view' | 'palm' | 'brush' | 'comb'
let brushSizeKey = 'md';  // 'sm' | 'md' | 'lg'

const raycaster = new THREE.Raycaster();
const ndcPointer = new THREE.Vector2();

const spaToolVis = createGroomTools3D(THREE, scene);
const washTools3D = createWashTools3D(THREE, scene, sharedUniforms);

let studioMode = 'wash'; // 'wash' | 'groom'
let lastWashTool = 'vacuum';
let lastGroomTool = 'brush';
activeTool = IS_STUDIO_MODE ? 'view' : 'vacuum';

function isWashTool(k) { return Boolean(WASH_TOOLS[k]); }
function isGroomTool(k) { return Boolean(BRUSH_TOOLS[k]); }

const brushRuntime = {
  hovering: false,
  pressing: false,
  worldX: 0,
  worldZ: 0,
  curUv: null,
  lastDirX: 0,
  lastDirZ: -1,
  targetYaw: 0,
  yaw: 0,
  targetTilt: 0,
  tilt: 0,
  pressAmt: 0,
  lastUv: null,
  lastTime: 0,
  lastWorld: null,
  statsTimer: 0
};

function getActiveBrushRadius() {
  const tool = WASH_TOOLS[activeTool] || BRUSH_TOOLS[activeTool] || BRUSH_TOOLS.brush;
  const mult = BRUSH_SIZE_MULTS[brushSizeKey] || 1.0;
  return tool.radiusWorld * mult;
}

function setActiveToolVisShown(show) {
  if (!show || activeTool === 'view') {
    spaToolVis.root.visible = false;
    washTools3D.root.visible = false;
    return;
  }
  spaToolVis.root.visible = isGroomTool(activeTool);
  washTools3D.root.visible = isWashTool(activeTool);
}

function syncSpaToolVisibility() {
  const isInteractive = activeTool !== 'view';
  const r = getActiveBrushRadius();
  sharedUniforms.uBrushRadius.value = r;

  spaToolVis.palmGroup.visible = activeTool === 'palm';
  spaToolVis.brushGroup.visible = activeTool === 'brush';
  spaToolVis.combGroup.visible = activeTool === 'comb';
  spaToolVis.root.scale.setScalar(r);

  washTools3D.setActiveWashTool(activeTool, r);

  if (!isInteractive) {
    setActiveToolVisShown(false);
    brushRuntime.hovering = false;
    brushRuntime.pressing = false;
  } else if (brushRuntime.hovering) {
    setActiveToolVisShown(true);
  }
}
syncSpaToolVisibility();

const rugHorizonPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const planeHitPt = new THREE.Vector3();

function projectPointerToRugPlane(clientX, clientY) {
  if (!activeNapSurface) return null;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  ndcPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndcPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndcPointer, camera);

  const pileTopY = getEffectivePileTopY(activeRugThickness, 0.92);
  rugHorizonPlane.constant = -pileTopY;
  if (!raycaster.ray.intersectPlane(rugHorizonPlane, planeHitPt)) return null;

  const topW = activeNapSurface.state.widthWorld;
  const topD = activeNapSurface.state.depthWorld;
  const u = planeHitPt.x / topW + 0.5;
  const v = -planeHitPt.z / topD + 0.5;
  const brushR = getActiveBrushRadius();

  // Generous outer apron so users can naturally start brushing/squeegeeing OUTSIDE any edge and sweep inward!
  const apronMargin = brushR + 0.95;
  const insideApron =
    Math.abs(planeHitPt.x) <= topW * 0.5 + apronMargin &&
    Math.abs(planeHitPt.z) <= topD * 0.5 + apronMargin;

  const isSpillTool = activeTool === 'foam' || activeTool === 'scrub' || activeTool === 'rinse' || activeTool === 'squeegee';
  const reachMult = isSpillTool ? 1.15 : 0.88;
  let overlapsRug =
    Math.abs(planeHitPt.x) <= topW * 0.5 + brushR * reachMult &&
    Math.abs(planeHitPt.z) <= topD * 0.5 + brushR * reachMult;

  if (overlapsRug && activeAlphaSampler) {
    const probeSpan = isSpillTool ? 0.92 : 0.55;
    const ru = (brushR * probeSpan) / Math.max(0.1, topW);
    const rv = (brushR * probeSpan) / Math.max(0.1, topD);
    const probe = (pu, pv) =>
      pu >= 0 && pu <= 1 && pv >= 0 && pv <= 1 && activeAlphaSampler(pu, pv) >= 0.45;
    overlapsRug =
      probe(u, v) ||
      probe(u - ru, v) || probe(u + ru, v) ||
      probe(u, v - rv) || probe(u, v + rv);
  }

  return {
    x: planeHitPt.x,
    z: planeHitPt.z,
    u,
    v,
    insideApron,
    overlapsRug
  };
}

const HUD_HOVER_SELECTORS = [
  '.play-rack-card',
  '#playUvBtn',
  '#playResetWashBtn',
  '.play-top-right',
  '.play-brand-pill',
  '#playStatusHud',
  '.left-rail .rug-rail-box',
  '.rail-reopen-btn',
  '.studio-controls'
];
const HUD_HOVER_ELEMENTS = HUD_HOVER_SELECTORS
  .map(sel => document.querySelector(sel))
  .filter(Boolean);

function isPointerNearHudChrome(clientX, clientY, marginPx = 22) {
  if (milestoneUI.isAnyModalOpen()) {
    return true;
  }
  for (let i = 0; i < HUD_HOVER_ELEMENTS.length; i++) {
    const el = HUD_HOVER_ELEMENTS[i];
    if (el.offsetParent === null) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (
      clientX >= r.left - marginPx &&
      clientX <= r.right + marginPx &&
      clientY >= r.top - marginPx &&
      clientY <= r.bottom + marginPx
    ) {
      return true;
    }
  }
  return false;
}

function releaseHoverForHud() {
  if (dragMode !== 'brush') {
    brushRuntime.hovering = false;
    setActiveToolVisShown(false);
    canvas.style.cursor = 'default';
  }
}

HUD_HOVER_ELEMENTS.forEach(el => {
  el.addEventListener('pointerenter', releaseHoverForHud);
});

function refreshCanvasCursor() {
  if (panModeToggle || spaceHeld) {
    canvas.style.cursor = dragMode === 'pan' ? 'grabbing' : 'move';
  } else if (activeTool !== 'view' && (brushRuntime.hovering || dragMode === 'brush')) {
    canvas.style.cursor = activeTool === 'palm' ? 'pointer' : 'none';
  } else {
    canvas.style.cursor = dragMode === 'orbit' ? 'grabbing' : 'default';
  }
}

let panModeToggle = false;
let spaceHeld = false;
let dragMode = null; // 'brush' | 'orbit' | 'pan' | null
let lastX = 0, lastY = 0;
const activePointers = new Map();
let lastPinchDist = 0;
let lastPinchMid = null;

function panCameraByPixels(dx, dy) {
  const rug = RUGS[activeRugIndex] || { width: 4.5, depth: 3.0 };
  const halfV = Math.tan((camera.fov * Math.PI) / 360);
  const viewH = Math.max(260, stageWrap.clientHeight);
  const worldPerPx = (2 * camState.radius * halfV) / viewH;

  const cosT = Math.cos(camState.theta);
  const sinT = Math.sin(camState.theta);
  const rightX = cosT, rightZ = -sinT;
  const fwdX = -sinT, fwdZ = -cosT;
  const tiltBoost = 1 / Math.max(0.42, Math.cos(camState.phi));

  camState.targetLookX += (-rightX * dx + fwdX * dy * Math.min(1.85, tiltBoost)) * worldPerPx;
  camState.targetLookZ += (-rightZ * dx + fwdZ * dy * Math.min(1.85, tiltBoost)) * worldPerPx;

  const maxX = rug.width * 0.68 + 0.5;
  const maxZ = rug.depth * 0.68 + 0.5;
  camState.targetLookX = Math.max(-maxX, Math.min(maxX, camState.targetLookX));
  camState.targetLookZ = Math.max(-maxZ, Math.min(maxZ, camState.targetLookZ));
}

canvas.addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('keydown', e => {
  if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT') {
    spaceHeld = true;
    refreshCanvasCursor();
  }
});
window.addEventListener('keyup', e => {
  if (e.code === 'Space') {
    spaceHeld = false;
    refreshCanvasCursor();
  }
});

canvas.addEventListener('pointerleave', () => {
  if (dragMode !== 'brush') {
    brushRuntime.hovering = false;
    setActiveToolVisShown(false);
    refreshCanvasCursor();
  }
});

window.addEventListener('blur', () => {
  activePointers.clear();
  dragMode = null;
  brushRuntime.hovering = false;
  brushRuntime.pressing = false;
  setActiveToolVisShown(false);
  asmrAudio.stopStroke();
  refreshCanvasCursor();
});

canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 1) {
    const isInteractive = activeTool !== 'view';
    const wantPan = panModeToggle || spaceHeld || e.shiftKey || e.button === 1 || (!isInteractive && e.button === 2);
    const wantOrbitRight = isInteractive && e.button === 2 && !e.shiftKey;

    lastX = e.clientX;
    lastY = e.clientY;

    if (wantPan) {
      dragMode = 'pan';
    } else if (wantOrbitRight) {
      dragMode = 'orbit';
    } else if (isInteractive && e.button === 0) {
      const hit = projectPointerToRugPlane(e.clientX, e.clientY);
      if (hit && hit.insideApron) {
        dragMode = 'brush';
        asmrAudio.ensureContext();
        brushRuntime.hovering = true;
        brushRuntime.pressing = hit.overlapsRug;
        brushRuntime.worldX = hit.x;
        brushRuntime.worldZ = hit.z;
        brushRuntime.curUv = { u: hit.u, v: hit.v };
        brushRuntime.lastUv = { u: hit.u, v: hit.v };
        brushRuntime.lastWorld = { x: hit.x, z: hit.z };
        brushRuntime.lastTime = performance.now();
        sharedUniforms.uBrushPos.value.set(hit.x, hit.z);
        setActiveToolVisShown(true);

        // Instant click spray/suction burst for vacuum / foam / scrub / rinse / dryer!
        if (hit.overlapsRug && isWashTool(activeTool) && activeWashSurface && activeTool !== 'squeegee') {
          const sizeMult = BRUSH_SIZE_MULTS[brushSizeKey] || 1.0;
          activeWashSurface.applyTool(hit.u, hit.v, hit.u, hit.v, activeTool, sizeMult, 0.025);
          recomputeActiveWashStats();
          syncWashProgressUI(true);
        }
      } else {
        dragMode = 'orbit';
      }
    } else {
      dragMode = 'orbit';
    }
    refreshCanvasCursor();
  } else if (activePointers.size === 2) {
    if (dragMode === 'brush') {
      brushRuntime.pressing = false;
      asmrAudio.stopStroke();
    }
    dragMode = null;
    const pts = Array.from(activePointers.values());
    lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    lastPinchMid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
  }
});

canvas.addEventListener('pointermove', e => {
  // Hover tracking: show 3D tool & hide OS cursor ONLY while actually over the rug and away from HUD toolbars!
  if (activeTool !== 'view' && activePointers.size === 0 && !panModeToggle && !spaceHeld) {
    const hit = projectPointerToRugPlane(e.clientX, e.clientY);
    const nearHud = isPointerNearHudChrome(e.clientX, e.clientY);
    if (hit && hit.overlapsRug && !nearHud) {
      brushRuntime.hovering = true;
      brushRuntime.worldX = hit.x;
      brushRuntime.worldZ = hit.z;
      brushRuntime.curUv = { u: hit.u, v: hit.v };
      setActiveToolVisShown(true);
    } else {
      brushRuntime.hovering = false;
      setActiveToolVisShown(false);
    }
    refreshCanvasCursor();
    return;
  }

  if (!activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 1 && dragMode === 'brush') {
    const hit = projectPointerToRugPlane(e.clientX, e.clientY);
    if (hit && activeNapSurface) {
      brushRuntime.hovering = true;
      brushRuntime.pressing = hit.overlapsRug;
      brushRuntime.worldX = hit.x;
      brushRuntime.worldZ = hit.z;
      brushRuntime.curUv = { u: hit.u, v: hit.v };
      sharedUniforms.uBrushPos.value.set(hit.x, hit.z);
      setActiveToolVisShown(true);

      const now = performance.now();
      const dtSec = Math.max(0.004, (now - (brushRuntime.lastTime || now)) / 1000);
      const sizeMult = BRUSH_SIZE_MULTS[brushSizeKey] || 1.0;

      if (brushRuntime.lastUv && brushRuntime.lastWorld) {
        const vx = hit.x - brushRuntime.lastWorld.x;
        const vz = hit.z - brushRuntime.lastWorld.z;
        const movedW = Math.hypot(vx, vz);

        if (movedW > 0.0025) {
          const dirX = vx / movedW;
          const dirZ = vz / movedW;
          brushRuntime.lastDirX = dirX;
          brushRuntime.lastDirZ = dirZ;
          brushRuntime.targetYaw = Math.atan2(vx, vz);
          const speed = movedW / dtSec;
          brushRuntime.targetTilt = hit.overlapsRug ? Math.min(0.24, speed * 0.04) : 0.06;

          if (hit.overlapsRug) {
            const rug = RUGS[activeRugIndex];
            const panX = rug ? hit.x / Math.max(0.8, rug.width * 0.5) : 0;

            if (isWashTool(activeTool) && activeWashSurface) {
              const res = activeWashSurface.applyTool(
                brushRuntime.lastUv.u,
                brushRuntime.lastUv.v,
                hit.u,
                hit.v,
                activeTool,
                sizeMult,
                dtSec
              );
              // Squeegee, vacuum, and warm blow-dryer all visibly groom/fluff the carpet pile!
              if (activeTool === 'squeegee' || activeTool === 'vacuum' || activeTool === 'dryer') {
                activeNapSurface.stampStroke(
                  brushRuntime.lastUv.u,
                  brushRuntime.lastUv.v,
                  hit.u,
                  hit.v,
                  'palm',
                  sizeMult * (activeTool === 'vacuum' ? 1.04 : (activeTool === 'dryer' ? 0.96 : 0.88)),
                  activeTool === 'dryer' ? 0.42 : (activeTool === 'vacuum' ? 0.92 : 0.75)
                );
              }
              const pileY = 0.004 + activeRugThickness * reliefMult;
              if (activeTool === 'squeegee') {
                const surge = Math.min(1.0, res.pushedAmount * 4.5);
                const dirtyRatio = res.pushedAmount > 0.001 ? Math.min(1.0, res.dirtyLoad / Math.max(0.02, res.pushedAmount)) : 0;
                washTools3D.setSqueegeeWave(surge, dirtyRatio);
                if (res.pushedAmount > 0.0015) {
                  washTools3D.spawnParticles('squeegee', hit.x, pileY, hit.z, dirX, dirZ, surge > 0.25 ? 4 : 2);
                }
              } else if (activeTool === 'dryer') {
                // Visible rising white evaporating steam clouds while drying damp carpet; golden air motes once dry!
                if (res.pushedAmount > 0.0008) {
                  washTools3D.spawnParticles('steam', hit.x, pileY, hit.z, dirX, dirZ, 3);
                } else {
                  washTools3D.spawnParticles('dryer', hit.x, pileY, hit.z, dirX, dirZ, 1);
                }
              } else if (res.needsFoam) {
                // Dry rotary brushing naturally loosens dry dust & brittle mud without generating fake soap foam
                if (res.pushedAmount > 0.0006) {
                  washTools3D.spawnParticles('vacuum', hit.x, pileY, hit.z, dirX, dirZ, 1);
                }
              } else if (res.needsSoap) {
                // Water-only wet scrubbing loosens mud & grime with subtle water droplets (no fake soap foam)
                washTools3D.spawnParticles('rinse', hit.x, pileY, hit.z, dirX, dirZ, 1);
              } else if (activeTool === 'vacuum' && res.wetFoamLoad > 0.025) {
                // Wet/dry vacuum draws up surface foam & puddles with subtle intake mist
                washTools3D.spawnParticles('foam', hit.x, pileY, hit.z, -dirX, -dirZ, 1);
              } else {
                washTools3D.spawnParticles(activeTool, hit.x, pileY, hit.z, dirX, dirZ, activeTool === 'rinse' ? 4 : 2);
              }
              asmrAudio.updateWashTool({
                toolKey: activeTool,
                speed,
                intensity: Math.max(res.pushedAmount * 4.5, res.dirtyLoad),
                wetLoad: Math.min(1.0, (res.wetFoamLoad || 0) * 4.2),
                panX
              });
            } else {
              activeNapSurface.stampStroke(
                brushRuntime.lastUv.u,
                brushRuntime.lastUv.v,
                hit.u,
                hit.v,
                activeTool,
                sizeMult,
                1.0
              );
              asmrAudio.updateStroke({
                speed,
                matType: rug?.matType ?? 0,
                toolKey: activeTool,
                panX
              });
            }
          } else {
            asmrAudio.stopStroke();
          }
        }
      }
      brushRuntime.lastUv = { u: hit.u, v: hit.v };
      brushRuntime.lastWorld = { x: hit.x, z: hit.z };
      brushRuntime.lastTime = now;
    }
    return;
  }

  if (activePointers.size === 1 && dragMode) {
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (dragMode === 'pan') {
      panCameraByPixels(dx, dy);
    } else if (dragMode === 'orbit') {
      camState.targetTheta -= dx * 0.0065;
      camState.targetPhi = Math.max(0.03, Math.min(1.36, camState.targetPhi - dy * 0.0055));
    }
    clearCamPresetHighlight();
  } else if (activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const mid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
    if (lastPinchDist > 0) {
      camState.targetRadius = Math.max(0.65, Math.min(14.5, camState.targetRadius * (lastPinchDist / dist)));
    }
    if (lastPinchMid) {
      panCameraByPixels(mid.x - lastPinchMid.x, mid.y - lastPinchMid.y);
    }
    lastPinchDist = dist;
    lastPinchMid = mid;
    clearCamPresetHighlight();
  }
});

function endPointer(e) {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) { lastPinchDist = 0; lastPinchMid = null; }
  if (activePointers.size === 0) {
    if (dragMode === 'brush') {
      brushRuntime.pressing = false;
      brushRuntime.lastUv = null;
      brushRuntime.lastWorld = null;
      brushRuntime.targetTilt = 0;
      asmrAudio.stopStroke();
    }
    dragMode = null;
    if (typeof e?.clientX === 'number' && typeof e?.clientY === 'number') {
      const hit = projectPointerToRugPlane(e.clientX, e.clientY);
      const keepTool = Boolean(hit && hit.overlapsRug && !isPointerNearHudChrome(e.clientX, e.clientY));
      brushRuntime.hovering = keepTool;
      setActiveToolVisShown(keepTool);
    } else {
      brushRuntime.hovering = false;
      setActiveToolVisShown(false);
    }
    refreshCanvasCursor();
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('lostpointercapture', endPointer);

canvas.addEventListener('wheel', e => {
  e.preventDefault();
  camState.targetRadius = Math.max(0.65, Math.min(14.5, camState.targetRadius + e.deltaY * 0.0032));
  clearCamPresetHighlight();
}, { passive: false });

function clearCamPresetHighlight() {
  document.querySelectorAll('[data-cam]').forEach(b => b.classList.remove('active'));
}

// =========================================================
// 9. UI BINDINGS
// =========================================================
function updateInfoUI(rug, idx) {
  document.getElementById('infoName').textContent = rug.name;
  document.getElementById('infoMat').textContent = IS_STUDIO_MODE
    ? rug.materialTag
    : (PLAYER_MAT_LABELS[rug.pipeline] || '3D 手工毯');
  document.getElementById('infoDesc').textContent = rug.desc;
  document.getElementById('customInfoActions').classList.toggle('visible', IS_STUDIO_MODE && Boolean(rug.isCustom));
  document.querySelectorAll('.rug-card-btn[data-rug-index]').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.rugIndex) === idx);
  });
}

function buildRugDock() {
  const dock = document.getElementById('rugDock');
  dock.innerHTML = '';
  RUGS.forEach((r, idx) => {
    const effStage = getEffectiveStage(r);
    if (!IS_STUDIO_MODE && (r.isDraft || effStage.published === false)) {
      return;
    }
    const card = document.createElement('div');
    card.role = 'button';
    card.tabIndex = 0;
    card.dataset.rugIndex = String(idx);
    card.className = `rug-card-btn${idx === activeRugIndex ? ' active' : ''}`;

    let statusBadge = '';
    if (IS_STUDIO_MODE && !r.isDraft) {
      if (effStage.published === false) {
        statusBadge = '<span class="rug-status-pill draft">未上架</span>';
      } else if (hasSavedStageOverride(r.id)) {
        statusBadge = '<span class="rug-status-pill tuned">已调优</span>';
      }
    }
    const subTag = IS_STUDIO_MODE
      ? r.materialTag
      : (PLAYER_MAT_LABELS[r.pipeline] || '3D 手工毯');

    const prog = rugProgressMap.get(r.id);
    const badgeCls = !IS_STUDIO_MODE && prog
      ? (prog.done ? ' visible done' : (prog.pct > 0 ? ' visible' : ''))
      : '';
    const badgeTxt = prog?.done ? '✨ 已焕新' : (prog?.pct > 0 ? `${prog.pct}%` : '');
    const cleanBadgeHtml = !IS_STUDIO_MODE
      ? `<span class="rug-clean-badge${badgeCls}" data-rug-badge="${escapeHtml(r.id)}">${escapeHtml(badgeTxt)}</span>`
      : '';

    card.innerHTML = `
      ${cleanBadgeHtml}
      <img class="rug-thumb${r.isShaped ? ' shaped' : ''}" alt="" />
      <div>
        <div class="rug-btn-title">${escapeHtml(r.short)}${r.isDraft ? ' (预览中)' : ''}${statusBadge}</div>
        <div class="rug-btn-tag">${escapeHtml(subTag)}</div>
      </div>
    `;
    const thumbImg = card.querySelector('.rug-thumb');
    if (thumbImg) {
      thumbImg.src = r.thumb || r.albedo || '';
      thumbImg.alt = r.name || r.short || '地毯';
    }
    card.onclick = async () => {
      if (IS_STUDIO_MODE && forgeDrawer.classList.contains('open') && idx !== forgeState.targetIndex) {
        await cancelForgeDrawer({ restorePrev: false });
      }
      if (idx < RUGS.length) showRug(idx);
      if (!IS_STUDIO_MODE && window.innerWidth <= 720) {
        document.body.classList.add('rail-collapsed');
      }
    };
    card.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); }
    };

    if (IS_STUDIO_MODE && r.isCustom && !r.isDraft) {
      const acts = document.createElement('div');
      acts.className = 'rug-card-actions';

      const editMini = document.createElement('button');
      editMini.type = 'button';
      editMini.className = 'rug-mini-act';
      editMini.title = '重新编辑材质与厚度';
      editMini.textContent = '✏️';
      editMini.onclick = (e) => {
        e.stopPropagation();
        openForgeDrawer(idx);
      };

      const delMini = document.createElement('button');
      delMini.type = 'button';
      delMini.className = 'rug-mini-act danger';
      delMini.title = '删除此自定义地毯';
      delMini.textContent = '🗑️';
      delMini.onclick = (e) => {
        e.stopPropagation();
        deleteCustomRug(idx);
      };

      acts.appendChild(editMini);
      acts.appendChild(delMini);
      card.appendChild(acts);
    }

    dock.appendChild(card);
  });

  if (IS_STUDIO_MODE) {
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'rug-card-btn add-custom';
    addBtn.innerHTML = `
      <div class="rug-add-icon">＋</div>
      <div>
        <div class="rug-btn-title">自定义地毯</div>
        <div class="rug-btn-tag">上传实时预览</div>
      </div>
    `;
    addBtn.onclick = () => openForgeDrawer(null);
    dock.appendChild(addBtn);
  }
}

// =========================================================
// 9B. LIVE 3D PREVIEW CUSTOM RUG FORGE CONTROLLER
//     - Non-blocking left drawer: 3D canvas stays 100% live!
//     - Instant debounced re-forge on every material/slider change
//     - Full Create / Re-Edit / Delete / Cancel-Revert lifecycle
// =========================================================
const forgeDrawer = document.getElementById('customRugDrawer');
const forgeDropzone = document.getElementById('forgeDropzone');
const forgeFileInput = document.getElementById('forgeFileInput');
const forgePreviewImg = document.getElementById('forgePreviewImg');
const forgeFileMeta = document.getElementById('forgeFileMeta');
const forgeNameInput = document.getElementById('forgeNameInput');
const forgeThickSlider = document.getElementById('forgeThickSlider');
const forgeBindSlider = document.getElementById('forgeBindSlider');
const forgeReliefSlider = document.getElementById('forgeReliefSlider');
const forgeTextileSlider = document.getElementById('forgeTextileSlider');
const forgeGrainSlider = document.getElementById('forgeGrainSlider');
const forgeBgTolSlider = document.getElementById('forgeBgTolSlider');
const forgeBgTolWrap = document.getElementById('forgeBgTolWrap');
const forgeGoldChk = document.getElementById('forgeGoldChk');
const forgeFringeChk = document.getElementById('forgeFringeChk');
const forgeFringeWrap = document.getElementById('forgeFringeWrap');
const forgeOrganicChk = document.getElementById('forgeOrganicChk');
const forgeStatus = document.getElementById('forgeStatus');
const saveForgeBtn = document.getElementById('saveForgeBtn');
const deleteForgeBtn = document.getElementById('deleteForgeBtn');

let customRugSeq = 1;
let livePreviewTimer = null;
const forgeState = {
  mode: 'create',        // 'create' | 'edit'
  previousRugIndex: 0,   // restored on cancel in create mode
  targetIndex: null,     // index in RUGS currently previewing live
  originalSnapshot: null,// saved customParams snapshot for revert on cancel in edit mode
  dirty: false,
  img: null,
  preset: 'tufted',
  shape: 'rect'
};

function disposeBundleTextures(bundle) {
  if (!bundle || !bundle.isCustomBundle) return;
  ['albedo', 'normal', 'alpha', 'height', 'goldMask'].forEach(k => {
    if (bundle[k]?.dispose) bundle[k].dispose();
  });
  if (bundle.alpha && bundle.contactShadow?.dispose) {
    bundle.contactShadow.dispose();
  }
}

function collectCurrentForgeParams() {
  return {
    img: forgeState.img,
    name: forgeNameInput.value.trim() || `定制地毯 #${customRugSeq}`,
    preset: forgeState.preset,
    shape: forgeState.shape,
    thicknessMult: Number(forgeThickSlider.value) / 100,
    bindingMult: Number(forgeBindSlider.value) / 100,
    reliefStrMult: Number(forgeReliefSlider.value) / 100,
    textileAmt: Number(forgeTextileSlider.value) / 100,
    grainScale: Number(forgeGrainSlider.value) / 100,
    hasGoldMask: forgeGoldChk.checked,
    hasFringe: forgeFringeChk.checked,
    organicWave: forgeOrganicChk.checked,
    bgTolerance: Number(forgeBgTolSlider.value)
  };
}

function syncForgeUI() {
  document.querySelectorAll('[data-forge-preset]').forEach(b => {
    b.classList.toggle('active', b.dataset.forgePreset === forgeState.preset);
  });
  document.querySelectorAll('[data-forge-shape]').forEach(b => {
    b.classList.toggle('active', b.dataset.forgeShape === forgeState.shape);
  });
  const isDiecut = forgeState.shape === 'diecut';
  forgeBgTolWrap.style.display = isDiecut ? 'flex' : 'none';
  forgeFringeWrap.style.opacity = isDiecut ? '0.45' : '1';
  forgeFringeChk.disabled = isDiecut;
  if (isDiecut) forgeFringeChk.checked = false;

  document.getElementById('forgeTextileVal').textContent = `${forgeTextileSlider.value}%`;
  document.getElementById('forgeGrainVal').textContent = `${forgeGrainSlider.value}%`;
  document.getElementById('forgeThickVal').textContent = `${forgeThickSlider.value}%`;
  document.getElementById('forgeBindVal').textContent = `${forgeBindSlider.value}%`;
  document.getElementById('forgeReliefVal').textContent = `${forgeReliefSlider.value}%`;
  document.getElementById('forgeBgTolVal').textContent = `${forgeBgTolSlider.value}`;

  saveForgeBtn.disabled = !forgeState.img;
  saveForgeBtn.textContent = forgeState.mode === 'edit' ? '✅ 保存修改' : '✅ 保存入库';
  deleteForgeBtn.style.display = forgeState.mode === 'edit' ? 'inline-flex' : 'none';
}

async function applyLiveForge(params, { animatePop = false, markDraft = false } = {}) {
  if (!params?.img) return;
  const t0 = performance.now();

  let rugId;
  let idx = forgeState.targetIndex;
  if (idx !== null && RUGS[idx]) {
    rugId = RUGS[idx].id;
  } else {
    rugId = `custom_${customRugSeq++}`;
  }

  const { rugConfig, assetBundle, stats } = forgeCustomRug({
    ...params,
    id: rugId,
    THREE,
    maxAniso,
    getRoundedContactTex,
    makeShapedContactShadowTex
  });
  rugConfig.isDraft = Boolean(markDraft);

  if (rugCache.has(rugId)) {
    disposeBundleTextures(rugCache.get(rugId));
  }
  rugCache.set(rugId, assetBundle);

  if (idx !== null && RUGS[idx]) {
    RUGS[idx] = rugConfig;
  } else {
    RUGS.push(rugConfig);
    idx = RUGS.length - 1;
    forgeState.targetIndex = idx;
  }

  buildRugDock();
  await showRug(idx, { animatePop, preserveEnv: true });

  const ms = Math.round(performance.now() - t0);
  const extras = [];
  if (params.hasGoldMask) extras.push(`金线 ${stats.goldPct.toFixed(1)}%`);
  if (params.shape === 'diecut') extras.push(`主体 ${stats.fgPct.toFixed(0)}%`);
  forgeStatus.textContent = `✨ 实时 3D 预览已更新 (${ms}ms${extras.length ? ' · ' + extras.join(' · ') : ''})，可直接拖转右侧视角或点「锁边特写」`;
}

function scheduleLivePreview(delayMs = 110) {
  if (!forgeState.img) return;
  forgeState.dirty = true;
  clearTimeout(livePreviewTimer);
  forgeStatus.textContent = '⏳ 正在同步 3D 实时预览…';
  livePreviewTimer = setTimeout(() => {
    applyLiveForge(collectCurrentForgeParams(), {
      animatePop: false,
      markDraft: forgeState.mode === 'create'
    }).catch(err => {
      console.error(err);
      forgeStatus.textContent = '预览更新失败，请尝试换图或微调抠图容差';
    });
  }, delayMs);
}

function setForgeImage(img, fileLabel = '', triggerLive = true) {
  forgeState.img = img;
  forgePreviewImg.src = img.src;
  forgeDropzone.classList.add('has-image');
  forgeFileMeta.style.display = 'block';
  forgeFileMeta.textContent = `${img.naturalWidth || img.width} × ${img.naturalHeight || img.height} px · 点击可重新换图`;
  if (!forgeNameInput.value.trim()) {
    const clean = fileLabel.replace(/\.[^.]+$/, '').slice(0, 14);
    forgeNameInput.value = clean || `定制地毯 #${customRugSeq}`;
  }
  syncForgeUI();
  if (triggerLive) {
    forgeState.dirty = true;
    applyLiveForge(collectCurrentForgeParams(), {
      animatePop: true,
      markDraft: forgeState.mode === 'create'
    }).catch(err => {
      console.error(err);
      forgeStatus.textContent = '预览生成失败，请换一张图片试试';
    });
  }
}

function loadForgeFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    forgeStatus.textContent = '请上传有效的图片文件（JPG / PNG / WebP）';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => setForgeImage(img, file.name || '', true);
    img.onerror = () => { forgeStatus.textContent = '图片读取失败，请换一张试试'; };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

async function openForgeDrawer(editIndex = null) {
  // If already open with an unsaved draft, cleanly discard previous session first
  if (forgeDrawer.classList.contains('open')) {
    await cancelForgeDrawer({ restorePrev: false });
  }
  clearTimeout(livePreviewTimer);
  forgeState.previousRugIndex = activeRugIndex;
  forgeState.dirty = false;

  if (editIndex !== null && RUGS[editIndex]?.customParams) {
    const p = RUGS[editIndex].customParams;
    forgeState.mode = 'edit';
    forgeState.targetIndex = editIndex;
    forgeState.originalSnapshot = { ...p };
    forgeState.preset = p.preset;
    forgeState.shape = p.shape;
    forgeNameInput.value = p.name;
    forgeThickSlider.value = Math.round(p.thicknessMult * 100);
    forgeBindSlider.value = Math.round(p.bindingMult * 100);
    forgeReliefSlider.value = Math.round(p.reliefStrMult * 100);
    forgeTextileSlider.value = Math.round((p.textileAmt ?? 1.0) * 100);
    forgeGrainSlider.value = Math.round((p.grainScale ?? 1.0) * 100);
    forgeBgTolSlider.value = p.bgTolerance;
    forgeGoldChk.checked = p.hasGoldMask;
    forgeFringeChk.checked = p.hasFringe;
    forgeOrganicChk.checked = p.organicWave;
    setForgeImage(p.img, p.name, false);
    if (activeRugIndex !== editIndex) await showRug(editIndex);
    forgeStatus.textContent = '已进入实时编辑模式：改动任意材质/滑块都会在右侧 3D 实时生效';
  } else {
    forgeState.mode = 'create';
    forgeState.targetIndex = null;
    forgeState.originalSnapshot = null;
    forgeState.img = null;
    forgeState.preset = 'tufted';
    forgeState.shape = 'rect';
    forgeDropzone.classList.remove('has-image');
    forgePreviewImg.removeAttribute('src');
    forgeFileMeta.style.display = 'none';
    forgeNameInput.value = '';
    forgeThickSlider.value = 100;
    forgeBindSlider.value = 100;
    forgeReliefSlider.value = 100;
    forgeTextileSlider.value = 100;
    forgeGrainSlider.value = 100;
    forgeBgTolSlider.value = 36;
    forgeGoldChk.checked = false;
    forgeFringeChk.checked = false;
    forgeOrganicChk.checked = true;
    forgeFileInput.value = '';
    forgeStatus.textContent = '上传或粘贴平面图，右侧 3D 舞台会立即实时预览效果';
  }

  syncForgeUI();
  forgeDrawer.classList.add('open');
  document.body.classList.add('forge-open');
}

function hideForgeDrawer() {
  clearTimeout(livePreviewTimer);
  forgeDrawer.classList.remove('open');
  document.body.classList.remove('forge-open');
}

async function cancelForgeDrawer({ restorePrev = true } = {}) {
  clearTimeout(livePreviewTimer);
  const mode = forgeState.mode;
  const tIdx = forgeState.targetIndex;
  const prevIdx = forgeState.previousRugIndex;
  const snap = forgeState.originalSnapshot;
  const wasDirty = forgeState.dirty;

  hideForgeDrawer();
  forgeState.targetIndex = null;
  forgeState.originalSnapshot = null;
  forgeState.dirty = false;

  if (mode === 'create' && tIdx !== null && RUGS[tIdx]?.isDraft) {
    const draftId = RUGS[tIdx].id;
    if (rugCache.has(draftId)) {
      disposeBundleTextures(rugCache.get(draftId));
      rugCache.delete(draftId);
    }
    RUGS.splice(tIdx, 1);
    buildRugDock();
    if (restorePrev) {
      const safeIdx = Math.max(0, Math.min(prevIdx, RUGS.length - 1));
      await showRug(safeIdx);
    }
  } else if (mode === 'edit' && wasDirty && snap && tIdx !== null && RUGS[tIdx]) {
    // Revert edited custom rug cleanly back to its original snapshot!
    forgeState.targetIndex = tIdx;
    await applyLiveForge(snap, { animatePop: false, markDraft: false });
    forgeState.targetIndex = null;
  }
  if (IS_STUDIO_MODE) syncStudioPreviewState();
}

async function saveForgeDrawer() {
  if (!forgeState.img) return;
  clearTimeout(livePreviewTimer);
  const params = collectCurrentForgeParams();
  await applyLiveForge(params, { animatePop: false, markDraft: false });
  const savedIdx = forgeState.targetIndex;
  if (savedIdx !== null && RUGS[savedIdx]) {
    const rug = RUGS[savedIdx];
    rug.isDraft = false;
    // Persist cleanly into browser IndexedDB so custom rugs survive page reloads!
    const imageDataUrl = encodeImageForStorage(params.img, params.shape);
    await saveCustomRugRecord({
      id: rug.id,
      name: params.name,
      preset: params.preset,
      shape: params.shape,
      thicknessMult: params.thicknessMult,
      bindingMult: params.bindingMult,
      reliefStrMult: params.reliefStrMult,
      textileAmt: params.textileAmt,
      grainScale: params.grainScale,
      hasGoldMask: params.hasGoldMask,
      hasFringe: params.hasFringe,
      organicWave: params.organicWave,
      bgTolerance: params.bgTolerance,
      imageDataUrl,
      createdAt: rug.createdAt || Date.now()
    });
  }
  hideForgeDrawer();
  forgeState.targetIndex = null;
  forgeState.originalSnapshot = null;
  forgeState.dirty = false;
  buildRugDock();
  if (savedIdx !== null && RUGS[savedIdx]) {
    updateInfoUI(RUGS[savedIdx], savedIdx);
    const dock = document.getElementById('rugDock');
    dock.scrollTo({ top: dock.scrollHeight, behavior: 'smooth' });
  }
}

document.getElementById('railCollapseBtn').onclick = () => {
  document.body.classList.add('rail-collapsed');
};
document.getElementById('railReopenBtn').onclick = () => {
  document.body.classList.remove('rail-collapsed');
};

async function deleteCustomRug(idx) {
  const rug = RUGS[idx];
  if (!rug || !rug.isCustom) return;

  // If deleting the rug currently open in the drawer, close drawer cleanly first
  if (forgeDrawer.classList.contains('open') && forgeState.targetIndex === idx) {
    hideForgeDrawer();
    forgeState.targetIndex = null;
    forgeState.originalSnapshot = null;
    forgeState.dirty = false;
  }

  if (rugCache.has(rug.id)) {
    disposeBundleTextures(rugCache.get(rug.id));
    rugCache.delete(rug.id);
  }
  if (napCache.has(rug.id)) {
    napCache.get(rug.id).dispose();
    napCache.delete(rug.id);
  }
  if (washCache.has(rug.id)) {
    washCache.get(rug.id).dispose();
    washCache.delete(rug.id);
  }
  if (debrisCache.has(rug.id)) {
    debrisCache.get(rug.id).field.dispose();
    debrisCache.delete(rug.id);
  }
  deleteCustomRugRecord(rug.id).catch(() => {});
  if (hasSavedStageOverride(rug.id)) {
    stageStore.deleteOverride(rug.id);
  }

  const wasActive = (idx === activeRugIndex);
  RUGS.splice(idx, 1);

  if (forgeState.targetIndex !== null && forgeState.targetIndex > idx) {
    forgeState.targetIndex--;
  }

  const nextActive = Math.max(0, Math.min(wasActive ? idx - 1 : (activeRugIndex > idx ? activeRugIndex - 1 : activeRugIndex), RUGS.length - 1));
  activeRugIndex = nextActive;
  buildRugDock();

  if (wasActive) {
    await showRug(nextActive);
  } else {
    updateInfoUI(RUGS[nextActive], nextActive);
  }
}

document.getElementById('openForgeTopBtn').onclick = () => openForgeDrawer(null);
document.getElementById('editCustomBtn').onclick = () => {
  if (RUGS[activeRugIndex]?.isCustom) openForgeDrawer(activeRugIndex);
};
document.getElementById('deleteCustomBtn').onclick = () => {
  if (RUGS[activeRugIndex]?.isCustom) deleteCustomRug(activeRugIndex);
};
deleteForgeBtn.onclick = () => {
  if (forgeState.mode === 'edit' && forgeState.targetIndex !== null) {
    deleteCustomRug(forgeState.targetIndex);
  }
};
document.getElementById('closeForgeBtn').onclick = () => cancelForgeDrawer({ restorePrev: true });
document.getElementById('cancelForgeBtn').onclick = () => cancelForgeDrawer({ restorePrev: true });
saveForgeBtn.onclick = saveForgeDrawer;

window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && forgeDrawer.classList.contains('open')) {
    cancelForgeDrawer({ restorePrev: true });
  }
});

// Clipboard paste support while drawer is open!
window.addEventListener('paste', e => {
  if (!forgeDrawer.classList.contains('open')) return;
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) loadForgeFile(file);
      break;
    }
  }
});

forgeDropzone.addEventListener('click', () => forgeFileInput.click());
forgeDropzone.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); forgeFileInput.click(); }
});
forgeFileInput.addEventListener('change', e => {
  if (e.target.files?.[0]) loadForgeFile(e.target.files[0]);
});
forgeDropzone.addEventListener('dragover', e => {
  e.preventDefault();
  forgeDropzone.classList.add('dragover');
});
forgeDropzone.addEventListener('dragleave', () => forgeDropzone.classList.remove('dragover'));
forgeDropzone.addEventListener('drop', e => {
  e.preventDefault();
  forgeDropzone.classList.remove('dragover');
  if (e.dataTransfer?.files?.[0]) loadForgeFile(e.dataTransfer.files[0]);
});

document.querySelectorAll('[data-forge-preset]').forEach(btn => {
  btn.addEventListener('click', () => {
    forgeState.preset = btn.dataset.forgePreset;
    if (forgeState.preset === 'velvet') {
      forgeGoldChk.checked = true;
      forgeFringeChk.checked = false;
    } else if (forgeState.preset === 'persian') {
      forgeGoldChk.checked = false;
      if (forgeState.shape === 'rect') forgeFringeChk.checked = true;
    } else {
      forgeGoldChk.checked = false;
      forgeFringeChk.checked = false;
    }
    syncForgeUI();
    scheduleLivePreview(20);
  });
});

document.querySelectorAll('[data-forge-shape]').forEach(btn => {
  btn.addEventListener('click', () => {
    forgeState.shape = btn.dataset.forgeShape;
    syncForgeUI();
    scheduleLivePreview(25);
  });
});

[forgeTextileSlider, forgeGrainSlider, forgeThickSlider, forgeBindSlider, forgeReliefSlider, forgeBgTolSlider].forEach(sl => {
  sl.addEventListener('input', () => {
    syncForgeUI();
    scheduleLivePreview(120);
  });
});

[forgeGoldChk, forgeFringeChk, forgeOrganicChk].forEach(chk => {
  chk.addEventListener('change', () => {
    syncForgeUI();
    scheduleLivePreview(25);
  });
});

forgeNameInput.addEventListener('input', () => {
  forgeState.dirty = true;
  if (forgeState.targetIndex !== null && RUGS[forgeState.targetIndex]) {
    const nextName = forgeNameInput.value.trim() || RUGS[forgeState.targetIndex].name;
    RUGS[forgeState.targetIndex].name = nextName;
    RUGS[forgeState.targetIndex].short = nextName.slice(0, 6);
    if (RUGS[forgeState.targetIndex].customParams) {
      RUGS[forgeState.targetIndex].customParams.name = nextName;
    }
    buildRugDock();
  }
});

function applyCameraPresetByKey(camKey) {
  const p = CAM_PRESETS[camKey];
  if (!p) return;
  const rug = RUGS[activeRugIndex];
  camState.targetTheta = p.theta;
  camState.targetPhi = p.phi;
  camState.targetRadius = p.autoFit ? computeFitRadius(rug, p.phi) : p.radius;
  const look = p.look || rug?.edgeLookAt || [0, 0.05, 0];
  camState.targetLookX = look[0];
  camState.targetLookY = look[1];
  camState.targetLookZ = look[2];
  document.querySelectorAll('[data-cam]').forEach(b => {
    b.classList.toggle('active', b.dataset.cam === camKey);
  });
}

document.querySelectorAll('[data-cam]').forEach(btn => {
  btn.addEventListener('click', () => applyCameraPresetByKey(btn.dataset.cam));
});

const panModeBtn = document.getElementById('panModeBtn');
const playPanBtn = document.getElementById('playPanBtn');

function setPanMode(nextOn) {
  panModeToggle = Boolean(nextOn);
  if (panModeBtn) panModeBtn.classList.toggle('active', panModeToggle);
  if (playPanBtn) playPanBtn.classList.toggle('active', panModeToggle);
  refreshCanvasCursor();
}

if (panModeBtn) panModeBtn.addEventListener('click', () => setPanMode(!panModeToggle));
if (playPanBtn) playPanBtn.addEventListener('click', () => setPanMode(!panModeToggle));

document.getElementById('playResetCamBtn')?.addEventListener('click', () => {
  setPanMode(false);
  const rug = RUGS[activeRugIndex];
  const st = rug ? getEffectiveStage(rug) : DEFAULT_STAGE_CONFIG;
  const defCam = (st.defaultCam === 'top' || st.defaultCam === 'front') ? st.defaultCam : 'front';
  applyCameraPresetByKey(defCam);
});

// Boutique Right-Side 3D Tool Rack bindings
const playWashRack = document.getElementById('playWashRack');
const playGroomRack = document.getElementById('playGroomRack');

function setActiveTool(nextTool) {
  activeTool = nextTool;
  if (isWashTool(nextTool)) lastWashTool = nextTool;
  if (isGroomTool(nextTool)) lastGroomTool = nextTool;
  document.querySelectorAll('[data-tool]').forEach(b => {
    b.classList.toggle('active', b.dataset.tool === nextTool);
  });
  if (activeTool !== 'view' && panModeToggle) {
    setPanMode(false);
  }
  setRecommendedRackTool(null);
  syncSpaToolVisibility();
  refreshCanvasCursor();
}

const playUvBtn = document.getElementById('playUvBtn');
const playUvLabel = document.getElementById('playUvLabel');
function setUvInspectMode(nextEnabled) {
  uvInspectEnabled = Boolean(nextEnabled);
  if (playUvBtn) {
    playUvBtn.classList.toggle('uv-active', uvInspectEnabled);
  }
  if (playUvLabel) {
    playUvLabel.textContent = uvInspectEnabled ? '验污中' : '验污灯';
  }
  if (activeDebrisField) {
    activeDebrisField.setInspectMode(uvInspectEnabled);
  }
  syncSpaToolVisibility();
  syncWashProgressUI(false);
}

if (playUvBtn) {
  playUvBtn.addEventListener('click', () => {
    if (studioMode !== 'wash') setStudioMode('wash');
    setUvInspectMode(!uvInspectEnabled);
  });
}

window.addEventListener('keydown', e => {
  if (IS_STUDIO_MODE) return;
  if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (studioMode === 'wash') {
      e.preventDefault();
      setUvInspectMode(!uvInspectEnabled);
    }
  }
});

function setStudioMode(nextMode) {
  studioMode = nextMode === 'groom' ? 'groom' : 'wash';
  if (studioMode !== 'wash' && uvInspectEnabled) {
    setUvInspectMode(false);
  }
  document.querySelectorAll('[data-mode]').forEach(b => {
    b.classList.toggle('active', b.dataset.mode === studioMode);
  });
  if (playWashRack) playWashRack.classList.toggle('hidden', studioMode !== 'wash');
  if (playGroomRack) playGroomRack.classList.toggle('hidden', studioMode !== 'groom');
  setActiveTool(studioMode === 'wash' ? lastWashTool : lastGroomTool);
  syncWashProgressUI(false);
}

document.querySelectorAll('[data-mode]').forEach(btn => {
  btn.addEventListener('click', () => setStudioMode(btn.dataset.mode));
});

document.querySelectorAll('[data-tool]').forEach(btn => {
  btn.addEventListener('click', () => setActiveTool(btn.dataset.tool));
});

function triggerRewashCurrentRug() {
  if (!activeWashSurface) return;
  const rug = RUGS[activeRugIndex];
  const st = IS_STUDIO_MODE ? workingStage : getEffectiveStage(rug);
  const seed = Number((Math.random() * 500 + 1).toFixed(2));
  clearTimeout(celebrateOpenTimer);
  milestoneUI.closeCelebration();
  spotPulseAnim.active = false;
  spotGuideGroup.visible = false;
  applyStageDirtToRug(st, seed);
  if (!IS_STUDIO_MODE && rug) {
    initRugSession(rug, true);
    captureBeforeSnapshotForCurrentRug();
  }
  setStudioMode('wash');
  setActiveTool('vacuum');
  asmrAudio.ensureContext();
  asmrAudio.playSweepSfx('scruffle', rug?.matType ?? 0);
}

document.getElementById('playResetWashBtn')?.addEventListener('click', triggerRewashCurrentRug);

document.getElementById('playGoGroomBtn')?.addEventListener('click', () => {
  setStudioMode('groom');
});

function goToNextPublishedRug() {
  const visibleIndices = RUGS
    .map((r, idx) => ({ r, idx }))
    .filter(({ r }) => IS_STUDIO_MODE || (!r.isDraft && getEffectiveStage(r).published !== false))
    .map(({ idx }) => idx);
  if (visibleIndices.length <= 1) return;
  const pos = visibleIndices.indexOf(activeRugIndex);
  const nextIdx = visibleIndices[(pos + 1) % visibleIndices.length];
  showRug(nextIdx);
}

document.getElementById('playNextRugBtn')?.addEventListener('click', goToNextPublishedRug);

// Pure-Visual Remaining-Spot Pulse Finder (click top progress ring -> 3D glowing halo on worst remaining spot!)
document.getElementById('playSpotFinderBtn')?.addEventListener('click', () => {
  if (IS_STUDIO_MODE || !activeWashSurface) return;
  const spot = activeWashSurface.findWorstRemainingSpot(activeDebrisField);
  if (!spot) {
    showMilestoneBanner('✨ 这张地毯已经 100% 焕然一新啦！');
    return;
  }
  if (studioMode !== 'wash') setStudioMode('wash');
  triggerSpotPulse(spot.x, spot.z);
  showMilestoneBanner(`🔍 ${spot.label}`);
  if (spot.toolKey) setRecommendedRackTool(spot.toolKey);
  asmrAudio.ensureContext();
  asmrAudio.playMilestoneChime(0);
});

const playSmoothBtn = document.getElementById('playSmoothBtn');
let smoothSweepDirZ = -1; // -1 = sweep bottom->top (向上顺毛·亮泽), +1 = sweep top->bottom (向下逆毛·深邃)
function syncSmoothAllLabel() {
  if (playSmoothBtn) playSmoothBtn.textContent = smoothSweepDirZ < 0 ? '⬆️ 顺毛' : '⬇️ 逆毛';
}
syncSmoothAllLabel();
function triggerSmoothAll() {
  if (!activeNapSurface) return;
  const rug = RUGS[activeRugIndex];
  const sweepTool = isGroomTool(activeTool) ? activeTool : 'brush';
  const dirZ = smoothSweepDirZ;
  activeNapSurface.startSmoothSweep(0.0, dirZ, sweepTool);
  smoothSweepDirZ *= -1;
  syncSmoothAllLabel();
  asmrAudio.ensureContext();
  asmrAudio.playSweepSfx(dirZ < 0 ? 'smooth-up' : 'smooth-down', rug?.matType ?? 0);
}
playSmoothBtn?.addEventListener('click', triggerSmoothAll);

function triggerScruffleNap() {
  if (!activeNapSurface) return;
  const rug = RUGS[activeRugIndex];
  activeNapSurface.scruffle(Math.random() * 999);
  asmrAudio.ensureContext();
  asmrAudio.playSweepSfx('scruffle', rug?.matType ?? 0);
}
document.getElementById('playScruffleBtn')?.addEventListener('click', triggerScruffleNap);

const playSoundBtn = document.getElementById('playSoundBtn');
const playSoundOnSvg = document.getElementById('playSoundOnSvg');
const playSoundOffSvg = document.getElementById('playSoundOffSvg');
function syncAsmrSoundBtn() {
  const on = asmrAudio.isEnabled();
  if (playSoundBtn) {
    playSoundBtn.classList.toggle('muted', !on);
    playSoundBtn.title = on ? '点击静音 ASMR 洗护音效' : '点击开启 ASMR 洗护音效';
  }
  if (playSoundOnSvg) playSoundOnSvg.style.display = on ? 'block' : 'none';
  if (playSoundOffSvg) playSoundOffSvg.style.display = on ? 'none' : 'block';
}
syncAsmrSoundBtn();
function toggleAsmrAudio() {
  const next = asmrAudio.setEnabled(!asmrAudio.isEnabled());
  if (next) asmrAudio.ensureContext();
  syncAsmrSoundBtn();
}
playSoundBtn?.addEventListener('click', toggleAsmrAudio);

// =========================================================
// 9C. DEVELOPER STUDIO STAGE, MATERIAL & DIRT AUTHORING CONTROLLER
// =========================================================
const studioPaneMaterial = document.getElementById('studioPaneMaterial');
const studioPaneDirt = document.getElementById('studioPaneDirt');
const studioPreviewLabel = document.getElementById('studioPreviewLabel');
const stageSaveDot = document.getElementById('stageSaveDot');
const dirtMudSlider = document.getElementById('dirtMudSlider');
const dirtStainSlider = document.getElementById('dirtStainSlider');
const dirtGrimeSlider = document.getElementById('dirtGrimeSlider');
const dirtDustSlider = document.getElementById('dirtDustSlider');
const dirtDebrisSlider = document.getElementById('dirtDebrisSlider');
const stageSetCamBtn = document.getElementById('stageSetCamBtn');
const stagePublishedChk = document.getElementById('stagePublishedChk');

function syncStudioPreviewState() {
  if (!IS_STUDIO_MODE || !activeWashSurface) return;
  const rug = RUGS[activeRugIndex];
  const inForge = document.getElementById('customRugDrawer')?.classList.contains('open');
  if (studioDesignTab === 'material' || inForge || rug?.isDraft) {
    activeWashSurface.resetClean();
    if (activeDebrisField) activeDebrisField.clearAll();
    recomputeActiveWashStats();
    syncWashProgressUI(false);
  } else {
    applyStageDirtToRug(workingStage);
  }
}

function setStudioDesignTab(nextTab) {
  if (!IS_STUDIO_MODE) return;
  studioDesignTab = nextTab === 'dirt' ? 'dirt' : 'material';
  document.querySelectorAll('[data-studio-tab]').forEach(btn => {
    const isActive = btn.dataset.studioTab === studioDesignTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
  if (studioPaneMaterial) studioPaneMaterial.classList.toggle('hidden', studioDesignTab !== 'material');
  if (studioPaneDirt) studioPaneDirt.classList.toggle('hidden', studioDesignTab !== 'dirt');
  if (studioPreviewLabel) {
    studioPreviewLabel.textContent = studioDesignTab === 'material' ? '✨ 洁净原貌预览' : '🧪 实时脏污预览';
  }
  syncStudioPreviewState();
}

function syncStageAuthorUI() {
  if (!IS_STUDIO_MODE) return;
  const st = workingStage || DEFAULT_STAGE_CONFIG;
  const mudPct = Math.round((st.mud ?? 1.0) * 100);
  const stainPct = Math.round((st.stain ?? 1.0) * 100);
  const grimePct = Math.round((st.grime ?? 1.0) * 100);
  const dustPct = Math.round((st.dust ?? 1.0) * 100);
  const debrisPct = Math.round((st.debrisDensity ?? 0.92) * 100);

  if (dirtMudSlider) dirtMudSlider.value = String(mudPct);
  if (dirtStainSlider) dirtStainSlider.value = String(stainPct);
  if (dirtGrimeSlider) dirtGrimeSlider.value = String(grimePct);
  if (dirtDustSlider) dirtDustSlider.value = String(dustPct);
  if (dirtDebrisSlider) dirtDebrisSlider.value = String(debrisPct);

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('dirtMudVal', `${mudPct}%`);
  setTxt('dirtStainVal', `${stainPct}%`);
  setTxt('dirtGrimeVal', `${grimePct}%`);
  setTxt('dirtDustVal', `${dustPct}%`);
  setTxt('dirtDebrisVal', `${debrisPct}%`);

  if (stageSetCamBtn) {
    stageSetCamBtn.textContent = st.defaultCam === 'top' ? '📐 默认: 俯视' : '📐 默认: 立体';
  }
  if (stagePublishedChk) {
    stagePublishedChk.checked = st.published !== false;
  }
  if (stageSaveDot) {
    if (stageDirty) {
      stageSaveDot.textContent = '未保存';
      stageSaveDot.classList.remove('saved');
    } else {
      const curRug = RUGS[activeRugIndex];
      stageSaveDot.textContent = hasSavedStageOverride(curRug?.id) ? '已保存' : '预设';
      stageSaveDot.classList.add('saved');
    }
  }
}

function markStageDirty() {
  if (!IS_STUDIO_MODE) return;
  stageDirty = true;
  syncStageAuthorUI();
}

function saveCurrentStageConfig(silent = false) {
  const rug = RUGS[activeRugIndex];
  if (!rug || rug.isDraft) return;
  stageStore.saveOverride(rug.id, workingStage);
  stageDirty = false;
  syncStageAuthorUI();
  buildRugDock();
  if (!silent) {
    showStageToast(`💾 已保存「${rug.short}」的质感与脏污配置`);
  }
}

if (IS_STUDIO_MODE) {
  document.querySelectorAll('[data-studio-tab]').forEach(btn => {
    btn.addEventListener('click', () => setStudioDesignTab(btn.dataset.studioTab));
  });

  let dirtLiveTimer = null;
  const scheduleDirtApply = () => {
    clearTimeout(dirtLiveTimer);
    dirtLiveTimer = setTimeout(() => {
      if (studioDesignTab === 'dirt') {
        applyStageDirtToRug(workingStage);
      }
    }, 45);
  };

  const bindDirtSlider = (slider, field, valId) => {
    if (!slider) return;
    slider.addEventListener('input', () => {
      const pct = Number(slider.value);
      workingStage[field] = pct / 100;
      const el = document.getElementById(valId);
      if (el) el.textContent = `${pct}%`;
      markStageDirty();
      scheduleDirtApply();
    });
  };
  bindDirtSlider(dirtMudSlider, 'mud', 'dirtMudVal');
  bindDirtSlider(dirtStainSlider, 'stain', 'dirtStainVal');
  bindDirtSlider(dirtGrimeSlider, 'grime', 'dirtGrimeVal');
  bindDirtSlider(dirtDustSlider, 'dust', 'dirtDustVal');
  bindDirtSlider(dirtDebrisSlider, 'debrisDensity', 'dirtDebrisVal');

  document.getElementById('stageRollSeedBtn')?.addEventListener('click', () => {
    workingStage.dirtSeed = Number((Math.random() * 500 + 1).toFixed(2));
    markStageDirty();
    if (studioDesignTab === 'dirt') applyStageDirtToRug(workingStage);
  });

  stageSetCamBtn?.addEventListener('click', () => {
    const curCam = document.querySelector('[data-cam].active')?.dataset.cam;
    workingStage.defaultCam = curCam === 'top' ? 'top' : (workingStage.defaultCam === 'top' ? 'front' : 'top');
    const targetBtn = document.querySelector(`[data-cam="${workingStage.defaultCam}"]`);
    if (targetBtn) targetBtn.click();
    markStageDirty();
  });

  stagePublishedChk?.addEventListener('change', () => {
    workingStage.published = stagePublishedChk.checked;
    markStageDirty();
  });

  document.getElementById('stageSaveBtn')?.addEventListener('click', () => {
    saveCurrentStageConfig(false);
  });

  document.getElementById('stageResetBtn')?.addEventListener('click', () => {
    const rug = RUGS[activeRugIndex];
    if (!rug) return;
    stageStore.deleteOverride(rug.id);
    workingStage = { ...getDefaultStageForRug(rug) };
    stageDirty = false;
    applyStageEnvironment(workingStage);
    syncStudioPreviewState();
    syncStageAuthorUI();
    buildRugDock();
    showStageToast(`↺ 已恢复「${rug.short}」为默认预设`);
  });

  document.getElementById('previewPlayerBtn')?.addEventListener('click', () => {
    if (stageDirty) saveCurrentStageConfig(true);
    const rug = RUGS[activeRugIndex];
    const canTarget = rug && !rug.isDraft && workingStage.published !== false;
    const url = canTarget ? `./index.html?rug=${encodeURIComponent(rug.id)}` : './index.html';
    window.open(url, '_blank', 'noopener');
    if (rug && workingStage.published === false) {
      showStageToast('💡 本毯未勾选「上架到玩家页」，玩家页将显示已上架地毯');
    }
  });

  document.getElementById('exportAllStageBtn')?.addEventListener('click', async () => {
    if (stageDirty) saveCurrentStageConfig(true);
    const out = {};
    RUGS.forEach(r => {
      if (r.isDraft) return;
      out[r.id] = getEffectiveStage(r);
    });
    const text = JSON.stringify(out, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      showStageToast(`📋 已复制全部 ${Object.keys(out).length} 张地毯配置 JSON`);
    } catch (_) {
      window.prompt('复制以下配置 JSON（可直接用于更新 rug-catalog.js）：', text);
    }
  });
}

document.querySelectorAll('[data-light]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!IS_STUDIO_MODE) return;
    currentLightPreset = btn.dataset.light;
    workingStage.light = currentLightPreset;
    updateLighting();
    document.querySelectorAll('[data-light]').forEach(b => b.classList.toggle('active', b === btn));
    markStageDirty();
  });
});

document.querySelectorAll('[data-floor]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!IS_STUDIO_MODE) return;
    workingStage.floor = btn.dataset.floor;
    applyFloorPreset(btn.dataset.floor, false).catch(err => console.warn('[Floor] Switch failed:', err));
    markStageDirty();
  });
});

document.getElementById('sunAngleSlider').addEventListener('input', e => {
  if (!IS_STUDIO_MODE) return;
  sunAngleDeg = Number(e.target.value);
  workingStage.sunAngle = sunAngleDeg;
  document.getElementById('sunVal').textContent = `${sunAngleDeg}°`;
  updateLighting();
  syncContactShadowOffset();
  markStageDirty();
});

document.getElementById('reliefSlider').addEventListener('input', e => {
  if (!IS_STUDIO_MODE) return;
  const pct = Number(e.target.value);
  workingStage.relief = pct / 100;
  applyReliefValue(workingStage.relief);
  markStageDirty();
});

document.getElementById('pileLengthSlider')?.addEventListener('input', e => {
  if (!IS_STUDIO_MODE) return;
  const pct = Number(e.target.value);
  workingStage.pileLength = pct / 100;
  applyPileLengthValue(workingStage.pileLength);
  markStageDirty();
});

document.getElementById('pileGrainSlider')?.addEventListener('input', e => {
  if (!IS_STUDIO_MODE) return;
  const pct = Number(e.target.value);
  workingStage.pileGrain = pct / 100;
  applyPileGrainValue(workingStage.pileGrain);
  markStageDirty();
});

document.getElementById('sheenMultSlider')?.addEventListener('input', e => {
  if (!IS_STUDIO_MODE) return;
  const pct = Number(e.target.value);
  workingStage.sheenMult = pct / 100;
  applySheenMultValue(workingStage.sheenMult);
  markStageDirty();
});

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  const tIcon = document.getElementById('themeIcon');
  if (tIcon) tIcon.textContent = isDark ? '☀️' : '🌙';
  const moonSvg = document.getElementById('playMoonSvg');
  const sunSvg = document.getElementById('playSunSvg');
  if (moonSvg) moonSvg.style.display = isDark ? 'none' : 'block';
  if (sunSvg) sunSvg.style.display = isDark ? 'block' : 'none';
}
const savedTheme = localStorage.getItem(THEME_KEY) ||
  (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
applyTheme(savedTheme);
function toggleUiTheme() {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
}
document.getElementById('themeToggleBtn').onclick = toggleUiTheme;
const playThemeBtn = document.getElementById('playThemeBtn');
if (playThemeBtn) playThemeBtn.onclick = toggleUiTheme;

// =========================================================
// 10. RESIZE & ANIMATION LOOP
// =========================================================
function handleResize() {
  const w = stageWrap.clientWidth;
  const h = stageWrap.clientHeight;
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  renderer.getDrawingBufferSize(drawBufSize);
  const rtScale = lowPerfMode ? 0.5 : 0.75;
  waterRefractRT.setSize(
    Math.max(2, Math.floor(drawBufSize.x * rtScale)),
    Math.max(2, Math.floor(drawBufSize.y * rtScale))
  );
}
new ResizeObserver(handleResize).observe(stageWrap);
handleResize();

function applyLowPerfDegradation() {
  if (lowPerfMode) return;
  lowPerfMode = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
  if (keyLight.shadow.mapSize.x > 1024) {
    keyLight.shadow.mapSize.set(1024, 1024);
    if (keyLight.shadow.map) {
      keyLight.shadow.map.dispose();
      keyLight.shadow.map = null;
    }
  }
  handleResize();
}

let lastFrameTime = performance.now();

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const rawMs = now - lastFrameTime;
  const dt = Math.min(0.05, Math.max(0.001, rawMs / 1000));
  lastFrameTime = now;

  // Pause 3D GPU rendering cleanly when WebGL context is lost, tab is hidden, or full-screen modal is open
  if (webglContextLost || document.hidden || milestoneUI.isAnyModalOpen()) {
    return;
  }

  // Adaptive quality step-down for low-end / software GPUs (ignores tab-switch spikes > 250ms)
  if (!lowPerfMode && rawMs > 0 && rawMs < 250) {
    emaFrameMs = emaFrameMs * 0.92 + rawMs * 0.08;
    if (emaFrameMs > 48) {
      slowFrameStreak++;
      if (slowFrameStreak >= 30) applyLowPerfDegradation();
    } else {
      slowFrameStreak = Math.max(0, slowFrameStreak - 1);
    }
  }

  camState.theta += (camState.targetTheta - camState.theta) * 0.1;
  camState.phi += (camState.targetPhi - camState.phi) * 0.1;
  camState.radius += (camState.targetRadius - camState.radius) * 0.1;
  camState.lookX += (camState.targetLookX - camState.lookX) * 0.1;
  camState.lookY += (camState.targetLookY - camState.lookY) * 0.1;
  camState.lookZ += (camState.targetLookZ - camState.lookZ) * 0.1;

  const sinPhi = Math.sin(camState.phi);
  camera.position.set(
    camState.lookX + camState.radius * sinPhi * Math.sin(camState.theta),
    camState.lookY + camState.radius * Math.cos(camState.phi),
    camState.lookZ + camState.radius * sinPhi * Math.cos(camState.theta)
  );
  camera.lookAt(camState.lookX, camState.lookY, camState.lookZ);

  if (rugPopAnim < 1) {
    rugPopAnim = Math.min(1, rugPopAnim + 0.065);
    const ease = 1 - Math.pow(1 - rugPopAnim, 3);
    const s = 0.94 + 0.06 * ease;
    rugRoot.scale.set(s, ease, s);
    debrisRoot.scale.set(s, ease, s);
  } else if (debrisRoot.scale.y !== 1) {
    debrisRoot.scale.set(1, 1, 1);
  }

  // Step 2 & Step 3A: Sweep updates, fluid relaxation, 3D debris suction & 3D tool physics!
  if (activeNapSurface) {
    activeNapSurface.updateSweep(dt);
  }

  const pileTopY = getEffectivePileTopY(activeRugThickness, 0.94);
  const isActivelyPressing = dragMode === 'brush' && brushRuntime.pressing;

  // Continuous hold-to-suction / spray / scrub / rinse / dry even when holding still over tough dirt!
  if (
    isActivelyPressing &&
    brushRuntime.curUv &&
    isWashTool(activeTool) &&
    activeTool !== 'squeegee' &&
    activeWashSurface
  ) {
    const sizeMult = BRUSH_SIZE_MULTS[brushSizeKey] || 1.0;
    const res = activeWashSurface.applyTool(
      brushRuntime.curUv.u,
      brushRuntime.curUv.v,
      brushRuntime.curUv.u,
      brushRuntime.curUv.v,
      activeTool,
      sizeMult,
      dt
    );
    if (!res.needsFoam && Math.random() < (res.needsSoap ? 0.35 : (activeTool === 'vacuum' ? 0.45 : 0.70))) {
      const pTool = res.needsSoap
        ? 'rinse'
        : ((activeTool === 'dryer' && res.pushedAmount > 0.0008) ? 'steam' : activeTool);
      washTools3D.spawnParticles(pTool, brushRuntime.worldX, pileTopY, brushRuntime.worldZ, 0, 0, pTool === 'rinse' ? (res.needsSoap ? 1 : 3) : (pTool === 'steam' ? 2 : 1));
    }
    const rug = RUGS[activeRugIndex];
    const panX = rug ? brushRuntime.worldX / Math.max(0.8, rug.width * 0.5) : 0;
    asmrAudio.updateWashTool({
      toolKey: activeTool,
      speed: 1.2,
      intensity: res.dirtyLoad,
      wetLoad: Math.min(1.0, (res.wetFoamLoad || 0) * 4.2),
      panX
    });
  }

  // Step 3A: Update 3D physical solid debris (vacuum airflow flutter + roller-bay suction + cyclone ingest + rattle ASMR!)
  let debrisChanged = false;
  if (activeDebrisField) {
    const rug = RUGS[activeRugIndex];
    const vacMouthOffset = activeTool === 'vacuum' ? getActiveBrushRadius() * 0.24 : 0;
    const mouthX = brushRuntime.worldX + Math.sin(brushRuntime.yaw) * vacMouthOffset;
    const mouthZ = brushRuntime.worldZ + Math.cos(brushRuntime.yaw) * vacMouthOffset;
    debrisChanged = activeDebrisField.updateInteraction(dt, {
      active: isActivelyPressing && isWashTool(activeTool),
      toolKey: activeTool,
      nozzleX: mouthX,
      nozzleY: pileTopY,
      nozzleZ: mouthZ,
      radius: getActiveBrushRadius(),
      dirX: brushRuntime.lastDirX,
      dirZ: brushRuntime.lastDirZ,
      onIngest: (kind, wx) => {
        const panX = rug ? wx / Math.max(0.8, rug.width * 0.5) : 0;
        asmrAudio.playDebrisTick(kind, panX);
        washTools3D.notifyVacuumIngest(kind);
      }
    });
  }

  if (activeWashSurface) {
    const fluidChanged = activeWashSurface.stepFluid(dt);
    brushRuntime.statsTimer += dt;
    if (fluidChanged || debrisChanged || (dragMode === 'brush' && brushRuntime.statsTimer > 0.14)) {
      brushRuntime.statsTimer = 0;
      recomputeActiveWashStats();
      syncWashProgressUI(true);
    }
    const rug = RUGS[activeRugIndex];
    if (rug) {
      washTools3D.updateFoamPuffs(activeWashSurface.state, rug.width, rug.depth, pileTopY, dt);
    }
    const showRunoff = Boolean(FLOOR_PRESETS[currentFloorPreset]?.showDrain);
    washTools3D.updateRunoff(activeWashSurface.state.runoffEnergy, activeWashSurface.state.runoffSlurry, showRunoff);
  }

  const targetPress = brushRuntime.pressing ? 1.0 : 0.0;
  brushRuntime.pressAmt += (targetPress - brushRuntime.pressAmt) * Math.min(1, dt * 16);
  sharedUniforms.uBrushPress.value = brushRuntime.pressAmt;

  const targetUv = uvInspectEnabled ? 1.0 : 0.0;
  uvInspectSmooth += (targetUv - uvInspectSmooth) * Math.min(1, dt * 10);
  sharedUniforms.uInspectMode.value = uvInspectSmooth < 0.002 ? 0.0 : uvInspectSmooth;
  sharedUniforms.uTime.value += dt;
  // Gentle afternoon courtyard tree-shadow breeze drift across the studio floor
  courtyardDappleMesh.position.x = Math.sin(sharedUniforms.uTime.value * 0.38) * 0.18;
  courtyardDappleMesh.position.z = -0.4 + Math.cos(sharedUniforms.uTime.value * 0.29) * 0.14;
  const baseDapple = LIGHT_PRESETS[currentLightPreset]?.dappleOpacity ?? 0.55;
  courtyardDappleMesh.material.opacity = baseDapple * (1.0 - uvInspectSmooth);

  // Diagonal warm sunlit golden shimmer wave on wash milestone clear
  if (sweepAnim.active) {
    sweepAnim.elapsed += dt;
    const t = sweepAnim.elapsed / sweepAnim.dur;
    if (t >= 1.0) {
      sweepAnim.active = false;
      sharedUniforms.uSweepStrength.value = 0.0;
      sharedUniforms.uSweepProgress.value = -0.5;
    } else {
      sharedUniforms.uSweepProgress.value = -0.18 + t * 1.36;
      sharedUniforms.uSweepStrength.value = Math.sin(t * Math.PI);
    }
  }

  // Soft glowing teal-and-cream 3D pulse ring over remaining dirty/foamy/wet spot
  if (spotPulseAnim.active) {
    spotPulseAnim.elapsed += dt;
    const u = spotPulseAnim.elapsed / spotPulseAnim.dur;
    if (u >= 1.0) {
      spotPulseAnim.active = false;
      spotGuideGroup.visible = false;
    } else {
      const fadeIn = Math.min(1.0, u * 9.0);
      const fadeOut = 1.0 - Math.max(0.0, (u - 0.72) / 0.28);
      const alpha = fadeIn * fadeOut;
      const breathe = 1.0 + 0.10 * Math.sin(spotPulseAnim.elapsed * 7.5);
      const waveT = (spotPulseAnim.elapsed * 1.45) % 1.0;
      spotGuideGroup.position.set(spotPulseAnim.x, pileTopY + 0.018, spotPulseAnim.z);
      spotOuterRing.scale.setScalar(breathe);
      spotInnerRing.scale.setScalar(1.0 + 0.05 * Math.cos(spotPulseAnim.elapsed * 7.5));
      spotWaveRing.scale.setScalar(0.85 + waveT * 1.15);
      spotOuterMat.opacity = 0.86 * alpha;
      spotInnerMat.opacity = 0.92 * alpha;
      spotWaveMat.opacity = (1.0 - waveT) * 0.62 * alpha;
      spotGuideGroup.visible = true;
    }
  }

  // Shortest-arc smooth yaw rotation aligning brush/comb/vacuum/squeegee with stroke velocity!
  let dYaw = brushRuntime.targetYaw - brushRuntime.yaw;
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;
  brushRuntime.yaw += dYaw * Math.min(1, dt * 14);
  brushRuntime.tilt += (brushRuntime.targetTilt - brushRuntime.tilt) * Math.min(1, dt * 12);
  brushRuntime.targetTilt *= Math.max(0, 1 - dt * 6);

  if (spaToolVis.root.visible) {
    const hoverLift = (activeTool === 'palm' ? 0.012 : 0.075) * (1.0 - brushRuntime.pressAmt * 0.88);
    spaToolVis.root.position.x += (brushRuntime.worldX - spaToolVis.root.position.x) * Math.min(1, dt * 28);
    spaToolVis.root.position.z += (brushRuntime.worldZ - spaToolVis.root.position.z) * Math.min(1, dt * 28);
    spaToolVis.root.position.y = pileTopY + hoverLift;
    spaToolVis.root.rotation.set(brushRuntime.tilt, brushRuntime.yaw, 0, 'YXZ');
    if (activeTool === 'palm') {
      spaToolVis.discMat.opacity = 0.58 + brushRuntime.pressAmt * 0.32;
    }
  }

  if (washTools3D.root.visible) {
    const isAirTool = activeTool === 'foam' || activeTool === 'rinse' || activeTool === 'dryer';
    const baseLift = isAirTool ? 0.065 : (activeTool === 'vacuum' ? 0.014 : 0.042);
    const hoverLift = baseLift * (1.0 - brushRuntime.pressAmt * (isAirTool ? 0.45 : 0.94));
    washTools3D.root.position.x += (brushRuntime.worldX - washTools3D.root.position.x) * Math.min(1, dt * 28);
    washTools3D.root.position.z += (brushRuntime.worldZ - washTools3D.root.position.z) * Math.min(1, dt * 28);
    washTools3D.root.position.y = pileTopY + hoverLift;
    const yawUse = (activeTool === 'squeegee' || activeTool === 'vacuum') ? brushRuntime.yaw : brushRuntime.yaw * 0.35;
    washTools3D.root.rotation.set(brushRuntime.tilt * 0.7, yawUse, 0, 'YXZ');
  }

  washTools3D.updateToolAnim(activeTool, isActivelyPressing, dt);
  washTools3D.updateParticles(dt);
  asmrAudio.tickIdle();

  // Screen-Space Optical Water Refraction Pass (only runs when liquid water, droplets, or rinse/squeegee is active!)
  const hasAirborneDrops = Boolean(washTools3D.waterDropletsMesh && washTools3D.waterDropletsMesh.visible);
  const needWaterRefract = Boolean(
    activeWaterSheet && (
      (activeWashSurface && activeWashSurface.state.hasActiveWater) ||
      hasAirborneDrops ||
      (isActivelyPressing && (activeTool === 'rinse' || activeTool === 'squeegee'))
    )
  );
  if (needWaterRefract) {
    renderer.getDrawingBufferSize(drawBufSize);
    const prevWaterVis = activeWaterSheet.mesh.visible;
    const prevFoamVis = activeFoamBlanket ? activeFoamBlanket.mesh.visible : false;
    const prevToolsVis = washTools3D.root.visible;
    const prevDropsVis = washTools3D.waterDropletsMesh ? washTools3D.waterDropletsMesh.visible : false;
    activeWaterSheet.mesh.visible = false;
    if (activeFoamBlanket) activeFoamBlanket.mesh.visible = false;
    washTools3D.root.visible = false;
    if (washTools3D.waterDropletsMesh) washTools3D.waterDropletsMesh.visible = false;
    renderer.setRenderTarget(waterRefractRT);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    activeWaterSheet.mesh.visible = prevWaterVis;
    if (activeFoamBlanket) activeFoamBlanket.mesh.visible = prevFoamVis;
    washTools3D.root.visible = prevToolsVis;
    if (washTools3D.waterDropletsMesh) washTools3D.waterDropletsMesh.visible = prevDropsVis;
  }

  renderer.render(scene, camera);
}

function pickInitialRugIndex() {
  if (REQUESTED_RUG_ID) {
    const reqIdx = RUGS.findIndex(r => r.id === REQUESTED_RUG_ID);
    if (reqIdx >= 0 && (IS_STUDIO_MODE || getEffectiveStage(RUGS[reqIdx]).published !== false)) {
      return reqIdx;
    }
  }
  if (!IS_STUDIO_MODE) {
    const pubIdx = RUGS.findIndex(r => getEffectiveStage(r).published !== false);
    if (pubIdx >= 0) return pubIdx;
  }
  return 0;
}

function scheduleIdleTask(fn, delayMs = 600) {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => fn(), { timeout: Math.max(1200, delayMs * 2) });
  } else {
    setTimeout(fn, delayMs);
  }
}

function startGentleBackgroundPreload(initialIdx) {
  const tasks = [];
  // 1. Preload remaining wash tool GLBs in natural gameplay order (foam -> scrub -> rinse -> squeegee -> dryer)
  ['foam', 'scrub', 'rinse', 'squeegee', 'dryer'].forEach(key => {
    tasks.push(() => washTools3D.preloadToolModel(key));
  });
  // 2. Preload remaining material detail pipelines
  Object.keys(DETAIL_SPECS).forEach(key => {
    if (!detailCache[key]) tasks.push(() => ensureDetailPipeline(key));
  });
  // 3. Preload remaining rugs one-by-one only on fast GPUs / non-save-data connections
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  if (!saveData) {
    for (let i = 0; i < RUGS.length; i++) {
      if (i !== initialIdx) {
        const targetRug = RUGS[i];
        tasks.push(() => ensureRugAssets(targetRug));
      }
    }
  }
  const runNext = () => {
    if (!tasks.length) return;
    const job = tasks.shift();
    Promise.resolve()
      .then(() => job())
      .catch(() => {})
      .finally(() => {
        if (tasks.length) {
          setTimeout(() => scheduleIdleTask(runNext, 450), 350);
        }
      });
  };
  setTimeout(() => scheduleIdleTask(runNext, 900), 1200);
}

async function boot() {
  const initialIdx = pickInitialRugIndex();
  activeRugIndex = initialIdx;
  const initialRug = RUGS[initialIdx];
  const initialStage = getEffectiveStage(initialRug);
  if (!IS_STUDIO_MODE) {
    const savedAll = playerProgressStore.getAllProgress();
    Object.entries(savedAll).forEach(([rugId, rec]) => {
      if (rec?.completed) rugProgressMap.set(rugId, { pct: 100, done: true });
    });
    playerProgressStore.loadAllSouvenirs()
      .then(rows => milestoneUI.setAlbumEntries(rows))
      .catch(() => {});
  }
  buildRugDock();
  const loaderSub = document.getElementById('loaderSub');

  await Promise.all([
    applyFloorPreset(initialStage.floor || currentFloorPreset, false),
    loadDetailMaps(initialRug?.pipeline || 'tufted')
  ]);
  loaderSub.textContent = '55%';

  await showRug(initialIdx);
  loaderSub.textContent = '100%';

  const overlay = document.getElementById('loaderOverlay');
  overlay.classList.add('fade-out');
  setTimeout(() => overlay.remove(), 400);

  // Gently warm up remaining tool GLBs, detail pipelines & rugs in the background without blocking first paint!
  startGentleBackgroundPreload(initialIdx);

  // Restore user's locally saved custom rugs from IndexedDB seamlessly in the background!
  restoreSavedCustomRugs().catch(err => console.warn('[CustomRugStore] Restore failed:', err));

  animate();
}

async function restoreSavedCustomRugs() {
  const records = await loadAllCustomRugRecords();
  if (!records.length) return;
  for (const rec of records) {
    const m = /^custom_(\d+)$/.exec(rec.id || '');
    if (m) customRugSeq = Math.max(customRugSeq, Number(m[1]) + 1);
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = rec.imageDataUrl;
    }).catch(() => null);
    if (!img) continue;

    const { rugConfig, assetBundle } = forgeCustomRug({
      img,
      id: rec.id,
      name: rec.name,
      preset: rec.preset || 'tufted',
      shape: rec.shape || 'rect',
      thicknessMult: rec.thicknessMult ?? 1.0,
      bindingMult: rec.bindingMult ?? 1.0,
      reliefStrMult: rec.reliefStrMult ?? 1.0,
      textileAmt: rec.textileAmt ?? 1.0,
      grainScale: rec.grainScale ?? 1.0,
      hasGoldMask: Boolean(rec.hasGoldMask),
      hasFringe: Boolean(rec.hasFringe),
      organicWave: rec.organicWave !== false,
      bgTolerance: rec.bgTolerance ?? 36,
      THREE,
      maxAniso,
      getRoundedContactTex,
      makeShapedContactShadowTex
    });
    rugConfig.createdAt = rec.createdAt || Date.now();
    rugCache.set(rugConfig.id, assetBundle);
    RUGS.push(rugConfig);
  }
  buildRugDock();
  if (REQUESTED_RUG_ID && RUGS[activeRugIndex]?.id !== REQUESTED_RUG_ID) {
    const customIdx = RUGS.findIndex(r => r.id === REQUESTED_RUG_ID);
    if (customIdx >= 0 && (IS_STUDIO_MODE || getEffectiveStage(RUGS[customIdx]).published !== false)) {
      await showRug(customIdx, { animatePop: false });
    }
  }
}

boot().catch(err => {
  console.error(err);
  document.getElementById('loaderSub').textContent = '加载失败，请刷新重试';
});
