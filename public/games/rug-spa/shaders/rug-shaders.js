// =========================================================
// 5. MULTI-MATERIAL 3D CARPET SHADER
//    - Real 3D Vertex Sculpted Relief + Thick Pillowy Bound Sides
//    - 8-Step Steep Parallax Occlusion Mapping (POM) on Seamless Micro Detail Maps
//    - Dedicated Shading per Material: Tufted Wool / Silk Velvet+Gold / Persian Weave
// =========================================================
export const RUG_VERT = /* glsl */ `
  uniform sampler2D uHeightMap;
  uniform sampler2D uWashMap;
  uniform float uWashPad;
  uniform float uHasHeightMap;
  uniform float uIsShaped;
  uniform float uThickness;
  uniform float uReliefMult;
  uniform float uPileLength;
  uniform float uAspect;
  uniform float uMatType;
  uniform float uCornerRadius;
  uniform float uBevelWidth;
  uniform vec2 uBrushPos;
  uniform float uBrushRadius;
  uniform float uBrushPress;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vGeomNormal;
  varying float vMacroH;
  varying float vEdgeT;

  // Signed distance to a rounded rectangle in aspect-corrected UV space (exact 0.0 on true rounded mesh perimeter!)
  float sdRoundedRug(vec2 uv) {
    vec2 halfSize = vec2(uAspect * 0.5, 0.5);
    vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
    vec2 q = abs(p) - halfSize + uCornerRadius;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uCornerRadius;
  }

  float sampleRugHeight(vec2 uv, out float edgeT) {
    if (uIsShaped > 0.5) {
      float h = texture2D(uHeightMap, uv).r;
      edgeT = smoothstep(0.0, 0.52, h);
      // Lift outer perimeter safely inside the 3D swept whipstitch collar while preserving 100% of carved interior relief!
      return max(h, 0.62 * smoothstep(0.02, 0.32, h));
    }
    // Top pile pillows smoothly into the inner shoulder of the separate 3D whipstitch binding collar (ZERO vertical stretched cliff!)
    float sdf = sdRoundedRug(uv);
    float t = clamp(-sdf / max(uBevelWidth, 0.005), 0.0, 1.0);
    edgeT = t;
    float inv = 1.0 - t;
    float shoulderCurve = sqrt(max(0.0, 1.0 - inv * inv));
    float topEdgeProfile = mix(0.64, 1.0, shoulderCurve);

    float innerRelief = 1.0;
    if (uHasHeightMap > 0.5) {
      float hm = texture2D(uHeightMap, uv).r;
      innerRelief = mix(1.0, clamp(hm / 0.92, 0.56, 1.0), smoothstep(0.18, 0.80, t));
    } else if (uMatType > 1.5) {
      float wave = (sin(uv.x * 16.0 + uv.y * 9.0) * 0.055 + cos(uv.x * 23.0 - uv.y * 14.0) * 0.035) * shoulderCurve;
      innerRelief = clamp(1.0 + wave, 0.88, 1.08);
    }
    return topEdgeProfile * innerRelief;
  }

  void main() {
    vUv = uv;
    float edgeT;
    float h = sampleRugHeight(uv, edgeT);
    vMacroH = h;
    vEdgeT = edgeT;

    vec2 eps = vec2(1.0 / 280.0, 1.0 / 200.0);
    float tmp;
    float hL = sampleRugHeight(uv - vec2(eps.x, 0.0), tmp);
    float hR = sampleRugHeight(uv + vec2(eps.x, 0.0), tmp);
    float hD = sampleRugHeight(uv - vec2(0.0, eps.y), tmp);
    float hU = sampleRugHeight(uv + vec2(0.0, eps.y), tmp);

    float pileLiftMult = 0.86 + 0.14 * uPileLength;
    float disp = uThickness * uReliefMult * pileLiftMult;
    float dHx = (hR - hL) * disp * 24.0;
    float dHz = (hU - hD) * disp * 24.0;
    vGeomNormal = normalize(vec3(-dHx, 1.0, dHz));

    // Step 3: Real 3D mud crust bump + dramatic wet-matted vs dry-fluffy pile loft!
    vec2 washUvV = uv * (1.0 - 2.0 * uWashPad) + vec2(uWashPad);
    vec4 washV = texture2D(uWashMap, washUvV);
    float washEdge = smoothstep(0.06, 0.38, edgeT);
    float mudBump = washV.r * 0.0055 * washEdge;
    float wetWeight = pow(clamp(washV.a, 0.0, 1.0), 0.78) * (1.0 - washV.g * 0.40) * min(0.036, disp * 0.48) * washEdge;

    // Adjustable plush pile length loft + organic high-pile tuft silhouette wave
    float plushMask = smoothstep(0.08, 0.62, edgeT);
    float plushLoft = (uPileLength - 1.0) * 0.022 * plushMask;
    float shagAmt = max(0.0, uPileLength - 1.0);
    float shagWave = shagAmt > 0.001
      ? (sin(uv.x * 58.0 + sin(uv.y * 41.0) * 1.6) * 0.5 + cos(uv.y * 64.0 - sin(uv.x * 37.0) * 1.4) * 0.5)
        * 0.0075 * shagAmt * plushMask
      : 0.0;

    vec3 pos = position;
    pos.y += h * disp + plushLoft + shagWave + mudBump - wetWeight;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);

    // Live tactile 3D pile compression right underneath the active brush/hand!
    if (uBrushPress > 0.005) {
      float bd = length(worldPos.xz - uBrushPos) / max(uBrushRadius, 0.05);
      if (bd < 1.35) {
        float dimple = exp(-bd * bd * 2.5) * uBrushPress * smoothstep(0.12, 0.55, edgeT);
        float sink = min(0.032, disp * 0.42) * dimple;
        pos.y -= sink;
        worldPos.y -= sink;
      }
    }

    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const RUG_FRAG = /* glsl */ `
  uniform sampler2D uAlbedo;
  uniform sampler2D uNormal;
  uniform sampler2D uAlpha;
  uniform sampler2D uGoldMask;
  uniform sampler2D uDetailHeight;
  uniform sampler2D uDetailNormal;
  uniform sampler2D uNapMap;
  uniform float uNapTexSize;
  uniform sampler2D uWashMap;
  uniform float uWashTexSize;
  uniform float uWashPad;
  uniform sampler2D uDirtMap;
  uniform sampler2D uSoilMap;
  uniform sampler2D uSoilNormalMap;

  uniform float uIsShaped;
  uniform float uMatType; // 0 = Tufted Wool, 1 = Silk Velvet, 2 = Persian Weave
  uniform float uAspect;
  uniform float uCornerRadius;
  uniform float uEdgeFuzz;
  uniform vec2 uDetailRepeat;
  uniform float uPomScale;
  uniform float uDetailNormalStr;
  uniform float uMacroNormalStr;
  uniform float uDetailAoStr;
  uniform float uSheen;
  uniform vec3 uSheenColor;
  uniform float uReliefMult;
  uniform float uPileLength;
  uniform float uPileGrain;
  uniform float uSheenMult;
  uniform float uTextileAmt;
  uniform float uInspectMode;
  uniform float uTime;
  uniform float uSweepProgress;
  uniform float uSweepStrength;
  uniform float uLowPerf;

  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform float uLightIntensity;
  uniform vec3 uAmbientColor;
  uniform float uAmbientIntensity;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vGeomNormal;
  varying float vMacroH;
  varying float vEdgeT;

  // Fast procedural noise & micro-bubble cellular texture for crisp mud grit & soap suds up close!
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Voronoi cellular soap bubble dome (x) + crisp translucent bubble-wall lace rim (y)!
  vec2 foamBubbleLace(vec2 p) {
    vec2 g = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 jitter = vec2(hash21(g + o), hash21(g + o + vec2(17.3, 31.7)));
        vec2 diff = o + jitter * 0.84 - f;
        float d = dot(diff, diff);
        if (d < d1) { d2 = d1; d1 = d; }
        else if (d < d2) { d2 = d; }
      }
    }
    float r1 = sqrt(d1);
    float edge = sqrt(d2) - r1;
    float dome = clamp(1.0 - r1 * 1.42, 0.0, 1.0);
    float rim = 1.0 - smoothstep(0.025, 0.19, edge);
    return vec2(dome, rim);
  }

  // Voronoi F2-F1 edge detector -> crisp realistic dried-clay desiccation mud cracks!
  float mudCrackEdge(vec2 p) {
    vec2 g = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 jit = vec2(hash21(g + o), hash21(g + o + vec2(29.1, 47.7)));
        vec2 r = o + jit * 0.82 - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; }
        else if (d < d2) { d2 = d; }
      }
    }
    float edgeDist = sqrt(d2) - sqrt(d1);
    return 1.0 - smoothstep(0.02, 0.13, edgeDist);
  }

  // 16-Step Offset-Limited Steep Parallax Occlusion Mapping (zero grazing smear or slice banding!)
  vec2 parallaxDetailUv(vec2 baseDetailUv, vec3 viewDirWorld, float pomDepth, float closeBoost, vec2 detailRep) {
    if (pomDepth <= 0.0004) return baseDetailUv;

    vec3 Vts = normalize(vec3(viewDirWorld.x, -viewDirWorld.z, max(viewDirWorld.y, 0.12)));
    float numSteps = uLowPerf > 0.5 ? 5.0 : mix(8.0, 16.0, closeBoost);
    float layerDepth = 1.0 / numSteps;
    vec2 deltaUv = (Vts.xy / (Vts.z + 0.48)) * pomDepth * detailRep * 0.28 / numSteps;

    vec2 currUv = baseDetailUv;
    float currLayer = 0.0;
    float currHeight = 1.0 - texture2D(uDetailHeight, currUv).r;

    vec2 prevUv = currUv;
    float prevHeight = currHeight;
    float prevLayer = currLayer;

    for (int i = 0; i < 16; i++) {
      if (float(i) >= numSteps || currLayer >= currHeight) break;
      prevUv = currUv;
      prevHeight = currHeight;
      prevLayer = currLayer;
      currUv -= deltaUv;
      currHeight = 1.0 - texture2D(uDetailHeight, currUv).r;
      currLayer += layerDepth;
    }

    float afterD = currHeight - currLayer;
    float beforeD = prevHeight - prevLayer;
    float weight = clamp(afterD / (afterD - beforeD + 0.0001), 0.0, 1.0);
    return mix(currUv, prevUv, weight);
  }

  // 4-Step Directional Micro Self-Shadowing: each tiny wool tuft casts a soft sunlit shadow onto its neighbor!
  float pomMicroShadow(vec2 detailUv, float startH, vec3 lightDirWorld, float pomDepth, vec2 detailRep) {
    if (uLowPerf > 0.5 || pomDepth <= 0.001 || lightDirWorld.y <= 0.08) return 1.0;
    vec3 Lts = normalize(vec3(lightDirWorld.x, -lightDirWorld.z, max(lightDirWorld.y, 0.25)));
    vec2 stepUv = (Lts.xy / (Lts.z + 0.45)) * pomDepth * detailRep * 0.22 / 4.0;
    float maxOcc = 0.0;
    for (int i = 1; i <= 4; i++) {
      float fi = float(i) * 0.25;
      float sampleH = texture2D(uDetailHeight, detailUv + stepUv * float(i)).r;
      float diff = (sampleH - startH) - fi * 0.28;
      maxOcc = max(maxOcc, diff * (1.2 - fi * 0.6));
    }
    return clamp(1.0 - maxOcc * 1.15, 0.58, 1.0);
  }

  void main() {
    // Shaped bear rug tucks its alpha boundary cleanly INSIDE the 3D swept whipstitch collar (zero jagged cutout edge visible!)
    if (uIsShaped > 0.5) {
      float a = texture2D(uAlpha, vUv).r;
      if (a < 0.55) discard;
    }

    // 0. Dynamic Interactive Nap Direction & Bristle Rake Furrows (Continuous unnormalized vector field!)
    float edgeSafe = smoothstep(0.05, 0.45, vEdgeT);
    float napEdgeSafe = smoothstep(0.0, 0.14, vEdgeT);
    vec4 napSample = texture2D(uNapMap, vUv);
    // Exact 128 -> 0.0 upright neutral; smoothly passes through (0,0) between opposite strokes (ZERO seam tears!)
    vec2 napVecXZ = clamp((napSample.rg * 255.0 - 128.0) / 127.0, -1.0, 1.0);
    vec2 napTilt = napVecXZ * napEdgeSafe;
    float napStr = clamp(length(napTilt), 0.0, 1.0);
    float rakeGroove = clamp((napSample.a * 255.0 - 128.0) / 127.0, -1.0, 1.0) * napEdgeSafe;

    // 4-tap bristle groove slope -> bold sculpted tracks for comb, delicate silk grain for brush, zero for palm!
    float nt = 1.0 / max(uNapTexSize, 64.0);
    float gL = texture2D(uNapMap, vUv - vec2(nt, 0.0)).a;
    float gR = texture2D(uNapMap, vUv + vec2(nt, 0.0)).a;
    float gD = texture2D(uNapMap, vUv - vec2(0.0, nt)).a;
    float gU = texture2D(uNapMap, vUv + vec2(0.0, nt)).a;
    float grooveGain = uMatType < 0.5 ? 1.95 : (uMatType < 1.5 ? 0.78 : 1.45);
    vec2 grooveSlope = vec2(gR - gL, gU - gD) * grooveGain * napEdgeSafe;

    // Adjustable grain coarseness & pile length response (exact 1.0 identity at defaults!)
    vec2 effDetailRepeat = uDetailRepeat / max(uPileGrain, 0.35);
    float pileLenClamped = clamp(uPileLength, 0.35, 2.40);
    float pilePomMult = pow(pileLenClamped, 1.38);
    float pileNorm = pileLenClamped >= 1.0
      ? (1.0 + (pileLenClamped - 1.0) * 0.42)
      : (0.62 + (pileLenClamped - 0.4) * (0.38 / 0.6));
    float pileFuzzBoost = 0.55 + 0.45 * pileNorm;
    float effSheen = uSheen * uSheenMult;

    // Combed fibers lean subtly in the brushed direction (zero discontinuity!)
    vec2 napUvShift = vec2(napTilt.x, -napTilt.y) * 0.045;
    vec2 rawDetailUv = vUv * effDetailRepeat + napUvShift;

    vec3 camVec = cameraPosition - vWorldPos;
    float camDist = length(camVec);
    vec3 V = camVec / max(camDist, 0.001);
    vec3 L = normalize(uLightDir);
    vec3 H = normalize(L + V);

    float closeBoost = smoothstep(5.4, 1.6, camDist);
    float farWeight  = smoothstep(2.0, 6.4, camDist);

    // 1. Dual-Octave Distance-Adaptive Textile Detail (prevents mipmap washout at full-rug overview!)
    //    - Micro octave (1.0x): crisp individual wool strands up close
    //    - Meso octave (0.40x): 2.5x plumper wool tuft clusters / velvet clouds / woven ribs visible from afar!
    float effPom = uPomScale * uReliefMult * pilePomMult * (1.0 + uTextileAmt * 0.65);
    vec2 detailUv = parallaxDetailUv(rawDetailUv, V, effPom, closeBoost, effDetailRepeat);
    vec3 microDetailN = texture2D(uDetailNormal, detailUv).rgb * 2.0 - 1.0;
    float microDetailH = texture2D(uDetailHeight, detailUv).r;

    float mesoScale = uMatType < 0.5 ? 0.48 : (uMatType < 1.5 ? 0.38 : 0.54);
    vec2 mesoUv = rawDetailUv * mesoScale + vec2(0.37, 0.61);
    vec3 mesoN = texture2D(uDetailNormal, mesoUv).rgb * 2.0 - 1.0;
    float mesoH = texture2D(uDetailHeight, mesoUv).r;

    float txNorm = clamp(uTextileAmt, 0.0, 1.5);
    float txPresence = clamp(uTextileAmt, 0.0, 1.0);
    // Built-in photographed rugs already have macro wool clusters baked in; flat 2D art blends crisp meso clusters from afar!
    float mesoBlend = mix(0.18, 0.56, farWeight) * mix(0.25, 1.0, txPresence);
    vec3 detailMapN = normalize(mix(microDetailN, mesoN, mesoBlend));
    float detailH = clamp(mix(microDetailH, mesoH, mesoBlend) + rakeGroove * 0.12, 0.0, 1.0);

    vec2 microShift = (detailUv - rawDetailUv) / effDetailRepeat;

    // For flat 2D art uploads (uTextileAmt > 0) or long shaggy pile: break crisp edges into real fuzzy wool loops!
    float warpAmp = uMatType < 0.5 ? 0.0026 : (uMatType < 1.5 ? 0.0008 : 0.0015);
    float extraPileWarp = max(0.0, pileLenClamped - 1.0) * 0.48;
    vec2 yarnWarp = vec2(detailMapN.x, -detailMapN.y) * warpAmp * (txNorm + extraPileWarp) * edgeSafe;
    vec2 albedoUv = clamp(vUv + microShift * 0.65 * edgeSafe + yarnWarp, 0.004, 0.996);
    vec3 baseColor = texture2D(uAlbedo, albedoUv).rgb;

    // Inject crisp photographed wool-tuft / velvet-cloud / Persian-knot luminance grain onto flat digital fills
    float grainLo = uMatType < 0.5 ? 0.79 : (uMatType < 1.5 ? 0.89 : 0.83);
    float grainHi = uMatType < 0.5 ? 1.13 : (uMatType < 1.5 ? 1.08 : 1.11);
    float fiberGrain = mix(1.0, mix(grainLo, grainHi, detailH), clamp(txNorm * 0.70, 0.0, 1.0));
    baseColor *= fiberGrain;

    // Step 3A: Fiber-dyed liquid coffee/tea/wine rings, dark sticky oil/moss grime & moisture state
    vec2 washUv = vUv * (1.0 - 2.0 * uWashPad) + vec2(uWashPad);
    vec4 dirtSample = texture2D(uDirtMap, washUv);
    vec4 wash = texture2D(uWashMap, washUv);
    float dMask = smoothstep(0.0, 0.14, vEdgeT);
    float wMask = smoothstep(0.0, 0.16, vEdgeT);
    float dustAmt = dirtSample.r * dMask;
    float stainAmt = dirtSample.g * dMask;
    float grimeAmt = dirtSample.b * dMask;
    float stainTintVar = dirtSample.a;
    float mudAmt = wash.r * wMask;
    float foamAmt = wash.g * wMask;
    float slurryAmt = wash.b * wMask;
    float wetAmt = wash.a * wMask;

    if (stainAmt > 0.004) {
      // Authentic liquid dye absorption: warm espresso coffee -> amber tea -> berry/burgundy wine
      // Fiber crevices wick & concentrate dye darker than raised tuft tips!
      vec3 espressoDye = vec3(0.22, 0.12, 0.055);
      vec3 teaDye      = vec3(0.38, 0.21, 0.08);
      vec3 wineDye     = vec3(0.32, 0.075, 0.13);
      vec3 dyeCol = stainTintVar < 0.55
        ? mix(espressoDye, teaDye, stainTintVar / 0.55)
        : mix(teaDye, wineDye, (stainTintVar - 0.55) / 0.45);
      float stainCrevice = mix(1.30, 0.82, detailH);
      float stainWick = clamp(pow(stainAmt, 0.86) * stainCrevice * 0.94, 0.0, 0.93);
      baseColor = mix(baseColor, baseColor * dyeCol * 0.96 + dyeCol * 0.04, stainWick);
    }

    if (grimeAmt > 0.004) {
      // Warm charcoal-umber indoor grime embedded deep inside wool valleys
      vec3 indoorGrimeTint = vec3(0.14, 0.11, 0.085);
      float grimeCrevice = mix(1.32, 0.72, detailH);
      baseColor = mix(baseColor, baseColor * 0.26 + indoorGrimeTint * 0.24, clamp(pow(grimeAmt, 0.88) * grimeCrevice * 0.88, 0.0, 0.90));
    }

    // 2. Reoriented 3-Scale Normal Combination + Smooth Fiber Nap Ramp Tilt + Bristle Rake Micro-Slope
    //    Wet wool clumps and mats down smoothly; freshly blow-dried wool pops crisp & aerated!
    vec3 macroMapN = texture2D(uNormal, albedoUv).rgb * 2.0 - 1.0;
    float nBoost = 0.74 + 0.30 * uReliefMult;
    float distDetailGain = mix(mix(0.66, 1.18, closeBoost), mix(1.02, 1.24, closeBoost), txPresence);
    float wetMatting = mix(1.10, 0.46, smoothstep(0.06, 0.82, wetAmt));
    float detailWeight = uDetailNormalStr * distDetailGain * (1.0 + txNorm * 0.62) * wetMatting * pileNorm;

    // When fibers are pushed in +napTilt, their exposed shiny shaft normal leans opposite (-napTilt)
    float fiberTiltAmt = uMatType < 0.5 ? 0.24 : (uMatType < 1.5 ? 0.20 : 0.20);
    vec2 napNormalTilt = -napTilt * fiberTiltAmt;

    vec3 N = normalize(vec3(
      vGeomNormal.x + (macroMapN.x * uMacroNormalStr * 0.54 * edgeSafe + detailMapN.x * detailWeight * 0.68) * nBoost + napNormalTilt.x - grooveSlope.x,
      max(0.20, vGeomNormal.y),
      vGeomNormal.z + (-macroMapN.y * uMacroNormalStr * 0.54 * edgeSafe - detailMapN.y * detailWeight * 0.68) * nBoost + napNormalTilt.y + grooveSlope.y
    ));

    float microShadow = pomMicroShadow(detailUv, microDetailH, L, effPom * mix(0.60, 1.15, closeBoost) * edgeSafe, effDetailRepeat);

    // Physically-grounded View- & Side-Sunlit Anisotropic Nap Response (clear contrast for BOTH up/down AND left/right!):
    //   +1 (顺毛 / With-Nap): shafts catching window sun & view -> bright silky sheen!
    //   -1 (逆毛 / Against-Nap): looking into shadowed cut tips -> deep rich velvety tone!
    vec2 vHoriz = normalize(vec2(V.x, V.z) + vec2(0.0001));
    vec2 hHoriz = normalize(vec2(H.x, H.z) + vec2(0.0001));
    vec2 lHoriz = normalize(vec2(L.x, L.z) + vec2(0.0001));
    float viewNap  = dot(vHoriz, -napTilt);
    float halfNap  = dot(hHoriz, -napTilt);
    float lightNap = dot(lHoriz, -napTilt);
    float aniso = clamp(lightNap * 0.56 + viewNap * 0.24 + halfNap * 0.20, -1.0, 1.0);

    // Multi-bounce Warm Wool Scattering + Deep Carved V-Groove Crevice AO + Inner Binding Seam Crease
    float distAoGain = mix(mix(0.75, 1.15, closeBoost), mix(1.02, 1.18, closeBoost), txPresence);
    float aoAmt = clamp(uDetailAoStr * distAoGain * (1.0 + txNorm * 0.78) * (0.68 + 0.32 * pileNorm), 0.0, 0.58);
    float detailAo = mix(1.0 - aoAmt, 1.0 + aoAmt * 0.32, detailH);
    float innerSeamAo = mix(0.76, 1.01, smoothstep(0.0, 0.55, vEdgeT));
    float carveFloor = mix(0.78, 0.48, clamp(txNorm * 0.68, 0.0, 1.0));
    float carveAo = mix(carveFloor, 1.03, smoothstep(0.25, 0.92, vMacroH));
    float macroAo = innerSeamAo * carveAo;
    vec3 bounceTint = mix(pow(max(baseColor, vec3(0.01)), vec3(0.72)), vec3(1.0), detailAo);
    vec3 softAoColor = mix(baseColor * detailAo, baseColor * bounceTint * (0.72 + 0.28 * detailAo), 0.52);

    float topSurfaceMask = smoothstep(0.15, 0.70, vEdgeT);

    vec3 col = vec3(0.0);

    if (uMatType < 0.5) {
      // === PIPELINE 0: SCULPTED TUFTED WOOL (Cat / Bear / Retro) ===
      float wrapDiff = clamp((dot(N, L) + 0.38) / 1.38, 0.0, 1.0);
      float ndotv = clamp(dot(N, V), 0.0, 1.0);
      float fuzz = pow(1.0 - ndotv, 2.4) * effSheen * pileFuzzBoost * (0.45 + 0.55 * wrapDiff) * (0.55 + 0.45 * detailH) * topSurfaceMask;

      float tuftCloud = 0.78 + 0.42 * detailH;
      float woolNapVal = 1.0 + aniso * 0.19 * tuftCloud + rakeGroove * 0.085;
      vec3 richWool = mix(pow(max(softAoColor, vec3(0.005)), vec3(1.12)), softAoColor, smoothstep(-0.85, 0.25, aniso));

      vec3 direct = uLightColor * uLightIntensity * wrapDiff * microShadow;
      vec3 ambient = uAmbientColor * uAmbientIntensity;
      col = richWool * woolNapVal * (ambient + direct) * macroAo;

      // Soft luminous combed wool sheen modulated by wool tuft height
      float woolNapSheen = smoothstep(-0.10, 0.90, aniso) * (0.35 + 0.65 * wrapDiff) * tuftCloud * topSurfaceMask;
      col += uSheenColor * fuzz * 0.16 * (0.45 + 0.55 * length(baseColor)) * macroAo;
      col += mix(baseColor * 1.25, uSheenColor, 0.58) * woolNapSheen * 0.10 * uSheenMult * macroAo;

    } else if (uMatType < 1.5) {
      // === PIPELINE 1: SILK VELVET + METALLIC GOLD THREADS (Art Deco) ===
      float gold = texture2D(uGoldMask, albedoUv).r;
      float ndotv = clamp(dot(N, V), 0.0, 1.0);
      float ndotl = clamp(dot(N, L), 0.0, 1.0);
      float ndoth = clamp(dot(N, H), 0.0, 1.0);

      // Luminance-proportional royal silk sheen: crisp, luminous & unmistakably distinct between with-nap & against-nap!
      float baseLum = dot(baseColor, vec3(0.299, 0.587, 0.114));
      vec3 silkTint = mix(baseColor * 1.90, uSheenColor * (0.32 + 0.68 * baseLum), 0.42);
      float velvetCloud = 0.84 + 0.32 * detailH;
      float napShift = clamp(aniso * 0.5 + 0.5, 0.0, 1.0);
      float velvetFresnel = pow(1.0 - ndotv, 1.90) * topSurfaceMask;
      float velvetLuster = velvetFresnel * (0.38 + 0.82 * napShift) * effSheen * pileFuzzBoost * velvetCloud;
      float velvetDiff = clamp((dot(N, L) + 0.34) / 1.34, 0.0, 1.0);

      // Crisp luxury liquid-silk contrast: deep midnight velvet against-nap vs gleaming sapphire-silk with-nap!
      float velvetNapVal = 1.0 + aniso * 0.34 + rakeGroove * 0.068;
      vec3 deepVelvet = mix(pow(max(softAoColor, vec3(0.005)), vec3(1.08)), softAoColor, smoothstep(-0.85, 0.20, aniso));
      float silkGlint = smoothstep(-0.18, 0.88, aniso) * (0.45 + 0.55 * ndotl) * velvetCloud * topSurfaceMask;

      vec3 velvetCol = deepVelvet * velvetNapVal * (uAmbientColor * uAmbientIntensity * 0.96 + uLightColor * uLightIntensity * velvetDiff * 0.95) * macroAo;
      velvetCol += silkTint * (velvetLuster * 0.34 * (0.45 + 0.55 * ndotl) + silkGlint * 0.25 * uSheenMult * macroAo);

      // Metallic gold filaments stay crisp and unbent over the liquid velvet pile!
      float goldSpec = pow(ndoth, 42.0) * (0.5 + 0.9 * detailH);
      vec3 goldTint = vec3(1.0, 0.84, 0.48);
      vec3 goldCol = baseColor * (uAmbientColor * uAmbientIntensity * 0.75 + uLightColor * uLightIntensity * (0.35 + 0.85 * ndotl)) * detailAo * macroAo;
      goldCol += goldTint * uLightColor * uLightIntensity * goldSpec * 1.15;
      goldCol += goldTint * velvetFresnel * 0.14;

      col = mix(velvetCol, goldCol, clamp(gold * 1.15, 0.0, 1.0));

    } else {
      // === PIPELINE 2: HAND-KNOTTED PERSIAN WOOL WEAVE ===
      float wrapDiff = clamp((dot(N, L) + 0.32) / 1.32, 0.0, 1.0);
      float ndotv = clamp(dot(N, V), 0.0, 1.0);
      float ndoth = clamp(dot(N, H), 0.0, 1.0);
      float woolSheen = pow(1.0 - ndotv, 2.8) * effSheen * pileFuzzBoost + pow(ndoth, 14.0) * 0.08 * uSheenMult * detailH;

      float knotCloud = 0.80 + 0.38 * detailH;
      float persianNapVal = 1.0 + aniso * 0.17 * knotCloud + rakeGroove * 0.068;
      vec3 richPersian = mix(pow(max(softAoColor, vec3(0.005)), vec3(1.10)), softAoColor, smoothstep(-0.85, 0.25, aniso));

      vec3 direct = uLightColor * uLightIntensity * wrapDiff * microShadow;
      vec3 ambient = uAmbientColor * uAmbientIntensity;
      col = richPersian * persianNapVal * (ambient + direct) * macroAo;

      float silkAbrash = smoothstep(-0.08, 0.88, aniso) * (0.35 + 0.65 * wrapDiff) * knotCloud * topSurfaceMask;
      col += uSheenColor * woolSheen * 0.16 * macroAo;
      col += mix(baseColor * 1.2, uSheenColor, 0.52) * silkAbrash * 0.09 * uSheenMult * macroAo;
    }

    // =========================================================
    // STEP 3 & 3A: DRY-FLUFF BLOOM + DRY DUST VEIL + OILY GRIME + 3-ZONE WET/HALF-DRY/DRY OPTICS + MUD CRUST
    // =========================================================
    vec2 worldGrid = vWorldPos.xz;

    // Freshly-dried, clean aerated wool / velvet / Persian bloom:
    // Pops warm, bright, and airy-fluffy on tuft crowns when clean & dry, and vanishes as soon as fibers get damp!
    float cleanDryMask = smoothstep(0.32, 0.03, wetAmt)
      * (1.0 - clamp(dustAmt * 0.88, 0.0, 1.0))
      * (1.0 - clamp(mudAmt * 0.92, 0.0, 1.0))
      * (1.0 - clamp(foamAmt * 0.85, 0.0, 1.0));
    if (cleanDryMask > 0.004) {
      float ndotvDry = clamp(dot(N, V), 0.0, 1.0);
      float tuftCrown = smoothstep(0.28, 0.92, detailH);
      // Warm sunlit airy brightness lift on clean dry yarn tips (makes drying strokes pop clearly!)
      vec3 warmDryLift = mix(vec3(1.02, 1.01, 0.99), vec3(1.10, 1.07, 1.01), tuftCrown);
      col *= mix(vec3(1.0), warmDryLift, cleanDryMask * 0.88);
      // Soft matte peach-fuzz dry microfiber halo catching studio light
      float dryFuzzHalo = pow(1.0 - ndotvDry, 2.0) * (0.45 + 0.55 * detailH) * topSurfaceMask * pileFuzzBoost;
      vec3 fuzzCol = mix(baseColor * 1.18 + vec3(0.10, 0.09, 0.07), uSheenColor, 0.52);
      col += fuzzCol * dryFuzzHalo * cleanDryMask * (uMatType < 0.5 ? 0.17 : 0.12) * macroAo;
    }

    if (dustAmt > 0.004 || grimeAmt > 0.004 || mudAmt > 0.004 || foamAmt > 0.004 || wetAmt > 0.004 || slurryAmt > 0.004) {
      float wt = 1.0 / max(uWashTexSize, 64.0);

      // 3A-0. Physically Lit Stratified Carpet Dust & Fine Grit:
      //   - Never flat milky white! Real indoor carpet dust is dingy warm grey-taupe/earthy khaki,
      //     lit by actual directional wool shading + microShadow + detailH tuft relief so fibers stay 3D!
      //   - Thin dust settles deep in yarn valleys; thick dust drifts coat tuft shoulders with fine grit.
      if (dustAmt > 0.004) {
        float dryMask = 1.0 - wetAmt * 0.80;
        float sand1 = vNoise(worldGrid * 46.0);
        float sand2 = vNoise(worldGrid * 112.0 + vec2(7.1, 2.3));
        float clump = vNoise(worldGrid * 22.0 + vec2(3.4, 9.2));
        float sandGrit = sand1 * 0.50 + sand2 * 0.50;

        // Three smooth thickness regimes broken up by organic micro-clumping (zero smooth airbrush fog!)
        float grainyDust = clamp(dustAmt * (0.82 + 0.36 * clump), 0.0, 1.0);
        float thinLayer  = smoothstep(0.03, 0.36, grainyDust);
        float midLayer   = smoothstep(0.26, 0.66, grainyDust);
        float thickDrift = smoothstep(0.54, 0.94, grainyDust);

        // Thin dust collects in deep crevices; thick dust also dulls raised tuft crowns while keeping fiber relief
        float valleyBias = mix(mix(1.34, 0.42, detailH), mix(1.18, 0.78, detailH), thickDrift);

        // Physically lit surface illumination matching the wool fibers underneath (preserves 3D shadows & AO!)
        float dustDiff = clamp((dot(N, L) + 0.34) / 1.34, 0.0, 1.0);
        vec3 dustLit = (uAmbientColor * uAmbientIntensity + uLightColor * uLightIntensity * dustDiff * microShadow) * macroAo;
        float tuftRelief = mix(0.60, 1.08, detailH);

        // Dingy muted carpet color underneath (darker + less saturated as dust thickens)
        float colLum = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 dullCarpet = mix(col, vec3(colLum) * vec3(0.92, 0.88, 0.82), mix(0.32, 0.68, midLayer));
        dullCarpet *= mix(1.0, 0.76, midLayer * 0.65 + thickDrift * 0.35);

        // Authentic earthy grey-taupe / dusty khaki linear albedo (darker than clean cream wool!)
        vec3 valleyDustAlb = mix(vec3(0.14, 0.12, 0.095), vec3(0.21, 0.185, 0.15), sandGrit);
        vec3 driftDustAlb  = mix(vec3(0.22, 0.195, 0.16), vec3(0.33, 0.29, 0.235), sandGrit * 0.65 + clump * 0.35);
        vec3 dustShaded = mix(valleyDustAlb, driftDustAlb, thickDrift) * dustLit * tuftRelief;

        // Granular breakup so dust reads as settled dusty grit trapped in wool tufts, never flat paint
        float gritMask = mix(0.76, 1.18, sandGrit);
        float dustMix = clamp((thinLayer * 0.24 + midLayer * 0.28 + thickDrift * 0.22) * valleyBias * gritMask * dryMask, 0.0, 0.68);
        vec3 dustyBlend = mix(dullCarpet, dustShaded, mix(0.46, 0.74, thickDrift));
        col = mix(col, dustyBlend, dustMix);

        // Fine dark mineral grit + subtle matte khaki dust specks trapped between fibers in thicker zones
        float darkSpeck = smoothstep(0.74, 0.95, sand2) * (0.28 * midLayer + 0.62 * thickDrift) * dryMask;
        col *= (1.0 - darkSpeck * 0.28);
        float khakiGrit = smoothstep(0.78, 0.96, sand1) * thickDrift * dryMask * (0.45 + 0.55 * detailH);
        col = mix(col, vec3(0.36, 0.32, 0.26) * dustLit, khakiGrit * 0.26);
      }

      // Subtle greasy sticky sheen on oily/mossy grime
      if (grimeAmt > 0.004) {
        float oilSpec = pow(max(dot(N, H), 0.0), 18.0) * grimeAmt * (0.45 + 0.55 * detailH);
        col += vec3(0.55, 0.60, 0.48) * uLightColor * uLightIntensity * oilSpec * 0.14;
      }

      // 3A. 3-Zone Moisture Optics:
      //     - Zone 1 (Soaking Wet >0.65): heavy deep Beer-Lambert saturation + sharp glossy liquid-film glint
      //     - Zone 2 (Half-Dry Damp ~0.35..0.65): unmistakable cool dark-damp matte-satin wrung wool (NO bright white glare!)
      //     - Zone 3 (Dry <0.20): warm sunlit fluffy bloom above -> crystal-clear drying front!
      if (wetAmt > 0.004) {
        // Organic capillary drying front: raised tuft tips dry slightly earlier than deep fiber valleys!
        float dryEdgeNoise = (vNoise(worldGrid * 16.0) - 0.5) * 0.10 + (0.5 - detailH) * 0.14;
        float effWet = clamp(wetAmt + dryEdgeNoise * smoothstep(0.02, 0.22, wetAmt) * (1.0 - smoothstep(0.65, 0.92, wetAmt)), 0.0, 1.0);

        // Stage A: Half-dry wrung-out damp wool (ramps firmly across 0.08..0.52 so squeegeed rug reads clearly dark & cool-damp!)
        float halfDryBand = smoothstep(0.05, 0.50, effWet);
        // Stage B: Fully water-logged soaking wet (ramps across 0.56..0.95 for deep heavy darkening + glossy water glint!)
        float soakingBand = smoothstep(0.56, 0.94, effWet);

        // Rich cool-damp wrung wool tone (distinctly darker & cooler than warm sunlit dry fluff!)
        vec3 halfDryCol = pow(max(col, vec3(0.003)), vec3(1.16)) * vec3(0.54, 0.58, 0.65);
        // Deep heavy water-logged wool tone (even deeper Beer-Lambert internal absorption)
        vec3 soakedCol  = pow(max(col, vec3(0.003)), vec3(1.28)) * vec3(0.37, 0.40, 0.46);

        vec3 wetTarget = mix(halfDryCol, soakedCol, soakingBand);
        col = mix(col, wetTarget, halfDryBand * 0.96);

        // Subtle muddy wash-water tint when dirty water pools before rinsing
        float dirtyWater = clamp(slurryAmt * wetAmt * (1.0 - foamAmt * 0.65), 0.0, 1.0);
        vec3 muddyWaterTint = vec3(0.11, 0.08, 0.052) * (uAmbientColor * uAmbientIntensity + uLightColor * uLightIntensity * 0.85);
        col = mix(col, muddyWaterTint, dirtyWater * 0.54);

        // Specular & Fresnel strictly separated by moisture zone:
        //   - Half-dry damp stays matte-satin (tiny soft cool sheen, NEVER washes out the dark damp tone!)
        //   - Soaking wet gleams with crisp liquid-film specular highlights & sky Fresnel!
        float ndothW = max(dot(N, H), 0.0);
        float ndotvW = max(dot(N, V), 0.0);
        float dampSatin = pow(ndothW, 18.0) * (0.35 + 0.65 * detailH) * halfDryBand * (1.0 - soakingBand * 0.5) * 0.07;
        float soakGlint = pow(ndothW, 56.0) * (0.45 + 0.55 * detailH) * soakingBand * 0.44;
        float soakFres  = pow(1.0 - ndotvW, 2.8) * topSurfaceMask * (halfDryBand * 0.05 + soakingBand * 0.24);
        col += uLightColor * uLightIntensity * (dampSatin + soakGlint);
        col += mix(uAmbientColor, vec3(0.78, 0.90, 1.0), 0.68) * soakFres;
      }

      // 3B. Organic Fiber-Seeping Earthy Soil (soaks into wool valleys & fades along fibers — ZERO cookie rim or black halo!)
      if (mudAmt > 0.004) {
        vec2 soilUv = worldGrid * 1.15;
        vec3 soilPhoto = texture2D(uSoilMap, soilUv).rgb;
        vec3 soilNrmSample = texture2D(uSoilNormalMap, soilUv).xyz * 2.0 - 1.0;
        float g1 = vNoise(worldGrid * 24.0);
        float g2 = vNoise(worldGrid * 68.0 + vec2(4.3, 9.1));
        float mudGrit = dot(soilPhoto, vec3(0.35, 0.45, 0.20));

        // Gentle dry-earth micro-cracks only in the deepest core of dense mud
        float dryFactor = clamp(1.0 - wetAmt * 1.45, 0.0, 1.0);
        float crack = mudCrackEdge(worldGrid * 7.2 + vec2(g1 * 0.45, g2 * 0.45)) * dryFactor * smoothstep(0.42, 0.85, mudAmt);

        float mL = texture2D(uWashMap, washUv - vec2(wt, 0.0)).r;
        float mR = texture2D(uWashMap, washUv + vec2(wt, 0.0)).r;
        float mD = texture2D(uWashMap, washUv - vec2(0.0, wt)).r;
        float mU = texture2D(uWashMap, washUv + vec2(0.0, wt)).r;

        // Blend soil micro-normal smoothly with the underlying wool fiber normal N so yarn texture stays visible!
        vec3 mudN = normalize(mix(N, vec3(
          vGeomNormal.x + (mL - mR) * 0.75 + soilNrmSample.x * 0.48 + crack * 0.22,
          1.0,
          vGeomNormal.z + (mU - mD) * 0.75 - soilNrmSample.y * 0.48 - crack * 0.22
        ), clamp(mudAmt * 0.72, 0.0, 0.72)));

        float mudDiff = clamp((dot(mudN, L) + 0.26) / 1.26, 0.0, 1.0);
        // Warm natural soil pigment integrated with wool crevices (darker in deep pile valleys, softer on tuft crowns!)
        vec3 dryMudBase = pow(max(soilPhoto, vec3(0.01)), vec3(1.10)) * vec3(0.92, 0.80, 0.66);
        dryMudBase *= (1.0 - crack * 0.42);
        vec3 wetMudBase = dryMudBase * vec3(0.36, 0.31, 0.26);
        vec3 mudAlbedo = mix(dryMudBase, wetMudBase, clamp(wetAmt * 1.35, 0.0, 1.0));
        vec3 mudLit = mudAlbedo * (uAmbientColor * uAmbientIntensity * 0.96 + uLightColor * uLightIntensity * mudDiff * 1.02);
        // Multiply-tint the underlying wool slightly so carpet pattern/tufts breathe naturally through the soil
        vec3 stainedWool = col * mix(vec3(0.56, 0.44, 0.32), vec3(0.30, 0.23, 0.17), clamp(mudAmt, 0.0, 1.0));
        mudLit = mix(stainedWool, mudLit, clamp(mudAmt * 0.78, 0.18, 0.82));

        float mudSpec = pow(max(dot(mudN, H), 0.0), 28.0) * wetAmt * (0.35 + 0.65 * mudGrit);
        mudLit += uLightColor * uLightIntensity * mudSpec * 0.24;

        // Fiber-wicking seepage mask: valleys trap dark earth first, raised tuft tips feather out along wool fibers!
        float valleyWick = mix(1.32, 0.56, detailH);
        float fiberEdge = (g1 * 0.6 + g2 * 0.4 - 0.5) * 0.28 * smoothstep(0.03, 0.38, mudAmt);
        float mudCover = smoothstep(0.04, 0.84, mudAmt * valleyWick + fiberEdge);
        col = mix(col, mudLit, clamp(mudCover * 0.90, 0.0, 0.90));
      }

      // 3C. Grounded Contact AO Shadow & Glossy Soapy Meniscus directly under the dedicated 3D Volumetric Foam Blanket!
      if (foamAmt > 0.006) {
        float fL = texture2D(uWashMap, washUv - vec2(wt * 2.2, 0.0)).g;
        float fR = texture2D(uWashMap, washUv + vec2(wt * 2.2, 0.0)).g;
        float fD = texture2D(uWashMap, washUv - vec2(0.0, wt * 2.2)).g;
        float fU = texture2D(uWashMap, washUv + vec2(0.0, wt * 2.2)).g;
        float edgeGrad = length(vec2(fR - fL, fU - fD));
        // Tight warm-dark ambient occlusion shadow right around the puffy scalloped perimeter of the 3D foam blanket!
        float contactAo = clamp(1.0 - smoothstep(0.02, 0.32, foamAmt) * 0.38 - edgeGrad * 0.65, 0.50, 1.0);
        col *= contactAo;
        // Subtle glossy wet soapy sheen kissing the carpet fibers right along the outer foam boundary
        float meniscus = smoothstep(0.015, 0.14, foamAmt) * (1.0 - smoothstep(0.16, 0.38, foamAmt));
        float mSpec = pow(max(dot(N, H), 0.0), 42.0) * meniscus;
        col += uLightColor * uLightIntensity * mSpec * 0.42;
      }
    }

    // Gentle Afternoon Courtyard Dappled Sunlight Breeze (warm sunbeams & soft swaying leaf shade across rug!)
    if (uInspectMode < 0.5) {
      vec2 breeze = vec2(sin(uTime * 0.42) * 0.14, cos(uTime * 0.31) * 0.11);
      float d1 = vNoise(vWorldPos.xz * 0.72 + breeze + vec2(1.4, 2.2));
      float d2 = vNoise(vWorldPos.xz * 1.45 - breeze * 0.7 + vec2(5.1, 0.8));
      float dapple = smoothstep(0.28, 0.78, d1 * 0.65 + d2 * 0.35);
      // Subtle warm sunlit patches (+5%) vs soft courtyard foliage shade (-12%), fades cleanly during UV inspect
      float dappleStr = 1.0 - uInspectMode * 2.0;
      col *= mix(1.0, mix(0.88, 1.05, dapple), 0.75 * dappleStr);
    }

    // =========================================================
    // DARK-ROOM UV FLUORESCENCE LAMP:
    // Whole studio dims to deep twilight indigo while the rug pattern remains subtly
    // legible underneath, and stubborn stains / dry dust specks / leftover suds glow crisply!
    // =========================================================
    if (uInspectMode > 0.004) {
      float lum = dot(baseColor, vec3(0.299, 0.587, 0.114));
      // Deep atmospheric UV indigo base preserving unmistakable rug motif & wool relief!
      vec3 uvBase = mix(vec3(lum), baseColor, 0.24) * vec3(0.14, 0.18, 0.44) * (0.42 + 0.82 * detailAo)
        + vec3(0.012, 0.016, 0.048);
      float scanPulse = 0.88 + 0.12 * sin(uTime * 4.5 + vWorldPos.x * 3.2 - vWorldPos.z * 3.2);

      float heavyDirt = clamp(mudAmt * 1.45 + stainAmt * 1.65 + grimeAmt * 1.60, 0.0, 1.0);
      float dustGrain = 0.42 + 0.58 * vNoise(vWorldPos.xz * 34.0);
      float dryDustGlow = smoothstep(0.18, 0.78, dustAmt) * dustGrain;
      float heavyDirtGlow = smoothstep(0.06, 0.48, heavyDirt);
      float foamGlow = smoothstep(0.025, 0.40, foamAmt);
      float wetGlow = smoothstep(0.12, 0.68, wetAmt) * (1.0 - clamp(heavyDirtGlow + foamGlow * 0.85, 0.0, 0.85));

      vec3 uvCol = uvBase;
      // 1. Damp / wet fibers -> luminous sapphire-blue sheen
      uvCol += vec3(0.12, 0.46, 0.96) * (0.76 + 0.24 * scanPulse) * wetGlow * 0.55;
      // 2. Dry airborne dust -> delicate speckled fluorescent gold (never drowns the whole rug flat yellow!)
      uvCol = mix(uvCol, vec3(0.98, 0.78, 0.22) * (0.82 + 0.22 * scanPulse), dryDustGlow * 0.46);
      // 3. Unrinsed soap foam -> real UV optical-brightener electric cyan!
      uvCol = mix(uvCol, vec3(0.16, 0.95, 1.0) * (0.88 + 0.24 * scanPulse), foamGlow * 0.92);
      // 4. Stubborn mud, coffee/wine rings & grime -> vivid fluorescent coral-orange!
      uvCol = mix(uvCol, vec3(1.0, 0.36, 0.12) * (0.94 + 0.26 * scanPulse), heavyDirtGlow * 0.95);

      col = mix(col, uvCol, uInspectMode);
    }

    // =========================================================
    // FRESHLY RESTORED SUNBEAM SWEEP: Silky morning light ribbon gliding diagonally across clean wool tufts!
    // =========================================================
    if (uSweepStrength > 0.002 && uInspectMode < 0.5) {
      float diag = vUv.x * 0.72 + (1.0 - vUv.y) * 0.28;
      float dist = abs(diag - uSweepProgress);
      // Broad soft morning-sun warmth + crisp slender specular silk crest
      float softBand = exp(-dist * dist * 42.0);
      float crispCore = exp(-dist * dist * 210.0);
      float tuftCrown = smoothstep(0.28, 0.92, detailH);
      vec3 sunWarm = vec3(1.0, 0.94, 0.80);
      vec3 pearlCrest = vec3(1.0, 0.99, 0.95);
      vec3 sweepLight = sunWarm * softBand * (0.14 + 0.14 * tuftCrown)
        + pearlCrest * crispCore * (0.16 + 0.24 * tuftCrown);
      col += sweepLight * uSweepStrength * topSurfaceMask;
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// =========================================================
// 5B. DEDICATED 3D SWEPT OVERLOCK / WHIPSTITCH BINDING COLLAR SHADER
//     - True 3D undercut cross-section (curls underneath into floor shadow!)
//     - Real Nano Banana photographed 3-ply twisted wool whipstitch maps
//     - Real 3D yarn-coil vertex micro-displacement along silhouette
//     - Per-millimeter color matching from rug's own border albedo
// =========================================================
export const BINDING_VERT = /* glsl */ `
  attribute float aProfileY;
  attribute vec3 aTangent;
  attribute vec2 aRugUv;

  uniform sampler2D uOverlockHeight;
  uniform float uThickness;
  uniform float uReliefMult;
  uniform float uPileLength;
  uniform float uStitchBump;

  varying vec2 vUv;
  varying vec2 vRugUv;
  varying vec3 vWorldPos;
  varying vec3 vGeomNormal;
  varying vec3 vTangent;
  varying float vProfileY;

  void main() {
    vUv = uv;
    vRugUv = aRugUv;
    vProfileY = aProfileY;

    // Track relief & pile length sliders smoothly in height while updating analytical profile normals via inverse-transpose!
    float effThick = uReliefMult * (0.86 + 0.14 * uPileLength);
    vec3 basePos = vec3(position.x, 0.0012 + aProfileY * uThickness * effThick, position.z);
    vec3 geomN = normalize(vec3(normal.x * effThick, normal.y, normal.z * effThick));

    // Real 3D yarn-coil silhouette micro-displacement on the visible outer belly & top shoulder
    float oh = texture2D(uOverlockHeight, uv).r;
    float bumpMask = smoothstep(0.03, 0.22, uv.y) * smoothstep(0.95, 0.78, uv.y);
    vec3 pos = basePos + geomN * ((oh - 0.44) * uStitchBump * bumpMask);
    pos.y = max(0.0012, pos.y);

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vGeomNormal = normalize(mat3(modelMatrix) * geomN);
    vTangent = normalize(mat3(modelMatrix) * aTangent);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const BINDING_FRAG = /* glsl */ `
  uniform sampler2D uAlbedo;
  uniform sampler2D uOverlockAlbedo;
  uniform sampler2D uOverlockHeight;
  uniform sampler2D uOverlockNormal;

  uniform float uMatType;
  uniform float uSheen;
  uniform float uSheenMult;
  uniform vec3 uSheenColor;
  uniform vec3 uBindingTint;
  uniform float uBindingTintAmt;
  uniform float uInspectMode;

  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform float uLightIntensity;
  uniform vec3 uAmbientColor;
  uniform float uAmbientIntensity;

  varying vec2 vUv;
  varying vec2 vRugUv;
  varying vec3 vWorldPos;
  varying vec3 vGeomNormal;
  varying vec3 vTangent;
  varying float vProfileY;

  void main() {
    vec3 L = normalize(uLightDir);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 H = normalize(L + V);

    // Sample the rug's authentic interior border color at this exact perimeter station (with optional soft yarn tint)
    vec3 borderColor = texture2D(uAlbedo, clamp(vRugUv, 0.012, 0.988)).rgb;
    if (uBindingTintAmt > 0.001) {
      borderColor = mix(borderColor, uBindingTint, uBindingTintAmt);
    }
    // Tightly twisted whipstitch yarn reads ~6% denser & warmer than flat cut-pile tips
    vec3 yarnBase = pow(max(borderColor, vec3(0.005)), vec3(1.05)) * 0.96;

    // Sample real Nano Banana 3-ply twisted merino wool overlock maps
    float yarnGrain = texture2D(uOverlockAlbedo, vUv).r;
    float stitchH   = texture2D(uOverlockHeight, vUv).r;
    vec3  stitchN   = texture2D(uOverlockNormal, vUv).rgb * 2.0 - 1.0;

    // Exact orthonormal TBN frame wrapped continuously around the 3D collar
    vec3 N0 = normalize(vGeomNormal);
    vec3 T  = normalize(vTangent - N0 * dot(vTangent, N0));
    vec3 B  = normalize(cross(N0, T));

    float normStr = uMatType < 0.5 ? 1.28 : (uMatType < 1.5 ? 0.62 : 0.96);
    vec3 N = normalize(T * (stitchN.x * normStr) + B * (stitchN.y * normStr) + N0);

    // Multi-bounce warm yarn scattering inside deep whipstitch valleys (never muddy gray!)
    float coilAo = mix(0.46, 1.08, stitchH);
    float fiberMix = mix(0.68, 1.06, yarnGrain);
    vec3 valleyTint = mix(pow(max(yarnBase, vec3(0.008)), vec3(0.76)), vec3(1.0), stitchH);
    vec3 yarnAlbedo = mix(yarnBase * coilAo, yarnBase * valleyTint * (0.58 + 0.42 * coilAo), 0.52) * fiberMix;

    // Real 3D Undercut Ground Occlusion + Directional Horizon Self-Shadowing!
    // Lower belly curls UNDERNEATH (N0.y < 0), naturally dropping into crisp grounded shadow even on sun-facing sides!
    float geomNdotL = dot(N0, L);
    float horizonShadow = smoothstep(-0.34, 0.24, geomNdotL);
    float undercutOcc = mix(0.22, 1.0, smoothstep(-0.62, 0.36, N0.y));
    float floorProximity = mix(0.40, 1.0, smoothstep(0.0, 0.24, vUv.y));
    float innerSeamCrease = mix(1.0, 0.66, smoothstep(0.76, 0.95, vUv.y));
    float totalOcc = undercutOcc * floorProximity * innerSeamCrease;

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float ndoth = clamp(dot(N, H), 0.0, 1.0);
    float upperShoulderMask = smoothstep(0.32, 0.78, vUv.y);
    float effSheen = uSheen * uSheenMult;

    vec3 col = vec3(0.0);

    if (uMatType < 0.5) {
      // Chunky hand-whipstitched merino wool collar (Cat / Bear / Retro)
      float wrapDiff = clamp((dot(N, L) + 0.30) / 1.30, 0.0, 1.0) * horizonShadow;
      float woolFuzz = pow(1.0 - ndotv, 2.5) * effSheen * (0.42 + 0.58 * stitchH) * upperShoulderMask * (0.35 + 0.65 * horizonShadow);
      vec3 direct = uLightColor * uLightIntensity * wrapDiff;
      vec3 ambient = uAmbientColor * uAmbientIntensity;
      // Subtle warm stone floor bounce light on the lower undercut curve
      vec3 floorBounce = vec3(0.95, 0.90, 0.82) * uAmbientIntensity * 0.16 * smoothstep(0.2, -0.7, N0.y) * smoothstep(0.0, 0.18, vUv.y);
      col = yarnAlbedo * (ambient * totalOcc + direct * mix(0.45, 1.0, totalOcc) + floorBounce);
      col += uSheenColor * woolFuzz * 0.17 * (0.45 + 0.55 * length(yarnBase)) * totalOcc;
    } else if (uMatType < 1.5) {
      // Sleek tailored silk-serged cord piping (Art Deco Velvet)
      float diff = clamp((dot(N, L) + 0.24) / 1.24, 0.0, 1.0) * horizonShadow;
      float silkSpec = pow(ndoth, 28.0) * (0.45 + 0.55 * stitchH) * horizonShadow * upperShoulderMask;
      float silkFresnel = pow(1.0 - ndotv, 2.0) * upperShoulderMask * effSheen;
      vec3 direct = uLightColor * uLightIntensity * diff;
      vec3 ambient = uAmbientColor * uAmbientIntensity * 0.92;
      col = yarnAlbedo * (ambient * totalOcc + direct * mix(0.45, 1.0, totalOcc));
      col += mix(yarnBase * 1.6, uSheenColor, 0.55) * silkFresnel * 0.28 * totalOcc;
      col += uLightColor * uLightIntensity * silkSpec * 0.24 * totalOcc;
    } else {
      // Slim traditional hand-overcast Persian wool selvedge
      float wrapDiff = clamp((dot(N, L) + 0.26) / 1.26, 0.0, 1.0) * horizonShadow;
      float woolSpec = pow(ndoth, 16.0) * 0.09 * stitchH * horizonShadow * upperShoulderMask;
      float woolRim = pow(1.0 - ndotv, 2.7) * effSheen * upperShoulderMask * 0.14;
      vec3 direct = uLightColor * uLightIntensity * wrapDiff;
      vec3 ambient = uAmbientColor * uAmbientIntensity;
      col = yarnAlbedo * (ambient * totalOcc + direct * mix(0.45, 1.0, totalOcc));
      col += (uSheenColor * woolRim + uLightColor * uLightIntensity * woolSpec) * totalOcc;
    }

    if (uInspectMode > 0.004) {
      float lumB = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 uvBorder = vec3(lumB) * vec3(0.16, 0.21, 0.48) + vec3(0.01, 0.015, 0.04);
      col = mix(col, uvBorder, uInspectMode);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
