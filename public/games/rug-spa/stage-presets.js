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

  // Smooth elliptical edge mask so the dapple plane dissolves seamlessly to 0 alpha well before its borders
  // (prevents any straight rectangular edge seam when zooming the camera far out!)
  g.globalCompositeOperation = 'destination-in';
  const edgeMask = g.createRadialGradient(S * 0.5, S * 0.5, S * 0.16, S * 0.5, S * 0.5, S * 0.47);
  edgeMask.addColorStop(0.0, 'rgba(0, 0, 0, 1.0)');
  edgeMask.addColorStop(0.68, 'rgba(0, 0, 0, 0.85)');
  edgeMask.addColorStop(0.88, 'rgba(0, 0, 0, 0.25)');
  edgeMask.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  g.fillStyle = edgeMask;
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(19.0, 16.5), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0.0, 0.0004, -0.35);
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
 * Cozy Nighttime Evening-Lamp Atelier lighting preset (activated automatically in Player Dark Mode).
 * Calm champagne warm-white desk lamp (~3600K) with soft twilight slate ambient — cozy without turning orange-yellow!
 */
export function createNightLampPreset(THREE) {
  return {
    bg: 0x171514,
    keyColor: new THREE.Color(0xffe7c9),
    ambientColor: new THREE.Color(0x605b57),
    hemiSky: new THREE.Color(0x5e6272),
    hemiGround: new THREE.Color(0x1c1816),
    fillColor: new THREE.Color(0x8ea6d0),
    keyInt: 1.58,
    spotInt: 32,
    spotColor: 0xffe2bc,
    keyElev: 4.7,
    keyDist: 4.6,
    hemiInt: 0.28,
    fillInt: 0.30,
    envInt: 0.32,
    exposure: 0.97,
    dappleOpacity: 0.0
  };
}

