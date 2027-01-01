/**
 * 3D Nap Grooming Tool Visuals
 * - palm  : Silky warm-ivory feathered touch aura (no severed hand — pure tactile wool-petting feel)
 * - brush : Lazy-loaded Blender CAD GLB — Scandinavian sculpted oak & champagne-brass natural boar-bristle brush
 * - comb  : Lazy-loaded Blender CAD GLB — Professional 28-tine T-bar carpet grooming rake (aluminum, brass & oak)
 * - Enhanced with procedural Scandinavian oak woodgrain & brushed-metal micro-bump PBR textures.
 */

import { GLTFLoader } from '../../vendor/GLTFLoader.js';

function buildGroomContactShadowTexture(THREE) {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S * 0.5, S * 0.5, 4, S * 0.5, S * 0.5, S * 0.48);
  grad.addColorStop(0.0, 'rgba(34, 24, 16, 0.50)');
  grad.addColorStop(0.42, 'rgba(38, 28, 18, 0.25)');
  grad.addColorStop(0.76, 'rgba(42, 30, 20, 0.07)');
  grad.addColorStop(1.0, 'rgba(42, 30, 20, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCraftPbrTextures(THREE) {
  // 1. Warm Scandinavian Oak Woodgrain (for the rake handle)
  const wCol = document.createElement('canvas');
  wCol.width = 256; wCol.height = 256;
  const wg = wCol.getContext('2d');
  wg.fillStyle = '#cfa97e';
  wg.fillRect(0, 0, 256, 256);

  const wBmp = document.createElement('canvas');
  wBmp.width = 256; wBmp.height = 256;
  const wbg = wBmp.getContext('2d');
  wbg.fillStyle = '#808080';
  wbg.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x++) {
    const wave = Math.sin(x * 0.16) * 0.5 + Math.sin(x * 0.41 + 1.3) * 0.3 + Math.sin(x * 0.87 + 0.5) * 0.2;
    const tone = Math.floor(wave * 15);
    wg.fillStyle = `rgb(${206 + tone}, ${168 + Math.floor(tone * 0.88)}, ${126 + Math.floor(tone * 0.72)})`;
    wg.fillRect(x, 0, 1, 256);
    const bVal = Math.floor(128 + wave * 26);
    wbg.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    wbg.fillRect(x, 0, 1, 256);
  }
  for (let i = 0; i < 420; i++) {
    const s1 = Math.sin(i * 127.1 + 11.3) * 43758.5453;
    const s2 = Math.sin(i * 269.5 + 37.7) * 43758.5453;
    const px = (s1 - Math.floor(s1)) * 256;
    const py = (s2 - Math.floor(s2)) * 256;
    wg.fillStyle = i % 2 === 0 ? 'rgba(136, 98, 62, 0.18)' : 'rgba(238, 214, 184, 0.15)';
    wg.fillRect(px, py, 1.4, 22 + (i % 26));
    wbg.fillStyle = i % 2 === 0 ? 'rgba(72,72,72,0.26)' : 'rgba(190,190,190,0.20)';
    wbg.fillRect(px, py, 1.4, 20);
  }

  // 2. Organic Hand-Oiled American Walnut Woodgrain (512x512, grain flowing lengthwise along U!)
  const walC = document.createElement('canvas');
  walC.width = 512; walC.height = 512;
  const wlg = walC.getContext('2d');
  const walImg = wlg.createImageData(512, 512);
  const walB = document.createElement('canvas');
  walB.width = 512; walB.height = 512;
  const wlbg = walB.getContext('2d');
  const walBImg = wlbg.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    const ny = (y / 512) - 0.5;
    for (let x = 0; x < 512; x++) {
      const nx = (x / 512) - 0.5;
      // Gently warped cathedral growth rings flowing along X (length of brush)
      const warp = Math.sin(nx * 5.2 + 0.6) * 0.08 + Math.cos(nx * 11.4 - ny * 4.2) * 0.025;
      const arch = Math.hypot(nx * 0.48, (ny + warp) * 2.35);
      const rings = Math.sin(arch * 38.0 + Math.sin(nx * 9.0 + ny * 6.0) * 1.4);
      const ringT = Math.pow(rings * 0.5 + 0.5, 0.72);
      const fineFiber = Math.sin(y * 1.65 + Math.sin(x * 0.045) * 4.0) * 0.5 + 0.5;
      const hHash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const microNoise = hHash - Math.floor(hHash);

      const grain = ringT * 0.68 + fineFiber * 0.22 + microNoise * 0.10;
      const r = Math.min(255, Math.max(0, Math.round(92 + grain * 74)));
      const g = Math.min(255, Math.max(0, Math.round(56 + grain * 52)));
      const b = Math.min(255, Math.max(0, Math.round(33 + grain * 32)));
      const o = (y * 512 + x) * 4;
      walImg.data[o] = r; walImg.data[o + 1] = g; walImg.data[o + 2] = b; walImg.data[o + 3] = 255;

      const bv = Math.min(255, Math.max(0, Math.round(112 + grain * 42)));
      walBImg.data[o] = bv; walBImg.data[o + 1] = bv; walBImg.data[o + 2] = bv; walBImg.data[o + 3] = 255;
    }
  }
  wlg.putImageData(walImg, 0, 0);
  wlbg.putImageData(walBImg, 0, 0);
  // Subtle dark open-grain wood pores along the lengthwise axis
  for (let i = 0; i < 950; i++) {
    const s1 = Math.sin(i * 151.7 + 7.1) * 43758.5453;
    const s2 = Math.sin(i * 293.3 + 41.9) * 43758.5453;
    const px = (s1 - Math.floor(s1)) * 512;
    const py = (s2 - Math.floor(s2)) * 512;
    const len = 10 + (i % 24);
    wlg.fillStyle = i % 3 === 0 ? 'rgba(38, 22, 12, 0.24)' : 'rgba(182, 134, 88, 0.12)';
    wlg.fillRect(px, py, len, 1.2);
    wlbg.fillStyle = 'rgba(55, 55, 55, 0.34)';
    wlbg.fillRect(px, py, len, 1.2);
  }

  // 3. Natural Fine Horsehair / Boar Bristle Textures (512x512)
  //    Top of canvas (y=0, v=1) = collar root shadow; Bottom (y=512, v=0) = wispy feathered natural hair tips!
  const bCoreC = document.createElement('canvas');
  bCoreC.width = 512; bCoreC.height = 512;
  const bcg = bCoreC.getContext('2d');
  bcg.fillStyle = '#312217';
  bcg.fillRect(0, 0, 512, 512);

  const bSkirtC = document.createElement('canvas');
  bSkirtC.width = 512; bSkirtC.height = 512;
  const bsg = bSkirtC.getContext('2d');
  bsg.clearRect(0, 0, 512, 512);

  const bBumpC = document.createElement('canvas');
  bBumpC.width = 512; bBumpC.height = 512;
  const bbg = bBumpC.getContext('2d');
  bbg.fillStyle = '#505050';
  bbg.fillRect(0, 0, 512, 512);

  // Solid base fill at the top half of skirt so roots look densely packed right under the brass collar
  const rootGrad = bsg.createLinearGradient(0, 0, 0, 320);
  rootGrad.addColorStop(0.0, 'rgba(42, 29, 19, 1.0)');
  rootGrad.addColorStop(0.62, 'rgba(58, 41, 27, 0.96)');
  rootGrad.addColorStop(1.0, 'rgba(66, 47, 31, 0.0)');
  bsg.fillStyle = rootGrad;
  bsg.fillRect(0, 0, 512, 320);

  // Draw 920 individual fine horsehair strands across U (wrapped seamlessly around edges!)
  const strandPalette = [
    '#2a1d13', '#3b291c', '#4f3826', '#644830', '#7a593c', '#93704f', '#ab8967', '#352519'
  ];
  for (let i = 0; i < 920; i++) {
    const h1 = Math.sin(i * 127.1 + 19.3) * 43758.5453;
    const h2 = Math.sin(i * 269.5 + 83.7) * 43758.5453;
    const h3 = Math.sin(i * 419.2 + 11.1) * 43758.5453;
    const f1 = h1 - Math.floor(h1);
    const f2 = h2 - Math.floor(h2);
    const f3 = h3 - Math.floor(h3);

    // Cluster subtly into soft natural tufts while keeping every single hair razor-fine
    const x0 = f1 * 512;
    const drift = (f2 - 0.5) * 14.0;
    const width = 1.05 + f3 * 1.65;
    // Staggered organic hair tip lengths along the bottom 30% so bottom rim is wispy & feathery!
    const tipY = 365 + Math.pow(f2, 0.72) * 145;
    const col = strandPalette[i % strandPalette.length];

    for (const wrapOff of [-512, 0, 512]) {
      const sx = x0 + wrapOff;
      if (sx < -24 || sx > 536) continue;

      // Core (full length dense strands)
      bcg.strokeStyle = col;
      bcg.lineWidth = width + 0.5;
      bcg.beginPath();
      bcg.moveTo(sx, 0);
      bcg.quadraticCurveTo(sx + drift * 0.4, 260, sx + drift, 512);
      bcg.stroke();

      // Skirt (feathered wispy tapered tips)
      const gradS = bsg.createLinearGradient(sx, 0, sx + drift, tipY);
      gradS.addColorStop(0.0, col);
      gradS.addColorStop(0.78, col);
      gradS.addColorStop(1.0, 'rgba(130, 102, 72, 0.12)');
      bsg.strokeStyle = gradS;
      bsg.lineWidth = width;
      bsg.lineCap = 'round';
      bsg.beginPath();
      bsg.moveTo(sx, 0);
      bsg.quadraticCurveTo(sx + drift * 0.45, tipY * 0.55, sx + drift, tipY);
      bsg.stroke();

      // Strand bump ridge
      const bShade = Math.round(135 + f3 * 105);
      bbg.strokeStyle = `rgb(${bShade},${bShade},${bShade})`;
      bbg.lineWidth = width;
      bbg.beginPath();
      bbg.moveTo(sx, 0);
      bbg.quadraticCurveTo(sx + drift * 0.45, tipY * 0.55, sx + drift, tipY);
      bbg.stroke();
    }
  }

  // Deep grounded ambient occlusion darkening where bristles tuck beneath the champagne-brass collar
  for (const ctx of [bcg, bsg]) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const collarAo = ctx.createLinearGradient(0, 0, 0, 130);
    collarAo.addColorStop(0.0, 'rgba(14, 9, 5, 0.78)');
    collarAo.addColorStop(0.45, 'rgba(20, 13, 8, 0.34)');
    collarAo.addColorStop(1.0, 'rgba(20, 13, 8, 0.0)');
    ctx.fillStyle = collarAo;
    ctx.fillRect(0, 0, 512, 130);
    ctx.restore();
  }

  // 4. Fine Brushed Metal Linear Micro-Grain (aluminum & champagne brass)
  const mBmp = document.createElement('canvas');
  mBmp.width = 256; mBmp.height = 256;
  const mg = mBmp.getContext('2d');
  mg.fillStyle = '#808080';
  mg.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const h = Math.sin(y * 91.7 + 13.3) * 43758.5453;
    const v = Math.floor(106 + (h - Math.floor(h)) * 44);
    mg.fillStyle = `rgb(${v},${v},${v})`;
    mg.fillRect(0, y, 256, 1);
  }

  const mkTex = (canvas, isColor, repX = 1.6, repY = 1.6, clampV = false) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    t.anisotropy = 8;
    return t;
  };

  return {
    oakMap: mkTex(wCol, true, 1.4, 1.4),
    oakBump: mkTex(wBmp, false, 1.4, 1.4),
    walnutMap: mkTex(walC, true, 1.0, 1.0),
    walnutBump: mkTex(walB, false, 1.0, 1.0),
    horsehairCoreMap: mkTex(bCoreC, true, 1.0, 1.0, true),
    horsehairSkirtMap: mkTex(bSkirtC, true, 1.0, 1.0, true),
    horsehairBump: mkTex(bBumpC, false, 1.0, 1.0, true),
    metalBump: mkTex(mBmp, false, 2.0, 2.0)
  };
}

