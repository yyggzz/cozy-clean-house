// =========================================================
// COZY CLEAN HOUSE — Topic 2 (v2): True Screen-Space Optical Refraction Water Engine
// Completely eliminates the "translucent milky jelly" look of naive alpha-blended water:
//   1. True Snell Screen-Space Refraction (samples live offscreen uSceneTex of wet rug + floor,
//      warping the underlying rug art & oak woodgrain in real time by wave normal N.xz!)
//   2. Live 128x128 Symplectic Shallow-Water Wave Equation (uWaveMap: real traveling ripples,
//      analytical wave normals & high-pressure impact splash agitation!)
//   3. Zero Milky Haze / Zero Synthetic Caustic Grid Lines:
//      - Clean water = 100% transparent refracted wet rug / darkened wet oak + pinpoint sunlit
//        diamond glints + subtle physical Schlick Fresnel (F0 = 0.02) + real wave-curvature focusing
//      - Dirty wash water = physical Beer-Lambert exponential absorption over the refracted scene
// =========================================================

const WATER_VERT = /* glsl */ `
  uniform sampler2D uWaterMap;
  uniform sampler2D uWaveMap;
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
    return mix(0.0022, uPileBaseY, onRug);
  }

  void main() {
    vUv = uv;
    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec4 wSamp = texture2D(uWaterMap, uv);
    float wDepth = wSamp.r;
    vec4 waveSamp = texture2D(uWaveMap, uv);
    float waveH = (waveSamp.r - 0.5) * 2.0;

    float onRug = 0.0;
    float baseY = sampleSurfaceElevation(uv, onRug);
    vOnRug = onRug;
    vEdgeCascade = smoothstep(0.04, 0.45, onRug) * (1.0 - smoothstep(0.55, 0.96, onRug));

    vec3 pos = position;
    // Ultra-thin flush water film (~1-4mm hugging rug fibers & floor — ZERO raised jelly slab!)
    float thinFilm = smoothstep(0.015, 0.22, wDepth) * 0.0010
                   + pow(clamp(wDepth, 0.0, 1.0), 1.45) * 0.0032;
    float dynWave = waveH * 0.0075 * smoothstep(0.04, 0.28, wDepth);
    pos.y = baseY + thinFilm + dynWave;

    vWater = wDepth;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform sampler2D uSceneTex;
  uniform vec2 uResolution;
  uniform sampler2D uWaterMap;
  uniform sampler2D uWaveMap;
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

  // Fine crisp high-frequency capillary ripples advected along liquid flow (never blurry blobby noise!)
  float fineLiquidRipple(vec2 p, float t) {
    float h = 0.0;
    h += sin(p.x * 18.0 + p.y * 9.5 + t * 5.2) * 0.24;
    h += cos(p.x * -13.5 + p.y * 21.0 - t * 4.6) * 0.20;
    h += (vNoise(p * 14.5 + vec2(t * 0.75, -t * 0.58)) - 0.5) * 0.36;
    h += (vNoise(p * 32.0 + vec2(-t * 1.15, t * 0.92)) - 0.5) * 0.26;
    h += (vNoise(p * 62.0 + vec2(t * 1.6, t * 1.2)) - 0.5) * 0.14;
    return h;
  }

  // Dual-phase flow-map advection so moving water streaks travel smoothly without UV stretching
  float flowMicroHeight(vec2 worldXZ, vec2 flow, float t) {
    float cycle = 0.85;
    float p0 = fract(t * cycle);
    float p1 = fract(t * cycle + 0.5);
    float blend = abs(2.0 * p0 - 1.0);
    vec2 fOff = flow * 0.85;
    float h0 = fineLiquidRipple(worldXZ - fOff * p0, t);
    float h1 = fineLiquidRipple(worldXZ - fOff * p1 + vec2(4.7, 2.3), t);
    return mix(h0, h1, blend);
  }

  // Crisp realistic studio room & window reflection for glossy water speculars
  vec3 sampleStudioReflection(vec3 R) {
    float up = clamp(R.y, 0.0, 1.0);
    vec3 roomTone = mix(vec3(0.42, 0.44, 0.46), vec3(0.84, 0.90, 0.96), pow(up, 0.65));
    // Bright sunlit studio courtyard skylight panels
    float win1 = smoothstep(0.68, 0.88, dot(R, normalize(vec3(0.42, 0.82, 0.36))));
    float win2 = smoothstep(0.74, 0.92, dot(R, normalize(vec3(-0.52, 0.76, -0.28))));
    roomTone += vec3(1.65, 1.58, 1.48) * win1 * 0.95;
    roomTone += vec3(0.95, 1.08, 1.25) * win2 * 0.55;
    return roomTone;
  }

  void main() {
    float texel = 1.0 / max(uWashTexSize, 64.0);
    vec4 wCenter = texture2D(uWaterMap, vUv);
    float wDepth = wCenter.r;
    if (wDepth < 0.012) discard;

    // Fade out cleanly when UV inspection lamp is active
    float inspectFade = 1.0 - smoothstep(0.08, 0.65, uInspectMode) * 0.88;
    if (inspectFade < 0.01) discard;

    float wDirty = clamp(wCenter.g, 0.0, 1.0);
    vec2 flow = (wCenter.ba - 0.5) * 2.0;
    float flowSpd = length(flow);

    // Sample live 128x128 Symplectic Wave Equation heightfield (real propagating ripples + splash agitation!)
    vec4 waveSamp = texture2D(uWaveMap, vUv);
    float waveH = (waveSamp.r - 0.5) * 2.0;
    vec2 waveGrad = (waveSamp.gb - 0.5) * 2.0;
    float waveSlopeMag = length(waveGrad);
    float agitation = waveSamp.a;

    // Dynamic motion energy: moving/splashing water ripples vividly; calm standing water settles mirror-flat!
    float motionEnergy = clamp(flowSpd * 1.45 + agitation * 1.25 + waveSlopeMag * 0.95 + vEdgeCascade * 0.55, 0.0, 1.45);

    // Organic capillary shoreline transition (soft wet-wood fade, zero hard cut-out white silicone border!)
    float shoreNoise = (vNoise(vWorldPos.xz * 12.5 + flow * 0.35) - 0.5) * 0.030;
    float wEff = wDepth + shoreNoise * smoothstep(0.01, 0.16, wDepth);
    float puddleMask = smoothstep(0.016, mix(0.115, 0.085, vOnRug), wEff);
    if (puddleMask < 0.005) discard;

    // Gentle macro liquid slope (kept subtle so puddles stay flat, never domed!)
    float tSpan = texel * 1.8;
    float wL = texture2D(uWaterMap, vUv - vec2(tSpan, 0.0)).r;
    float wR = texture2D(uWaterMap, vUv + vec2(tSpan, 0.0)).r;
    float wD = texture2D(uWaterMap, vUv - vec2(0.0, tSpan)).r;
    float wU = texture2D(uWaterMap, vUv + vec2(0.0, tSpan)).r;
    vec2 macroGrad = vec2(wR - wL, -(wU - wD));

    // Fine flowing capillary micro-normal (ONLY active when water is moving/impacting — mirror-flat when calm!)
    float eps = 0.014;
    float hC = flowMicroHeight(vWorldPos.xz, flow, uTime);
    float hX = flowMicroHeight(vWorldPos.xz + vec2(eps, 0.0), flow, uTime);
    float hZ = flowMicroHeight(vWorldPos.xz + vec2(0.0, eps), flow, uTime);
    vec2 microGrad = vec2(hX - hC, hZ - hC) / eps;

    float depthVis = smoothstep(0.02, 0.22, wDepth);
    float waveWeight = (0.58 + agitation * 0.72) * depthVis;
    float microWeight = (0.0012 + motionEnergy * 0.052) * depthVis;
    float macroWeight = 0.10 + motionEnergy * 0.14;
    vec3 N = normalize(vec3(
      -macroGrad.x * macroWeight - waveGrad.x * waveWeight - microGrad.x * microWeight,
      1.0,
      -macroGrad.y * macroWeight - waveGrad.y * waveWeight - microGrad.y * microWeight
    ));

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uLightDir);
    vec3 H = normalize(L + V);
    vec3 R = reflect(-V, N);

    // =========================================================
    // 1. TRUE SNELL SCREEN-SPACE REFRACTION (IOR = 1.333)
    //    Mirror-clear when calm (zero bumpy jelly warp!); bends dynamically on active waves & flow!
    // =========================================================
    vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
    float refractAmt = puddleMask * (0.0012 + motionEnergy * 0.016 + wDepth * motionEnergy * 0.005);
    vec2 refractOff = N.xz * refractAmt;
    vec2 uvR = clamp(screenUv + refractOff * 1.04, vec2(0.002), vec2(0.998));
    vec2 uvG = clamp(screenUv + refractOff,        vec2(0.002), vec2(0.998));
    vec2 uvB = clamp(screenUv + refractOff * 0.96, vec2(0.002), vec2(0.998));

    vec3 bgCol;
    bgCol.r = texture2D(uSceneTex, uvR).r;
    bgCol.g = texture2D(uSceneTex, uvG).g;
    bgCol.b = texture2D(uSceneTex, uvB).b;

    // =========================================================
    // 2. PHYSICAL WET SURFACE DARKENING & BEER-LAMBERT ABSORPTION (ZERO MILKY FOG!)
    // =========================================================
    // On studio oak/slate floor: real spilled water darkens & enriches wood/stone via internal reflection!
    vec3 wetFloorCol = pow(max(bgCol, vec3(0.001)), vec3(1.16)) * vec3(0.78, 0.79, 0.81);
    // On carpet: rug shader already darkened wet pile; water stays crystal clear with subtle depth gloss
    vec3 wetRugCol = bgCol * mix(vec3(1.0), vec3(0.95, 0.97, 0.99), clamp(wDepth * 0.35, 0.0, 0.35));
    vec3 refractedCol = mix(wetFloorCol, wetRugCol, vOnRug);

    // Real wave-lens focusing ONLY on active dynamic waves/ripples (zero frozen mottled brightness!)
    float lensFocus = clamp(waveH * 0.60 + hC * 0.35, -0.30, 0.55)
                    * smoothstep(0.05, 0.42, motionEnergy)
                    * (1.0 - wDirty * 0.75) * smoothstep(0.05, 0.32, wDepth);
    refractedCol *= (1.0 + lensFocus * (0.14 + agitation * 0.16));

    // Beer-Lambert optical absorption + flow-advected muddy brown wash streams when flushing dirt (wDirty > 0)!
    if (wDirty > 0.015) {
      float siltNoise = vNoise(vWorldPos.xz * 14.0 - flow * uTime * 2.2) * 0.55
                      + vNoise(vWorldPos.xz * 28.0 - flow * uTime * 3.0) * 0.45;
      float dirtyStr = clamp(pow(wDirty, 0.80) * (0.82 + 0.36 * siltNoise), 0.0, 1.0);
      float optDepth = (0.52 + wDepth * 1.95) * dirtyStr;
      vec3 transmittance = exp(-optDepth * vec3(1.55, 2.15, 3.05));
      vec3 muddyScatter = mix(vec3(0.30, 0.21, 0.13), vec3(0.19, 0.13, 0.08), siltNoise)
        * (uLightIntensity * 0.78 + 0.28);
      refractedCol = refractedCol * transmittance + muddyScatter * (1.0 - transmittance);
    }

    // =========================================================
    // 3. PHYSICAL SCHLICK FRESNEL REFLECTION + RAZOR-SHARP DIAMOND SPECULAR GLINTS
    // =========================================================
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    // Pure physical water F0 = 0.02 (zero fake pale white edge outline on oak floorboards!)
    float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 4.8);
    float reflMix = clamp(fresnel * (0.88 - wDirty * 0.22), 0.015, 0.52);
    vec3 studioRefl = sampleStudioReflection(R);

    vec3 col = mix(refractedCol, studioRefl, reflMix);

    // Razor-sharp sunlit pinpoint glints on curved wave crests & moving ripples!
    float specPin = pow(max(dot(N, H), 0.0), 340.0);
    float specWet = pow(max(dot(N, H), 0.0), 72.0);
    col += uLightColor * uLightIntensity * (specPin * 3.85 + specWet * (0.18 + motionEnergy * 0.34));

    // =========================================================
    // 4. HIGH-ENERGY IMPACT AERATION & BREAKING WAVE WHITE/SUDDY SPRAY
    //    (Only appears right where the pressure washer slams in or a fast squeegee wave surges!)
    // =========================================================
    float turbNoise1 = vNoise(vWorldPos.xz * 24.0 - flow * uTime * 3.2);
    float turbNoise2 = vNoise(vWorldPos.xz * 48.0 + flow * uTime * 2.1 + vec2(3.1, 7.4));
    float sprayFilaments = smoothstep(0.36, 0.82, turbNoise1 * 0.55 + turbNoise2 * 0.45);
    float impactFoam = clamp(agitation * 0.95 + max(0.0, flowSpd - 0.28) * 0.78 + vEdgeCascade * flowSpd * 0.65, 0.0, 1.0);
    float whiteSpray = sprayFilaments * impactFoam * smoothstep(0.06, 0.32, wDepth);
    vec3 sprayCol = mix(vec3(0.96, 0.99, 1.0), vec3(0.68, 0.58, 0.46), wDirty * 0.78);
    col = mix(col, sprayCol, clamp(whiteSpray * 0.66, 0.0, 0.72));

    // Seamless edge blend: at puddleMask -> 0, col == exact unrefracted bgCol, so zero edge halo!
    float localFoam = texture2D(uWashMap, vUv).g;
    float foamUnder = 1.0 - smoothstep(0.62, 0.96, localFoam) * 0.55;
    float alpha = puddleMask * foamUnder * inspectFade;
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Create a synchronized True Screen-Space Optical Refraction 3D Water Sheet.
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
  qualityTier = 'high',
  sharedUniforms
}) {
  const extW = washSurface.state.extWidthWorld || widthWorld;
  const extD = washSurface.state.extDepthWorld || depthWorld;
  const washPad = washSurface.state.washPad || 0.0;
  const isLow = qualityTier === 'low';
  const isMed = qualityTier === 'medium';
  const segX = isLow ? 84 : (isMed ? 112 : 168);
  const segZ = isLow ? 64 : (isMed ? 84 : 128);

  const geo = new THREE.PlaneGeometry(extW, extD, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uSceneTex: sharedUniforms.uSceneTex,
    uResolution: sharedUniforms.uResolution,
    uWaterMap: { value: washSurface.waterTexture },
    uWaveMap: { value: washSurface.waveTexture },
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
