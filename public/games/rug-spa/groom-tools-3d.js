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

  // 2. Subtle Hand-Oiled Satin Walnut / Honey-Beech Woodgrain (512x512, low-contrast natural fine grain — zero zebra stripes!)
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
      // Gentle natural longitudinal wood fibers with very soft, subtle tone drift (zero harsh bullseye rings!)
      const drift = Math.sin(nx * 3.8 + 0.4) * 0.045 + Math.cos(nx * 8.2 - ny * 2.6) * 0.015;
      const slowBand = Math.sin((ny + drift) * 18.0) * 0.5 + 0.5;
      const midFiber = Math.sin((ny + drift * 0.6) * 62.0 + Math.sin(nx * 7.5) * 1.1) * 0.5 + 0.5;
      const fineFiber = Math.sin(y * 1.85 + Math.sin(x * 0.032) * 2.8) * 0.5 + 0.5;
      const hHash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const microNoise = hHash - Math.floor(hHash);

      const grain = slowBand * 0.34 + midFiber * 0.32 + fineFiber * 0.24 + microNoise * 0.10;
      const r = Math.min(255, Math.max(0, Math.round(118 + grain * 38)));
      const g = Math.min(255, Math.max(0, Math.round(78 + grain * 30)));
      const b = Math.min(255, Math.max(0, Math.round(49 + grain * 21)));
      const o = (y * 512 + x) * 4;
      walImg.data[o] = r; walImg.data[o + 1] = g; walImg.data[o + 2] = b; walImg.data[o + 3] = 255;

      const bv = Math.min(255, Math.max(0, Math.round(118 + grain * 26)));
      walBImg.data[o] = bv; walBImg.data[o + 1] = bv; walBImg.data[o + 2] = bv; walBImg.data[o + 3] = 255;
    }
  }
  wlg.putImageData(walImg, 0, 0);
  wlbg.putImageData(walBImg, 0, 0);
  // Delicate fine open wood pores running strictly along the brush length (X)
  for (let i = 0; i < 1400; i++) {
    const s1 = Math.sin(i * 151.7 + 7.1) * 43758.5453;
    const s2 = Math.sin(i * 293.3 + 41.9) * 43758.5453;
    const px = (s1 - Math.floor(s1)) * 512;
    const py = (s2 - Math.floor(s2)) * 512;
    const len = 8 + (i % 26);
    wlg.fillStyle = i % 3 === 0 ? 'rgba(48, 28, 15, 0.18)' : 'rgba(186, 142, 98, 0.10)';
    wlg.fillRect(px, py, len, 1.0);
    wlbg.fillStyle = 'rgba(72, 72, 72, 0.28)';
    wlbg.fillRect(px, py, len, 1.0);
  }

  // 3. Fine Brushed Metal Linear Micro-Grain (aluminum & champagne brass)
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
    t.anisotropy = 8;
    return t;
  };

  return {
    oakMap: mkTex(wCol, true, 1.4, 1.4),
    oakBump: mkTex(wBmp, false, 1.4, 1.4),
    walnutMap: mkTex(walC, true, 1.0, 1.0),
    walnutBump: mkTex(walB, false, 1.0, 1.0),
    metalBump: mkTex(mBmp, false, 2.0, 2.0)
  };
}

/**
 * Build ~2,800 real 3D individual tapered horsehair strands grouped into ~96 stitched tuft sockets
 * in ONE single GPU InstancedMesh draw call! Every hair has true 3D splay, micro-gaps, natural
 * root-to-tip self-shadowing, and per-strand chestnut/espresso/honey color variation.
 */
