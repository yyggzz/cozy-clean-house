// =========================================================
// COZY CLEAN HOUSE — Topic 1 (v3): True 3D Volumetric Cumulus Soap Foam Engine
// 3 Synchronized GPU Layers (zero flat 2D sticker, zero chalk-white, zero straight rug-edge cutoff!):
//   Layer 0 (shadowMesh) : Real directional drop & contact shadows cast onto BOTH the rug AND wooden/tile floor!
//   Layer 1 (foamMesh)   : Tall 3D Worley cumulus billowing pillows draping naturally OVER the rug edge onto the floor,
//                          with warm sunlit pearlescent crests, cool sky-aqua shadow troughs & semi-translucent edges!
//   Layer 2 (bubblesMesh): 2,400 GPU-driven real 3D physical hollow translucent soap bubbles (InstancedBufferGeometry)
//                          with see-through centers, glossy Fresnel rims, dual window speculars & rainbow iridescence!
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

// Shared GLSL helpers used identically across Shadow, Cumulus Foam, and 3D Bubble shaders
// so 3D bubbles sit 100% physically locked onto the billowing foam mounds & rug-to-floor drape!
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

  // True 3D plush frothy cumulus pillows (soft rounded cloud domes, zero flat tables & zero sharp dough creases!)
  float worleyBillow(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float best = 0.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = 0.14 + hash22(n + g) * 0.72;
        vec2 d = g + o - f;
        float rad = 0.72 + hash21(n + g + vec2(7.3, 19.1)) * 0.34;
        float r2 = dot(d, d) / max(rad * rad, 1e-4);
        if (r2 < 1.0) {
          // Smooth airy pillow dome with soft rounded base (no harsh vertical V-pinches!)
          float dome = pow(max(0.0, 1.0 - r2), 1.28);
          float k = 0.34;
          float h = clamp(0.5 + 0.5 * (dome - best) / k, 0.0, 1.0);
          best = mix(best, dome, h) + k * h * (1.0 - h);
        }
      }
    }
    return clamp(best, 0.0, 1.12);
  }

  float roundedBoxSDF(vec2 p, vec2 halfExt, float r) {
    vec2 q = abs(p) - halfExt + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  // Smooth rug-to-floor surface elevation so foam drapes right over the rug's 3D edge onto the studio floor!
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
      // Smoothly drapes down across the bevelled overlock edge onto the floor
      onRug = 1.0 - smoothstep(-0.022, 0.028, sd);
    }
    outOnRug = onRug;
    return mix(0.002, uPileBaseY, onRug);
  }

  // Smooth 9-tap Gaussian foam density sample for plush sculptural cloud volumes
  float sampleSmoothFoam(vec2 uv, float texel) {
    float t = texel * 1.9;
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

    // Genuine 3D cumulus billowing domes (airy rounded soap clouds with soft valleys!)
    float bigPuff = worleyBillow(worldXZ * 3.45 + vec2(1.4, 2.7));
    float medPuff = worleyBillow(worldXZ * 7.40 - vec2(3.9, 1.8));
    float puffField = clamp(bigPuff * 0.62 + medPuff * 0.38, 0.0, 1.0);
    outPuff = puffField;

    // Gentle whipped swirl undulation from rotary brush
    vec4 gr = texture2D(uGrooveMap, uv);
    float swirlUndul = (gr.r - 0.5) * gr.g * 0.011 * smoothstep(0.14, 0.52, f);

    // Real 3D sculptural thickness: soft feathering at thin edges, rising to plump 0.13..0.19 billowing clouds!
    float baseMound = smoothstep(0.035, 0.22, f) * 0.024
                    + pow(clamp(f, 0.0, 1.0), 1.22) * 0.082
                    + smoothstep(0.58, 1.0, f) * 0.044;

    float domeMod = 0.58 + bigPuff * 0.46 + medPuff * 0.24;
    return max(0.0, baseMound * domeMod + swirlUndul);
  }
