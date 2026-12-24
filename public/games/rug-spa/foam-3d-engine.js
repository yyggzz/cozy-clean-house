// =========================================================
// COZY CLEAN HOUSE — Topic 1: Continuous 3D Volumetric Soap-Foam Blanket Engine
// Replaces isolated popcorn puffs & flat grey mist with a single high-resolution
// continuous 3D-displaced foam blanket driven by:
//   - Real macro-photography soap foam PBR maps (foam_albedo, foam_normal, foam_height)
//   - 9-tap smooth 3D heightfield displacement (up to 0.105 world units tall on plowed snowdrifts!)
//   - Scalloped puffy cloud-bubble silhouette edge (zero misty grey fade!)
//   - Directional curved bristle-comb swirl ridges (uGrooveMap) carved by the rotary brush
//   - Warm subsurface scattering (SSS) + crisp multi-scale bubble dome specular glints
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
    albedo: load('../../assets/textures/wash/foam_albedo.webp?v=1', true),
    normal: load('../../assets/textures/wash/foam_normal.webp?v=1', false),
    height: load('../../assets/textures/wash/foam_height.webp?v=1', false)
  };
  return sharedFoamTextures;
}

const FOAM_VERT = /* glsl */ `
  uniform sampler2D uWashMap;
  uniform sampler2D uGrooveMap;
  uniform sampler2D uFoamHeight;
  uniform float uWashTexSize;
  uniform float uPileBaseY;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vSmoothFoam;
  varying float vSlopeMag;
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

  // Smooth 9-tap Gaussian foam density sample so 3D mounds & snowdrift walls never look blocky!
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

  float computeFoamHeight(vec2 uv, vec2 worldXZ, float texel, out float outFoam) {
    float f = sampleSmoothFoam(uv, texel);
    outFoam = f;
    if (f < 0.008) return 0.0;

    // Puffy multi-lobe cloud billow modulation (makes thick foam swell into lush marshmallow pillows!)
    float n1 = vNoise(worldXZ * 3.4 + vec2(1.7, 3.1));
    float n2 = vNoise(worldXZ * 7.8 - vec2(4.2, 2.5));
    float cloudBillow = 0.78 + n1 * 0.28 + n2 * 0.16;

    // Subtle real macro bubble dome undulation
    float bubH = texture2D(uFoamHeight, worldXZ * 1.75).r;

    // Curved bristle-comb ridge carving from rotary brush strokes
    vec4 gr = texture2D(uGrooveMap, uv);
    float grooveCarve = (gr.r - 0.5) * gr.g * 0.014 * smoothstep(0.18, 0.55, f);

    // Non-linear thick snowdrift height curve:
    //   foam 0.25 -> ~0.018 (thin frothy cushion)
    //   foam 0.65 -> ~0.056 (lush thick shampoo blanket)
    //   foam 0.95 -> ~0.105 (tall plowed cloud-foam snowdrift wall!)
    float thick = smoothstep(0.04, 0.30, f) * 0.022
                + pow(clamp(f, 0.0, 1.0), 1.45) * 0.068
                + smoothstep(0.68, 1.0, f) * 0.032;

    return max(0.0, thick * cloudBillow + (bubH - 0.5) * 0.010 * smoothstep(0.10, 0.45, f) + grooveCarve);
  }

  void main() {
    vUv = uv;
    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec4 baseWorld = modelMatrix * vec4(position, 1.0);
    vec2 wXZ = baseWorld.xz;

    float fCenter;
    float hC = computeFoamHeight(uv, wXZ, texel, fCenter);

    // Finite-difference 3D macro slope normal for velvety cloud mound lighting!
    float fTmp;
    float stepUv = texel * 2.2;
    float stepW = 0.036;
    float hL = computeFoamHeight(uv - vec2(stepUv, 0.0), wXZ - vec2(stepW, 0.0), texel, fTmp);
    float hR = computeFoamHeight(uv + vec2(stepUv, 0.0), wXZ + vec2(stepW, 0.0), texel, fTmp);
    float hD = computeFoamHeight(uv - vec2(0.0, stepUv), wXZ + vec2(0.0, stepW), texel, fTmp);
    float hU = computeFoamHeight(uv + vec2(0.0, stepUv), wXZ - vec2(0.0, stepW), texel, fTmp);

    float dHx = (hR - hL) / max(2.0 * stepW, 1e-4);
    float dHz = (hD - hU) / max(2.0 * stepW, 1e-4);
    vMacroNormal = normalize(vec3(-dHx * 1.45, 1.0, -dHz * 1.45) + vec3(0.0, 1e-5, 0.0));
    vSlopeMag = length(vec2(dHx, dHz));
    vSmoothFoam = fCenter;

    // Gentle living micro-shimmer on tall foam peaks
    float breathe = sin(uTime * 1.4 + wXZ.x * 5.0 + wXZ.y * 4.0) * 0.0008 * smoothstep(0.35, 0.9, fCenter);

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
  varying float vSlopeMag;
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

  // Plump rounded Voronoi cloud-bubble lobe function for authentic scalloped bath-foam borders!
  float bubbleScallop(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float md = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = vec2(hash21(n + g), hash21(n + g + vec2(17.3, 31.7)));
        vec2 r = g + o - f;
        md = min(md, dot(r, r));
      }
    }
    return clamp(1.0 - sqrt(md) * 1.15, 0.0, 1.0);
  }

  float roundedBoxSDF(vec2 p, vec2 halfExt, float r) {
    vec2 q = abs(p) - halfExt + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    // Respect exact rug silhouette (both rounded rectangular and die-cut shaped rugs!)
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
    float foam = mix(foamRaw, vSmoothFoam, 0.45) * rugMask;

    // Early-out outside foam blanket
    if (foam < 0.03) discard;

    vec2 wXZ = vWorldPos.xz;
    float wt = 1.0 / max(uWashTexSize, 64.0);

    // Two-scale real macro-photography soap foam sampling (plump glossy bubbles + dense creamy micro-froth!)
    vec2 uvMacro = wXZ * 2.05;
    vec2 uvMicro = wXZ * 4.65 + vec2(0.37, 0.61);

    vec3 albMacro = texture2D(uFoamAlbedo, uvMacro).rgb;
    vec3 albMicro = texture2D(uFoamAlbedo, uvMicro).rgb;
    float hMacro  = texture2D(uFoamHeight, uvMacro).r;
    float hMicro  = texture2D(uFoamHeight, uvMicro).r;
    vec3 nMacro   = texture2D(uFoamNormal, uvMacro).xyz * 2.0 - 1.0;
    vec3 nMicro   = texture2D(uFoamNormal, uvMicro).xyz * 2.0 - 1.0;

    // Plump scalloped cloud-bubble silhouette edge (reads like genuine piled bath-foam bubbles, zero fuzzy cotton!)
    float scBig = bubbleScallop(wXZ * 6.8);
    float scMed = bubbleScallop(wXZ * 13.5 + vec2(3.1, 7.4));
    float lobe = scBig * 0.62 + scMed * 0.38;
    float edgeShape = (lobe - 0.42) * 0.24 + (hMacro - 0.5) * 0.12;
    float shapedFoam = foam + edgeShape * (1.0 - smoothstep(0.42, 0.85, foam));

    // Crisp anti-aliased scalloped cloud alpha: clean bubble rim at 0.09..0.19, opaque thick cream inside!
    float alpha = smoothstep(0.085, 0.195, shapedFoam);
    if (alpha < 0.02) discard;

    // Curved directional bristle-comb ridges carved by rotary scrubber (silky whipped cream, NOT dark grill bars!)
    vec4 gr = texture2D(uGrooveMap, vUv);
    float grooveStr = gr.g * smoothstep(0.16, 0.50, foam);
    float gL = texture2D(uGrooveMap, vUv - vec2(wt, 0.0)).r;
    float gR = texture2D(uGrooveMap, vUv + vec2(wt, 0.0)).r;
    float gD = texture2D(uGrooveMap, vUv - vec2(0.0, wt)).r;
    float gU = texture2D(uGrooveMap, vUv + vec2(0.0, wt)).r;
    float grooveRidge = gr.r;

    // Blend macro bubbles with finer creamy sheared froth where brush actively combed it!
    float shear = grooveStr * 0.48;
    vec3 bubbleAlb = mix(albMacro * 0.72 + albMicro * 0.28, albMicro * 0.66 + albMacro * 0.34, shear);
    vec2 bubbleNXY = mix(nMacro.xy * 0.78 + nMicro.xy * 0.44, nMicro.xy * 0.60 + nMacro.xy * 0.36, shear);

    // Combine 3D cloud mound slope + crisp macro bubble domes + silky comb-groove ripple!
    vec3 N = normalize(vec3(
      vMacroNormal.x * 0.88 + bubbleNXY.x * 0.68 + (gL - gR) * 0.92 * grooveStr,
      max(0.42, vMacroNormal.y),
      vMacroNormal.z * 0.88 - bubbleNXY.y * 0.68 + (gU - gD) * 0.92 * grooveStr
    ) + vec3(0.0, 1e-5, 0.0));

    vec3 L = normalize(uLightDir + vec3(1e-5));
    vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-5));
    vec3 H = normalize(L + V + vec3(1e-5));

    // Calibrated linear-HDR lighting (matches RUG_FRAG ACESFilmic exposure — crisp snowy white bubbles, ZERO yellow blowout!)
    vec3 cleanSunCol = mix(uLightColor, vec3(0.96, 0.985, 1.0), 0.58);
    float ndotl = dot(N, L);
    float wrapDiff = clamp((ndotl + 0.86) / 1.86, 0.0, 1.0);

    // Warm-cool pearlescent Subsurface Scattering (SSS) glow on sunlit mound domes & scalloped rims
    float sssRim = pow(clamp(1.0 - max(dot(vMacroNormal, V), 0.0), 0.0, 1.0), 2.4);
    float thinEdgeGlow = smoothstep(0.10, 0.32, shapedFoam) * (1.0 - smoothstep(0.32, 0.72, shapedFoam));
    float sss = sssRim * 0.42 + thinEdgeGlow * 0.28 + hMacro * 0.14;

    // Glossy wet soap-bubble specular sheen + crisp sparkling bubble dome pin-highlights!
    float wetSheen = pow(max(dot(N, H), 0.0), 32.0) * 0.22;
    float bubblePin = pow(max(dot(N, H), 0.0), 110.0) * (0.38 + 1.15 * smoothstep(0.54, 0.92, hMacro * 0.65 + hMicro * 0.35));

    // Natural clean-to-muddy creamy slurry color ramp (marbled gently along curved brush comb-grooves!)
    float swNoise = vNoise(wXZ * 9.5 + vec2(slurry * 1.4, -foam * 1.1));
    float marble = clamp(slurry * (0.86 + (swNoise - 0.5) * 0.28 + (grooveRidge - 0.5) * 0.26 * grooveStr), 0.0, 1.0);
    vec3 colSnow   = vec3(0.86, 0.89, 0.92);     // Linear snow-white pearl soap foam (maps to crisp bright white in ACES!)
    vec3 colCream  = vec3(0.62, 0.54, 0.44);     // Creamy cappuccino whipped suds
    vec3 colMocha  = vec3(0.36, 0.28, 0.20);     // Rich silky whipped mud-latte slurry (frame_06!)
    vec3 foamTint = marble < 0.5
      ? mix(colSnow, colCream, marble * 2.0)
      : mix(colCream, colMocha, (marble - 0.5) * 2.0);

    // Preserve macro bubble detail (crevice shading inside bubble clusters + silky comb groove highlights!)
    float bubbleContrast = mix(0.76, 1.08, clamp(hMacro * 0.65 + hMicro * 0.35, 0.0, 1.0));
    float grooveShade = mix(1.0, 0.90 + 0.18 * grooveRidge, grooveStr * 0.85);
    vec3 baseAlb = bubbleAlb * foamTint * bubbleContrast * grooveShade;

    // Soft cool-blue skylight shadow vs warm sunlit foam crest (sculpts 3D snowdrift volume unmistakably!)
    vec3 skyTint = mix(vec3(0.84, 0.90, 0.98), vec3(1.02, 1.00, 0.97), wrapDiff);
    vec3 lit = baseAlb * (uAmbientColor * uAmbientIntensity * 0.68 * skyTint + cleanSunCol * uLightIntensity * wrapDiff * 0.44);

    // Subtle pearlescent SSS & crisp glossy bubble specular glints
    vec3 sssTint = mix(vec3(0.95, 0.98, 1.0), vec3(0.80, 0.70, 0.58), marble * 0.75);
    lit += sssTint * cleanSunCol * sss * 0.14;
    lit += cleanSunCol * (wetSheen + bubblePin * 0.72);
    lit += vec3(0.86, 0.95, 1.0) * sssRim * 0.08 * (1.0 - marble * 0.65);

    // Gently match afternoon courtyard dappled sunlight breeze
    if (uInspectMode < 0.5) {
      vec2 breeze = vec2(sin(uTime * 0.42) * 0.14, cos(uTime * 0.31) * 0.11);
      float d1 = vNoise(wXZ * 0.72 + breeze + vec2(1.4, 2.2));
      float d2 = vNoise(wXZ * 1.45 - breeze * 0.7 + vec2(5.1, 0.8));
      float dapple = smoothstep(0.28, 0.78, d1 * 0.65 + d2 * 0.35);
      lit *= mix(1.0, mix(0.89, 1.04, dapple), 0.70 * (1.0 - uInspectMode * 2.0));
    }

    // UV Inspection Lamp mode: fluoresce any remaining soap blanket in electric cyan!
    if (uInspectMode > 0.004) {
      float scan = 0.86 + 0.14 * sin(uTime * 3.0);
      vec3 uvCyan = vec3(0.08, 0.92, 1.0) * (0.68 + 0.35 * hMacro) * scan;
      lit = mix(lit, uvCyan, uInspectMode * 0.90);
    }

    float finalAlpha = clamp(alpha * mix(0.80, 0.99, smoothstep(0.14, 0.44, shapedFoam)), 0.0, 0.995);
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
