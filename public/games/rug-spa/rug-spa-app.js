import * as THREE from '../../vendor/three.module.min.js';
import { DETAIL_SPECS, OVERLOCK_SPEC, DEFAULT_STAGE_CONFIG, resolveRugCatalog } from './rug-catalog.js';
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
import { createDebrisField, ensureDebrisTexturesReady } from './debris-3d-engine.js';
import { createFoamBlanket } from './foam-3d-engine.js';
import { createWaterSheet } from './water-3d-engine.js';
import { createAsmrAudioEngine } from './asmr-audio.js';
import { STAGE_STORAGE_KEY, FLOOR_KEY, THEME_KEY, hashStringSeed, createStageStore } from './stage-store.js';
import {
  createLightPresets,
  createNightLampPreset,
  FLOOR_PRESETS,
  buildFloorRoughnessTex,
  buildCourtyardDapplePlane,
  buildFloorDrain
} from './stage-presets.js';
import { RUG_VERT, RUG_FRAG, BINDING_VERT, BINDING_FRAG } from './shaders/rug-shaders.js';
import { createRugGeometryBuilders } from './rug-geometry.js';
import { createGroomTools3D } from './groom-tools-3d.js';
import { createPlayerProgressStore } from './player-progress-store.js';
import { createMilestoneUI } from './milestone-ui.js';
import { CAM_PRESETS, createCameraInputController } from './camera-input-controller.js';
import { createForgeController } from './forge-controller.js';
import { createStudioAuthorController } from './studio-author-controller.js';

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

function showFatalLoaderFallback(title, detail) {
  const overlay = document.getElementById('loaderOverlay');
  if (!overlay) return;
  overlay.classList.remove('fade-out');
  const titleEl = overlay.querySelector('.loader-title');
  const subEl = document.getElementById('loaderSub');
  if (titleEl) titleEl.textContent = title;
  if (subEl) {
    subEl.innerHTML = `${detail}<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><a href="../../" class="btn" style="padding:7px 14px;font-size:13px">← 返回解压清洁屋</a><button type="button" class="btn btn-primary" style="padding:7px 14px;font-size:13px" onclick="location.reload()">刷新重试</button></div>`;
  }
}

function createSafeWebGLRenderer(targetCanvas) {
  try {
    return new THREE.WebGLRenderer({
      canvas: targetCanvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
  } catch (_) {
    try {
      return new THREE.WebGLRenderer({
        canvas: targetCanvas,
        antialias: false
      });
    } catch (err) {
      showFatalLoaderFallback(
        '暂时无法启动 3D 洗护台',
        '当前浏览器或设备未开启 WebGL 图形加速，建议切换 Safari / Chrome 或开启硬件加速后重试。'
      );
      throw err;
    }
  }
}

const renderer = createSafeWebGLRenderer(canvas);

function detectInitialRenderTier(gl) {
  let rendererStr = '';
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
  } catch { /* ignore */ }
  const isSoftwareGpu = /swiftshader|llvmpipe|software|mesa offscreen|microsoft basic render|angle.*warp/i.test(rendererStr);
  const isCoarseOrNarrow = window.innerWidth <= 720 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  const lowCores = Number(navigator.hardwareConcurrency || 8) <= 4;
  if (isSoftwareGpu) return 'low';
  if (isCoarseOrNarrow || lowCores) return 'medium';
  return 'high';
}

let renderQualityTier = detectInitialRenderTier(renderer.getContext());
const maxInitialDpr = renderQualityTier === 'low' ? 1.0 : (renderQualityTier === 'medium' ? 1.35 : 2.0);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxInitialDpr));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

let webglContextLost = false;
let lowPerfMode = renderQualityTier === 'low';
if (lowPerfMode) {
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
}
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
  if (scene.environment) {
    try { scene.environment.dispose(); } catch (_) {}
  }
  scene.environment = createStudioEnvironment();
  const markWashTextures = surf => {
    if (!surf) return;
    if (surf.texture) surf.texture.needsUpdate = true;
    if (surf.dirtTexture) surf.dirtTexture.needsUpdate = true;
    if (surf.grooveTexture) surf.grooveTexture.needsUpdate = true;
    if (surf.waterTexture) surf.waterTexture.needsUpdate = true;
    if (surf.waveTexture) surf.waveTexture.needsUpdate = true;
  };
  markWashTextures(activeWashSurface);
  washCache.forEach(markWashTextures);
  if (activeNapSurface?.texture) activeNapSurface.texture.needsUpdate = true;
  napCache.forEach(surf => {
    if (surf?.texture) surf.texture.needsUpdate = true;
  });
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
  const disposables = [];
  const addPanel = (color, intensity, pos, rot, size) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide
    });
    const geo = new THREE.PlaneGeometry(size[0], size[1]);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    envScene.add(m);
    disposables.push(geo, mat);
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
  disposables.forEach(item => item.dispose());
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
const shadowRes = renderQualityTier === 'high' ? 2048 : 1024;
keyLight.shadow.mapSize.set(shadowRes, shadowRes);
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
const NIGHT_LAMP_PRESET = createNightLampPreset(THREE);
const DAY_HEMI_SKY = new THREE.Color(0xf6f8fc);
const DAY_HEMI_GROUND = new THREE.Color(0x8e887e);
const DAY_FILL_COLOR = new THREE.Color(0xcfe0ff);

function isNightAtelierActive() {
  return !IS_STUDIO_MODE && document.documentElement.getAttribute('data-theme') === 'dark';
}


let savedFloor = null;
try { savedFloor = localStorage.getItem(FLOOR_KEY); } catch (_) {}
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
  uLowPerf: { value: lowPerfMode ? 1.0 : 0.0 },
  uSceneTex: { value: waterRefractRT.texture },
  uResolution: { value: drawBufSize }
};

const UV_BG_COLOR = new THREE.Color(0x101426);
const UV_HEMI_SKY = new THREE.Color(0x3a4288);
const UV_HEMI_GROUND = new THREE.Color(0x121528);
const UV_FILL_COLOR = new THREE.Color(0x5a58d8);
const daylightRig = {
  bgColor: new THREE.Color(0xd5cec2),
  hemiSkyColor: new THREE.Color(0xf6f8fc),
  hemiGroundColor: new THREE.Color(0x8e887e),
  fillColor: new THREE.Color(0xcfe0ff),
  keyInt: 1.85,
  hemiInt: 0.50,
  spotInt: 22,
  fillInt: 0.42,
  envInt: 0.72,
  exposure: 1.0
};
let lastAppliedUvBlend = -1;

