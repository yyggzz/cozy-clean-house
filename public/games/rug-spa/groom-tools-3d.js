/**
 * 3D Nap Grooming Tool Visuals (Palm Aura, Scandinavian Beechwood Brush & Japanese Hinoki Comb)
 */

export function createGroomTools3D(THREE, scene) {
  const root = new THREE.Group();
  root.visible = false;

  // 1. Palm Soft Feathered Oval Touch Aura (matches natural sweeping palm footprint, no rigid circle!)
  const palmGroup = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(0.84, 1.0, 48);
  ringGeo.rotateX(-Math.PI / 2);

  const palmCanvas = document.createElement('canvas');
  palmCanvas.width = 128; palmCanvas.height = 128;
  const pg = palmCanvas.getContext('2d');
  const grad = pg.createRadialGradient(64, 64, 2, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(255, 248, 240, 0.36)');
  grad.addColorStop(0.38, 'rgba(255, 245, 234, 0.18)');
  grad.addColorStop(0.72, 'rgba(255, 244, 234, 0.05)');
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
    opacity: 0.65,
    depthWrite: false
  });
  const innerDisc = new THREE.Mesh(discGeo, discMat);
  innerDisc.scale.set(0.96, 1.0, 1.22);
  palmGroup.add(innerDisc);
  root.add(palmGroup);

  // 2. Scandinavian Beechwood & Brass Boar-Bristle Spa Brush
  const brushGroup = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xd8a66e,
    roughness: 0.44,
    metalness: 0.04
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9b36c,
    roughness: 0.28,
    metalness: 0.82
  });
  const bristleMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead8,
    roughness: 0.88,
    metalness: 0.0
  });

  // Soft radius guide ring underneath
  const bGuide = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  }));
  bGuide.position.y = 0.005;
  brushGroup.add(bGuide);

  // Bristle pad (dense natural cream boar bristles)
  const bristleGeo = new THREE.CylinderGeometry(0.76, 0.84, 0.24, 32);
  bristleGeo.scale(1.0, 1.0, 0.72);
  const bristleMesh = new THREE.Mesh(bristleGeo, bristleMat);
  bristleMesh.position.y = 0.13;
  bristleMesh.castShadow = true;
  brushGroup.add(bristleMesh);

  // Brushed brass accent collar
  const collarGeo = new THREE.CylinderGeometry(0.79, 0.77, 0.06, 32);
  collarGeo.scale(1.0, 1.0, 0.74);
  const collarMesh = new THREE.Mesh(collarGeo, brassMat);
  collarMesh.position.y = 0.27;
  collarMesh.castShadow = true;
  brushGroup.add(collarMesh);

  // Ergonomic domed beechwood brush back
  const backGeo = new THREE.SphereGeometry(0.80, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.56);
  backGeo.scale(1.0, 0.46, 0.74);
  const backMesh = new THREE.Mesh(backGeo, woodMat);
  backMesh.position.y = 0.28;
  backMesh.castShadow = true;
  brushGroup.add(backMesh);

  // Carved top grip ridge
  const gripGeo = new THREE.CapsuleGeometry(0.14, 0.52, 8, 16);
  gripGeo.rotateZ(Math.PI / 2);
  const gripMesh = new THREE.Mesh(gripGeo, woodMat);
  gripMesh.position.set(0, 0.60, 0);
  gripMesh.castShadow = true;
  brushGroup.add(gripMesh);
  root.add(brushGroup);

  // 3. Japanese Hinoki Wood Carpet Groomer Comb (wide-tooth perpendicular rake)
  const combGroup = new THREE.Group();
  const hinokiMat = new THREE.MeshStandardMaterial({
    color: 0xe6c396,
    roughness: 0.42,
    metalness: 0.03
  });
  const toothMat = new THREE.MeshStandardMaterial({
    color: 0xc28a52,
    roughness: 0.48,
    metalness: 0.06
  });

  const cGuide = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.36,
    depthWrite: false
  }));
  cGuide.position.y = 0.005;
  combGroup.add(cGuide);

  // Comb spine bar (perpendicular to stroke Z-axis -> spans X!)
  const spine = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 0.16), hinokiMat);
  spine.position.set(0, 0.30, 0);
  spine.castShadow = true;
  combGroup.add(spine);

  // Brass ferrule strip
  const ferrule = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.045, 0.17), brassMat);
  ferrule.position.set(0, 0.21, 0);
  combGroup.add(ferrule);

  // 11 sculpted wooden groomer teeth
  const toothGeo = new THREE.CylinderGeometry(0.036, 0.022, 0.24, 10);
  for (let i = -5; i <= 5; i++) {
    const tooth = new THREE.Mesh(toothGeo, toothMat);
    tooth.position.set(i * 0.155, 0.11, 0);
    tooth.castShadow = true;
    combGroup.add(tooth);
  }

  // Angled ergonomic handle sweeping gently up & back
  const handleGeo = new THREE.CylinderGeometry(0.068, 0.092, 0.92, 16);
  const handle = new THREE.Mesh(handleGeo, hinokiMat);
  handle.position.set(0, 0.68, -0.34);
  handle.rotation.x = -0.68;
  handle.castShadow = true;
  combGroup.add(handle);
  root.add(combGroup);

  scene.add(root);
  return { root, palmGroup, brushGroup, combGroup, discMat };
}
