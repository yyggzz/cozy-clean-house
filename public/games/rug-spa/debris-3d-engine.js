// =========================================================
// COZY CLEAN HOUSE — Step 3A++: Photorealistic Macro-Scan 3D Solid Debris Engine
// Uses studio macro-photography RGBA + Normal PBR atlases & Instanced Contact AO Shadows:
//   1. 4 distinct curled real autumn leaves (oak, chestnut maple, birch, crumbled leaf)
//   2. Fractured porous dried garden soil & mud clods (faceted clay geometry + photo soil PBR)
//   3. Gritty mineral earth pellets & real porous toasted biscuit/cracker crumbs
//   4. Real rough-bark wood twig splinters, dry pine needles & wispy translucent pet-fur tufts
//   5. Per-item Instanced Grounded Contact AO Shadow so every piece sits nestled into the rug!
// =========================================================

function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Remap a PlaneGeometry's UVs cleanly into a 2x2 atlas quadrant with subtle mip-safe padding.
 * col: 0 (left) | 1 (right), rowTop: 0 (top half -> V=[0.5..1]) | 1 (bottom half -> V=[0..0.5])
 */
function remapQuadUVs(geo, col, rowTop) {
  const uv = geo.attributes.uv;
  const pad = 0.012;
  const u0 = col * 0.5 + pad;
  const u1 = (col + 1) * 0.5 - pad;
  const v0 = (1 - rowTop) * 0.5 + pad;
  const v1 = (2 - rowTop) * 0.5 - pad;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
  uv.needsUpdate = true;
}

/**
 * Sculpted curled 3D botanical card (distinct natural dry curl per variant!).
 */
