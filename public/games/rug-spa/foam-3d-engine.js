// =========================================================
// COZY CLEAN HOUSE — Topic 1 (v6): True Photographic Macro PBR 3D Soap-Foam Engine
// Uses our proven photorealistic formula (same as the tufted wool rug, leaves & garden soil!):
//   - ZERO procedural pebbled-leather Voronoi cracks!
//   - ZERO discrete opaque popcorn/cauliflower balls!
//   - ZERO blurry white smoke/fog edges & ZERO repeating wallpaper tiles!
// 3 Synchronized GPU Layers:
//   Layer 0 (shadowMesh) : Warm-neutral grounded directional drop shadow on BOTH rug & oak/tile floor
//   Layer 1 (foamMesh)   : Continuous 3D undulating cumulus cloud blanket draped over rug edges onto the floor,
//                          textured with 100% real uniform macro soap-foam photography (Voronoi-rotated non-tiling
//                          uFoamAlbedo + uFoamNormal + uFoamHeight) + 4-step Photographic Steep POM + round bubbly edges!
//   Layer 2 (bubblesMesh): 2,600 real 3D physical hollow glass-thin soap bubbles with transparent centers,
//                          curved studio window reflections & subtle rainbow iridescence!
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
    albedo: load('../../assets/textures/wash/foam_albedo.webp?v=3', true),
    normal: load('../../assets/textures/wash/foam_normal.webp?v=3', false),
    height: load('../../assets/textures/wash/foam_height.webp?v=3', false)
  };
  return sharedFoamTextures;
}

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
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // Smooth continuous 3D cumulus pillow swells (soft rolling snowdrifts, zero creases, zero isolated balls!)
  float worleyBillow(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float best = 0.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = 0.15 + hash22(n + g) * 0.70;
        vec2 d = g + o - f;
        float rad = 0.78 + hash21(n + g + vec2(7.3, 19.1)) * 0.30;
        float r2 = dot(d, d) / max(rad * rad, 1e-4);
        if (r2 < 1.0) {
          float dome = pow(max(0.0, 1.0 - r2), 1.25);
          float k = 0.38;
          float h = clamp(0.5 + 0.5 * (dome - best) / k, 0.0, 1.0);
          best = mix(best, dome, h) + k * h * (1.0 - h);
        }
      }
    }
    return clamp(best, 0.0, 1.08);
  }

  float roundedBoxSDF(vec2 p, vec2 halfExt, float r) {
    vec2 q = abs(p) - halfExt + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  // Smooth rug-to-floor elevation drape so foam flows naturally OVER rug edges onto the oak/stone floor!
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
      onRug = 1.0 - smoothstep(-0.022, 0.028, sd);
    }
    outOnRug = onRug;
    return mix(0.002, uPileBaseY, onRug);
  }

  float sampleSmoothFoam(vec2 uv, float texel) {
    float t = texel * 1.8;
    float c = texture2D(uWashMap, uv).g * 0.28;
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
    ) * 0.06;
    return c;
  }

  float computeFoamHeight(vec2 uv, vec2 worldXZ, float texel, out float outFoam, out float outPuff) {
    float f = sampleSmoothFoam(uv, texel);
    outFoam = f;
    if (f < 0.008) {
      outPuff = 0.0;
      return 0.0;
    }

    float bigPuff = worleyBillow(worldXZ * 2.15 + vec2(1.4, 2.7));
    float medPuff = worleyBillow(worldXZ * 4.50 - vec2(3.9, 1.8));
    float puffField = clamp(bigPuff * 0.62 + medPuff * 0.38, 0.0, 1.0);
    outPuff = puffField;

    vec4 gr = texture2D(uGrooveMap, uv);
    float swirlUndul = (gr.r - 0.5) * gr.g * 0.013 * smoothstep(0.14, 0.52, f);

    // Real plush 3D snow-foam mound height (~0.11..0.18 units tall on thick mounds!)
    float baseMound = smoothstep(0.035, 0.24, f) * 0.025
                    + pow(clamp(f, 0.0, 1.0), 1.24) * 0.084
                    + smoothstep(0.60, 1.0, f) * 0.042;

    float domeMod = 0.66 + bigPuff * 0.38 + medPuff * 0.18;
    return max(0.0, baseMound * domeMod + swirlUndul);
  }