export function createGroomTools3D(THREE, scene) {
  const root = new THREE.Group();
  root.visible = false;

  const gltfLoader = new GLTFLoader();
  const shadowTex = buildGroomContactShadowTexture(THREE);
  const craftMaps = buildCraftPbrTextures(THREE);

  function makeContactShadow(w, d, opacity = 0.64, ox = 0, oz = 0) {
    const mat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(ox, 0.006, oz);
    mesh.renderOrder = 1;
    return { mesh, mat, baseOpacity: opacity };
  }

  // =========================================================
  // 1. Palm — Silky Warm-Ivory Feathered Touch Aura (no hand mesh!)
  // =========================================================
  const palmGroup = new THREE.Group();

  const palmCanvas = document.createElement('canvas');
  palmCanvas.width = 192;
  palmCanvas.height = 192;
  const pg = palmCanvas.getContext('2d');
  const grad = pg.createRadialGradient(96, 96, 4, 96, 96, 90);
  grad.addColorStop(0.0, 'rgba(255, 250, 242, 0.44)');
  grad.addColorStop(0.36, 'rgba(255, 246, 232, 0.22)');
  grad.addColorStop(0.72, 'rgba(252, 240, 224, 0.07)');
  grad.addColorStop(1.0, 'rgba(252, 240, 224, 0.0)');
  pg.fillStyle = grad;
  pg.fillRect(0, 0, 192, 192);
  const palmTex = new THREE.CanvasTexture(palmCanvas);
  palmTex.colorSpace = THREE.SRGBColorSpace;

  const discGeo = new THREE.PlaneGeometry(2.0, 2.0);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({
    map: palmTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  const innerDisc = new THREE.Mesh(discGeo, discMat);
  innerDisc.position.y = 0.005;
  innerDisc.scale.set(0.96, 1.0, 1.22);
  innerDisc.renderOrder = 2;
  palmGroup.add(innerDisc);
  root.add(palmGroup);

  // =========================================================
  // 2. Soft Brush — Scandinavian Walnut & Brass Horsehair Brush
  // =========================================================
  const brushGroup = new THREE.Group();
  const brushFallback = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8f5d3b, roughness: 0.54, metalness: 0.02 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.26, metalness: 0.84 });
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0x4c3726, roughness: 0.90, metalness: 0.0 });

  const bristleGeo = new THREE.CylinderGeometry(0.76, 0.82, 0.28, 28);
  bristleGeo.scale(1.0, 1.0, 0.50);
  const bristleMesh = new THREE.Mesh(bristleGeo, bristleMat);
  bristleMesh.position.y = 0.14;
  bristleMesh.castShadow = true;
  brushFallback.add(bristleMesh);

  const collarGeo = new THREE.CylinderGeometry(0.78, 0.76, 0.08, 28);
  collarGeo.scale(1.0, 1.0, 0.52);
  const collarMesh = new THREE.Mesh(collarGeo, brassMat);
  collarMesh.position.y = 0.30;
  collarMesh.castShadow = true;
  brushFallback.add(collarMesh);

  const backGeo = new THREE.SphereGeometry(0.79, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
  backGeo.scale(1.0, 0.48, 0.52);
  const backMesh = new THREE.Mesh(backGeo, woodMat);
  backMesh.position.y = 0.32;
  backMesh.castShadow = true;
  brushFallback.add(backMesh);
  brushGroup.add(brushFallback);

  const brushShadow = makeContactShadow(2.22, 1.28, 0.68, 0, 0);
  brushGroup.add(brushShadow.mesh);

  const brushRig = new THREE.Group();
  brushGroup.add(brushRig);
  root.add(brushGroup);

  // =========================================================
  // 3. Carpet Grooming Rake — 46-Tine Professional T-Bar Rake
  // =========================================================
  const combGroup = new THREE.Group();
  const combFallback = new THREE.Group();
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.28, metalness: 0.86 });
  const tineFallbackMat = new THREE.MeshStandardMaterial({ color: 0xc0bcb5, roughness: 0.24, metalness: 0.88 });

  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.13, 0.14), aluMat);
  spine.position.set(0, 0.36, 0);
  spine.castShadow = true;
  combFallback.add(spine);

  const toothGeo = new THREE.CylinderGeometry(0.011, 0.007, 0.32, 8);
  for (let i = -9; i <= 9; i++) {
    const tooth = new THREE.Mesh(toothGeo, tineFallbackMat);
    tooth.position.set(i * 0.098, 0.16, -0.02);
    tooth.castShadow = true;
    combFallback.add(tooth);
  }
  const fbHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.05, 16), woodMat);
  fbHandle.position.set(0, 0.84, 0.36);
  fbHandle.rotation.x = 0.66;
  fbHandle.castShadow = true;
  combFallback.add(fbHandle);
  combGroup.add(combFallback);

  const combShadow = makeContactShadow(2.28, 0.82, 0.62, 0, -0.02);
  combGroup.add(combShadow.mesh);

  const combRig = new THREE.Group();
  combGroup.add(combRig);
  root.add(combGroup);

  // =========================================================
  // Lazy GLB Loading + Material Craft Enhancement + Box3 Grounding
  // =========================================================
  const loadPromises = new Map();

  function upgradeCraftMaterial(mat) {
    if (!mat) return;
    const name = mat.name || '';
    if (name.includes('WalnutWoodGrip')) {
      mat.color.setHex(0xffffff);
      mat.map = craftMaps.walnutMap;
      mat.bumpMap = craftMaps.walnutBump;
      mat.bumpScale = 0.005;
      mat.roughness = 0.56; // Hand-rubbed warm matte oil finish (zero plastic gloss!)
      mat.metalness = 0.02;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.72;
    } else if (name.includes('OakWoodGrip')) {
      mat.color.setHex(0xffffff);
      mat.map = craftMaps.oakMap;
      mat.bumpMap = craftMaps.oakBump;
      mat.bumpScale = 0.007;
      mat.roughness = 0.48;
      mat.metalness = 0.02;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.85;
    } else if (name.includes('BrushedAluminum') || name.includes('ChampagneBrass') || name.includes('FineSteelTine')) {
      mat.bumpMap = craftMaps.metalBump;
      mat.bumpScale = 0.003;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 1.12;
    } else if (name.includes('HorsehairCore')) {
      mat.color.setHex(0xffffff);
      mat.map = craftMaps.horsehairCoreMap;
      mat.bumpMap = craftMaps.horsehairBump;
      mat.bumpScale = 0.015;
      mat.roughness = 0.92;
      mat.metalness = 0.0;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.45;
    } else if (name.includes('HorsehairSkirt')) {
      mat.color.setHex(0xffffff);
      mat.map = craftMaps.horsehairSkirtMap;
      mat.bumpMap = craftMaps.horsehairBump;
      mat.bumpScale = 0.016;
      mat.alphaTest = 0.24;
      mat.transparent = false;
      mat.side = THREE.DoubleSide;
      mat.roughness = 0.90;
      mat.metalness = 0.0;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.52;
    } else if ('envMapIntensity' in mat) {
      mat.envMapIntensity = 0.85;
    }
    mat.needsUpdate = true;
  }

  function normalizeAndMount(gltfScene, rig, opts) {
    gltfScene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = false;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(upgradeCraftMaterial);
    });

    const box = new THREE.Box3().setFromObject(gltfScene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const spanX = Math.max(0.001, size.x);
    const s = opts.targetSpanX / spanX;

    const pivot = new THREE.Group();
    gltfScene.scale.setScalar(s);
    // Keep head centered at X=0 and bottom resting cleanly at Y=0; preserve canonical Z pivot for rake head!
    gltfScene.position.set(
      -center.x * s,
      -box.min.y * s + (opts.groundY || 0),
      opts.keepOriginZ ? 0 : (-center.z * s)
    );
    pivot.add(gltfScene);
    rig.add(pivot);
    return pivot;
  }

  const TOOL_MODEL_SPECS = {
    brush: {
      url: './models/groom_brush.glb?v=3',
      rig: brushRig,
      targetSpanX: 1.88,
      groundY: 0.0,
      keepOriginZ: false,
      onLoaded: () => {
        brushFallback.visible = false;
      }
    },
    comb: {
      url: './models/groom_comb.glb?v=3',
      rig: combRig,
      targetSpanX: 2.08,
      groundY: 0.0,
      // Rake tine row sits at Z ≈ 0 while oak handle extends toward +Z -> keep Z origin right on the tine row!
      keepOriginZ: true,
      onLoaded: () => {
        combFallback.visible = false;
      }
    }
  };

  function ensureModelLoaded(toolKey) {
    const spec = TOOL_MODEL_SPECS[toolKey];
    if (!spec) return Promise.resolve();
    if (loadPromises.has(toolKey)) return loadPromises.get(toolKey);
    const p = new Promise((resolve) => {
      gltfLoader.load(
        spec.url,
        (gltf) => {
          normalizeAndMount(gltf.scene, spec.rig, spec);
          spec.onLoaded?.();
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          console.warn(`[groom-tools-3d] Failed to load ${spec.url}:`, err);
          resolve(null);
        }
      );
    });
    loadPromises.set(toolKey, p);
    return p;
  }

  function preloadAll() {
    ensureModelLoaded('brush');
    ensureModelLoaded('comb');
  }

  let smoothPress = 0;

  function updateToolAnim(toolKey, pressing, dt) {
    const targetP = pressing ? 1.0 : 0.0;
    smoothPress += (targetP - smoothPress) * Math.min(1, dt * 16);

    if (toolKey === 'palm') {
      // Original pure silky feathered oval touch aura (zero white outer ring)
      discMat.opacity = 0.58 + smoothPress * 0.32;
      const pressScale = 1.0 + smoothPress * 0.06;
      innerDisc.scale.set(0.96 * pressScale, 1.0, 1.22 * pressScale);
    } else if (toolKey === 'brush') {
      brushRig.position.y = -smoothPress * 0.022;
      brushRig.scale.set(1.0 + smoothPress * 0.02, 1.0 - smoothPress * 0.05, 1.0 + smoothPress * 0.02);
      brushRig.rotation.x = smoothPress * 0.05;
      brushShadow.mat.opacity = brushShadow.baseOpacity * (0.72 + smoothPress * 0.36);
    } else if (toolKey === 'comb') {
      // Gently sink the fine steel tines into the plush pile when raking
      combRig.position.y = -smoothPress * 0.034;
      combRig.rotation.x = smoothPress * 0.06;
      combShadow.mat.opacity = combShadow.baseOpacity * (0.70 + smoothPress * 0.38);
    }
  }

  scene.add(root);
  return {
    root,
    palmGroup,
    brushGroup,
    combGroup,
    discMat,
    ensureModelLoaded,
    preloadAll,
    updateToolAnim
  };
}
