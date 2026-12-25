// =========================================================
// COZY CLEAN HOUSE — Topic 2: Photorealistic Flowing Water Sheet, Ripples,
// Caustics, Squeegee Wave Crest & Floor Spillover Puddle Engine
// Renders a continuous 3D optical liquid surface draped smoothly across BOTH
// the rug pile AND the surrounding oak/slate studio floor (matching WASH_PAD = 0.16).
//   - Real dual-phase flow-map advected capillary ripples (zero stretching!)
//   - Physical Schlick Fresnel studio window & sunlit skylight reflections
//   - Beer-Lambert optical clarity: crystal-clear clean rinse water -> milky muddy runoff
//   - Crisp surface-tension puddle meniscus edges & dancing sunlit caustic filaments
//   - Aerated frothy white crest highlights on fast-surging squeegee & pressure-wash waves
// =========================================================

const WATER_VERT = /* glsl */ `
  uniform sampler2D uWaterMap;
  uniform sampler2D uAlpha;
  uniform float uWashTexSize;
  uniform float uWashPad;
  uniform float uIsShaped;
  uniform float uAspect;
  uniform float uCornerRadius;
  uniform float uPileBaseY;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWater;
  varying float vDirty;
  varying vec2 vFlow;
  varying float vOnRug;
  varying float vEdgeCascade;

  float roundedBoxSDF(vec2 p, vec2 halfExt, float r) {
    vec2 q = abs(p) - halfExt + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  float sampleSurfaceElevation(vec2 canvasUv, out float outOnRug) {
    float span = max(0.05, 1.0 - 2.0 * uWashPad);
    vec2 rugUv = (canvasUv - vec2(uWashPad)) / span;
    float onRug = 0.0;
    if (uIsShaped > 0.5) {
      if (rugUv.x >= 0.0 && rugUv.x <= 1.0 && rugUv.y >= 0.0 && rugUv.y <= 1.0) {
        onRug = smoothstep(0.12, 0.64, texture2D(uAlpha, rugUv).r);
      }
    } else {
      vec2 p = (rugUv - 0.5) * vec2(uAspect, 1.0);
      float sd = roundedBoxSDF(p, vec2(uAspect * 0.5, 0.5), uCornerRadius);
      onRug = 1.0 - smoothstep(-0.025, 0.032, sd);
    }
    outOnRug = onRug;
    return mix(0.0028, uPileBaseY, onRug);
  }

  vec4 sampleSmoothWater(vec2 uv, float texel) {
    float t = texel * 1.65;
    vec4 c = texture2D(uWaterMap, uv) * 0.32;
    c += (
      texture2D(uWaterMap, uv + vec2( t, 0.0)) +
      texture2D(uWaterMap, uv + vec2(-t, 0.0)) +
      texture2D(uWaterMap, uv + vec2(0.0,  t)) +
      texture2D(uWaterMap, uv + vec2(0.0, -t))
    ) * 0.12;
    c += (
      texture2D(uWaterMap, uv + vec2( t,  t)) +
      texture2D(uWaterMap, uv + vec2(-t,  t)) +
      texture2D(uWaterMap, uv + vec2( t, -t)) +
      texture2D(uWaterMap, uv + vec2(-t, -t))
    ) * 0.05;
    return c;
  }

  void main() {
    vUv = uv;
    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec4 wSamp = sampleSmoothWater(uv, texel);
    float wDepth = wSamp.r;
    float wDirty = wSamp.g;
    vec2 flow = (wSamp.ba - 0.5) * 2.0;

    float onRug = 0.0;
    float baseY = sampleSurfaceElevation(uv, onRug);
    vOnRug = onRug;
    // Detect rug-to-floor waterfall slope band for sparkling runoff cascades
    vEdgeCascade = smoothstep(0.04, 0.45, onRug) * (1.0 - smoothstep(0.55, 0.96, onRug));

    vec3 pos = position;
    vec2 worldXZ = (modelMatrix * vec4(pos, 1.0)).xz;

    float flowSpd = length(flow);
    // Real 3D liquid sheet thickness + dynamic surging wave swell when squeegee piles water!
    float sheetH = smoothstep(0.02, 0.22, wDepth) * 0.0045
                 + pow(clamp(wDepth, 0.0, 1.0), 1.25) * 0.028
                 + smoothstep(0.52, 1.0, wDepth) * 0.032;

    // Animated capillary ripples & directional wave crests driven by live flow velocity
    vec2 flowOff = flow * uTime * 1.45;
    float rip1 = sin(worldXZ.x * 11.5 - flowOff.x * 5.0 + uTime * 3.8 + worldXZ.y * 6.2);
    float rip2 = cos(worldXZ.y * 13.0 - flowOff.y * 5.0 - uTime * 3.1 - worldXZ.x * 7.4);
    float waveAmp = (0.0018 + flowSpd * 0.0055) * smoothstep(0.06, 0.45, wDepth);

    pos.y = baseY + sheetH + (rip1 + rip2) * 0.5 * waveAmp;

    vWater = wDepth;
    vDirty = wDirty;
    vFlow = flow;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform sampler2D uWaterMap;
  uniform sampler2D uWashMap;
  uniform float uWashTexSize;
  uniform float uTime;
  uniform float uInspectMode;
  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform float uLightIntensity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vWater;
  varying float vDirty;
  varying vec2 vFlow;
  varying float vOnRug;
  varying float vEdgeCascade;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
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

  // Multi-directional capillary wave heightfield for crisp optical water normals & sunlit caustics
  float capillaryWave(vec2 p, float t) {
    float w = 0.0;
    w += sin(p.x * 9.5 + p.y * 4.2 + t * 2.9) * 0.34;
    w += cos(p.x * -6.8 + p.y * 11.4 - t * 2.4) * 0.28;
    w += sin(p.x * 16.2 - p.y * 14.8 + t * 3.7) * 0.18;
    w += (vNoise(p * 7.5 + vec2(t * 0.42, -t * 0.34)) - 0.5) * 0.46;
    w += (vNoise(p * 17.5 + vec2(-t * 0.65, t * 0.55)) - 0.5) * 0.24;
    return w;
  }

  // Dual-phase flow-map advected capillary waves (flows continuously along velocity without UV stretching!)
  float flowAdvectedWave(vec2 worldXZ, vec2 flow, float t) {
    float cycle = 0.65;
    float p0 = fract(t * cycle);
    float p1 = fract(t * cycle + 0.5);
    float blend = abs(2.0 * p0 - 1.0);
    vec2 fScale = flow * 0.68;
    float h0 = capillaryWave(worldXZ - fScale * p0, t);
    float h1 = capillaryWave(worldXZ - fScale * p1 + vec2(3.7, 5.1), t);
    return mix(h0, h1, blend);
  }

  // Delicate dancing sunlit water caustics (sharp bright web filaments on clear shallow water!)
  float waterCaustic(vec2 p, float t) {
    vec2 a = p * 5.8 + vec2(t * 0.55, -t * 0.42);
    vec2 b = p * 7.4 + vec2(-t * 0.48, t * 0.62);
    float c1 = abs(sin(a.x + sin(a.y * 1.4 + t * 0.8)) * cos(a.y + cos(a.x * 1.3 - t * 0.7)));
    float c2 = abs(sin(b.x * 1.1 - cos(b.y * 1.2 + t * 0.9)) * cos(b.y * 1.1 + sin(b.x * 1.2)));
    float web = 1.0 - min(c1, c2);
    return pow(clamp(web, 0.0, 1.0), 5.5);
  }

  // Procedural Sunlit Studio Courtyard Skylight & Window Reflection Environment
  vec3 sampleStudioSkyEnv(vec3 R) {
    float up = clamp(R.y, 0.0, 1.0);
    // Rich studio contrast: deep cool slate-blue shadows in angled troughs vs bright sunlit sky & window panes!
    vec3 shadowEdge = vec3(0.36, 0.48, 0.58);
    vec3 skyMid     = vec3(0.72, 0.86, 0.98);
    vec3 zenith     = vec3(0.94, 0.97, 1.00);
    vec3 env = mix(shadowEdge, skyMid, smoothstep(0.05, 0.52, up));
    env = mix(env, zenith, smoothstep(0.58, 0.95, up));

    // Twin razor-crisp sunlit studio skylight / window reflection panels (key to glassy wet liquid!)
    float win1 = smoothstep(0.56, 0.80, dot(R, normalize(vec3(0.42, 0.80, 0.38))));
    float win2 = smoothstep(0.64, 0.86, dot(R, normalize(vec3(-0.56, 0.72, -0.26))));
    env += vec3(1.45, 1.40, 1.32) * win1 * 0.98;
    env += vec3(0.92, 1.02, 1.15) * win2 * 0.62;
    return env;
  }

  void main() {
    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec4 wCenter = texture2D(uWaterMap, vUv);
    float wDepth = wCenter.r;
    if (wDepth < 0.014) discard;

    // Fade gently if UV inspection lamp is active so fluorescent dirt map stays sharp
    float inspectFade = 1.0 - smoothstep(0.1, 0.75, uInspectMode) * 0.72;

    float wDirty = clamp(wCenter.g, 0.0, 1.0);
    vec2 flow = (wCenter.ba - 0.5) * 2.0;
    float flowSpd = length(flow);

    // Organic beaded surface-tension puddle edge (crisp wet shoreline, never foggy blur!)
    float edgeNoise = (vNoise(vWorldPos.xz * 7.2 + flow * 0.4) - 0.5) * 0.052;
    float wEff = wDepth + edgeNoise * smoothstep(0.01, 0.20, wDepth);
    float puddleMask = smoothstep(0.030, 0.095, wEff);
    if (puddleMask < 0.006) discard;

    // Sharp glossy surface-tension meniscus rim right along the liquid shoreline!
    float meniscus = smoothstep(0.030, 0.072, wEff) * (1.0 - smoothstep(0.085, 0.18, wEff));

    // Macro 3D wave slope from water heightfield (captures squeegee bow-wave walls & rug-edge waterfalls!)
    float tSpan = texel * 2.1;
    float wL = texture2D(uWaterMap, vUv - vec2(tSpan, 0.0)).r;
    float wR = texture2D(uWaterMap, vUv + vec2(tSpan, 0.0)).r;
    float wD = texture2D(uWaterMap, vUv - vec2(0.0, tSpan)).r;
    float wU = texture2D(uWaterMap, vUv + vec2(0.0, tSpan)).r;
    vec2 macroGrad = vec2(wR - wL, -(wU - wD));
    float macroSlope = length(macroGrad);

    // Micro flow-advected capillary normal perturbation (punchy optical contrast on light rugs & oak!)
    float eps = 0.020;
    float hC = flowAdvectedWave(vWorldPos.xz, flow, uTime);
    float hX = flowAdvectedWave(vWorldPos.xz + vec2(eps, 0.0), flow, uTime);
    float hZ = flowAdvectedWave(vWorldPos.xz + vec2(0.0, eps), flow, uTime);
    vec2 microGrad = vec2(hX - hC, hZ - hC) / eps;

    float rippleStr = (0.068 + flowSpd * 0.11 + vEdgeCascade * 0.095) * smoothstep(0.025, 0.22, wDepth);
    vec3 N = normalize(vec3(
      -macroGrad.x * 1.95 - microGrad.x * rippleStr,
      1.0,
      -macroGrad.y * 1.95 - microGrad.y * rippleStr
    ));

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uLightDir);
    vec3 H = normalize(L + V);
    vec3 R = reflect(-V, N);

    // Physical Schlick Fresnel reflection (gleaming clearly on curved ripples, waves & puddle shorelines!)
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.028 + 0.972 * pow(1.0 - ndotv, 3.8);
    float envVis = clamp(fresnel * 1.48 + meniscus * 0.48 + macroSlope * 0.62, 0.08, 0.98);

    vec3 envReflect = sampleStudioSkyEnv(R);

    // Razor-crisp sunlit diamond specular glints + glossy wet liquid sheen!
    float specSharp = pow(max(dot(N, H), 0.0), 180.0);
    float specMid   = pow(max(dot(N, H), 0.0), 34.0);
    vec3 specCol = uLightColor * uLightIntensity * (specSharp * 2.95 + specMid * 0.56);

    // Subtle dark refraction trough accent on the shadow backside of ripples (makes clear water pop on light rugs!)
    float waveBackShadow = clamp(-dot(N.xz, L.xz) * 1.65, 0.0, 1.0) * smoothstep(0.04, 0.28, wDepth);

    // Dancing sunlit caustic sparkle web inside clear water!
    float caust = waterCaustic(vWorldPos.xz - flow * fract(uTime * 0.28) * 0.38, uTime);
    float causticVis = caust * (1.0 - wDirty * 0.80) * smoothstep(0.06, 0.34, wDepth) * (0.45 + 0.55 * (1.0 - vOnRug * 0.30));

    // Optical absorption color:
    //   Clean water: crisp cool glacier-teal tint + darkened wet-wood/wet-wool absorption underneath
    //   Dirty wash runoff: realistic translucent milky-amber / warm mocha soapy wash water!
    vec3 cleanWaterCol = mix(vec3(0.58, 0.80, 0.90), vec3(0.32, 0.54, 0.66), waveBackShadow * 0.65);
    vec3 milkySoapCol  = vec3(0.70, 0.65, 0.56);
    vec3 muddyRunoff   = vec3(0.36, 0.28, 0.20);
    vec3 bodyCol = mix(cleanWaterCol, mix(milkySoapCol, muddyRunoff, smoothstep(0.22, 0.90, wDirty)), smoothstep(0.04, 0.82, wDirty));

    // Authentic darkened wet-oak refraction tint directly under studio floor puddles!
    vec3 wetFloorRefract = mix(vec3(0.34, 0.30, 0.24), bodyCol, 0.42);
    vec3 baseWater = mix(wetFloorRefract, bodyCol, mix(0.38, 0.88, vOnRug));

    // Frothy aerated white micro-foam lace riding fast-moving squeegee crests & rug-edge cascades!
    float frothNoise = vNoise(vWorldPos.xz * 18.0 - flow * uTime * 2.2);
    float crestFroth = smoothstep(0.28, 0.82, flowSpd * 0.82 + macroSlope * 1.55 + vEdgeCascade * 0.62)
                     * smoothstep(0.26, 0.70, frothNoise)
                     * smoothstep(0.14, 0.50, wDepth);
    float localFoam = texture2D(uWashMap, vUv).g;
    float whiteCrest = clamp(crestFroth * 0.88 + meniscus * 0.26 * (1.0 - wDirty * 0.45), 0.0, 0.92);

    vec3 col = mix(baseWater, envReflect, envVis * 0.72);
    col += vec3(0.92, 0.99, 1.0) * causticVis * 0.72;
    col += specCol;
    col = mix(col, vec3(0.97, 0.99, 1.0), whiteCrest * 0.74);

    // Optical alpha:
    //   Clear puddles visibly darken & gloss oak wood and catch unmistakable sky reflections & crisp meniscus lines,
    //   while remaining transparently clear so rug art & woodgrain shine cleanly through!
    float clearAlpha = 0.16 + smoothstep(0.05, 0.80, wDepth) * 0.24 + (1.0 - vOnRug) * 0.14 + waveBackShadow * 0.12;
    float dirtyAlpha = wDirty * smoothstep(0.05, 0.72, wDepth) * 0.46;
    float highlightAlpha = envVis * 0.36 + specSharp * 0.85 + specMid * 0.30 + meniscus * 0.38 + whiteCrest * 0.48 + causticVis * 0.28;

    // Reduce alpha slightly directly under very thick solid 3D foam mounds (foam floats ON TOP of water)
    float foamCover = smoothstep(0.56, 0.94, localFoam);
    float alpha = clamp((clearAlpha + dirtyAlpha + highlightAlpha) * puddleMask, 0.0, 0.90);
    alpha *= (1.0 - foamCover * 0.44) * inspectFade;

    if (alpha < 0.008) discard;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Create a synchronized 3D Flowing Liquid Water Sheet draped across both the rug & studio floor apron.
 */
export function createWaterSheet(THREE, {
  widthWorld,
  depthWorld,
  washSurface,
  alphaTex,
  isShaped,
  aspect,
  cornerRadius,
  pileBaseY,
  sharedUniforms
}) {
  const extW = washSurface.state.extWidthWorld || widthWorld;
  const extD = washSurface.state.extDepthWorld || depthWorld;
  const washPad = washSurface.state.washPad || 0.0;

  const geo = new THREE.PlaneGeometry(extW, extD, 168, 128);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uWaterMap: { value: washSurface.waterTexture },
    uWashMap: { value: washSurface.texture },
    uAlpha: { value: alphaTex },
    uWashTexSize: { value: washSurface.state.size },
    uWashPad: { value: washPad },
    uIsShaped: { value: isShaped ? 1.0 : 0.0 },
    uAspect: { value: aspect },
    uCornerRadius: { value: cornerRadius },
    uPileBaseY: { value: pileBaseY },
    uTime: sharedUniforms.uTime,
    uInspectMode: sharedUniforms.uInspectMode,
    uLightDir: sharedUniforms.uLightDir,
    uLightColor: sharedUniforms.uLightColor,
    uLightIntensity: sharedUniforms.uLightIntensity
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });

  const mesh = new THREE.Mesh(geo, mat);
  // Render cleanly ABOVE rugMesh & studio floor (0) and BELOW thick 3D foamBlanket (2/3)!
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;

  function setPileBaseY(y) {
    uniforms.uPileBaseY.value = y;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return {
    mesh,
    uniforms,
    setPileBaseY,
    dispose
  };
}