function buildCurledAtlasCardGeometry(THREE, w, h, col, rowTop, curlMode = 0) {
  const geo = new THREE.PlaneGeometry(w, h, 7, 7);
  geo.rotateX(-Math.PI / 2);
  remapQuadUVs(geo, col, rowTop);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const xn = x / (w * 0.5);
    const zn = z / (h * 0.5);
    let y = 0;
    if (curlMode === 0) {
      // Oak leaf: subtle upturned dry lobed margins + gentle S-wave
      y = (xn * xn) * 0.024 + (zn * zn) * 0.015 + xn * zn * 0.012 + Math.sin(zn * 4.5) * 0.004;
    } else if (curlMode === 1) {
      // Maple leaf: dramatic crispy dry cup curl at pointed tips
      y = (xn * xn + zn * zn) * 0.026 + Math.sin(xn * 3.8 + zn * 2.4) * 0.006;
    } else if (curlMode === 2) {
      // Birch leaf: natural arched bridge resting on stem & apex
      y = (1.0 - zn * zn) * 0.016 + (xn * xn) * 0.022 - xn * zn * 0.010;
    } else if (curlMode === 3) {
      // Crumbled leaf shard: sharp asymmetric dry twist
      y = Math.abs(xn) * 0.022 + (zn * zn) * 0.018 + xn * zn * 0.018;
    } else if (curlMode === 4) {
      // Bark twig / pine needles: slight organic bow arch
      y = 0.008 + Math.max(0, 1.0 - (xn * xn + zn * zn) * 0.5) * 0.011 + xn * zn * 0.007;
    } else if (curlMode === 5) {
      // Wispy pet fur tuft: soft airy puffed dome resting loosely on carpet tips!
      const r2 = Math.min(1.0, xn * xn + zn * zn);
      y = 0.004 + (1.0 - r2) * 0.024 + Math.sin(xn * 5.0) * Math.cos(zn * 5.0) * 0.003;
    } else {
      // Crumb shard: crisp raised chunky center with beveled outer bite edges
      const r2 = Math.min(1.0, xn * xn + zn * zn);
      y = 0.004 + (1.0 - r2 * 0.85) * 0.022;
    }
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sharp-crevice fractured dried clay & garden soil clod (multi-faceted angular earth lump, NOT a smooth sphere!).
 */
function buildFracturedClodGeometry(THREE, radius = 0.052, detail = 2, seedOffset = 0) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  // Generate 7 deterministic fracture cutting planes so the clod looks genuinely broken off dried mud!
  const planes = [];
  for (let p = 0; p < 7; p++) {
    const a = hash1(p * 17.3 + seedOffset + 1.1) * Math.PI * 2;
    const elev = (hash1(p * 31.7 + seedOffset + 2.3) - 0.35) * Math.PI * 0.65;
    planes.push({
      nx: Math.cos(a) * Math.cos(elev),
      ny: Math.sin(elev),
      nz: Math.sin(a) * Math.cos(elev),
      d: radius * (0.62 + hash1(p * 43.1 + seedOffset + 5.7) * 0.28)
    });
  }

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len, ny = y / len, nz = z / len;

    // Sharp angular ridge noise + porous micro-pitting
    const ridge1 = 1.0 - Math.abs(Math.sin(nx * 4.3 + ny * 3.1 + seedOffset));
    const ridge2 = 1.0 - Math.abs(Math.cos(nz * 5.7 - nx * 4.9 + seedOffset * 1.7));
    const grit = (hash1(nx * 37.1 + ny * 53.7 + nz * 71.3 + seedOffset) - 0.5) * 0.20;
    const scale = 0.82 + ridge1 * 0.24 + ridge2 * 0.16 + grit;

    x *= scale * 1.18;
    y *= scale * (y < 0 ? 0.34 : 0.66); // Flat underside sits firmly embedded in rug fibers!
    z *= scale * 0.94;

    // Slice gently along fracture planes for crisp broken-earth facets
    for (let p = 0; p < planes.length; p++) {
      const pl = planes[p];
      const dot = x * pl.nx + y * pl.ny + z * pl.nz;
      if (dot > pl.d) {
        const push = (dot - pl.d) * 0.68;
        x -= pl.nx * push;
        y -= pl.ny * push;
        z -= pl.nz * push;
      }
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Soft warm-umber radial Contact AO shadow decal texture (grounds every piece of debris into wool pile!).
 */
function buildDebrisShadowTexture(THREE) {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  const grad = g.createRadialGradient(S * 0.5, S * 0.5, 4, S * 0.5, S * 0.5, S * 0.48);
  grad.addColorStop(0.0, 'rgba(22, 14, 7, 0.72)');
  grad.addColorStop(0.42, 'rgba(26, 17, 9, 0.44)');
  grad.addColorStop(0.75, 'rgba(30, 20, 11, 0.14)');
  grad.addColorStop(1.0, 'rgba(30, 20, 11, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedDebrisTextures = null;
let sharedDebrisReadyPromise = null;

function getSharedDebrisTextures(THREE) {
  if (sharedDebrisTextures) return sharedDebrisTextures;
  const texLoader = new THREE.TextureLoader();
  const readyPromises = [];
  const loadTex = (path, isColor = true, repeat = false) => {
    let settle = null;
    readyPromises.push(new Promise(resolve => { settle = resolve; }));
    const t = texLoader.load(
      path,
      () => settle && settle(),
      undefined,
      () => settle && settle()
    );
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
    }
    return t;
  };
  sharedDebrisTextures = {
    leavesAlb: loadTex('../../assets/textures/debris/leaves_atlas_albedo.webp?v=1', true, false),
    leavesNrm: loadTex('../../assets/textures/debris/leaves_atlas_normal.webp?v=1', false, false),
    extrasAlb: loadTex('../../assets/textures/debris/extras_atlas_albedo.webp?v=1', true, false),
    extrasNrm: loadTex('../../assets/textures/debris/extras_atlas_normal.webp?v=1', false, false),
    soilAlb:   loadTex('../../assets/textures/debris/soil_albedo.webp?v=1', true, true),
    soilNrm:   loadTex('../../assets/textures/debris/soil_normal.webp?v=1', false, true),
    shadowTex: buildDebrisShadowTexture(THREE)
  };
  sharedDebrisReadyPromise = Promise.all(readyPromises);
  return sharedDebrisTextures;
}

export function ensureDebrisTexturesReady(THREE) {
  if (!sharedDebrisTextures) getSharedDebrisTextures(THREE);
  return sharedDebrisReadyPromise || Promise.resolve();
}

/**
 * Create a self-contained photorealistic 3D solid debris field for a rug.
 */
export function createDebrisField(THREE, widthWorld, depthWorld, pileBaseY = 0.08, alphaSampler = null) {
  const group = new THREE.Group();
  const {
    leavesAlb,
    leavesNrm,
    extrasAlb,
    extrasNrm,
    soilAlb,
    soilNrm,
    shadowTex
  } = getSharedDebrisTextures(THREE);

  // Geometries: 4 distinct real curled autumn leaves + 2 fractured soil clods + gritty earth + twig + pine + fur + biscuit!
  const geos = {
    leaf0:   buildCurledAtlasCardGeometry(THREE, 0.24, 0.24, 0, 0, 0), // Oak leaf
    leaf1:   buildCurledAtlasCardGeometry(THREE, 0.25, 0.25, 1, 0, 1), // Chestnut maple
    leaf2:   buildCurledAtlasCardGeometry(THREE, 0.21, 0.21, 0, 1, 2), // Russet birch
    leaf3:   buildCurledAtlasCardGeometry(THREE, 0.22, 0.22, 1, 1, 3), // Crumbled leaf
    clod0:   buildFracturedClodGeometry(THREE, 0.052, 2, 1.3),
    clod1:   buildFracturedClodGeometry(THREE, 0.046, 2, 7.9),
    grit:    buildFracturedClodGeometry(THREE, 0.020, 1, 15.1),
    biscuit: buildCurledAtlasCardGeometry(THREE, 0.115, 0.115, 1, 1, 6), // Porous toasted crumb
    twig:    buildCurledAtlasCardGeometry(THREE, 0.25, 0.25, 0, 0, 4),   // Bark wood splinter
    pine:    buildCurledAtlasCardGeometry(THREE, 0.22, 0.22, 1, 0, 4),   // Crossed pine needles
    fur:     buildCurledAtlasCardGeometry(THREE, 0.21, 0.21, 0, 1, 5)    // Soft wispy pet fur tuft!
  };

  const leafMat = new THREE.MeshStandardMaterial({
    map: leavesAlb,
    normalMap: leavesNrm,
    normalScale: new THREE.Vector2(1.45, 1.45),
    alphaTest: 0.36,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide
  });

  const soilMat = new THREE.MeshStandardMaterial({
    map: soilAlb,
    normalMap: soilNrm,
    normalScale: new THREE.Vector2(1.85, 1.85),
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0
  });

  const extrasCutoutMat = new THREE.MeshStandardMaterial({
    map: extrasAlb,
    normalMap: extrasNrm,
    normalScale: new THREE.Vector2(1.55, 1.55),
    alphaTest: 0.34,
    color: 0xffffff,
    roughness: 0.90,
    metalness: 0.0,
    side: THREE.DoubleSide
  });

  // Soft alpha-blended material strictly for translucent wispy pet fur tufts (zero harsh alphaTest cutout!)
  const furMat = new THREE.MeshStandardMaterial({
    map: extrasAlb,
    normalMap: extrasNrm,
    normalScale: new THREE.Vector2(0.75, 0.75),
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    alphaTest: 0.02,
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0,
    side: THREE.DoubleSide
  });

  const shadowGeo = new THREE.PlaneGeometry(1.0, 1.0);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false
  });

  const COUNTS = {
    leaf0: 10,
    leaf1: 9,
    leaf2: 9,
    leaf3: 9,
    clod0: 20,
    clod1: 18,
    grit: 84,
    biscuit: 42,
    twig: 12,
    pine: 10,
    fur: 44
  };

  // Curated indoor-story debris mixes so each rug tells its own story instead of uniform outdoor leaves+soil!
  const DEBRIS_PROFILES = {
    pet:      { leaf: 0.22, clod: 0.14, grit: 0.36, biscuit: 0.72, twig: 0.0,  pine: 0.0,  fur: 1.0  },
    playroom: { leaf: 0.0,  clod: 0.0,  grit: 0.52, biscuit: 0.96, twig: 0.0,  pine: 0.0,  fur: 0.34 },
    salon:    { leaf: 0.0,  clod: 0.08, grit: 0.50, biscuit: 0.48, twig: 0.0,  pine: 0.0,  fur: 0.46 },
    entryway: { leaf: 0.56, clod: 0.48, grit: 0.88, biscuit: 0.36, twig: 0.34, pine: 0.26, fur: 0.22 },
    attic:    { leaf: 0.22, clod: 0.16, grit: 0.74, biscuit: 0.30, twig: 0.18, pine: 0.12, fur: 0.76 },
    default:  { leaf: 0.45, clod: 0.36, grit: 0.65, biscuit: 0.58, twig: 0.25, pine: 0.20, fur: 0.60 }
  };

  const TYPE_MATS = {
    leaf0: leafMat,
    leaf1: leafMat,
    leaf2: leafMat,
    leaf3: leafMat,
    clod0: soilMat,
    clod1: soilMat,
    grit: soilMat,
    biscuit: extrasCutoutMat,
    twig: extrasCutoutMat,
    pine: extrasCutoutMat,
    fur: furMat
  };

  // Map fine-grained visual mesh types to the 4 ASMR sound categories in asmr-audio.js!
  const SOUND_KIND = {
    leaf0: 'leaf', leaf1: 'leaf', leaf2: 'leaf', leaf3: 'leaf',
    clod0: 'clod', clod1: 'clod',
    grit: 'crumb', biscuit: 'crumb',
    twig: 'leaf', pine: 'leaf', fur: 'lint'
  };

  const TYPES = Object.keys(COUNTS);
  const meshes = {};
  let totalCap = 0;
  for (const t of TYPES) {
    const m = new THREE.InstancedMesh(geos[t], TYPE_MATS[t], COUNTS[t]);
    m.castShadow = t !== 'fur';
    m.receiveShadow = true;
    if (t === 'fur') m.renderOrder = 2;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    meshes[t] = m;
    group.add(m);
    totalCap += COUNTS[t];
  }

  // Single unified InstancedMesh rendering tight grounded Contact AO shadows directly onto the wool rug!
  const shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, totalCap);
  shadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadowMesh.renderOrder = 1;
  group.add(shadowMesh);

  const items = [];
  const dummy = new THREE.Object3D();
  const shadowDummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  // Subtle natural organic color variations multiplying over the real photographic textures
  const PALETTES = {
    leaf:    [0xffffff, 0xf7ead8, 0xeed9be, 0xe5cca8, 0xd8bd9a],
    clod:    [0xffffff, 0xf5eadc, 0xe8d9c6, 0xd9c7b0],
    grit:    [0xffffff, 0xf5ebd8, 0xe5d6be, 0xd4c0a4],
    biscuit: [0xffffff, 0xf7ead6, 0xedd8bc],
    twig:    [0xffffff, 0xeee2d2, 0xdccbb6],
    fur:     [0xffffff, 0xf8f1e6, 0xeae0d0, 0xd8c8b2]
  };

  const state = {
    total: 0,
    remaining: 0,
    pileBaseY
  };

  function writeInstanceMatrix(item) {
    const mesh = meshes[item.type];
    if (item.state === 'gone') {
      dummy.position.set(0, -99, 0);
      dummy.scale.setScalar(0.0001);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(item.instIdx, dummy.matrix);

      shadowDummy.position.set(0, -99, 0);
      shadowDummy.scale.setScalar(0.0001);
      shadowDummy.rotation.set(0, 0, 0);
      shadowDummy.updateMatrix();
      shadowMesh.setMatrixAt(item.shadowIdx, shadowDummy.matrix);
      return;
    }

    dummy.position.set(item.x, item.y, item.z);
    dummy.rotation.set(item.rx, item.ry, item.rz);
    dummy.scale.set(item.sx * item.visScale, item.sy * item.visScale, item.sz * item.visScale);
    dummy.updateMatrix();
    mesh.setMatrixAt(item.instIdx, dummy.matrix);

    // Sync grounded Contact AO shadow directly under the item (shrinks & vanishes as vacuum lifts it!)
    const liftH = Math.max(0, item.y - (state.pileBaseY + item.baseYOffset));
    const liftFade = Math.max(0, 1.0 - liftH * 14.0) * item.visScale;
    if (liftFade <= 0.02 || item.shadowScale <= 0.001) {
      shadowDummy.position.set(0, -99, 0);
      shadowDummy.scale.setScalar(0.0001);
      shadowDummy.rotation.set(0, 0, 0);
    } else {
      // Shift subtly away from the warm morning window light (+X, +Z -> shadow toward -X, -Z)
      const shift = 0.012 * item.sx;
      shadowDummy.position.set(item.x - shift, state.pileBaseY + 0.0014, item.z - shift * 0.7);
      shadowDummy.rotation.set(0, item.ry, 0);
      shadowDummy.scale.set(
        item.shadowScale * item.sx * liftFade,
        1.0,
        item.shadowScaleZ * item.sz * liftFade
      );
    }
    shadowDummy.updateMatrix();
    shadowMesh.setMatrixAt(item.shadowIdx, shadowDummy.matrix);
  }

  function markAllDirty() {
    for (const t of TYPES) {
      meshes[t].instanceMatrix.needsUpdate = true;
      if (meshes[t].instanceColor) meshes[t].instanceColor.needsUpdate = true;
    }
    shadowMesh.instanceMatrix.needsUpdate = true;
  }

  function clearAll() {
    for (let i = 0; i < items.length; i++) {
      items[i].state = 'gone';
      writeInstanceMatrix(items[i]);
    }
    state.total = 0;
    state.remaining = 0;
    markAllDirty();
  }

  function populate(seed = 1.0, density = 1.0, options = null) {
    items.length = 0;
    const profileKey = options?.profile && DEBRIS_PROFILES[options.profile] ? options.profile : 'default';
    const profile = DEBRIS_PROFILES[profileKey];
    const clusters = [];
    for (let c = 0; c < 6; c++) {
      clusters.push({
        u: 0.14 + hash1(seed * 11.3 + c * 4.7) * 0.72,
        v: 0.14 + hash1(seed * 17.9 + c * 6.1) * 0.72,
        r: 0.14 + hash1(seed * 23.1 + c * 2.9) * 0.16
      });
    }

    let seedCursor = seed * 101.3;
    const nextRand = () => {
      seedCursor += 1.73;
      return hash1(seedCursor);
    };

    let activeTotal = 0;
    let shadowCursor = 0;

    for (const type of TYPES) {
      const cap = COUNTS[type];
      const profileKeyForType =
        type.startsWith('leaf') ? 'leaf' :
        type.startsWith('clod') ? 'clod' :
        type === 'grit'         ? 'grit' :
        type === 'biscuit'      ? 'biscuit' :
        type === 'fur'          ? 'fur' :
        type === 'pine'         ? 'pine' : 'twig';
      const typeWeight = profile[profileKeyForType] ?? 0.5;
      const want = Math.min(cap, Math.round(cap * Math.max(0, Math.min(1, density)) * typeWeight));
      const soundKind = SOUND_KIND[type];
      const palKey =
        type.startsWith('leaf') ? 'leaf' :
        type.startsWith('clod') ? 'clod' :
        type === 'grit'         ? 'grit' :
        type === 'biscuit'      ? 'biscuit' :
        type === 'fur'          ? 'fur' : 'twig';
      const pal = PALETTES[palKey];

      for (let idx = 0; idx < cap; idx++) {
        const sIdx = shadowCursor++;
        if (idx >= want) {
          const dead = { type, kind: soundKind, instIdx: idx, shadowIdx: sIdx, state: 'gone', x: 0, y: -99, z: 0, baseYOffset: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, shadowScale: 0, shadowScaleZ: 0, visScale: 0 };
          items.push(dead);
          writeInstanceMatrix(dead);
          continue;
        }

        let u = 0.5, v = 0.5, found = false;
        for (let tries = 0; tries < 14; tries++) {
          if (nextRand() < 0.72) {
            const cl = clusters[Math.floor(nextRand() * clusters.length)];
            const a = nextRand() * Math.PI * 2;
            const d = Math.pow(nextRand(), 0.75) * cl.r;
            u = cl.u + Math.cos(a) * d;
            v = cl.v + Math.sin(a) * d;
          } else {
            u = 0.08 + nextRand() * 0.84;
            v = 0.08 + nextRand() * 0.84;
          }
          if (u < 0.06 || u > 0.94 || v < 0.06 || v > 0.94) continue;
          if (!alphaSampler || alphaSampler(u, v) >= 0.62) {
            found = true;
            break;
          }
        }

        if (!found) {
          const dead = { type, kind: soundKind, instIdx: idx, shadowIdx: sIdx, state: 'gone', x: 0, y: -99, z: 0, baseYOffset: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, shadowScale: 0, shadowScaleZ: 0, visScale: 0 };
          items.push(dead);
          writeInstanceMatrix(dead);
          continue;
        }

        const x = (u - 0.5) * widthWorld;
        const z = (0.5 - v) * depthWorld;

        // Authentic real-world carpet scale ratios (realistic leaves, chunky soil clods, delicate crumbs & fur!)
        const isLeaf = type.startsWith('leaf');
        const isClod = type.startsWith('clod');
        const baseScale =
          isLeaf            ? 0.68 + Math.pow(nextRand(), 1.15) * 0.68 :
          isClod            ? 0.52 + Math.pow(nextRand(), 1.35) * 0.72 :
          type === 'grit'   ? 0.50 + nextRand() * 0.85 :
          type === 'biscuit'? 0.58 + nextRand() * 0.56 :
          type === 'twig'   ? 0.68 + nextRand() * 0.62 :
          type === 'pine'   ? 0.66 + nextRand() * 0.58 :
                              0.72 + nextRand() * 0.68; // fur

        // Snug vertical embed into wool pile top (zero hovering!)
        const yOffset =
          isLeaf            ? 0.0025 :
          isClod            ? 0.006 * baseScale :
          type === 'grit'   ? 0.0028 * baseScale :
          type === 'biscuit'? 0.003 :
          type === 'fur'    ? 0.005 :
                              0.003;

        // Grounded Contact AO shadow footprint per type!
        const shadowScale =
          isLeaf            ? 0.21 :
          isClod            ? 0.135 :
          type === 'grit'   ? 0.045 :
          type === 'biscuit'? 0.105 :
          type === 'twig'   ? 0.19 :
          type === 'pine'   ? 0.15 :
                              0.14; // fur casts a soft subtle fluff shadow
        const shadowScaleZ =
          type === 'twig'   ? 0.095 :
          isLeaf            ? 0.19 :
                              shadowScale * 0.92;

        const item = {
          type,
          kind: soundKind,
          instIdx: idx,
          shadowIdx: sIdx,
          state: 'rest',
          x,
          y: state.pileBaseY + yOffset,
          z,
          baseYOffset: yOffset,
          rx: (nextRand() - 0.5) * (isClod ? 0.65 : 0.16),
          ry: nextRand() * Math.PI * 2,
          rz: (nextRand() - 0.5) * (isClod ? 0.65 : 0.16),
          sx: baseScale * (0.86 + nextRand() * 0.28),
          sy: baseScale * (0.82 + nextRand() * 0.30),
          sz: baseScale * (0.86 + nextRand() * 0.28),
          shadowScale,
          shadowScaleZ,
          visScale: 1.0,
          suckT: 0,
          grip: isClod ? (0.10 + nextRand() * 0.14) : 0.0
        };

        const hex = pal[Math.floor(nextRand() * pal.length)];
        colorTmp.setHex(hex);
        colorTmp.multiplyScalar(0.88 + nextRand() * 0.18);
        meshes[type].setColorAt(idx, colorTmp);

        items.push(item);
        writeInstanceMatrix(item);
        activeTotal++;
      }
    }

    state.total = activeTotal;
    state.remaining = activeTotal;
    markAllDirty();
  }

  function syncPileHeight(newPileY) {
    if (Math.abs(newPileY - state.pileBaseY) < 0.0005) return;
    state.pileBaseY = newPileY;
    let changed = false;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.state === 'rest') {
        it.y = newPileY + it.baseYOffset;
        writeInstanceMatrix(it);
        changed = true;
      }
    }
    if (changed) markAllDirty();
  }

  function updateInteraction(dt, { active, toolKey, nozzleX, nozzleY, nozzleZ, radius, dirX = 0, dirZ = 0, onIngest = null }) {
    if (state.remaining === 0 && !items.some(it => it.state === 'sucking')) return false;

    const dirtyTypes = {};
    let shadowDirty = false;
    const suckR = radius * 1.48;
    const suckR2 = suckR * suckR;
    const airWakeR = radius * 1.92;
    const airWakeR2 = airWakeR * airWakeR;
    const nowT = performance.now() * 0.028;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.state === 'gone') continue;

      if (it.state === 'sucking') {
        it.suckT += dt * 7.2;
        const tx = nozzleX;
        const ty = nozzleY + 0.045; // Dive straight into the spinning roller intake bay!
        const tz = nozzleZ;
        const pull = Math.min(1.0, dt * 19.5 + it.suckT * 0.22);
        const dx = it.x - tx;
        const dz = it.z - tz;
        const swirl = dt * 8.2;
        const cosS = Math.cos(swirl), sinS = Math.sin(swirl);
        const rx = dx * cosS - dz * sinS;
        const rz = dx * sinS + dz * cosS;
        it.x = tx + rx * (1.0 - pull);
        it.z = tz + rz * (1.0 - pull);
        // Subtle aerodynamic arc into the front lip of the roller bay
        const hop = Math.sin(Math.min(1.0, it.suckT) * Math.PI) * 0.038;
        it.y += (ty + hop - it.y) * Math.min(1.0, dt * 18.0);
        it.rx += dt * 18.0;
        it.ry += dt * 24.0;
        it.rz += dt * 14.0;
        it.visScale = Math.max(0.06, 1.0 - it.suckT * 0.82);

        const distNow = Math.hypot(it.x - tx, it.y - ty, it.z - tz);
        if (it.suckT >= 1.0 || distNow < 0.075) {
          it.state = 'gone';
          state.remaining = Math.max(0, state.remaining - 1);
          if (onIngest) onIngest(it.kind, it.x);
        }
        writeInstanceMatrix(it);
        dirtyTypes[it.type] = true;
        shadowDirty = true;
        continue;
      }

      if (!active) continue;
      const dx = it.x - nozzleX;
      const dz = it.z - nozzleZ;
      const d2 = dx * dx + dz * dz;

      if (toolKey === 'vacuum' && d2 < airWakeR2) {
        const dist = Math.sqrt(d2) + 0.0001;
        if (d2 >= suckR2) {
          // Outer airflow wake: light leaves & wispy pet fur visibly flutter & creep slightly toward the roller!
          if (it.kind === 'leaf' || it.kind === 'lint') {
            const wake = 1.0 - (dist - suckR) / Math.max(0.05, airWakeR - suckR);
            const flut = Math.sin(nowT * 1.4 + i * 2.1) * 0.22 * wake;
            it.rx += flut * dt * 8.0;
            it.rz += Math.cos(nowT * 1.2 + i) * 0.18 * wake * dt * 8.0;
            it.x -= (dx / dist) * dt * 0.22 * wake;
            it.z -= (dz / dist) * dt * 0.22 * wake;
            it.y = state.pileBaseY + it.baseYOffset + Math.abs(flut) * 0.032;
            writeInstanceMatrix(it);
            dirtyTypes[it.type] = true;
            shadowDirty = true;
          }
        } else {
          const factor = 1.0 - dist / suckR;
          if (it.grip > 0) {
            it.grip -= dt * (1.1 + factor * 1.8);
            it.ry += dt * 22.0 * factor;
            it.y = state.pileBaseY + it.baseYOffset + Math.sin(nowT * 2.6 + i) * 0.009 * factor;
            writeInstanceMatrix(it);
            dirtyTypes[it.type] = true;
            shadowDirty = true;
          }
          if (it.grip <= 0 && (dist < radius * 1.22 || factor > 0.22)) {
            it.state = 'sucking';
            it.suckT = 0;
            it.y += 0.018;
            writeInstanceMatrix(it);
            dirtyTypes[it.type] = true;
            shadowDirty = true;
          }
        }
      } else if ((toolKey === 'squeegee' || toolKey === 'rinse' || toolKey === 'scrub' || toolKey === 'dryer') && d2 < radius * radius * 1.15) {
        const isOffRug = (px, pz, margin = 0.51) => {
          if (Math.abs(px) > widthWorld * margin || Math.abs(pz) > depthWorld * margin) return true;
          if (alphaSampler) {
            const u = px / widthWorld + 0.5;
            const v = 0.5 - pz / depthWorld;
            if (u < 0 || u > 1 || v < 0 || v > 1 || alphaSampler(u, v) < 0.25) return true;
          }
          return false;
        };
        const dist = Math.sqrt(d2) + 0.001;
        if (toolKey === 'dryer') {
          // Warm air stream gently flutters & blows light leaves/lint/crumbs outward off the carpet!
          if (it.kind === 'leaf' || it.kind === 'lint' || it.kind === 'crumb') {
            const blow = dt * (it.kind === 'lint' ? 2.6 : 1.7) * Math.max(0.25, 1.0 - dist / (radius * 1.15));
            it.x += (dx / dist) * blow + dirX * blow * 0.45;
            it.z += (dz / dist) * blow + dirZ * blow * 0.45;
            it.ry += dt * 7.5;
            it.rx += Math.sin(nowT * 2.2 + i) * dt * 4.5;
            it.y = state.pileBaseY + it.baseYOffset + 0.018;
            if (isOffRug(it.x, it.z, 0.51)) {
              it.state = 'gone';
              state.remaining = Math.max(0, state.remaining - 1);
            }
            writeInstanceMatrix(it);
            dirtyTypes[it.type] = true;
            shadowDirty = true;
          }
        } else if (toolKey === 'scrub' && dist < radius) {
          if (it.kind === 'clod') {
            it.visScale -= dt * 1.9;
            if (it.visScale <= 0.18) {
              it.state = 'gone';
              state.remaining = Math.max(0, state.remaining - 1);
            }
          } else {
            // Spinning bristles flick light leaves/crumbs tangentially outward!
            const tx = -dz / dist;
            const tz = dx / dist;
            it.x += ((dx / dist) * 0.7 + tx * 0.7) * dt * 1.65;
            it.z += ((dz / dist) * 0.7 + tz * 0.7) * dt * 1.65;
            it.ry += dt * 10.0;
            if (isOffRug(it.x, it.z, 0.51)) {
              it.state = 'gone';
              state.remaining = Math.max(0, state.remaining - 1);
            }
          }
          writeInstanceMatrix(it);
          dirtyTypes[it.type] = true;
          shadowDirty = true;
        } else if (toolKey === 'squeegee' && dist < radius && (Math.abs(dirX) + Math.abs(dirZ)) > 0.01) {
          const push = dt * 2.2;
          it.x += dirX * push;
          it.z += dirZ * push;
          it.ry += dt * 4.0;
          if (isOffRug(it.x, it.z, 0.51)) {
            it.state = 'gone';
            state.remaining = Math.max(0, state.remaining - 1);
          }
          writeInstanceMatrix(it);
          dirtyTypes[it.type] = true;
          shadowDirty = true;
        } else if (toolKey === 'rinse' && dist < radius * 0.95) {
          // High-pressure water jet breaks down mud clods and hydro-blasts all loose leaves/crumbs outward!
          it.visScale -= dt * (it.kind === 'clod' ? 1.4 : 2.2);
          it.x += (dx / dist) * dt * 1.85;
          it.z += (dz / dist) * dt * 1.85;
          it.ry += dt * 5.0;
          if (it.visScale <= 0.2 || isOffRug(it.x, it.z, 0.52)) {
            it.state = 'gone';
            state.remaining = Math.max(0, state.remaining - 1);
          }
          writeInstanceMatrix(it);
          dirtyTypes[it.type] = true;
          shadowDirty = true;
        }
      }
    }

    let anyDirty = false;
    for (const t of Object.keys(dirtyTypes)) {
      meshes[t].instanceMatrix.needsUpdate = true;
      anyDirty = true;
    }
    if (shadowDirty) {
      shadowMesh.instanceMatrix.needsUpdate = true;
      anyDirty = true;
    }
    return anyDirty;
  }

  function setInspectMode(enabled) {
    const mats = [leafMat, soilMat, extrasCutoutMat, furMat];
    for (let i = 0; i < mats.length; i++) {
      mats[i].emissive.setHex(enabled ? 0xff921a : 0x000000);
      mats[i].emissiveIntensity = enabled ? 1.15 : 0.0;
    }
  }

  function dispose() {
    for (const t of TYPES) geos[t].dispose();
    shadowGeo.dispose();
    leafMat.dispose();
    soilMat.dispose();
    extrasCutoutMat.dispose();
    furMat.dispose();
    shadowMat.dispose();
  }

  function findRemainingSpot() {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.state !== 'gone') {
        return { x: it.x, z: it.z, type: it.type };
      }
    }
    return null;
  }

  return {
    group,
    state,
    populate,
    clearAll,
    syncPileHeight,
    updateInteraction,
    setInspectMode,
    findRemainingSpot,
    dispose
  };
}
