// =========================================================
// COZY CLEAN HOUSE — Step 3A+: Photorealistic 3D Physical Solid Debris System
// Uses procedural botanical & soil Canvas PBR maps (Albedo + Alpha + Bump) on
// sculpted multi-segment InstancedMeshes:
//   1. Veined curled dried autumn leaves (alpha-cut serrated leaf + stem + veins + bump)
//   2. Porous crumbly dried soil clods (higher-detail organic lumps + gritty soil bump map)
//   3. Fine dry sand/earth pellets & crumbs nestled deep between fibers
//   4. Dry straw/grass splinters + fine wispy tangled hair strands
// =========================================================

function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Procedural 256x256 Botanical Dried Autumn Leaf PBR Maps (Albedo+Alpha & Bump)
 */
function buildLeafTextures(THREE) {
  const S = 256;
  const cCol = document.createElement('canvas');
  cCol.width = S; cCol.height = S;
  const g = cCol.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = S; cBump.height = S;
  const gb = cBump.getContext('2d');
  gb.fillStyle = '#808080';
  gb.fillRect(0, 0, S, S);

  g.clearRect(0, 0, S, S);

  // Draw authentic pointed ovate leaf silhouette with subtle organic serrated edge + stem
  const drawLeafPath = ctx => {
    ctx.beginPath();
    // Slender dry stem at bottom
    ctx.moveTo(125, 248);
    ctx.lineTo(124, 212);
    // Left serrated-organic blade edge up to pointed apex
    const ptsL = [
      [124, 212], [96, 198], [72, 174], [58, 146], [56, 118],
      [64, 92], [78, 66], [98, 42], [116, 22], [128, 10]
    ];
    for (let i = 1; i < ptsL.length; i++) {
      const [x0, y0] = ptsL[i - 1];
      const [x1, y1] = ptsL[i];
      const mx = (x0 + x1) * 0.5 - (i < 8 ? 5 : 1);
      const my = (y0 + y1) * 0.5 + 2;
      ctx.quadraticCurveTo(mx, my, x1, y1);
    }
    // Right blade edge back down to stem
    const ptsR = [
      [128, 10], [142, 24], [160, 44], [178, 68], [192, 95],
      [198, 122], [194, 150], [178, 176], [156, 199], [132, 212]
    ];
    for (let i = 1; i < ptsR.length; i++) {
      const [x0, y0] = ptsR[i - 1];
      const [x1, y1] = ptsR[i];
      const mx = (x0 + x1) * 0.5 + (i > 1 ? 5 : 1);
      const my = (y0 + y1) * 0.5 + 2;
      ctx.quadraticCurveTo(mx, my, x1, y1);
    }
    ctx.lineTo(131, 248);
    ctx.closePath();
  };

  g.save();
  drawLeafPath(g);
  g.clip();

  // Warm mottled dried leaf base gradient (light ochre center -> crisped chestnut edges)
  const rad = g.createRadialGradient(128, 125, 16, 128, 125, 118);
  rad.addColorStop(0.0, '#c89b63');
  rad.addColorStop(0.55, '#a47240');
  rad.addColorStop(0.88, '#7b4f2a');
  rad.addColorStop(1.0, '#5a361a');
  g.fillStyle = rad;
  g.fillRect(0, 0, S, S);

  // Dried organic spots / weathered specks
  for (let i = 0; i < 65; i++) {
    const x = 45 + hash1(i * 11.3) * 165;
    const y = 18 + hash1(i * 17.9) * 195;
    const r = 2 + hash1(i * 5.7) * 11;
    g.fillStyle = i % 3 === 0 ? 'rgba(62, 36, 18, 0.28)' : 'rgba(210, 168, 108, 0.22)';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // Crisp midrib + curved lateral botanical veins (both albedo & bump!)
  const drawVeins = (ctx, col, wScale) => {
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.2 * wScale;
    ctx.beginPath();
    ctx.moveTo(128, 248);
    ctx.quadraticCurveTo(127, 130, 128, 16);
    ctx.stroke();

    for (let k = 0; k < 6; k++) {
      const yBase = 192 - k * 27;
      const span = 62 - Math.abs(k - 2.3) * 14;
      ctx.lineWidth = (2.2 - k * 0.2) * wScale;
      // Left lateral vein
      ctx.beginPath();
      ctx.moveTo(127, yBase);
      ctx.quadraticCurveTo(127 - span * 0.55, yBase - 8, 127 - span, yBase - 26);
      ctx.stroke();
      // Right lateral vein
      ctx.beginPath();
      ctx.moveTo(129, yBase - 4);
      ctx.quadraticCurveTo(129 + span * 0.55, yBase - 12, 129 + span, yBase - 30);
      ctx.stroke();
    }
  };
  drawVeins(g, 'rgba(66, 38, 18, 0.72)', 1.0);
  g.restore();

  // Bump map: raised veins + crinkled papery micro-cells
  gb.save();
  drawLeafPath(gb);
  gb.clip();
  for (let i = 0; i < 120; i++) {
    const x = 45 + hash1(i * 23.1) * 165;
    const y = 18 + hash1(i * 31.7) * 195;
    const r = 3 + hash1(i * 9.3) * 8;
    gb.fillStyle = i % 2 === 0 ? 'rgba(185,185,185,0.22)' : 'rgba(70,70,70,0.22)';
    gb.beginPath();
    gb.arc(x, y, r, 0, Math.PI * 2);
    gb.fill();
  }
  drawVeins(gb, 'rgba(240,240,240,0.85)', 1.25);
  gb.restore();

  const map = new THREE.CanvasTexture(cCol);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  return { map, bumpMap };
}

/**
 * Procedural 256x256 Gritty Porous Dried Soil & Mud Clod PBR Maps (Albedo & Bump)
 */
function buildSoilTextures(THREE) {
  const S = 256;
  const cCol = document.createElement('canvas');
  cCol.width = S; cCol.height = S;
  const g = cCol.getContext('2d');

  const cBump = document.createElement('canvas');
  cBump.width = S; cBump.height = S;
  const gb = cBump.getContext('2d');

  g.fillStyle = '#6f563e';
  g.fillRect(0, 0, S, S);
  gb.fillStyle = '#808080';
  gb.fillRect(0, 0, S, S);

  // Layered soil aggregates, dark earthy pores, and pale sandy mineral specks!
  for (let i = 0; i < 950; i++) {
    const x = hash1(i * 13.7 + 1.1) * S;
    const y = hash1(i * 29.3 + 2.7) * S;
    const r = 1.2 + hash1(i * 7.3) * 6.5;
    const mode = i % 5;
    if (mode === 0) {
      g.fillStyle = 'rgba(46, 33, 21, 0.55)';
      gb.fillStyle = 'rgba(30, 30, 30, 0.65)';
    } else if (mode === 1) {
      g.fillStyle = 'rgba(148, 122, 92, 0.42)';
      gb.fillStyle = 'rgba(225, 225, 225, 0.55)';
    } else if (mode === 2) {
      g.fillStyle = 'rgba(88, 68, 48, 0.48)';
      gb.fillStyle = 'rgba(165, 165, 165, 0.42)';
    } else if (mode === 3) {
      g.fillStyle = 'rgba(190, 168, 134, 0.36)'; // Fine quartz sand fleck
      gb.fillStyle = 'rgba(245, 245, 245, 0.65)';
    } else {
      g.fillStyle = 'rgba(58, 42, 28, 0.45)';
      gb.fillStyle = 'rgba(60, 60, 60, 0.55)';
    }
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    gb.beginPath();
    gb.arc(x, y, r, 0, Math.PI * 2);
    gb.fill();
  }

  const map = new THREE.CanvasTexture(cCol);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/**
 * Curled & twisted multi-segment leaf mesh (paper-thin organic dried cup & tip arch).
 */
function buildCurledLeafGeometry(THREE) {
  const geo = new THREE.PlaneGeometry(0.18, 0.25, 6, 8);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const xn = x / 0.09;
    const zn = z / 0.125;
    // Natural asymmetric dried curl: edges roll up, slight diagonal twist!
    const cup = (xn * xn) * 0.028 + Math.max(0, zn * zn - 0.15) * 0.022;
    const twist = xn * zn * 0.014;
    const ripple = Math.sin(zn * 5.2 + xn * 2.1) * 0.004;
    pos.setY(i, cup + twist + ripple);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Higher-subdivision organic crumbly mud clod (multi-lobed flattened earth clump, NOT a low-poly rock!).
 */
function buildMudClodGeometry(THREE) {
  const geo = new THREE.IcosahedronGeometry(0.056, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len, ny = y / len, nz = z / len;
    // Multi-frequency lumpy soil clumping
    const lump =
      1.0 +
      Math.sin(nx * 3.4 + ny * 2.1) * 0.18 +
      Math.cos(nz * 4.2 - nx * 2.7) * 0.14 +
      Math.sin(ny * 7.1 + nz * 6.3) * 0.07;
    x *= lump * 1.12;
    // Flatten underside so clods sit snugly embedded in carpet fibers!
    y = y < 0 ? y * lump * 0.36 : y * lump * 0.62;
    z *= lump * 0.96;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Fine organic soil/sand grit pellet geometry (nested low in carpet fibers).
 */
function buildCrumbGeometry(THREE) {
  const geo = new THREE.IcosahedronGeometry(0.021, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 0.82 + 0.34 * hash1(x * 73.1 + y * 91.7 + z * 47.3);
    pos.setXYZ(i, x * k * 1.15, y * k * 0.52, z * k * 0.92);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ultra-fine realistic dry grass/straw blade + delicate wispy tangled fiber tuft.
 */
function buildFineHairStrandGeometry(THREE) {
  // Paper-thin tapering curved strand (NOT a thick plastic worm!)
  const pts = [
    new THREE.Vector3(-0.075, 0.004, -0.018),
    new THREE.Vector3(-0.028, 0.011, 0.024),
    new THREE.Vector3(0.025, 0.006, -0.016),
    new THREE.Vector3(0.078, 0.013, 0.014)
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 12, 0.0028, 4, false);
}

/**
 * Create a self-contained photorealistic 3D solid debris field for a rug.
 */
export function createDebrisField(THREE, widthWorld, depthWorld, pileBaseY = 0.08, alphaSampler = null) {
  const group = new THREE.Group();

  const leafTex = buildLeafTextures(THREE);
  const soilTex = buildSoilTextures(THREE);

  const leafGeo = buildCurledLeafGeometry(THREE);
  const clodGeo = buildMudClodGeometry(THREE);
  const crumbGeo = buildCrumbGeometry(THREE);
  const lintGeo = buildFineHairStrandGeometry(THREE);

  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex.map,
    bumpMap: leafTex.bumpMap,
    bumpScale: 0.014,
    alphaTest: 0.42,
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide
  });

  const clodMat = new THREE.MeshStandardMaterial({
    map: soilTex.map,
    bumpMap: soilTex.bumpMap,
    bumpScale: 0.022,
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0
  });

  const crumbMat = new THREE.MeshStandardMaterial({
    map: soilTex.map,
    bumpMap: soilTex.bumpMap,
    bumpScale: 0.015,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0
  });

  const lintMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.90,
    metalness: 0.0
  });

  const COUNTS = {
    leaf: 34,
    clod: 48,
    crumb: 92,
    lint: 52
  };

  const meshes = {
    leaf: new THREE.InstancedMesh(leafGeo, leafMat, COUNTS.leaf),
    clod: new THREE.InstancedMesh(clodGeo, clodMat, COUNTS.clod),
    crumb: new THREE.InstancedMesh(crumbGeo, crumbMat, COUNTS.crumb),
    lint: new THREE.InstancedMesh(lintGeo, lintMat, COUNTS.lint)
  };

  Object.values(meshes).forEach(m => {
    m.castShadow = true;
    m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
  });

  const items = [];
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  // Natural subtle tints multiplying over the detailed botanical & soil textures!
  const PALETTES = {
    leaf:  [0xffffff, 0xf2dfc8, 0xe8c7a3, 0xd9b89c, 0xc7a386],
    clod:  [0xd8c9b8, 0xc4b19d, 0xb29d87, 0x9e8974],
    crumb: [0xe6d6be, 0xcfb99c, 0xb8a084, 0xf0e2cc, 0xa8927a],
    lint:  [0x9a8462, 0xb89f78, 0xd8d1c5, 0x7a654a, 0xe2dcd2] // Mix of dry straw blades & wispy hair/lint!
  };

  const state = {
    total: 0,
    remaining: 0,
    pileBaseY
  };

  function writeInstanceMatrix(item) {
    const mesh = meshes[item.kind];
    if (item.state === 'gone') {
      dummy.position.set(0, -99, 0);
      dummy.scale.setScalar(0.0001);
      dummy.rotation.set(0, 0, 0);
    } else {
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(item.rx, item.ry, item.rz);
      dummy.scale.set(item.sx * item.visScale, item.sy * item.visScale, item.sz * item.visScale);
    }
    dummy.updateMatrix();
    mesh.setMatrixAt(item.instIdx, dummy.matrix);
  }

  function markAllDirty() {
    Object.values(meshes).forEach(m => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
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

  function populate(seed = 1.0, density = 1.0) {
    items.length = 0;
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

    const kinds = ['leaf', 'clod', 'crumb', 'lint'];
    let activeTotal = 0;

    for (const kind of kinds) {
      const cap = COUNTS[kind];
      const want = Math.min(cap, Math.round(cap * Math.max(0, Math.min(1, density))));
      const pal = PALETTES[kind];

      for (let idx = 0; idx < cap; idx++) {
        if (idx >= want) {
          const dead = { kind, instIdx: idx, state: 'gone', x: 0, y: -99, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, visScale: 0 };
          items.push(dead);
          writeInstanceMatrix(dead);
          continue;
        }

        let u = 0.5, v = 0.5, found = false;
        for (let tries = 0; tries < 14; tries++) {
          if (nextRand() < 0.70) {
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
          const dead = { kind, instIdx: idx, state: 'gone', x: 0, y: -99, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, visScale: 0 };
          items.push(dead);
          writeInstanceMatrix(dead);
          continue;
        }

        const x = (u - 0.5) * widthWorld;
        const z = (0.5 - v) * depthWorld;

        // Much more natural size distribution (small gritty pellets + organic varied leaves/clods!)
        const baseScale =
          kind === 'leaf'  ? 0.58 + Math.pow(nextRand(), 1.2) * 0.72 :
          kind === 'clod'  ? 0.42 + Math.pow(nextRand(), 1.4) * 0.78 :
          kind === 'crumb' ? 0.45 + nextRand() * 0.85 :
                             0.65 + nextRand() * 0.85;

        // Sit snugly nestled into the wool/velvet fiber surface (zero floating look!)
        const yOffset =
          kind === 'leaf'  ? 0.002 :
          kind === 'clod'  ? 0.006 * baseScale :
          kind === 'crumb' ? 0.003 * baseScale :
                             0.004;

        const item = {
          kind,
          instIdx: idx,
          state: 'rest',
          x,
          y: state.pileBaseY + yOffset,
          z,
          baseYOffset: yOffset,
          rx: (nextRand() - 0.5) * (kind === 'clod' ? 0.7 : 0.22),
          ry: nextRand() * Math.PI * 2,
          rz: (nextRand() - 0.5) * (kind === 'clod' ? 0.7 : 0.22),
          sx: baseScale * (0.84 + nextRand() * 0.34),
          sy: baseScale * (0.80 + nextRand() * 0.34),
          sz: baseScale * (0.84 + nextRand() * 0.34),
          visScale: 1.0,
          suckT: 0,
          grip: kind === 'clod' ? (0.10 + nextRand() * 0.14) : 0.0
        };

        const hex = pal[Math.floor(nextRand() * pal.length)];
        colorTmp.setHex(hex);
        colorTmp.multiplyScalar(0.86 + nextRand() * 0.24);
        meshes[kind].setColorAt(idx, colorTmp);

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

    const dirtyKinds = { leaf: false, clod: false, crumb: false, lint: false };
    const suckR = radius * 1.42;
    const suckR2 = suckR * suckR;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.state === 'gone') continue;

      if (it.state === 'sucking') {
        it.suckT += dt * 5.6;
        const tx = nozzleX;
        const ty = nozzleY + 0.14;
        const tz = nozzleZ;
        const pull = Math.min(1.0, dt * 16.0 + it.suckT * 0.16);
        const dx = it.x - tx;
        const dz = it.z - tz;
        const swirl = dt * 10.5;
        const cosS = Math.cos(swirl), sinS = Math.sin(swirl);
        const rx = dx * cosS - dz * sinS;
        const rz = dx * sinS + dz * cosS;
        it.x = tx + rx * (1.0 - pull);
        it.z = tz + rz * (1.0 - pull);
        it.y += (ty - it.y) * Math.min(1.0, dt * 14.0);
        it.rx += dt * 15.0;
        it.ry += dt * 21.0;
        it.rz += dt * 12.0;
        it.visScale = Math.max(0.05, 1.0 - it.suckT * 0.74);

        const distNow = Math.hypot(it.x - tx, it.y - ty, it.z - tz);
        if (it.suckT >= 1.0 || distNow < 0.08) {
          it.state = 'gone';
          state.remaining = Math.max(0, state.remaining - 1);
          if (onIngest) onIngest(it.kind, it.x);
        }
        writeInstanceMatrix(it);
        dirtyKinds[it.kind] = true;
        continue;
      }

      if (!active) continue;
      const dx = it.x - nozzleX;
      const dz = it.z - nozzleZ;
      const d2 = dx * dx + dz * dz;

      if (toolKey === 'vacuum' && d2 < suckR2) {
        const dist = Math.sqrt(d2);
        const factor = 1.0 - dist / suckR;
        if (it.grip > 0) {
          it.grip -= dt * (1.0 + factor * 1.6);
          it.ry += dt * 18.0 * factor;
          it.y = state.pileBaseY + it.baseYOffset + Math.sin(performance.now() * 0.06 + i) * 0.007 * factor;
          writeInstanceMatrix(it);
          dirtyKinds[it.kind] = true;
        }
        if (it.grip <= 0 && (dist < radius * 1.18 || factor > 0.24)) {
          it.state = 'sucking';
          it.suckT = 0;
          it.y += 0.022;
          writeInstanceMatrix(it);
          dirtyKinds[it.kind] = true;
        }
      } else if ((toolKey === 'squeegee' || toolKey === 'rinse' || toolKey === 'scrub') && d2 < radius * radius) {
        const dist = Math.sqrt(d2) + 0.001;
        if (it.kind === 'clod' && (toolKey === 'scrub' || toolKey === 'rinse')) {
          it.visScale -= dt * (toolKey === 'scrub' ? 1.8 : 0.8);
          if (it.visScale <= 0.18) {
            it.state = 'gone';
            state.remaining = Math.max(0, state.remaining - 1);
          }
          writeInstanceMatrix(it);
          dirtyKinds[it.kind] = true;
        } else if (toolKey === 'squeegee' && (Math.abs(dirX) + Math.abs(dirZ)) > 0.01) {
          const push = dt * 2.2;
          it.x += dirX * push;
          it.z += dirZ * push;
          it.ry += dt * 4.0;
          if (Math.abs(it.x) > widthWorld * 0.51 || Math.abs(it.z) > depthWorld * 0.51) {
            it.state = 'gone';
            state.remaining = Math.max(0, state.remaining - 1);
          }
          writeInstanceMatrix(it);
          dirtyKinds[it.kind] = true;
        } else if (toolKey === 'rinse' && dist < radius * 0.85) {
          it.visScale -= dt * 2.2;
          it.x += (dx / dist) * dt * 1.4;
          it.z += (dz / dist) * dt * 1.4;
          if (it.visScale <= 0.2) {
            it.state = 'gone';
            state.remaining = Math.max(0, state.remaining - 1);
          }
          writeInstanceMatrix(it);
          dirtyKinds[it.kind] = true;
        }
      }
    }

    let anyDirty = false;
    for (const k of ['leaf', 'clod', 'crumb', 'lint']) {
      if (dirtyKinds[k]) {
        meshes[k].instanceMatrix.needsUpdate = true;
        anyDirty = true;
      }
    }
    return anyDirty;
  }

  function setInspectMode(enabled) {
    const mats = [leafMat, clodMat, crumbMat, lintMat];
    for (let i = 0; i < mats.length; i++) {
      mats[i].emissive.setHex(enabled ? 0xff921a : 0x000000);
      mats[i].emissiveIntensity = enabled ? 1.15 : 0.0;
    }
  }

  function dispose() {
    leafGeo.dispose();
    clodGeo.dispose();
    crumbGeo.dispose();
    lintGeo.dispose();
    leafTex.map.dispose();
    leafTex.bumpMap.dispose();
    soilTex.map.dispose();
    soilTex.bumpMap.dispose();
    leafMat.dispose();
    clodMat.dispose();
    crumbMat.dispose();
    lintMat.dispose();
  }

  return {
    group,
    state,
    populate,
    clearAll,
    syncPileHeight,
    updateInteraction,
    setInspectMode,
    dispose
  };
}
