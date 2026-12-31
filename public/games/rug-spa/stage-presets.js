/**
 * Studio Lighting Presets, Architectural Floor Presets & Environment Prop Builders
 *
 * Pure data + Three.js builders shared across Player Mode and Developer Studio.
 */

export const LIGHT_PRESET_KEYS = ['morning', 'daylight', 'studio', 'warm'];

export function createLightPresets(THREE) {
  return {
    morning: {
      bg: 0xcfcac0,
      keyColor: new THREE.Color(0xfff1d6),
      ambientColor: new THREE.Color(0xc5c4be),
      keyInt: 1.85,
      spotInt: 24,
      spotColor: 0xffe8be,
      keyElev: 4.1,
      keyDist: 6.4,
      hemiInt: 0.48,
      fillInt: 0.42,
      envInt: 0.68,
      exposure: 1.04,
      dappleOpacity: 0.78
    },
    daylight: {
      bg: 0xd2d1ca,
      keyColor: new THREE.Color(0xfff8eb),
      ambientColor: new THREE.Color(0xced0d2),
      keyInt: 1.70,
      spotInt: 19,
      spotColor: 0xfff3dc,
      keyElev: 5.4,
      keyDist: 5.2,
      hemiInt: 0.60,
      fillInt: 0.50,
      envInt: 0.72,
      exposure: 1.04,
      dappleOpacity: 0.44
    },
    studio: {
      bg: 0xd4d8de,
      keyColor: new THREE.Color(0xffffff),
      ambientColor: new THREE.Color(0xd5dbe3),
      keyInt: 1.55,
      spotInt: 14,
      spotColor: 0xffffff,
      keyElev: 6.8,
      keyDist: 4.0,
      hemiInt: 0.72,
      fillInt: 0.58,
      envInt: 0.75,
      exposure: 1.03,
      dappleOpacity: 0.18
    },
    warm: {
      bg: 0x1e1c1a,
      keyColor: new THREE.Color(0xffcc8f),
      ambientColor: new THREE.Color(0x453e38),
      keyInt: 2.15,
      spotInt: 34,
      spotColor: 0xffc680,
      keyElev: 3.4,
      keyDist: 5.8,
      hemiInt: 0.18,
      fillInt: 0.22,
      envInt: 0.35,
      exposure: 1.02,
      dappleOpacity: 0.24
    }
  };
}

export const FLOOR_PRESETS = {
  terrazzo: {
    name: '日式水磨石',
    albedo: '../../assets/textures/floor_albedo.webp',
    normal: '../../assets/textures/floor_normal.webp',
    repeat: 5.2,
    color: 0xf4f2ed,
    metalness: 0.05,
    normalScale: 0.85,
    roughBase: 0.52,
    lumRef: 0.78,
    groutLum: 0.66,
    showDrain: true,
    fog: { morning: 0xcfcac0, daylight: 0xd2d1ca, studio: 0xd4d8de, warm: 0x1e1c1a }
  },
  oak: {
    name: '北欧白橡木',
    albedo: '../../assets/textures/floor_oak_albedo.webp',
    normal: '../../assets/textures/floor_oak_normal.webp',
    repeat: 6.0,
    color: 0xf7f1e8,
    metalness: 0.03,
    normalScale: 0.72,
    roughBase: 0.54,
    lumRef: 0.68,
    groutLum: 0.50,
    showDrain: false,
    fog: { morning: 0xcbbba4, daylight: 0xcdc2b2, studio: 0xcfc8be, warm: 0x221b15 }
  },
  slate: {
    name: '深岩板砖',
    albedo: '../../assets/textures/floor_slate_albedo.webp',
    normal: '../../assets/textures/floor_slate_normal.webp',
    repeat: 4.5,
    color: 0xe2e4e6,
    metalness: 0.08,
    normalScale: 1.05,
    roughBase: 0.46,
    lumRef: 0.34,
    groutLum: 0.24,
    showDrain: true,
    fog: { morning: 0x464849, daylight: 0x4c4f52, studio: 0x52565a, warm: 0x161719 }
  }
};

