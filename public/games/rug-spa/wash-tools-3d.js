// =========================================================
// COZY CLEAN HOUSE — Step 3: 3D Hero Wash Tools, Live Spray Particles & Floor Drain Runoff
// =========================================================

import { GLTFLoader } from '../../vendor/GLTFLoader.js';

function buildRollerBrushTextures(THREE) {
  const W = 512, H = 512;
  const cCol = document.createElement('canvas');
  cCol.width = W; cCol.height = H;
  const g = cCol.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = W; cBump.height = H;
  const gb = cBump.getContext('2d');

  // Rich warm oatmeal-cream plush fleece base matching sunlit wool rugs
  g.fillStyle = '#d4cab6';
  g.fillRect(0, 0, W, H);
  gb.fillStyle = '#727272';
  gb.fillRect(0, 0, W, H);

  // Soft feathered spiral microfiber ribbons (sage-teal + warm slate carbon bristles, zero hard candy-cane edges!)
  g.save();
  for (let k = -4; k <= 10; k++) {
    const x0 = k * 112;
    // Soft feathered sage-teal plush weave band
    g.strokeStyle = 'rgba(44, 114, 128, 0.42)';
    g.lineWidth = 34;
    g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + 224, H); g.stroke();
    g.strokeStyle = '#286d7b';
    g.lineWidth = 22;
    g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + 224, H); g.stroke();

    // Fine anti-static charcoal bristle row nestled beside the teal plush
    g.strokeStyle = 'rgba(42, 46, 52, 0.55)';
    g.lineWidth = 14;
    g.beginPath(); g.moveTo(x0 + 36, 0); g.lineTo(x0 + 260, H); g.stroke();
    g.strokeStyle = '#2d323a';
    g.lineWidth = 8;
    g.beginPath(); g.moveTo(x0 + 36, 0); g.lineTo(x0 + 260, H); g.stroke();

    // Raised spiral tuft ridges in height/bump map
    gb.strokeStyle = '#d4d4d4';
    gb.lineWidth = 24;
    gb.beginPath(); gb.moveTo(x0, 0); gb.lineTo(x0 + 224, H); gb.stroke();
    gb.strokeStyle = '#484848';
    gb.lineWidth = 9;
    gb.beginPath(); gb.moveTo(x0 + 36, 0); gb.lineTo(x0 + 260, H); gb.stroke();
  }
  g.restore();

  // Dense directional plush microfiber yarn tufts (breaks up every sharp stripe edge into fuzzy tactile fabric!)
  for (let i = 0; i < 14000; i++) {
    const s1 = Math.sin(i * 127.1 + 31.7) * 43758.5453;
    const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const s3 = Math.sin(i * 419.2 + 77.1) * 43758.5453;
    const x = (s1 - Math.floor(s1)) * W;
    const y = (s2 - Math.floor(s2)) * H;
    const f = s3 - Math.floor(s3);
    const len = 3 + f * 5;
    g.strokeStyle = i % 3 === 0
      ? 'rgba(248, 242, 230, 0.24)'
      : (i % 3 === 1 ? 'rgba(54, 46, 36, 0.22)' : 'rgba(195, 184, 164, 0.20)');
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (f - 0.5) * 4, y + len);
    g.stroke();

    gb.fillStyle = i % 2 === 0 ? 'rgba(235,235,235,0.34)' : 'rgba(35,35,35,0.34)';
    gb.fillRect(x, y, 2, 3);
  }

  // Soft dark crevice ambient occlusion along cylinder ends (Y=0 & Y=H map to left/right ends on rotated CylinderGeometry!)
  const endTop = g.createLinearGradient(0, 0, 0, 62);
  endTop.addColorStop(0.0, 'rgba(18, 16, 14, 0.65)');
  endTop.addColorStop(0.5, 'rgba(18, 16, 14, 0.20)');
  endTop.addColorStop(1.0, 'rgba(18, 16, 14, 0.0)');
  g.fillStyle = endTop;
  g.fillRect(0, 0, W, 62);

  const endBot = g.createLinearGradient(0, H, 0, H - 62);
  endBot.addColorStop(0.0, 'rgba(18, 16, 14, 0.65)');
  endBot.addColorStop(0.5, 'rgba(18, 16, 14, 0.20)');
  endBot.addColorStop(1.0, 'rgba(18, 16, 14, 0.0)');
  g.fillStyle = endBot;
  g.fillRect(0, H - 62, W, 62);

  const map = new THREE.CanvasTexture(cCol);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;
  return { map, bumpMap };
}

function buildIndustrialPbrMaps(THREE) {
  const mkTex = (canvas, isColor, repeat = 1) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = 8;
    return t;
  };

  // 1. Satin Molded-ABS Micro-Grain (subtle organic pearl-ivory texture eliminating flat CG plastic look!)
  const absC = document.createElement('canvas');
  absC.width = 256; absC.height = 256;
  const ag = absC.getContext('2d');
  const absImg = ag.createImageData(256, 256);
  for (let i = 0; i < absImg.data.length; i += 4) {
    const px = i >> 2;
    const h = Math.sin(px * 12.9898 + 78.233) * 43758.5453;
    const n = h - Math.floor(h);
    const v = Math.floor(118 + n * 28);
    absImg.data[i] = v; absImg.data[i + 1] = v; absImg.data[i + 2] = v; absImg.data[i + 3] = 255;
  }
  ag.putImageData(absImg, 0, 0);
  const absBump = mkTex(absC, false, 3.2);

  // 2. Anodized Fine Brushed Metal Streaks (aluminum wand & lathe-turned champagne brass!)
  const bmC = document.createElement('canvas');
  bmC.width = 256; bmC.height = 256;
  const bg = bmC.getContext('2d');
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const h1 = Math.sin(y * 91.7 + 13.3) * 43758.5453;
    const n1 = h1 - Math.floor(h1);
    const shade = Math.floor(104 + n1 * 48);
    bg.fillStyle = `rgb(${shade},${shade},${shade})`;
    bg.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 600; i++) {
    const s1 = Math.sin(i * 173.1 + 19.7) * 43758.5453;
    const s2 = Math.sin(i * 311.7 + 41.3) * 43758.5453;
    const x = (s1 - Math.floor(s1)) * 256;
    const y = (s2 - Math.floor(s2)) * 256;
    bg.fillStyle = i % 2 === 0 ? 'rgba(230,230,230,0.16)' : 'rgba(40,40,40,0.16)';
    bg.fillRect(x, y, 48, 1);
  }
  const brushedBump = mkTex(bmC, false, 2.2);

  // 3. Matte Elastomer Rubber Pebble Grain (bumper, wheels, ergonomic soft-touch grip!)
  const rbC = document.createElement('canvas');
  rbC.width = 256; rbC.height = 256;
  const rg = rbC.getContext('2d');
  rg.fillStyle = '#787878';
  rg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const s1 = Math.sin(i * 157.3 + 53.1) * 43758.5453;
    const s2 = Math.sin(i * 283.9 + 97.7) * 43758.5453;
    const x = (s1 - Math.floor(s1)) * 256;
    const y = (s2 - Math.floor(s2)) * 256;
    rg.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.32)' : 'rgba(28,28,28,0.34)';
    rg.beginPath();
    rg.arc(x, y, 1.35, 0, Math.PI * 2);
    rg.fill();
  }
  const rubberBump = mkTex(rbC, false, 3.6);

  // 4. Micro-Perforated Stainless Steel Cyclone Filter Mesh (visibly gleaming inside transparent canister!)
  const pfC = document.createElement('canvas');
  pfC.width = 256; pfC.height = 256;
  const pg = pfC.getContext('2d');
  pg.fillStyle = '#c5ccd4';
  pg.fillRect(0, 0, 256, 256);
  const pfB = document.createElement('canvas');
  pfB.width = 256; pfB.height = 256;
  const pbg = pfB.getContext('2d');
  pbg.fillStyle = '#d8d8d8';
  pbg.fillRect(0, 0, 256, 256);
  const step = 10;
  for (let row = 0; row < 28; row++) {
    const y = row * step;
    const xOff = (row % 2) * (step * 0.5);
    for (let col = 0; col < 28; col++) {
      const x = (col * step + xOff) % 256;
      pg.fillStyle = '#1d2228';
      pg.beginPath(); pg.arc(x, y, 2.6, 0, Math.PI * 2); pg.fill();
      pbg.fillStyle = '#181818';
      pbg.beginPath(); pbg.arc(x, y, 2.8, 0, Math.PI * 2); pbg.fill();
    }
  }
  const steelPerfMap = mkTex(pfC, true, 2.4);
  const steelPerfBump = mkTex(pfB, false, 2.4);

  // 5. Radial Spun-Stainless Steel Deck (concentric lathe grain + subtle anisotropic bowtie sheen!)
  const rsC = document.createElement('canvas');
  rsC.width = 512; rsC.height = 512;
  const rsg = rsC.getContext('2d');
  const rsB = document.createElement('canvas');
  rsB.width = 512; rsB.height = 512;
  const rsbg = rsB.getContext('2d');
  rsg.fillStyle = '#cfd5db';
  rsg.fillRect(0, 0, 512, 512);
  rsbg.fillStyle = '#808080';
  rsbg.fillRect(0, 0, 512, 512);
  // Subtle real anisotropic bowtie light-sweep baked softly across the circular deck
  for (let a = 0; a < 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    const sweep = Math.cos(rad * 2.0 - 0.9) * 0.5 + 0.5;
    const lum = Math.round(188 + sweep * 48);
    rsg.strokeStyle = `rgba(${lum},${lum + 2},${lum + 5},0.32)`;
    rsg.lineWidth = 4;
    rsg.beginPath();
    rsg.moveTo(256, 256);
    rsg.lineTo(256 + Math.cos(rad) * 260, 256 + Math.sin(rad) * 260);
    rsg.stroke();
  }
  // Fine concentric CNC spun lathe micro-grooves
  for (let r = 8; r < 254; r += 1.4) {
    const s = Math.sin(r * 19.3) * 43758.5453;
    const f = s - Math.floor(s);
    const v = Math.round(92 + f * 72);
    rsbg.strokeStyle = `rgb(${v},${v},${v})`;
    rsbg.lineWidth = 0.9;
    rsbg.beginPath();
    rsbg.arc(256, 256, r, 0, Math.PI * 2);
    rsbg.stroke();
    rsg.strokeStyle = f > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(90,98,108,0.08)';
    rsg.lineWidth = 0.9;
    rsg.beginPath();
    rsg.arc(256, 256, r, 0, Math.PI * 2);
    rsg.stroke();
  }
  const radialSteelMap = new THREE.CanvasTexture(rsC);
  radialSteelMap.colorSpace = THREE.SRGBColorSpace;
  radialSteelMap.anisotropy = 8;
  const radialSteelBump = new THREE.CanvasTexture(rsB);
  radialSteelBump.anisotropy = 8;

  // 6. Warm Natural Blonde Oak-Wood Handle Grain (albedo + pore bump!)
  const wdC = document.createElement('canvas');
  wdC.width = 256; wdC.height = 256;
  const wdg = wdC.getContext('2d');
  const wdB = document.createElement('canvas');
  wdB.width = 256; wdB.height = 256;
  const wdbg = wdB.getContext('2d');
  wdg.fillStyle = '#cfab81';
  wdg.fillRect(0, 0, 256, 256);
  wdbg.fillStyle = '#808080';
  wdbg.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 2) {
    const n = Math.sin(x * 0.24) * 0.5 + Math.sin(x * 0.67 + 1.4) * 0.35 + Math.cos(x * 1.42) * 0.15;
    const r = Math.round(196 + n * 24);
    const g = Math.round(158 + n * 22);
    const b = Math.round(114 + n * 18);
    wdg.fillStyle = `rgb(${r},${g},${b})`;
    wdg.fillRect(x, 0, 2, 256);
    const bv = Math.round(128 + n * 38);
    wdbg.fillStyle = `rgb(${bv},${bv},${bv})`;
    wdbg.fillRect(x, 0, 2, 256);
  }
  // Delicate darker oak medullary streaks & warm pores
  for (let i = 0; i < 180; i++) {
    const s1 = Math.sin(i * 91.7 + 12.3) * 43758.5453;
    const s2 = Math.sin(i * 213.1 + 44.9) * 43758.5453;
    const px = (s1 - Math.floor(s1)) * 256;
    const py = (s2 - Math.floor(s2)) * 256;
    const len = 16 + (i % 42);
    wdg.strokeStyle = i % 3 === 0 ? 'rgba(130,90,52,0.22)' : 'rgba(242,218,186,0.16)';
    wdg.lineWidth = 1.1;
    wdg.beginPath();
    wdg.moveTo(px, py);
    wdg.bezierCurveTo(px + 2, py + len * 0.33, px - 2, py + len * 0.66, px + 1, py + len);
    wdg.stroke();
    wdbg.strokeStyle = 'rgba(72,72,72,0.34)';
    wdbg.lineWidth = 1.0;
    wdbg.beginPath();
    wdbg.moveTo(px, py);
    wdbg.lineTo(px, py + len);
    wdbg.stroke();
  }
  const oakWoodMap = mkTex(wdC, true, 1.4);
  const oakWoodBump = mkTex(wdB, false, 1.4);

  // 7. Multi-Filament Nylon Bristle Bundle PBR Maps (vertical hair strands + deep root AO under bumper!)
  // Canvas row y=0 maps to UV v=1.0 (root tucked inside bumper) -> deep shadowed AO; y=256 maps to UV v=0.0 (luminous fibrous tip)
  const mkBristleMaps = (baseRgb, tipRgb, shadowRgb) => {
    const bc = document.createElement('canvas');
    bc.width = 256; bc.height = 256;
    const bg = bc.getContext('2d');
    const bb = document.createElement('canvas');
    bb.width = 256; bb.height = 256;
    const bbg = bb.getContext('2d');

    // Vertical root-to-tip ambient occlusion + subtle warm translucency toward bristle tips
    const vGrad = bg.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0.0, `rgb(${shadowRgb[0]},${shadowRgb[1]},${shadowRgb[2]})`);
    vGrad.addColorStop(0.28, `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`);
    vGrad.addColorStop(0.78, `rgb(${tipRgb[0]},${tipRgb[1]},${tipRgb[2]})`);
    vGrad.addColorStop(1.0, `rgb(${Math.min(255, tipRgb[0] + 10)},${Math.min(255, tipRgb[1] + 9)},${Math.min(255, tipRgb[2] + 7)})`);
    bg.fillStyle = vGrad;
    bg.fillRect(0, 0, 256, 256);

    bbg.fillStyle = '#808080';
    bbg.fillRect(0, 0, 256, 256);

    // 32 Fine individual nylon filaments packed around each sculpted tuft bundle!
    const STRANDS = 32;
    const sw = 256 / STRANDS;
    for (let i = 0; i < STRANDS; i++) {
      const x = i * sw;
      const h = Math.sin(i * 19.7 + 4.2) * 0.5 + 0.5;
      // Dark crevice groove between adjacent micro-filaments
      bg.fillStyle = `rgba(22, 18, 12, ${0.24 + h * 0.16})`;
      bg.fillRect(x, 0, 1.8, 256);
      bbg.fillStyle = 'rgb(34,34,34)';
      bbg.fillRect(x, 0, 2.0, 256);

      // Raised cylindrical nylon hair spine highlight
      bg.fillStyle = `rgba(255, 252, 244, ${0.14 + (1.0 - h) * 0.16})`;
      bg.fillRect(x + sw * 0.34, 24, sw * 0.36, 232);
      bbg.fillStyle = `rgb(${Math.round(188 + h * 46)},${Math.round(188 + h * 46)},${Math.round(188 + h * 46)})`;
      bbg.fillRect(x + sw * 0.28, 0, sw * 0.44, 256);
    }

    // Extra deep root shadow band hugging y=0..68 so bristles emerge organically from the dark bumper shadow
    const aoGrad = bg.createLinearGradient(0, 0, 0, 96);
    aoGrad.addColorStop(0.0, 'rgba(18, 15, 11, 0.56)');
    aoGrad.addColorStop(0.55, 'rgba(18, 15, 11, 0.18)');
    aoGrad.addColorStop(1.0, 'rgba(18, 15, 11, 0.0)');
    bg.fillStyle = aoGrad;
    bg.fillRect(0, 0, 256, 96);

    const map = new THREE.CanvasTexture(bc);
    map.flipY = false;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;

    const bump = new THREE.CanvasTexture(bb);
    bump.flipY = false;
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.ClampToEdgeWrapping;
    bump.anisotropy = 8;

    return { map, bump };
  };

  const creamBristle = mkBristleMaps([222, 212, 186], [244, 236, 214], [118, 108, 92]);
  const tealBristle = mkBristleMaps([38, 110, 106], [62, 146, 138], [18, 52, 50]);

  // 8. Dark Matte-Charcoal Precision Micro-Perforated Rear Air-Intake Mesh (Dyson x MUJI Dryer!)
  const dpC = document.createElement('canvas');
  dpC.width = 256; dpC.height = 256;
  const dpg = dpC.getContext('2d');
  const dpB = document.createElement('canvas');
  dpB.width = 256; dpB.height = 256;
  const dpbg = dpB.getContext('2d');
  dpg.fillStyle = '#363a41';
  dpg.fillRect(0, 0, 256, 256);
  dpbg.fillStyle = '#c8c8c8';
  dpbg.fillRect(0, 0, 256, 256);
  const dpStep = 16;
  for (let y = 0; y < 256; y += dpStep) {
    const offX = ((y / dpStep) % 2) * (dpStep * 0.5);
    for (let x = -dpStep; x < 256 + dpStep; x += dpStep) {
      const cx = x + offX + 4;
      const cy = y + 4;
      // Subtle machined chamfer highlight ring around each air-intake pore
      dpg.fillStyle = '#474c55';
      dpg.beginPath();
      dpg.arc(cx, cy, 4.9, 0, Math.PI * 2);
      dpg.fill();
      // Deep shadowed circular intake hole
      dpg.fillStyle = '#0c0e11';
      dpg.beginPath();
      dpg.arc(cx, cy, 3.8, 0, Math.PI * 2);
      dpg.fill();

      dpbg.fillStyle = '#242424';
      dpbg.beginPath();
      dpbg.arc(cx, cy, 4.3, 0, Math.PI * 2);
      dpbg.fill();
    }
  }
  const dryerPerfMap = mkTex(dpC, true, 1.0);
  const dryerPerfBump = mkTex(dpB, false, 1.0);

  return {
    absBump, brushedBump, rubberBump, steelPerfMap, steelPerfBump,
    radialSteelMap, radialSteelBump, oakWoodMap, oakWoodBump,
    dryerPerfMap, dryerPerfBump,
    bristleCreamMap: creamBristle.map,
    bristleCreamBump: creamBristle.bump,
    bristleTealMap: tealBristle.map,
    bristleTealBump: tealBristle.bump
  };
}

