// =========================================================
// COZY CLEAN HOUSE — Topic 1 (v5): Continuous 3D Volumetric Soap Foam + 6-Step Steep POM Plateau Bubbles
// Combines the best of every physical study:
//   - ZERO discrete opaque popcorn/cauliflower spheres!
//   - ZERO blurry white cotton smoke / fog borders!
//   - ZERO flat 2D grey bubble-wrap outlines or repeating tiles!
//   - ZERO straight rectangular rug-edge cutoffs (natural WASH_PAD spillover onto wooden/tile floor!)
// Architecture (3 synchronized GPU layers):
//   Layer 0 (shadowMesh) : Clean warm-neutral directional drop shadow on BOTH rug & studio floor
//   Layer 1 (foamMesh)   : Continuous 3D billowing cumulus foam blanket with 6-step Steep Parallax Occlusion
//                          Mapping (POM) over Plateau-Law packed soap-bubble cells + crisp bubbly lace edges
//                          + clean luminous snow-pearl-to-cool-sky translucency + wet glossy pin-glints!
//   Layer 2 (bubblesMesh): 3,200 real 3D physical hollow glass-thin soap bubbles with transparent centers,
//                          curved window reflections & subtle rainbow soap-film iridescence!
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

// Shared elevation & continuous 3D cumulus billow helpers across Shadow, Foam Blanket, and 3D Hollow Bubbles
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

  // Smooth continuous 3D cumulus cloud swells (plump rounded pillows, zero sharp dough creases, zero isolated balls!)
  float worleyBillow(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float best = 0.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = 0.15 + hash22(n + g) * 0.70;
        vec2 d = g + o - f;
        float rad = 0.76 + hash21(n + g + vec2(7.3, 19.1)) * 0.30;
        float r2 = dot(d, d) / max(rad * rad, 1e-4);
        if (r2 < 1.0) {
          float dome = pow(max(0.0, 1.0 - r2), 1.25);
          float k = 0.36;
          float h = clamp(0.5 + 0.5 * (dome - best) / k, 0.0, 1.0);
          best = mix(best, dome, h) + k * h * (1.0 - h);
        }
      }
    }
    return clamp(best, 0.0, 1.10);
  }

  float roundedBoxSDF(vec2 p, vec2 halfExt, float r) {
    vec2 q = abs(p) - halfExt + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  // Smooth rug-to-floor elevation drape so foam flows seamlessly OVER rug edges onto the oak/stone floor!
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

    // Calibrated in real world scale for 4.5x3.0 rugs (each billow ~35-55cm soft continuous swell)
    float bigPuff = worleyBillow(worldXZ * 2.15 + vec2(1.4, 2.7));
    float medPuff = worleyBillow(worldXZ * 4.60 - vec2(3.9, 1.8));
    float puffField = clamp(bigPuff * 0.62 + medPuff * 0.38, 0.0, 1.0);
    outPuff = puffField;

    vec4 gr = texture2D(uGrooveMap, uv);
    float swirlUndul = (gr.r - 0.5) * gr.g * 0.012 * smoothstep(0.14, 0.52, f);

    // Rich continuous 3D foam thickness (~0.12..0.19 units tall on thick mounds!)
    float baseMound = smoothstep(0.035, 0.24, f) * 0.026
                    + pow(clamp(f, 0.0, 1.0), 1.22) * 0.088
                    + smoothstep(0.60, 1.0, f) * 0.044;

    float domeMod = 0.64 + bigPuff * 0.40 + medPuff * 0.20;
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
// LAYER 1: CONTINUOUS 3D CUMULUS FOAM + 6-STEP STEEP POM PACKED PLATEAU BUBBLES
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

  // Plateau-Law Packed Soap-Bubble Voronoi Cell:
  // Real dense soap foam forms tightly packed polygonal cells with plump rounded domes
  // and razor-thin translucent Plateau borders (F2 - F1) — ZERO gaps, ZERO dark grey ink rings!
  // Returns vec2(domeHeight 0..1, plateauCrease 0..1)
  vec2 plateauBubbleLayer(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = 0.14 + hash22(n + g) * 0.72;
        vec2 r = g + o - f;
        float dd = dot(r, r);
        if (dd < d1) {
          d2 = d1;
          d1 = dd;
        } else if (dd < d2) {
          d2 = dd;
        }
      }
    }
    float r1 = sqrt(d1);
    float r2 = sqrt(d2);
    // Exact distance to cell Plateau border (0 right on thin soap wall, rises cleanly to center!)
    float borderDist = r2 - r1;
    // Plump spherical bubble dome profile obeying Plateau's Laws
    float dome = sqrt(clamp(smoothstep(0.0, 0.44, borderDist) * (1.0 - min(d1 * 0.95, 0.72) * 0.35), 0.0, 1.0));
    float crease = 1.0 - smoothstep(0.0, 0.12, borderDist);
    return vec2(dome, crease);
  }

  // Fast dual-scale non-repeating photographic micro-lather height for crisp micro-bubble froth
  float sampleMicroFrothH(vec2 wXZ) {
    // Two irrational-angle rotated lookups so macro tiling is mathematically impossible
    const mat2 R1 = mat2(0.866, -0.500, 0.500, 0.866);
    const mat2 R2 = mat2(-0.616, -0.788, 0.788, -0.616);
    float hA = texture2D(uFoamHeight, (R1 * wXZ) * 2.1).r;
    float hB = texture2D(uFoamHeight, (R2 * wXZ) * 3.7 + vec2(1.7, 3.1)).r;
    return hA * 0.56 + hB * 0.44;
  }

  // Combined Multi-Scale 3D Packed Soap-Bubble Heightfield (evaluated per-pixel inside Steep POM!)
  float evalFoamBubbleHeight(vec2 wXZ, out float outCrease) {
    vec2 bigB = plateauBubbleLayer(wXZ * 6.8);
    vec2 medB = plateauBubbleLayer(wXZ * 15.5 + vec2(3.7, 2.1));
    float microH = sampleMicroFrothH(wXZ);

    // Smoothly nest medium bubbles inside & around macro Plateau cells + micro-lather aeration!
    float h = clamp(bigB.x * 0.50 + medB.x * 0.34 + microH * 0.24, 0.0, 1.0);
    outCrease = clamp(bigB.y * 0.65 + medB.y * 0.35, 0.0, 1.0);
    return h;
  }

  void main() {
    vec2 canvasEdge = min(vUv, 1.0 - vUv);
    float apronFade = smoothstep(0.010, 0.048, min(canvasEdge.x, canvasEdge.y));

    vec4 wash = texture2D(uWashMap, vUv);
    float foamRaw = wash.g;
    float slurry = wash.b;
    float foam = mix(foamRaw, vSmoothFoam, 0.52) * apronFade;
    if (foam < 0.03) discard;

    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec3 H = normalize(L + V + vec3(1e-5));

    // =========================================================
    // 1. 6-STEP STEEP PARALLAX OCCLUSION MAPPING (POM) FOR TRUE 3D BUBBLE DEPTH!
    // Gives razor-crisp, zero-blur 3D packed soap bubbles that physically occlude one another
    // as you move the camera — the exact same secret that made our tufted carpet macro look real!
    // =========================================================
    float pomScale = 0.032 * smoothstep(0.06, 0.52, foam);
    vec2 pomDir = (-V.xz / max(V.y, 0.38)) * pomScale;
    const int POM_STEPS = 6;
    float layerStep = 1.0 / float(POM_STEPS);
    vec2 stepXZ = pomDir * layerStep;

    vec2 curXZ = vWorldPos.xz;
    float curLayer = 1.0;
    float prevLayer = 1.0;
    float curCrease = 0.0;
    float curH = evalFoamBubbleHeight(curXZ, curCrease);
    float prevH = curH;

    for (int i = 0; i < POM_STEPS; i++) {
      if (curH >= curLayer) break;
      prevH = curH;
      prevLayer = curLayer;
      curXZ += stepXZ;
      curLayer -= layerStep;
      curH = evalFoamBubbleHeight(curXZ, curCrease);
    }

    // Sub-step linear refinement for silky-smooth zero-stairstep 3D dome silhouette
    float afterD = curH - curLayer;
    float beforeD = prevLayer - prevH;
    float tRef = clamp(afterD / max(afterD + beforeD, 1e-4), 0.0, 1.0);
    vec2 hitXZ = curXZ - stepXZ * tRef;
    float hitCrease = 0.0;
    float hitH = evalFoamBubbleHeight(hitXZ, hitCrease);

    // =========================================================
    // 2. CRISP BUBBLY LACE EDGE CUTOFF (ELIMINATES BLURRY WHITE SMOKE / FOG BORDER!)
    // Thin outer edges break cleanly into sharp translucent soap-bubble clusters, NEVER Gaussian fog!
    // =========================================================
    vec2 edgeCell = plateauBubbleLayer(hitXZ * 8.5 + vec2(1.3, 4.7));
    float laceHeight = hitH * 0.62 + edgeCell.x * 0.38;
    float edgeField = foam + (laceHeight - 0.50) * 0.34 * (1.0 - smoothstep(0.35, 0.80, foam));
    // Sharp, crisp ~2mm liquid meniscus transition (zero foggy cotton aura!)
    float alphaEdge = smoothstep(0.095, 0.145, edgeField);
    if (alphaEdge < 0.02) discard;

    // =========================================================
    // 3. RAZOR-SHARP PER-PIXEL 3D BUBBLE NORMALS AT THE POM HIT POINT!
    // =========================================================
    float eps = 0.0055;
    float cTmp;
    float hR = evalFoamBubbleHeight(hitXZ + vec2(eps, 0.0), cTmp);
    float hL = evalFoamBubbleHeight(hitXZ - vec2(eps, 0.0), cTmp);
    float hU = evalFoamBubbleHeight(hitXZ + vec2(0.0, eps), cTmp);
    float hD = evalFoamBubbleHeight(hitXZ - vec2(0.0, eps), cTmp);
    vec2 pomGrad = vec2(hL - hR, hD - hU) / (2.0 * eps);

    // High-frequency crisp photographic micro-bubble normal (dual irrational rotation, zero tiling!)
    const mat2 R1  = mat2( 0.866, -0.500,  0.500,  0.866);
    const mat2 R1T = mat2( 0.866,  0.500, -0.500,  0.866);
    const mat2 R2  = mat2(-0.616, -0.788,  0.788, -0.616);
    const mat2 R2T = mat2(-0.616,  0.788, -0.788, -0.616);
    vec2 fnA = texture2D(uFoamNormal, (R1 * hitXZ) * 2.1).xy * 2.0 - 1.0;
    vec2 fnB = texture2D(uFoamNormal, (R2 * hitXZ) * 3.7 + vec2(1.7, 3.1)).xy * 2.0 - 1.0;
    vec2 microN = (R1T * fnA) * 0.55 + (R2T * fnB) * 0.45;

    // Soft organic rotary brush fluid swirl
    float wt = 1.0 / max(uWashTexSize, 64.0);
    vec4 gr = texture2D(uGrooveMap, vUv);
    float swirlStr = gr.g * smoothstep(0.16, 0.50, foam);
    float gL = texture2D(uGrooveMap, vUv - vec2(wt * 1.6, 0.0)).r;
    float gR = texture2D(uGrooveMap, vUv + vec2(wt * 1.6, 0.0)).r;
    float gD = texture2D(uGrooveMap, vUv - vec2(0.0, wt * 1.6)).r;
    float gU = texture2D(uGrooveMap, vUv + vec2(0.0, wt * 1.6)).r;
    float swirlRidge = gr.r;

    vec3 macroN = normalize(vMacroNormal + vec3(0.0, 1e-5, 0.0));
    vec3 N = normalize(vec3(
      macroN.x * 1.10 + pomGrad.x * 0.020 + microN.x * 0.36 + (gL - gR) * 0.62 * swirlStr,
      max(0.38, macroN.y),
      macroN.z * 1.10 + pomGrad.y * 0.020 - microN.y * 0.36 + (gU - gD) * 0.62 * swirlStr
    ) + vec3(0.0, 1e-5, 0.0));

    // =========================================================
    // 4. CLEAN LUMINOUS WET SOAP-FOAM OPTICS (ZERO MUDDY GREY, ZERO GREEN SOUP, ZERO CHALK FLAT!)
    // =========================================================
    float ndotlMacro = dot(macroN, L);
    float ndotlBubble = dot(N, L);
    float sunMacro = clamp((ndotlMacro + 0.42) / 1.42, 0.0, 1.0);
    float sunBubble = clamp((ndotlBubble + 0.48) / 1.48, 0.0, 1.0);

    // Subtle, clean depth shading inside macro billow valleys & Plateau bubble crevices (NO dark grey outlines!)
    float macroDepth = mix(0.81, 1.06, smoothstep(0.10, 0.88, vPuffCrest));
    float bubbleRelief = mix(0.85, 1.07, hitH);
    // Crisp Plateau border transmits cool luminous light (subtle translucent edge, NEVER dark grey pencil line!)
    float plateauLight = 1.0 - hitCrease * 0.11;

    // Clean pearlescent white -> creamy whipped cappuccino -> rich chocolate-latte slurry
    float swNoise = vNoise(hitXZ * 4.5 + vec2(slurry * 1.5, -foam * 1.1));
    float marble = clamp(slurry * (0.88 + (swNoise - 0.5) * 0.36 + (swirlRidge - 0.5) * 0.42 * swirlStr), 0.0, 1.0);
    vec3 colSnow  = vec3(0.97, 0.99, 1.00);
    vec3 colCream = vec3(0.73, 0.61, 0.49);
    vec3 colMocha = vec3(0.41, 0.31, 0.21);
    vec3 baseTint = marble < 0.5
      ? mix(colSnow, colCream, marble * 2.0)
      : mix(colCream, colMocha, (marble - 0.5) * 2.0);

    float swirlTint = mix(1.0, 0.90 + 0.20 * swirlRidge, swirlStr * 0.85);
    vec3 albedo = baseTint * macroDepth * bubbleRelief * plateauLight * swirlTint;

    // Luminous airy cool-sky valley bounce vs warm sunlit dome tops (clean sculptural volume!)
    vec3 valleyTint = mix(vec3(0.67, 0.81, 0.90), vec3(0.56, 0.47, 0.39), marble * 0.78);
    vec3 crestTint  = mix(vec3(1.04, 1.02, 0.99), vec3(1.02, 0.96, 0.89), marble * 0.55);
    vec3 hemiCol = mix(valleyTint, crestTint, smoothstep(0.16, 0.86, sunMacro * 0.64 + vPuffCrest * 0.36));

    vec3 ambLight = uAmbientColor * uAmbientIntensity * 0.78 * hemiCol;
    vec3 sunLight = mix(uLightColor, vec3(1.0, 0.99, 0.97), 0.52) * uLightIntensity * sunBubble * 0.78;
    vec3 lit = albedo * (ambLight + sunLight);

    // CRISP WET LIQUID SPECULAR GLINTS ON EVERY SINGLE PACKED BUBBLE DOME!
    // (This crisp liquid highlight pattern is what makes real macro soap foam unmistakably sharp & bubbly!)
    float wetSheen = pow(max(dot(N, H), 0.0), 32.0) * 0.24;
    float bubbleSpec = pow(max(dot(N, H), 0.0), 135.0) * (0.48 + 1.55 * hitH);
    // Subtle soap-film rainbow glint on the sharpest wet bubble crests
    vec3 irid = 0.58 + 0.42 * cos(vec3(0.0, 2.094, 4.188) + length(pomGrad) * 0.45 + hitXZ.x * 5.0);
    lit += vec3(1.0, 0.998, 0.995) * (wetSheen + bubbleSpec * 1.05);
    lit += irid * bubbleSpec * 0.26 * (1.0 - marble * 0.68);

    // Milky translucent subsurface Fresnel rim
    float NdotV = clamp(dot(macroN, V), 0.0, 1.0);
    float sssRim = pow(1.0 - NdotV, 2.3);
    vec3 sssCol = mix(vec3(0.88, 0.96, 1.0), vec3(0.84, 0.71, 0.56), marble * 0.75);
    lit += sssCol * sssRim * 0.18;

    // Gentle courtyard dappled breeze (subtle so clean foam never looks blotchy!)
    if (uInspectMode < 0.5) {
      vec2 breeze = vec2(sin(uTime * 0.42) * 0.14, cos(uTime * 0.31) * 0.11);
      float d1 = vNoise(hitXZ * 0.65 + breeze + vec2(1.4, 2.2));
      float d2 = vNoise(hitXZ * 1.35 - breeze * 0.7 + vec2(5.1, 0.8));
      float dapple = smoothstep(0.28, 0.78, d1 * 0.65 + d2 * 0.35);
      lit *= mix(1.0, mix(0.93, 1.04, dapple), 0.55 * (1.0 - uInspectMode * 2.0));
    }

    if (uInspectMode > 0.004) {
      float scan = 0.86 + 0.14 * sin(uTime * 3.0);
      vec3 uvCyan = vec3(0.08, 0.94, 1.0) * (0.68 + 0.35 * hitH) * scan;
      lit = mix(lit, uvCyan, uInspectMode * 0.90);
    }

    // Crisp translucent soapy opacity: thin bubbly lace edges let wet carpet & wood show cleanly through,
    // thick cumulus mounds are rich & lush!
    float bodyOpacity = mix(0.62, 0.96, smoothstep(0.14, 0.48, edgeField));
    float finalAlpha = clamp(alphaEdge * bodyOpacity, 0.0, 0.97);
    gl_FragColor = vec4(lit, finalAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// =========================================================
// LAYER 2: 3,200 REAL 3D PHYSICAL HOLLOW GLASS-THIN SOAP BUBBLES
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

    if (fEff < 0.065) {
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

    float growth = smoothstep(0.065, 0.25, fEff);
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
    // Embed each hollow bubble half-way into the POM-sculpted foam bed so it sits physically attached!
    float yEmbed = surfY + foamH * 0.96 + r * squashY * (0.20 - sinkBias * 0.16);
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

    float filmShift = NdotV * 7.8 + vPhase * 6.2831 + uTime * 0.30;
    vec3 irid = 0.58 + 0.42 * cos(vec3(0.0, 2.094, 4.188) + filmShift);

    float specSunPin = pow(max(dot(N, H), 0.0), 160.0) * 2.25;
    vec3 refl = reflect(-V, N);
    float specWindow = smoothstep(0.75, 0.94, dot(refl, L)) * 0.68;
    float specFill = pow(max(dot(N, H2), 0.0), 28.0) * 0.44;

    vec3 rimTint = mix(vec3(0.86, 0.95, 1.0), vec3(0.86, 0.78, 0.68), vSlurry * 0.65);
    vec3 rimCol = mix(rimTint, irid * 1.10, 0.36 - vSlurry * 0.16);

    float meniscusDark = smoothstep(-0.35, 0.25, vLocalNormal.y);
    vec3 bodyCol = mix(vec3(0.50, 0.62, 0.70), rimCol, meniscusDark);

    vec3 col = bodyCol * (0.48 + 0.64 * fresnel)
             + mix(uLightColor, vec3(1.0), 0.55) * uLightIntensity * (specSunPin + specWindow)
             + vec3(0.85, 0.94, 1.0) * specFill;

    if (uInspectMode > 0.004) {
      col = mix(col, vec3(0.14, 0.96, 1.0) * (0.75 + 0.65 * fresnel), uInspectMode * 0.85);
    }

    // True hollow crystal-thin soap bubble: transparent core showing crisp POM bubbles beneath, glossy rim!
    float specAlpha = clamp((specSunPin * 0.42 + specWindow * 0.56 + specFill * 0.32), 0.0, 0.88);
    float rimAlpha = mix(0.06 + vSlurry * 0.05, 0.78, fresnel);
    float meniscusRim = (1.0 - meniscusDark) * 0.32;
    float alpha = clamp((max(rimAlpha, specAlpha) + meniscusRim) * vVisible, 0.0, 0.92);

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

// Clustered readable hollow soap bubbles (proportioned to real rug world dimensions!)
function buildBubbleInstancedGeo(THREE, count = 3200, worldScale = 1.0) {
  const baseSphere = new THREE.SphereGeometry(1, 12, 9);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseSphere.index;
  instGeo.attributes.position = baseSphere.attributes.position;
  instGeo.attributes.normal = baseSphere.attributes.normal;
  instGeo.instanceCount = count;

  const seed0 = new Float32Array(count * 4);
  const seed1 = new Float32Array(count * 4);
  const rng = mulberry32(20261225);

  const hubCount = 300;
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
    if (rng() < 0.68) {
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
    if (rPick < 0.25) {
      // Plump hero transparent glass-thin soap bubbles
      baseRadius = (0.022 + rng() * 0.024) * worldScale;
      tier = 0.0;
    } else {
      // Crisp medium transparent soap bubbles (never 1px glitter dots!)
      baseRadius = (0.012 + rng() * 0.012) * worldScale;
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
  sharedUniforms
}) {
  const tex = getSharedFoamTextures(THREE);
  const washPad = washSurface.state.washPad || 0.0;
  const spanMult = washSurface.state.spanMult || 1.0;
  const extW = widthWorld * spanMult;
  const extD = depthWorld * spanMult;
  const extSizeVec = new THREE.Vector2(extW, extD);
  // Keep physical bubble sizes consistent across small shaped rugs & full 4.5x3.0 carpets
  const worldScale = Math.max(0.85, Math.min(1.25, Math.sqrt((widthWorld * depthWorld) / 10.0)));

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

  // --- Layer 1: Continuous 3D Cumulus Foam + 6-Step Steep POM Packed Plateau Bubbles ---
  const foamGeo = new THREE.PlaneGeometry(extW, extD, 220, 165);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.ShaderMaterial({
    vertexShader: FOAM_VERT,
    fragmentShader: FOAM_FRAG,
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
  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  foamMesh.renderOrder = 2;
  foamMesh.frustumCulled = false;
  root.add(foamMesh);

  // --- Layer 2: 3,200 Real 3D Physical Hollow Glass-Thin Soap Bubbles ---
  const bubbleGeo = buildBubbleInstancedGeo(THREE, 3200, worldScale);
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