// Build a procedural satin roughness & micro-variation map calibrated per floor material!
export function buildFloorRoughnessTex(THREE, albedoImg, preset, maxAniso = 8) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.drawImage(albedoImg, 0, 0, S, S);
  const id = g.getImageData(0, 0, S, S);
  const d = id.data;
  const roughBase = preset?.roughBase ?? 0.52;
  const lumRef = preset?.lumRef ?? 0.78;
  const groutLum = preset?.groutLum ?? 0.66;
  const rep = preset?.repeat ?? 5.2;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      // Organic cloudy satin polish variation so grazing light reveals authentic floor sheen
      const wave = Math.sin(x * 0.025 + y * 0.018) * 0.08 + Math.cos(x * 0.042 - y * 0.031) * 0.06;
      const isGrout = lum < groutLum ? 1.0 : 0.0;
      const rough = isGrout > 0.5
        ? 0.95
        : Math.max(0.32, Math.min(0.76, roughBase + wave + (lumRef - lum) * 0.45));
      const v = Math.round(rough * 255);
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rep, rep);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

// Afternoon Courtyard Dappled Foliage Shadows gently swaying across the sunlit studio floor!
export function buildCourtyardDapplePlane(THREE) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  // Soft organic overlapping botanical leaf-branch clusters casting warm afternoon shade
  const drawCluster = (cx, cy, count, rBase, seed) => {
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 127.1 + seed) * 43758.5453;
      const s2 = Math.sin(i * 269.5 + seed * 1.7) * 43758.5453;
      const s3 = Math.sin(i * 419.2 + seed * 2.3) * 43758.5453;
      const a = (s1 - Math.floor(s1)) * Math.PI * 2;
      const d = Math.pow(s2 - Math.floor(s2), 0.7) * rBase;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d * 0.78;
      const rx = 24 + (s3 - Math.floor(s3)) * 34;
      const ry = rx * (0.38 + (i % 3) * 0.14);
      g.save();
      g.translate(x, y);
      g.rotate(a + 0.4);
      g.filter = 'blur(16px)';
      g.fillStyle = 'rgba(34, 28, 22, 0.16)';
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  };
  drawCluster(115, 95, 22, 130, 1.3);
  drawCluster(405, 110, 18, 120, 4.7);
  drawCluster(390, 415, 16, 115, 8.1);
  drawCluster(95, 395, 14, 105, 11.9);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 11.5), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0.0, 0.0004, -0.4);
  return mesh;
}

export function buildFloorDrain(THREE) {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb5afa5, roughness: 0.42, metalness: 0.68 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x35322e, roughness: 0.92, metalness: 0.15 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.012, 0.48), steelMat);
  base.position.y = 0.004;
  base.receiveShadow = true;
  g.add(base);
  const recess = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), darkMat);
  recess.rotation.x = -Math.PI / 2;
  recess.position.y = 0.011;
  g.add(recess);
  for (let i = -3; i <= 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.005, 0.022), steelMat);
    bar.position.set(0, 0.012, i * 0.048);
    bar.receiveShadow = true;
    g.add(bar);
  }
  g.position.set(2.95, 0, -2.35);
  return g;
}

/**
 * Cozy Nighttime Warm-Lamp Atelier lighting preset (activated automatically in Player Dark Mode).
 * Turns the entire 3D workshop into a warm evening table-lamp sanctuary matching the walnut dark HUD!
 */
export function createNightLampPreset(THREE) {
  return {
    bg: 0x18130f,
    keyColor: new THREE.Color(0xffc072),
    ambientColor: new THREE.Color(0x524234),
    hemiSky: new THREE.Color(0x594738),
    hemiGround: new THREE.Color(0x1b1510),
    fillColor: new THREE.Color(0x6d7fa8),
    keyInt: 1.65,
    spotInt: 40,
    spotColor: 0xffba63,
    keyElev: 4.5,
    keyDist: 4.4,
    hemiInt: 0.24,
    fillInt: 0.26,
    envInt: 0.28,
    exposure: 0.96,
    dappleOpacity: 0.0
  };
}

/**
 * Modular Linen Atelier Workshop Perimeter Props (terracotta plant, folded linen towels, wash bucket & brush).
 * Positioned strictly outside every rug's footprint to create a warm "my cozy workshop" frame,
 * and structured as named child groups ready for future Shop Decoration customization!
 */