`;

// =========================================================
// LAYER 0: CLEAN GROUNDED DIRECTIONAL CAST SHADOW SKIRT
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
      onRug = 1.0 - smoothstep(-0.022, 0.028, sd);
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
    vec2 shiftWorld = -L.xz * 0.068;
    vec2 shiftUv = vec2(shiftWorld.x / max(uExtWorldSize.x, 0.1), -shiftWorld.y / max(uExtWorldSize.y, 0.1));

    float fHere = texture2D(uWashMap, vUv).g;
    float fCast = texture2D(uWashMap, clamp(vUv - shiftUv, vec2(0.002), vec2(0.998))).g;
    float fCastFar = texture2D(uWashMap, clamp(vUv - shiftUv * 1.65, vec2(0.002), vec2(0.998))).g;

    float castShadow = smoothstep(0.15, 0.65, fCast) * 0.72 + smoothstep(0.28, 0.80, fCastFar) * 0.28;
    float contactShadow = smoothstep(0.12, 0.46, fHere);
    float floorBoost = mix(0.95, 0.54, vOnRug);
    float shadowAlpha = clamp((castShadow * 0.30 + contactShadow * 0.14) * floorBoost, 0.0, 0.38);

    if (shadowAlpha < 0.01) discard;
    vec3 shadowCol = vec3(0.14, 0.12, 0.11);
    gl_FragColor = vec4(shadowCol, shadowAlpha);
  }
`;