function applyUvStudioBlend(uvAmt) {
  const t = Math.max(0, Math.min(1, uvAmt));
  if (Math.abs(t - lastAppliedUvBlend) < 0.0005) return;
  lastAppliedUvBlend = t;
  scene.background.copy(daylightRig.bgColor).lerp(UV_BG_COLOR, t);
  scene.fog.color.copy(scene.background);
  keyLight.intensity = daylightRig.keyInt * (1.0 - t * 0.86);
  windowSpot.intensity = daylightRig.spotInt * (1.0 - t * 0.94);
  hemiLight.intensity = daylightRig.hemiInt * (1.0 - t * 0.56);
  hemiLight.color.copy(daylightRig.hemiSkyColor).lerp(UV_HEMI_SKY, t);
  hemiLight.groundColor.copy(daylightRig.hemiGroundColor).lerp(UV_HEMI_GROUND, t);
  fillLight.color.copy(daylightRig.fillColor).lerp(UV_FILL_COLOR, t);
  fillLight.intensity = daylightRig.fillInt * (1.0 - t * 0.12) + t * 0.28;
  scene.environmentIntensity = daylightRig.envInt * (1.0 - t * 0.78);
  renderer.toneMappingExposure = daylightRig.exposure * (1.0 - t * 0.12);
}