export function buildAtelierProps(THREE) {
  const root = new THREE.Group();
  root.name = 'atelierProps';

  const makeShadow = (obj) => {
    obj.castShadow = true;
    obj.receiveShadow = true;
    return obj;
  };

  // ---------------------------------------------------------
  // 1. Terracotta Potted Botanical Olive / Monstera Plant (Back-Left)
  // ---------------------------------------------------------
  const plantGroup = new THREE.Group();
  plantGroup.name = 'prop_terracotta_plant';
  const clayMat = new THREE.MeshStandardMaterial({ color: 0xb77153, roughness: 0.86, metalness: 0.02 });
  const clayDarkMat = new THREE.MeshStandardMaterial({ color: 0x995a40, roughness: 0.90, metalness: 0.02 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.96, metalness: 0.0 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b5c42, roughness: 0.78 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x4d7053, roughness: 0.62, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x5c8060, roughness: 0.58, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x3e5d45, roughness: 0.66, side: THREE.DoubleSide })
  ];

  // Clay saucer + tapered pot body + rolled clay lip + dark soil
  const saucer = makeShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.036, 24), clayDarkMat));
  saucer.position.y = 0.018;
  plantGroup.add(saucer);

  const potBody = makeShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.21, 0.44, 24), clayMat));
  potBody.position.y = 0.245;
  plantGroup.add(potBody);

  const potRim = makeShadow(new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.026, 12, 28), clayMat));
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.46;
  plantGroup.add(potRim);

  const soilDisc = new THREE.Mesh(new THREE.CircleGeometry(0.265, 20), soilMat);
  soilDisc.rotation.x = -Math.PI / 2;
  soilDisc.position.y = 0.435;
  soilDisc.receiveShadow = true;
  plantGroup.add(soilDisc);

  // Soft curved botanical leaf blades radiating organically
  const leafGeo = new THREE.SphereGeometry(0.18, 12, 8);
  leafGeo.scale(0.68, 0.08, 1.48);
  const leafSpecs = [
    { ang: 0.25, tilt: 0.52, h: 0.72, r: 0.16, sc: 1.05, m: 0 },
    { ang: 1.15, tilt: 0.64, h: 0.66, r: 0.20, sc: 0.94, m: 1 },
    { ang: 2.05, tilt: 0.48, h: 0.78, r: 0.15, sc: 1.12, m: 2 },
    { ang: 2.95, tilt: 0.68, h: 0.62, r: 0.21, sc: 0.88, m: 0 },
    { ang: 3.85, tilt: 0.55, h: 0.74, r: 0.18, sc: 1.02, m: 1 },
    { ang: 4.75, tilt: 0.60, h: 0.69, r: 0.19, sc: 0.95, m: 2 },
    { ang: 5.55, tilt: 0.36, h: 0.86, r: 0.10, sc: 0.86, m: 1 },
    { ang: 1.60, tilt: 0.30, h: 0.88, r: 0.08, sc: 0.78, m: 0 }
  ];
  for (const lf of leafSpecs) {
    const stemH = lf.h - 0.42;
    const stem = makeShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.014, stemH, 6), stemMat));
    stem.position.set(Math.cos(lf.ang) * (lf.r * 0.45), 0.42 + stemH * 0.48, Math.sin(lf.ang) * (lf.r * 0.45));
    stem.rotation.z = -Math.cos(lf.ang) * 0.22;
    stem.rotation.x = Math.sin(lf.ang) * 0.22;
    plantGroup.add(stem);

    const blade = makeShadow(new THREE.Mesh(leafGeo, leafMats[lf.m]));
    blade.position.set(Math.cos(lf.ang) * lf.r, lf.h, Math.sin(lf.ang) * lf.r);
    blade.rotation.set(lf.tilt, -lf.ang + Math.PI / 2, 0, 'YXZ');
    blade.scale.setScalar(lf.sc);
    plantGroup.add(blade);
  }
  plantGroup.position.set(-3.45, 0, -2.35);
  root.add(plantGroup);

  // ---------------------------------------------------------
  // 2. Walnut Slat Tray + Folded Linen Towels Stack (Back-Right)
  // ---------------------------------------------------------
  const towelGroup = new THREE.Group();
  towelGroup.name = 'prop_folded_towels';
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x624834, roughness: 0.72, metalness: 0.04 });
  const slatGeo = new THREE.BoxGeometry(0.76, 0.024, 0.11);
  for (let s = -2; s <= 2; s++) {
    const slat = makeShadow(new THREE.Mesh(slatGeo, walnutMat));
    slat.position.set(0, 0.048, s * 0.128);
    towelGroup.add(slat);
  }
  const railGeo = new THREE.BoxGeometry(0.06, 0.036, 0.64);
  for (const rx of [-0.28, 0.28]) {
    const rail = makeShadow(new THREE.Mesh(railGeo, walnutMat));
    rail.position.set(rx, 0.018, 0);
    towelGroup.add(rail);
  }

  const towelSpecs = [
    { color: 0xeae0cf, stripe: 0xc2b298, y: 0.105, rotY: 0.04, w: 0.58, d: 0.44, h: 0.090 },
    { color: 0x8ea69a, stripe: 0x6a8478, y: 0.194, rotY: -0.06, w: 0.55, d: 0.42, h: 0.086 },
    { color: 0xd9b59f, stripe: 0xba9178, y: 0.278, rotY: 0.08, w: 0.51, d: 0.40, h: 0.082 }
  ];
  for (const tw of towelSpecs) {
    const tWrap = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: tw.color, roughness: 0.92, metalness: 0.0 });
    const stMat = new THREE.MeshStandardMaterial({ color: tw.stripe, roughness: 0.94, metalness: 0.0 });
    const core = makeShadow(new THREE.Mesh(new THREE.BoxGeometry(tw.w, tw.h, tw.d), mat));
    tWrap.add(core);
    // Soft rounded folded linen front spine
    const spine = makeShadow(new THREE.Mesh(new THREE.CylinderGeometry(tw.h * 0.5, tw.h * 0.5, tw.w, 12), mat));
    spine.rotation.z = Math.PI / 2;
    spine.position.z = tw.d * 0.5;
    tWrap.add(spine);
    const band = new THREE.Mesh(new THREE.BoxGeometry(tw.w + 0.004, 0.012, tw.d + 0.006), stMat);
    band.position.y = tw.h * 0.24;
    tWrap.add(band);
    tWrap.position.set(0, tw.y, 0);
    tWrap.rotation.y = tw.rotY;
    towelGroup.add(tWrap);
  }
  towelGroup.position.set(3.45, 0, -1.35);
  towelGroup.rotation.y = -0.34;
  root.add(towelGroup);

  // ---------------------------------------------------------
  // 3. Brushed-Pewter Wash Bucket + Brass Bail Handle + Wood Hand Brush (Far-Left)
  // ---------------------------------------------------------
  const bucketGroup = new THREE.Group();
  bucketGroup.name = 'prop_wash_bucket';
  const pewterMat = new THREE.MeshStandardMaterial({ color: 0xb2ada3, roughness: 0.36, metalness: 0.62 });
  const pewterInMat = new THREE.MeshStandardMaterial({ color: 0x7a766e, roughness: 0.48, metalness: 0.55, side: THREE.BackSide });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a468, roughness: 0.32, metalness: 0.78 });
  const waterDiskMat = new THREE.MeshStandardMaterial({ color: 0xcfe4ea, roughness: 0.08, metalness: 0.12, transparent: true, opacity: 0.76 });

  const bOuter = makeShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.21, 0.42, 24, 1, true), pewterMat));
  bOuter.position.y = 0.21;
  bucketGroup.add(bOuter);
  const bInner = new THREE.Mesh(new THREE.CylinderGeometry(0.274, 0.205, 0.41, 24, 1, true), pewterInMat);
  bInner.position.y = 0.21;
  bucketGroup.add(bInner);
  const bBottom = makeShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 20), pewterMat));
  bBottom.position.y = 0.01;
  bucketGroup.add(bBottom);
  const bRim = makeShadow(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.014, 10, 28), pewterMat));
  bRim.rotation.x = Math.PI / 2;
  bRim.position.y = 0.42;
  bucketGroup.add(bRim);
  const bBand = new THREE.Mesh(new THREE.TorusGeometry(0.246, 0.008, 8, 28), brassMat);
  bBand.rotation.x = Math.PI / 2;
  bBand.position.y = 0.22;
  bucketGroup.add(bBand);
  const bWater = new THREE.Mesh(new THREE.CircleGeometry(0.258, 24), waterDiskMat);
  bWater.rotation.x = -Math.PI / 2;
  bWater.position.y = 0.34;
  bucketGroup.add(bWater);

  // Brass wire handle resting neatly against bucket side
  const bail = makeShadow(new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.009, 8, 24, Math.PI), brassMat));
  bail.position.y = 0.41;
  bail.rotation.x = 0.88;
  bucketGroup.add(bail);

  // Small natural-wood bristle scrub brush resting beside the bucket
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xba9468, roughness: 0.76, metalness: 0.02 });
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.94 });
  const handBrush = new THREE.Group();
  const hbBack = makeShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.095), woodMat));
  hbBack.position.y = 0.052;
  handBrush.add(hbBack);
  const hbBris = makeShadow(new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.036, 0.085), bristleMat));
  hbBris.position.y = 0.018;
  handBrush.add(hbBris);
  handBrush.position.set(0.34, 0, 0.20);
  handBrush.rotation.y = 0.52;
  bucketGroup.add(handBrush);

  bucketGroup.position.set(-3.65, 0, -0.35);
  bucketGroup.rotation.y = 0.42;
  root.add(bucketGroup);

  return root;
}