`;

// =========================================================
// LAYER 0: GROUNDED DIRECTIONAL DROP SHADOW & CONTACT AO SKIRT
// Casts real soft shadows from overhanging 3D foam mounds onto BOTH the rug AND wooden/tile floor!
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
    pos.y += mix(0.0022, uPileBaseY + 0.0018, onRug);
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
    // Project overhanging foam shadow slightly opposite sunlight direction onto rug & studio floor
    vec2 shiftWorld = -L.xz * 0.068;
    vec2 shiftUv = vec2(shiftWorld.x / max(uExtWorldSize.x, 0.1), -shiftWorld.y / max(uExtWorldSize.y, 0.1));

    float fHere = texture2D(uWashMap, vUv).g;
    float fCast = texture2D(uWashMap, clamp(vUv - shiftUv, vec2(0.002), vec2(0.998))).g;
    float fCastFar = texture2D(uWashMap, clamp(vUv - shiftUv * 1.65, vec2(0.002), vec2(0.998))).g;

    float castShadow = smoothstep(0.16, 0.68, fCast) * 0.72 + smoothstep(0.28, 0.82, fCastFar) * 0.28;
    float contactShadow = smoothstep(0.12, 0.48, fHere);
    // Soft warm-neutral cast shadow under thick 3D foam mounds (zero dark outline around thin wispy edge suds!)
    float floorBoost = mix(0.92, 0.52, vOnRug);
    float shadowAlpha = clamp((castShadow * 0.30 + contactShadow * 0.14) * floorBoost, 0.0, 0.38);

    if (shadowAlpha < 0.01) discard;
    vec3 shadowCol = vec3(0.14, 0.12, 0.11);
    gl_FragColor = vec4(shadowCol, shadowAlpha);
  }
`;