function updateLighting(forceDaylight = false) {
  const nightMode = !forceDaylight && isNightAtelierActive();
  const p = nightMode ? NIGHT_LAMP_PRESET : LIGHT_PRESETS[currentLightPreset];
  const fp = FLOOR_PRESETS[currentFloorPreset] || FLOOR_PRESETS.terrazzo;
  const horizonBg = nightMode
    ? p.bg
    : (fp.fog?.[currentLightPreset] ?? p.bg);
  daylightRig.bgColor.setHex(horizonBg);
  daylightRig.hemiSkyColor.copy(nightMode ? p.hemiSky : DAY_HEMI_SKY);
  daylightRig.hemiGroundColor.copy(nightMode ? p.hemiGround : DAY_HEMI_GROUND);
  daylightRig.fillColor.copy(nightMode ? p.fillColor : DAY_FILL_COLOR);
  daylightRig.keyInt = p.keyInt;
  daylightRig.hemiInt = p.hemiInt;
  daylightRig.spotInt = p.spotInt;
  daylightRig.fillInt = p.fillInt;
  daylightRig.envInt = p.envInt;
  daylightRig.exposure = p.exposure;

  keyLight.color.copy(p.keyColor);

  const rad = ((nightMode ? 54 : sunAngleDeg) * Math.PI) / 180;
  keyLight.position.set(
    Math.cos(rad) * p.keyDist,
    p.keyElev,
    Math.sin(rad) * p.keyDist
  );

  // Sync warm window sunbeam / evening pendant lamp pool over the rug
  windowSpot.color.setHex(p.spotColor);
  windowSpot.position.set(
    nightMode ? 0.55 : Math.cos(rad) * (p.keyDist * 0.82),
    nightMode ? 5.2 : p.keyElev * 1.15,
    nightMode ? 0.45 : Math.sin(rad) * (p.keyDist * 0.82)
  );
  windowSpot.target.position.set(
    nightMode ? 0 : -Math.cos(rad) * 0.45,
    0,
    nightMode ? 0 : -Math.sin(rad) * 0.45
  );
  windowSpot.target.updateMatrixWorld();

  lastAppliedUvBlend = -1;
  applyUvStudioBlend(sharedUniforms.uInspectMode.value);

  sharedUniforms.uLightDir.value.copy(keyLight.position).normalize();
  sharedUniforms.uLightColor.value.copy(p.keyColor);
  sharedUniforms.uLightIntensity.value = p.keyInt * (nightMode ? 0.72 : 0.68);
  sharedUniforms.uAmbientColor.value.copy(p.ambientColor);
  sharedUniforms.uAmbientIntensity.value = p.hemiInt * (nightMode ? 1.12 : 0.96);
  if (lowPerfMode) renderer.shadowMap.needsUpdate = true;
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
const sharedSoilReadyList = [];
function loadSharedSoilTex(path, isColor) {
  let settle = null;
  sharedSoilReadyList.push(new Promise(resolve => { settle = resolve; }));
  const tex = sharedSoilLoader.load(
    path,
    () => settle && settle(),
    undefined,
    () => settle && settle()
  );
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}
const sharedSoilAlbedo = loadSharedSoilTex('../../assets/textures/debris/soil_albedo.webp?v=1', true);
const sharedSoilNormal = loadSharedSoilTex('../../assets/textures/debris/soil_normal.webp?v=1', false);
const sharedSoilReadyPromise = Promise.all(sharedSoilReadyList);

const floorDrain = buildFloorDrain(THREE);
scene.add(floorDrain);

const floorCache = new Map();
let floorApplySeq = 0;
let appliedFloorKey = null;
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
  appliedFloorKey = resolvedKey;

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
let activeOverlaySpec = null;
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
    dust: st.dust ?? 1.0,
    stainHue: st.stainHue || 'coffee'
  });
  if (activeDebrisField) {
    activeDebrisField.syncPileHeight(getEffectivePileTopY(activeRugThickness, 0.92));
    activeDebrisField.populate(seed + 3.1, st.debrisDensity ?? 0.92, {
      profile: st.debrisProfile || 'default'
    });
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
      dust: st.dust ?? 1.0,
      stainHue: st.stainHue || 'coffee'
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
    field.populate((st.dirtSeed ?? hashStringSeed(rug.id)) + 3.1, st.debrisDensity ?? 0.92, {
      profile: st.debrisProfile || 'default'
    });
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
function showMilestoneBanner(text, durationMs = 2100) {
  if (IS_STUDIO_MODE || !text) return;
  const el = document.getElementById('milestoneBanner');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(milestoneBannerTimer);
  milestoneBannerTimer = setTimeout(() => el.classList.remove('show'), Math.max(1200, Number(durationMs) || 2100));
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

function captureRugSnapshot(rug, { hideFoam = false, hideWater = false } = {}) {
  if (!rug || !renderer || !renderer.domElement) return null;
  const domW = renderer.domElement.width || 640;
  const domH = renderer.domElement.height || 480;
  if (domW < 40 || domH < 40) return null;

  // Match live canvas aspect so we never resize WebGL buffer, then center-crop exact 4:3 framing!
  const canvasAspect = domW / domH;
  snapCam.aspect = canvasAspect;
  snapCam.updateProjectionMatrix();

  const phi = 0.015; // crisp symmetrical top-down flat-lay editorial framing (neat & square!)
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
  const rD = (padD * 0.5) / Math.max(0.15, effHalfV);
  const r = Math.max(rW, rD, 3.8);

  snapCam.position.set(0, 0.04 + r * cosP, r * sinP);
  snapCam.lookAt(0, 0.04, 0);
  snapCam.updateMatrixWorld();

  // Temporarily hide tools, transient steam/sparkle particles, glints, droplets, runoff, water puddles, pulse ring, UV mode & shimmer sweep
  const prevWashVis = washTools3D?.root?.visible ?? false;
  const prevParticlesVis = washTools3D?.particles?.visible ?? false;
  const prevGlintsVis = washTools3D?.cleanGlints?.visible ?? false;
  const prevDropsVis = washTools3D?.waterDropletsMesh?.visible ?? false;
  const prevRunoffVis = washTools3D?.runoffMesh?.visible ?? false;
  const prevFoamVis = activeFoamBlanket?.mesh?.visible ?? false;
  const prevWaterVis = activeWaterSheet?.mesh?.visible ?? false;
  const prevGroomVis = spaToolVis?.root?.visible ?? false;
  const prevSpotVis = spotGuideGroup.visible;
  const prevRugScaleY = rugRoot.scale.y;
  const prevRugScaleX = rugRoot.scale.x;
  const prevDebrisScaleY = debrisRoot.scale.y;
  const prevInspect = sharedUniforms.uInspectMode.value;
  const prevSweep = sharedUniforms.uSweepStrength.value;
  const prevDappleOpacity = courtyardDappleMesh.material.opacity;
  const wasNight = isNightAtelierActive();
  const suppressWater = Boolean(hideWater || hideFoam);

  if (washTools3D?.root) washTools3D.root.visible = false;
  if (washTools3D?.particles) washTools3D.particles.visible = false;
  if (washTools3D?.cleanGlints) washTools3D.cleanGlints.visible = false;
  if (washTools3D?.waterDropletsMesh) washTools3D.waterDropletsMesh.visible = false;
  if (washTools3D?.runoffMesh) washTools3D.runoffMesh.visible = false;
  if (hideFoam && activeFoamBlanket?.mesh) activeFoamBlanket.mesh.visible = false;
  if (suppressWater && activeWaterSheet?.mesh) activeWaterSheet.mesh.visible = false;
  if (spaToolVis?.root) spaToolVis.root.visible = false;
  spotGuideGroup.visible = false;
  rugRoot.scale.set(1, 1, 1);
  debrisRoot.scale.set(1, 1, 1);
  sharedUniforms.uInspectMode.value = 0.0;
  sharedUniforms.uSweepStrength.value = 0.0;
  // Always capture BEFORE & AFTER souvenirs under consistent studio daylight so toggling light/dark mid-wash never mismatches!
  if (wasNight) {
    updateLighting(true);
  } else {
    applyUvStudioBlend(0.0);
  }
  courtyardDappleMesh.material.opacity = LIGHT_PRESETS[currentLightPreset]?.dappleOpacity ?? 0.55;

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
    if (washTools3D?.cleanGlints) washTools3D.cleanGlints.visible = prevGlintsVis;
    if (washTools3D?.waterDropletsMesh) washTools3D.waterDropletsMesh.visible = prevDropsVis;
    if (washTools3D?.runoffMesh) washTools3D.runoffMesh.visible = prevRunoffVis;
    if (hideFoam && activeFoamBlanket?.mesh) activeFoamBlanket.mesh.visible = prevFoamVis;
    if (suppressWater && activeWaterSheet?.mesh) activeWaterSheet.mesh.visible = prevWaterVis;
    if (spaToolVis?.root) spaToolVis.root.visible = prevGroomVis;
    spotGuideGroup.visible = prevSpotVis;
    rugRoot.scale.set(prevRugScaleX, prevRugScaleY, prevRugScaleX);
    debrisRoot.scale.set(prevRugScaleX, prevDebrisScaleY, prevRugScaleX);
    sharedUniforms.uInspectMode.value = prevInspect;
    sharedUniforms.uSweepStrength.value = prevSweep;
    if (wasNight) {
      updateLighting(false);
    } else {
      applyUvStudioBlend(prevInspect);
    }
    courtyardDappleMesh.material.opacity = prevDappleOpacity;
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
  // Wait for soil & 3D debris atlases plus two paint frames so GPU uploads complete before snapping BEFORE photo
  Promise.all([sharedSoilReadyPromise, ensureDebrisTexturesReady(THREE)]).then(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (RUGS[activeRugIndex]?.id !== rug.id) return;
        if (session.beforeDataUrl) return;
        session.beforeDataUrl = captureRugSnapshot(rug);
      });
    });
  });
}

let celebrateOpenTimer = null;
const milestoneUI = createMilestoneUI({
  onGoGroom: () => setStudioMode('groom'),
  onNextRug: () => goToNextPublishedRug(),
  getCatalogRugs: () => RUGS.filter(r => !r.isDraft && getEffectiveStage(r).published !== false),
  onSelectRug: (rugId) => {
    const idx = RUGS.findIndex(r => r.id === rugId);
    if (idx >= 0) showRug(idx);
  },
  onToast: (msg, dur) => showMilestoneBanner(msg, dur)
});

function syncRugCardBadge(rugId, pct, done) {
  if (!rugId) return;
  const saved = !IS_STUDIO_MODE ? playerProgressStore.getRugProgress(rugId) : null;
  const effectiveDone = Boolean(done || (saved?.completed && pct === 0));
  rugProgressMap.set(rugId, { pct, done: effectiveDone });
  const badge = document.querySelector(`.rug-clean-badge[data-rug-badge="${CSS.escape(rugId)}"]`);
  if (!badge) return;
  if (effectiveDone) {
    badge.textContent = '已焕新';
    badge.classList.add('visible', 'done');
  } else if (pct > 0) {
    badge.textContent = `${pct}%`;
    badge.classList.add('visible');
    badge.classList.remove('done');
  } else {
    badge.classList.remove('visible', 'done');
  }
}

