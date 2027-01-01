/**
 * 3D Nap Grooming Tool Visuals
 * - Lazy-loaded photorealistic PBR GLB hero models:
 *     * palm  : Gentle warm right hand with rolled oatmeal-linen knit cuff
 *     * brush : Scandinavian sculpted walnut & brushed-brass horsehair spa brush
 *     * comb  : Japanese pale hinoki-wood wide-tooth carpet grooming comb
 * - Instant lightweight procedural fallbacks until each GLB finishes streaming.
 * - Soft grounded warm-umber contact AO shadow & tactile press/stroke micro-animation.
 */

import { GLTFLoader } from '../../vendor/GLTFLoader.js';

function buildGroomContactShadowTexture(THREE) {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S * 0.5, S * 0.5, 4, S * 0.5, S * 0.5, S * 0.48);
  grad.addColorStop(0.0, 'rgba(34, 24, 16, 0.54)');
  grad.addColorStop(0.42, 'rgba(38, 28, 18, 0.28)');
  grad.addColorStop(0.76, 'rgba(42, 30, 20, 0.08)');
  grad.addColorStop(1.0, 'rgba(42, 30, 20, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGroomTools3D(THREE, scene) {
  const root = new THREE.Group();
  root.visible = false;

  const gltfLoader = new GLTFLoader();
  const shadowTex = buildGroomContactShadowTexture(THREE);

  function makeContactShadow(w, d, opacity = 0.68, ox = 0, oz = 0) {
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
  // 1. Palm — Gentle Stroking Right Hand + Soft Warm Touch Aura
  // =========================================================
  const palmGroup = new THREE.Group();

  const palmCanvas = document.createElement('canvas');
  palmCanvas.width = 128;
  palmCanvas.height = 128;
  const pg = palmCanvas.getContext('2d');
  const grad = pg.createRadialGradient(64, 64, 2, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(255, 248, 240, 0.34)');
  grad.addColorStop(0.42, 'rgba(255, 245, 234, 0.16)');
  grad.addColorStop(0.75, 'rgba(255, 244, 234, 0.04)');
  grad.addColorStop(1.0, 'rgba(255, 244, 234, 0.0)');
  pg.fillStyle = grad;
  pg.fillRect(0, 0, 128, 128);
  const palmTex = new THREE.CanvasTexture(palmCanvas);
  palmTex.colorSpace = THREE.SRGBColorSpace;

  const discGeo = new THREE.PlaneGeometry(2.0, 2.0);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({
    map: palmTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false
  });
  const innerDisc = new THREE.Mesh(discGeo, discMat);
  innerDisc.position.y = 0.004;
  innerDisc.scale.set(0.92, 1.0, 1.08);
  palmGroup.add(innerDisc);

  const palmShadow = makeContactShadow(1.65, 1.38, 0.56, 0.14, 0.14);
  palmShadow.mesh.visible = false;
  palmGroup.add(palmShadow.mesh);

  const palmRig = new THREE.Group();
  palmGroup.add(palmRig);
  root.add(palmGroup);

  // =========================================================
  // 2. Soft Brush — Walnut & Brushed-Brass Horsehair Spa Brush
  // =========================================================
  const brushGroup = new THREE.Group();
  const brushFallback = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8f5b3a, roughness: 0.44, metalness: 0.04 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.28, metalness: 0.82 });
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.88, metalness: 0.0 });

  const bristleGeo = new THREE.CylinderGeometry(0.76, 0.82, 0.26, 28);
  bristleGeo.scale(1.0, 1.0, 0.52);
  const bristleMesh = new THREE.Mesh(bristleGeo, bristleMat);
  bristleMesh.position.y = 0.13;
  bristleMesh.castShadow = true;
  brushFallback.add(bristleMesh);

  const collarGeo = new THREE.CylinderGeometry(0.78, 0.76, 0.07, 28);
  collarGeo.scale(1.0, 1.0, 0.54);
  const collarMesh = new THREE.Mesh(collarGeo, brassMat);
  collarMesh.position.y = 0.28;
  collarMesh.castShadow = true;
  brushFallback.add(collarMesh);

  const backGeo = new THREE.SphereGeometry(0.79, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
  backGeo.scale(1.0, 0.48, 0.54);
  const backMesh = new THREE.Mesh(backGeo, woodMat);
  backMesh.position.y = 0.30;
  backMesh.castShadow = true;
  brushFallback.add(backMesh);
  brushGroup.add(brushFallback);

  const brushShadow = makeContactShadow(2.25, 1.32, 0.72, 0, 0);
  brushGroup.add(brushShadow.mesh);

  const brushRig = new THREE.Group();
  brushGroup.add(brushRig);
  root.add(brushGroup);

  // =========================================================
  // 3. Wide-Tooth Comb — Japanese Hinoki Wood Carpet Comb
  // =========================================================
  const combGroup = new THREE.Group();
  const combFallback = new THREE.Group();
  const hinokiMat = new THREE.MeshStandardMaterial({ color: 0xe2be8e, roughness: 0.42, metalness: 0.03 });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xc99c68, roughness: 0.48, metalness: 0.04 });

  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.28, 0.18), hinokiMat);
  spine.position.set(0, 0.42, 0);
  spine.castShadow = true;
  combFallback.add(spine);

  const toothGeo = new THREE.CylinderGeometry(0.045, 0.03, 0.32, 10);
  for (let i = -4; i <= 4; i++) {
    const tooth = new THREE.Mesh(toothGeo, toothMat);
    tooth.position.set(i * 0.19, 0.16, 0);
    tooth.castShadow = true;
    combFallback.add(tooth);
  }
  combGroup.add(combFallback);

  const combShadow = makeContactShadow(2.22, 0.86, 0.66, 0, 0.03);
  combGroup.add(combShadow.mesh);

  const combRig = new THREE.Group();
  combGroup.add(combRig);
  root.add(combGroup);

  // =========================================================
  // Lazy GLB Loading + Box3 Auto-Normalization
  // =========================================================
  const loadedFlags = { palm: false, brush: false, comb: false };
  const loadPromises = new Map();

  function normalizeAndMount(gltfScene, rig, opts) {
    gltfScene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = false;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m) return;
        if ('envMapIntensity' in m) m.envMapIntensity = opts.envMapIntensity ?? 0.9;
        if (typeof opts.minRoughness === 'number' && typeof m.roughness === 'number') {
          m.roughness = Math.max(opts.minRoughness, m.roughness);
        }
        if (typeof opts.roughnessMult === 'number' && typeof m.roughness === 'number') {
          m.roughness = Math.min(1.0, Math.max(0.08, m.roughness * opts.roughnessMult));
        }
        m.needsUpdate = true;
      });
    });

    // Measure raw bounds before centering
    const box = new THREE.Box3().setFromObject(gltfScene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxSpan = opts.measureAxis === 'x'
      ? Math.max(0.001, size.x)
      : Math.max(0.001, size.x, size.z);
    const s = opts.targetSpan / maxSpan;

    const pivot = new THREE.Group();
    gltfScene.scale.setScalar(s);
    // Center XZ (with optional palm-pad offset) and ground bottom cleanly to y = groundY
    gltfScene.position.set(
      (-center.x + (opts.offsetX || 0)) * s,
      -box.min.y * s + (opts.groundY || 0),
      (-center.z + (opts.offsetZ || 0)) * s
    );
    pivot.add(gltfScene);

    if (opts.baseRotX) pivot.rotation.x = opts.baseRotX;
    if (opts.baseRotY) pivot.rotation.y = opts.baseRotY;
    if (opts.baseRotZ) pivot.rotation.z = opts.baseRotZ;

    rig.add(pivot);
    return pivot;
  }

  const TOOL_MODEL_SPECS = {
    palm: {
      url: './models/groom_hand.glb',
      rig: palmRig,
      // Authentic right hand: cuff at +X, fingers toward -X, thumb on +Z.
      // Rotating -0.78 rad around Y angles wrist cleanly from bottom-right (+X, +Z)
      // with graceful fingers reaching forward-left (-X, -Z) onto the carpet!
      targetSpan: 1.56,
      measureAxis: 'x',
      offsetX: 0.14,  // Shift contact pivot right under palm pad & fingertips
      offsetZ: -0.02,
      groundY: 0.015,
      baseRotY: -0.78,
      baseRotX: 0.05,
      envMapIntensity: 0.68,
      minRoughness: 0.56,
      onLoaded: () => {
        loadedFlags.palm = true;
        palmShadow.mesh.visible = true;
      }
    },
    brush: {
      url: './models/groom_brush.glb',
      rig: brushRig,
      targetSpan: 1.88,
      measureAxis: 'x',
      groundY: 0.0,
      envMapIntensity: 1.04,
      roughnessMult: 0.96,
      onLoaded: () => {
        loadedFlags.brush = true;
        brushFallback.visible = false;
      }
    },
    comb: {
      url: './models/groom_comb.glb',
      rig: combRig,
      targetSpan: 1.94,
      measureAxis: 'x',
      groundY: 0.0,
      baseRotX: -0.18, // Ergonomic slight lean-back like a real hand-held rug comb
      envMapIntensity: 0.92,
      minRoughness: 0.32,
      onLoaded: () => {
        loadedFlags.comb = true;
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
    ensureModelLoaded('palm');
    ensureModelLoaded('brush');
    ensureModelLoaded('comb');
  }

  // Smooth tactile animation state
  let animTime = 0;
  let palmSwivel = 0;
  let smoothPress = 0;

  function updateToolAnim(toolKey, pressing, dt, strokeDirX = 0, strokeDirZ = -1) {
    animTime += dt;
    const targetP = pressing ? 1.0 : 0.0;
    smoothPress += (targetP - smoothPress) * Math.min(1, dt * 16);

    if (toolKey === 'palm') {
      // Gentle breathing hover when idle, soft tactile palm-press into plush wool when petting
      const idleBob = (1.0 - smoothPress) * Math.sin(animTime * 2.5) * 0.018;
      palmRig.position.y = idleBob - smoothPress * 0.028;
      // Natural human wrist swivel (±22° follow toward stroke direction instead of unnatural 360° spin!)
      const desiredSwivel = Math.max(-0.36, Math.min(0.36, strokeDirX * 0.34 - strokeDirZ * 0.08));
      palmSwivel += (desiredSwivel - palmSwivel) * Math.min(1, dt * 10);
      palmRig.rotation.y = palmSwivel;
      palmRig.rotation.x = smoothPress * 0.075 + strokeDirZ * 0.04 * smoothPress;
      palmRig.rotation.z = -strokeDirX * 0.055 * smoothPress;

      // Subtle warm aura under palm (lighter once 3D hand is visible so it never obscures the wool)
      discMat.opacity = loadedFlags.palm
        ? (0.14 + smoothPress * 0.24)
        : (0.48 + smoothPress * 0.30);
      palmShadow.mat.opacity = palmShadow.baseOpacity * (0.72 + smoothPress * 0.42);
      const s = 1.0 - smoothPress * 0.08;
      palmShadow.mesh.scale.set(s, s, 1);
    } else if (toolKey === 'brush') {
      // Micro bristle compression + gentle ergonomic press into the pile
      brushRig.position.y = -smoothPress * 0.022;
      brushRig.scale.set(1.0 + smoothPress * 0.02, 1.0 - smoothPress * 0.05, 1.0 + smoothPress * 0.02);
      brushRig.rotation.x = smoothPress * 0.07;
      brushShadow.mat.opacity = brushShadow.baseOpacity * (0.74 + smoothPress * 0.36);
    } else if (toolKey === 'comb') {
      // Gentle comb rake pitch-back as teeth glide cleanly through carpet pile
      combRig.position.y = -smoothPress * 0.032;
      combRig.rotation.x = -smoothPress * 0.11;
      combShadow.mat.opacity = combShadow.baseOpacity * (0.72 + smoothPress * 0.38);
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