// =========================================================
// LAYER 1: CONTINUOUS 3D CUMULUS FOAM + 100% REAL PHOTOGRAPHIC MACRO SOAP-FOAM PBR + STEEP POM
// =========================================================
const FOAM_VERT = /* glsl */ `
  uniform sampler2D uWashMap;
  uniform sampler2D uGrooveMap;
  uniform sampler2D uAlpha;
  uniform float uWashTexSize;
  uniform float uWashPad;
  uniform float uIsShaped;
  uniform float uAspect;
  uniform float uCornerRadius;
  uniform float uPileBaseY;
  uniform vec2 uExtWorldSize;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vSmoothFoam;
  varying float vPuffCrest;
  varying float vOnRug;
  varying vec3 vMacroNormal;

  ${SHARED_FOAM_GLSL}

  void main() {
    vUv = uv;
    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec4 baseWorld = modelMatrix * vec4(position, 1.0);
    vec2 wXZ = baseWorld.xz;

    float onRug;
    float surfY = sampleSurfaceElevation(uv, onRug);
    vOnRug = onRug;

    float fCenter, puffC;
    float hC = computeFoamHeight(uv, wXZ, texel, fCenter, puffC);
    vSmoothFoam = fCenter;
    vPuffCrest = puffC;

    float stepW = 0.045;
    vec2 stepUv = vec2(stepW / max(uExtWorldSize.x, 0.1), stepW / max(uExtWorldSize.y, 0.1));
    float fTmp, pTmp, rTmp;
    float yL = sampleSurfaceElevation(uv - vec2(stepUv.x, 0.0), rTmp) + computeFoamHeight(uv - vec2(stepUv.x, 0.0), wXZ - vec2(stepW, 0.0), texel, fTmp, pTmp);
    float yR = sampleSurfaceElevation(uv + vec2(stepUv.x, 0.0), rTmp) + computeFoamHeight(uv + vec2(stepUv.x, 0.0), wXZ + vec2(stepW, 0.0), texel, fTmp, pTmp);
    float yD = sampleSurfaceElevation(uv - vec2(0.0, stepUv.y), rTmp) + computeFoamHeight(uv - vec2(0.0, stepUv.y), wXZ + vec2(0.0, stepW), texel, fTmp, pTmp);
    float yU = sampleSurfaceElevation(uv + vec2(0.0, stepUv.y), rTmp) + computeFoamHeight(uv + vec2(0.0, stepUv.y), wXZ - vec2(0.0, stepW), texel, fTmp, pTmp);

    float dHx = (yR - yL) / max(2.0 * stepW, 1e-4);
    float dHz = (yD - yU) / max(2.0 * stepW, 1e-4);
    vMacroNormal = normalize(vec3(-dHx * 1.25, 1.0, -dHz * 1.25) + vec3(0.0, 1e-5, 0.0));

    float breathe = sin(uTime * 1.2 + wXZ.x * 2.8 + wXZ.y * 2.4) * 0.0012 * smoothstep(0.28, 0.9, fCenter);

    vec3 pos = position;
    pos.y += surfY + hC + breathe;
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FOAM_FRAG = /* glsl */ `
  uniform sampler2D uWashMap;
  uniform sampler2D uGrooveMap;
  uniform sampler2D uFoamAlbedo;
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
  varying float vPuffCrest;
  varying float vOnRug;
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

  // Stochastic Non-Tiling Photographic Soap-Foam Sampler:
  // Blends 4 randomly-rotated & phase-offset tiles of our real uniform macro soap-foam photograph
  // (ZERO repeating wallpaper pattern, ZERO procedural pebbled leather, 100% real macro bubble photography!)
  void samplePhotoFoamNoTile(vec2 uv, out vec3 outAlb, out vec2 outNxy, out float outH) {
    vec2 i = floor(uv);
    vec2 f = fract(uv);
    // Crisp border-only crossfade: preserves 100% razor-sharp single-photo soap bubbles inside each cell
    // while keeping rotated tile seams completely invisible!
    vec2 w = smoothstep(0.30, 0.70, f);

    vec3 accAlb = vec3(0.0);
    vec2 accN = vec2(0.0);
    float accH = 0.0;

    for (int y = 0; y <= 1; y++) {
      for (int x = 0; x <= 1; x++) {
        vec2 cell = i + vec2(float(x), float(y));
        vec2 rnd = hash22(cell);
        float ang = rnd.x * 6.2831853;
        float ca = cos(ang), sa = sin(ang);
        mat2 rot = mat2(ca, -sa, sa, ca);
        vec2 rUv = rot * (uv - cell - 0.5) + rnd + 0.5;

        float weight = (x == 0 ? (1.0 - w.x) : w.x) * (y == 0 ? (1.0 - w.y) : w.y);
        accAlb += texture2D(uFoamAlbedo, rUv).rgb * weight;
        vec2 nSample = texture2D(uFoamNormal, rUv).xy * 2.0 - 1.0;
        accN += (mat2(ca, sa, -sa, ca) * nSample) * weight;
        accH += texture2D(uFoamHeight, rUv).r * weight;
      }
    }
    outAlb = accAlb;
    outNxy = accN;
    outH = accH;
  }

  // Fast photographic height lookup for 4-step Steep POM parallax shift on real photographed bubbles
  float samplePhotoHeightFast(vec2 uv) {
    const mat2 R1 = mat2( 0.866, -0.500, 0.500,  0.866);
    const mat2 R2 = mat2(-0.616, -0.788, 0.788, -0.616);
    return texture2D(uFoamHeight, R1 * uv).r * 0.60 + texture2D(uFoamHeight, (R2 * uv) * 1.42 + vec2(0.37, 0.71)).r * 0.40;
  }

  // Soft round cloud-bubble edge scallop (organic round foam lobes — ZERO jagged spikes, ZERO blurry fog!)
  float roundBubbleEdge(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float md = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = 0.16 + hash22(n + g) * 0.68;
        vec2 r = g + o - f;
        md = min(md, dot(r, r));
      }
    }
    return clamp(1.0 - sqrt(md) * 1.12, 0.0, 1.0);
  }

  void main() {
    vec2 canvasEdge = min(vUv, 1.0 - vUv);
    float apronFade = smoothstep(0.010, 0.048, min(canvasEdge.x, canvasEdge.y));

    vec4 wash = texture2D(uWashMap, vUv);
    float foamRaw = wash.g;
    float slurry = wash.b;
    float foam = mix(foamRaw, vSmoothFoam, 0.52) * apronFade;
    if (foam < 0.025) discard;

    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec3 H = normalize(L + V + vec3(1e-5));

    // =========================================================
    // 1. 4-STEP PHOTOGRAPHIC STEEP PARALLAX OCCLUSION MAPPING (POM)
    // Shifts our real photographed soap-bubble texture with genuine 3D parallax depth!
    // =========================================================
    vec2 basePhotoUv = vWorldPos.xz * 1.08;
    float pomDepth = 0.014 * smoothstep(0.08, 0.55, foam);
    vec2 pomStep = (-V.xz / max(V.y, 0.42)) * pomDepth * 0.25;
    vec2 curUv = basePhotoUv;
    float curLayer = 1.0;
    float curH = samplePhotoHeightFast(curUv);
    for (int k = 0; k < 4; k++) {
      if (curH >= curLayer) break;
      curUv += pomStep;
      curLayer -= 0.25;
      curH = samplePhotoHeightFast(curUv);
    }

    // 2. Sample 100% REAL Non-Tiling Macro Soap-Foam Photography at the POM-shifted UV!
    vec3 photoAlb;
    vec2 photoNxy;
    float photoH;
    samplePhotoFoamNoTile(curUv, photoAlb, photoNxy, photoH);

    // 3. Multi-Scale Lacy Organic Bubble-Cluster Edge (thin translucent suds & scattered fringe micro-bubbles — zero cotton blanket!)
    float scBig = roundBubbleEdge(vWorldPos.xz * 3.8);
    float scMed = roundBubbleEdge(vWorldPos.xz * 8.6 + vec2(3.7, 6.2));
    float scMicro = roundBubbleEdge(vWorldPos.xz * 18.5 - vec2(5.1, 2.4));
    float roundLobe = scBig * 0.48 + scMed * 0.32 + scMicro * 0.20;
    float edgeBreakup = (roundLobe * 0.74 + photoH * 0.26 - 0.44) * 0.38 * (1.0 - smoothstep(0.32, 0.82, foam));
    float edgeShape = foam + edgeBreakup;
    float alphaEdge = smoothstep(0.068, 0.175, edgeShape);
    if (alphaEdge < 0.02) discard;

    // 4. Rotary Brush Organic Whipped Swirl
    float wt = 1.0 / max(uWashTexSize, 64.0);
    vec4 gr = texture2D(uGrooveMap, vUv);
    float swirlStr = gr.g * smoothstep(0.16, 0.50, foam);
    float gL = texture2D(uGrooveMap, vUv - vec2(wt * 1.6, 0.0)).r;
    float gR = texture2D(uGrooveMap, vUv + vec2(wt * 1.6, 0.0)).r;
    float gD = texture2D(uGrooveMap, vUv - vec2(0.0, wt * 1.6)).r;
    float gU = texture2D(uGrooveMap, vUv + vec2(0.0, wt * 1.6)).r;
    float swirlRidge = gr.r;

    // Combine smooth sculptural 3D cumulus normal + real photographic bubble normals + soft whipped swirl!
    vec3 macroN = normalize(vMacroNormal + vec3(0.0, 1e-5, 0.0));
    vec3 N = normalize(vec3(
      macroN.x * 1.15 + photoNxy.x * 0.78 + (gL - gR) * 0.64 * swirlStr,
      max(0.38, macroN.y),
      macroN.z * 1.15 - photoNxy.y * 0.78 + (gU - gD) * 0.64 * swirlStr
    ) + vec3(0.0, 1e-5, 0.0));

    // =========================================================
    // 5. NATURAL PHOTOGRAPHIC PBR SOAP LIGHTING + DIRTY-SUDS MARBLING + IRIDESCENCE
    // =========================================================
    float sunMacro = clamp((dot(macroN, L) + 0.42) / 1.42, 0.0, 1.0);
    float sunFine  = clamp((dot(N, L) + 0.55) / 1.55, 0.0, 1.0);
    float moundDepth = mix(0.84, 1.05, smoothstep(0.08, 0.88, vPuffCrest));

    // Vivid dirty-suds marbling: fresh foam stays crisp white, resting foam slowly warms to pale cream,
    // and rotary-scrubbed suds swirl into rich cappuccino-mocha brown!
    float swNoise = vNoise(vWorldPos.xz * 4.6 + vec2(slurry * 1.8, -foam * 1.2));
    float slurryBoost = smoothstep(0.05, 0.96, clamp(slurry, 0.0, 1.0));
    float marble = clamp(slurryBoost * (1.02 + (swNoise - 0.5) * 0.42 + (swirlRidge - 0.5) * 0.48 * swirlStr), 0.0, 1.0);
    vec3 colSnow  = vec3(0.99, 1.00, 1.00);
    vec3 colLatte = vec3(0.76, 0.61, 0.45);
    vec3 colMocha = vec3(0.36, 0.24, 0.14);
    vec3 tint = marble < 0.46
      ? mix(colSnow, colLatte, marble / 0.46)
      : mix(colLatte, colMocha, (marble - 0.46) / 0.54);

    float swirlTint = mix(1.0, 0.90 + 0.20 * swirlRidge, swirlStr * 0.85);
    // Use real photographed soap-foam albedo directly (slight contrast lift so real round bubbles pop crisply!)
    vec3 crispPhotoAlb = clamp((photoAlb - vec3(0.5)) * 1.24 + vec3(0.52), vec3(0.24), vec3(1.0));
    vec3 albedo = crispPhotoAlb * tint * moundDepth * swirlTint;

    // Airy sunlit snow-white crests vs soft cool-sky 3D pillow valleys (sculptural volume, zero grey mud!)
    vec3 valleyTint = mix(vec3(0.74, 0.84, 0.93), vec3(0.54, 0.43, 0.34), marble * 0.82);
    vec3 crestTint  = mix(vec3(1.04, 1.02, 1.00), vec3(1.00, 0.92, 0.82), marble * 0.62);
    vec3 hemiBounce = mix(valleyTint, crestTint, smoothstep(0.16, 0.86, sunMacro * 0.65 + vPuffCrest * 0.35));

    vec3 ambLight = uAmbientColor * uAmbientIntensity * 0.82 * hemiBounce;
    vec3 sunLight = mix(uLightColor, vec3(1.0, 0.99, 0.98), 0.55) * uLightIntensity * sunFine * 0.78;
    vec3 lit = albedo * (ambLight + sunLight);

    // Crisp wet soap-film specular glints + delicate pastel rainbow thin-film iridescence!
    float NdotV = clamp(dot(macroN, V), 0.0, 1.0);
    float sssRim = pow(1.0 - NdotV, 2.2);
    float wetSheen = pow(max(dot(N, H), 0.0), 38.0) * 0.24;
    float bubbleSpec = pow(max(dot(N, H), 0.0), 135.0) * (0.40 + 1.25 * photoH);
    vec3 irid = 0.56 + 0.44 * cos(vec3(0.0, 2.094, 4.188) + length(photoNxy) * 5.8 + NdotV * 4.2 + vWorldPos.x * 4.5);
    lit += vec3(1.0, 0.998, 0.995) * (wetSheen + bubbleSpec * 1.02);
    lit += irid * (bubbleSpec * 0.42 + sssRim * 0.14 * smoothstep(0.42, 0.88, photoH)) * (1.0 - marble * 0.76);

    // Milky translucent subsurface rim glow
    vec3 sssCol = mix(vec3(0.90, 0.97, 1.0), vec3(0.80, 0.65, 0.48), marble * 0.78);
    lit += sssCol * sssRim * 0.18;

    // Gentle afternoon courtyard dappled sunlight
    if (uInspectMode < 0.5) {
      vec2 breeze = vec2(sin(uTime * 0.42) * 0.14, cos(uTime * 0.31) * 0.11);
      float d1 = vNoise(vWorldPos.xz * 0.65 + breeze + vec2(1.4, 2.2));
      float d2 = vNoise(vWorldPos.xz * 1.35 - breeze * 0.7 + vec2(5.1, 0.8));
      float dapple = smoothstep(0.28, 0.78, d1 * 0.65 + d2 * 0.35);
      lit *= mix(1.0, mix(0.93, 1.04, dapple), 0.55 * (1.0 - uInspectMode * 2.0));
    }

    if (uInspectMode > 0.004) {
      float scan = 0.86 + 0.14 * sin(uTime * 3.0);
      vec3 uvCyan = vec3(0.08, 0.94, 1.0) * (0.68 + 0.35 * photoH) * scan;
      lit = mix(lit, uvCyan, uInspectMode * 0.90);
    }

    // Translucent lacy edges (0.24 -> 0.96) building smoothly into rich creamy whipped lather!
    float lacyMod = mix(0.68, 1.14, roundLobe);
    float bodyOpacity = mix(0.24, 0.96, smoothstep(0.08, 0.36, edgeShape)) * mix(lacyMod, 1.0, smoothstep(0.18, 0.42, edgeShape));
    float finalAlpha = clamp(alphaEdge * bodyOpacity, 0.0, 0.96);
    gl_FragColor = vec4(lit, finalAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// =========================================================
// LAYER 2: 2,600 REAL 3D PHYSICAL HOLLOW GLASS-THIN SOAP BUBBLES
// =========================================================
const BUBBLE_VERT = /* glsl */ `
  attribute vec4 aSeed0; // xy = canvas UV (0..1), z = baseRadius, w = tier (0=hero, 1=med)
  attribute vec4 aSeed1; // x = phase, y = popPeriod, z = squashY, w = sinkBias

  uniform sampler2D uWashMap;
  uniform sampler2D uGrooveMap;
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
    float sinkBias = aSeed1.w;

    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec2 centerXZ = vec2((cUv.x - 0.5) * uExtWorldSize.x, (0.5 - cUv.y) * uExtWorldSize.y);

    vec2 cEdge = min(cUv, 1.0 - cUv);
    float apronFade = smoothstep(0.015, 0.055, min(cEdge.x, cEdge.y));
    vec4 wash = texture2D(uWashMap, cUv);
    float fEff = wash.g * apronFade;
    float slurry = wash.b;

    if (fEff < 0.042) {
      vVisible = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float fL = texture2D(uWashMap, cUv - vec2(texel * 2.5, 0.0)).g;
    float fR = texture2D(uWashMap, cUv + vec2(texel * 2.5, 0.0)).g;
    float fD = texture2D(uWashMap, cUv - vec2(0.0, texel * 2.5)).g;
    float fU = texture2D(uWashMap, cUv + vec2(0.0, texel * 2.5)).g;
    float edgeSlope = clamp(length(vec2(fR - fL, fU - fD)) * 3.8, 0.0, 1.0);

    float onRug;
    float surfY = sampleSurfaceElevation(cUv, onRug);
    float fSmooth, puffC;
    float foamH = computeFoamHeight(cUv, centerXZ, texel, fSmooth, puffC);

    float growth = smoothstep(0.042, 0.24, fEff);
    float crestBoost = mix(0.80, 1.22, clamp(puffC * 0.65 + edgeSlope * 0.55, 0.0, 1.0));
    float wobble = 1.0 + sin(uTime * 2.0 + phase * 6.2831) * 0.03;
    float popCycle = fract(uTime / max(popPeriod, 5.0) + phase);
    float popEnv = tier < 0.5
      ? smoothstep(0.0, 0.07, popCycle) * smoothstep(1.0, 0.96, popCycle)
      : 1.0;

    float r = baseR * growth * crestBoost * wobble * popEnv;
    if (r < 0.005) {
      vVisible = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    vec3 localP = vec3(position.x * r, position.y * r * squashY, position.z * r);
    float yEmbed = surfY + foamH * 0.96 + r * squashY * (0.18 - sinkBias * 0.16);
    vec3 worldCenter = vec3(centerXZ.x, yEmbed, centerXZ.y);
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
    vec3 L2 = normalize(vec3(-L.x * 0.85, 0.74, -L.z * 0.85));
    vec3 H2 = normalize(L2 + V + vec3(1e-5));

    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - NdotV, 2.25);

    float filmShift = NdotV * 8.4 + vPhase * 6.2831 + uTime * 0.35;
    vec3 irid = 0.56 + 0.44 * cos(vec3(0.0, 2.094, 4.188) + filmShift);

    float specSunPin = pow(max(dot(N, H), 0.0), 165.0) * 2.35;
    vec3 refl = reflect(-V, N);
    float specWindow = smoothstep(0.75, 0.94, dot(refl, L)) * 0.72;
    float specFill = pow(max(dot(N, H2), 0.0), 28.0) * 0.46;

    float dirtyB = pow(clamp(vSlurry, 0.0, 1.0), 0.80);
    vec3 rimTint = mix(vec3(0.88, 0.96, 1.0), vec3(0.76, 0.61, 0.45), dirtyB * 0.82);
    vec3 rimCol = mix(rimTint, irid * 1.14, clamp(0.48 - dirtyB * 0.32, 0.12, 0.48));

    float meniscusDark = smoothstep(-0.35, 0.25, vLocalNormal.y);
    vec3 meniscusBase = mix(vec3(0.50, 0.62, 0.70), vec3(0.42, 0.31, 0.22), dirtyB * 0.75);
    vec3 bodyCol = mix(meniscusBase, rimCol, meniscusDark);

    vec3 col = bodyCol * (0.48 + 0.64 * fresnel)
             + mix(uLightColor, vec3(1.0), 0.55) * uLightIntensity * (specSunPin + specWindow)
             + vec3(0.85, 0.94, 1.0) * specFill;

    if (uInspectMode > 0.004) {
      col = mix(col, vec3(0.14, 0.96, 1.0) * (0.75 + 0.65 * fresnel), uInspectMode * 0.85);
    }

    float specAlpha = clamp((specSunPin * 0.42 + specWindow * 0.56 + specFill * 0.32), 0.0, 0.88);
    float rimAlpha = mix(0.05 + vSlurry * 0.04, 0.76, fresnel);
    float meniscusRim = (1.0 - meniscusDark) * 0.28;
    float alpha = clamp((max(rimAlpha, specAlpha) + meniscusRim) * vVisible, 0.0, 0.90);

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

function buildBubbleInstancedGeo(THREE, count = 2600, worldScale = 1.0) {
  const baseSphere = new THREE.SphereGeometry(1, 12, 9);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseSphere.index;
  instGeo.attributes.position = baseSphere.attributes.position;
  instGeo.attributes.normal = baseSphere.attributes.normal;
  instGeo.instanceCount = count;

  const seed0 = new Float32Array(count * 4);
  const seed1 = new Float32Array(count * 4);
  const rng = mulberry32(20261226);

  const hubCount = 260;
  const hubs = [];
  for (let h = 0; h < hubCount; h++) {
    hubs.push({
      u: 0.04 + rng() * 0.92,
      v: 0.04 + rng() * 0.92,
      spread: 0.014 + rng() * 0.030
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
    if (rPick < 0.26) {
      baseRadius = (0.022 + rng() * 0.024) * worldScale;
      tier = 0.0;
    } else {
      baseRadius = (0.011 + rng() * 0.012) * worldScale;
      tier = 1.0;
    }

    const o = i * 4;
    seed0[o]     = u;
    seed0[o + 1] = v;
    seed0[o + 2] = baseRadius;
    seed0[o + 3] = tier;

    seed1[o]     = rng();
    seed1[o + 1] = 7.0 + rng() * 12.0;
    seed1[o + 2] = 0.72 + rng() * 0.22;
    seed1[o + 3] = rng();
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
  qualityTier = 'high',
  sharedUniforms
}) {
  const tex = getSharedFoamTextures(THREE);
  const washPad = washSurface.state.washPad || 0.0;
  const spanMult = washSurface.state.spanMult || 1.0;
  const extW = widthWorld * spanMult;
  const extD = depthWorld * spanMult;
  const extSizeVec = new THREE.Vector2(extW, extD);
  const worldScale = Math.max(0.85, Math.min(1.25, Math.sqrt((widthWorld * depthWorld) / 10.0)));
  const isLow = qualityTier === 'low';
  const isMed = qualityTier === 'medium';
  const shadowSegX = isLow ? 48 : (isMed ? 64 : 96);
  const shadowSegZ = isLow ? 36 : (isMed ? 48 : 72);
  const foamSegX = isLow ? 96 : (isMed ? 136 : 220);
  const foamSegZ = isLow ? 72 : (isMed ? 102 : 165);
  const bubbleCount = isLow ? 650 : (isMed ? 1200 : 2600);

  const root = new THREE.Group();
  root.name = 'FoamVolumetricGroup';

  // --- Layer 0: Grounded Directional Cast Shadow Skirt ---
  const shadowGeo = new THREE.PlaneGeometry(extW, extD, shadowSegX, shadowSegZ);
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

  // --- Layer 1: Continuous 3D Cumulus Foam + 100% Photographic Macro Soap PBR + Steep POM ---
  const foamGeo = new THREE.PlaneGeometry(extW, extD, foamSegX, foamSegZ);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.ShaderMaterial({
    vertexShader: FOAM_VERT,
    fragmentShader: FOAM_FRAG,
    uniforms: {
      uWashMap: { value: washSurface.texture },
      uGrooveMap: { value: washSurface.grooveTexture },
      uFoamAlbedo: { value: tex.albedo },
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
  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  foamMesh.renderOrder = 2;
  foamMesh.frustumCulled = false;
  root.add(foamMesh);

  // --- Layer 2: Real 3D Physical Hollow Glass-Thin Soap Bubbles ---
  const bubbleGeo = buildBubbleInstancedGeo(THREE, bubbleCount, worldScale);
  const bubbleMat = new THREE.ShaderMaterial({
    vertexShader: BUBBLE_VERT,
    fragmentShader: BUBBLE_FRAG,
    uniforms: {
      uWashMap: { value: washSurface.texture },
      uGrooveMap: { value: washSurface.grooveTexture },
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
  bubblesMesh.renderOrder = 3;
  bubblesMesh.frustumCulled = false;
  root.add(bubblesMesh);

  function syncPileHeight(newPileY) {
    shadowMat.uniforms.uPileBaseY.value = newPileY;
    foamMat.uniforms.uPileBaseY.value = newPileY;
    bubbleMat.uniforms.uPileBaseY.value = newPileY;
  }

  function dispose() {
    shadowGeo.dispose();
    shadowMat.dispose();
    foamGeo.dispose();
    foamMat.dispose();
    bubbleGeo.dispose();
    bubbleMat.dispose();
  }

  return { mesh: root, syncPileHeight, dispose };
}
