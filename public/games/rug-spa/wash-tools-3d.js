// =========================================================
// COZY CLEAN HOUSE — Step 3: 3D Hero Wash Tools, Live Spray Particles & Floor Drain Runoff
// =========================================================

export function createWashTools3D(THREE, scene) {
  const root = new THREE.Group();
  root.visible = false;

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

  // 0. 🧹 Cordless Transparent-Head Carpet Vacuum (with spinning roller brush & soft dust-reveal LED!)
  const vacuumGroup = new THREE.Group();
  const clearPlasticMat = new THREE.MeshStandardMaterial({
    color: 0xeaf4fa,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.52
  });
  const ledStripMat = new THREE.MeshBasicMaterial({
    color: 0xcfffe8,
    transparent: true,
    opacity: 0.92
  });
  const ledFloorMat = new THREE.MeshBasicMaterial({
    color: 0xb8ffe0,
    transparent: true,
    opacity: 0.18,
    depthWrite: false
  });

  // Wide low-profile vacuum shoe body (perpendicular to stroke Z!)
  const vBase = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.22, 0.88), creamBodyMat);
  vBase.position.set(0, 0.15, 0);
  vBase.castShadow = true;
  vacuumGroup.add(vBase);

  // Translucent top roller chamber window so you can see the spinning brush roller!
  const vWindow = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.14, 0.56), clearPlasticMat);
  vWindow.position.set(0, 0.29, 0.08);
  vacuumGroup.add(vWindow);

  // Visibly spinning soft-fluffy roller bar inside the head!
  const vacRoller = new THREE.Group();
  vacRoller.position.set(0, 0.13, 0.10);
  const rollerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.04, 16), tealAccentMat);
  rollerCore.rotation.z = Math.PI / 2;
  vacRoller.add(rollerCore);
  // Spiral contrast bristle stripes so high-speed rotation reads clearly!
  for (let i = -3; i <= 3; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.04), bristleMat);
    stripe.position.set(i * 0.28, 0, 0);
    stripe.rotation.x = i * 0.65;
    vacRoller.add(stripe);
  }
  vacuumGroup.add(vacRoller);

  // Front dust-reveal LED strip + soft mint floor beam right in front of the nozzle!
  const ledBar = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.035, 0.04), ledStripMat);
  ledBar.position.set(0, 0.10, 0.44);
  vacuumGroup.add(ledBar);

  const ledBeamGeo = new THREE.PlaneGeometry(2.25, 0.85);
  ledBeamGeo.rotateX(-Math.PI / 2);
  const ledBeam = new THREE.Mesh(ledBeamGeo, ledFloorMat);
  ledBeam.position.set(0, 0.012, 0.86);
  vacuumGroup.add(ledBeam);

  // Articulated brass neck joint + sleek metallic wand sweeping back
  const vJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.30, 18), brassMat);
  vJoint.position.set(0, 0.34, -0.34);
  vJoint.rotation.x = -0.58;
  vJoint.castShadow = true;
  vacuumGroup.add(vJoint);

  const vWand = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 1.38, 18), steelMat);
  vWand.position.set(0, 0.94, -0.76);
  vWand.rotation.x = -0.62;
  vWand.castShadow = true;
  vacuumGroup.add(vWand);
  root.add(vacuumGroup);

  // 1. 🫧 Pressurized Foam Cannon Sprayer
  const foamGroup = new THREE.Group();
  const fGuide = new THREE.Mesh(guideRingGeo, guideMat);
  fGuide.position.y = 0.008;
  foamGroup.add(fGuide);

  const fCan = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.72, 22), creamBodyMat);
  fCan.position.set(0, 0.92, -0.35);
  fCan.rotation.x = 0.45;
  fCan.castShadow = true;
  foamGroup.add(fCan);

  const fNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.24, 16), brassMat);
  fNeck.position.set(0, 0.60, -0.18);
  fNeck.rotation.x = 0.45;
  foamGroup.add(fNeck);

  const fNozzle = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 18), tealAccentMat);
  fNozzle.position.set(0, 0.42, -0.09);
  fNozzle.rotation.x = Math.PI + 0.45;
  fNozzle.castShadow = true;
  foamGroup.add(fNozzle);

  // Translucent foam spray cone when pressing
  const foamConeMat = new THREE.MeshBasicMaterial({
    color: 0xf8fbff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const foamCone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.42, 22, 1, true), foamConeMat);
  foamCone.position.set(0, 0.20, 0.0);
  foamGroup.add(foamCone);
  root.add(foamGroup);

  // 2. 🌀 Spinning Electric Rotary Scrubber
  const scrubGroup = new THREE.Group();
  const sGuide = new THREE.Mesh(guideRingGeo, guideMat);
  sGuide.position.y = 0.008;
  scrubGroup.add(sGuide);

  const spinDisc = new THREE.Group();
  const bristlePad = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.92, 0.20, 32), bristleMat);
  bristlePad.position.y = 0.10;
  bristlePad.castShadow = true;
  spinDisc.add(bristlePad);
  const markMat = new THREE.MeshStandardMaterial({ color: 0xc2b299, roughness: 0.9 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tuft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.21, 10), markMat);
    tuft.position.set(Math.cos(a) * 0.56, 0.10, Math.sin(a) * 0.56);
    spinDisc.add(tuft);
  }
  scrubGroup.add(spinDisc);

  const sHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.88, 0.22, 32), steelMat);
  sHousing.position.y = 0.28;
  sHousing.castShadow = true;
  scrubGroup.add(sHousing);

  const sCap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 0.24, 24), creamBodyMat);
  sCap.position.y = 0.48;
  sCap.castShadow = true;
  scrubGroup.add(sCap);

  const sHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 1.05, 16), woodMat);
  sHandle.position.set(0, 0.95, -0.34);
  sHandle.rotation.x = -0.58;
  sHandle.castShadow = true;
  scrubGroup.add(sHandle);
  root.add(scrubGroup);

  // 3. 🪒 Wide Brushed-Steel Carpet Squeegee Blade (perpendicular to stroke Z!)
  const squeegeeGroup = new THREE.Group();
  const bladeRubber = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.16, 0.075), darkRubberMat);
  bladeRubber.position.set(0, 0.08, 0);
  bladeRubber.castShadow = true;
  squeegeeGroup.add(bladeRubber);

  const bladeClamp = new THREE.Mesh(new THREE.BoxGeometry(2.60, 0.14, 0.13), steelMat);
  bladeClamp.position.set(0, 0.21, 0);
  bladeClamp.castShadow = true;
  squeegeeGroup.add(bladeClamp);

  const sqCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.24, 16), brassMat);
  sqCollar.position.set(0, 0.34, -0.05);
  sqCollar.rotation.x = -0.52;
  squeegeeGroup.add(sqCollar);

  const sqPole = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 1.25, 16), woodMat);
  sqPole.position.set(0, 0.88, -0.40);
  sqPole.rotation.x = -0.56;
  sqPole.castShadow = true;
  squeegeeGroup.add(sqPole);
  root.add(squeegeeGroup);

  // 4. 🚿 Chrome High-Pressure Fan-Jet Washer Wand
  const rinseGroup = new THREE.Group();
  const rLance = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 1.35, 14), steelMat);
  rLance.position.set(0, 0.94, -0.44);
  rLance.rotation.x = -0.68;
  rLance.castShadow = true;
  rinseGroup.add(rLance);

  const rTip = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.14, 16), brassMat);
  rTip.position.set(0, 0.45, -0.08);
  rTip.rotation.x = -0.68;
  rinseGroup.add(rTip);

  const jetFanMat = new THREE.MeshBasicMaterial({
    color: 0xdff4ff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const jetFanGeo = new THREE.PlaneGeometry(1.75, 0.56);
  const jetFan = new THREE.Mesh(jetFanGeo, jetFanMat);
  jetFan.position.set(0, 0.22, 0.0);
  rinseGroup.add(jetFan);
  root.add(rinseGroup);

  // 5. 💨 Cozy Warm Spa Air Dryer Nozzle
  const dryerGroup = new THREE.Group();
  const dGuide = new THREE.Mesh(guideRingGeo, new THREE.MeshBasicMaterial({
    color: 0xffd29d,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  }));
  dGuide.position.y = 0.008;
  dryerGroup.add(dGuide);

  const dBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.72, 24), creamBodyMat);
  dBody.position.set(0, 0.80, -0.28);
  dBody.rotation.x = 0.62;
  dBody.castShadow = true;
  dryerGroup.add(dBody);

  const dRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 12, 28), brassMat);
  dRing.position.set(0, 0.52, -0.08);
  dRing.rotation.x = Math.PI / 2 + 0.62;
  dryerGroup.add(dRing);

  const dHeatMat = new THREE.MeshBasicMaterial({
    color: 0xffdfb0,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const dHeatCone = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.48, 22, 1, true), dHeatMat);
  dHeatCone.position.set(0, 0.25, 0.0);
  dryerGroup.add(dHeatCone);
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
  scene.add(particles);

  let pCursor = 0;
  function spawnParticles(toolKey, wx, wy, wz, dirX, dirZ, count = 3) {
    if (toolKey === 'vacuum') {
      pMat.color.setHex(0xe5ddd0);
      pMat.size = 0.085;
    } else if (toolKey === 'foam') {
      pMat.color.setHex(0xffffff);
      pMat.size = 0.16;
    } else if (toolKey === 'rinse') {
      pMat.color.setHex(0xdcf4ff);
      pMat.size = 0.11;
    } else if (toolKey === 'scrub') {
      pMat.color.setHex(0xeadfd2);
      pMat.size = 0.13;
    } else if (toolKey === 'dryer') {
      pMat.color.setHex(0xffe6bd);
      pMat.size = 0.12;
    } else {
      pMat.color.setHex(0xc8b59e);
      pMat.size = 0.12;
    }

    for (let k = 0; k < count; k++) {
      const i = pCursor;
      pCursor = (pCursor + 1) % MAX_P;
      const a = Math.random() * Math.PI * 2;
      const spread = toolKey === 'vacuum' ? 0.36 : (toolKey === 'rinse' ? 0.22 : 0.30);
      const ox = Math.cos(a) * Math.random() * spread;
      const oz = Math.sin(a) * Math.random() * spread;
      pPos[i * 3]     = wx + ox;
      pPos[i * 3 + 1] = wy + (toolKey === 'foam' || toolKey === 'rinse' ? 0.22 : 0.03);
      pPos[i * 3 + 2] = wz + oz;

      if (toolKey === 'vacuum') {
        // Fine sunlit dust motes pulled INWARD and UPWARD into the vacuum intake!
        pVel[i * 3]     = -ox * 3.6;
        pVel[i * 3 + 1] = 0.65 + Math.random() * 0.55;
        pVel[i * 3 + 2] = -oz * 3.6;
        pGravity[i] = 0.0;
      } else if (toolKey === 'foam' || toolKey === 'rinse') {
        const spd = toolKey === 'rinse' ? 1.5 : 0.9;
        pVel[i * 3]     = Math.cos(a) * (0.25 + Math.random() * 0.55);
        pVel[i * 3 + 1] = -spd * (0.5 + Math.random() * 0.5);
        pVel[i * 3 + 2] = Math.sin(a) * (0.25 + Math.random() * 0.55);
        pGravity[i] = 2.8;
      } else if (toolKey === 'dryer') {
        pVel[i * 3]     = Math.cos(a) * (0.45 + Math.random() * 0.6);
        pVel[i * 3 + 1] = 0.32 + Math.random() * 0.35;
        pVel[i * 3 + 2] = Math.sin(a) * (0.45 + Math.random() * 0.6);
        pGravity[i] = 0.6;
      } else {
        pVel[i * 3]     = dirX * 0.8 + Math.cos(a) * 0.55;
        pVel[i * 3 + 1] = 0.55 + Math.random() * 0.55;
        pVel[i * 3 + 2] = dirZ * 0.8 + Math.sin(a) * 0.55;
        pGravity[i] = 2.8;
      }
      pLife[i] = 0;
      pMaxLife[i] = toolKey === 'vacuum' ? (0.14 + Math.random() * 0.14) : (0.22 + Math.random() * 0.22);
    }
  }

  function updateParticles(dt) {
    let anyAlive = false;
    for (let i = 0; i < MAX_P; i++) {
      if (pLife[i] < pMaxLife[i]) {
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
    if (anyAlive) {
      pGeo.attributes.position.needsUpdate = true;
    }
  }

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
    vacuumGroup.visible = toolKey === 'vacuum';
    foamGroup.visible = toolKey === 'foam';
    scrubGroup.visible = toolKey === 'scrub';
    squeegeeGroup.visible = toolKey === 'squeegee';
    rinseGroup.visible = toolKey === 'rinse';
    dryerGroup.visible = toolKey === 'dryer';
    const visible = Boolean(
      vacuumGroup.visible || foamGroup.visible || scrubGroup.visible || squeegeeGroup.visible || rinseGroup.visible || dryerGroup.visible
    );
    root.scale.setScalar(radiusWorld);
    if (!visible) root.visible = false;
    return visible;
  }

  function updateToolAnim(toolKey, pressing, dt) {
    if (toolKey === 'vacuum') {
      vacRoller.rotation.x += dt * (pressing ? 26.0 : 4.5);
      ledFloorMat.opacity += ((pressing ? 0.24 : 0.14) - ledFloorMat.opacity) * Math.min(1, dt * 10);
    }
    if (toolKey === 'scrub') {
      spinDisc.rotation.y += dt * (pressing ? 18.0 : 2.5);
    }
    const coneTarget = pressing ? 0.34 : 0.0;
    foamConeMat.opacity += ((toolKey === 'foam' ? coneTarget : 0) - foamConeMat.opacity) * Math.min(1, dt * 14);
    jetFanMat.opacity += ((toolKey === 'rinse' ? (pressing ? 0.44 : 0) : 0) - jetFanMat.opacity) * Math.min(1, dt * 16);
    dHeatMat.opacity += ((toolKey === 'dryer' ? (pressing ? 0.24 : 0) : 0) - dHeatMat.opacity) * Math.min(1, dt * 12);
  }

  return {
    root,
    setActiveWashTool,
    updateToolAnim,
    spawnParticles,
    updateParticles,
    updateRunoff
  };
}