function buildInstancedHorsehairBristles(THREE) {
  function stadiumPt(t, hs, rad, pinch) {
    const ang = t * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const p = 2.6;
    const rSup = Math.pow(Math.pow(Math.abs(ca), p) + Math.pow(Math.abs(sa), p), -1.0 / p);
    const sx = ca * rSup * (hs + rad);
    const sz = sa * rSup * rad;
    const waist = 1.0 - pinch * Math.exp(-Math.pow(sx / (hs + rad), 2) * 5.2);
    return [sx, sz * waist];
  }

  // Deterministic seeded PRNG for consistent organic bristle scatter
  let seed = 133791;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Generate ~96 authentic stitched tuft-socket positions across 4 concentric rings + center spine
  const sockets = [];
  const ringSpecs = [
    { n: 44, hs: 0.435, rad: 0.365, pinch: 0.088, splayBase: 0.21, hairs: 34 }, // outer plush perimeter row
    { n: 28, hs: 0.382, rad: 0.292, pinch: 0.084, splayBase: 0.11, hairs: 28 }, // second row
    { n: 16, hs: 0.315, rad: 0.195, pinch: 0.075, splayBase: 0.05, hairs: 24 }, // inner ring
  ];
  for (const rs of ringSpecs) {
    for (let i = 0; i < rs.n; i++) {
      const t = (i + (rs.n === 28 ? 0.5 : 0.0)) / rs.n;
      const [sx, sz] = stadiumPt(t, rs.hs, rs.rad, rs.pinch);
      const nlen = Math.max(0.01, Math.hypot(sx * 0.52, sz));
      sockets.push({
        x: sx,
        z: sz,
        nx: (sx * 0.52) / nlen,
        nz: sz / nlen,
        splayBase: rs.splayBase,
        hairs: rs.hairs
      });
    }
  }
  // Center spine sockets (10 tufts down the middle)
  for (let i = 0; i < 10; i++) {
    const sx = -0.44 + (0.88 * i) / 9;
    sockets.push({ x: sx, z: 0, nx: 0, nz: 0, splayBase: 0.02, hairs: 22 });
  }

  let totalHairs = 0;
  for (const sk of sockets) totalHairs += sk.hairs;

  // Ultra-fine tapered 3D filament pivoted cleanly at socket root (y = 0) hanging down to tip (y = -1)
  const geo = new THREE.CylinderGeometry(0.0050, 0.0020, 1.0, 4, 2, false);
  geo.translate(0, -0.5, 0);

  // Bake root-to-tip self-shadowing vertex colors: dark tucked inside brass collar, warm & airy at tips!
  const posAttr = geo.attributes.position;
  const colArr = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const vy = posAttr.getY(i); // 0 at socket root -> -1 at bristle tip
    const tTip = Math.min(1, Math.max(0, -vy));
    const shade = 0.24 + Math.pow(tTip, 0.72) * 0.84;
    colArr[i * 3]     = shade;
    colArr[i * 3 + 1] = shade * (0.94 + tTip * 0.06);
    colArr[i * 3 + 2] = shade * (0.88 + tTip * 0.08);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.58
  });

  const inst = new THREE.InstancedMesh(geo, mat, totalHairs);
  inst.castShadow = true;
  inst.receiveShadow = false;

  // Authentic natural unbleached chestnut/espresso/honey horsehair color palette
  const hairPalette = [
    new THREE.Color(0x281b12),
    new THREE.Color(0x3a2719),
    new THREE.Color(0x4d3523),
    new THREE.Color(0x61442d),
    new THREE.Color(0x785639),
    new THREE.Color(0x8e6948),
    new THREE.Color(0xa9845e),
    new THREE.Color(0x332216),
  ];

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const upAxis = new THREE.Vector3(0, -1, 0);
  const dirVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  let idx = 0;
  for (const sk of sockets) {
    // Each stitched tuft shares a slight organic micro-lean + individual conical bouquet fan-out
    const tuftLeanX = (rand() - 0.5) * 0.05;
    const tuftLeanZ = (rand() - 0.5) * 0.05;

    for (let h = 0; h < sk.hairs; h++) {
      const a = rand() * Math.PI * 2;
      const rr = Math.sqrt(rand()) * 0.024; // tight drilled wood socket hole radius!
      const rx = sk.x + Math.cos(a) * rr;
      const rz = sk.z + Math.sin(a) * rr;

      // Individual hair fans outward from the socket hole like a real stitched boar-bristle bouquet
      const fanSpread = (0.045 + rand() * 0.135);
      const outSplay = sk.splayBase * (0.72 + rand() * 0.62);
      const dx = sk.nx * outSplay + Math.cos(a) * fanSpread + tuftLeanX + (rand() - 0.5) * 0.05;
      const dz = sk.nz * outSplay + Math.sin(a) * fanSpread + tuftLeanZ + (rand() - 0.5) * 0.05;
      dirVec.set(dx, -1.0, dz).normalize();
      quat.setFromUnitVectors(upAxis, dirVec);

      // Keep bristle tips grazing cleanly near Y = 0.000 with natural subtle length variation
      const cosTilt = Math.max(0.84, -dirVec.y);
      const baseLen = (0.312 + (rand() - 0.5) * 0.026) / cosTilt;
      const thick = 0.82 + rand() * 0.44;

      dummy.position.set(rx, 0.316, rz);
      dummy.quaternion.copy(quat);
      dummy.scale.set(thick, baseLen, thick);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);

      cTmp.copy(hairPalette[Math.floor(rand() * hairPalette.length)]);
      const toneJitter = 0.90 + rand() * 0.22;
      cTmp.multiplyScalar(toneJitter);
      inst.setColorAt(idx, cTmp);
      idx++;
    }
  }

  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingBox();
  inst.computeBoundingSphere();
  return inst;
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
  // 2. Soft Brush — Scandinavian Walnut & Brass Real 3D Horsehair Brush
  // =========================================================
  const brushGroup = new THREE.Group();
  const brushFallback = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8f5d3b, roughness: 0.56, metalness: 0.02 });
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
      mat.bumpScale = 0.004;
      mat.roughness = 0.58; // Soft hand-rubbed natural satin oil finish
      mat.metalness = 0.02;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.68;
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

    if (opts.attach3DBristles) {
      // Mount 2,800 real 3D individual horsehair strands directly into the canonical wood/brass brush socket space!
      const bristles = buildInstancedHorsehairBristles(THREE);
      gltfScene.add(bristles);
    }

    const box = new THREE.Box3().setFromObject(gltfScene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const spanX = Math.max(0.001, size.x);
    const s = opts.targetSpanX / spanX;

    const pivot = new THREE.Group();
    gltfScene.scale.setScalar(s);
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
      url: './models/groom_brush.glb?v=4',
      rig: brushRig,
      targetSpanX: 1.88,
      groundY: 0.0,
      keepOriginZ: false,
      attach3DBristles: true,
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
