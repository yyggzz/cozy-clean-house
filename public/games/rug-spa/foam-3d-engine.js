// =========================================================
// COZY CLEAN HOUSE — Topic 1 (v4): Crisp Photorealistic 3D Cloud-Puff Soap Foam Engine
// Fixes every trace of "blurry fog / smoke / glitter dust" via a 4-layer GPU architecture:
//   Layer 0 (shadowMesh) : Clean warm-soft directional cast shadow onto BOTH the rug AND oak/tile floor
//   Layer 1 (foamMesh)   : Crisp scalloped-edge creamy under-blanket (ZERO foggy alpha haze, ZERO muddy grey!)
//   Layer 2 (puffsMesh)  : 1,900 overlapping plump 3D organic foam cloud-lobes (real 3D rounded overhangs,
//                          luminous glacier-pearl subsurface scattering, crisp wet micro-bubble gloss!)
//   Layer 3 (bubblesMesh): 2,800 crisp glossy hollow translucent soap bubbles nestled in crevices & edges!
// All 4 layers share WASH_PAD extended canvas so foam tumbles & spills naturally OVER rug edges onto the floor!
// =========================================================

let sharedFoamTextures = null;

function getSharedFoamTextures(THREE) {
  if (sharedFoamTextures) return sharedFoamTextures;
  const loader = new THREE.TextureLoader();
  const load = (url, isColor) => {
    const t = loader.load(url);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  sharedFoamTextures = {
    albedo: load('../../assets/textures/wash/foam_albedo.webp?v=2', true),
    normal: load('../../assets/textures/wash/foam_normal.webp?v=2', false),
    height: load('../../assets/textures/wash/foam_height.webp?v=2', false)
  };
  return sharedFoamTextures;
}

// Shared elevation & smooth foam-density helpers across all 4 layers
const SHARED_FOAM_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float vNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float roundedBoxSDF(vec2 p, vec2 halfExt, float r) {
    vec2 q = abs(p) - halfExt + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  // Smooth rug-to-floor surface elevation so foam puffs drape & tumble over the rug edge onto the studio floor!
  float sampleSurfaceElevation(vec2 canvasUv, out float outOnRug) {
    float span = max(0.05, 1.0 - 2.0 * uWashPad);
    vec2 rugUv = (canvasUv - vec2(uWashPad)) / span;
    float onRug = 0.0;
    if (uIsShaped > 0.5) {
      if (rugUv.x >= 0.0 && rugUv.x <= 1.0 && rugUv.y >= 0.0 && rugUv.y <= 1.0) {
        onRug = smoothstep(0.14, 0.62, texture2D(uAlpha, rugUv).r);
      }
    } else {
      vec2 p = (rugUv - 0.5) * vec2(uAspect, 1.0);
      float sd = roundedBoxSDF(p, vec2(uAspect * 0.5, 0.5), uCornerRadius);
      onRug = 1.0 - smoothstep(-0.020, 0.026, sd);
    }
    outOnRug = onRug;
    return mix(0.002, uPileBaseY, onRug);
  }

  float sampleSmoothFoam(vec2 uv, float texel) {
    float t = texel * 1.65;
    float c = texture2D(uWashMap, uv).g * 0.32;
    c += (
      texture2D(uWashMap, uv + vec2( t, 0.0)).g +
      texture2D(uWashMap, uv + vec2(-t, 0.0)).g +
      texture2D(uWashMap, uv + vec2(0.0,  t)).g +
      texture2D(uWashMap, uv + vec2(0.0, -t)).g
    ) * 0.12;
    c += (
      texture2D(uWashMap, uv + vec2( t,  t)).g +
      texture2D(uWashMap, uv + vec2(-t,  t)).g +
      texture2D(uWashMap, uv + vec2( t, -t)).g +
      texture2D(uWashMap, uv + vec2(-t, -t)).g
    ) * 0.05;
    return c;
  }

  // Smooth base cushion height underneath the overlapping 3D cloud-puff lobes
  float computeBaseFoamHeight(vec2 uv, vec2 worldXZ, float texel, out float outFoam) {
    float f = sampleSmoothFoam(uv, texel);
    outFoam = f;
    if (f < 0.01) return 0.0;
    float n1 = vNoise(worldXZ * 4.0 + vec2(1.7, 2.9));
    float baseH = smoothstep(0.06, 0.28, f) * 0.018
                + pow(clamp(f, 0.0, 1.0), 1.25) * 0.052
                + smoothstep(0.62, 1.0, f) * 0.026;
    return baseH * (0.86 + n1 * 0.24);
  }
`;

// =========================================================
// LAYER 0: CLEAN GROUNDED DIRECTIONAL DROP SHADOW SKIRT
// =========================================================
const SHADOW_VERT = /* glsl */ `
  uniform sampler2D uAlpha;
  uniform float uWashPad;
  uniform float uIsShaped;
  uniform float uAspect;
  uniform float uCornerRadius;
  uniform float uPileBaseY;

  varying vec2 vUv;
  varying float vOnRug;

  float roundedBoxSDF(vec2 p, vec2 halfExt, float r) {
    vec2 q = abs(p) - halfExt + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vUv = uv;
    float span = max(0.05, 1.0 - 2.0 * uWashPad);
    vec2 rugUv = (uv - vec2(uWashPad)) / span;
    float onRug = 0.0;
    if (uIsShaped > 0.5) {
      if (rugUv.x >= 0.0 && rugUv.x <= 1.0 && rugUv.y >= 0.0 && rugUv.y <= 1.0) {
        onRug = smoothstep(0.14, 0.62, texture2D(uAlpha, rugUv).r);
      }
    } else {
      vec2 p = (rugUv - 0.5) * vec2(uAspect, 1.0);
      float sd = roundedBoxSDF(p, vec2(uAspect * 0.5, 0.5), uCornerRadius);
      onRug = 1.0 - smoothstep(-0.020, 0.026, sd);
    }
    vOnRug = onRug;
    vec3 pos = position;
    pos.y += mix(0.0020, uPileBaseY + 0.0016, onRug);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const SHADOW_FRAG = /* glsl */ `
  uniform sampler2D uWashMap;
  uniform vec2 uExtWorldSize;
  uniform vec3 uLightDir;
  uniform float uInspectMode;

  varying vec2 vUv;
  varying float vOnRug;

  void main() {
    if (uInspectMode > 0.5) discard;
    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec2 shiftWorld = -L.xz * 0.058;
    vec2 shiftUv = vec2(shiftWorld.x / max(uExtWorldSize.x, 0.1), -shiftWorld.y / max(uExtWorldSize.y, 0.1));

    float fHere = texture2D(uWashMap, vUv).g;
    float fCast = texture2D(uWashMap, clamp(vUv - shiftUv, vec2(0.002), vec2(0.998))).g;
    float fCastFar = texture2D(uWashMap, clamp(vUv - shiftUv * 1.55, vec2(0.002), vec2(0.998))).g;

    float castShadow = smoothstep(0.16, 0.66, fCast) * 0.72 + smoothstep(0.28, 0.80, fCastFar) * 0.28;
    float contactShadow = smoothstep(0.14, 0.48, fHere);
    float floorBoost = mix(0.96, 0.56, vOnRug);
    float shadowAlpha = clamp((castShadow * 0.30 + contactShadow * 0.15) * floorBoost, 0.0, 0.38);

    if (shadowAlpha < 0.01) discard;
    vec3 shadowCol = vec3(0.13, 0.11, 0.10);
    gl_FragColor = vec4(shadowCol, shadowAlpha);
  }
`;

// =========================================================
// LAYER 1: CRISP SCALLOPED CREAMY UNDER-BLANKET (ZERO FOGGY HAZE!)
// Fills deep gaps beneath the 1,900 overlapping 3D cloud-puff lobes with a razor-clean bubbly edge!
// =========================================================
const BASE_VERT = /* glsl */ `
  uniform sampler2D uWashMap;
  uniform sampler2D uAlpha;
  uniform float uWashTexSize;
  uniform float uWashPad;
  uniform float uIsShaped;
  uniform float uAspect;
  uniform float uCornerRadius;
  uniform float uPileBaseY;
  uniform vec2 uExtWorldSize;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vSmoothFoam;
  varying vec3 vMacroNormal;

  ${SHARED_FOAM_GLSL}

  void main() {
    vUv = uv;
    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec4 baseWorld = modelMatrix * vec4(position, 1.0);
    vec2 wXZ = baseWorld.xz;

    float onRug;
    float surfY = sampleSurfaceElevation(uv, onRug);
    float fC;
    float hC = computeBaseFoamHeight(uv, wXZ, texel, fC);
    vSmoothFoam = fC;

    float stepW = 0.04;
    vec2 stepUv = vec2(stepW / max(uExtWorldSize.x, 0.1), stepW / max(uExtWorldSize.y, 0.1));
    float fTmp, rTmp;
    float yL = sampleSurfaceElevation(uv - vec2(stepUv.x, 0.0), rTmp) + computeBaseFoamHeight(uv - vec2(stepUv.x, 0.0), wXZ - vec2(stepW, 0.0), texel, fTmp);
    float yR = sampleSurfaceElevation(uv + vec2(stepUv.x, 0.0), rTmp) + computeBaseFoamHeight(uv + vec2(stepUv.x, 0.0), wXZ + vec2(stepW, 0.0), texel, fTmp);
    float yD = sampleSurfaceElevation(uv - vec2(0.0, stepUv.y), rTmp) + computeBaseFoamHeight(uv - vec2(0.0, stepUv.y), wXZ + vec2(0.0, stepW), texel, fTmp);
    float yU = sampleSurfaceElevation(uv + vec2(0.0, stepUv.y), rTmp) + computeBaseFoamHeight(uv + vec2(0.0, stepUv.y), wXZ - vec2(0.0, stepW), texel, fTmp);

    float dHx = (yR - yL) / max(2.0 * stepW, 1e-4);
    float dHz = (yD - yU) / max(2.0 * stepW, 1e-4);
    vMacroNormal = normalize(vec3(-dHx, 1.0, -dHz) + vec3(0.0, 1e-5, 0.0));

    vec3 pos = position;
    pos.y += surfY + hC;
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const BASE_FRAG = /* glsl */ `
  uniform sampler2D uWashMap;
  uniform sampler2D uGrooveMap;
  uniform sampler2D uFoamNormal;
  uniform sampler2D uFoamHeight;
  uniform float uWashTexSize;
  uniform float uInspectMode;
  uniform float uTime;

  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform float uLightIntensity;
  uniform vec3 uAmbientColor;
  uniform float uAmbientIntensity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vSmoothFoam;
  varying vec3 vMacroNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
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

  // Crisp bubbly Voronoi scallop for clean physical foam-edge cutouts (ZERO blurry fog/smoke border!)
  float crispScallop(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float md = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = 0.15 + hash22(n + g) * 0.70;
        vec2 r = g + o - f;
        md = min(md, dot(r, r));
      }
    }
    return clamp(1.0 - sqrt(md) * 1.15, 0.0, 1.0);
  }

  void main() {
    vec2 canvasEdge = min(vUv, 1.0 - vUv);
    float apronFade = smoothstep(0.012, 0.048, min(canvasEdge.x, canvasEdge.y));

    vec4 wash = texture2D(uWashMap, vUv);
    float foam = mix(wash.g, vSmoothFoam, 0.5) * apronFade;
    float slurry = wash.b;
    if (foam < 0.08) discard;

    vec2 wXZ = vWorldPos.xz;
    // Crisp scalloped bubble cluster boundary — cuts cleanly in ~2mm (NEVER blurry cotton mist!)
    float sc = crispScallop(wXZ * 6.5) * 0.62 + crispScallop(wXZ * 15.0 + vec2(3.1, 7.2)) * 0.38;
    float shaped = foam + (sc - 0.45) * 0.22 * (1.0 - smoothstep(0.32, 0.72, foam));

    // Tight crisp alpha transition so there is ZERO blurry white smoke/fog aura around the edge!
    float alpha = smoothstep(0.14, 0.21, shaped);
    if (alpha < 0.05) discard;

    // Fine crisp wet micro-lather normal (non-repeating dual scale)
    vec2 n1 = texture2D(uFoamNormal, wXZ * 3.8).xy * 2.0 - 1.0;
    vec2 n2 = texture2D(uFoamNormal, wXZ * 8.4 + vec2(2.3, 5.1)).xy * 2.0 - 1.0;
    float h1 = texture2D(uFoamHeight, wXZ * 3.8).r;
    float h2 = texture2D(uFoamHeight, wXZ * 8.4 + vec2(2.3, 5.1)).r;
    vec2 microN = n1 * 0.6 + n2 * 0.4;
    float microH = h1 * 0.6 + h2 * 0.4;

    vec4 gr = texture2D(uGrooveMap, vUv);
    float wt = 1.0 / max(uWashTexSize, 64.0);
    float swirlStr = gr.g * smoothstep(0.16, 0.50, foam);
    float gL = texture2D(uGrooveMap, vUv - vec2(wt * 1.6, 0.0)).r;
    float gR = texture2D(uGrooveMap, vUv + vec2(wt * 1.6, 0.0)).r;
    float gD = texture2D(uGrooveMap, vUv - vec2(0.0, wt * 1.6)).r;
    float gU = texture2D(uGrooveMap, vUv + vec2(0.0, wt * 1.6)).r;

    vec3 N = normalize(vec3(
      vMacroNormal.x + microN.x * 0.55 + (gL - gR) * 0.65 * swirlStr,
      max(0.45, vMacroNormal.y),
      vMacroNormal.z - microN.y * 0.55 + (gU - gD) * 0.65 * swirlStr
    ) + vec3(0.0, 1e-5, 0.0));

    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 H = normalize(L + V + vec3(1e-5));

    float wrapDiff = clamp((dot(N, L) + 0.52) / 1.52, 0.0, 1.0);
    float wetSpec = pow(max(dot(N, H), 0.0), 85.0) * (0.25 + 0.75 * microH);

    // Clean luminous glacier-aqua subsurface valley base (so gaps between 3D puffs glow cleanly like real soap, NEVER muddy grey!)
    float swNoise = vNoise(wXZ * 5.0 + vec2(slurry * 1.4, -foam * 1.1));
    float marble = clamp(slurry * (0.88 + (swNoise - 0.5) * 0.34 + (gr.r - 0.5) * 0.40 * swirlStr), 0.0, 1.0);
    vec3 colClean = vec3(0.62, 0.86, 0.85);   // Cohesive luminous glacier-aqua crevice glow matching 3D puffs!
    vec3 colCream = vec3(0.68, 0.57, 0.46);
    vec3 colMocha = vec3(0.38, 0.28, 0.19);
    vec3 tint = marble < 0.5
      ? mix(colClean, colCream, marble * 2.0)
      : mix(colCream, colMocha, (marble - 0.5) * 2.0);

    vec3 lit = tint * mix(0.88, 1.06, microH) * (uAmbientColor * uAmbientIntensity * 0.62 + uLightColor * uLightIntensity * wrapDiff * 0.72);
    lit += vec3(1.0) * wetSpec * 0.85;

    if (uInspectMode > 0.004) {
      lit = mix(lit, vec3(0.08, 0.94, 1.0) * 0.85, uInspectMode * 0.90);
    }

    // Crisp creamy opacity (thin rotary-brushed wake still reveals wet carpet softly, thick core is solid!)
    float finalAlpha = clamp(alpha * mix(0.68, 0.96, smoothstep(0.20, 0.56, shaped)), 0.0, 0.96);
    gl_FragColor = vec4(lit, finalAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// =========================================================
// LAYER 2: 1,900 OVERLAPPING PLUMP 3D FOAM CLOUD-PUFF LOBES (THE HERO VOLUMETRIC LAYER!)
// Gives real 3D spherical silhouettes, overhanging cloud-puff edges, luminous clean subsurface scattering,
// and crisp wet glossy micro-bubble texture — ZERO blurry smoke, ZERO flat sticker!
// =========================================================
const PUFF_VERT = /* glsl */ `
  attribute vec4 aPuff0; // xy = canvas UV (0..1), z = baseRadius (0.042..0.105), w = squashY (0.58..0.82)
  attribute vec4 aPuff1; // x = phase, y = rotY, z = lumpiness, w = layerBias (0=base cushion, 1=upper billow)

  uniform sampler2D uWashMap;
  uniform sampler2D uAlpha;
  uniform float uWashTexSize;
  uniform float uWashPad;
  uniform float uIsShaped;
  uniform float uAspect;
  uniform float uCornerRadius;
  uniform float uPileBaseY;
  uniform vec2 uExtWorldSize;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;
  varying vec3 vLocalPos;
  varying float vSlurry;
  varying float vFoam;
  varying float vPhase;
  varying float vLayerBias;

  ${SHARED_FOAM_GLSL}

  void main() {
    vec2 cUv = aPuff0.xy;
    float baseR = aPuff0.z;
    float squashY = aPuff0.w;
    float phase = aPuff1.x;
    float rotY = aPuff1.y;
    float lump = aPuff1.z;
    float layerBias = aPuff1.w;

    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec2 centerXZ = vec2((cUv.x - 0.5) * uExtWorldSize.x, (0.5 - cUv.y) * uExtWorldSize.y);

    vec2 cEdge = min(cUv, 1.0 - cUv);
    float apronFade = smoothstep(0.015, 0.055, min(cEdge.x, cEdge.y));
    vec4 wash = texture2D(uWashMap, cUv);
    float fCenter = sampleSmoothFoam(cUv, texel) * apronFade;
    float fRaw = wash.g * apronFade;
    float f = mix(fRaw, fCenter, 0.45);
    float slurry = wash.b;

    // Upper billow puffs appear where foam piles thicker; tight base threshold prevents stray disconnected balls!
    float minThresh = mix(0.15, 0.44, layerBias);
    if (f < minThresh) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float onRug;
    float surfY = sampleSurfaceElevation(cUv, onRug);
    float fTmp;
    float baseH = computeBaseFoamHeight(cUv, centerXZ, texel, fTmp);

    // Smooth plump inflation as foam builds up
    float inflate = smoothstep(minThresh, minThresh + 0.36, f);
    // Subtle alive cloud breathing
    float breathe = 1.0 + sin(uTime * 1.45 + phase * 6.2831) * 0.022;
    float rXZ = baseR * (0.45 + 0.65 * inflate) * breathe;
    float rY  = rXZ * squashY * (0.85 + 0.25 * inflate);

    // Gentle organic spherical-harmonic pillow deformation so puffs look like soft soap mounds, NOT billiard balls!
    vec3 pUnit = position;
    float ca = cos(rotY), sa = sin(rotY);
    vec3 pRot = vec3(pUnit.x * ca - pUnit.z * sa, pUnit.y, pUnit.x * sa + pUnit.z * ca);
    float warp = 1.0
      + sin(pRot.x * 3.1 + phase * 6.28) * cos(pRot.z * 2.9 - phase * 4.1) * 0.09 * lump
      + sin(pRot.y * 3.6 + pRot.x * 2.4 + phase * 3.7) * 0.06 * lump;

    vec3 localP = vec3(pRot.x * rXZ * warp, pRot.y * rY * warp, pRot.z * rXZ * warp);
    // Flatten bottom hemisphere slightly so each foam puff sits snugly & heavily on the rug/floor without floating!
    if (localP.y < 0.0) {
      localP.y *= 0.42;
    }

    float stackLift = layerBias * baseH * 0.72 + (1.0 - layerBias) * baseH * 0.36;
    float yCenter = surfY + stackLift + rY * (0.28 + layerBias * 0.14);
    vec3 worldCenter = vec3(centerXZ.x, yCenter, centerXZ.y);
    vec4 worldPos = modelMatrix * vec4(worldCenter + localP, 1.0);

    vec3 nRot = vec3(normal.x * ca - normal.z * sa, normal.y / max(squashY, 0.4), normal.x * sa + normal.z * ca);
    vec3 nLocal = normalize(nRot + vec3(0.0, 1e-5, 0.0));
    vLocalNormal = nLocal;
    vWorldNormal = normalize(mat3(modelMatrix) * nLocal);
    vLocalPos = pRot;
    vWorldPos = worldPos.xyz;
    vSlurry = slurry;
    vFoam = f;
    vPhase = phase;
    vLayerBias = layerBias;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const PUFF_FRAG = /* glsl */ `
  uniform sampler2D uFoamNormal;
  uniform sampler2D uFoamHeight;
  uniform float uInspectMode;
  uniform float uTime;

  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform float uLightIntensity;
  uniform vec3 uAmbientColor;
  uniform float uAmbientIntensity;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;
  varying vec3 vLocalPos;
  varying float vSlurry;
  varying float vFoam;
  varying float vPhase;
  varying float vLayerBias;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  // Crisp procedural micro-bubble skin directly on each 3D foam puff (gives razor-sharp bubbly sheen, ZERO blur!)
  // Returns vec3(bumpNx, bumpNy, microDomeMask)
  vec3 microBubblesOnPuff(vec2 uv) {
    vec2 n = floor(uv);
    vec2 f = fract(uv);
    float bestMask = 0.0;
    vec2 bestN = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = 0.14 + hash22(n + g) * 0.72;
        vec2 d = f - (g + o);
        float rad = 0.34 + hash21(n + g + vec2(11.7, 5.3)) * 0.24;
        float r2 = dot(d, d) / max(rad * rad, 1e-4);
        if (r2 < 1.0) {
          float dome = sqrt(max(0.0, 1.0 - r2));
          if (dome > bestMask) {
            bestMask = dome;
            bestN = d / max(rad, 1e-4);
          }
        }
      }
    }
    return vec3(bestN, bestMask);
  }

  void main() {
    vec3 macroN = normalize(vWorldNormal + vec3(0.0, 1e-5, 0.0));
    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 H = normalize(L + V + vec3(1e-5));

    // Spherical-projected crisp micro-bubble texture on each 3D puff (NO UV stretching or blur!)
    vec2 puffUv = (vWorldPos.xz + vec2(vWorldPos.y * 0.65, -vWorldPos.y * 0.55)) * 18.0 + vec2(vPhase * 7.3, vPhase * 4.1);
    vec3 mb1 = microBubblesOnPuff(puffUv);
    vec3 mb2 = microBubblesOnPuff(puffUv * 2.1 + vec2(4.7, 9.2));
    vec2 photoN = texture2D(uFoamNormal, vWorldPos.xz * 4.5 + vec2(vPhase)).xy * 2.0 - 1.0;
    float photoH = texture2D(uFoamHeight, vWorldPos.xz * 4.5 + vec2(vPhase)).r;

    vec2 bumpXY = mb1.xy * 0.42 + mb2.xy * 0.26 + photoN * 0.34;
    float microH = clamp(mb1.z * 0.45 + mb2.z * 0.30 + photoH * 0.25, 0.0, 1.0);

    // Perturb true 3D sphere normal cleanly in world tangent plane
    vec3 upRef = abs(macroN.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 T = normalize(cross(upRef, macroN));
    vec3 B = cross(macroN, T);
    vec3 N = normalize(macroN + T * bumpXY.x * 0.62 + B * bumpXY.y * 0.62);

    // =========================================================
    // CLEAN LUMINOUS SUBSURFACE SCATTERING (SSS) — TRUE TRANSLUCENT 3D FOAM DEPTH!
    //   - Sunlit crown = crisp bright creamy snow-white
    //   - Shaded belly & deep puff-to-puff crevices = rich clean luminous glacier-aqua/seafoam SSS (ZERO flat whitewash, ZERO muddy grey!)
    //   - Surface skin = razor-crisp wet micro-bubble clearcoat gloss
    // =========================================================
    float ndotlMacro = dot(macroN, L);
    float ndotlMicro = dot(N, L);
    float sunTop = smoothstep(-0.22, 0.82, ndotlMacro);
    float microDiff = clamp((ndotlMicro + 0.32) / 1.32, 0.0, 1.0);
    float topHeightMask = smoothstep(-0.20, 0.82, vLocalNormal.y);
    float NdotV = clamp(dot(macroN, V), 0.0, 1.0);
    float rimFresnel = pow(1.0 - NdotV, 2.2);

    // Clean fresh translucent glacier-aqua/pearl foam -> creamy cappuccino -> rich mocha latte when scrubbing dirt!
    float s = clamp(vSlurry, 0.0, 1.0);
    vec3 crownClean = vec3(0.99, 1.00, 1.00);
    vec3 midClean   = vec3(0.76, 0.92, 0.91);  // Soft milky glacier-pearl midtone
    vec3 sssClean   = vec3(0.42, 0.74, 0.74);  // Deep clean luminous translucent aqua-mint valley glow!
    vec3 crownDirty = vec3(0.76, 0.63, 0.50);
    vec3 sssDirty   = vec3(0.36, 0.25, 0.16);

    // 3-stop translucent SSS gradient across each 3D sphere + lower-vs-upper puff layering
    float sssCoord = clamp(sunTop * 0.54 + topHeightMask * 0.34 + vLayerBias * 0.16, 0.0, 1.0);
    vec3 cleanGrad = sssCoord < 0.5
      ? mix(sssClean, midClean, smoothstep(0.05, 0.52, sssCoord))
      : mix(midClean, crownClean, smoothstep(0.48, 0.94, sssCoord));
    vec3 dirtyGrad = mix(sssDirty, crownDirty, smoothstep(0.08, 0.90, sssCoord));
    vec3 puffBody = mix(cleanGrad, dirtyGrad, s * 0.90);

    // Crisp micro-bubble relief contrast across the glossy curved puff skin
    puffBody *= mix(0.86, 1.08, microH);

    // Calibrated ACESFilmic radiance: lower ambient so shaded valleys keep rich luminous translucent color
    // while sunlit crests still bloom bright creamy-white!
    vec3 ambTerm = uAmbientColor * uAmbientIntensity * mix(0.56, 0.68, vLayerBias);
    vec3 sunTerm = mix(uLightColor, vec3(1.0, 0.99, 0.97), 0.45) * uLightIntensity * microDiff * 0.82;
    vec3 lit = puffBody * (ambTerm + sunTerm);

    // Crisp wet glossy soap-film clearcoat + sharp micro-bubble highlights on each 3D puff!
    float wetClearcoat = pow(max(dot(macroN, H), 0.0), 42.0) * 0.34;
    float microBubbleGlint = pow(max(dot(N, H), 0.0), 120.0) * (0.55 + 1.55 * mb1.z);
    lit += vec3(1.0, 0.998, 0.995) * (wetClearcoat + microBubbleGlint * 1.05);
    // Luminous translucent forward-scatter rim glow around each round puff silhouette
    lit += mix(vec3(0.74, 0.95, 0.94), vec3(0.84, 0.70, 0.56), s * 0.78) * rimFresnel * 0.24;

    if (uInspectMode > 0.004) {
      lit = mix(lit, vec3(0.10, 0.95, 1.0) * (0.72 + 0.35 * sunTop), uInspectMode * 0.90);
    }

    // Crisp rounded 3D puff silhouette (clean soft edge, zero blurry smoke!)
    float crispEdge = smoothstep(0.02, 0.22, NdotV);
    float alpha = mix(0.88, 0.985, crispEdge);
    gl_FragColor = vec4(lit, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// =========================================================
// LAYER 3: 2,800 CRISP GLOSSY HOLLOW TRANSLUCENT SOAP BUBBLES
// Nestled along puff crests, crevices & outer spilled edges (ZERO 1px glitter dust!)
// =========================================================
const BUBBLE_VERT = /* glsl */ `
  attribute vec4 aSeed0; // xy = canvas UV (0..1), z = baseRadius (0.011..0.036), w = tier (0=hero, 1=med)
  attribute vec4 aSeed1; // x = phase, y = popPeriod, z = squashY, w = liftBias

  uniform sampler2D uWashMap;
  uniform sampler2D uAlpha;
  uniform float uWashTexSize;
  uniform float uWashPad;
  uniform float uIsShaped;
  uniform float uAspect;
  uniform float uCornerRadius;
  uniform float uPileBaseY;
  uniform vec2 uExtWorldSize;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;
  varying float vSlurry;
  varying float vPhase;
  varying float vVisible;

  ${SHARED_FOAM_GLSL}

  void main() {
    vec2 cUv = aSeed0.xy;
    float baseR = aSeed0.z;
    float tier = aSeed0.w;
    float phase = aSeed1.x;
    float popPeriod = aSeed1.y;
    float squashY = aSeed1.z;
    float liftBias = aSeed1.w;

    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec2 centerXZ = vec2((cUv.x - 0.5) * uExtWorldSize.x, (0.5 - cUv.y) * uExtWorldSize.y);

    vec2 cEdge = min(cUv, 1.0 - cUv);
    float apronFade = smoothstep(0.015, 0.055, min(cEdge.x, cEdge.y));
    vec4 wash = texture2D(uWashMap, cUv);
    float fHere = wash.g * apronFade;
    float slurry = wash.b;

    if (fHere < 0.065) {
      vVisible = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    // Detect outer edges & brush ridges where glistening glassy soap bubbles cluster heavily!
    float fL = texture2D(uWashMap, cUv - vec2(texel * 2.5, 0.0)).g;
    float fR = texture2D(uWashMap, cUv + vec2(texel * 2.5, 0.0)).g;
    float fD = texture2D(uWashMap, cUv - vec2(0.0, texel * 2.5)).g;
    float fU = texture2D(uWashMap, cUv + vec2(0.0, texel * 2.5)).g;
    float edgeSlope = clamp(length(vec2(fR - fL, fU - fD)) * 3.8, 0.0, 1.0);

    float onRug;
    float surfY = sampleSurfaceElevation(cUv, onRug);
    float fSmooth;
    float baseH = computeBaseFoamHeight(cUv, centerXZ, texel, fSmooth);

    float growth = smoothstep(0.065, 0.26, fHere);
    float edgeBoost = mix(0.84, 1.24, edgeSlope);
    float wobble = 1.0 + sin(uTime * 2.0 + phase * 6.2831) * 0.03;
    float popCycle = fract(uTime / max(popPeriod, 5.0) + phase);
    float popEnv = tier < 0.5
      ? smoothstep(0.0, 0.07, popCycle) * smoothstep(1.0, 0.96, popCycle)
      : 1.0;

    float r = baseR * growth * edgeBoost * wobble * popEnv;
    if (r < 0.004) {
      vVisible = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    vec3 localP = vec3(position.x * r, position.y * r * squashY, position.z * r);
    // Position bubbles right atop & nestled into the plump 3D foam puff crests & outer rim!
    float puffRide = baseH * mix(0.85, 1.48, smoothstep(0.22, 0.78, fSmooth) * liftBias);
    float yPos = surfY + puffRide + r * squashY * 0.42;
    vec3 worldCenter = vec3(centerXZ.x, yPos, centerXZ.y);
    vec4 worldPos = modelMatrix * vec4(worldCenter + localP, 1.0);

    vec3 nLocal = normalize(vec3(normal.x, normal.y / max(squashY, 0.4), normal.z));
    vLocalNormal = nLocal;
    vWorldNormal = normalize(mat3(modelMatrix) * nLocal);
    vWorldPos = worldPos.xyz;
    vSlurry = slurry;
    vPhase = phase;
    vVisible = clamp(growth * popEnv, 0.0, 1.0);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const BUBBLE_FRAG = /* glsl */ `
  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform float uLightIntensity;
  uniform float uInspectMode;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;
  varying float vSlurry;
  varying float vPhase;
  varying float vVisible;

  void main() {
    if (vVisible < 0.02) discard;

    vec3 N = normalize(vWorldNormal + vec3(0.0, 1e-5, 0.0));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec3 H = normalize(L + V + vec3(1e-5));
    vec3 L2 = normalize(vec3(-L.x * 0.85, 0.75, -L.z * 0.85));
    vec3 H2 = normalize(L2 + V + vec3(1e-5));

    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - NdotV, 2.15);

    // Delicate physical thin-film rainbow soap iridescence
    float filmShift = NdotV * 7.6 + vPhase * 6.2831 + uTime * 0.32;
    vec3 irid = 0.58 + 0.42 * cos(vec3(0.0, 2.094, 4.188) + filmShift);

    // Crisp glossy curved studio window reflections (shaped patch + tight glint, zero glittery starfield!)
    float specPin = pow(max(dot(N, H), 0.0), 150.0) * 2.15;
    vec3 refl = reflect(-V, N);
    float specWindow = smoothstep(0.76, 0.94, dot(refl, L)) * 0.72;
    float specFill = pow(max(dot(N, H2), 0.0), 28.0) * 0.42;

    vec3 rimTint = mix(vec3(0.84, 0.96, 0.98), vec3(0.86, 0.78, 0.68), vSlurry * 0.65);
    vec3 rimCol = mix(rimTint, irid * 1.10, 0.34 - vSlurry * 0.16);

    float meniscusDark = smoothstep(-0.35, 0.25, vLocalNormal.y);
    vec3 bodyCol = mix(vec3(0.42, 0.58, 0.62), rimCol, meniscusDark);

    vec3 col = bodyCol * (0.48 + 0.65 * fresnel)
             + mix(uLightColor, vec3(1.0), 0.55) * uLightIntensity * (specPin + specWindow)
             + vec3(0.85, 0.95, 1.0) * specFill;

    if (uInspectMode > 0.004) {
      col = mix(col, vec3(0.14, 0.96, 1.0) * (0.75 + 0.65 * fresnel), uInspectMode * 0.85);
    }

    // True hollow crystal-thin soap bubble: transparent glass core, crisp glossy rim & window reflections!
    float specAlpha = clamp((specPin * 0.42 + specWindow * 0.58 + specFill * 0.30), 0.0, 0.90);
    float rimAlpha = mix(0.07 + vSlurry * 0.05, 0.82, fresnel);
    float meniscusRim = (1.0 - meniscusDark) * 0.36;
    float alpha = clamp((max(rimAlpha, specAlpha) + meniscusRim) * vVisible, 0.0, 0.94);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stratified jittered overlapping 3D cloud-puff distribution (tight continuous puffy coverage, zero bald spots!)
function buildPuffInstancedGeo(THREE, count = 1900) {
  const baseSphere = new THREE.SphereGeometry(1, 14, 10);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseSphere.index;
  instGeo.attributes.position = baseSphere.attributes.position;
  instGeo.attributes.normal = baseSphere.attributes.normal;
  instGeo.instanceCount = count;

  const puff0 = new Float32Array(count * 4);
  const puff1 = new Float32Array(count * 4);
  const rng = mulberry32(8842107);

  // Two interlocking strata:
  //  - 1,250 dense base cushion puffs (stratified grid + strong jitter for 100% overlapping plush cloud body!)
  //  - 650 billowing upper crown puffs (plump rounded top lobes giving lush overhanging 3D silhouettes!)
  const baseCount = Math.floor(count * 0.66);
  const cols = 42;
  const rows = Math.ceil(baseCount / cols);

  let idx = 0;
  for (let r = 0; r < rows && idx < baseCount; r++) {
    for (let c = 0; c < cols && idx < baseCount; c++, idx++) {
      const u = 0.04 + ((c + 0.15 + rng() * 0.70) / cols) * 0.92;
      const v = 0.04 + ((r + 0.15 + rng() * 0.70) / rows) * 0.92;
      const rad = 0.054 + rng() * 0.046;   // Plump 5.4cm..10cm cloud cushions overlapping snugly!
      const squashY = 0.56 + rng() * 0.22;

      const o = idx * 4;
      puff0[o]     = u;
      puff0[o + 1] = v;
      puff0[o + 2] = rad;
      puff0[o + 3] = squashY;

      puff1[o]     = rng();                // phase
      puff1[o + 1] = rng() * Math.PI * 2;  // rotY
      puff1[o + 2] = 0.65 + rng() * 0.55;  // organic pillow lumpiness
      puff1[o + 3] = 0.0;                  // base cushion layer
    }
  }

  // Upper billowing crown lobes
  for (; idx < count; idx++) {
    const u = 0.05 + rng() * 0.90;
    const v = 0.05 + rng() * 0.90;
    const rad = 0.042 + rng() * 0.048;     // Plump upper cumulus billows
    const squashY = 0.66 + rng() * 0.24;

    const o = idx * 4;
    puff0[o]     = u;
    puff0[o + 1] = v;
    puff0[o + 2] = rad;
    puff0[o + 3] = squashY;

    puff1[o]     = rng();
    puff1[o + 1] = rng() * Math.PI * 2;
    puff1[o + 2] = 0.75 + rng() * 0.55;
    puff1[o + 3] = 0.55 + rng() * 0.45;    // upper billow layer
  }

  instGeo.setAttribute('aPuff0', new THREE.InstancedBufferAttribute(puff0, 4));
  instGeo.setAttribute('aPuff1', new THREE.InstancedBufferAttribute(puff1, 4));
  baseSphere.dispose();
  return instGeo;
}

// Clustered crisp glassy hollow soap bubbles (readable glossy bubble domes, zero 1px starfield glitter!)
function buildBubbleInstancedGeo(THREE, count = 2800) {
  const baseSphere = new THREE.SphereGeometry(1, 12, 9);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseSphere.index;
  instGeo.attributes.position = baseSphere.attributes.position;
  instGeo.attributes.normal = baseSphere.attributes.normal;
  instGeo.instanceCount = count;

  const seed0 = new Float32Array(count * 4);
  const seed1 = new Float32Array(count * 4);
  const rng = mulberry32(20261225);

  const hubCount = 260;
  const hubs = [];
  for (let h = 0; h < hubCount; h++) {
    hubs.push({
      u: 0.04 + rng() * 0.92,
      v: 0.04 + rng() * 0.92,
      spread: 0.015 + rng() * 0.032
    });
  }

  for (let i = 0; i < count; i++) {
    let u, v;
    if (rng() < 0.70) {
      const hub = hubs[(rng() * hubCount) | 0];
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * hub.spread;
      u = Math.min(0.96, Math.max(0.04, hub.u + Math.cos(ang) * dist));
      v = Math.min(0.96, Math.max(0.04, hub.v + Math.sin(ang) * dist));
    } else {
      u = 0.04 + rng() * 0.92;
      v = 0.04 + rng() * 0.92;
    }

    const rPick = rng();
    let baseRadius, tier;
    if (rPick < 0.28) {
      // Plump hero transparent soap bubbles clinging to puff rims & crevices
      baseRadius = 0.020 + rng() * 0.020;
      tier = 0.0;
    } else {
      // Crisp medium soap bubbles (large enough to read as real hollow domes, NEVER 1px glitter specks!)
      baseRadius = 0.010 + rng() * 0.011;
      tier = 1.0;
    }

    const o = i * 4;
    seed0[o]     = u;
    seed0[o + 1] = v;
    seed0[o + 2] = baseRadius;
    seed0[o + 3] = tier;

    seed1[o]     = rng();
    seed1[o + 1] = 7.0 + rng() * 12.0;
    seed1[o + 2] = 0.76 + rng() * 0.20;
    seed1[o + 3] = 0.45 + rng() * 0.55;
  }

  instGeo.setAttribute('aSeed0', new THREE.InstancedBufferAttribute(seed0, 4));
  instGeo.setAttribute('aSeed1', new THREE.InstancedBufferAttribute(seed1, 4));
  baseSphere.dispose();
  return instGeo;
}

export function createFoamBlanket(THREE, {
  widthWorld,
  depthWorld,
  washSurface,
  alphaTex,
  isShaped = false,
  aspect = 1.0,
  cornerRadius = 0.06,
  pileBaseY = 0.05,
  sharedUniforms
}) {
  const tex = getSharedFoamTextures(THREE);
  const washPad = washSurface.state.washPad || 0.0;
  const spanMult = washSurface.state.spanMult || 1.0;
  const extW = widthWorld * spanMult;
  const extD = depthWorld * spanMult;
  const extSizeVec = new THREE.Vector2(extW, extD);

  const root = new THREE.Group();
  root.name = 'FoamVolumetricGroup';

  // --- Layer 0: Grounded Directional Cast Shadow Skirt ---
  const shadowGeo = new THREE.PlaneGeometry(extW, extD, 96, 72);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.ShaderMaterial({
    vertexShader: SHADOW_VERT,
    fragmentShader: SHADOW_FRAG,
    uniforms: {
      uWashMap: { value: washSurface.texture },
      uAlpha: { value: alphaTex },
      uWashPad: { value: washPad },
      uIsShaped: { value: isShaped ? 1.0 : 0.0 },
      uAspect: { value: aspect },
      uCornerRadius: { value: cornerRadius },
      uPileBaseY: { value: pileBaseY },
      uExtWorldSize: { value: extSizeVec },
      uLightDir: sharedUniforms.uLightDir,
      uInspectMode: sharedUniforms.uInspectMode
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.renderOrder = 1;
  shadowMesh.frustumCulled = false;
  root.add(shadowMesh);

  // --- Layer 1: Crisp Scalloped Creamy Under-Blanket (Zero Foggy Haze!) ---
  const baseGeo = new THREE.PlaneGeometry(extW, extD, 140, 105);
  baseGeo.rotateX(-Math.PI / 2);
  const baseMat = new THREE.ShaderMaterial({
    vertexShader: BASE_VERT,
    fragmentShader: BASE_FRAG,
    uniforms: {
      uWashMap: { value: washSurface.texture },
      uGrooveMap: { value: washSurface.grooveTexture },
      uFoamNormal: { value: tex.normal },
      uFoamHeight: { value: tex.height },
      uAlpha: { value: alphaTex },
      uWashTexSize: { value: washSurface.state.size },
      uWashPad: { value: washPad },
      uPileBaseY: { value: pileBaseY },
      uIsShaped: { value: isShaped ? 1.0 : 0.0 },
      uAspect: { value: aspect },
      uCornerRadius: { value: cornerRadius },
      uExtWorldSize: { value: extSizeVec },
      uInspectMode: sharedUniforms.uInspectMode,
      uTime: sharedUniforms.uTime,
      uLightDir: sharedUniforms.uLightDir,
      uLightColor: sharedUniforms.uLightColor,
      uLightIntensity: sharedUniforms.uLightIntensity,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uAmbientIntensity: sharedUniforms.uAmbientIntensity
    },
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.renderOrder = 2;
  baseMesh.frustumCulled = false;
  root.add(baseMesh);

  // --- Layer 2: 1,900 Overlapping Plump 3D Cloud-Puff Foam Lobes ---
  const puffGeo = buildPuffInstancedGeo(THREE, 1900);
  const puffMat = new THREE.ShaderMaterial({
    vertexShader: PUFF_VERT,
    fragmentShader: PUFF_FRAG,
    uniforms: {
      uWashMap: { value: washSurface.texture },
      uAlpha: { value: alphaTex },
      uFoamNormal: { value: tex.normal },
      uFoamHeight: { value: tex.height },
      uWashTexSize: { value: washSurface.state.size },
      uWashPad: { value: washPad },
      uPileBaseY: { value: pileBaseY },
      uIsShaped: { value: isShaped ? 1.0 : 0.0 },
      uAspect: { value: aspect },
      uCornerRadius: { value: cornerRadius },
      uExtWorldSize: { value: extSizeVec },
      uInspectMode: sharedUniforms.uInspectMode,
      uTime: sharedUniforms.uTime,
      uLightDir: sharedUniforms.uLightDir,
      uLightColor: sharedUniforms.uLightColor,
      uLightIntensity: sharedUniforms.uLightIntensity,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uAmbientIntensity: sharedUniforms.uAmbientIntensity
    },
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide
  });
  const puffsMesh = new THREE.Mesh(puffGeo, puffMat);
  puffsMesh.renderOrder = 3;
  puffsMesh.frustumCulled = false;
  root.add(puffsMesh);

  // --- Layer 3: 4,000 Crisp Glossy Hollow Translucent Soap Bubbles ---
  const bubbleGeo = buildBubbleInstancedGeo(THREE, 4000);
  const bubbleMat = new THREE.ShaderMaterial({
    vertexShader: BUBBLE_VERT,
    fragmentShader: BUBBLE_FRAG,
    uniforms: {
      uWashMap: { value: washSurface.texture },
      uAlpha: { value: alphaTex },
      uWashTexSize: { value: washSurface.state.size },
      uWashPad: { value: washPad },
      uPileBaseY: { value: pileBaseY },
      uIsShaped: { value: isShaped ? 1.0 : 0.0 },
      uAspect: { value: aspect },
      uCornerRadius: { value: cornerRadius },
      uExtWorldSize: { value: extSizeVec },
      uInspectMode: sharedUniforms.uInspectMode,
      uTime: sharedUniforms.uTime,
      uLightDir: sharedUniforms.uLightDir,
      uLightColor: sharedUniforms.uLightColor,
      uLightIntensity: sharedUniforms.uLightIntensity
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide
  });
  const bubblesMesh = new THREE.Mesh(bubbleGeo, bubbleMat);
  bubblesMesh.renderOrder = 4;
  bubblesMesh.frustumCulled = false;
  root.add(bubblesMesh);

  function syncPileHeight(newPileY) {
    shadowMat.uniforms.uPileBaseY.value = newPileY;
    baseMat.uniforms.uPileBaseY.value = newPileY;
    puffMat.uniforms.uPileBaseY.value = newPileY;
    bubbleMat.uniforms.uPileBaseY.value = newPileY;
  }

  function dispose() {
    shadowGeo.dispose();
    shadowMat.dispose();
    baseGeo.dispose();
    baseMat.dispose();
    puffGeo.dispose();
    puffMat.dispose();
    bubbleGeo.dispose();
    bubbleMat.dispose();
  }

  return { mesh: root, syncPileHeight, dispose };
}
