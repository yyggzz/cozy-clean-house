// =========================================================
// COZY CLEAN HOUSE — Topic 1 (v2): Photorealistic Non-Tiling 3D Soap-Foam Blanket Engine
// Fixes every artifact from v1:
//   1. Pure luminous snow-white soap radiance calibrated for ACESFilmic (ZERO grey fiberglass!)
//   2. Voronoi-rotated Stochastic Texture Bombing (ZERO repeating tile pattern!)
//   3. Crisp multi-scale glossy 3D round soap bubble domes + iridescent pin-specular glints
//   4. Organic whipped cream-latte brush swirl marbling (ZERO geometric bullseye/grill marks!)
//   5. Smooth 9-tap 3D volumetric foam snowdrifts & plump bubbly scalloped edges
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

const FOAM_VERT = /* glsl */ `
  uniform sampler2D uWashMap;
  uniform sampler2D uGrooveMap;
  uniform float uWashTexSize;
  uniform float uPileBaseY;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vSmoothFoam;
  varying vec3 vMacroNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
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

  // Smooth 9-tap Gaussian foam density sample so 3D mounds & snowdrifts are silky smooth
  float sampleSmoothFoam(vec2 uv, float texel) {
    float t = texel * 2.0;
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

  float computeFoamHeight(vec2 uv, vec2 worldXZ, float texel, out float outFoam) {
    float f = sampleSmoothFoam(uv, texel);
    outFoam = f;
    if (f < 0.008) return 0.0;

    // Gentle non-repeating organic foam pillow swells (large soft clouds, zero bumpy wallpaper!)
    float n1 = vNoise(worldXZ * 2.4 + vec2(1.7, 3.1));
    float n2 = vNoise(worldXZ * 5.6 - vec2(4.2, 2.5));
    float pillow = 0.86 + n1 * 0.18 + n2 * 0.10;

    // Subtle whipped swirl undulation (gentle, never harsh ridges)
    vec4 gr = texture2D(uGrooveMap, uv);
    float swirlUndul = (gr.r - 0.5) * gr.g * 0.005 * smoothstep(0.18, 0.55, f);

    // Volumetric pillow height curve: plump rounded bath-foam mounds up to ~0.095 units tall!
    float thick = smoothstep(0.04, 0.28, f) * 0.020
                + pow(clamp(f, 0.0, 1.0), 1.40) * 0.058
                + smoothstep(0.66, 1.0, f) * 0.028;

    return max(0.0, thick * pillow + swirlUndul);
  }

  void main() {
    vUv = uv;
    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec4 baseWorld = modelMatrix * vec4(position, 1.0);
    vec2 wXZ = baseWorld.xz;

    float fCenter;
    float hC = computeFoamHeight(uv, wXZ, texel, fCenter);

    float fTmp;
    float stepUv = texel * 2.4;
    float stepW = 0.042;
    float hL = computeFoamHeight(uv - vec2(stepUv, 0.0), wXZ - vec2(stepW, 0.0), texel, fTmp);
    float hR = computeFoamHeight(uv + vec2(stepUv, 0.0), wXZ + vec2(stepW, 0.0), texel, fTmp);
    float hD = computeFoamHeight(uv - vec2(0.0, stepUv), wXZ + vec2(0.0, stepW), texel, fTmp);
    float hU = computeFoamHeight(uv + vec2(0.0, stepUv), wXZ - vec2(0.0, stepW), texel, fTmp);

    float dHx = (hR - hL) / max(2.0 * stepW, 1e-4);
    float dHz = (hD - hU) / max(2.0 * stepW, 1e-4);
    vMacroNormal = normalize(vec3(-dHx * 1.15, 1.0, -dHz * 1.15) + vec3(0.0, 1e-5, 0.0));
    vSmoothFoam = fCenter;

    float breathe = sin(uTime * 1.3 + wXZ.x * 4.2 + wXZ.y * 3.7) * 0.0007 * smoothstep(0.35, 0.9, fCenter);

    vec3 pos = position;
    pos.y += uPileBaseY + hC + breathe;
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
  uniform sampler2D uAlpha;
  uniform float uWashTexSize;
  uniform float uIsShaped;
  uniform float uAspect;
  uniform float uCornerRadius;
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
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Stochastic Non-Tiling Texture Bombing (eliminates ALL repeating wallpaper patterns across any carpet size!)
  // Samples 4 smoothly blended randomly-rotated & phase-offset macro bubble tiles!
  void sampleFoamNoTile(vec2 uv, out vec3 outAlb, out vec2 outNxy, out float outH) {
    vec2 i = floor(uv);
    vec2 f = fract(uv);
    // Smooth quintic blend across tile boundaries
    vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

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

        float wx = x == 0 ? (1.0 - w.x) : w.x;
        float wy = y == 0 ? (1.0 - w.y) : w.y;
        float weight = wx * wy;

        accAlb += texture2D(uFoamAlbedo, rUv).rgb * weight;
        vec2 nSample = texture2D(uFoamNormal, rUv).xy * 2.0 - 1.0;
        // Rotate normal back into world tangent frame!
        accN += (mat2(ca, sa, -sa, ca) * nSample) * weight;
        accH += texture2D(uFoamHeight, rUv).r * weight;
      }
    }
    outAlb = accAlb;
    outNxy = accN;
    outH = accH;
  }

  // Real 3D Glossy Round Soap-Bubble Dome Field
  // Returns vec4(domeNormal.x, domeNormal.y, domeMask, kissRingShadow)
  vec4 soapBubbleDomes(vec2 p, float density) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float bestMask = 0.0;
    float bestRing = 0.0;
    vec2 bestN = vec2(0.0);

    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 h = hash22(n + g);
        float keep = step(1.0 - density, hash21(n + g + vec2(9.1, 4.7)));
        if (keep < 0.5) continue;
        vec2 center = g + 0.16 + h * 0.68;
        vec2 d = f - center;
        float rad = 0.25 + hash21(n + g + vec2(21.3, 13.7)) * 0.29;
        float r2 = dot(d, d) / max(rad * rad, 1e-4);
        if (r2 < 1.04) {
          float z = sqrt(max(0.0, 1.0 - min(r2, 1.0)));
          float domeMask = smoothstep(1.0, 0.78, r2);
          // Delicate translucent meniscus kiss-ring right where each wet bubble sits on neighboring foam!
          float ring = smoothstep(0.56, 0.88, r2) * smoothstep(1.04, 0.84, r2);
          bestRing = max(bestRing, ring);
          if (domeMask > bestMask) {
            bestMask = domeMask;
            bestN = (d / max(rad, 1e-4)) * (0.95 / max(z + 0.30, 0.30));
          }
        }
      }
    }
    return vec4(bestN, bestMask, bestRing);
  }

  // Plump rounded Voronoi cloud-bubble lobe silhouette for genuine bath-foam edges
  float bubbleScallop(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float md = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        vec2 r = g + o - f;
        md = min(md, dot(r, r));
      }
    }
    return clamp(1.0 - sqrt(md) * 1.12, 0.0, 1.0);
  }

  float roundedBoxSDF(vec2 p, vec2 halfExt, float r) {
    vec2 q = abs(p) - halfExt + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    float rugMask = 1.0;
    if (uIsShaped > 0.5) {
      rugMask = smoothstep(0.18, 0.55, texture2D(uAlpha, vUv).r);
    } else {
      vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
      float sd = roundedBoxSDF(p, vec2(uAspect * 0.5, 0.5), uCornerRadius);
      rugMask = 1.0 - smoothstep(-0.015, 0.012, sd);
    }
    if (rugMask < 0.02) discard;

    vec4 wash = texture2D(uWashMap, vUv);
    float foamRaw = wash.g;
    float slurry = wash.b;
    float foam = mix(foamRaw, vSmoothFoam, 0.48) * rugMask;

    if (foam < 0.03) discard;

    vec2 wXZ = vWorldPos.xz;
    float wt = 1.0 / max(uWashTexSize, 64.0);

    // 1. Non-repeating rotated macro photography soap bubbles (ZERO visible tiling!)
    vec3 photoAlb;
    vec2 photoNxy;
    float photoH;
    sampleFoamNoTile(wXZ * 1.65, photoAlb, photoNxy, photoH);

    // 2. Crisp multi-scale glossy 3D round soap bubble domes + delicate translucent kiss-rings!
    vec4 bLarge = soapBubbleDomes(wXZ * 11.0, 0.56);
    vec4 bMed   = soapBubbleDomes(wXZ * 23.0 + vec2(5.3, 1.9), 0.72);
    vec4 bSmall = soapBubbleDomes(wXZ * 46.0 - vec2(2.7, 8.4), 0.80);

    float bubbleDomeMask = max(bLarge.z, max(bMed.z * 0.85, bSmall.z * 0.65));
    float kissRing = clamp(bLarge.w * 0.85 + bMed.w * 0.65 + bSmall.w * 0.42, 0.0, 1.0);
    vec2 bubbleDomeN = bLarge.z > 0.05 ? bLarge.xy : (bMed.z > 0.05 ? bMed.xy * 0.85 : bSmall.xy * 0.65);

    // 3. Plump scalloped cloud-bubble silhouette edge (clean foamy bubble clusters, zero grey haze!)
    float scBig = bubbleScallop(wXZ * 6.5);
    float scMed = bubbleScallop(wXZ * 14.0 + vec2(3.1, 7.4));
    float edgeBub = (scBig * 0.62 + scMed * 0.38 - 0.42) * 0.22 + (bLarge.z - 0.3) * 0.08;
    float shapedFoam = foam + edgeBub * (1.0 - smoothstep(0.42, 0.85, foam));

    float alpha = smoothstep(0.08, 0.18, shapedFoam);
    if (alpha < 0.02) discard;

    // 4. Soft organic whipped brush swirl (ZERO bullseye rings, ZERO harsh dark grill lines!)
    vec4 gr = texture2D(uGrooveMap, vUv);
    float swirlStr = gr.g * smoothstep(0.18, 0.52, foam);
    float gL = texture2D(uGrooveMap, vUv - vec2(wt * 1.6, 0.0)).r;
    float gR = texture2D(uGrooveMap, vUv + vec2(wt * 1.6, 0.0)).r;
    float gD = texture2D(uGrooveMap, vUv - vec2(0.0, wt * 1.6)).r;
    float gU = texture2D(uGrooveMap, vUv + vec2(0.0, wt * 1.6)).r;
    float swirlRidge = gr.r;

    // Combine sculptural 3D cloud pillow slope + non-tiled photo bubbles + crisp 3D glossy bubble domes!
    vec3 N = normalize(vec3(
      vMacroNormal.x * 0.95 + photoNxy.x * 0.48 + bubbleDomeN.x * 0.66 + (gL - gR) * 0.62 * swirlStr,
      max(0.42, vMacroNormal.y),
      vMacroNormal.z * 0.95 - photoNxy.y * 0.48 + bubbleDomeN.y * 0.66 + (gU - gD) * 0.62 * swirlStr
    ) + vec3(0.0, 1e-5, 0.0));

    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 H = normalize(L + V + vec3(1e-5));

    // 5. SCULPTURAL SNOW-WHITE SOAP LIGHTING: crisp white bubble domes + delicate cool-sky kiss-ring depth!
    vec3 crispDaylight = mix(uLightColor, vec3(0.97, 0.99, 1.0), 0.72);
    float ndotl = dot(N, L);
    float wrapDiff = clamp((ndotl + 0.88) / 1.88, 0.0, 1.0);
    float domeShade = clamp((dot(vMacroNormal, L) + 0.52) / 1.52, 0.0, 1.0);

    // Milky subsurface scattering (SSS) & icy-white rim glow
    float sssRim = pow(clamp(1.0 - max(dot(vMacroNormal, V), 0.0), 0.0, 1.0), 2.2);
    float edgeThin = smoothstep(0.08, 0.28, shapedFoam) * (1.0 - smoothstep(0.32, 0.70, shapedFoam));

    // Crisp wet soap-film specular pin-highlights on every round bubble dome!
    float wetSheen = pow(max(dot(N, H), 0.0), 34.0) * 0.28;
    float bubbleSpec = pow(max(dot(N, H), 0.0), 140.0) * (0.55 + 2.15 * bubbleDomeMask);

    // Clean luminous milk-white -> warm whipped cappuccino -> rich creamy latte slurry!
    float swNoise = vNoise(wXZ * 6.5 + vec2(slurry * 1.4, -foam * 1.1));
    float marble = clamp(slurry * (0.85 + (swNoise - 0.5) * 0.34 + (swirlRidge - 0.5) * 0.36 * swirlStr), 0.0, 1.0);
    vec3 colSnow  = vec3(0.98, 0.99, 1.00);      // Pure bright snow-white bath lather!
    vec3 colCream = vec3(0.74, 0.64, 0.53);      // Warm whipped cappuccino
    vec3 colMocha = vec3(0.44, 0.34, 0.24);      // Silky chocolate-latte mud slurry
    vec3 foamTint = marble < 0.5
      ? mix(colSnow, colCream, marble * 2.0)
      : mix(colCream, colMocha, (marble - 0.5) * 2.0);

    // Real soap-foam micro-contrast: bright snowy bubble dome tops + delicate cool kiss-ring creases!
    float bubbleMicro = mix(0.82, 1.06, clamp(photoH * 0.65 + bubbleDomeMask * 0.35, 0.0, 1.0));
    float ringShade = 1.0 - kissRing * 0.21;
    float swirlTint = mix(1.0, 0.93 + 0.14 * swirlRidge, swirlStr * 0.80);
    vec3 baseAlb = mix(vec3(0.95), photoAlb, 0.62) * foamTint * bubbleMicro * ringShade * swirlTint;

    // Balanced studio radiance: bright snow-white crests (~1.85 linear) + sculptural pale-sky mound valleys (~1.15 linear)!
    vec3 shadowBounce = mix(vec3(0.80, 0.87, 0.96), vec3(1.03, 1.01, 0.99), domeShade);
    vec3 lit = baseAlb * (uAmbientColor * uAmbientIntensity * 1.06 * shadowBounce + crispDaylight * uLightIntensity * wrapDiff * 0.86);

    // Milky SSS + crisp sparkling bubble pin-glints + delicate soap-film iridescence!
    vec3 sssCol = mix(vec3(0.96, 0.99, 1.0), vec3(0.84, 0.74, 0.60), marble * 0.72);
    lit += sssCol * (sssRim * 0.22 + edgeThin * 0.16);
    lit += vec3(1.0, 0.998, 0.99) * (wetSheen + bubbleSpec * 1.35);
    vec3 irid = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + length(bubbleDomeN) * 4.8 + wXZ.x * 6.5);
    lit += irid * bubbleSpec * 0.32 * (1.0 - marble * 0.65);

    // Subtle afternoon courtyard dappled light
    if (uInspectMode < 0.5) {
      vec2 breeze = vec2(sin(uTime * 0.42) * 0.14, cos(uTime * 0.31) * 0.11);
      float d1 = vNoise(wXZ * 0.72 + breeze + vec2(1.4, 2.2));
      float d2 = vNoise(wXZ * 1.45 - breeze * 0.7 + vec2(5.1, 0.8));
      float dapple = smoothstep(0.28, 0.78, d1 * 0.65 + d2 * 0.35);
      lit *= mix(1.0, mix(0.91, 1.04, dapple), 0.65 * (1.0 - uInspectMode * 2.0));
    }

    // UV Inspection Lamp mode
    if (uInspectMode > 0.004) {
      float scan = 0.86 + 0.14 * sin(uTime * 3.0);
      vec3 uvCyan = vec3(0.08, 0.94, 1.0) * (0.72 + 0.35 * bubbleDomeMask) * scan;
      lit = mix(lit, uvCyan, uInspectMode * 0.90);
    }

    float finalAlpha = clamp(alpha * mix(0.76, 0.985, smoothstep(0.14, 0.42, shapedFoam)), 0.0, 0.99);
    gl_FragColor = vec4(lit, finalAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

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
  const geo = new THREE.PlaneGeometry(widthWorld, depthWorld, 180, 135);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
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
      uPileBaseY: { value: pileBaseY },
      uIsShaped: { value: isShaped ? 1.0 : 0.0 },
      uAspect: { value: aspect },
      uCornerRadius: { value: cornerRadius },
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

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;

  function syncPileHeight(newPileY) {
    mat.uniforms.uPileBaseY.value = newPileY;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return { mesh, syncPileHeight, dispose };
}