// =========================================================
// LAYER 1: SCULPTURAL 3D CUMULUS CLOUD FOAM BLANKET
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

    // Finite-difference 3D normal across both the billowing cumulus clouds AND the rug-edge drape!
    float stepW = 0.034;
    vec2 stepUv = vec2(stepW / max(uExtWorldSize.x, 0.1), stepW / max(uExtWorldSize.y, 0.1));
    float fTmp, pTmp, rTmp;
    float yL = sampleSurfaceElevation(uv - vec2(stepUv.x, 0.0), rTmp) + computeFoamHeight(uv - vec2(stepUv.x, 0.0), wXZ - vec2(stepW, 0.0), texel, fTmp, pTmp);
    float yR = sampleSurfaceElevation(uv + vec2(stepUv.x, 0.0), rTmp) + computeFoamHeight(uv + vec2(stepUv.x, 0.0), wXZ + vec2(stepW, 0.0), texel, fTmp, pTmp);
    float yD = sampleSurfaceElevation(uv - vec2(0.0, stepUv.y), rTmp) + computeFoamHeight(uv - vec2(0.0, stepUv.y), wXZ + vec2(0.0, stepW), texel, fTmp, pTmp);
    float yU = sampleSurfaceElevation(uv + vec2(0.0, stepUv.y), rTmp) + computeFoamHeight(uv + vec2(0.0, stepUv.y), wXZ - vec2(0.0, stepW), texel, fTmp, pTmp);

    float dHx = (yR - yL) / max(2.0 * stepW, 1e-4);
    float dHz = (yD - yU) / max(2.0 * stepW, 1e-4);
    vMacroNormal = normalize(vec3(-dHx * 1.45, 1.0, -dHz * 1.45) + vec3(0.0, 1e-5, 0.0));

    float breathe = sin(uTime * 1.25 + wXZ.x * 3.8 + wXZ.y * 3.4) * 0.0012 * smoothstep(0.28, 0.9, fCenter);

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
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Non-repeating rotated micro-mousse sampling (soft creamy micro-lather only — ZERO flat bubble-wrap circles!)
  void sampleFoamNoTile(vec2 uv, out vec2 outNxy, out float outH) {
    vec2 i = floor(uv);
    vec2 f = fract(uv);
    vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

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
        vec2 nSample = texture2D(uFoamNormal, rUv).xy * 2.0 - 1.0;
        accN += (mat2(ca, sa, -sa, ca) * nSample) * weight;
        accH += texture2D(uFoamHeight, rUv).r * weight;
      }
    }
    outNxy = accN;
    outH = accH;
  }

  // Plump rounded Voronoi cloud-lobe silhouette so foam edges form organic billowing puffs (NOT straight lines!)
  float bubbleScallop(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float md = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = 0.14 + hash22(n + g) * 0.72;
        vec2 r = g + o - f;
        md = min(md, dot(r, r));
      }
    }
    return clamp(1.0 - sqrt(md) * 1.08, 0.0, 1.0);
  }

  void main() {
    // NO rugMask clipping! Foam flows organically over the rug edge onto the wooden/tile studio floor!
    // Only gently dissolve right at the very outer edge of the extended floor apron canvas
    vec2 canvasEdge = min(vUv, 1.0 - vUv);
    float apronFade = smoothstep(0.008, 0.045, min(canvasEdge.x, canvasEdge.y));

    vec4 wash = texture2D(uWashMap, vUv);
    float foamRaw = wash.g;
    float slurry = wash.b;
    float foam = mix(foamRaw, vSmoothFoam, 0.55) * apronFade;
    if (foam < 0.025) discard;

    vec2 wXZ = vWorldPos.xz;
    float wt = 1.0 / max(uWashTexSize, 64.0);

    // 1. Creamy aerated micro-lather normal & relief (frothy aerated soap body beneath the 5,600 real 3D bubbles!)
    vec2 microNxy;
    float microH;
    sampleFoamNoTile(wXZ * 3.1, microNxy, microH);
    vec2 microNxy2;
    float microH2;
    sampleFoamNoTile(wXZ * 7.2 + vec2(4.1, 2.3), microNxy2, microH2);
    vec2 frothNxy = microNxy * 0.58 + microNxy2 * 0.42;
    float frothH = microH * 0.58 + microH2 * 0.42;

    // 2. Plump billowing cloud-lobe silhouette edge (feathers smoothly over rug AND floor!)
    float scBig = bubbleScallop(wXZ * 4.2);
    float scMed = bubbleScallop(wXZ * 9.5 + vec2(3.1, 7.4));
    float edgeLobe = (scBig * 0.65 + scMed * 0.35 - 0.44) * 0.26;
    float shapedFoam = foam + edgeLobe * (1.0 - smoothstep(0.38, 0.85, foam));

    float edgeAlpha = smoothstep(0.055, 0.24, shapedFoam);
    if (edgeAlpha < 0.015) discard;

    // 3. Soft organic whipped brush swirl (creamy fluid streaks when scrubbing)
    vec4 gr = texture2D(uGrooveMap, vUv);
    float swirlStr = gr.g * smoothstep(0.14, 0.48, foam);
    float gL = texture2D(uGrooveMap, vUv - vec2(wt * 1.6, 0.0)).r;
    float gR = texture2D(uGrooveMap, vUv + vec2(wt * 1.6, 0.0)).r;
    float gD = texture2D(uGrooveMap, vUv - vec2(0.0, wt * 1.6)).r;
    float gU = texture2D(uGrooveMap, vUv + vec2(0.0, wt * 1.6)).r;
    float swirlRidge = gr.r;

    // Dominant sculptural 3D cumulus normal + airy frothy micro-lather bump + creamy brush swirl!
    vec3 macroN = normalize(vMacroNormal + vec3(0.0, 1e-5, 0.0));
    vec3 N = normalize(vec3(
      macroN.x * 1.18 + frothNxy.x * 0.42 + (gL - gR) * 0.58 * swirlStr,
      max(0.36, macroN.y),
      macroN.z * 1.18 - frothNxy.y * 0.42 + (gU - gD) * 0.58 * swirlStr
    ) + vec3(0.0, 1e-5, 0.0));

    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 H = normalize(L + V + vec3(1e-5));

    // 4. GENUINE 3D CUMULUS LIGHTING (Fixes "太白了" & "没有立体感"!):
    //   - Sunlit pillow dome tops: luminous airy pearl-white (NOT clipped flat 255 white!)
    //   - Shaded undersides & pillow valleys: cool translucent misty-aqua / sky-cerulean shadow depth!
    float ndotlMacro = dot(macroN, L);
    float ndotlFine = dot(N, L);
    float sunWrap = clamp((ndotlFine + 0.44) / 1.44, 0.0, 1.0);
    float macroSun = clamp((ndotlMacro + 0.36) / 1.36, 0.0, 1.0);
    // Airy crevice occlusion between neighboring 3D cumulus pillows (plump cloud separation, never dark mud cracks!)
    float creviceAo = mix(0.77, 1.05, smoothstep(0.08, 0.85, vPuffCrest));
    float baseCurlAo = mix(0.80, 1.0, smoothstep(0.06, 0.36, shapedFoam));

    // Milky subsurface scattering (translucent airy glow through cloud crests & thin edges!)
    float NdotV = max(dot(macroN, V), 0.0);
    float fresnelRim = pow(clamp(1.0 - NdotV, 0.0, 1.0), 2.3);
    float backScatter = pow(clamp(dot(-L, V) * 0.5 + 0.5, 0.0, 1.0), 2.0) * smoothstep(0.15, 0.85, vPuffCrest);
    float thinEdgeGlow = smoothstep(0.06, 0.25, shapedFoam) * (1.0 - smoothstep(0.30, 0.68, shapedFoam));

    // Crisp aerated micro-bubble specular sparkles across the frothy surface
    float microSparkle = pow(max(dot(N, H), 0.0), 92.0) * (0.32 + 0.85 * frothH);
    float wetGloss = pow(max(dot(N, H), 0.0), 24.0) * 0.18;

    // 5. NATURAL PEARLESCENT SPA FOAM -> WHIPPED CAPPUCCINO -> RICH LATTE SLURRY!
    float swNoise = vNoise(wXZ * 5.2 + vec2(slurry * 1.6, -foam * 1.2));
    float marble = clamp(slurry * (0.88 + (swNoise - 0.5) * 0.38 + (swirlRidge - 0.5) * 0.42 * swirlStr), 0.0, 1.0);
    vec3 colPearl = vec3(0.92, 0.95, 0.97);
    vec3 colCream = vec3(0.71, 0.59, 0.47);
    vec3 colMocha = vec3(0.39, 0.29, 0.20);
    vec3 foamTint = marble < 0.5
      ? mix(colPearl, colCream, marble * 2.0)
      : mix(colCream, colMocha, (marble - 0.5) * 2.0);

    float mousseGrain = mix(0.88, 1.06, frothH);
    float swirlTint = mix(1.0, 0.91 + 0.18 * swirlRidge, swirlStr * 0.85);
    vec3 albedo = foamTint * mousseGrain * swirlTint * creviceAo * baseCurlAo;

    // Rich warm-sunlit crest vs cool translucent sky-cerulean trough shading (instant sculptural 3D volume!)
    vec3 coolShadowTint = mix(vec3(0.62, 0.74, 0.84), vec3(0.56, 0.48, 0.41), marble * 0.78);
    vec3 warmSunTint    = mix(vec3(1.04, 1.02, 0.99), vec3(1.02, 0.96, 0.88), marble * 0.55);
    vec3 hemiBounce = mix(coolShadowTint, warmSunTint, smoothstep(0.16, 0.86, macroSun * 0.66 + vPuffCrest * 0.34));

    vec3 sunLight = mix(uLightColor, vec3(1.0, 0.98, 0.95), 0.45) * uLightIntensity * sunWrap * 0.74;
    vec3 ambLight = uAmbientColor * uAmbientIntensity * 0.68 * hemiBounce;
    vec3 lit = albedo * (ambLight + sunLight);

    // Translucent subsurface glow + crisp aerated bubble micro-sparkles
    vec3 sssCol = mix(vec3(0.82, 0.93, 0.98), vec3(0.82, 0.68, 0.52), marble * 0.75);
    lit += sssCol * (fresnelRim * 0.22 + backScatter * 0.11 + thinEdgeGlow * 0.14) * creviceAo;
    lit += vec3(1.0, 0.995, 0.99) * (wetGloss + microSparkle * 1.15);

    // Afternoon courtyard dappled sunlight (matching rug & floor seamlessly!)
    if (uInspectMode < 0.5) {
      vec2 breeze = vec2(sin(uTime * 0.42) * 0.14, cos(uTime * 0.31) * 0.11);
      float d1 = vNoise(wXZ * 0.72 + breeze + vec2(1.4, 2.2));
      float d2 = vNoise(wXZ * 1.45 - breeze * 0.7 + vec2(5.1, 0.8));
      float dapple = smoothstep(0.28, 0.78, d1 * 0.65 + d2 * 0.35);
      lit *= mix(1.0, mix(0.86, 1.05, dapple), 0.70 * (1.0 - uInspectMode * 2.0));
    }

    // UV Inspection Lamp mode
    if (uInspectMode > 0.004) {
      float scan = 0.86 + 0.14 * sin(uTime * 3.0);
      vec3 uvCyan = vec3(0.08, 0.94, 1.0) * (0.68 + 0.35 * vPuffCrest) * scan;
      lit = mix(lit, uvCyan, uInspectMode * 0.90);
    }

    // Genuine semi-translucent soapy opacity: thin sprayed/scrubbed areas let wet carpet & wood grain glow softly through!
    float thicknessOpacity = mix(0.24, 0.92, smoothstep(0.10, 0.62, shapedFoam));
    float finalAlpha = clamp(edgeAlpha * thicknessOpacity, 0.0, 0.93);
    gl_FragColor = vec4(lit, finalAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// =========================================================
// LAYER 2: 2,400 REAL 3D PHYSICAL HOLLOW TRANSLUCENT SOAP BUBBLES!
// GPU-evaluated spherical thin-film soap bubbles that pop, breathe, cluster on foam crests & spilled floor edges!
// =========================================================
const BUBBLE_VERT = /* glsl */ `
  attribute vec4 aSeed0; // xy = canvas UV (0..1), z = baseRadius, w = tier (0=hero, 1=med, 2=fine)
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
  varying float vTier;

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

    vec4 wash = texture2D(uWashMap, cUv);
    float fHere = wash.g;
    float slurry = wash.b;

    // Detect foam edges & rotary-scrub plowed walls so glistening hollow bubbles cluster abundantly on edges & crests!
    float fL = texture2D(uWashMap, cUv - vec2(texel * 2.5, 0.0)).g;
    float fR = texture2D(uWashMap, cUv + vec2(texel * 2.5, 0.0)).g;
    float fD = texture2D(uWashMap, cUv - vec2(0.0, texel * 2.5)).g;
    float fU = texture2D(uWashMap, cUv + vec2(0.0, texel * 2.5)).g;
    float edgeSlope = clamp(length(vec2(fR - fL, fU - fD)) * 3.5, 0.0, 1.0);

    // Outer floor canvas fade
    vec2 cEdge = min(cUv, 1.0 - cUv);
    float apronFade = smoothstep(0.015, 0.055, min(cEdge.x, cEdge.y));
    float fEff = fHere * apronFade;

    if (fEff < 0.035) {
      vVisible = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float onRug;
    float surfY = sampleSurfaceElevation(cUv, onRug);
    float fSmooth, puffC;
    float foamH = computeFoamHeight(cUv, centerXZ, texel, fSmooth, puffC);

    // Grow bubbles smoothly with foam presence; hero hollow bubbles thrive on pillow crests, edges & floor spillover!
    float growth = smoothstep(0.04, 0.24, fEff);
    float crestBoost = mix(0.78, 1.24, clamp(puffC * 0.72 + edgeSlope * 0.55, 0.0, 1.0));

    // Gentle alive surface-tension wobble & occasional subtle pop-and-regrow on small fraction of hero bubbles
    float wobble = 1.0 + sin(uTime * 2.1 + phase * 6.2831) * 0.035;
    float popCycle = fract(uTime / max(popPeriod, 4.0) + phase);
    float popEnv = tier < 0.5
      ? smoothstep(0.0, 0.08, popCycle) * smoothstep(1.0, 0.96, popCycle)
      : 1.0;

    float r = baseR * growth * crestBoost * wobble * popEnv;
    if (r < 0.0015) {
      vVisible = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    // Embed each 3D bubble naturally ~40% into the creamy cumulus foam mound so it NEVER floats like popcorn!
    vec3 localP = position;
    localP.x *= r;
    localP.z *= r;
    localP.y *= r * squashY;

    float yEmbed = surfY + foamH * 0.95 + r * squashY * (0.22 - sinkBias * 0.18);
    vec3 worldCenter = vec3(centerXZ.x, yEmbed, centerXZ.y);
    vec4 worldPos = modelMatrix * vec4(worldCenter + localP, 1.0);

    vec3 nLocal = normalize(vec3(normal.x, normal.y / max(squashY, 0.4), normal.z));
    vLocalNormal = nLocal;
    vWorldNormal = normalize(mat3(modelMatrix) * nLocal);
    vWorldPos = worldPos.xyz;
    vSlurry = slurry;
    vPhase = phase;
    vVisible = clamp(growth * popEnv, 0.0, 1.0);
    vTier = tier;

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
  varying float vTier;

  void main() {
    if (vVisible < 0.02) discard;

    vec3 N = normalize(vWorldNormal + vec3(0.0, 1e-5, 0.0));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec3 H = normalize(L + V + vec3(1e-5));
    // Secondary cool sky-window fill reflection from opposite studio skylight
    vec3 L2 = normalize(vec3(-L.x * 0.85, 0.72, -L.z * 0.85));
    vec3 H2 = normalize(L2 + V + vec3(1e-5));

    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - NdotV, 2.25);

    // Physical thin-film soap-bubble iridescence (delicate cyan / rose / pale-gold interference shift!)
    float filmShift = NdotV * 7.8 + vPhase * 6.2831 + uTime * 0.35;
    vec3 irid = 0.56 + 0.44 * cos(vec3(0.0, 2.094, 4.188) + filmShift);

    // Dual crisp studio window reflections on the glossy curved soap membrane!
    float specSunPin = pow(max(dot(N, H), 0.0), 175.0) * 2.55;
    vec3 refl = reflect(-V, N);
    float specWindow = smoothstep(0.74, 0.95, dot(refl, L)) * 0.62;
    float specFill = pow(max(dot(N, H2), 0.0), 26.0) * 0.46;

    // Subtle cool-sky reflection at grazing rim, shifting gently warm when mixed with muddy slurry
    vec3 rimBase = mix(vec3(0.84, 0.94, 1.0), vec3(0.86, 0.78, 0.68), vSlurry * 0.68);
    vec3 rimCol = mix(rimBase, irid * 1.12, (0.34 - vSlurry * 0.18) * (1.0 - vTier * 0.12));

    // Delicate dark translucent contact meniscus right where the bottom of the sphere kisses the foam
    float meniscusDark = smoothstep(-0.35, 0.22, vLocalNormal.y);
    vec3 bodyCol = mix(vec3(0.46, 0.58, 0.68), rimCol, meniscusDark);

    vec3 col = bodyCol * (0.48 + 0.62 * fresnel)
             + mix(uLightColor, vec3(1.0), 0.55) * uLightIntensity * (specSunPin + specWindow)
             + vec3(0.82, 0.92, 1.0) * specFill;

    if (uInspectMode > 0.004) {
      col = mix(col, vec3(0.14, 0.96, 1.0) * (0.75 + 0.65 * fresnel), uInspectMode * 0.85);
    }

    // KEY TO REAL HOLLOW SOAP-BUBBLE OPTICS:
    // Very low alpha in the center (~0.08..0.16) so you see RIGHT THROUGH the glassy bubble dome,
    // rising sharply at the glossy Fresnel rim & bright specular window reflections!
    float specAlpha = clamp((specSunPin * 0.45 + specWindow * 0.55 + specFill * 0.35), 0.0, 0.90);
    float rimAlpha = mix(0.08 + vSlurry * 0.06, 0.78, fresnel);
    float meniscusRim = (1.0 - meniscusDark) * 0.34;
    float alpha = clamp((max(rimAlpha, specAlpha) + meniscusRim) * vVisible, 0.0, 0.94);

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Deterministic PRNG so bubble clusters are organic, clustered like real soap rafts, and reproducible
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

function buildBubbleInstancedGeo(THREE, count = 5600) {
  const baseSphere = new THREE.SphereGeometry(1, 12, 9);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = baseSphere.index;
  instGeo.attributes.position = baseSphere.attributes.position;
  instGeo.attributes.normal = baseSphere.attributes.normal;
  instGeo.instanceCount = count;

  const seed0 = new Float32Array(count * 4);
  const seed1 = new Float32Array(count * 4);
  const rng = mulberry32(20261224);

  // Create ~360 organic frothy bubble-raft cluster centers across the extended rug + floor apron
  const hubCount = 360;
  const hubs = [];
  for (let h = 0; h < hubCount; h++) {
    hubs.push({
      u: 0.04 + rng() * 0.92,
      v: 0.04 + rng() * 0.92,
      spread: 0.014 + rng() * 0.032
    });
  }

  for (let i = 0; i < count; i++) {
    let u, v;
    if (rng() < 0.64) {
      // Clustered in natural soapy rafts around hubs
      const hub = hubs[(rng() * hubCount) | 0];
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * hub.spread;
      u = Math.min(0.96, Math.max(0.04, hub.u + Math.cos(ang) * dist));
      v = Math.min(0.96, Math.max(0.04, hub.v + Math.sin(ang) * dist));
    } else {
      // Uniformly jittered coverage so every sprayed spot gets lush frothy 3D bubbles
      u = 0.04 + rng() * 0.92;
      v = 0.04 + rng() * 0.92;
    }

    const rPick = rng();
    let baseRadius, tier;
    if (rPick < 0.14) {
      // Hero plump glossy hollow soap bubbles (clearly readable 3D domes from game view!)
      baseRadius = 0.023 + rng() * 0.024;
      tier = 0.0;
    } else if (rPick < 0.48) {
      // Medium frothy soap bubbles packed around hero domes
      baseRadius = 0.011 + rng() * 0.013;
      tier = 1.0;
    } else {
      // Dense champagne fizz micro-bubbles aerating the creamy body
      baseRadius = 0.005 + rng() * 0.0068;
      tier = 2.0;
    }

    const o = i * 4;
    seed0[o]     = u;
    seed0[o + 1] = v;
    seed0[o + 2] = baseRadius;
    seed0[o + 3] = tier;

    seed1[o]     = rng();                         // phase
    seed1[o + 1] = 6.5 + rng() * 11.0;            // pop period (sec)
    seed1[o + 2] = 0.72 + rng() * 0.22;           // natural surface-tension dome squash
    seed1[o + 3] = rng();                         // vertical embed variation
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

  // --- Layer 0: Directional Cast & Contact Shadow Skirt ---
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

  // --- Layer 1: 3D Volumetric Cumulus Cloud Foam Blanket ---
  const foamGeo = new THREE.PlaneGeometry(extW, extD, 210, 160);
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

  // --- Layer 2: 5,600 Real 3D Physical Hollow Translucent Soap Bubbles ---
  const bubbleGeo = buildBubbleInstancedGeo(THREE, 5600);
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