let lastRecommendedRackTool = null;
function setRecommendedRackTool(toolKey) {
  let targetBtn = null;
  document.querySelectorAll('#playWashRack .rack-tool-btn').forEach(btn => {
    const match = Boolean(toolKey && btn.dataset.tool === toolKey);
    btn.dataset.recommended = match ? 'true' : 'false';
    if (match) targetBtn = btn;
  });
  if (toolKey && toolKey !== lastRecommendedRackTool && targetBtn && window.innerWidth <= 720) {
    try {
      targetBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    } catch (_) {}
  }
  lastRecommendedRackTool = toolKey || null;
}

function syncWashProgressUI(triggerCelebrate = false) {
  if (!activeWashSurface) return;
  const st = activeWashSurface.state;
  const remDebris = activeDebrisField ? activeDebrisField.state.remaining : 0;
  const dirtPct = st.dirtCleanPct ?? st.cleanPct;
  const isDirtCleared = dirtPct >= 99 && !st.hasVisibleDirt && remDebris === 0;
  const isCleanEnough = isDirtCleared && !st.hasVisibleFoam;
  const isDryEnough = st.dryPct >= 97 && !st.hasVisibleWet && st.wetAvg <= 0.032 && st.waterAvg <= 0.012;
  const isSparkling = isCleanEnough && isDryEnough;

  const curRug = RUGS[activeRugIndex];
  const session = (!IS_STUDIO_MODE && curRug) ? rugSessionMap.get(curRug.id) : null;
  if (session && (st.foamAvg > 0.04 || st.hasVisibleFoam)) {
    session.seenFoam = true;
  }

  let displayPct;
  if (isSparkling) {
    displayPct = 100;
  } else if (isCleanEnough && !isDryEnough) {
    // Smooth 94% -> 99% drying progression; only hits 99% when down to the very last damp spot (dryPct >= 94)
    const dryNorm = Math.min(1, st.dryPct / 97);
    const rawDryDisplay = 94 + Math.floor(dryNorm * 5);
    displayPct = st.dryPct < 94 ? Math.min(98, rawDryDisplay) : Math.min(99, rawDryDisplay);
  } else {
    const basePct = Math.max(0, Math.round(st.cleanPct));
    displayPct = (st.hasVisibleWet && basePct > 94) ? 94 : Math.min(99, basePct);
  }

  let shortHint = '';

  if (isSparkling) {
    shortHint = '焕然一新';
    if (triggerCelebrate && !st.completedNotified) {
      st.completedNotified = true;
      activeWashSurface.clearFloorApronResiduals?.();
      if (session) {
        session.mComplete = true;
      }
      setRecommendedRackTool(null);
      // Gently clear active drag & lift tool out of the way so the player savors the spotless rug unobstructed
      if (!IS_STUDIO_MODE) {
        camInput.clearDragMode();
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
        const sparkY = 0.014 + getEffectivePileTopY(curRug.thickness, 1.0);
        washTools3D.triggerCleanSparkles(curRug.width, curRug.depth, sparkY, 42);
        if (!IS_STUDIO_MODE) {
          const debrisCleared = session ? session.initialDebris : (activeDebrisField?.state?.total || 0);
          const rec = playerProgressStore.recordCompletion(curRug.id, { debrisCleared });
          const afterDataUrl = captureRugSnapshot(curRug, { hideFoam: true, hideWater: true });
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
    // Calm, non-redundant observational status (ring already shows overall %, never duplicate it!)
    if (isCleanEnough && !isDryEnough) {
      shortHint = `已洗净 · 干爽 ${st.dryPct}%`;
    } else if (remDebris > 0) {
      shortHint = (st.hasVisibleFoam || st.foamAvg > 0.03)
        ? `剩余杂物 ${remDebris} · 冲水去泡`
        : `剩余杂物 ${remDebris}`;
    } else if (st.foamAvg > 0.03 || st.hasVisibleFoam) {
      shortHint = isDirtCleared
        ? '污渍已溶 · 冲水去泡'
        : '起泡乳化中 · 冲水后焕净';
    } else if (st.hasVisibleWet && st.dryPct < 96) {
      shortHint = `干爽 ${st.dryPct}% · 清理残污`;
    } else {
      shortHint = '继续清理残污';
    }
  }

  // Sync boutique Top-Center Player Progress HUD + Left-Rail Rug Badge
  const playHud = document.getElementById('playStatusHud');
  if (playHud) {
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
        hintEl.innerHTML = '<span class="uv-legend-row">'
          + '<span class="uv-legend-chip"><span class="uv-dot stain"></span>污渍</span>'
          + '<span class="uv-legend-chip"><span class="uv-dot dust"></span>干灰</span>'
          + '<span class="uv-legend-chip"><span class="uv-dot foam"></span>残泡水汽</span>'
          + '</span>';
      } else if (studioMode === 'groom') {
        hintEl.textContent = '顺毛理绒中 · 轻滑绒面梳出丝绒光影';
      } else if (showSpotHint) {
        const spotSuffix = isCleanEnough ? '点圆环找潮湿处' : '点圆环找残污';
        hintEl.textContent = `${shortHint} · ${spotSuffix}`;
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
  activeWaterSheet = null;
  activeFoamBlanket = null;
  activeOverlaySpec = null;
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

function getEffectivePileTopY(thickness = activeRugThickness, ratio = 0.92) {
  const liftMult = 0.86 + 0.14 * pileLengthMult;
  const extraPlush = (pileLengthMult - 1.0) * 0.020;
  return Math.max(0.004, 0.002 + thickness * reliefMult * liftMult * ratio + extraPlush);
}

function ensureActiveWaterSheet() {
  if (activeWaterSheet || !activeOverlaySpec) return activeWaterSheet;
  const s = activeOverlaySpec;
  activeWaterSheet = createWaterSheet(THREE, {
    widthWorld: s.topW,
    depthWorld: s.topD,
    washSurface: s.washSurface,
    alphaTex: s.alphaTex,
    isShaped: s.isShaped,
    aspect: s.aspect,
    cornerRadius: s.cornerRadius,
    pileBaseY: getEffectivePileTopY(s.rugThickness, 0.87),
    qualityTier: renderQualityTier,
    sharedUniforms
  });
  rugRoot.add(activeWaterSheet.mesh);
  return activeWaterSheet;
}

function ensureActiveFoamBlanket() {
  if (activeFoamBlanket || !activeOverlaySpec) return activeFoamBlanket;
  const s = activeOverlaySpec;
  activeFoamBlanket = createFoamBlanket(THREE, {
    widthWorld: s.topW,
    depthWorld: s.topD,
    washSurface: s.washSurface,
    alphaTex: s.alphaTex,
    isShaped: s.isShaped,
    aspect: s.aspect,
    cornerRadius: s.cornerRadius,
    pileBaseY: getEffectivePileTopY(s.rugThickness, 0.88),
    qualityTier: renderQualityTier,
    sharedUniforms
  });
  rugRoot.add(activeFoamBlanket.mesh);
  return activeFoamBlanket;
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
  if (targetFloor !== appliedFloorKey || !floorMat.map) {
    return applyFloorPreset(targetFloor, false).catch(err => console.warn('[Floor] Stage apply failed:', err));
  }
  document.querySelectorAll('[data-floor]').forEach(b => {
    b.classList.toggle('active', b.dataset.floor === targetFloor);
  });
  return Promise.resolve();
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
  let floorReadyPromise = Promise.resolve();
  if (!preserveEnv) {
    workingStage = { ...stage };
    stageDirty = false;
    floorReadyPromise = applyStageEnvironment(workingStage);
    studioAuthor?.syncStageAuthorUI();
  }

  updateInfoUI(rug, index);

  const [assets, detail] = await Promise.all([
    ensureRugAssets(rug),
    ensureDetailPipeline(rug.pipeline),
    ensureOverlockMaps(),
    floorReadyPromise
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
      uBindingTint: { value: rug.bindingTint || new THREE.Color(0xffffff) },
      uBindingTintAmt: { value: rug.bindingTintAmt ?? 0.0 },
      uInspectMode: sharedUniforms.uInspectMode,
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
  const isLowTier = renderQualityTier === 'low';
  const isMedTier = renderQualityTier === 'medium';
  const segX = rug.isShaped
    ? (isLowTier ? 104 : (isMedTier ? 136 : 200))
    : (isLowTier ? 104 : (isMedTier ? 140 : 220));
  const segZ = rug.isShaped
    ? (isLowTier ? 104 : (isMedTier ? 136 : 200))
    : (isLowTier ? 72 : (isMedTier ? 96 : 148));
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
  const startClean = Boolean(inForge) || (IS_STUDIO_MODE && (studioAuthor ? studioAuthor.getStudioDesignTab() : 'material') === 'material');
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
      uLowPerf: sharedUniforms.uLowPerf,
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

  // Defer heavy 3D water sheet & 3D foam blanket meshes/shaders until foam or water is actually used!
  // (Immediately mounts if switching back to a cached rug that already has active water or suds.)
  activeOverlaySpec = {
    topW,
    topD,
    washSurface,
    alphaTex: assets.alpha || dummyWhiteTex,
    isShaped: Boolean(rug.isShaped),
    aspect: topW / topD,
    cornerRadius: rug.cornerRadius,
    rugThickness: rug.thickness
  };
  if (washSurface.state.hasActiveWater || activeTool === 'rinse' || activeTool === 'squeegee') {
    ensureActiveWaterSheet();
  }
  if (washSurface.state.hasActiveFoam || activeTool === 'foam') {
    ensureActiveFoamBlanket();
  }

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
  if (lowPerfMode) renderer.shadowMap.needsUpdate = true;
  if (!IS_STUDIO_MODE) {
    captureBeforeSnapshotForCurrentRug();
  }
}

// =========================================================
// 8. 3D TACTILE SPA TOOLS + CAMERA & POINTER INPUT CONTROLLER
// =========================================================
const asmrAudio = createAsmrAudioEngine();
let activeTool = IS_STUDIO_MODE ? 'view' : 'vacuum';
let brushSizeKey = 'md';
let studioMode = 'wash'; // 'wash' | 'groom'
let lastWashTool = 'vacuum';
let lastGroomTool = 'brush';

const spaToolVis = createGroomTools3D(THREE, scene);
const washTools3D = createWashTools3D(THREE, scene, sharedUniforms);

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
  targetGroomYaw: 0,
  groomYaw: 0,
  smoothDx: 0,
  smoothDz: 0,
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
  if (isGroomTool(activeTool)) {
    spaToolVis.ensureModelLoaded(activeTool);
  }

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

const camInput = createCameraInputController({
  THREE,
  canvas,
  stageWrap,
  camera,
  RUGS,
  BRUSH_SIZE_MULTS,
  sharedUniforms,
  brushRuntime,
  washTools3D,
  asmrAudio,
  milestoneUI,
  getActiveRugIndex: () => activeRugIndex,
  getActiveRugThickness: () => activeRugThickness,
  getReliefMult: () => reliefMult,
  getEffectivePileTopY,
  getActiveTool: () => activeTool,
  getBrushSizeKey: () => brushSizeKey,
  getActiveBrushRadius,
  isWashTool,
  getActiveNapSurface: () => activeNapSurface,
  getActiveWashSurface: () => activeWashSurface,
  getActiveAlphaSampler: () => activeAlphaSampler,
  setActiveToolVisShown,
  recomputeActiveWashStats,
  syncWashProgressUI,
  onNeedsFoam: () => {
    if (IS_STUDIO_MODE) return;
    setRecommendedRackTool('foam');
    showMilestoneBanner('🫧 顽固污渍需要先喷泡沫软化，再用圆刷揉搓');
  }
});
const { camState, computeFitRadius, refreshCanvasCursor } = camInput;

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
    const badgeTxt = prog?.done ? '已焕新' : (prog?.pct > 0 ? `${prog.pct}%` : '');
    const cleanBadgeHtml = !IS_STUDIO_MODE
      ? `<span class="rug-clean-badge${badgeCls}" data-rug-badge="${escapeHtml(r.id)}">${escapeHtml(badgeTxt)}</span>`
      : '';

    card.innerHTML = `
      ${cleanBadgeHtml}
      <div class="rug-thumb-mat${r.isShaped ? ' shaped' : ''}">
        <img class="rug-thumb${r.isShaped ? ' shaped' : ''}" alt="" />
      </div>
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
      if (IS_STUDIO_MODE && forgeCtrl.isForgeOpen() && idx !== forgeCtrl.getTargetIndex()) {
        await forgeCtrl.cancelForgeDrawer({ restorePrev: false });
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
        forgeCtrl.openForgeDrawer(idx);
      };

      const delMini = document.createElement('button');
      delMini.type = 'button';
      delMini.className = 'rug-mini-act danger';
      delMini.title = '删除此自定义地毯';
      delMini.textContent = '🗑️';
      delMini.onclick = (e) => {
        e.stopPropagation();
        forgeCtrl.deleteCustomRug(idx);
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
    addBtn.onclick = () => forgeCtrl.openForgeDrawer(null);
    dock.appendChild(addBtn);
  }
}

document.getElementById('railCollapseBtn').onclick = () => {
  document.body.classList.add('rail-collapsed');
};
document.getElementById('railReopenBtn').onclick = () => {
  document.body.classList.remove('rail-collapsed');
};

// =========================================================
// 9B. LIVE 3D PREVIEW CUSTOM RUG FORGE CONTROLLER
// =========================================================
const forgeCtrl = createForgeController({
  THREE,
  IS_STUDIO_MODE,
  REQUESTED_RUG_ID,
  RUGS,
  rugCache,
  napCache,
  washCache,
  debrisCache,
  stageStore,
  maxAniso,
  getRoundedContactTex,
  makeShapedContactShadowTex,
  getActiveRugIndex: () => activeRugIndex,
  setActiveRugIndex: idx => { activeRugIndex = idx; },
  getEffectiveStage,
  hasSavedStageOverride,
  buildRugDock,
  showRug,
  updateInfoUI,
  syncStudioPreviewState: () => studioAuthor.syncStudioPreviewState()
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
  const on = Boolean(nextOn);
  camInput.setPanModeToggle(on);
  if (panModeBtn) panModeBtn.classList.toggle('active', on);
  if (playPanBtn) playPanBtn.classList.toggle('active', on);
  refreshCanvasCursor();
}

if (panModeBtn) panModeBtn.addEventListener('click', () => setPanMode(!camInput.isPanMode()));
if (playPanBtn) playPanBtn.addEventListener('click', () => setPanMode(!camInput.isPanMode()));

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
  if (nextTool === 'foam') ensureActiveFoamBlanket();
  if (nextTool === 'rinse' || nextTool === 'squeegee') ensureActiveWaterSheet();
  document.querySelectorAll('[data-tool]').forEach(b => {
    b.classList.toggle('active', b.dataset.tool === nextTool);
  });
  if (activeTool !== 'view' && camInput.isPanMode()) {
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
  document.documentElement.classList.toggle('uv-dark-room', uvInspectEnabled);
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
  if (studioMode === 'groom') {
    spaToolVis.preloadAll();
  }
  setActiveTool(studioMode === 'wash' ? lastWashTool : lastGroomTool);
  syncWashProgressUI(false);
  if (typeof syncPlayRackScrollCue === 'function') {
    requestAnimationFrame(syncPlayRackScrollCue);
  }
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

const rewashConfirmModal = document.getElementById('rewashConfirmModal');
const rewashConfirmDesc = document.getElementById('rewashConfirmDesc');
const rewashCancelBtn = document.getElementById('rewashCancelBtn');
const rewashProceedBtn = document.getElementById('rewashProceedBtn');

function closeRewashConfirm() {
  if (!rewashConfirmModal) return;
  rewashConfirmModal.classList.remove('open');
  rewashConfirmModal.setAttribute('aria-hidden', 'true');
}

function hasWashProgressToLose() {
  if (!activeWashSurface) return false;
  const st = activeWashSurface.state;
  const remDebris = activeDebrisField ? activeDebrisField.state.remaining : 0;
  const totalDebris = activeDebrisField ? activeDebrisField.state.total : 0;
  return Boolean(
    st.completedNotified ||
    st.cleanPct >= 1 ||
    st.foamAvg > 0.015 ||
    st.wetAvg > 0.03 ||
    (totalDebris > 0 && remDebris < totalDebris)
  );
}

function requestRewashCurrentRug() {
  if (IS_STUDIO_MODE || !rewashConfirmModal || !hasWashProgressToLose()) {
    triggerRewashCurrentRug();
    return;
  }
  if (rewashConfirmDesc && activeWashSurface) {
    const st = activeWashSurface.state;
    rewashConfirmDesc.textContent = st.completedNotified
      ? '重洗会重新铺上污渍，图鉴里的纪念照仍会保留。'
      : `当前已清洗 ${Math.max(1, Math.round(st.cleanPct))}%，重洗会重置进度，纪念照仍会保留。`;
  }
  rewashConfirmModal.classList.add('open');
  rewashConfirmModal.setAttribute('aria-hidden', 'false');
}

document.getElementById('playResetWashBtn')?.addEventListener('click', requestRewashCurrentRug);
rewashCancelBtn?.addEventListener('click', closeRewashConfirm);
rewashProceedBtn?.addEventListener('click', () => {
  closeRewashConfirm();
  triggerRewashCurrentRug();
});
rewashConfirmModal?.addEventListener('click', e => {
  if (e.target === rewashConfirmModal) closeRewashConfirm();
});
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && rewashConfirmModal?.classList.contains('open')) {
    closeRewashConfirm();
  }
});

// Mobile horizontal tool tray scroll-cue state (fade + chevron hint when tools sit off-screen to the right)
const playRackScrollWrap = document.getElementById('playRackScrollWrap');
const playRackCard = document.getElementById('playRackCard');
const playRackMoreBtn = document.getElementById('playRackMoreBtn');
function syncPlayRackScrollCue() {
  if (!playRackScrollWrap || !playRackCard) return;
  const isMobileTray = window.innerWidth <= 720;
  const hasMoreRight = isMobileTray && (playRackCard.scrollLeft + playRackCard.clientWidth < playRackCard.scrollWidth - 8);
  playRackScrollWrap.classList.toggle('has-more-right', hasMoreRight);
}
playRackCard?.addEventListener('scroll', syncPlayRackScrollCue, { passive: true });
playRackMoreBtn?.addEventListener('click', () => {
  if (!playRackCard) return;
  playRackCard.scrollBy({ left: 148, behavior: 'smooth' });
});
window.addEventListener('resize', () => {
  syncPlayRackScrollCue();
  if (!IS_STUDIO_MODE && window.innerWidth <= 720 && lastViewportWidth > 720) {
    document.body.classList.add('rail-collapsed');
  }
  lastViewportWidth = window.innerWidth;
});
let lastViewportWidth = window.innerWidth;
requestAnimationFrame(syncPlayRackScrollCue);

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
const playSmoothText = document.getElementById('playSmoothText');
const playSmoothIcon = document.getElementById('playSmoothIcon');
let smoothSweepDirZ = -1; // -1 = sweep bottom->top (向上顺毛·亮泽), +1 = sweep top->bottom (向下逆毛·深邃)
function syncSmoothAllLabel() {
  if (playSmoothText) playSmoothText.textContent = smoothSweepDirZ < 0 ? '顺毛' : '逆毛';
  if (playSmoothIcon) playSmoothIcon.classList.toggle('flipped', smoothSweepDirZ > 0);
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
const studioAuthor = createStudioAuthorController({
  IS_STUDIO_MODE,
  DEFAULT_STAGE_CONFIG,
  RUGS,
  stageStore,
  getActiveRugIndex: () => activeRugIndex,
  getWorkingStage: () => workingStage,
  setWorkingStage: next => { workingStage = next; },
  isStageDirty: () => stageDirty,
  setStageDirty: val => { stageDirty = Boolean(val); },
  getActiveWashSurface: () => activeWashSurface,
  getActiveDebrisField: () => activeDebrisField,
  getDefaultStageForRug,
  getEffectiveStage,
  hasSavedStageOverride,
  applyStageEnvironment,
  applyStageDirtToRug,
  applyFloorPreset,
  applyReliefValue,
  applyPileLengthValue,
  applyPileGrainValue,
  applySheenMultValue,
  setLightPreset: preset => { currentLightPreset = preset; },
  setSunAngleDeg: deg => { sunAngleDeg = deg; },
  updateLighting,
  syncContactShadowOffset,
  recomputeActiveWashStats,
  syncWashProgressUI,
  buildRugDock,
  showStageToast,
  isForgeOpen: () => forgeCtrl.isForgeOpen()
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
  if (!IS_STUDIO_MODE) {
    updateLighting();
    syncContactShadowOffset();
  }
}
let savedTheme = null;
try { savedTheme = localStorage.getItem(THEME_KEY); } catch (_) {}
if (!savedTheme) {
  savedTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
applyTheme(savedTheme);
function toggleUiTheme() {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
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
  const curRug = RUGS[activeRugIndex];
  const activeCamKey = document.querySelector('[data-cam].active')?.dataset.cam;
  if (curRug && (activeCamKey === 'front' || activeCamKey === 'top' || !activeCamKey)) {
    const phiUse = CAM_PRESETS[activeCamKey || 'front']?.phi ?? camState.targetPhi;
    camState.targetRadius = computeFitRadius(curRug, phiUse);
  }
}
new ResizeObserver(handleResize).observe(stageWrap);
handleResize();

function applyLowPerfDegradation() {
  if (lowPerfMode) return;
  lowPerfMode = true;
  renderQualityTier = 'low';
  sharedUniforms.uLowPerf.value = 1.0;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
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
let lowPerfNextRenderAt = 0;

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  // On software / ultra-low-end GPUs, give the browser compositor & input queue breathing room between heavy frames
  if (lowPerfMode && now < lowPerfNextRenderAt) {
    return;
  }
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
  const isActivelyPressing = camInput.getDragMode() === 'brush' && brushRuntime.pressing;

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
    if (fluidChanged || debrisChanged || (camInput.getDragMode() === 'brush' && brushRuntime.statsTimer > 0.14)) {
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
  const uvLevel = uvInspectSmooth < 0.002 ? 0.0 : (uvInspectSmooth > 0.998 ? 1.0 : uvInspectSmooth);
  sharedUniforms.uInspectMode.value = uvLevel;
  applyUvStudioBlend(uvLevel);
  sharedUniforms.uTime.value += dt;
  // Gentle afternoon courtyard tree-shadow breeze drift across the studio floor (hidden at night!)
  courtyardDappleMesh.position.x = Math.sin(sharedUniforms.uTime.value * 0.38) * 0.18;
  courtyardDappleMesh.position.z = -0.4 + Math.cos(sharedUniforms.uTime.value * 0.29) * 0.14;
  const baseDapple = isNightAtelierActive()
    ? 0.0
    : (LIGHT_PRESETS[currentLightPreset]?.dappleOpacity ?? 0.55);
  courtyardDappleMesh.material.opacity = baseDapple * (1.0 - uvInspectSmooth);

  // Diagonal warm sunlit sheen ribbon gliding smoothly across freshly dried wool
  if (sweepAnim.active) {
    sweepAnim.elapsed += dt;
    const t = sweepAnim.elapsed / sweepAnim.dur;
    if (t >= 1.0) {
      sweepAnim.active = false;
      sharedUniforms.uSweepStrength.value = 0.0;
      sharedUniforms.uSweepProgress.value = -0.5;
    } else {
      const eased = t * t * (3.0 - 2.0 * t);
      sharedUniforms.uSweepProgress.value = -0.16 + eased * 1.32;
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

  // Shortest-arc smooth yaw rotation aligning wash tools with stroke velocity
  let dYaw = brushRuntime.targetYaw - brushRuntime.yaw;
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;
  brushRuntime.yaw += dYaw * Math.min(1, dt * 12);

  // Bidirectional 180°-symmetric shortest-arc yaw for grooming brush & carpet rake:
  // Pushing forward & pulling back along any axis wraps dGroom -> 0 (ZERO 180° spinning!)
  let dGroom = brushRuntime.targetGroomYaw - brushRuntime.groomYaw;
  while (dGroom > Math.PI * 0.5) dGroom -= Math.PI;
  while (dGroom < -Math.PI * 0.5) dGroom += Math.PI;
  brushRuntime.groomYaw += dGroom * Math.min(1, dt * 7.5);

  brushRuntime.tilt += (brushRuntime.targetTilt - brushRuntime.tilt) * Math.min(1, dt * 12);
  brushRuntime.targetTilt *= Math.max(0, 1 - dt * 6);

  if (spaToolVis.root.visible) {
    const hoverLift = (activeTool === 'palm' ? 0.012 : 0.064) * (1.0 - brushRuntime.pressAmt * 0.88);
    const overheadT = Math.max(0, Math.min(1, (0.62 - camState.phi) / 0.46));
    const sightScale = getActiveBrushRadius() * (1.0 - overheadT * 0.12);
    spaToolVis.root.scale.setScalar(sightScale);
    spaToolVis.root.position.x += (brushRuntime.worldX - spaToolVis.root.position.x) * Math.min(1, dt * 28);
    spaToolVis.root.position.z += (brushRuntime.worldZ - spaToolVis.root.position.z) * Math.min(1, dt * 28);
    spaToolVis.root.position.y = pileTopY + hoverLift;
    if (activeTool === 'palm') {
      spaToolVis.root.rotation.set(0, 0, 0, 'YXZ');
    } else {
      spaToolVis.root.rotation.set(brushRuntime.tilt * 0.45, brushRuntime.groomYaw, 0, 'YXZ');
    }
    spaToolVis.updateToolAnim(activeTool, brushRuntime.pressing, dt);
  }

  if (washTools3D.root.visible) {
    const isAirTool = activeTool === 'foam' || activeTool === 'rinse' || activeTool === 'dryer';
    const baseLift = isAirTool ? 0.065 : (activeTool === 'vacuum' ? 0.014 : 0.042);
    const hoverLift = baseLift * (1.0 - brushRuntime.pressAmt * (isAirTool ? 0.45 : 0.94));
    // Overhead sightline polish: in steep/top-down views, slightly compact the 3D tool & shift its bulky body
    // gently back along the handle axis so the player always has a clear view of the dirt under the nozzle!
    const overheadT = Math.max(0, Math.min(1, (0.62 - camState.phi) / 0.46));
    const sightScale = getActiveBrushRadius() * (1.0 - overheadT * 0.15);
    washTools3D.root.scale.setScalar(sightScale);
    const offsetBack = overheadT * (activeTool === 'vacuum' ? 0.14 : (isAirTool ? 0.12 : 0.07));
    const targetX = brushRuntime.worldX + offsetBack * 0.35;
    const targetZ = brushRuntime.worldZ + offsetBack;
    washTools3D.root.position.x += (targetX - washTools3D.root.position.x) * Math.min(1, dt * 28);
    washTools3D.root.position.z += (targetZ - washTools3D.root.position.z) * Math.min(1, dt * 28);
    washTools3D.root.position.y = pileTopY + hoverLift;
    const yawUse = (activeTool === 'squeegee' || activeTool === 'vacuum') ? brushRuntime.yaw : brushRuntime.yaw * 0.35;
    washTools3D.root.rotation.set(brushRuntime.tilt * 0.7, yawUse, 0, 'YXZ');
  }

  washTools3D.updateToolAnim(activeTool, isActivelyPressing, dt);
  washTools3D.updateParticles(dt);
  asmrAudio.tickIdle();

  // Lazily mount 3D foam/water layers on first real appearance if not already pre-mounted
  if (activeWashSurface) {
    if (!activeFoamBlanket && activeWashSurface.state.hasActiveFoam) {
      ensureActiveFoamBlanket();
    }
    if (!activeWaterSheet && activeWashSurface.state.hasActiveWater) {
      ensureActiveWaterSheet();
    }
  }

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

  if (lowPerfMode) {
    const renderT0 = performance.now();
    renderer.render(scene, camera);
    const renderMs = performance.now() - renderT0;
    const cooldown = Math.min(110, Math.max(32, renderMs * 0.55));
    lowPerfNextRenderAt = performance.now() + cooldown;
  } else {
    renderer.render(scene, camera);
  }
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
  if (lowPerfMode) return;
  const tasks = [];
  // 1. Preload remaining wash tool GLBs in natural gameplay order (foam -> scrub -> rinse -> squeegee -> dryer)
  ['foam', 'scrub', 'rinse', 'squeegee', 'dryer'].forEach(key => {
    tasks.push(() => washTools3D.preloadToolModel(key));
  });
  // 2. Preload remaining material detail pipelines & other rugs only on desktop high-tier, non-save-data connections
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  if (renderQualityTier === 'high' && !saveData) {
    Object.keys(DETAIL_SPECS).forEach(key => {
      if (!detailCache[key]) tasks.push(() => ensureDetailPipeline(key));
    });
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
    loadDetailMaps(initialRug?.pipeline || 'tufted'),
    initialRug ? ensureRugAssets(initialRug) : Promise.resolve(),
    sharedSoilReadyPromise,
    ensureDebrisTexturesReady(THREE)
  ]);
  loaderSub.textContent = '75%';

  await showRug(initialIdx);
  loaderSub.textContent = '100%';

  const overlay = document.getElementById('loaderOverlay');
  overlay.classList.add('fade-out');
  setTimeout(() => overlay.remove(), 400);
  requestAnimationFrame(syncPlayRackScrollCue);

  // One-time gentle first-visit guidance for direct-link players
  if (!IS_STUDIO_MODE) {
    const ONBOARD_KEY = 'cozy_clean_rugspa_onboard_v1';
    let seenOnboard = false;
    try { seenOnboard = localStorage.getItem(ONBOARD_KEY) === '1'; } catch (_) {}
    if (!seenOnboard) {
      try { localStorage.setItem(ONBOARD_KEY, '1'); } catch (_) {}
      setTimeout(() => {
        showMilestoneBanner('✨ 按 吸尘 → 泡沫 → 圆刷 → 冲水 → 刮水 → 烘干 洗净 · 点顶部进度环可定位残污', 5600);
      }, 650);
    }
  }

  // Gently warm up remaining tool GLBs, detail pipelines & rugs in the background without blocking first paint!
  startGentleBackgroundPreload(initialIdx);

  // Restore user's locally saved custom rugs from IndexedDB seamlessly in the background!
  forgeCtrl.restoreSavedCustomRugs().catch(err => console.warn('[CustomRugStore] Restore failed:', err));

  animate();
}

boot().catch(err => {
  console.error(err);
  document.getElementById('loaderSub').textContent = '加载失败，请刷新重试';
});
