/**
 * 3D Rug Contact Shadows, Multi-Part Whipstitch Binding Collar, Backing Plate & Persian Fringes
 */

export function createRugGeometryBuilders(THREE, { loadTex }) {
  function makeRoundedContactShadowTex(radiusPx = 28) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 512);
    const drawRR = (pad, rad) => {
      g.beginPath();
      g.roundRect(pad, pad, 512 - pad * 2, 512 - pad * 2, rad);
      g.fill();
    };
    // Tight soft ambient grounding penumbra
    g.filter = 'blur(9px)';
    g.fillStyle = 'rgba(20, 17, 14, 0.24)';
    drawRR(28, radiusPx);
    // Crisp dark contact crease directly under the thick rounded wool edge!
    g.filter = 'blur(3px)';
    g.fillStyle = 'rgba(14, 11, 9, 0.56)';
    drawRR(32, radiusPx);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }
  const rectContactCache = new Map();
  function getRoundedContactTex(cornerRadius) {
    const radPx = Math.round(cornerRadius * 480);
    if (!rectContactCache.has(radPx)) {
      rectContactCache.set(radPx, makeRoundedContactShadowTex(radPx));
    }
    return rectContactCache.get(radPx);
  }

  function makeShapedContactShadowTex(alphaImg) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    const tmp = document.createElement('canvas');
    tmp.width = 512; tmp.height = 512;
    const tg = tmp.getContext('2d');
    tg.drawImage(alphaImg, 0, 0, 512, 512);
    const id = tg.getImageData(0, 0, 512, 512);
    for (let i = 0; i < id.data.length; i += 4) {
      const a = id.data[i];
      id.data[i] = 18; id.data[i + 1] = 14; id.data[i + 2] = 11;
      id.data[i + 3] = a;
    }
    tg.putImageData(id, 0, 0);

    g.globalAlpha = 0.28;
    g.filter = 'blur(8px)';
    g.drawImage(tmp, 0, 0);
    g.globalAlpha = 0.58;
    g.filter = 'blur(2.5px)';
    g.drawImage(tmp, 0, 0);
    g.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // Photorealistic Nano Banana Hand-Knotted Cotton Persian Fringe Materials
  let fringeMatPromise = null;
  function loadPersianFringeMaterials() {
    if (fringeMatPromise) return fringeMatPromise;
    fringeMatPromise = Promise.all([
      loadTex('../../assets/textures/persian_fringe_rgba.webp', true, false),
      loadTex('../../assets/textures/persian_fringe_shadow.webp', false, false)
    ]).then(([colorTex, shadowTex]) => {
      [colorTex, shadowTex].forEach(t => {
        t.wrapS = THREE.ClampToEdgeWrapping;
        t.wrapT = THREE.MirroredRepeatWrapping;
        t.repeat.set(1, 3.6);
        t.needsUpdate = true;
      });
      return {
        fringeMat: new THREE.MeshStandardMaterial({
          map: colorTex,
          transparent: true,
          alphaTest: 0.04,
          roughness: 0.94,
          metalness: 0.0,
          side: THREE.DoubleSide
        }),
        shadowMat: new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72
        })
      };
    });
    return fringeMatPromise;
  }

  async function createFringesGroup(w, d) {
    const group = new THREE.Group();
    const { fringeMat, shadowMat } = await loadPersianFringeMaterials();
    const fringeLen = 0.26;

    for (const side of [-1, 1]) {
      // Sloped 3D fringe strip: hand-tied knots tuck right under the red carpet seam and drape smoothly flat onto stone tiles!
      const geo = new THREE.PlaneGeometry(fringeLen, d * 0.96, 10, 1);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const frac = side > 0
          ? (lx + fringeLen * 0.5) / fringeLen
          : (fringeLen * 0.5 - lx) / fringeLen;
        const drapeY = 0.003 + Math.pow(1.0 - frac, 2.4) * 0.020;
        pos.setY(i, drapeY);
      }
      if (side < 0) {
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1.0 - uv.getX(i));
      }
      geo.computeVertexNormals();

      const fringeMesh = new THREE.Mesh(geo, fringeMat);
      fringeMesh.position.set(side * (w * 0.5 + fringeLen * 0.5 - 0.032), 0, 0);
      fringeMesh.receiveShadow = true;
      group.add(fringeMesh);

      const sGeo = new THREE.PlaneGeometry(fringeLen, d * 0.96);
      sGeo.rotateX(-Math.PI / 2);
      if (side < 0) {
        const uv = sGeo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1.0 - uv.getX(i));
      }
      const sMesh = new THREE.Mesh(sGeo, shadowMat);
      sMesh.position.set(side * (w * 0.5 + fringeLen * 0.5 - 0.032), 0.0014, 0.007);
      group.add(sMesh);
    }
    return group;
  }

  // =========================================================
  // 6B. MULTI-PART 3D CARPET EDGE BUILDERS
  //     1) Unified Organic Contour (Rectangular Rounded & Bear Die-Cut)
  //     2) True 3D Undercut Whipstitch Binding Collar (19-ring D-profile)
  //     3) Recessed Dark Woven Anti-Slip Canvas Backing Plate
  // =========================================================
  function organicEdgeDisplacement(x, z, amp) {
    if (!amp) return 0;
    return amp * (
      0.52 * Math.sin(x * 2.15 + z * 1.45 + 0.4) +
      0.30 * Math.cos(x * 4.30 - z * 3.10 + 1.1) +
      0.18 * Math.sin(x * 7.80 + z * 6.20 - 0.7)
    );
  }

  function organicHeightScale(x, z, amp) {
    if (!amp) return 1.0;
    return 1.0 + amp * 2.5 * (
      0.6 * Math.sin(x * 2.7 - z * 1.9 + 0.8) +
      0.4 * Math.cos(x * 5.4 + z * 4.1)
    );
  }

  function buildCanvasBackingMaterial() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#2d2823';
    g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 4) {
      for (let x = 0; x < 64; x += 4) {
        const alt = ((x + y) >> 2) & 1;
        g.fillStyle = alt ? '#3a342e' : '#231f1b';
        g.fillRect(x, y, 3, 3);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 36);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.96,
      metalness: 0.0
    });
  }
  const backingMaterial = buildCanvasBackingMaterial();

  function resampleClosedLoop(rawPts, count) {
    const n = rawPts.length;
    const cum = [0];
    for (let i = 0; i < n; i++) {
      const a = rawPts[i];
      const b = rawPts[(i + 1) % n];
      cum.push(cum[i] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    const total = cum[n];
    const out = [];
    let seg = 0;
    for (let k = 0; k < count; k++) {
      const s = (k / count) * total;
      while (seg < n - 1 && cum[seg + 1] < s) seg++;
      const len = Math.max(1e-7, cum[seg + 1] - cum[seg]);
      const t = (s - cum[seg]) / len;
      const a = rawPts[seg];
      const b = rawPts[(seg + 1) % n];
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
    return out;
  }

  function buildRugContour(rug, bearContourUVs) {
    let pts;
    if (rug.isShaped && bearContourUVs) {
      const raw = bearContourUVs.map(([u, v]) => ({
        x: (u - 0.5) * rug.width,
        z: (0.5 - v) * rug.depth
      }));
      pts = resampleClosedLoop(raw, 520);
    } else {
      // Exact CCW rounded-rectangle perimeter in XZ (+X right, +Z down toward camera)
      const hx = rug.width * 0.5;
      const hz = rug.depth * 0.5;
      const cr = Math.max(0.015, rug.cornerRadius * rug.depth);
      const ix = hx - cr;
      const iz = hz - cr;
      const raw = [];
      const arcSteps = 22;
      const lineStepsX = 130;
      const lineStepsZ = 88;
      // 1. Bottom edge: left -> right (z = +hz)
      for (let i = 0; i < lineStepsX; i++) raw.push({ x: -ix + (2 * ix * i) / lineStepsX, z: hz });
      // 2. Bottom-right corner: angle PI/2 -> 0
      for (let i = 0; i < arcSteps; i++) {
        const a = Math.PI * 0.5 * (1 - i / arcSteps);
        raw.push({ x: ix + Math.cos(a) * cr, z: iz + Math.sin(a) * cr });
      }
      // 3. Right edge: bottom -> top (x = +hx)
      for (let i = 0; i < lineStepsZ; i++) raw.push({ x: hx, z: iz - (2 * iz * i) / lineStepsZ });
      // 4. Top-right corner: angle 0 -> -PI/2
      for (let i = 0; i < arcSteps; i++) {
        const a = -Math.PI * 0.5 * (i / arcSteps);
        raw.push({ x: ix + Math.cos(a) * cr, z: -iz + Math.sin(a) * cr });
      }
      // 5. Top edge: right -> left (z = -hz)
      for (let i = 0; i < lineStepsX; i++) raw.push({ x: ix - (2 * ix * i) / lineStepsX, z: -hz });
      // 6. Top-left corner: angle -PI/2 -> -PI
      for (let i = 0; i < arcSteps; i++) {
        const a = -Math.PI * 0.5 - Math.PI * 0.5 * (i / arcSteps);
        raw.push({ x: -ix + Math.cos(a) * cr, z: -iz + Math.sin(a) * cr });
      }
      // 7. Left edge: top -> bottom (x = -hx)
      for (let i = 0; i < lineStepsZ; i++) raw.push({ x: -hx, z: -iz + (2 * iz * i) / lineStepsZ });
      // 8. Bottom-left corner: angle PI -> PI/2
      for (let i = 0; i < arcSteps; i++) {
        const a = Math.PI - Math.PI * 0.5 * (i / arcSteps);
        raw.push({ x: -ix + Math.cos(a) * cr, z: iz + Math.sin(a) * cr });
      }
      pts = resampleClosedLoop(raw, 640);
    }

    // Verify outward normal winding using centroid dot test (guarantees out = (-tz, tx) points strictly outward!)
    const n = pts.length;
    let cx = 0, cz = 0;
    for (const p of pts) { cx += p.x; cz += p.z; }
    cx /= n; cz /= n;
    let dotCheck = 0;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const next = pts[(i + 1) % n];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      dotCheck += (pts[i].x - cx) * (-tz) + (pts[i].z - cz) * tx;
    }
    if (dotCheck < 0) pts.reverse();

    // Apply gentle organic hand-tufted textile wave along outward normal (breaks laser-straight ruler edges!)
    if (rug.bindingOrganic > 0) {
      const displaced = pts.map((p, i) => {
        const prev = pts[(i - 1 + n) % n];
        const next = pts[(i + 1) % n];
        const tx = next.x - prev.x;
        const tz = next.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        const ox = -tz / len;
        const oz = tx / len;
        const d = organicEdgeDisplacement(p.x, p.z, rug.bindingOrganic);
        return { x: p.x + ox * d, z: p.z + oz * d };
      });
      pts = displaced;
    }

    // Compute smooth tangents, outward normals, curvature & cumulative arc length
    const stations = [];
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const next = pts[(i + 1) % n];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      const utx = tx / tLen;
      const utz = tz / tLen;
      const ox = -utz;
      const oz = utx;
      if (i > 0) {
        acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      }
      stations.push({ x: pts[i].x, z: pts[i].z, tx: utx, tz: utz, ox, oz, arcLen: acc });
    }
    const totalArcLen = acc + Math.hypot(pts[0].x - pts[n - 1].x, pts[0].z - pts[n - 1].z);

    // Light normal smoothing pass for concave niches (e.g., bear ears & sprout)
    if (rug.isShaped) {
      for (let pass = 0; pass < 2; pass++) {
        const nextO = stations.map((s, i) => {
          const p = stations[(i - 1 + n) % n];
          const q = stations[(i + 1) % n];
          const ox = s.ox * 0.5 + (p.ox + q.ox) * 0.25;
          const oz = s.oz * 0.5 + (p.oz + q.oz) * 0.25;
          const l = Math.hypot(ox, oz) || 1;
          return [ox / l, oz / l];
        });
        for (let i = 0; i < n; i++) {
          stations[i].ox = nextO[i][0];
          stations[i].oz = nextO[i][1];
          stations[i].tx = nextO[i][1];
          stations[i].tz = -nextO[i][0];
        }
      }
    }

    // Compute local curvature (for concave self-overlap prevention) & interior border albedo UV
    const insetDist = rug.bindingRadius * (rug.isShaped ? 1.45 : 1.55);
    for (let i = 0; i < n; i++) {
      const s = stations[i];
      const prev = stations[(i - 1 + n) % n];
      const next = stations[(i + 1) % n];
      const ds = Math.hypot(next.x - prev.x, next.z - prev.z) || 0.01;
      // Signed curvature: positive on convex corners, negative on concave valleys
      const dOx = next.ox - prev.ox;
      const dOz = next.oz - prev.oz;
      s.kappa = (dOx * s.tx + dOz * s.tz) / ds;

      const inX = s.x - s.ox * insetDist;
      const inZ = s.z - s.oz * insetDist;
      s.rugU = Math.max(0.012, Math.min(0.988, inX / rug.width + 0.5));
      s.rugV = Math.max(0.012, Math.min(0.988, -inZ / rug.depth + 0.5));
      s.heightScale = organicHeightScale(s.x, s.z, rug.bindingOrganic);
      // On Persian rugs, left/right fringe ends have a slimmer woven heading so fringes tuck cleanly underneath
      s.fringeEndFactor = rug.hasFringe ? Math.max(0, Math.min(1, (Math.abs(s.ox) - 0.55) / 0.35)) : 0;
    }

    return { stations, totalArcLen };
  }

  function buildBindingCollarGeometry(rug, contour) {
    const { stations, totalArcLen } = contour;
    const N = stations.length;

    // 19-point gravity-settled plump D-shaped whipstitch cross-section:
    // [radialFrac (of bindingRadius), heightFrac (of thickness), vCoord (0=floor tuck .. 1=inner pile anchor)]
    const PROFILE = [
      [-0.78, 0.015, 0.00],
      [-0.45, 0.025, 0.05],
      [-0.08, 0.060, 0.11],
      [ 0.32, 0.125, 0.17],
      [ 0.66, 0.215, 0.23],
      [ 0.89, 0.325, 0.29],
      [ 0.99, 0.445, 0.36],
      [ 0.98, 0.575, 0.43],
      [ 0.88, 0.705, 0.50],
      [ 0.70, 0.825, 0.57],
      [ 0.44, 0.925, 0.64],
      [ 0.14, 0.995, 0.70],
      [-0.16, 1.022, 0.76],
      [-0.44, 1.002, 0.81],
      [-0.68, 0.945, 0.86],
      [-0.88, 0.855, 0.91],
      [-1.05, 0.740, 0.95],
      [-1.20, 0.580, 0.98],
      [-1.32, 0.380, 1.00]
    ];
    const M = PROFILE.length;

    // Precompute analytical 2D profile normals in (radial, height) space
    const profN = PROFILE.map((_, k) => {
      const k0 = Math.max(0, k - 1);
      const k1 = Math.min(M - 1, k + 1);
      const dr = (PROFILE[k1][0] - PROFILE[k0][0]) * rug.bindingRadius;
      const dy = (PROFILE[k1][1] - PROFILE[k0][1]) * rug.thickness;
      // Outward normal for bottom->outer->top->inner profile is (+dy, -dr)
      const len = Math.hypot(dy, dr) || 1;
      return [dy / len, -dr / len];
    });

    // Exact integer number of overlock texture tiles around loop -> 100% seamless loop closure!
    const totalTiles = Math.max(6, Math.round(totalArcLen * rug.bindingStitchFreq));

    const vertCount = (N + 1) * M;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const tangents = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const rugUvs = new Float32Array(vertCount * 2);
    const profileYs = new Float32Array(vertCount);

    let vi = 0;
    for (let i = 0; i <= N; i++) {
      const s = stations[i % N];
      const u = i === N ? totalTiles : (s.arcLen / totalArcLen) * totalTiles;
      const radScale = 1.0 - s.fringeEndFactor * 0.28;
      const R = rug.bindingRadius * radScale;
      const concaveClamp = s.kappa < 0 ? 1.0 / (1.0 + Math.min(2.0, -s.kappa * R * 1.5)) : 1.0;

      for (let k = 0; k < M; k++) {
        let rFrac = PROFILE[k][0];
        if (rFrac < 0) rFrac *= concaveClamp;
        const yFrac = PROFILE[k][1] * s.heightScale * (1.0 - s.fringeEndFactor * 0.14);
        const v = PROFILE[k][2];

        const px = s.x + s.ox * (rFrac * R);
        const pz = s.z + s.oz * (rFrac * R);
        const py = 0.0012 + yFrac * rug.thickness;

        const nr = profN[k][0];
        const ny = profN[k][1];
        const nx = s.ox * nr;
        const nz = s.oz * nr;
        const nLen = Math.hypot(nx, ny, nz) || 1;

        positions[vi * 3]     = px;
        positions[vi * 3 + 1] = py;
        positions[vi * 3 + 2] = pz;

        normals[vi * 3]     = nx / nLen;
        normals[vi * 3 + 1] = ny / nLen;
        normals[vi * 3 + 2] = nz / nLen;

        tangents[vi * 3]     = s.tx;
        tangents[vi * 3 + 1] = 0;
        tangents[vi * 3 + 2] = s.tz;

        uvs[vi * 2]     = u;
        uvs[vi * 2 + 1] = v;

        rugUvs[vi * 2]     = s.rugU;
        rugUvs[vi * 2 + 1] = s.rugV;

        profileYs[vi] = yFrac;
        vi++;
      }
    }

    const indices = [];
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < M - 1; k++) {
        const a = i * M + k;
        const b = (i + 1) * M + k;
        const c = (i + 1) * M + (k + 1);
        const d = i * M + (k + 1);
        indices.push(a, b, c, a, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aRugUv', new THREE.BufferAttribute(rugUvs, 2));
    geo.setAttribute('aProfileY', new THREE.BufferAttribute(profileYs, 1));
    geo.setIndex(indices);
    return geo;
  }

  function buildBackingMesh(rug, contour) {
    const { stations } = contour;
    // Inset cleanly under the overhanging wool belly so peeking from low angles reveals real dark canvas backing!
    const inset = rug.bindingRadius * 0.58;
    const stride = Math.max(1, Math.floor(stations.length / 180));
    const shape = new THREE.Shape();
    let started = false;
    for (let i = 0; i < stations.length; i += stride) {
      const s = stations[i];
      const bx = s.x - s.ox * inset;
      const bz = s.z - s.oz * inset;
      // rotateX(-PI/2) maps (x, y, z) -> (x, z, -y), so shape y = -bz maps back to +bz!
      if (!started) {
        shape.moveTo(bx, -bz);
        started = true;
      } else {
        shape.lineTo(bx, -bz);
      }
    }
    shape.closePath();

    const backingH = Math.min(0.014, rug.thickness * 0.24);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: backingH, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, backingMaterial);
    mesh.position.y = 0.001;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.sharedMaterial = true;
    return mesh;
  }


  return {
    backingMaterial,
    makeRoundedContactShadowTex,
    getRoundedContactTex,
    makeShapedContactShadowTex,
    createFringesGroup,
    organicEdgeDisplacement,
    buildRugContour,
    buildBindingCollarGeometry,
    buildBackingMesh
  };
}
