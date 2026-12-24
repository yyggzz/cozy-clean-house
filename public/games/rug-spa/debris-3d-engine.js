// =========================================================
// COZY CLEAN HOUSE — Step 3A: Real 3D Physical Solid Debris System
// Spawns shadow-casting 3D curled leaves, dried mud clods, sand/crumb pebbles,
// and tangled lint/hair tufts directly on the carpet pile using 4 InstancedMeshes.
// Supports realistic physical vacuum suction spirals + brush/squeegee nudging!
// =========================================================

function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Build a realistic curled autumn leaf BufferGeometry (pointed oval with natural midrib arch).
 */
function buildCurledLeafGeometry(THREE) {
  const geo = new THREE.PlaneGeometry(0.16, 0.24, 4, 6);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let z = pos.getZ(i);
    const zn = z / 0.12; // -1..+1 along leaf length
    const xn = x / 0.08; // -1..+1 across leaf width
    // Taper into pointed leaf silhouette
    const widthProfile = Math.max(0.06, Math.sin((zn * 0.5 + 0.5) * Math.PI));
    x *= widthProfile * (1.0 - 0.15 * zn);
    // Natural dried leaf curl: edges lift slightly, tips arch up!
    const y = (xn * xn) * 0.022 + (zn * zn) * 0.018 + Math.sin(zn * 3.0) * 0.004;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build an organic faceted dried mud clod lump geometry.
 */
function buildMudClodGeometry(THREE) {
  const geo = new THREE.IcosahedronGeometry(0.068, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n = 0.78 + 0.36 * hash1(x * 31.7 + y * 57.3 + z * 83.1);
    x *= n;
    y *= n * 0.62; // Slightly flattened sitting on carpet
    z *= n;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a curved tangled hair/lint strand tuft geometry.
 */
function buildLintTuftGeometry(THREE) {
  const pts = [
    new THREE.Vector3(-0.09, 0.008, -0.02),
    new THREE.Vector3(-0.03, 0.018, 0.035),
    new THREE.Vector3(0.035, 0.010, -0.025),
    new THREE.Vector3(0.095, 0.022, 0.018)
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 10, 0.0075, 5, false);
}

/**
 * Build small gritty sand/crumb pebble geometry.
 */
function buildCrumbGeometry(THREE) {
  const geo = new THREE.DodecahedronGeometry(0.032, 0);
  geo.scale(1.15, 0.68, 0.92);
  return geo;
}

/**
 * Create a self-contained 3D solid debris field for a rug.
 */
export function createDebrisField(THREE, widthWorld, depthWorld, pileBaseY = 0.08, alphaSampler = null) {
  const group = new THREE.Group();

  const leafGeo = buildCurledLeafGeometry(THREE);
  const clodGeo = buildMudClodGeometry(THREE);
  const crumbGeo = buildCrumbGeometry(THREE);
  const lintGeo = buildLintTuftGeometry(THREE);

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  const clodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0
  });
  const crumbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02
  });
  const lintMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0
  });

  const COUNTS = {
    leaf: 40,
    clod: 54,
    crumb: 78,
    lint: 42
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

  const items = []; // Flat list of all debris instances
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  const PALETTES = {
    leaf:  [0x8c562b, 0xa86b32, 0x6f4321, 0x9b7438, 0x7b3d22],
    clod:  [0x5a432e, 0x4b3725, 0x685038, 0x3f2e1f],
    crumb: [0xc4a476, 0x9e8462, 0x7a654b, 0xd4ba8f, 0x5f503f],
    lint:  [0xd8d3ca, 0xbab4aa, 0x8e867c, 0xebe6dc]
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

  /**
   * Populate natural clustered 3D solid debris across the rug (respecting die-cut silhouettes!).
   */
  function populate(seed = 1.0, density = 1.0) {
    items.length = 0;
    // Create 5 natural organic accumulation clusters so debris looks realistic, not uniform grid!
    const clusters = [];
    for (let c = 0; c < 5; c++) {
      clusters.push({
        u: 0.16 + hash1(seed * 11.3 + c * 4.7) * 0.68,
        v: 0.16 + hash1(seed * 17.9 + c * 6.1) * 0.68,
        r: 0.18 + hash1(seed * 23.1 + c * 2.9) * 0.16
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

        // Pick a valid point on the rug (65% near natural clusters, 35% scattered randomly)
        let u = 0.5, v = 0.5, found = false;
        for (let tries = 0; tries < 14; tries++) {
          if (nextRand() < 0.66) {
            const cl = clusters[Math.floor(nextRand() * clusters.length)];
            const a = nextRand() * Math.PI * 2;
            const d = Math.pow(nextRand(), 0.7) * cl.r;
            u = cl.u + Math.cos(a) * d;
            v = cl.v + Math.sin(a) * d;
          } else {
            u = 0.09 + nextRand() * 0.82;
            v = 0.09 + nextRand() * 0.82;
          }
          if (u < 0.07 || u > 0.93 || v < 0.07 || v > 0.93) continue;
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
        const baseScale =
          kind === 'leaf'  ? 0.72 + nextRand() * 0.65 :
          kind === 'clod'  ? 0.55 + nextRand() * 0.85 :
          kind === 'crumb' ? 0.58 + nextRand() * 0.72 :
                             0.78 + nextRand() * 0.68;

        const yOffset =
          kind === 'leaf'  ? 0.008 :
          kind === 'clod'  ? 0.016 * baseScale :
          kind === 'crumb' ? 0.008 * baseScale :
                             0.010;

        const item = {
          kind,
          instIdx: idx,
          state: 'rest', // 'rest' | 'sucking' | 'gone'
          x,
          y: state.pileBaseY + yOffset,
          z,
          baseYOffset: yOffset,
          rx: (nextRand() - 0.5) * (kind === 'clod' ? 1.2 : 0.28),
          ry: nextRand() * Math.PI * 2,
          rz: (nextRand() - 0.5) * (kind === 'clod' ? 1.2 : 0.28),
          sx: baseScale * (0.85 + nextRand() * 0.3),
          sy: baseScale * (0.82 + nextRand() * 0.35),
          sz: baseScale * (0.85 + nextRand() * 0.3),
          visScale: 1.0,
          suckT: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          // Mud clods cling slightly harder to dry mud crust than loose leaves/crumbs
          grip: kind === 'clod' ? (0.14 + nextRand() * 0.16) : 0.0
        };

        const hex = pal[Math.floor(nextRand() * pal.length)];
        colorTmp.setHex(hex);
        // Subtle natural brightness variation
        colorTmp.multiplyScalar(0.84 + nextRand() * 0.32);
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

  /**
   * Update debris elevation when user adjusts the 3D relief slider.
   */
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

  /**
   * Interact with physical 3D debris using the active tool:
   *  - 'vacuum': spirals pieces up into the transparent nozzle + triggers crisp debris-rattle callback!
   *  - 'squeegee' / 'scrub' / 'rinse': gently pushes/scatters or dissolves mud clods if not vacuumed first.
   */
  function updateInteraction(dt, { active, toolKey, nozzleX, nozzleY, nozzleZ, radius, dirX = 0, dirZ = 0, onIngest = null }) {
    if (state.remaining === 0 && !items.some(it => it.state === 'sucking')) return false;

    const dirtyKinds = { leaf: false, clod: false, crumb: false, lint: false };
    const suckR = radius * 1.38;
    const suckR2 = suckR * suckR;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.state === 'gone') continue;

      if (it.state === 'sucking') {
        // Rapid corkscrew suction spiral straight into the vacuum intake!
        it.suckT += dt * 5.2;
        const tx = nozzleX;
        const ty = nozzleY + 0.14;
        const tz = nozzleZ;
        const pull = Math.min(1.0, dt * 15.0 + it.suckT * 0.14);
        // Subtle vortex swirl around nozzle axis
        const dx = it.x - tx;
        const dz = it.z - tz;
        const swirl = dt * 9.5;
        const cosS = Math.cos(swirl), sinS = Math.sin(swirl);
        const rx = dx * cosS - dz * sinS;
        const rz = dx * sinS + dz * cosS;
        it.x = tx + rx * (1.0 - pull);
        it.z = tz + rz * (1.0 - pull);
        it.y += (ty - it.y) * Math.min(1.0, dt * 13.0);
        it.rx += dt * 14.0;
        it.ry += dt * 19.0;
        it.rz += dt * 11.0;
        it.visScale = Math.max(0.05, 1.0 - it.suckT * 0.72);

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

      // Resting piece check against active tool!
      if (!active) continue;
      const dx = it.x - nozzleX;
      const dz = it.z - nozzleZ;
      const d2 = dx * dx + dz * dz;

      if (toolKey === 'vacuum' && d2 < suckR2) {
        const dist = Math.sqrt(d2);
        const factor = 1.0 - dist / suckR;
        if (it.grip > 0) {
          // Firm mud clod vibrates rapidly before breaking free into suction!
          it.grip -= dt * (0.9 + factor * 1.4);
          it.ry += dt * 16.0 * factor;
          it.y = state.pileBaseY + it.baseYOffset + Math.sin(performance.now() * 0.06 + i) * 0.008 * factor;
          writeInstanceMatrix(it);
          dirtyKinds[it.kind] = true;
        }
        if (it.grip <= 0 && (dist < radius * 1.15 || factor > 0.25)) {
          it.state = 'sucking';
          it.suckT = 0;
          it.y += 0.025;
          writeInstanceMatrix(it);
          dirtyKinds[it.kind] = true;
        }
      } else if ((toolKey === 'squeegee' || toolKey === 'rinse' || toolKey === 'scrub') && d2 < radius * radius) {
        // Non-vacuum wet tools push loose debris slightly & dissolve soft mud clods slowly
        const dist = Math.sqrt(d2) + 0.001;
        if (it.kind === 'clod' && (toolKey === 'scrub' || toolKey === 'rinse')) {
          it.visScale -= dt * (toolKey === 'rinse' ? 1.8 : 1.1);
          if (it.visScale <= 0.18) {
            it.state = 'gone';
            state.remaining = Math.max(0, state.remaining - 1);
          }
          writeInstanceMatrix(it);
          dirtyKinds[it.kind] = true;
        } else if (toolKey === 'squeegee' && (Math.abs(dirX) + Math.abs(dirZ)) > 0.01) {
          // Squeegee blade shoves un-vacuumed leaves/crumbs forward!
          const push = dt * 2.2;
          it.x += dirX * push;
          it.z += dirZ * push;
          it.ry += dt * 4.0;
          // If shoved off the rug edge, remove cleanly!
          if (Math.abs(it.x) > widthWorld * 0.51 || Math.abs(it.z) > depthWorld * 0.51) {
            it.state = 'gone';
            state.remaining = Math.max(0, state.remaining - 1);
          }
          writeInstanceMatrix(it);
          dirtyKinds[it.kind] = true;
        } else if (toolKey === 'rinse' && dist < radius * 0.85) {
          // High pressure jet blasts lightweight crumbs/leaves away
          it.visScale -= dt * 2.4;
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

  function dispose() {
    leafGeo.dispose();
    clodGeo.dispose();
    crumbGeo.dispose();
    lintGeo.dispose();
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
    dispose
  };
}
