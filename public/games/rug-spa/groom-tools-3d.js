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
  // 1. Warm Scandinavian Oak Woodgrain (albedo + subtle pore bump)
  const wCol = document.createElement('canvas');
  wCol.width = 256; wCol.height = 256;
  const wg = wCol.getContext('2d');
  wg.fillStyle = '#cfab82';
  wg.fillRect(0, 0, 256, 256);

  const wBmp = document.createElement('canvas');
  wBmp.width = 256; wBmp.height = 256;
  const wbg = wBmp.getContext('2d');
  wbg.fillStyle = '#808080';
  wbg.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x++) {
    const wave = Math.sin(x * 0.16) * 0.5 + Math.sin(x * 0.41 + 1.3) * 0.3 + Math.sin(x * 0.87 + 0.5) * 0.2;
    const tone = Math.floor(wave * 15);
    wg.fillStyle = `rgb(${206 + tone}, ${170 + Math.floor(tone * 0.88)}, ${130 + Math.floor(tone * 0.72)})`;
    wg.fillRect(x, 0, 1, 256);
    const bVal = Math.floor(128 + wave * 28);
    wbg.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    wbg.fillRect(x, 0, 1, 256);
  }
  for (let i = 0; i < 420; i++) {
    const s1 = Math.sin(i * 127.1 + 11.3) * 43758.5453;
    const s2 = Math.sin(i * 269.5 + 37.7) * 43758.5453;
    const px = (s1 - Math.floor(s1)) * 256;
    const py = (s2 - Math.floor(s2)) * 256;
    wg.fillStyle = i % 2 === 0 ? 'rgba(136, 98, 62, 0.20)' : 'rgba(238, 214, 184, 0.16)';
    wg.fillRect(px, py, 1.5, 22 + (i % 26));
    wbg.fillStyle = i % 2 === 0 ? 'rgba(65,65,65,0.28)' : 'rgba(195,195,195,0.22)';
    wbg.fillRect(px, py, 1.5, 20);
  }

  // 2. Fine Brushed Metal Linear Micro-Grain (aluminum & champagne brass)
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

  const mkTex = (canvas, isColor, repX = 1.6, repY = 1.6) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    t.anisotropy = 4;
    return t;
  };

  return {
    oakMap: mkTex(wCol, true, 1.4, 1.4),
    oakBump: mkTex(wBmp, false, 1.4, 1.4),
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
  innerDisc.position.y = 0.006;
  innerDisc.scale.set(0.96, 1.0, 1.12);
  innerDisc.renderOrder = 2;
  palmGroup.add(innerDisc);

  // Whisper-soft outer breathing shimmer ring when gently stroking
  const haloRingGeo = new THREE.RingGeometry(0.84, 0.90, 56);
  haloRingGeo.rotateX(-Math.PI / 2);
  const haloRingMat = new THREE.MeshBasicMaterial({
    color: 0xfff6e8,
    transparent: true,
    opacity: 0.22,
    depthWrite: false
  });
  const haloRing = new THREE.Mesh(haloRingGeo, haloRingMat);
  haloRing.position.y = 0.008;
  haloRing.scale.set(0.94, 1.0, 1.08);
  haloRing.renderOrder = 2;
  palmGroup.add(haloRing);
  root.add(palmGroup);

  // =========================================================
  // 2. Soft Brush — Scandinavian Oak & Brass Boar-Bristle Brush
  // =========================================================
  const brushGroup = new THREE.Group();
  const brushFallback = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xc29263, roughness: 0.44, metalness: 0.04 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.26, metalness: 0.84 });
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0x6a533e, roughness: 0.88, metalness: 0.0 });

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
  // 3. Carpet Grooming Rake — 28-Tine Professional T-Bar Rake
  // =========================================================
  const combGroup = new THREE.Group();
  const combFallback = new THREE.Group();
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.28, metalness: 0.86 });
  const tineFallbackMat = new THREE.MeshStandardMaterial({ color: 0xc0bcb5, roughness: 0.24, metalness: 0.88 });

  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.13, 0.14), aluMat);
  spine.position.set(0, 0.36, 0);
  spine.castShadow = true;
  combFallback.add(spine);

  const toothGeo = new THREE.CylinderGeometry(0.014, 0.009, 0.32, 8);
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
    if (name.includes('OakWoodGrip')) {
      mat.map = craftMaps.oakMap;
      mat.bumpMap = craftMaps.oakBump;
      mat.bumpScale = 0.008;
      mat.roughness = 0.44;
      mat.metalness = 0.02;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.92;
    } else if (name.includes('BrushedAluminum') || name.includes('ChampagneBrass') || name.includes('FineSteelTine')) {
      mat.bumpMap = craftMaps.metalBump;
      mat.bumpScale = 0.003;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 1.15;
    } else if (name.includes('NaturalBristle') || name.includes('DarkBristleCore')) {
      mat.bumpMap = craftMaps.oakBump;
      mat.bumpScale = 0.012;
      mat.roughness = 0.88;
      mat.metalness = 0.0;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.62;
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
      url: './models/groom_brush.glb',
      rig: brushRig,
      targetSpanX: 1.88,
      groundY: 0.0,
      keepOriginZ: false,
      onLoaded: () => {
        brushFallback.visible = false;
      }
    },
    comb: {
      url: './models/groom_comb.glb',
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

  let animTime = 0;
  let smoothPress = 0;

  function updateToolAnim(toolKey, pressing, dt) {
    animTime += dt;
    const targetP = pressing ? 1.0 : 0.0;
    smoothPress += (targetP - smoothPress) * Math.min(1, dt * 16);

    if (toolKey === 'palm') {
      const pulse = 1.0 + Math.sin(animTime * 3.0) * 0.035;
      const pressScale = 1.0 + smoothPress * 0.09;
      innerDisc.scale.set(0.96 * pressScale * pulse, 1.0, 1.10 * pressScale * pulse);
      discMat.opacity = 0.50 + smoothPress * 0.34;
      haloRing.scale.set(0.94 * (1.0 + smoothPress * 0.14) * pulse, 1.0, 1.08 * (1.0 + smoothPress * 0.14) * pulse);
      haloRingMat.opacity = 0.14 + smoothPress * 0.26;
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