function buildVacuumContactShadowTexture(THREE) {
  // Multi-layered warm-umber grounded contact AO + directional sunlit cast shadow
  // (Essential because our volumetric tufted-wool rug shader doesn't receive shadowMap!)
  const W = 512, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);

  // Helper for soft warm-charcoal radial/elliptical AO blobs (never grey/muddy on warm fur rugs!)
  const drawSoftEllipse = (cx, cy, rx, ry, alpha, blurPx = 18) => {
    g.save();
    g.filter = `blur(${blurPx}px)`;
    g.fillStyle = `rgba(26, 18, 11, ${alpha})`;
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };

  // UV mapping of PlaneGeometry(4.4, 4.4) centered at (0, 0.005, -0.35):
  //   X in [-2.2 .. +2.2] -> cx = (x / 4.4 + 0.5) * 512
  //   Z in [-2.55 .. +1.85] -> cy = ((z + 0.35) / 4.4 + 0.5) * 512
  const toPx = (x, z) => [((x / 4.4) + 0.5) * W, (((z + 0.35) / 4.4) + 0.5) * H];

  // 1. Wide soft sunlit directional cast shadow shifted subtly toward (-X, -Z) away from key light
  const [sx1, sy1] = toPx(-0.18, -0.05);
  drawSoftEllipse(sx1, sy1, 148, 78, 0.24, 24);

  // 2. Soft wand & mini-cyclone airborne shadow streak trailing toward rear-left
  g.save();
  g.filter = 'blur(22px)';
  g.strokeStyle = 'rgba(28, 20, 12, 0.22)';
  g.lineWidth = 42;
  g.lineCap = 'round';
  const [wx0, wy0] = toPx(-0.08, -0.35);
  const [wx1, wy1] = toPx(-0.46, -1.75);
  g.beginPath(); g.moveTo(wx0, wy0); g.lineTo(wx1, wy1); g.stroke();
  g.restore();

  // 3. Tight, deep grounded Contact AO directly hugging the nozzle body footprint & rubber bumper!
  const [hx, hy] = toPx(0.0, 0.08);
  g.save();
  g.filter = 'blur(11px)';
  g.fillStyle = 'rgba(20, 14, 8, 0.58)';
  g.beginPath();
  g.roundRect(hx - 130, hy - 58, 260, 118, 28);
  g.fill();
  g.restore();

  // 4. Crisp deepest crevice line right under front rubber bumper & rear stabilizer wheels!
  const [bx, by] = toPx(0.0, 0.50);
  drawSoftEllipse(bx, by, 124, 14, 0.52, 6);
  for (const side of [-1, 1]) {
    const [rwx, rwy] = toPx(side * 0.48, -0.44);
    drawSoftEllipse(rwx, rwy, 20, 22, 0.62, 6);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWashTools3D(THREE, scene, sharedUniforms = null) {
  const root = new THREE.Group();
  root.visible = false;
  const gltfLoader = new GLTFLoader();
  const toolGlbLoaders = new Map();
  const toolGlbPromises = new Map();
  function ensureToolModelLoaded(toolKey) {
    if (!toolKey || toolGlbPromises.has(toolKey)) return toolGlbPromises.get(toolKey) || Promise.resolve();
    const loaderFn = toolGlbLoaders.get(toolKey);
    if (!loaderFn) return Promise.resolve();
    const p = loaderFn().catch(() => {});
    toolGlbPromises.set(toolKey, p);
    return p;
  }
  const pbrMaps = buildIndustrialPbrMaps(THREE);
  const fallbackSceneTex = new THREE.DataTexture(new Uint8Array([215, 210, 200, 255]), 1, 1, THREE.RGBAFormat);
  fallbackSceneTex.needsUpdate = true;
  const refractSceneUniform = sharedUniforms && sharedUniforms.uSceneTex
    ? sharedUniforms.uSceneTex
    : { value: fallbackSceneTex };
  const refractResUniform = sharedUniforms && sharedUniforms.uResolution
    ? sharedUniforms.uResolution
    : { value: new THREE.Vector2(1024, 768) };
  const hasRefractUniform = { value: (sharedUniforms && sharedUniforms.uSceneTex) ? 1.0 : 0.0 };
  const lightDirUniform = sharedUniforms && sharedUniforms.uLightDir
    ? sharedUniforms.uLightDir
    : { value: new THREE.Vector3(0.6, 0.72, 0.45).normalize() };

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.26, metalness: 0.86 });
  const darkRubberMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.65, metalness: 0.08 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd8a66e, roughness: 0.44, metalness: 0.04 });
  const creamBodyMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.34, metalness: 0.08 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.26, metalness: 0.84 });
  const bristleMat = new THREE.MeshStandardMaterial({ color: 0xf5ecd8, roughness: 0.85, metalness: 0.0 });
  const tealAccentMat = new THREE.MeshStandardMaterial({ color: 0x3b8ea5, roughness: 0.35, metalness: 0.18 });

  const guideRingGeo = new THREE.RingGeometry(0.86, 1.0, 44);
  guideRingGeo.rotateX(-Math.PI / 2);
  const guideMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.36,
    depthWrite: false
  });

  // 0. 🧹 Flagship Hybrid Industrial-CAD Cordless Vacuum (Blender quad-bevel GLB + micro-grain PBR + optical glass + grounded contact AO!)
  const vacuumGroup = new THREE.Group();

  // Multi-layered warm-umber grounded Contact AO + directional cast shadow hugging the wool rug right underneath!
  const vacShadowTex = buildVacuumContactShadowTexture(THREE);
  const vacShadowMat = new THREE.MeshBasicMaterial({
    map: vacShadowTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });
  const vacShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), vacShadowMat);
  vacShadowPlane.rotation.x = -Math.PI / 2;
  vacShadowPlane.position.set(0, 0.004, -0.35);
  vacShadowPlane.renderOrder = 1;
  vacuumGroup.add(vacShadowPlane);

  // Real molded optical polycarbonate curved window dome with crisp clearcoat studio window reflections!
  const clearHoodMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf4fc,
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 0.95,
    envMapIntensity: 2.2,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const charcoalTrimMat = new THREE.MeshStandardMaterial({
    color: 0x32373f,
    roughness: 0.42,
    metalness: 0.22
  });
  const satinPearlMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd3,
    roughness: 0.32,
    metalness: 0.06
  });

  // Procedural feathered fan-shaped LED dust-reveal floor beam (zero hard rectangular edges!)
  const ledBeamCanvas = document.createElement('canvas');
  ledBeamCanvas.width = 128;
  ledBeamCanvas.height = 128;
  const lg = ledBeamCanvas.getContext('2d');
  lg.clearRect(0, 0, 128, 128);
  const beamGrad = lg.createRadialGradient(64, 10, 4, 64, 34, 118);
  beamGrad.addColorStop(0.0, 'rgba(135, 255, 198, 0.65)');
  beamGrad.addColorStop(0.32, 'rgba(135, 255, 198, 0.30)');
  beamGrad.addColorStop(0.68, 'rgba(135, 255, 198, 0.08)');
  beamGrad.addColorStop(1.0, 'rgba(135, 255, 198, 0.0)');
  lg.save();
  lg.beginPath();
  lg.moveTo(26, 2);
  lg.lineTo(102, 2);
  lg.lineTo(126, 124);
  lg.lineTo(2, 124);
  lg.closePath();
  lg.clip();
  lg.fillStyle = beamGrad;
  lg.fillRect(0, 0, 128, 128);
  lg.restore();
  const ledBeamTex = new THREE.CanvasTexture(ledBeamCanvas);
  ledBeamTex.colorSpace = THREE.SRGBColorSpace;

  const ledFloorMat = new THREE.MeshBasicMaterial({
    map: ledBeamTex,
    color: 0xaaffd6,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  // Shared scaled rig holding both the sculpted CAD .glb body AND the precision-fitted live spinning plush roller + optical glass dome!
  const vacHeroRig = new THREE.Group();
  vacHeroRig.scale.setScalar(1.0);
  vacuumGroup.add(vacHeroRig);

  // Brief lightweight fallback while vacuum_body.glb downloads (<80ms)
  const vacFallback = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.34, 1.0), satinPearlMat);
  vacFallback.position.set(0, 0.17, 0);
  vacHeroRig.add(vacFallback);

  // Hyper-tactile 512px plush microfiber spiral roller mounted dead-center inside the CAD hollow roller bay (0, 0.21, 0.26)!
  const rollerTex = buildRollerBrushTextures(THREE);
  const rollerMat = new THREE.MeshStandardMaterial({
    map: rollerTex.map,
    bumpMap: rollerTex.bumpMap,
    bumpScale: 0.048,
    roughness: 0.94,
    metalness: 0.0
  });
  const vacRoller = new THREE.Group();
  vacRoller.position.set(0, 0.21, 0.26);
  const rollerDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.140, 0.140, 1.56, 40), rollerMat);
  rollerDrum.rotation.z = Math.PI / 2;
  rollerDrum.castShadow = true;
  vacRoller.add(rollerDrum);
  // Brushed brass drive end-caps anchoring roller cleanly into CAD drive sockets
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.04, 20), brassMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(side * 0.78, 0, 0);
    vacRoller.add(cap);
  }
  vacHeroRig.add(vacRoller);

  // Real glossy molded polycarbonate curved window arching smoothly over the spinning roller bay!
  const hoodGeo = new THREE.CylinderGeometry(0.176, 0.176, 1.62, 40, 1, true, 0, Math.PI);
  hoodGeo.rotateZ(Math.PI / 2);
  const vWindow = new THREE.Mesh(hoodGeo, clearHoodMat);
  vWindow.position.set(0, 0.205, 0.255);
  vWindow.renderOrder = 3;
  vacHeroRig.add(vWindow);

  // Live Swirling Cyclone Dust & Micro-Debris Vortex visibly spinning INSIDE the transparent glass canister!
  // Exact 1:1 CAD coords matching WandRig (0, 0.24, -0.42, rotX=-0.62) -> MiniCyclone (0, 1.44, 0.29)
  const cycloneFxRig = new THREE.Group();
  cycloneFxRig.position.set(0, 0.24, -0.42);
  cycloneFxRig.rotation.x = -0.62;
  const cycloneChamber = new THREE.Group();
  cycloneChamber.position.set(0, 1.44, 0.29);
  cycloneFxRig.add(cycloneChamber);

  const CYC_COUNT = 56;
  const cycGeo = new THREE.IcosahedronGeometry(0.015, 0);
  const cycMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
  const cycMesh = new THREE.InstancedMesh(cycGeo, cycMat, CYC_COUNT);
  cycMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const cycMotes = [];
  const cycCol = new THREE.Color();
  const cycPal = [0xc29356, 0x8b6239, 0x5c442d, 0xdfd3be, 0xa87c4b, 0x6f553c];
  for (let i = 0; i < CYC_COUNT; i++) {
    const angle = (i / CYC_COUNT) * Math.PI * 2 + (i % 7) * 0.4;
    const rad = 0.134 + ((i * 37) % 100) / 100 * 0.036;
    const restY = -0.225 + ((i * 19) % 100) / 100 * 0.045;
    const orbitY = -0.20 + ((i * 53) % 100) / 100 * 0.36;
    cycMotes.push({
      angle,
      rad,
      y: restY,
      restY,
      orbitY,
      spd: 0.78 + ((i * 29) % 100) / 100 * 0.65,
      sx: 0.55 + ((i * 13) % 100) / 100 * 0.95,
      sy: 0.35 + ((i * 41) % 100) / 100 * 0.65,
      sz: 0.55 + ((i * 61) % 100) / 100 * 0.85,
      activeThreshold: i / CYC_COUNT
    });
    cycCol.setHex(cycPal[i % cycPal.length]);
    cycMesh.setColorAt(i, cycCol);
  }
  if (cycMesh.instanceColor) cycMesh.instanceColor.needsUpdate = true;
  cycloneChamber.add(cycMesh);

  // Accumulating soft dusty fill ring resting cleanly at the bottom of the glass dust chamber
  const dustPileGeo = new THREE.CylinderGeometry(0.172, 0.174, 0.14, 28, 1, false);
  const dustPileMat = new THREE.MeshStandardMaterial({
    color: 0x7b6750,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72
  });
  const cycloneDustPile = new THREE.Mesh(dustPileGeo, dustPileMat);
  cycloneDustPile.position.set(0, -0.23, 0);
  cycloneDustPile.scale.set(1, 0.01, 1);
  cycloneDustPile.visible = false;
  cycloneChamber.add(cycloneDustPile);
  vacHeroRig.add(cycloneFxRig);

  // Photorealistic physical material upgrade map keyed by Blender material name!
  const upgradedVacMats = {
    PearlIvory: new THREE.MeshPhysicalMaterial({
      color: 0xe3dbcd,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.42,
      clearcoatRoughness: 0.22,
      bumpMap: pbrMaps.absBump,
      bumpScale: 0.0045,
      roughnessMap: pbrMaps.absBump,
      envMapIntensity: 1.15
    }),
    PearlIvoryAccent: new THREE.MeshPhysicalMaterial({
      color: 0xd5cbb9,
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.24,
      clearcoatRoughness: 0.28,
      bumpMap: pbrMaps.absBump,
      bumpScale: 0.0055,
      envMapIntensity: 1.1
    }),
    BrushedAluminum: new THREE.MeshPhysicalMaterial({
      color: 0xcbd1d7,
      roughness: 0.30,
      metalness: 0.88,
      clearcoat: 0.15,
      clearcoatRoughness: 0.22,
      bumpMap: pbrMaps.brushedBump,
      bumpScale: 0.006,
      roughnessMap: pbrMaps.brushedBump,
      envMapIntensity: 1.55
    }),
    ChampagneBrass: new THREE.MeshPhysicalMaterial({
      color: 0xd4b277,
      roughness: 0.26,
      metalness: 0.86,
      clearcoat: 0.26,
      clearcoatRoughness: 0.18,
      bumpMap: pbrMaps.brushedBump,
      bumpScale: 0.005,
      roughnessMap: pbrMaps.brushedBump,
      envMapIntensity: 1.65
    }),
    CharcoalRubber: new THREE.MeshStandardMaterial({
      color: 0x2a2e34,
      roughness: 0.74,
      metalness: 0.04,
      bumpMap: pbrMaps.rubberBump,
      bumpScale: 0.009,
      roughnessMap: pbrMaps.rubberBump,
      envMapIntensity: 0.9
    }),
    DarkCavity: new THREE.MeshStandardMaterial({
      color: 0x171a1f,
      roughness: 0.68,
      metalness: 0.10,
      envMapIntensity: 0.55
    }),
    CycloneSteelMesh: new THREE.MeshStandardMaterial({
      map: pbrMaps.steelPerfMap,
      bumpMap: pbrMaps.steelPerfBump,
      bumpScale: 0.012,
      roughness: 0.32,
      metalness: 0.84,
      envMapIntensity: 1.45
    }),
    SmokedClearGlass: new THREE.MeshPhysicalMaterial({
      color: 0xdce7f0,
      roughness: 0.05,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 0.95,
      envMapIntensity: 2.1,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide
    }),
    SageTealAccent: new THREE.MeshPhysicalMaterial({
      color: 0x2c7e8c,
      roughness: 0.28,
      metalness: 0.18,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.25
    }),
    FoamSageNozzle: new THREE.MeshPhysicalMaterial({
      color: 0x6f948f,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.34,
      clearcoatRoughness: 0.24,
      bumpMap: pbrMaps.absBump,
      bumpScale: 0.0045,
      roughnessMap: pbrMaps.absBump,
      envMapIntensity: 1.15
    }),
    FrostedSightGlass: new THREE.MeshPhysicalMaterial({
      color: 0xd2cdc3,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      envMapIntensity: 1.15
    }),
    SoapLiquidFill: new THREE.MeshPhysicalMaterial({
      color: 0xb7b2a6,
      roughness: 0.30,
      metalness: 0.0,
      clearcoat: 0.35,
      transparent: true,
      opacity: 0.78,
      envMapIntensity: 1.0
    }),
    RadialBrushedSteel: new THREE.MeshPhysicalMaterial({
      map: pbrMaps.radialSteelMap,
      bumpMap: pbrMaps.radialSteelBump,
      bumpScale: 0.0085,
      roughnessMap: pbrMaps.radialSteelBump,
      roughness: 0.28,
      metalness: 0.88,
      clearcoat: 0.20,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.75
    }),
    BristleCreamNylon: new THREE.MeshPhysicalMaterial({
      map: pbrMaps.bristleCreamMap,
      bumpMap: pbrMaps.bristleCreamBump,
      bumpScale: 0.016,
      roughness: 0.68,
      metalness: 0.0,
      sheen: 0.52,
      sheenRoughness: 0.48,
      sheenColor: new THREE.Color(0xfff8ea),
      envMapIntensity: 0.92
    }),
    BristleTealNylon: new THREE.MeshPhysicalMaterial({
      map: pbrMaps.bristleTealMap,
      bumpMap: pbrMaps.bristleTealBump,
      bumpScale: 0.015,
      roughness: 0.62,
      metalness: 0.03,
      sheen: 0.46,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0x88dfd4),
      envMapIntensity: 1.0
    }),
    OakWoodGrip: new THREE.MeshPhysicalMaterial({
      map: pbrMaps.oakWoodMap,
      bumpMap: pbrMaps.oakWoodBump,
      bumpScale: 0.007,
      roughnessMap: pbrMaps.oakWoodBump,
      roughness: 0.50,
      metalness: 0.0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.36,
      envMapIntensity: 1.05
    }),
    ScrubStatusLed: new THREE.MeshStandardMaterial({
      color: 0x2fd8c4,
      emissive: 0x1ee3cc,
      emissiveIntensity: 0.18,
      roughness: 0.22,
      metalness: 0.05
    }),
    DryerCopperCore: new THREE.MeshPhysicalMaterial({
      color: 0xbd7349,
      roughness: 0.24,
      metalness: 0.90,
      clearcoat: 0.24,
      clearcoatRoughness: 0.18,
      bumpMap: pbrMaps.brushedBump,
      bumpScale: 0.005,
      roughnessMap: pbrMaps.brushedBump,
      envMapIntensity: 1.65
    }),
    DryerHeaterGlow: new THREE.MeshStandardMaterial({
      color: 0x5c2e16,
      emissive: 0xff7b1a,
      emissiveIntensity: 0.16,
      roughness: 0.36,
      metalness: 0.22
    }),
    DryerIntakeMesh: new THREE.MeshStandardMaterial({
      map: pbrMaps.dryerPerfMap,
      bumpMap: pbrMaps.dryerPerfBump,
      bumpScale: 0.015,
      roughness: 0.44,
      metalness: 0.38,
      envMapIntensity: 1.15
    }),
    DryerStatusLed: new THREE.MeshStandardMaterial({
      color: 0xffcb80,
      emissive: 0xff9a26,
      emissiveIntensity: 0.32,
      roughness: 0.20,
      metalness: 0.05
    })
  };

  // Load flagship Blender 4.0 hard-surface CAD GLB (exact 1:1 Three.js coords + world-scale UVs!)
  gltfLoader.load(
    './models/vacuum_body.glb?v=4',
    gltf => {
      const model = gltf.scene;
      model.name = 'vacuumGlbModel';
      model.traverse(obj => {
        if (obj.isMesh) {
          const mName = obj.material ? obj.material.name : '';
          const upgraded = upgradedVacMats[mName];
          if (upgraded) {
            obj.material = upgraded;
          }
          const isGlass = Boolean(obj.material && obj.material.transparent);
          obj.castShadow = !isGlass;
          obj.receiveShadow = !isGlass;
          if (isGlass) {
            obj.renderOrder = 3;
          }
        }
      });
      vacHeroRig.add(model);
      vacFallback.visible = false;
    },
    undefined,
    err => {
      console.warn('vacuum_body.glb load failed, using fallback:', err);
    }
  );

  // Soft feathered optical green LED dust-reveal floor fan emerging from the front rubber bumper lip!
  const ledBeamGeo = new THREE.PlaneGeometry(2.45, 1.20);
  ledBeamGeo.rotateX(-Math.PI / 2);
  const ledBeam = new THREE.Mesh(ledBeamGeo, ledFloorMat);
  ledBeam.position.set(0, 0.012, 1.14);
  vacuumGroup.add(ledBeam);
  root.add(vacuumGroup);

  // =========================================================
  // 1. 🫧 Flagship Blender 4.0.2 Pressurized Foam Cannon Sprayer (foam_cannon.glb)
  // =========================================================
  const foamGroup = new THREE.Group();
  const fGuide = new THREE.Mesh(guideRingGeo, guideMat);
  fGuide.position.y = 0.008;
  fGuide.scale.set(0.80, 1.0, 0.76);
  foamGroup.add(fGuide);

  // Soft grounded handheld shadow projected directly onto the carpet beneath the tilted foam bottle
  const foamShadowCvs = document.createElement('canvas');
  foamShadowCvs.width = 128;
  foamShadowCvs.height = 128;
  const fsCtx = foamShadowCvs.getContext('2d');
  const fsGrad = fsCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  fsGrad.addColorStop(0.0, 'rgba(34, 26, 20, 0.36)');
  fsGrad.addColorStop(0.55, 'rgba(34, 26, 20, 0.16)');
  fsGrad.addColorStop(1.0, 'rgba(34, 26, 20, 0.0)');
  fsCtx.fillStyle = fsGrad;
  fsCtx.fillRect(0, 0, 128, 128);
  const foamShadowTex = new THREE.CanvasTexture(foamShadowCvs);
  const foamShadowMat = new THREE.MeshBasicMaterial({
    map: foamShadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const foamShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.95), foamShadowMat);
  foamShadowPlane.rotation.x = -Math.PI / 2;
  foamShadowPlane.position.set(0, 0.010, -1.92);
  foamGroup.add(foamShadowPlane);

  // Larger, heroic Handheld Aiming Rig: bottle sits cleanly above foam, duckbill nozzle aims dead-center at (0, 0.02, 0)!
  const FOAM_RIG_BASE_Y = 0.36;
  const FOAM_RIG_BASE_Z = -2.410;
  const FOAM_RIG_PITCH = 0.66; // ~37.8 deg sleek ergonomic downward spray angle
  const foamHeroRig = new THREE.Group();
  foamHeroRig.position.set(0, FOAM_RIG_BASE_Y, FOAM_RIG_BASE_Z);
  foamHeroRig.rotation.x = FOAM_RIG_PITCH;
  foamHeroRig.scale.setScalar(1.02);
  foamGroup.add(foamHeroRig);

  // Lightweight fallback while foam_cannon.glb downloads (<60ms)
  const foamFallback = new THREE.Group();
  const fbCan = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.90, 24), upgradedVacMats.PearlIvory);
  fbCan.position.set(0, 0.45, 0);
  foamFallback.add(fbCan);
  const fbNoz = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.30, 18), upgradedVacMats.FoamSageNozzle);
  fbNoz.position.set(0, 1.18, 0.44);
  fbNoz.rotation.x = -Math.PI / 2;
  foamFallback.add(fbNoz);
  foamHeroRig.add(foamFallback);

  let foamTriggerNode = null;
  let foamPlungerNode = null;
  let foamPlungerBaseZ = -1.34;
  let foamTriggerPull = 0;
  let foamPlungerPrime = 0;

  toolGlbLoaders.set('foam', () => new Promise(resolve => {
    gltfLoader.load(
      './models/foam_cannon.glb?v=2',
      gltf => {
        const model = gltf.scene;
        model.name = 'foamCannonGlbModel';
        model.traverse(obj => {
          if (obj.name === 'FoamTrigger') foamTriggerNode = obj;
          if (obj.name === 'FoamPlunger') {
            foamPlungerNode = obj;
            foamPlungerBaseZ = obj.position.z;
          }
          if (obj.isMesh) {
            const mName = obj.material ? obj.material.name : '';
            const upgraded = upgradedVacMats[mName];
            if (upgraded) obj.material = upgraded;
            const isTrans = Boolean(obj.material && obj.material.transparent);
            obj.castShadow = !isTrans;
            obj.receiveShadow = !isTrans;
            if (isTrans) obj.renderOrder = 4;
          }
        });
        foamHeroRig.add(model);
        foamFallback.visible = false;
        resolve();
      },
      undefined,
      err => {
        console.warn('foam_cannon.glb load failed, using fallback:', err);
        resolve();
      }
    );
  }));

  // Organic Billowing Aerated Foam Atomization Mist (ZERO straight lines or flat X-cards!)
  const foamJetCvs = document.createElement('canvas');
  foamJetCvs.width = 256;
  foamJetCvs.height = 256;
  const fjCtx = foamJetCvs.getContext('2d');
  fjCtx.clearRect(0, 0, 256, 256);
  // Soft frothy cloud puffs painted with radial gradients (wrapping seamlessly along Y for smooth billowing motion!)
  for (let i = 0; i < 220; i++) {
    const cx = Math.random() * 256;
    const cy = Math.random() * 256;
    const rad = 14 + Math.random() * 26;
    const a = 0.08 + Math.random() * 0.16;
    for (const dy of [-256, 0, 256]) {
      for (const dx of [-256, 0, 256]) {
        const px = cx + dx;
        const py = cy + dy;
        if (px + rad < 0 || px - rad > 256 || py + rad < 0 || py - rad > 256) continue;
        const g = fjCtx.createRadialGradient(px, py, rad * 0.08, px, py, rad);
        g.addColorStop(0.0, `rgba(255,255,255,${a})`);
        g.addColorStop(0.55, `rgba(248,252,255,${a * 0.55})`);
        g.addColorStop(1.0, 'rgba(245,250,255,0.0)');
        fjCtx.fillStyle = g;
        fjCtx.beginPath();
        fjCtx.arc(px, py, rad, 0, Math.PI * 2);
        fjCtx.fill();
      }
    }
  }
  const foamFanTex = new THREE.CanvasTexture(foamJetCvs);
  foamFanTex.wrapS = THREE.RepeatWrapping;
  foamFanTex.wrapT = THREE.RepeatWrapping;
  foamFanTex.repeat.set(1.6, 1.3);

  // Smooth elliptical open-ended atomization cone (soft feathered ends via alphaMap, ZERO hard flat plane edges!)
  const coneMaskCvs = document.createElement('canvas');
  coneMaskCvs.width = 32;
  coneMaskCvs.height = 128;
  const cmCtx = coneMaskCvs.getContext('2d');
  const cmGrad = cmCtx.createLinearGradient(0, 0, 0, 128);
  cmGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  cmGrad.addColorStop(0.14, 'rgba(255,255,255,0.92)');
  cmGrad.addColorStop(0.74, 'rgba(255,255,255,0.68)');
  cmGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  cmCtx.fillStyle = cmGrad;
  cmCtx.fillRect(0, 0, 32, 128);
  const coneMaskTex = new THREE.CanvasTexture(coneMaskCvs);

  const foamConeMat = new THREE.MeshBasicMaterial({
    map: foamFanTex,
    alphaMap: coneMaskTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const fanLen = 1.52;
  const foamMistConeGeo = new THREE.CylinderGeometry(0.10, 0.54, fanLen, 28, 1, true);
  // Squash Z slightly into a crisp duckbill wide-fan plume matching the tighter carpet spray footprint!
  foamMistConeGeo.scale(1.08, 1.0, 0.52);
  const foamMistMesh = new THREE.Mesh(foamMistConeGeo, foamConeMat);
  foamMistMesh.position.set(0, 0.486, -0.600);
  foamMistMesh.rotation.x = -(Math.PI / 2 - FOAM_RIG_PITCH);
  foamGroup.add(foamMistMesh);

  // 300 Soft Feathered Billowing Aerosol Snow-Foam Plume Sprites + Fine Mist Droplets (ZERO solid ping-pong balls, ZERO straight lines!)
  const FOAM_STREAM_COUNT = 300;
  const puffSpriteCvs = document.createElement('canvas');
  puffSpriteCvs.width = 128;
  puffSpriteCvs.height = 128;
  const psCtx = puffSpriteCvs.getContext('2d');
  psCtx.clearRect(0, 0, 128, 128);
  // Multi-lobe ultra-soft feathered aerosol cloud sprite (no circular hard edge!)
  const lobes = [
    [64, 64, 52, 0.34],
    [48, 56, 36, 0.24],
    [78, 58, 34, 0.22],
    [58, 76, 36, 0.22],
    [72, 46, 30, 0.18]
  ];
  for (const [lx, ly, lr, la] of lobes) {
    const g = psCtx.createRadialGradient(lx, ly, lr * 0.05, lx, ly, lr);
    g.addColorStop(0.0, `rgba(255,255,255,${la})`);
    g.addColorStop(0.45, `rgba(248,252,255,${la * 0.52})`);
    g.addColorStop(1.0, 'rgba(245,250,255,0.0)');
    psCtx.fillStyle = g;
    psCtx.beginPath();
    psCtx.arc(lx, ly, lr, 0, Math.PI * 2);
    psCtx.fill();
  }
  const puffSpriteTex = new THREE.CanvasTexture(puffSpriteCvs);

  const fStreamPos = new Float32Array(FOAM_STREAM_COUNT * 3);
  const fStreamSize = new Float32Array(FOAM_STREAM_COUNT);
  const fStreamAlpha = new Float32Array(FOAM_STREAM_COUNT);
  const foamStreamGeo = new THREE.BufferGeometry();
  foamStreamGeo.setAttribute('position', new THREE.BufferAttribute(fStreamPos, 3));
  foamStreamGeo.setAttribute('aSize', new THREE.BufferAttribute(fStreamSize, 1));
  foamStreamGeo.setAttribute('aAlpha', new THREE.BufferAttribute(fStreamAlpha, 1));

  const foamStreamMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: puffSpriteTex },
      uOpacity: { value: 0.0 },
      uScale: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      uniform float uScale;
      varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((aSize * uScale * 420.0) / max(-mvPos.z, 0.2), 2.0, 140.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        float a = t.a * vAlpha * uOpacity;
        if (a < 0.008) discard;
        gl_FragColor = vec4(t.rgb, a);
      }
    `,
    transparent: true,
    depthWrite: false
  });
  const foamStreamMesh = new THREE.Points(foamStreamGeo, foamStreamMat);
  foamStreamMesh.frustumCulled = false;
  foamStreamMesh.visible = false;
  foamStreamMesh.renderOrder = 5;

  const foamDrops = [];
  for (let i = 0; i < FOAM_STREAM_COUNT; i++) {
    const isFineMist = i >= 220;
    foamDrops.push({
      t: Math.random(),
      spd: isFineMist ? (2.8 + Math.random() * 1.8) : (2.2 + Math.random() * 1.3),
      fanX: (Math.random() - 0.5) * (isFineMist ? 1.95 : 1.55),
      fanY: (Math.random() - 0.5) * (isFineMist ? 0.58 : 0.36),
      swirlPh: Math.random() * Math.PI * 2,
      swirlAmp: isFineMist ? (0.05 + Math.random() * 0.08) : (0.025 + Math.random() * 0.05),
      baseSize: isFineMist ? (0.045 + Math.random() * 0.055) : (0.16 + Math.random() * 0.22),
      alphaScale: isFineMist ? (0.45 + Math.random() * 0.35) : (0.65 + Math.random() * 0.35)
    });
  }
  foamGroup.add(foamStreamMesh);
  let foamStreamFade = 0;

  // Abundant aerated impact splash cloud right where the high-flow foam fan lands on the rug!
  const foamSplashCvs = document.createElement('canvas');
  foamSplashCvs.width = 128;
  foamSplashCvs.height = 128;
  const fspCtx = foamSplashCvs.getContext('2d');
  const fspGrad = fspCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
  fspGrad.addColorStop(0.0, 'rgba(255,255,255,0.72)');
  fspGrad.addColorStop(0.55, 'rgba(250,253,255,0.36)');
  fspGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  fspCtx.fillStyle = fspGrad;
  fspCtx.fillRect(0, 0, 128, 128);
  const foamSplashMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(foamSplashCvs),
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  const foamSplashMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.90, 1.15), foamSplashMat);
  foamSplashMesh.rotation.x = -Math.PI / 2;
  foamSplashMesh.position.set(0, 0.024, 0.0);
  foamGroup.add(foamSplashMesh);
  root.add(foamGroup);

  // =========================================================
  // 2. 🌀 Flagship Blender 4.0.2 Electric Rotary Carpet Scrubber (rotary_scrubber.glb)
  // =========================================================
  const scrubGroup = new THREE.Group();
  const sGuide = new THREE.Mesh(guideRingGeo, guideMat);
  sGuide.position.y = 0.008;
  scrubGroup.add(sGuide);

  // Grounded soft warm-umber contact AO shadow directly under the spinning rotary bristle deck!
  const scrubShadowCvs = document.createElement('canvas');
  scrubShadowCvs.width = 128;
  scrubShadowCvs.height = 128;
  const ssCtx = scrubShadowCvs.getContext('2d');
  const ssGrad = ssCtx.createRadialGradient(64, 64, 24, 64, 64, 60);
  ssGrad.addColorStop(0.0, 'rgba(26, 20, 14, 0.44)');
  ssGrad.addColorStop(0.68, 'rgba(26, 20, 14, 0.24)');
  ssGrad.addColorStop(1.0, 'rgba(26, 20, 14, 0.0)');
  ssCtx.fillStyle = ssGrad;
  ssCtx.fillRect(0, 0, 128, 128);
  const scrubShadowMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(scrubShadowCvs),
    transparent: true,
    opacity: 0.76,
    depthWrite: false
  });
  const scrubShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 2.55), scrubShadowMat);
  scrubShadowPlane.rotation.x = -Math.PI / 2;
  scrubShadowPlane.position.set(0, 0.009, -0.04);
  scrubGroup.add(scrubShadowPlane);

  const scrubHeroRig = new THREE.Group();
  scrubHeroRig.scale.setScalar(1.06);
  scrubGroup.add(scrubHeroRig);

  // Brief lightweight fallback while rotary_scrubber.glb downloads (<60ms)
  const spinDisc = new THREE.Group();
  const fbPad = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.14, 24), upgradedVacMats.BristleCreamNylon);
  fbPad.position.y = 0.07;
  spinDisc.add(fbPad);
  const fbDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.88, 0.14, 24), upgradedVacMats.RadialBrushedSteel);
  fbDeck.position.y = 0.24;
  spinDisc.add(fbDeck);
  scrubHeroRig.add(spinDisc);

  let scrubberSpinNode = null;

  toolGlbLoaders.set('scrub', () => new Promise(resolve => {
    gltfLoader.load(
      './models/rotary_scrubber.glb?v=2',
      gltf => {
        const model = gltf.scene;
        model.name = 'rotaryScrubberGlbModel';
        model.traverse(obj => {
          if (obj.name === 'ScrubberSpinHead') scrubberSpinNode = obj;
          if (obj.isMesh) {
            const mName = obj.material ? obj.material.name : '';
            const upgraded = upgradedVacMats[mName];
            if (upgraded) obj.material = upgraded;
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        scrubHeroRig.add(model);
        spinDisc.visible = false;
        resolve();
      },
      undefined,
      err => {
        console.warn('rotary_scrubber.glb load failed, using fallback:', err);
        resolve();
      }
    );
  }));
  root.add(scrubGroup);

  // 3. 🪒 Flagship Blender 4.0.2 Heavy Aluminum & Blonde Oak Carpet Squeegee (squeegee.glb) + Live 3D Water Bow-Wave!
  const squeegeeGroup = new THREE.Group();

  // Soft grounded contact shadow along the heavy 2.6-unit EPDM rubber blade
  const sqShadowMat = new THREE.MeshBasicMaterial({
    map: foamShadowTex,
    transparent: true,
    opacity: 0.68,
    depthWrite: false
  });
  const sqShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.92, 0.82), sqShadowMat);
  sqShadowPlane.rotation.x = -Math.PI / 2;
  sqShadowPlane.position.set(0, 0.008, -0.08);
  squeegeeGroup.add(sqShadowPlane);

  const squeegeeRig = new THREE.Group();
  squeegeeGroup.add(squeegeeRig);

  // Lightweight fallback while squeegee.glb loads (<40ms)
  const sqFallback = new THREE.Group();
  const fbBlade = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.16, 0.065), upgradedVacMats.CharcoalRubber);
  fbBlade.position.set(0, 0.08, 0);
  sqFallback.add(fbBlade);
  const fbBar = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.16, 0.14), upgradedVacMats.BrushedAluminum);
  fbBar.position.set(0, 0.24, 0);
  sqFallback.add(fbBar);
  squeegeeRig.add(sqFallback);

  let squeegeeHandleNode = null;
  let squeegeeHandleBaseX = -0.54;
  let squeegeePressSmooth = 0;

  toolGlbLoaders.set('squeegee', () => new Promise(resolve => {
    gltfLoader.load(
      './models/squeegee.glb?v=1',
      gltf => {
        const model = gltf.scene;
        model.name = 'squeegeeGlbModel';
        model.traverse(obj => {
          if (obj.name === 'SqueegeeHandlePivot') {
            squeegeeHandleNode = obj;
            squeegeeHandleBaseX = obj.rotation.x;
          }
          if (obj.isMesh) {
            const mName = obj.material ? obj.material.name : '';
            const upgraded = upgradedVacMats[mName];
            if (upgraded) obj.material = upgraded;
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        squeegeeRig.add(model);
        sqFallback.visible = false;
        resolve();
      },
      undefined,
      err => {
        console.warn('squeegee.glb load failed, using fallback:', err);
        resolve();
      }
    );
  }));

  // Live 3D Optical Translucent Water Bow-Wave riding right in front (+Z) of the rubber blade when squeezing water or foam!
  const sqWaveGroup = new THREE.Group();
  sqWaveGroup.visible = false;

  // Sculpted asymmetric curling hydraulic water-roll geometry along blade width (-1.28..+1.28)
  const waveCrestGeo = new THREE.CylinderGeometry(0.095, 0.125, 2.54, 24, 32);
  waveCrestGeo.rotateZ(Math.PI / 2);
  {
    const pos = waveCrestGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = Math.abs(x) / 1.27;
      // Smooth hydro-taper toward ends with natural rolling wave swell across center
      const taper = Math.max(0.18, 1.0 - Math.pow(nx, 3.2) * 0.78);
      const swell = 1.0 + 0.12 * Math.sin(x * 6.8) + 0.06 * Math.cos(x * 15.2);
      // Forward hydraulic curl: upper crest leans gently forward (+Z), bottom hugs the carpet flat
      const yCurled = y < 0 ? y * 0.58 : y * 1.18;
      const zCurl = z * (0.95 + 0.16 * Math.cos(x * 8.4)) + Math.max(0, y) * 0.52;
      pos.setY(i, yCurled * swell * taper);
      pos.setZ(i, zCurl * taper);
    }
    waveCrestGeo.computeVertexNormals();
  }

  const sqWaveMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uDirty: { value: 0 },
      uSceneTex: refractSceneUniform,
      uResolution: refractResUniform,
      uHasRefract: hasRefractUniform
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vLocalX;
      varying float vLocalY;

      void main() {
        vUv = uv;
        vLocalX = position.x;
        vLocalY = position.y;
        vec3 p = position;
        float endFade = 1.0 - smoothstep(0.95, 1.27, abs(p.x));
        float churn = sin(p.x * 11.5 + uTime * 8.5) * 0.011
                    + cos(p.x * 19.0 - uTime * 11.2 + p.z * 14.0) * 0.007;
        p.y += churn * uEnergy * endFade;
        p.z += cos(p.x * 9.0 + uTime * 6.8) * 0.009 * uEnergy * endFade;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      uniform float uDirty;
      uniform sampler2D uSceneTex;
      uniform vec2 uResolution;
      uniform float uHasRefract;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vLocalX;
      varying float vLocalY;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float endMask = 1.0 - smoothstep(0.96, 1.27, abs(vLocalX));
        if (endMask < 0.01 || uEnergy < 0.01) discard;

        // Rolling liquid surface micro-ripples tumbling over the curling wave barrel
        float n1 = vNoise(vec2(vLocalX * 9.5, vUv.x * 14.0 - uTime * 4.4));
        float n2 = vNoise(vec2(vLocalX * 22.0 + 3.1, vUv.x * 26.0 - uTime * 6.4));
        vec3 N = normalize(vNormalW + vec3((n1 - 0.5) * 0.42, (n2 - 0.5) * 0.28, (n1 - n2) * 0.36));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(0.45, 0.84, 0.32));
        vec3 H = normalize(L + V);

        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.025 + 0.975 * pow(1.0 - ndv, 4.2);
        float specSharp = pow(max(dot(N, H), 0.0), 220.0);
        float specBroad = pow(max(dot(N, H), 0.0), 42.0);

        // True Screen-Space Optical Refraction through the curling liquid wave!
        vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
        vec2 refrUv = clamp(screenUv + N.xz * 0.045, vec2(0.002), vec2(0.998));
        vec3 bgRefract = texture2D(uSceneTex, refrUv).rgb;
        vec3 fallbackCol = mix(vec3(0.48, 0.72, 0.82), vec3(0.50, 0.41, 0.32), clamp(uDirty, 0.0, 1.0));

        // Beer-Lambert optical tinting over the refracted carpet behind the curling wave!
        vec3 dirtyT = exp(-uDirty * 1.45 * vec3(1.25, 1.65, 2.35));
        vec3 dirtyScatter = vec3(0.32, 0.25, 0.18);
        vec3 liquidBody = bgRefract * mix(vec3(0.92, 0.96, 0.99), dirtyT, clamp(uDirty, 0.0, 1.0))
                        + dirtyScatter * (1.0 - dirtyT) * 0.72;
        vec3 bodyCol = mix(fallbackCol, liquidBody, uHasRefract);

        vec3 skyEnv = mix(vec3(0.72, 0.84, 0.94), vec3(1.0, 0.99, 0.96), clamp(N.y * 0.65 + 0.35, 0.0, 1.0));

        // Aerated white frothy micro-foam lace curling along top crest of the rolling wave!
        float crestBand = smoothstep(0.005, 0.085, vLocalY);
        float frothLace = smoothstep(0.34, 0.78, n1 * 0.58 + n2 * 0.42) * crestBand;

        vec3 col = mix(bodyCol, skyEnv, clamp(fresnel * 0.62, 0.02, 0.55));
        col += vec3(1.0, 0.99, 0.96) * (specSharp * 3.1 + specBroad * 0.46);
        col = mix(col, vec3(0.96, 0.98, 1.0), frothLace * (0.68 - uDirty * 0.16));

        float alpha = endMask * clamp(uEnergy * 1.25, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false
  });
  const sqWaveCrest = new THREE.Mesh(waveCrestGeo, sqWaveMat);
  sqWaveCrest.position.set(0, 0.055, 0.15);
  sqWaveCrest.renderOrder = 4;
  sqWaveGroup.add(sqWaveCrest);

  // Live Animated Glistening Leading Water Surge Apron rushing out ahead of the rolling bow-wave!
  const sqApronMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uDirty: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      uniform float uDirty;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        // vUv.y = 1 near blade -> 0 leading front edge (PlaneGeometry rotated -PI/2 X has +Z at v=0)
        float along = 1.0 - vUv.y; // 0 right at blade -> 1 far forward surge tip
        float xNorm = (vUv.x - 0.5) * 2.0; // -1..1 across blade width
        float sideFade = 1.0 - smoothstep(0.68, 1.0, abs(xNorm));
        // Natural curved scalloped leading water tongue surging faster in the middle
        float tongueLen = 0.86 - abs(xNorm) * 0.24 + (vNoise(vec2(vUv.x * 8.0, uTime * 2.2)) - 0.5) * 0.14;
        float frontFade = 1.0 - smoothstep(tongueLen * 0.45, tongueLen, along);
        float backFade = smoothstep(0.0, 0.12, along);
        float mask = sideFade * frontFade * backFade;
        if (mask < 0.01 || uEnergy < 0.01) discard;

        // Animated rushing forward water streaks & sparkling leading meniscus lip
        float streak1 = vNoise(vec2(vUv.x * 26.0, along * 7.5 - uTime * 5.8));
        float streak2 = vNoise(vec2(vUv.x * 42.0 + 4.1, along * 12.0 - uTime * 8.2));
        float glints = smoothstep(0.62, 0.90, streak1 * 0.6 + streak2 * 0.4);
        float leadingLip = smoothstep(tongueLen * 0.55, tongueLen * 0.86, along) * frontFade;

        vec3 cleanCol = vec3(0.84, 0.96, 1.0);
        vec3 dirtyCol = vec3(0.62, 0.53, 0.42);
        vec3 col = mix(cleanCol, dirtyCol, clamp(uDirty * 0.78, 0.0, 1.0));
        col = mix(col, vec3(0.99, 1.0, 1.0), clamp(glints * 0.72 + leadingLip * 0.55, 0.0, 1.0));

        float alpha = mask * (0.28 + uDirty * 0.24 + glints * 0.34 + leadingLip * 0.25) * clamp(uEnergy * 1.1, 0.0, 0.82);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false
  });
  const sqApronGeo = new THREE.PlaneGeometry(2.66, 0.90);
  sqApronGeo.rotateX(-Math.PI / 2);
  const sqApron = new THREE.Mesh(sqApronGeo, sqApronMat);
  sqApron.position.set(0, 0.016, 0.50);
  sqApron.renderOrder = 3;
  sqWaveGroup.add(sqApron);
  squeegeeGroup.add(sqWaveGroup);
  root.add(squeegeeGroup);

  // 4. 🚿 Flagship Blender 4.0.2 High-Pressure Washer Gun (pressure_gun.glb) + Aerodynamic Water Fan!
  const rinseGroup = new THREE.Group();

  // Soft grounded handheld shadow projected onto the carpet beneath the tilted pressure gun
  const gunShadowMat = new THREE.MeshBasicMaterial({
    map: foamShadowTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  const gunShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.85), gunShadowMat);
  gunShadowPlane.rotation.x = -Math.PI / 2;
  gunShadowPlane.position.set(0, 0.010, -0.88);
  rinseGroup.add(gunShadowPlane);

  // Heroic Handheld Aiming Rig: origin (0,0,0) of pressure_gun.glb IS the brass flat-fan nozzle orifice slit!
  // Positioned at (0, 0.44, -0.34) pitched down-forward at +0.78 rad (~45 deg ergonomic grip!) aiming into (0, 0.014, +0.091)!
  const GUN_RIG_BASE_Y = 0.44;
  const GUN_RIG_BASE_Z = -0.34;
  const GUN_RIG_BASE_PITCH = 0.78;
  const gunRig = new THREE.Group();
  gunRig.position.set(0, GUN_RIG_BASE_Y, GUN_RIG_BASE_Z);
  gunRig.rotation.x = GUN_RIG_BASE_PITCH;
  gunRig.scale.setScalar(1.28);
  rinseGroup.add(gunRig);

  // Lightweight fallback while pressure_gun.glb loads (<50ms)
  const gunFallback = new THREE.Group();
  const fbLance = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.56, 16), upgradedVacMats.BrushedAluminum);
  fbLance.rotation.x = Math.PI / 2;
  fbLance.position.set(0, 0, -0.32);
  gunFallback.add(fbLance);
  const fbGunBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.62), upgradedVacMats.PearlIvory);
  fbGunBody.position.set(0, 0.02, -1.06);
  gunFallback.add(fbGunBody);
  gunRig.add(gunFallback);

  let pressureTriggerNode = null;
  let pressureTriggerPull = 0;

  toolGlbLoaders.set('rinse', () => new Promise(resolve => {
    gltfLoader.load(
      './models/pressure_gun.glb?v=2',
      gltf => {
        const model = gltf.scene;
        model.name = 'pressureGunGlbModel';
        model.traverse(obj => {
          if (obj.name === 'PressureTrigger') pressureTriggerNode = obj;
          if (obj.isMesh) {
            const mName = obj.material ? obj.material.name : '';
            const upgraded = upgradedVacMats[mName];
            if (upgraded) obj.material = upgraded;
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        gunRig.add(model);
        gunFallback.visible = false;
        resolve();
      },
      undefined,
      err => {
        console.warn('pressure_gun.glb load failed, using fallback:', err);
        resolve();
      }
    );
  }));

  // Animated Aerodynamic Refracting High-Pressure Water Fan Sheet:
  // Coherent smooth glassy water film near the brass orifice -> aerodynamic shear atomization into
  // ultra-fine feathered radial spray filaments & delicate mist toward the carpet (no rigid triangle cutoff!)
  const jetFanMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uSceneTex: refractSceneUniform,
      uResolution: refractResUniform,
      uHasRefract: hasRefractUniform
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform sampler2D uSceneTex;
      uniform vec2 uResolution;
      uniform float uHasRefract;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        if (uOpacity < 0.01) discard;
        // t = 0 at brass nozzle orifice (vUv.y = 1) -> t = 1 at carpet impact line (vUv.y = 0)
        float t = 1.0 - vUv.y;
        float halfW = mix(0.026, 0.495, pow(t, 0.88));
        float rayCoord = (vUv.x - 0.5) / max(0.028, halfW);
        float absRay = abs(rayCoord);

        // Aerodynamic breakup progression: coherent liquid film near nozzle -> fine atomized radial mist downstream
        float atomize = smoothstep(0.16, 0.68, t);
        float edgeJitter = (vNoise(vec2(rayCoord * 16.0, t * 7.0 - uTime * 28.0)) - 0.5) * 0.14 * atomize;
        float fanMask = 1.0 - smoothstep(mix(0.84, 0.52, atomize), 1.02 + edgeJitter, absRay);
        if (fanMask < 0.01) discard;

        // Multi-scale high-frequency radial water filaments & atomized micro-spray texture
        float sCoarse = vNoise(vec2(rayCoord * 24.0, t * 5.0 - uTime * 30.0));
        float sMed    = vNoise(vec2(rayCoord * 62.0 + 3.1, t * 11.0 - uTime * 44.0));
        float sFine   = vNoise(vec2(rayCoord * 135.0 - 2.3, t * 22.0 - uTime * 62.0));
        float microSpray = vNoise(vec2(rayCoord * 190.0 + 7.4, t * 34.0 - uTime * 74.0));

        float filaments = smoothstep(0.28, 0.86, sCoarse * 0.34 + sMed * 0.38 + sFine * 0.28);
        float fineMist = smoothstep(0.22, 0.84, sMed * 0.42 + sFine * 0.36 + microSpray * 0.22);

        // Live Screen-Space Refraction through the thin pressurized liquid sheet!
        vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
        float refrScale = mix(0.018, 0.009, atomize);
        vec2 jetRefr = vec2((sCoarse - 0.5) * refrScale + rayCoord * 0.005, (sMed - 0.5) * refrScale);
        vec3 bgRefr = texture2D(uSceneTex, clamp(screenUv + jetRefr, vec2(0.002), vec2(0.998))).rgb;

        // Coherent glassy film edge right out of the nozzle (like real high-pressure flat-fan nozzles!)
        float coherentFilm = (1.0 - atomize);
        float filmRim = smoothstep(0.68, 0.94, absRay) * coherentFilm;
        float coreSheen = (1.0 - smoothstep(0.0, 0.36, t)) * (1.0 - smoothstep(0.0, 0.72, absRay));
        float sparkle = pow(max(0.0, sFine * microSpray), 2.8) * (0.65 + atomize * 1.15);

        // Transparent refracted glass-water look (never an opaque white sheet!)
        vec3 coolFilm = bgRefr * mix(0.97, 0.84, filmRim * 0.65) + vec3(0.04, 0.07, 0.10) * filmRim;
        vec3 sprayLight = mix(vec3(0.88, 0.94, 0.98), vec3(1.0, 1.0, 1.0), clamp(coreSheen * 0.65 + filaments * 0.55, 0.0, 1.0));
        float sprayMix = clamp(
          coherentFilm * (0.14 + coreSheen * 0.36 + filmRim * 0.32) +
          atomize * (0.12 + filaments * 0.32 + fineMist * 0.24),
          0.0,
          0.74
        );
        vec3 refractedFan = mix(coolFilm, sprayLight, sprayMix);
        refractedFan += vec3(1.0, 0.99, 0.97) * sparkle * 0.62;

        vec3 col = mix(sprayLight, refractedFan, uHasRefract);
        float topFade = smoothstep(0.0, 0.03, t);
        float botFade = 1.0 - smoothstep(0.90, 1.0, t) * 0.28;
        float alpha = fanMask * topFade * botFade * (
          coherentFilm * (0.58 + filmRim * 0.28 + coreSheen * 0.22) +
          atomize * (0.28 + filaments * 0.36 + fineMist * 0.24)
        ) * uOpacity;

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.86));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  // Anchored 1:1 from brass nozzle orifice (0, 0.44, -0.34) down to carpet impact line (0, 0.014, +0.091)
  const jetFanGeo = new THREE.PlaneGeometry(2.22, 0.62);
  const jetFan = new THREE.Mesh(jetFanGeo, jetFanMat);
  jetFan.position.set(0, 0.227, -0.125);
  jetFan.rotation.x = -0.79;
  jetFan.renderOrder = 4;
  rinseGroup.add(jetFan);

  // Second gently angled cross-sheet giving subtle volumetric depth from side & low camera angles
  const jetFanB = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 0.62), jetFanMat);
  jetFanB.position.set(0, 0.227, -0.118);
  jetFanB.rotation.x = -0.72;
  jetFanB.renderOrder = 4;
  rinseGroup.add(jetFanB);

  // Subtle High-Frequency Aerated Impact Contact Line right where the water fan strikes the carpet!
  const impactMistMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        if (uOpacity < 0.01) discard;
        vec2 p = (vUv - 0.5) * 2.0;
        float dist = length(vec2(p.x, p.y * 1.4));
        float env = 1.0 - smoothstep(0.25, 1.0, dist);
        if (env < 0.01) discard;

        float n1 = vNoise(vec2(vUv.x * 46.0, vUv.y * 16.0 - uTime * 22.0));
        float n2 = vNoise(vec2(vUv.x * 92.0 + 4.3, vUv.y * 30.0 + uTime * 28.0));
        float spray = smoothstep(0.40, 0.90, n1 * 0.48 + n2 * 0.52);
        float sparkle = pow(max(0.0, n1 * n2), 2.5) * 1.5;
        float coreLine = exp(-p.y * p.y * 22.0) * (1.0 - smoothstep(0.74, 1.0, abs(p.x)));

        vec3 col = mix(vec3(0.90, 0.96, 1.0), vec3(1.0, 1.0, 1.0), clamp(coreLine * 0.8 + spray * 0.5 + sparkle, 0.0, 1.0));
        float alpha = (env * spray * 0.24 + coreLine * (0.42 + spray * 0.22) + env * sparkle * 0.24) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.68));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false
  });
  const impactMistGeo = new THREE.PlaneGeometry(2.26, 0.44);
  impactMistGeo.rotateX(-Math.PI / 2);
  const impactMist = new THREE.Mesh(impactMistGeo, impactMistMat);
  impactMist.position.set(0, 0.018, 0.06);
  impactMist.renderOrder = 4;
  rinseGroup.add(impactMist);

  // =========================================================
  // Procedural 4x4 Analytical Metaball Liquid-Splash Normal + Mask Atlas (512x512, 16 organic splash shapes!)
  // - Replaces uniform smooth round "pearls" with true Rayleigh-Plateau water breakup clusters:
  //   * Tiles 0..7 : Tearing splash crowns, curved liquid fingers & irregular satellite micro-drops
  //   * Tiles 8..11: Pinched wobbling liquid ligaments + tiny trailing droplets
  //   * Tiles 12..15: Ultra-fine directional atomized radial spray wisps
  // - Stores analytical liquid surface normal (RG), thickness (B), and sharp anti-aliased meniscus mask (A)
  // =========================================================
  function buildWaterSplashAtlas() {
    const ATLAS = 512;
    const GRID = 4;
    const TILE = ATLAS / GRID; // 128px per organic splash tile
    const data = new Uint8Array(ATLAS * ATLAS * 4);

    let seed = 133791;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let ty = 0; ty < GRID; ty++) {
      for (let tx = 0; tx < GRID; tx++) {
        const idxTile = ty * GRID + tx;
        const blobs = []; // { x, y, r2, sx, sy } in normalized tile coords [-1, 1]

        if (idxTile < 8) {
          // Archetype 1: Curved tearing splash crown finger + pinched neck + wildly varied satellite drops!
          const curveDir = (idxTile % 2 === 0 ? 1 : -1) * (0.25 + rand() * 0.35);
          const baseTilt = (rand() - 0.5) * 0.35;
          const nSpine = 7 + (idxTile % 3);
          for (let k = 0; k < nSpine; k++) {
            const u = k / (nSpine - 1);
            const px = baseTilt * (1.0 - u) + curveDir * u * u + (rand() - 0.5) * 0.08;
            const py = -0.68 + u * 1.18 + (rand() - 0.5) * 0.05;
            // Taper unevenly along the splash finger so it forms realistic pinched necks & bumpy crests!
            const pinch = 0.72 + 0.34 * Math.sin(u * Math.PI * 2.4 + idxTile);
            const r = (0.145 * (1.0 - u * 0.62) + 0.032) * pinch;
            blobs.push({ x: px, y: py, r2: r * r, sx: 1.0, sy: 1.0 });
          }
          // Side tearing wisp / fork branch
          const forkSign = -Math.sign(curveDir || 1);
          const nFork = 3 + (idxTile % 2);
          for (let k = 0; k < nFork; k++) {
            const u = k / nFork;
            const r = 0.072 * (1.0 - u * 0.52);
            blobs.push({
              x: baseTilt + forkSign * (0.14 + u * 0.34) + (rand() - 0.5) * 0.06,
              y: -0.45 + u * 0.55 + (rand() - 0.5) * 0.06,
              r2: r * r,
              sx: 1.0,
              sy: 1.0
            });
          }
          // 6-9 irregular tiny satellite droplets pinched off around the crown tips
          const nSat = 6 + (idxTile % 4);
          for (let k = 0; k < nSat; k++) {
            const ang = rand() * Math.PI * 2;
            const dist = 0.28 + rand() * 0.50;
            const r = 0.018 + Math.pow(rand(), 2.2) * 0.048;
            blobs.push({
              x: Math.max(-0.82, Math.min(0.82, curveDir * 0.5 + Math.cos(ang) * dist)),
              y: Math.max(-0.82, Math.min(0.82, 0.10 + Math.sin(ang) * dist)),
              r2: r * r,
              sx: 0.85 + rand() * 0.45,
              sy: 0.75 + rand() * 0.50
            });
          }
        } else if (idxTile < 12) {
          // Archetype 2: Irregular wobbling liquid ligament + 3-5 asymmetric trailing satellite micro-drops
          const nCore = 4;
          for (let k = 0; k < nCore; k++) {
            const u = k / (nCore - 1);
            const r = (0.105 - u * 0.042) * (0.85 + rand() * 0.30);
            blobs.push({
              x: (rand() - 0.5) * 0.16,
              y: 0.36 - u * 0.62 + (rand() - 0.5) * 0.08,
              r2: r * r,
              sx: 0.90 + rand() * 0.35,
              sy: 0.70 + rand() * 0.35
            });
          }
          const nSat = 5 + (idxTile % 3);
          for (let k = 0; k < nSat; k++) {
            const r = 0.015 + Math.pow(rand(), 2.0) * 0.038;
            blobs.push({
              x: (rand() - 0.5) * 1.15,
              y: (rand() - 0.5) * 1.40,
              r2: r * r,
              sx: 0.95 + rand() * 0.45,
              sy: 0.65 + rand() * 0.40
            });
          }
        } else {
          // Archetype 3: Fine directional atomized radial spray wisps (image_2.png micro-spray texture!)
          const nMicro = 18;
          for (let k = 0; k < nMicro; k++) {
            const r = 0.014 + Math.pow(rand(), 1.9) * 0.024;
            blobs.push({
              x: (rand() - 0.5) * 1.35,
              y: (rand() - 0.5) * 1.48,
              r2: r * r,
              sx: 1.55, // subtly elongated along vertical velocity axis
              sy: 0.52
            });
          }
        }

        // Rasterize analytical metaball scalar field F(x,y) & exact analytical gradient (gx, gy)
        for (let py = 0; py < TILE; py++) {
          const v = (py + 0.5) / TILE * 2.0 - 1.0; // -1..+1
          const rowOff = ((ty * TILE + py) * ATLAS + tx * TILE) * 4;
          // Soft margin fade near tile border so no splash ever clips a hard square edge
          const edgeV = Math.max(0, 1.0 - Math.max(0, Math.abs(v) - 0.80) / 0.20);

          for (let px = 0; px < TILE; px++) {
            const u = (px + 0.5) / TILE * 2.0 - 1.0;
            const edgeU = Math.max(0, 1.0 - Math.max(0, Math.abs(u) - 0.80) / 0.20);
            const borderEnv = edgeU * edgeV;

            let F = 0.0;
            let gx = 0.0;
            let gy = 0.0;
            if (borderEnv > 0.001) {
              for (let b = 0; b < blobs.length; b++) {
                const bl = blobs[b];
                const dx = (u - bl.x) * bl.sx;
                const dy = (v - bl.y) * bl.sy;
                const d2 = dx * dx + dy * dy + 0.00022;
                const contrib = bl.r2 / d2;
                F += contrib;
                const gMag = -2.0 * contrib / d2;
                gx += gMag * dx * bl.sx;
                gy += gMag * dy * bl.sy;
              }
              F *= borderEnv;
            }

            // Sharp anti-aliased liquid meniscus boundary at iso-surface F = 1.0
            const mask = Math.max(0, Math.min(1, (F - 0.86) / 0.28));
            const smoothMask = mask * mask * (3.0 - 2.0 * mask);

            // Analytical 3D liquid dome normal: steep around curved meniscus (F ~ 1.0), gently rippled inside!
            let nx = 0.0;
            let ny = 0.0;
            if (smoothMask > 0.004) {
              const gLen = Math.hypot(gx, gy) + 1e-5;
              const edgeSlope = Math.min(0.95, 1.0 / (0.85 + Math.max(0, F - 0.95) * 0.85));
              // Internal capillary glass ripples inside thicker splash sheets
              const ripX = Math.sin(u * 26.0 + v * 17.0 + idxTile) * 0.14;
              const ripY = Math.cos(u * 19.0 - v * 29.0 + idxTile * 1.7) * 0.14;
              nx = Math.max(-0.96, Math.min(0.96, (-gx / gLen) * edgeSlope + ripX * (1.0 - edgeSlope * 0.6)));
              ny = Math.max(-0.96, Math.min(0.96, (-gy / gLen) * edgeSlope + ripY * (1.0 - edgeSlope * 0.6)));
            }
            const thick = Math.max(0, Math.min(1, (F - 0.92) / 1.9));

            const o = rowOff + px * 4;
            data[o]     = Math.round((nx * 0.5 + 0.5) * 255);
            data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
            data[o + 2] = Math.round(thick * 255);
            data[o + 3] = Math.round(smoothMask * 255);
          }
        }
      }
    }

    const tex = new THREE.DataTexture(data, ATLAS, ATLAS, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const splashAtlasTex = buildWaterSplashAtlas();

  // =========================================================
  // World-Space Organic Metaball Liquid-Splash System (180 Instanced Refracting Splash Clusters!)
  // - Uses our 16-tile analytical metaball liquid atlas: irregular tearing splash crowns,
  //   pinched liquid filaments, asymmetric satellite micro-drops, and fine radial spray wisps.
  // - 100% transparent refracted interiors + razor-crisp cool-blue TIR glass outlines + white mirror glints!
  // - Clumped low-altitude burst emission right over the wet carpet (ZERO uniform pearl clouds!)
  // =========================================================
  const MAX_WATER_DROPS = 180;
  const wDropPos = new Float32Array(MAX_WATER_DROPS * 3);
  const wDropVel = new Float32Array(MAX_WATER_DROPS * 3);
  const wDropMeta = new Float32Array(MAX_WATER_DROPS * 4); // [halfSize, alpha, tileIdx(0..15), flipSign*tilt]
  const wDropLife = new Float32Array(MAX_WATER_DROPS);
  const wDropMaxLife = new Float32Array(MAX_WATER_DROPS);
  const wDropDrag = new Float32Array(MAX_WATER_DROPS);
  const wDropGrav = new Float32Array(MAX_WATER_DROPS);
  const wDropFloorY = new Float32Array(MAX_WATER_DROPS);
  const wDropBaseRad = new Float32Array(MAX_WATER_DROPS);
  const wDropBaseAlpha = new Float32Array(MAX_WATER_DROPS);
  for (let i = 0; i < MAX_WATER_DROPS; i++) {
    wDropLife[i] = 1.0;
    wDropMaxLife[i] = 0.0;
    wDropPos[i * 3 + 1] = -99.0;
    wDropMeta[i * 4 + 1] = 0.0;
  }

  const baseQuad = new THREE.PlaneGeometry(2.0, 2.0);
  const wDropGeo = new THREE.InstancedBufferGeometry();
  wDropGeo.index = baseQuad.index;
  wDropGeo.attributes.position = baseQuad.attributes.position;
  wDropGeo.instanceCount = MAX_WATER_DROPS;

  const wDropPosAttr = new THREE.InstancedBufferAttribute(wDropPos, 3);
  const wDropVelAttr = new THREE.InstancedBufferAttribute(wDropVel, 3);
  const wDropMetaAttr = new THREE.InstancedBufferAttribute(wDropMeta, 4);
  wDropPosAttr.setUsage(THREE.DynamicDrawUsage);
  wDropVelAttr.setUsage(THREE.DynamicDrawUsage);
  wDropMetaAttr.setUsage(THREE.DynamicDrawUsage);
  wDropGeo.setAttribute('aDropPos', wDropPosAttr);
  wDropGeo.setAttribute('aDropVel', wDropVelAttr);
  wDropGeo.setAttribute('aDropMeta', wDropMetaAttr);

  const waterDropletsMat = new THREE.ShaderMaterial({
    uniforms: {
      uSplashAtlas: { value: splashAtlasTex },
      uSceneTex: refractSceneUniform,
      uResolution: refractResUniform,
      uHasRefract: hasRefractUniform,
      uLightDir: lightDirUniform
    },
    vertexShader: /* glsl */ `
      attribute vec3 aDropPos;
      attribute vec3 aDropVel;
      attribute vec4 aDropMeta;

      uniform vec3 uLightDir;

      varying vec2 vTileUv;
      varying float vAlpha;
      varying float vIsSpray;
      varying vec2 vAxisY;
      varying vec2 vLight2D;
      varying float vFlipX;

      void main() {
        float rad = aDropMeta.x;
        float alpha = aDropMeta.y;
        if (alpha < 0.005 || rad <= 0.0001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          vTileUv = vec2(0.0);
          vAlpha = 0.0;
          vIsSpray = 0.0;
          vAxisY = vec2(0.0, 1.0);
          vLight2D = vec2(-0.5, 0.8);
          vFlipX = 1.0;
          return;
        }

        vec4 mvCenter = viewMatrix * vec4(aDropPos, 1.0);
        vec3 velView = mat3(viewMatrix) * aDropVel;
        vec2 vel2D = velView.xy;
        float speed2D = length(vel2D);
        vec2 baseY = speed2D > 0.05 ? (vel2D / speed2D) : vec2(0.0, 1.0);

        // Apply slight organic tilt encoded in aDropMeta.w (sign = horizontal flip for 32+ unique shapes!)
        float flipX = aDropMeta.w < 0.0 ? -1.0 : 1.0;
        float tilt = abs(aDropMeta.w) - 1.0;
        float ct = cos(tilt);
        float st = sin(tilt);
        vec2 axisY = normalize(vec2(baseY.x * ct - baseY.y * st, baseY.x * st + baseY.y * ct));
        vec2 axisX = vec2(axisY.y, -axisY.x);

        float tileIdx = floor(aDropMeta.z + 0.5);
        float isSpray = step(11.5, tileIdx);
        // Gentle velocity elongation so metaball splash crowns stay sculptural (no rubbery distortion!)
        float stretch = mix(1.0 + clamp(speed2D * 0.22, 0.0, 0.42), 1.0 + clamp(speed2D * 0.45, 0.0, 0.85), isSpray);

        vec2 localPos = position.xy;
        vec2 viewOffset = axisX * (localPos.x * rad) + axisY * (localPos.y * rad * stretch);

        vec4 mvPos = mvCenter;
        mvPos.xy += viewOffset;
        gl_Position = projectionMatrix * mvPos;

        // Map localPos [-1, 1] into the selected 4x4 metaball atlas tile with 2px safety inset
        float col = mod(tileIdx, 4.0);
        float row = floor(tileIdx * 0.25);
        vec2 u01 = vec2(localPos.x * flipX * 0.5 + 0.5, localPos.y * 0.5 + 0.5);
        vec2 insetUv = clamp(u01, vec2(0.02), vec2(0.98));
        vTileUv = (vec2(col, row) + insetUv) * 0.25;

        vec3 lView = normalize(mat3(viewMatrix) * normalize(uLightDir));
        vLight2D = normalize(lView.xy + vec2(0.0001, 0.0001));
        vAlpha = alpha;
        vIsSpray = isSpray;
        vAxisY = axisY;
        vFlipX = flipX;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSplashAtlas;
      uniform sampler2D uSceneTex;
      uniform vec2 uResolution;
      uniform float uHasRefract;

      varying vec2 vTileUv;
      varying float vAlpha;
      varying float vIsSpray;
      varying vec2 vAxisY;
      varying vec2 vLight2D;
      varying float vFlipX;

      void main() {
        if (vAlpha < 0.005) discard;
        vec4 tap = texture2D(uSplashAtlas, vTileUv);
        float mask = smoothstep(0.18, 0.62, tap.a);
        if (mask < 0.01) discard;

        // Analytical 3D metaball liquid surface normal rotated into screen space
        vec2 nLoc = (tap.rg * 2.0 - 1.0);
        nLoc.x *= vFlipX;
        float nz = sqrt(max(0.04, 1.0 - min(0.96, dot(nLoc, nLoc))));
        vec2 axisY = normalize(vAxisY);
        vec2 axisX = vec2(axisY.y, -axisY.x);
        vec2 nScreen = axisX * nLoc.x + axisY * nLoc.y;
        vec3 N = normalize(vec3(nScreen, nz));

        // Live Screen-Space Refraction warped by exact organic liquid curvature!
        vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
        vec2 refrOffset = nScreen * mix(0.020, 0.010, vIsSpray);
        vec3 bgCol = texture2D(uSceneTex, clamp(screenUv - refrOffset, vec2(0.002), vec2(0.998))).rgb;

        // Grazing Fresnel & razor-crisp cool steel-blue TIR meniscus edge (exact clear-water look from image.png!)
        float grazing = 1.0 - max(0.0, N.z);
        float rimEdge = smoothstep(0.24, 0.80, grazing);
        float fresnel = pow(grazing, 2.2);

        vec3 L = normalize(vec3(vLight2D * 0.72, 0.69));
        vec3 V = vec3(0.0, 0.0, 1.0);
        vec3 H = normalize(L + V);
        // Knife-sharp mirror specular crescents on curved liquid ridges
        float specTight = pow(max(0.0, dot(N, H)), 44.0) * 3.6;
        float specMid   = pow(max(0.0, dot(N, H)), 12.0) * 0.55;
        // Opposing internal caustic refraction glint
        vec3 Lopp = normalize(vec3(-vLight2D * 0.66, 0.75));
        float specCaustic = pow(max(0.0, dot(N, normalize(Lopp + V))), 18.0) * 1.35;

        // 100% CLEAR GLASS INTERIOR (zero milky white pearl fill!):
        // Inside = refracted carpet; curved outlines = crisp cool-blue TIR rim + dazzling white glints!
        vec3 darkMeniscus = bgCol * vec3(0.28, 0.36, 0.48) + vec3(0.02, 0.05, 0.11);
        vec3 clearLiquid = mix(bgCol * 1.02, darkMeniscus, rimEdge * mix(0.88, 0.54, vIsSpray));
        vec3 skyTint = vec3(0.92, 0.97, 1.0);
        clearLiquid = mix(clearLiquid, skyTint, clamp(fresnel * 0.55 + vIsSpray * 0.24, 0.0, 0.72));
        clearLiquid += vec3(1.0, 0.99, 0.97) * (specTight + specMid + specCaustic);

        vec3 fallbackCol = mix(vec3(0.66, 0.80, 0.92), vec3(1.0, 1.0, 1.0), clamp(fresnel * 0.75 + specTight + specCaustic, 0.0, 1.0));
        vec3 col = mix(fallbackCol, clearLiquid, uHasRefract);

        // Keep refracted interior ultra-clean; outline & speculars read crisply against any carpet or oak tone!
        float edgeVis = clamp(rimEdge * 0.92 + fresnel * 0.52 + specTight * 0.95 + specCaustic * 0.78, 0.0, 0.98);
        float opticalAlpha = mix(edgeVis * 0.88, clamp(0.20 + edgeVis * 0.84, 0.0, 0.96), uHasRefract);
        float a = mask * opticalAlpha * vAlpha * mix(1.0, 0.74, vIsSpray);
        if (a < 0.01) discard;

        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false
  });
  const waterDropletsMesh = new THREE.Mesh(wDropGeo, waterDropletsMat);
  waterDropletsMesh.frustumCulled = false;
  waterDropletsMesh.renderOrder = 6;
  waterDropletsMesh.visible = false;
  scene.add(waterDropletsMesh);

  let wDropCursor = 0;
  let wDropAliveAny = false;
  let rinseDropEmitAcc = 0;
  let rinseBurstClock = 0;
  let hasPrevRinsePos = false;
  const prevRinseWorldPos = new THREE.Vector3();
  const tmpDropOrigin = new THREE.Vector3();
  const tmpDropVelLocal = new THREE.Vector3();
  const tmpDropDirMat = new THREE.Matrix3();

  function emitWaterDroplet(x, y, z, vx, vy, vz, halfSize, maxLife, tileIdx = 0, drag = 2.6, gravity = 5.2, floorY = 0.016, alphaScale = 0.90) {
    const i = wDropCursor;
    wDropCursor = (wDropCursor + 1) % MAX_WATER_DROPS;
    wDropPos[i * 3] = x;
    wDropPos[i * 3 + 1] = y;
    wDropPos[i * 3 + 2] = z;
    wDropVel[i * 3] = vx;
    wDropVel[i * 3 + 1] = vy;
    wDropVel[i * 3 + 2] = vz;
    wDropBaseRad[i] = halfSize;
    wDropBaseAlpha[i] = alphaScale;
    wDropMeta[i * 4] = halfSize * 0.55;
    wDropMeta[i * 4 + 1] = 0.0;
    wDropMeta[i * 4 + 2] = tileIdx;
    // Encode horizontal mirror flip in sign & small organic tilt in magnitude offset (+1.0)
    const flip = Math.random() < 0.5 ? -1.0 : 1.0;
    const tilt = (Math.random() - 0.5) * 0.65;
    wDropMeta[i * 4 + 3] = flip * (1.0 + tilt);
    wDropLife[i] = 0.0;
    wDropMaxLife[i] = maxLife;
    wDropDrag[i] = drag;
    wDropGrav[i] = gravity;
    wDropFloorY[i] = floorY;
    wDropAliveAny = true;
    waterDropletsMesh.visible = true;
  }

  function emitRinseImpactSpray(dt) {
    root.updateMatrixWorld(true);
    const curWPos = root.position;
    let sweepVx = 0;
    let sweepVz = 0;
    if (hasPrevRinsePos && dt > 0.0005) {
      sweepVx = Math.max(-2.4, Math.min(2.4, (curWPos.x - prevRinseWorldPos.x) / dt));
      sweepVz = Math.max(-2.4, Math.min(2.4, (curWPos.z - prevRinseWorldPos.z) / dt));
    }
    prevRinseWorldPos.copy(curWPos);
    hasPrevRinsePos = true;

    const scale = Math.max(0.18, root.scale.x || 0.42);
    tmpDropDirMat.setFromMatrix4(rinseGroup.matrixWorld);
    const invS = 1.0 / scale;
    const floorY = Math.max(0.012, curWPos.y - 0.028);

    // Intermittent rhythmic clumping along 2 wandering impact hotspots (prevents uniform artificial curtains!)
    rinseBurstClock += dt;
    const hotA = Math.sin(rinseBurstClock * 11.3) * 0.82;
    const hotB = Math.cos(rinseBurstClock * 17.7 + 1.4) * 0.88;

    rinseDropEmitAcc += Math.min(0.05, dt) * 180.0;
    const count = Math.min(10, Math.floor(rinseDropEmitAcc));
    rinseDropEmitAcc -= count;

    for (let k = 0; k < count; k++) {
      const rRoll = Math.random();
      // Cluster emissions around active wandering splash hotspots with occasional outer breakaway
      const baseHot = Math.random() < 0.5 ? hotA : hotB;
      const xLine = Math.max(-1.05, Math.min(1.05, baseHot + (Math.random() - 0.5) * 0.54));

      if (rRoll < 0.46) {
        // Archetype 1 (Tiles 0..7): Low tearing liquid splash crowns erupting right off the wet impact line!
        tmpDropOrigin.set(xLine, 0.020 + Math.random() * 0.022, 0.04 + Math.random() * 0.06);
        tmpDropOrigin.applyMatrix4(rinseGroup.matrixWorld);

        const spreadX = xLine * (0.48 + Math.random() * 0.62) + (Math.random() - 0.5) * 0.44;
        const speedY = 0.52 + Math.random() * 0.68;
        const speedZ = 0.55 + Math.random() * 1.10;
        tmpDropVelLocal.set(spreadX, speedY, speedZ).applyMatrix3(tmpDropDirMat).multiplyScalar(invS);

        const tileIdx = Math.floor(Math.random() * 8);
        const halfSize = 0.058 + Math.random() * 0.052;
        emitWaterDroplet(
          tmpDropOrigin.x,
          tmpDropOrigin.y,
          tmpDropOrigin.z,
          tmpDropVelLocal.x + sweepVx * 0.28,
          Math.max(0.34, tmpDropVelLocal.y),
          tmpDropVelLocal.z + sweepVz * 0.28,
          halfSize,
          0.20 + Math.random() * 0.18,
          tileIdx,
          2.0 + Math.random() * 1.0,
          5.0,
          floorY,
          0.90 + Math.random() * 0.10
        );
      } else if (rRoll < 0.78) {
        // Archetype 2 (Tiles 8..11): Pinched irregular liquid ligaments & tiny satellite clusters grazing low over the rug
        tmpDropOrigin.set(xLine, 0.026 + Math.random() * 0.036, 0.05 + Math.random() * 0.08);
        tmpDropOrigin.applyMatrix4(rinseGroup.matrixWorld);

        const spreadX = xLine * (0.74 + Math.random() * 0.80) + (Math.random() - 0.5) * 0.56;
        const speedY = 0.60 + Math.random() * 0.78;
        const speedZ = 0.72 + Math.random() * 1.38;
        tmpDropVelLocal.set(spreadX, speedY, speedZ).applyMatrix3(tmpDropDirMat).multiplyScalar(invS);

        const tileIdx = 8 + Math.floor(Math.random() * 4);
        const halfSize = 0.036 + Math.random() * 0.036;
        emitWaterDroplet(
          tmpDropOrigin.x,
          tmpDropOrigin.y,
          tmpDropOrigin.z,
          tmpDropVelLocal.x + sweepVx * 0.30,
          Math.max(0.38, tmpDropVelLocal.y),
          tmpDropVelLocal.z + sweepVz * 0.30,
          halfSize,
          0.22 + Math.random() * 0.18,
          tileIdx,
          2.4 + Math.random() * 1.1,
          4.9,
          floorY,
          0.86 + Math.random() * 0.14
        );
      } else {
        // Archetype 3 (Tiles 12..15): Ultra-fine directional atomized radial spray wisps (image_2.png style!)
        const fanH = 0.03 + Math.random() * 0.14;
        tmpDropOrigin.set(xLine * (1.0 - fanH * 0.65), fanH, 0.02 + Math.random() * 0.07);
        tmpDropOrigin.applyMatrix4(rinseGroup.matrixWorld);

        const vxL = xLine * (0.75 + Math.random() * 0.85) + (Math.random() - 0.5) * 0.45;
        const vyL = 0.25 + Math.random() * 0.52;
        const vzL = 0.72 + Math.random() * 1.15;
        tmpDropVelLocal.set(vxL, vyL, vzL).applyMatrix3(tmpDropDirMat).multiplyScalar(invS);

        const tileIdx = 12 + Math.floor(Math.random() * 4);
        const halfSize = 0.036 + Math.random() * 0.038;
        emitWaterDroplet(
          tmpDropOrigin.x,
          tmpDropOrigin.y,
          tmpDropOrigin.z,
          tmpDropVelLocal.x + sweepVx * 0.22,
          tmpDropVelLocal.y,
          tmpDropVelLocal.z + sweepVz * 0.22,
          halfSize,
          0.16 + Math.random() * 0.16,
          tileIdx,
          4.2 + Math.random() * 1.4,
          3.2,
          floorY,
          0.56 + Math.random() * 0.24
        );
      }
    }
  }

  function updateWaterDroplets(dt) {
    if (!wDropAliveAny) return;
    let anyAlive = false;
    for (let i = 0; i < MAX_WATER_DROPS; i++) {
      const maxL = wDropMaxLife[i];
      if (maxL <= 0 || wDropLife[i] >= maxL) continue;

      wDropLife[i] += dt;
      if (wDropLife[i] >= maxL) {
        wDropPos[i * 3 + 1] = -99.0;
        wDropMeta[i * 4 + 1] = 0.0;
        continue;
      }

      anyAlive = true;
      const u = wDropLife[i] / maxL;
      const airDamp = Math.exp(-wDropDrag[i] * dt);
      wDropVel[i * 3] *= airDamp;
      wDropVel[i * 3 + 2] *= airDamp;
      wDropVel[i * 3 + 1] = wDropVel[i * 3 + 1] * (1.0 - (1.0 - airDamp) * 0.35) - wDropGrav[i] * dt;

      wDropPos[i * 3]     += wDropVel[i * 3] * dt;
      wDropPos[i * 3 + 1] += wDropVel[i * 3 + 1] * dt;
      wDropPos[i * 3 + 2] += wDropVel[i * 3 + 2] * dt;

      const floorY = wDropFloorY[i];
      if (wDropPos[i * 3 + 1] < floorY) {
        // Absorb cleanly back into wet carpet surface
        wDropLife[i] = maxL;
        wDropPos[i * 3 + 1] = -99.0;
        wDropMeta[i * 4 + 1] = 0.0;
        continue;
      }

      // Splash cluster expands crisply as it tears outward, then fades cleanly as droplets break up
      const fadeIn = Math.min(1.0, u * 9.0);
      const fadeOut = 1.0 - Math.max(0.0, (u - 0.50) / 0.50);
      wDropMeta[i * 4] = wDropBaseRad[i] * (0.58 + u * 0.72);
      wDropMeta[i * 4 + 1] = fadeIn * fadeOut * wDropBaseAlpha[i];
    }

    wDropPosAttr.needsUpdate = true;
    wDropVelAttr.needsUpdate = true;
    wDropMetaAttr.needsUpdate = true;
    wDropAliveAny = anyAlive;
    waterDropletsMesh.visible = anyAlive;
  }

  root.add(rinseGroup);

  // 5. 💨 Flagship Blender 4.0.2 Boutique Warm-Air Carpet Dryer (air_dryer.glb) + Shimmering Warm-Air Stream!
  const dryerGroup = new THREE.Group();
  const dGuide = new THREE.Mesh(guideRingGeo, new THREE.MeshBasicMaterial({
    color: 0xffd29d,
    transparent: true,
    opacity: 0.36,
    depthWrite: false
  }));
  dGuide.position.y = 0.008;
  dryerGroup.add(dGuide);

  // Soft grounded handheld shadow beneath the tilted boutique warm-air dryer
  const dryerShadowMat = new THREE.MeshBasicMaterial({
    map: foamShadowTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  const dryerShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.55), dryerShadowMat);
  dryerShadowPlane.rotation.x = -Math.PI / 2;
  dryerShadowPlane.position.set(0, 0.010, -0.78);
  dryerGroup.add(dryerShadowPlane);

  // Heroic Handheld Aiming Rig: origin (0,0,0) of air_dryer.glb IS the Champagne-Brass Air-Multiplier Nozzle Exit!
  // Positioned at (0, 0.78, -0.68) pitched down-forward at +0.82 rad (~47 deg) so +Z blows dead-center onto (0, 0.02, +0.03)!
  const DRYER_RIG_BASE_Y = 0.78;
  const DRYER_RIG_BASE_Z = -0.68;
  const DRYER_RIG_BASE_PITCH = 0.82;
  const dRig = new THREE.Group();
  dRig.position.set(0, DRYER_RIG_BASE_Y, DRYER_RIG_BASE_Z);
  dRig.rotation.x = DRYER_RIG_BASE_PITCH;
  dRig.scale.setScalar(0.88);
  dryerGroup.add(dRig);

  // Lightweight fallback while air_dryer.glb loads (<45ms)
  const dryerFallback = new THREE.Group();
  const fbDryBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.56, 24), upgradedVacMats.PearlIvory);
  fbDryBarrel.rotation.x = Math.PI / 2;
  fbDryBarrel.position.set(0, 0, -0.32);
  dryerFallback.add(fbDryBarrel);
  const fbDryHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.78, 18), upgradedVacMats.CharcoalRubber);
  fbDryHandle.position.set(0, -0.68, -0.35);
  dryerFallback.add(fbDryHandle);
  dRig.add(dryerFallback);

  let dryerSwitchNode = null;
  let dryerSwitchBaseZ = -0.456;
  let dryerSwitchSlide = 0;

  toolGlbLoaders.set('dryer', () => new Promise(resolve => {
    gltfLoader.load(
      './models/air_dryer.glb?v=1',
      gltf => {
        const model = gltf.scene;
        model.name = 'airDryerGlbModel';
        model.traverse(obj => {
          if (obj.name === 'DryerPowerSwitch') {
            dryerSwitchNode = obj;
            dryerSwitchBaseZ = obj.position.z;
          }
          if (obj.isMesh) {
            const mName = obj.material ? obj.material.name : '';
            const upgraded = upgradedVacMats[mName];
            if (upgraded) obj.material = upgraded;
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        dRig.add(model);
        dryerFallback.visible = false;
        resolve();
      },
      undefined,
      err => {
        console.warn('air_dryer.glb load failed, using fallback:', err);
        resolve();
      }
    );
  }));

  // Procedural scrolling shimmering warm-air stream ribbons flowing straight out of the copper-brass Venturi nozzle!
  const airCanvas = document.createElement('canvas');
  airCanvas.width = 128;
  airCanvas.height = 128;
  const airG = airCanvas.getContext('2d');
  airG.clearRect(0, 0, 128, 128);
  const airBg = airG.createLinearGradient(0, 0, 0, 128);
  airBg.addColorStop(0.0, 'rgba(255, 224, 170, 0.0)');
  airBg.addColorStop(0.18, 'rgba(255, 224, 170, 0.30)');
  airBg.addColorStop(0.72, 'rgba(255, 206, 138, 0.24)');
  airBg.addColorStop(1.0, 'rgba(255, 206, 138, 0.0)');
  airG.fillStyle = airBg;
  airG.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 16; i++) {
    const x = (i + 0.5) * (128 / 16);
    const y0 = (i * 29) % 72;
    const len = 36 + ((i * 19) % 34);
    const sGrad = airG.createLinearGradient(0, y0, 0, y0 + len);
    sGrad.addColorStop(0.0, 'rgba(255, 245, 220, 0.0)');
    sGrad.addColorStop(0.5, 'rgba(255, 238, 200, 0.68)');
    sGrad.addColorStop(1.0, 'rgba(255, 245, 220, 0.0)');
    airG.strokeStyle = sGrad;
    airG.lineWidth = 2.4;
    airG.beginPath();
    airG.moveTo(x, y0);
    airG.lineTo(x, y0 + len);
    airG.stroke();
  }
  const airTex = new THREE.CanvasTexture(airCanvas);
  airTex.colorSpace = THREE.SRGBColorSpace;
  airTex.wrapS = THREE.RepeatWrapping;
  airTex.wrapT = THREE.RepeatWrapping;

  const dHeatMat = new THREE.MeshBasicMaterial({
    map: airTex,
    color: 0xffe0a8,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  // Tapered open-ended shimmer airflow cone parented directly inside dRig along +Z (originating right at brass nozzle lip!)
  const dHeatConeGeo = new THREE.CylinderGeometry(0.17, 0.82, 1.12, 32, 1, true);
  dHeatConeGeo.rotateX(Math.PI / 2); // top (r=0.17) at -Z, bottom (r=0.82) at +Z -> flip so r=0.17 sits at z=0!
  dHeatConeGeo.rotateY(Math.PI);
  const dHeatCone = new THREE.Mesh(dHeatConeGeo, dHeatMat);
  dHeatCone.position.set(0, 0, 0.58);
  dHeatCone.renderOrder = 4;
  dRig.add(dHeatCone);

  // Soft warm sunlit golden glow pool on the rug surface right under the warm air blast!
  const warmSpotCanvas = document.createElement('canvas');
  warmSpotCanvas.width = 128;
  warmSpotCanvas.height = 128;
  const wsg = warmSpotCanvas.getContext('2d');
  const wsGrad = wsg.createRadialGradient(64, 64, 6, 64, 64, 60);
  wsGrad.addColorStop(0.0, 'rgba(255, 218, 152, 0.78)');
  wsGrad.addColorStop(0.48, 'rgba(255, 198, 120, 0.34)');
  wsGrad.addColorStop(1.0, 'rgba(255, 190, 110, 0.0)');
  wsg.fillStyle = wsGrad;
  wsg.fillRect(0, 0, 128, 128);
  const warmSpotTex = new THREE.CanvasTexture(warmSpotCanvas);
  warmSpotTex.colorSpace = THREE.SRGBColorSpace;

  const dWarmSpotMat = new THREE.MeshBasicMaterial({
    map: warmSpotTex,
    color: 0xffd596,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const dWarmSpotGeo = new THREE.PlaneGeometry(2.05, 2.05);
  dWarmSpotGeo.rotateX(-Math.PI / 2);
  const dWarmSpot = new THREE.Mesh(dWarmSpotGeo, dWarmSpotMat);
  dWarmSpot.position.set(0, 0.015, 0.0);
  dryerGroup.add(dWarmSpot);
  root.add(dryerGroup);

  scene.add(root);

  // =========================================================
  // Lightweight GPU Points Pool for Dust Motes, Foam Bubbles, Water Splash & Warm Air
  // =========================================================
  const MAX_P = 110;
  const pPos = new Float32Array(MAX_P * 3);
  const pVel = new Float32Array(MAX_P * 3);
  const pLife = new Float32Array(MAX_P);
  const pMaxLife = new Float32Array(MAX_P);
  const pGravity = new Float32Array(MAX_P);
  for (let i = 0; i < MAX_P; i++) pPos[i * 3 + 1] = -99;

  const spCanvas = document.createElement('canvas');
  spCanvas.width = 64; spCanvas.height = 64;
  const sg = spCanvas.getContext('2d');
  const sgGrad = sg.createRadialGradient(32, 32, 4, 32, 32, 30);
  sgGrad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  sgGrad.addColorStop(0.55, 'rgba(245,250,255,0.55)');
  sgGrad.addColorStop(1.0, 'rgba(245,250,255,0.0)');
  sg.fillStyle = sgGrad;
  sg.fillRect(0, 0, 64, 64);
  const spTex = new THREE.CanvasTexture(spCanvas);
  spTex.colorSpace = THREE.SRGBColorSpace;

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    map: spTex,
    color: 0xffffff,
    size: 0.14,
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });
  const particles = new THREE.Points(pGeo, pMat);
  particles.frustumCulled = false;
  particles.visible = false;
  scene.add(particles);

  // =========================================================
  // Dedicated Crisp 4-Point Sunlit Starlight Glints (Completion "焕然一新" Effect)
  // Procedural razor-sharp optical star rays — zero fuzzy round foam blobs!
  // =========================================================
  const MAX_GLINTS = 56;
  const gPos = new Float32Array(MAX_GLINTS * 3);
  const gSize = new Float32Array(MAX_GLINTS);
  const gAlpha = new Float32Array(MAX_GLINTS);
  const gRot = new Float32Array(MAX_GLINTS);
  const gColor = new Float32Array(MAX_GLINTS * 3);
  const gBaseY = new Float32Array(MAX_GLINTS);
  const gDriftY = new Float32Array(MAX_GLINTS);
  const gDelay = new Float32Array(MAX_GLINTS);
  const gAge = new Float32Array(MAX_GLINTS);
  const gLife = new Float32Array(MAX_GLINTS);
  const gRotSpd = new Float32Array(MAX_GLINTS);
  const gPeakSize = new Float32Array(MAX_GLINTS);
  const gTwinklePhase = new Float32Array(MAX_GLINTS);
  for (let i = 0; i < MAX_GLINTS; i++) {
    gPos[i * 3 + 1] = -99;
    gAge[i] = 99;
    gLife[i] = 0;
  }

  const glintGeo = new THREE.BufferGeometry();
  glintGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
  glintGeo.setAttribute('aSize', new THREE.BufferAttribute(gSize, 1));
  glintGeo.setAttribute('aAlpha', new THREE.BufferAttribute(gAlpha, 1));
  glintGeo.setAttribute('aRot', new THREE.BufferAttribute(gRot, 1));
  glintGeo.setAttribute('aColor', new THREE.BufferAttribute(gColor, 3));

  const glintMat = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      attribute float aRot;
      attribute vec3 aColor;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vRot;
      varying vec3 vColor;
      void main() {
        vAlpha = aAlpha;
        vRot = aRot;
        vColor = aColor;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float dist = max(1.0, -mvPos.z);
        gl_PointSize = clamp(aSize * (360.0 / dist) * uPixelRatio, 0.0, 96.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vRot;
      varying vec3 vColor;
      void main() {
        if (vAlpha <= 0.004) discard;
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float c = cos(vRot);
        float s = sin(vRot);
        vec2 r = vec2(p.x * c - p.y * s, p.x * s + p.y * c);

        // Razor-sharp 4-point optical starlight rays (tapered hyperbolic diamond star, zero circular blob!)
        float ax = abs(r.x);
        float ay = abs(r.y);
        float d = length(r);
        float radialFade = smoothstep(1.0, 0.08, d);
        float horizRay = exp(-ay * 18.0) * smoothstep(0.98, 0.0, ax);
        float vertRay  = exp(-ax * 18.0) * smoothstep(0.98, 0.0, ay);

        // Delicate 45-degree secondary diamond flare
        vec2 d45 = vec2(r.x + r.y, r.x - r.y) * 0.7071;
        float diagA = exp(-abs(d45.y) * 24.0) * smoothstep(0.56, 0.0, abs(d45.x));
        float diagB = exp(-abs(d45.x) * 24.0) * smoothstep(0.56, 0.0, abs(d45.y));

        // Pinpoint sunlit core (tiny luminous center, no foggy cloud!)
        float core = exp(-d * d * 42.0) * 1.15;
        float star = (horizRay + vertRay) * 0.92 + (diagA + diagB) * 0.34 + core;
        float alpha = clamp(star * radialFade, 0.0, 1.0) * vAlpha;
        if (alpha <= 0.008) discard;

        vec3 tint = mix(vColor, vec3(1.0, 0.995, 0.97), clamp(core * 0.85, 0.0, 1.0));
        gl_FragColor = vec4(tint * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const cleanGlints = new THREE.Points(glintGeo, glintMat);
  cleanGlints.frustumCulled = false;
  cleanGlints.visible = false;
  cleanGlints.renderOrder = 9;
  scene.add(cleanGlints);

  const GLINT_PALETTE = [
    [1.0, 0.96, 0.82],  // sunlit champagne ivory
    [1.0, 0.89, 0.62],  // warm morning gold
    [1.0, 0.99, 0.94]   // crisp silk pearl highlight
  ];

  function spawnCleanGlints(widthW, depthW, pileY, count = 40) {
    const n = Math.min(MAX_GLINTS, Math.max(12, count));
    for (let i = 0; i < MAX_GLINTS; i++) {
      if (i >= n) {
        gAge[i] = 99;
        gLife[i] = 0;
        gAlpha[i] = 0;
        gSize[i] = 0;
        gPos[i * 3 + 1] = -99;
        continue;
      }
      // Stratified jittered scatter across rug so glints feel balanced & refined, never clumped!
      const nx = (Math.random() - 0.5) * 0.88;
      const nz = (Math.random() - 0.5) * 0.88;
      const wx = nx * widthW;
      const wz = nz * depthW;
      // Match diagonal sunbeam wave (top-left -> bottom-right)
      const diag = (nx + 0.5) * 0.72 + (nz + 0.5) * 0.28;
      const baseY = pileY + 0.025 + Math.random() * 0.10;
      gPos[i * 3]     = wx;
      gPos[i * 3 + 1] = baseY;
      gPos[i * 3 + 2] = wz;
      gBaseY[i]       = baseY;
      gDriftY[i]      = 0.07 + Math.random() * 0.11;
      gDelay[i]       = Math.max(0, diag * 1.15 + (Math.random() - 0.5) * 0.22);
      gAge[i]         = 0;
      gLife[i]        = 0.82 + Math.random() * 0.55;
      gPeakSize[i]    = (Math.random() < 0.28 ? 0.34 : 0.20) + Math.random() * 0.16;
      gRot[i]         = (Math.random() - 0.5) * 0.35;
      gRotSpd[i]      = (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.45);
      gTwinklePhase[i]= Math.random() * Math.PI * 2;
      gSize[i]        = 0;
      gAlpha[i]       = 0;
      const pal = GLINT_PALETTE[i % GLINT_PALETTE.length];
      gColor[i * 3]     = pal[0];
      gColor[i * 3 + 1] = pal[1];
      gColor[i * 3 + 2] = pal[2];
    }
    cleanGlints.visible = true;
    glintGeo.attributes.position.needsUpdate = true;
    glintGeo.attributes.aSize.needsUpdate = true;
    glintGeo.attributes.aAlpha.needsUpdate = true;
    glintGeo.attributes.aRot.needsUpdate = true;
    glintGeo.attributes.aColor.needsUpdate = true;
  }

  function updateCleanGlints(dt) {
    if (!cleanGlints.visible) return;
    let anyAlive = false;
    for (let i = 0; i < MAX_GLINTS; i++) {
      if (gLife[i] <= 0) continue;
      if (gDelay[i] > 0) {
        gDelay[i] -= dt;
        gAlpha[i] = 0;
        gSize[i] = 0;
        anyAlive = true;
        continue;
      }
      gAge[i] += dt;
      const t = gAge[i] / gLife[i];
      if (t >= 1.0) {
        gLife[i] = 0;
        gAlpha[i] = 0;
        gSize[i] = 0;
        gPos[i * 3 + 1] = -99;
        continue;
      }
      anyAlive = true;
      // Crisp bloom-in (0 -> 0.24), gentle crystalline twinkle, silky fade-out
      const envIn = Math.min(1.0, t / 0.22);
      const envOut = Math.min(1.0, (1.0 - t) / 0.42);
      const env = (envIn * envIn * (3.0 - 2.0 * envIn)) * (envOut * envOut * (3.0 - 2.0 * envOut));
      const twinkle = 0.78 + 0.22 * Math.sin(gAge[i] * 13.0 + gTwinklePhase[i]);
      gSize[i] = gPeakSize[i] * (0.45 + 0.55 * env) * (0.88 + 0.12 * twinkle);
      gAlpha[i] = env * twinkle * 0.92;
      gRot[i] += gRotSpd[i] * dt;
      gPos[i * 3 + 1] = gBaseY[i] + gDriftY[i] * (1.0 - (1.0 - t) * (1.0 - t));
    }
    glintGeo.attributes.position.needsUpdate = true;
    glintGeo.attributes.aSize.needsUpdate = true;
    glintGeo.attributes.aAlpha.needsUpdate = true;
    glintGeo.attributes.aRot.needsUpdate = true;
    cleanGlints.visible = anyAlive;
  }

  let pCursor = 0;
  let sqWaveEnergy = 0;
  let sqWaveTarget = 0;
  let sqWaveDirty = 0;
  let sqWavePhase = 0;
  const sqCleanCol = new THREE.Color(0xdcf5ff);
  const sqDirtyCol = new THREE.Color(0x8a7257);

  function setSqueegeeWave(energy, dirtyRatio = 0) {
    sqWaveTarget = Math.max(sqWaveTarget, Math.min(1.0, energy));
    sqWaveDirty += (Math.min(1.0, Math.max(0, dirtyRatio)) - sqWaveDirty) * 0.35;
  }

  function spawnParticles(toolKey, wx, wy, wz, dirX, dirZ, count = 3) {
    // Route clear-water splash bursts to our world-space optical glass droplet system + a whisper-fine mist puff!
    if (toolKey === 'rinse') {
      const burstCount = Math.min(5, Math.max(2, Math.ceil(count * 0.85)));
      const floorY = Math.max(0.012, wy - 0.008);
      for (let k = 0; k < burstCount; k++) {
        const a = Math.random() * Math.PI * 2;
        const rOff = 0.03 + Math.random() * 0.24;
        const outSpd = 0.52 + Math.random() * 1.05;
        const tileIdx = Math.floor(Math.random() * 16);
        // Varied fine micro-droplets & dynamic arcs (never uniform pearls!)
        const halfSize = tileIdx < 8 ? (0.020 + Math.random() * 0.032) : (0.015 + Math.random() * 0.024);
        emitWaterDroplet(
          wx + Math.cos(a) * rOff,
          wy + 0.014 + Math.random() * 0.022,
          wz + Math.sin(a) * rOff,
          Math.cos(a) * outSpd + dirX * 0.52,
          0.42 + Math.random() * 0.68,
          Math.sin(a) * outSpd + dirZ * 0.52,
          halfSize,
          0.16 + Math.random() * 0.18,
          tileIdx,
          2.6 + Math.random() * 1.4,
          5.6,
          floorY,
          0.74 + Math.random() * 0.18
        );
      }
      // Subtle translucent atomized spray mist rising softly from the high-pressure impact line
      if (Math.random() < 0.65) {
        pMat.color.setHex(0xeaf6ff);
        pMat.size = 0.20;
        const i = pCursor;
        pCursor = (pCursor + 1) % MAX_P;
        const ma = Math.random() * Math.PI * 2;
        pPos[i * 3]     = wx + Math.cos(ma) * (0.06 + Math.random() * 0.16);
        pPos[i * 3 + 1] = wy + 0.04 + Math.random() * 0.06;
        pPos[i * 3 + 2] = wz + Math.sin(ma) * (0.06 + Math.random() * 0.16);
        pVel[i * 3]     = Math.cos(ma) * 0.35 + dirX * 0.28;
        pVel[i * 3 + 1] = 0.42 + Math.random() * 0.32;
        pVel[i * 3 + 2] = Math.sin(ma) * 0.35 + dirZ * 0.28;
        pGravity[i] = 0.45;
        pLife[i] = 0;
        pMaxLife[i] = 0.22 + Math.random() * 0.14;
        particles.visible = true;
        pGeo.attributes.position.needsUpdate = true;
      }
      return;
    }

    if (toolKey === 'vacuum') {
      // Emerald-gold micro dust motes illuminated by the Dyson optical green LED beam zipping into the roller!
      pMat.color.setHex(0xd8f5dc);
      pMat.size = 0.072;
    } else if (toolKey === 'foam') {
      pMat.color.setHex(0xffffff);
      pMat.size = 0.16;
    } else if (toolKey === 'scrub') {
      pMat.color.setHex(0xeadfd2);
      pMat.size = 0.13;
    } else if (toolKey === 'steam') {
      pMat.color.setHex(0xf8fbff);
      pMat.size = 0.28;
    } else if (toolKey === 'dryer') {
      pMat.color.setHex(0xffe2b0);
      pMat.size = 0.14;
    } else if (toolKey === 'squeegee') {
      pMat.color.copy(sqCleanCol).lerp(sqDirtyCol, Math.min(1.0, sqWaveDirty * 1.1));
      pMat.size = 0.125;
    } else if (toolKey === 'sparkle') {
      pMat.color.setHex(0xfff4c2);
      pMat.size = 0.20;
    } else {
      pMat.color.setHex(0xc8b59e);
      pMat.size = 0.12;
    }

    const perpX = -dirZ;
    const perpZ = dirX;

    for (let k = 0; k < count; k++) {
      const i = pCursor;
      pCursor = (pCursor + 1) % MAX_P;
      const a = Math.random() * Math.PI * 2;
      const spread = toolKey === 'vacuum' ? 0.44 : (toolKey === 'steam' ? 0.42 : 0.30);

      if (toolKey === 'squeegee') {
        const alongBlade = (Math.random() - 0.5) * 1.15;
        pPos[i * 3]     = wx + perpX * alongBlade + dirX * 0.08;
        pPos[i * 3 + 1] = wy + 0.03 + Math.random() * 0.05;
        pPos[i * 3 + 2] = wz + perpZ * alongBlade + dirZ * 0.08;
        pVel[i * 3]     = dirX * (0.95 + Math.random() * 0.85) + perpX * (alongBlade * 0.65);
        pVel[i * 3 + 1] = 0.42 + Math.random() * 0.52;
        pVel[i * 3 + 2] = dirZ * (0.95 + Math.random() * 0.85) + perpZ * (alongBlade * 0.65);
        pGravity[i] = 3.2;
      } else if (toolKey === 'sparkle') {
        pPos[i * 3]     = wx + (Math.random() - 0.5) * dirX;
        pPos[i * 3 + 1] = wy + 0.04 + Math.random() * 0.28;
        pPos[i * 3 + 2] = wz + (Math.random() - 0.5) * dirZ;
        pVel[i * 3]     = (Math.random() - 0.5) * 0.22;
        pVel[i * 3 + 1] = 0.38 + Math.random() * 0.45;
        pVel[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
        pGravity[i] = -0.15;
      } else {
        const ox = Math.cos(a) * (0.12 + Math.random() * spread);
        const oz = Math.sin(a) * (0.12 + Math.random() * spread);
        pPos[i * 3]     = wx + ox;
        pPos[i * 3 + 1] = wy + (toolKey === 'foam' ? 0.22 : 0.025);
        pPos[i * 3 + 2] = wz + oz;

        if (toolKey === 'vacuum') {
          // Rapid inward laser-lit suction stream zipping directly into the spinning roller bay!
          pVel[i * 3]     = -ox * 5.8;
          pVel[i * 3 + 1] = 0.48 + Math.random() * 0.42;
          pVel[i * 3 + 2] = -oz * 5.8;
          pGravity[i] = 0.0;
        } else if (toolKey === 'steam') {
          pVel[i * 3]     = Math.cos(a) * (0.35 + Math.random() * 0.45);
          pVel[i * 3 + 1] = 0.65 + Math.random() * 0.55;
          pVel[i * 3 + 2] = Math.sin(a) * (0.35 + Math.random() * 0.45);
          pGravity[i] = -0.35;
        } else if (toolKey === 'foam') {
          pVel[i * 3]     = Math.cos(a) * (0.28 + Math.random() * 0.65);
          pVel[i * 3 + 1] = -0.9 * (0.5 + Math.random() * 0.5);
          pVel[i * 3 + 2] = Math.sin(a) * (0.28 + Math.random() * 0.65);
          pGravity[i] = 2.8;
        } else if (toolKey === 'dryer') {
          pVel[i * 3]     = Math.cos(a) * (0.65 + Math.random() * 0.70);
          pVel[i * 3 + 1] = 0.28 + Math.random() * 0.35;
          pVel[i * 3 + 2] = Math.sin(a) * (0.65 + Math.random() * 0.70);
          pGravity[i] = 0.3;
        } else {
          pVel[i * 3]     = dirX * 0.8 + Math.cos(a) * 0.55;
          pVel[i * 3 + 1] = 0.55 + Math.random() * 0.55;
          pVel[i * 3 + 2] = dirZ * 0.8 + Math.sin(a) * 0.55;
          pGravity[i] = 2.8;
        }
      }
      pLife[i] = 0;
      pMaxLife[i] =
        toolKey === 'sparkle' ? (1.35 + Math.random() * 1.10) :
        toolKey === 'steam'   ? (0.48 + Math.random() * 0.34) :
        toolKey === 'vacuum'  ? (0.12 + Math.random() * 0.12) :
                                (0.22 + Math.random() * 0.24);
    }
    if (count > 0) {
      particles.visible = true;
      pGeo.attributes.position.needsUpdate = true;
    }
  }

  function updateParticles(dt) {
    let anyAlive = false;
    let dirty = false;
    for (let i = 0; i < MAX_P; i++) {
      if (pLife[i] < pMaxLife[i]) {
        dirty = true;
        pLife[i] += dt;
        if (pLife[i] >= pMaxLife[i]) {
          pPos[i * 3 + 1] = -99;
        } else {
          anyAlive = true;
          pVel[i * 3 + 1] -= dt * pGravity[i];
          pPos[i * 3]     += pVel[i * 3] * dt;
          pPos[i * 3 + 1] = Math.max(0.015, pPos[i * 3 + 1] + pVel[i * 3 + 1] * dt);
          pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
        }
      }
    }
    if (dirty) {
      pGeo.attributes.position.needsUpdate = true;
    }
    particles.visible = anyAlive;
    updateWaterDroplets(dt);
    updateCleanGlints(dt);
  }

  // Continuous 3D volumetric foam is now rendered by dedicated foam-3d-engine.js (zero isolated popcorn meshes!)
  function updateFoamPuffs() {}

  // =========================================================
  // Floor Dirty-Water Runoff Pool (glistens around rug & drains toward floor grate!)
  // =========================================================
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256; rCanvas.height = 256;
  const rg = rCanvas.getContext('2d');
  const rGrad = rg.createRadialGradient(128, 128, 22, 128, 128, 122);
  rGrad.addColorStop(0.0, 'rgba(255,255,255,0.68)');
  rGrad.addColorStop(0.62, 'rgba(255,255,255,0.34)');
  rGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  rg.fillStyle = rGrad;
  rg.fillRect(0, 0, 256, 256);
  const runoffTex = new THREE.CanvasTexture(rCanvas);

  const runoffMat = new THREE.MeshStandardMaterial({
    map: runoffTex,
    color: 0x7b6550,
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  const runoffMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.4), runoffMat);
  runoffMesh.rotation.x = -Math.PI / 2;
  runoffMesh.position.set(0.85, 0.0007, 0.55);
  scene.add(runoffMesh);

  function updateRunoff(energy, slurry, showOnFloor = true) {
    if (!showOnFloor || energy <= 0.005) {
      runoffMat.opacity = 0;
      runoffMesh.visible = false;
      return;
    }
    runoffMesh.visible = true;
    runoffMat.opacity = Math.min(0.46, energy * 0.52);
    const cleanCol = new THREE.Color(0xcbdbe6);
    const dirtyCol = new THREE.Color(0x5d4734);
    runoffMat.color.copy(cleanCol).lerp(dirtyCol, Math.min(1, slurry * 1.35));
  }

  function setActiveWashTool(toolKey, radiusWorld) {
    ensureToolModelLoaded(toolKey);
    const wasFoam = foamGroup.visible;
    vacuumGroup.visible = toolKey === 'vacuum';
    foamGroup.visible = toolKey === 'foam';
    scrubGroup.visible = toolKey === 'scrub';
    squeegeeGroup.visible = toolKey === 'squeegee';
    rinseGroup.visible = toolKey === 'rinse';
    dryerGroup.visible = toolKey === 'dryer';
    if (!wasFoam && foamGroup.visible) {
      foamPlungerPrime = 1.0;
    }
    const visible = Boolean(
      vacuumGroup.visible || foamGroup.visible || scrubGroup.visible || squeegeeGroup.visible || rinseGroup.visible || dryerGroup.visible
    );
    root.scale.setScalar(radiusWorld);
    if (!visible) root.visible = false;
    return visible;
  }

  let vacRollerSpeed = 0;
  let scrubSpinSpeed = 0;
  let cycloneFill = 0.12; // Starts with light trace dust; rises cleanly as debris & dust are ingested!
  let cycloneSwirlSpeed = 0;
  const cycDummy = new THREE.Object3D();

  function notifyVacuumIngest(kind = 'crumb') {
    const bump = kind === 'clod' ? 0.036 : (kind === 'leaf' ? 0.028 : 0.014);
    cycloneFill = Math.min(1.0, cycloneFill + bump);
    cycloneSwirlSpeed = Math.max(cycloneSwirlSpeed, 18.0);
  }

  function resetVacuumBin() {
    cycloneFill = 0.06;
    cycloneSwirlSpeed = 0;
  }

  function triggerCleanSparkles(widthW, depthW, pileY, count = 40) {
    spawnCleanGlints(widthW, depthW, pileY, count);
  }

  function updateToolAnim(toolKey, pressing, dt) {
    sqWavePhase += dt * 16.0;
    // Vacuum roller spins ONLY when actively vacuuming (smooth realistic motor spin-up & coast-down to full stop!)
    const vacTarget = toolKey === 'vacuum' && pressing ? 28.0 : 0.0;
    vacRollerSpeed += (vacTarget - vacRollerSpeed) * Math.min(1, dt * (vacTarget > vacRollerSpeed ? 14.0 : 7.0));
    if (vacRollerSpeed < 0.06) vacRollerSpeed = 0;
    if (vacRollerSpeed > 0) vacRoller.rotation.x += dt * vacRollerSpeed;
    if (toolKey === 'vacuum') {
      ledFloorMat.opacity += ((pressing ? 0.65 : 0.28) - ledFloorMat.opacity) * Math.min(1, dt * 10);
      vacShadowMat.opacity += ((pressing ? 0.90 : 0.72) - vacShadowMat.opacity) * Math.min(1, dt * 12);
      const sTarget = pressing ? 0.975 : 1.035;
      const curS = vacShadowPlane.scale.x + (sTarget - vacShadowPlane.scale.x) * Math.min(1, dt * 12);
      vacShadowPlane.scale.set(curS, curS, 1);

      // Animate live swirling vortex & settling dust motes inside the transparent glass mini-cyclone!
      const swTarget = pressing ? 19.0 : 0.0;
      cycloneSwirlSpeed += (swTarget - cycloneSwirlSpeed) * Math.min(1, dt * (pressing ? 10.0 : 4.2));
      if (pressing) cycloneFill = Math.min(1.0, cycloneFill + dt * 0.015);
      const spinNorm = Math.min(1.0, cycloneSwirlSpeed / 16.0);

      for (let i = 0; i < CYC_COUNT; i++) {
        const m = cycMotes[i];
        if (m.activeThreshold > cycloneFill + 0.14) {
          cycDummy.position.set(0, -99, 0);
          cycDummy.scale.setScalar(0.0001);
        } else {
          m.angle += dt * cycloneSwirlSpeed * m.spd;
          const targetY = m.restY + (m.orbitY - m.restY) * spinNorm + (spinNorm > 0.1 ? Math.sin(m.angle * 0.6 + i) * 0.05 : 0);
          m.y += (targetY - m.y) * Math.min(1, dt * (spinNorm > 0.1 ? 8.0 : 4.5));
          const r = m.rad * (0.94 + 0.06 * spinNorm);
          cycDummy.position.set(Math.cos(m.angle) * r, m.y, Math.sin(m.angle) * r);
          cycDummy.rotation.set(m.angle * 1.4, m.angle, m.angle * 0.8);
          cycDummy.scale.set(m.sx, m.sy, m.sz);
        }
        cycDummy.updateMatrix();
        cycMesh.setMatrixAt(i, cycDummy.matrix);
      }
      cycMesh.instanceMatrix.needsUpdate = true;

      // Update accumulating dusty fill cushion resting at the bottom of the glass chamber
      const pileH = Math.max(0.0, cycloneFill - 0.10) * 1.05;
      cycloneDustPile.visible = pileH > 0.02;
      if (cycloneDustPile.visible) {
        cycloneDustPile.scale.set(1, Math.min(1.0, pileH), 1);
        cycloneDustPile.position.y = -0.245 + Math.min(1.0, pileH) * 0.065;
      }
    }

    // Rotary scrubber spins ONLY when actively scrubbing (coasts smoothly to 0 when idle!)
    const scrubActive = toolKey === 'scrub' && pressing;
    const scrubTarget = scrubActive ? 22.0 : 0.0;
    scrubSpinSpeed += (scrubTarget - scrubSpinSpeed) * Math.min(1, dt * (scrubTarget > scrubSpinSpeed ? 14.0 : 6.5));
    if (scrubSpinSpeed < 0.06) scrubSpinSpeed = 0;
    if (scrubSpinSpeed > 0) {
      if (scrubberSpinNode) {
        // Inside RotaryScrubberRoot (+90X), local -Z is world +Y -> rotate around Z!
        scrubberSpinNode.rotation.z += dt * scrubSpinSpeed;
      } else {
        spinDisc.rotation.y += dt * scrubSpinSpeed;
      }
    }
    if (toolKey === 'scrub') {
      const spinNorm = Math.min(1.0, scrubSpinSpeed / 18.0);
      upgradedVacMats.ScrubStatusLed.emissiveIntensity += ((scrubActive ? 2.4 : 0.16) - upgradedVacMats.ScrubStatusLed.emissiveIntensity) * Math.min(1, dt * 12);
      // Subtle realistic orbital motor micro-vibration & down-press contact tightening!
      scrubHeroRig.position.x = spinNorm > 0.05 ? Math.sin(sqWavePhase * 3.8) * 0.005 * spinNorm : 0;
      scrubHeroRig.position.z = spinNorm > 0.05 ? Math.cos(sqWavePhase * 3.8) * 0.005 * spinNorm : 0;
      scrubHeroRig.position.y += ((scrubActive ? -0.012 : 0.0) - scrubHeroRig.position.y) * Math.min(1, dt * 14);
      scrubShadowMat.opacity += ((scrubActive ? 0.88 : 0.70) - scrubShadowMat.opacity) * Math.min(1, dt * 12);
    }
    // Live 3D Optical Squeegee Handle Swivel Articulation & Water Bow-Wave Surge!
    const sqActive = toolKey === 'squeegee' && pressing;
    squeegeePressSmooth += ((sqActive ? 1.0 : 0.0) - squeegeePressSmooth) * Math.min(1, dt * 14.0);
    const targetE = sqActive ? sqWaveTarget : 0;
    sqWaveEnergy += (targetE - sqWaveEnergy) * Math.min(1, dt * (targetE > sqWaveEnergy ? 18.0 : 6.8));
    sqWaveTarget = Math.max(0, sqWaveTarget - dt * 2.5);
    if (squeegeeHandleNode) {
      // Lean handle smoothly forward around the horizontal brass clevis pin when bearing down on water!
      squeegeeHandleNode.rotation.x = squeegeeHandleBaseX + squeegeePressSmooth * 0.14 + sqWaveEnergy * 0.08;
    }
    squeegeeRig.position.y += ((sqActive ? -0.012 : 0.0) - squeegeeRig.position.y) * Math.min(1, dt * 16.0);
    sqShadowMat.opacity += ((sqActive ? 0.84 : 0.64) - sqShadowMat.opacity) * Math.min(1, dt * 12.0);
    if (sqWaveEnergy > 0.015 && toolKey === 'squeegee') {
      sqWaveGroup.visible = true;
      const pulse = 1.0 + 0.06 * Math.sin(sqWavePhase);
      sqWaveCrest.scale.set(1.0, (0.48 + sqWaveEnergy * 1.15) * pulse, 0.72 + sqWaveEnergy * 0.78);
      sqWaveCrest.position.y = 0.042 + sqWaveEnergy * 0.052;
      sqApron.scale.set(1.0, 1.0, 0.58 + sqWaveEnergy * 0.92);
      sqWaveMat.uniforms.uTime.value = sqWavePhase * 0.12;
      sqWaveMat.uniforms.uEnergy.value = sqWaveEnergy;
      sqWaveMat.uniforms.uDirty.value = sqWaveDirty;
      sqApronMat.uniforms.uTime.value = sqWavePhase * 0.12;
      sqApronMat.uniforms.uEnergy.value = sqWaveEnergy;
      sqApronMat.uniforms.uDirty.value = sqWaveDirty;
    } else {
      sqWaveGroup.visible = false;
      sqWaveMat.uniforms.uEnergy.value = 0;
      sqApronMat.uniforms.uEnergy.value = 0;
    }

    // Flagship Foam Cannon Live Trigger Squeeze, Pump Prime Bounce, Recoil & Aerated Wide-Fan Jet!
    const foamActive = toolKey === 'foam' && pressing;
    foamTriggerPull += ((foamActive ? 1.0 : 0.0) - foamTriggerPull) * Math.min(1, dt * 18.0);
    if (foamTriggerNode) {
      // Smoothly pull trigger blade inward toward ergonomic pistol grip when spraying!
      foamTriggerNode.rotation.x = foamTriggerPull * 0.34;
    }
    if (foamPlungerPrime > 0.001) {
      foamPlungerPrime = Math.max(0, foamPlungerPrime - dt * 2.6);
      if (foamPlungerNode) {
        // Inside FoamCannonRoot (+90X), local -Z is UP; adding +Z smoothly presses the plunger DOWN into the neck!
        foamPlungerNode.position.z = foamPlungerBaseZ + Math.sin(foamPlungerPrime * Math.PI) * 0.095;
      }
    } else if (foamPlungerNode) {
      foamPlungerNode.position.z = foamPlungerBaseZ;
    }
    if (toolKey === 'foam') {
      const recoilY = foamActive ? Math.sin(sqWavePhase * 2.6) * 0.007 - 0.025 : 0.0;
      const recoilPitch = foamActive ? 0.042 + Math.cos(sqWavePhase * 2.2) * 0.008 : 0.0;
      foamHeroRig.position.y += (FOAM_RIG_BASE_Y + recoilY - foamHeroRig.position.y) * Math.min(1, dt * 16);
      foamHeroRig.rotation.x += (FOAM_RIG_PITCH + recoilPitch - foamHeroRig.rotation.x) * Math.min(1, dt * 14);
      foamShadowMat.opacity += ((foamActive ? 0.84 : 0.68) - foamShadowMat.opacity) * Math.min(1, dt * 12);
      if (foamActive) {
        foamFanTex.offset.y -= dt * 4.8;
        foamFanTex.offset.x += dt * 0.35;
        const sPulse = 0.94 + 0.14 * Math.sin(sqWavePhase * 2.2);
        foamSplashMesh.scale.set(sPulse, 0.92 + 0.14 * Math.cos(sqWavePhase * 2.6), 1);
      }
    }
    const foamFanTarget = foamActive ? (0.34 + 0.05 * Math.sin(sqWavePhase * 2.4)) : 0.0;
    foamConeMat.opacity += (foamFanTarget - foamConeMat.opacity) * Math.min(1, dt * 16);
    foamSplashMat.opacity += ((foamActive ? 0.62 : 0.0) - foamSplashMat.opacity) * Math.min(1, dt * 16);

    // Animate 300 soft feathered aerosol snow-foam cloud puffs bursting from duckbill orifice -> carpet!
    foamStreamFade += ((foamActive ? 1.0 : 0.0) - foamStreamFade) * Math.min(1, dt * (foamActive ? 18.0 : 14.0));
    foamStreamMesh.visible = toolKey === 'foam' && foamStreamFade > 0.015;
    if (foamStreamMesh.visible) {
      foamStreamMat.uniforms.uOpacity.value = foamStreamFade;
      foamStreamMat.uniforms.uScale.value = root.scale.x || 0.56;
      for (let i = 0; i < FOAM_STREAM_COUNT; i++) {
        const d = foamDrops[i];
        d.t = (d.t + dt * d.spd) % 1.0;
        const u = d.t;
        const spread = 0.05 + u * 0.95;
        const turbX = Math.sin(u * 8.5 + d.swirlPh + sqWavePhase * 0.55) * d.swirlAmp * u;
        const turbY = Math.cos(u * 7.5 + d.swirlPh) * d.swirlAmp * 0.55 * u;
        fStreamPos[i * 3]     = d.fanX * spread + turbX;
        fStreamPos[i * 3 + 1] = 0.952 * (1.0 - u) + 0.03 * u + d.fanY * spread * 0.42 + turbY - u * (1.0 - u) * 0.08;
        fStreamPos[i * 3 + 2] = -1.201 * (1.0 - u) + 0.04 * u + d.fanY * spread * 0.32;
        // Expand smoothly from tight pressurized jet at brass orifice into soft billowing snow-foam aerosol cloud!
        const fadeIn = Math.min(1.0, u * 5.0);
        const fadeOut = 1.0 - Math.max(0.0, (u - 0.72) / 0.28);
        fStreamSize[i] = d.baseSize * (0.36 + u * 1.55);
        fStreamAlpha[i] = fadeIn * fadeOut * d.alphaScale;
      }
      foamStreamGeo.attributes.position.needsUpdate = true;
      foamStreamGeo.attributes.aSize.needsUpdate = true;
      foamStreamGeo.attributes.aAlpha.needsUpdate = true;
    }

    const rinseActive = toolKey === 'rinse' && pressing;
    pressureTriggerPull += ((rinseActive ? 1.0 : 0.0) - pressureTriggerPull) * Math.min(1, dt * 18);
    if (pressureTriggerNode) {
      // Pivot inside upper trigger pocket: rotating around +X squeezes the sage trigger cleanly toward the pistol grip!
      pressureTriggerNode.rotation.x = pressureTriggerPull * 0.28;
    }
    const recoilKick = rinseActive ? (-0.028 + 0.008 * Math.sin(sqWavePhase * 3.1)) : 0.0;
    gunRig.rotation.x += ((GUN_RIG_BASE_PITCH + recoilKick) - gunRig.rotation.x) * Math.min(1, dt * 16);
    const jetTarget = rinseActive ? (0.94 + 0.06 * Math.sin(sqWavePhase * 2.4)) : 0;
    jetFanMat.uniforms.uOpacity.value += (jetTarget - jetFanMat.uniforms.uOpacity.value) * Math.min(1, dt * 20);
    impactMistMat.uniforms.uOpacity.value += ((rinseActive ? 0.84 : 0) - impactMistMat.uniforms.uOpacity.value) * Math.min(1, dt * 18);
    jetFanMat.uniforms.uTime.value = sqWavePhase * 0.08;
    impactMistMat.uniforms.uTime.value = sqWavePhase * 0.08;
    if (rinseActive) {
      impactMist.scale.set(0.96 + 0.07 * Math.sin(sqWavePhase * 1.9), 1.0, 0.92 + 0.18 * Math.cos(sqWavePhase * 2.7));
      emitRinseImpactSpray(dt);
    } else {
      hasPrevRinsePos = false;
      rinseDropEmitAcc = 0;
    }
    const dryerActive = toolKey === 'dryer' && pressing;
    dryerSwitchSlide += ((dryerActive ? 1.0 : 0.0) - dryerSwitchSlide) * Math.min(1, dt * 18.0);
    if (dryerSwitchNode) {
      // Inside AirDryerRoot (+90X), local -Z is UP along the handle: sliding -Z pushes the sage switch cleanly upward!
      dryerSwitchNode.position.z = dryerSwitchBaseZ - dryerSwitchSlide * 0.024;
    }
    const airKick = dryerActive ? (-0.022 + 0.007 * Math.sin(sqWavePhase * 2.6)) : 0.0;
    dRig.rotation.x += ((DRYER_RIG_BASE_PITCH + airKick) - dRig.rotation.x) * Math.min(1, dt * 14.0);
    if (dryerActive) {
      airTex.offset.y += dt * 3.8;
      dHeatCone.rotation.z += dt * 1.4;
      const pulse = 0.92 + 0.08 * Math.sin(sqWavePhase * 1.6);
      dWarmSpot.scale.setScalar(pulse);
    }
    dHeatMat.opacity += ((dryerActive ? 0.62 : 0.0) - dHeatMat.opacity) * Math.min(1, dt * 14);
    dWarmSpotMat.opacity += ((dryerActive ? 0.54 : 0.0) - dWarmSpotMat.opacity) * Math.min(1, dt * 12);
    dryerShadowMat.opacity += ((dryerActive ? 0.72 : 0.58) - dryerShadowMat.opacity) * Math.min(1, dt * 10);
    upgradedVacMats.DryerHeaterGlow.emissiveIntensity += ((dryerActive ? 3.2 : 0.16) - upgradedVacMats.DryerHeaterGlow.emissiveIntensity) * Math.min(1, dt * 9.0);
    upgradedVacMats.DryerStatusLed.emissiveIntensity += ((dryerActive ? 2.4 : 0.32) - upgradedVacMats.DryerStatusLed.emissiveIntensity) * Math.min(1, dt * 14.0);
  }

  return {
    root,
    particles,
    cleanGlints,
    runoffMesh,
    waterDropletsMesh,
    setActiveWashTool,
    setSqueegeeWave,
    notifyVacuumIngest,
    resetVacuumBin,
    triggerCleanSparkles,
    updateFoamPuffs,
    updateToolAnim,
    spawnParticles,
    updateParticles,
    updateRunoff,
    preloadToolModel: ensureToolModelLoaded
  };
}
