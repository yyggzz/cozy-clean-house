// =========================================================
// COZY CLEAN HOUSE — Procedural Binaural ASMR Spa Audio Synthesizer
// Supports BOTH Step 2 (Nap Brushing) & Step 3 (Foam Spray, Rotary Scrubber,
// Squeegee Water Push, High-Pressure Rinse, Warm Dryer & 100% Clean Chime).
// =========================================================

const SOUND_PREF_KEY = 'cozy_clean_asmr_sound';

// Acoustic coloration per carpet pipeline:
// 0 = Tufted Wool (warm dense plush friction)
// 1 = Silk Velvet (silky airy whisper)
// 2 = Persian Weave (crisp dry woven knot rustle)
const MAT_PROFILES = [
  { baseFreq: 860,  speedFreq: 520, q: 0.95, bodyFreq: 340, bodyGain: 0.34, brightGain: 0.45 },
  { baseFreq: 1480, speedFreq: 780, q: 1.15, bodyFreq: 460, bodyGain: 0.22, brightGain: 0.62 },
  { baseFreq: 1920, speedFreq: 900, q: 1.35, bodyFreq: 520, bodyGain: 0.20, brightGain: 0.56 }
];

// Step 2 groom tool acoustic modifiers:
const GROOM_TOOL_PROFILES = {
  palm:  { freqMult: 0.72, gainMult: 0.78, bristleTick: 0.08, tickFreq: 12 },
  brush: { freqMult: 1.05, gainMult: 1.00, bristleTick: 0.24, tickFreq: 28 },
  comb:  { freqMult: 1.32, gainMult: 0.96, bristleTick: 0.44, tickFreq: 48 }
};

export function createAsmrAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let panner = null;
  let mainBandpass = null;
  let bodyLowpass = null;
  let mainGain = null;
  let bodyGain = null;
  let tickOsc = null;
  let tickDepth = null;
  let motorOsc = null;
  let motorGain = null;
  let initialized = false;
  let active = false;
  let lastMoveTime = 0;

  let saved = null;
  try { saved = localStorage.getItem(SOUND_PREF_KEY); } catch (_) {}
  let enabled = saved !== 'off';

  function ensureContext() {
    if (!enabled) return false;
    if (!initialized) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();

      // Generate 3-second seamless pink-tinted noise buffer
      const sampleRate = ctx.sampleRate;
      const len = sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, len, sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        data[i] = Math.max(-1, Math.min(1, pink));
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      mainBandpass = ctx.createBiquadFilter();
      mainBandpass.type = 'bandpass';
      mainBandpass.frequency.value = 1000;
      mainBandpass.Q.value = 1.0;

      bodyLowpass = ctx.createBiquadFilter();
      bodyLowpass.type = 'lowpass';
      bodyLowpass.frequency.value = 380;

      const subClean = ctx.createBiquadFilter();
      subClean.type = 'highpass';
      subClean.frequency.value = 95;

      mainGain = ctx.createGain();
      mainGain.gain.value = 0.0001;

      bodyGain = ctx.createGain();
      bodyGain.gain.value = 0.0001;

      // Bristle / bubble micro-grain AM LFO
      tickOsc = ctx.createOscillator();
      tickOsc.type = 'triangle';
      tickOsc.frequency.value = 26;
      tickDepth = ctx.createGain();
      tickDepth.gain.value = 0.0;
      tickOsc.connect(tickDepth);
      tickDepth.connect(mainGain.gain);

      // Soft rotary scrubber & warm air-dryer hum oscillator
      motorOsc = ctx.createOscillator();
      motorOsc.type = 'sine';
      motorOsc.frequency.value = 72;
      motorGain = ctx.createGain();
      motorGain.gain.value = 0.0001;
      motorOsc.connect(motorGain);

      panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      masterGain = ctx.createGain();
      masterGain.gain.value = enabled ? 0.52 : 0.0;

      noiseSrc.connect(subClean);
      subClean.connect(mainBandpass);
      subClean.connect(bodyLowpass);
      mainBandpass.connect(mainGain);
      bodyLowpass.connect(bodyGain);

      if (panner) {
        mainGain.connect(panner);
        bodyGain.connect(panner);
        motorGain.connect(panner);
        panner.connect(masterGain);
      } else {
        mainGain.connect(masterGain);
        bodyGain.connect(masterGain);
        motorGain.connect(masterGain);
      }
      masterGain.connect(ctx.destination);

      noiseSrc.start();
      tickOsc.start();
      motorOsc.start();
      initialized = true;
    }

    // Resume both standard 'suspended' and iOS Safari 'interrupted' states
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx.resume().catch(() => {});
    }
    return Boolean(ctx);
  }

  // Silence and suspend audio graph when tab is backgrounded / screen locked on mobile
  if (typeof document !== 'undefined') {
    const suspendForBackground = () => {
      stopStroke();
      if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) suspendForBackground();
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', suspendForBackground);
    }
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    try { localStorage.setItem(SOUND_PREF_KEY, enabled ? 'on' : 'off'); } catch (_) {}
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(enabled ? 0.52 : 0.0, ctx.currentTime, 0.04);
    }
    if (!enabled) stopStroke();
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  /**
   * Step 2: Drive continuous nap-brushing ASMR.
   */
  function updateStroke({ speed = 0, matType = 0, toolKey = 'brush', panX = 0 }) {
    if (!enabled || !ensureContext()) return;
    const now = ctx.currentTime;
    lastMoveTime = performance.now();
    active = true;

    const mp = MAT_PROFILES[matType] || MAT_PROFILES[0];
    const tp = GROOM_TOOL_PROFILES[toolKey] || GROOM_TOOL_PROFILES.brush;

    const vNorm = Math.min(1.0, Math.pow(Math.max(0, speed) / 5.5, 0.72));

    const targetFreq = (mp.baseFreq + mp.speedFreq * vNorm) * tp.freqMult;
    mainBandpass.frequency.setTargetAtTime(Math.max(260, Math.min(4800, targetFreq)), now, 0.035);
    mainBandpass.Q.setTargetAtTime(mp.q, now, 0.05);
    bodyLowpass.frequency.setTargetAtTime(mp.bodyFreq * (0.85 + 0.45 * vNorm), now, 0.04);

    const gMain = vNorm * mp.brightGain * tp.gainMult * 0.58;
    const gBody = vNorm * mp.bodyGain * tp.gainMult * 0.52;
    mainGain.gain.setTargetAtTime(Math.max(0.0001, gMain), now, 0.028);
    bodyGain.gain.setTargetAtTime(Math.max(0.0001, gBody), now, 0.035);
    motorGain.gain.setTargetAtTime(0.0001, now, 0.04);

    tickOsc.frequency.setTargetAtTime(tp.tickFreq * (0.65 + 1.15 * vNorm), now, 0.04);
    tickDepth.gain.setTargetAtTime(gMain * tp.bristleTick * 0.35, now, 0.04);

    if (panner) {
      panner.pan.setTargetAtTime(Math.max(-0.68, Math.min(0.68, panX * 0.65)), now, 0.04);
    }
  }

  /**
   * Step 3: Drive continuous wash-spa ASMR (foam hiss, wet rotary scrub, squeegee glush,
   * high-pressure fan rinse, or cozy warm blow-dryer whoosh!).
   */
  function updateWashTool({ toolKey = 'foam', speed = 0, intensity = 0.5, panX = 0, wetLoad = 0 }) {
    if (!enabled || !ensureContext()) return;
    const now = ctx.currentTime;
    lastMoveTime = performance.now();
    active = true;

    const vNorm = Math.min(1.0, Math.pow(Math.max(0, speed) / 5.0, 0.65));

    if (toolKey === 'vacuum') {
      // Authentic dry cordless vacuum: crisp dry airflow when dry; subtly muffled damp suction when pulling wet foam!
      const w = Math.max(0, Math.min(1, wetLoad));
      mainBandpass.frequency.setTargetAtTime(1680 + vNorm * 320 - w * 680, now, 0.04);
      mainBandpass.Q.setTargetAtTime(0.42 + w * 0.58, now, 0.05);
      bodyLowpass.frequency.setTargetAtTime(260 + vNorm * 55 + w * 85, now, 0.04);
      mainGain.gain.setTargetAtTime(0.11 + vNorm * 0.04 + w * 0.04, now, 0.04);
      bodyGain.gain.setTargetAtTime(0.18 + w * 0.06, now, 0.04);
      motorOsc.frequency.setTargetAtTime(184 + vNorm * 14 - w * 26, now, 0.04);
      motorGain.gain.setTargetAtTime(0.048 + w * 0.014, now, 0.04);
      tickOsc.frequency.setTargetAtTime(26 + vNorm * 12, now, 0.04);
      tickDepth.gain.setTargetAtTime(w * 0.032, now, 0.04);
    } else if (toolKey === 'foam') {
      // Pressurized bubbly soap spray hiss + delicate fizzy crackle
      mainBandpass.frequency.setTargetAtTime(2550 + vNorm * 620, now, 0.03);
      mainBandpass.Q.setTargetAtTime(0.75, now, 0.04);
      bodyLowpass.frequency.setTargetAtTime(620, now, 0.04);
      mainGain.gain.setTargetAtTime(0.24 + vNorm * 0.12, now, 0.03);
      bodyGain.gain.setTargetAtTime(0.09, now, 0.04);
      motorGain.gain.setTargetAtTime(0.0001, now, 0.04);
      tickOsc.frequency.setTargetAtTime(52 + vNorm * 24, now, 0.04);
      tickDepth.gain.setTargetAtTime(0.045, now, 0.04);
    } else if (toolKey === 'scrub') {
      // Wet soapy rotary brush slosh + gentle cozy 74Hz motor purr
      mainBandpass.frequency.setTargetAtTime(760 + vNorm * 420 + intensity * 260, now, 0.03);
      mainBandpass.Q.setTargetAtTime(1.15, now, 0.04);
      bodyLowpass.frequency.setTargetAtTime(340 + vNorm * 140, now, 0.04);
      mainGain.gain.setTargetAtTime(0.22 + vNorm * 0.16, now, 0.03);
      bodyGain.gain.setTargetAtTime(0.22 + vNorm * 0.10, now, 0.03);
      motorOsc.frequency.setTargetAtTime(68 + vNorm * 14, now, 0.04);
      motorGain.gain.setTargetAtTime(0.055, now, 0.04);
      tickOsc.frequency.setTargetAtTime(19 + vNorm * 12, now, 0.04);
      tickDepth.gain.setTargetAtTime(0.075, now, 0.04);
    } else if (toolKey === 'squeegee') {
      // Iconic satisfying wet rubber squeegee water-wave push ("shhh-glushh")!
      const waveBoost = Math.min(1.0, intensity * 2.5);
      mainBandpass.frequency.setTargetAtTime(580 + vNorm * 580 + waveBoost * 420, now, 0.03);
      mainBandpass.Q.setTargetAtTime(1.45, now, 0.04);
      bodyLowpass.frequency.setTargetAtTime(420 + waveBoost * 240, now, 0.03);
      mainGain.gain.setTargetAtTime(Math.max(0.0001, vNorm * (0.24 + waveBoost * 0.22)), now, 0.025);
      bodyGain.gain.setTargetAtTime(Math.max(0.0001, vNorm * (0.20 + waveBoost * 0.18)), now, 0.03);
      motorGain.gain.setTargetAtTime(0.0001, now, 0.04);
      tickOsc.frequency.setTargetAtTime(14 + waveBoost * 16, now, 0.04);
      tickDepth.gain.setTargetAtTime(vNorm * waveBoost * 0.06, now, 0.04);
    } else if (toolKey === 'rinse') {
      // Crisp bright high-pressure water fan spray!
      mainBandpass.frequency.setTargetAtTime(3100 + vNorm * 750, now, 0.025);
      mainBandpass.Q.setTargetAtTime(0.62, now, 0.04);
      bodyLowpass.frequency.setTargetAtTime(860, now, 0.04);
      mainGain.gain.setTargetAtTime(0.30 + vNorm * 0.12, now, 0.025);
      bodyGain.gain.setTargetAtTime(0.14, now, 0.03);
      motorGain.gain.setTargetAtTime(0.0001, now, 0.04);
      tickOsc.frequency.setTargetAtTime(64, now, 0.04);
      tickDepth.gain.setTargetAtTime(0.032, now, 0.04);
    } else if (toolKey === 'dryer') {
      // Cozy warm spa blow-dryer rushing airflow!
      mainBandpass.frequency.setTargetAtTime(640 + vNorm * 220, now, 0.04);
      mainBandpass.Q.setTargetAtTime(0.85, now, 0.05);
      bodyLowpass.frequency.setTargetAtTime(460, now, 0.04);
      mainGain.gain.setTargetAtTime(0.18 + vNorm * 0.06, now, 0.04);
      bodyGain.gain.setTargetAtTime(0.28, now, 0.04);
      motorOsc.frequency.setTargetAtTime(148 + vNorm * 10, now, 0.05);
      motorGain.gain.setTargetAtTime(0.024, now, 0.05);
      tickDepth.gain.setTargetAtTime(0.0, now, 0.04);
    }

    if (panner) {
      panner.pan.setTargetAtTime(Math.max(-0.68, Math.min(0.68, panX * 0.65)), now, 0.04);
    }
  }

  /**
   * Authentic DRY solid-debris vacuum tube rattles ("tik-clack-krrk!") using
   * ultra-short band-passed white-noise percussive impulses (ZERO watery sine bloops!).
   */
  let lastTickMs = 0;
  let debrisComboStep = 0;
  let impulseBuf = null;
  function getDryImpulseBuffer() {
    if (impulseBuf || !ctx) return impulseBuf;
    const len = Math.floor(ctx.sampleRate * 0.08);
    impulseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = impulseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    return impulseBuf;
  }

  function playDebrisTick(kind = 'crumb', panX = 0) {
    if (!enabled || !ensureContext()) return;
    const nowMs = performance.now();
    if (nowMs - lastTickMs < 20) return;
    if (nowMs - lastTickMs > 850) {
      debrisComboStep = 0;
    } else {
      debrisComboStep = Math.min(10, debrisComboStep + 1);
    }
    lastTickMs = nowMs;

    const buf = getDryImpulseBuffer();
    if (!buf) return;
    const now = ctx.currentTime;

    // Gentle pentatonic combo pitch multiplier (feels crisp and subtly rewarding like popping bubble wrap!)
    const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const semi = PENTATONIC[Math.min(PENTATONIC.length - 1, debrisComboStep)];
    const pitchMult = Math.pow(2, (semi * 0.42) / 12);

    // Clods tumble & knock 2-3 times up the plastic tube; leaves crinkle dryly; crumbs tick sharply!
    const hits = kind === 'clod' ? 3 : (kind === 'leaf' ? 2 : 1);
    for (let h = 0; h < hits; h++) {
      const delay = h * (kind === 'clod' ? 0.020 : 0.014) + Math.random() * 0.005;
      const t = now + delay;
      const dur =
        kind === 'crumb' ? 0.009 :
        kind === 'clod'  ? 0.015 :
        kind === 'leaf'  ? 0.026 :
                           0.018;

      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      if (kind === 'crumb') {
        bp.frequency.value = Math.min(8200, (3600 + Math.random() * 2000) * pitchMult);
        bp.Q.value = 2.6;
      } else if (kind === 'clod') {
        bp.frequency.value = Math.min(5400, (1300 + Math.random() * 800) * (1.0 + h * 0.24) * pitchMult);
        bp.Q.value = 3.2;
      } else if (kind === 'leaf') {
        bp.frequency.value = Math.min(6800, (2800 + Math.random() * 1500) * pitchMult);
        bp.Q.value = 1.1;
      } else {
        bp.frequency.value = Math.min(3400, (1100 + Math.random() * 450) * pitchMult);
        bp.Q.value = 0.8;
      }

      const g = ctx.createGain();
      const baseVol =
        kind === 'clod'  ? 0.42 :
        kind === 'crumb' ? 0.36 :
        kind === 'leaf'  ? 0.24 :
                           0.14;
      const decayMult = Math.pow(0.68, h);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(baseVol * decayMult, t + 0.0012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(bp);
      bp.connect(g);
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-0.68, Math.min(0.68, panX * 0.65));
        g.connect(p);
        p.connect(masterGain);
      } else {
        g.connect(masterGain);
      }
      src.start(t, Math.random() * 0.02, dur + 0.004);
    }

    // Subtle soft marimba harmonic pop on combo >= 2 (restrained & cozy, never arcade-y)
    if (debrisComboStep >= 2) {
      const popFreq = 440 * Math.pow(2, (semi - 3) / 12);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(popFreq, now);
      osc.frequency.exponentialRampToValueAtTime(popFreq * 1.06, now + 0.045);
      const pg = ctx.createGain();
      const popVol = Math.min(0.048, 0.018 + debrisComboStep * 0.003);
      pg.gain.setValueAtTime(0.0001, now);
      pg.gain.linearRampToValueAtTime(popVol, now + 0.006);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      osc.connect(pg);
      pg.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.105);
    }
  }

  function stopStroke() {
    if (!ctx || !mainGain) return;
    active = false;
    const now = ctx.currentTime;
    mainGain.gain.setTargetAtTime(0.0001, now, 0.055);
    bodyGain.gain.setTargetAtTime(0.0001, now, 0.065);
    motorGain.gain.setTargetAtTime(0.0001, now, 0.05);
    tickDepth.gain.setTargetAtTime(0.0, now, 0.04);
  }

  function tickIdle() {
    if (!active) return;
    if (performance.now() - lastMoveTime > 95) {
      stopStroke();
    }
  }

  /**
   * Lush binaural sweep sound for upward/downward comb pass or scruffle.
   */
  function playSweepSfx(kind = 'smooth-up', matType = 0) {
    if (!enabled || !ensureContext()) return;
    const now = ctx.currentTime;
    const mp = MAT_PROFILES[matType] || MAT_PROFILES[0];
    const isSmooth = kind === 'smooth' || kind === 'smooth-up' || kind === 'smooth-down';
    const isDown = kind === 'smooth-down';
    const dur = isSmooth ? 0.72 : 0.36;

    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = last * 0.72 + w * 0.28;
      ch[i] = last;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = isSmooth ? 1.05 : 0.8;
    const startF = isSmooth
      ? (isDown ? mp.baseFreq * 1.32 : mp.baseFreq * 0.74)
      : mp.baseFreq * 1.25;
    const endF = isSmooth
      ? (isDown ? mp.baseFreq * 0.68 : mp.baseFreq * 1.48)
      : mp.baseFreq * 0.65;
    filter.frequency.setValueAtTime(startF, now);
    filter.frequency.exponentialRampToValueAtTime(endF, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(isSmooth ? 0.25 : 0.20, now + dur * 0.24);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(env);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      const pan0 = isSmooth ? (isDown ? 0.42 : -0.42) : 0.25;
      p.pan.setValueAtTime(pan0, now);
      p.pan.linearRampToValueAtTime(-pan0, now + dur);
      env.connect(p);
      p.connect(masterGain);
    } else {
      env.connect(masterGain);
    }
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /**
   * Restrained, cozy ascending chime for each cleaning layer milestone:
   *   0 = debris cleared, 1 = stubborn dirt cleared, 2 = foam rinsed, 3 = fully dried!
   */
  function playMilestoneChime(stageIndex = 0) {
    if (!enabled || !ensureContext()) return;
    if (stageIndex >= 3) {
      playCleanChime();
      return;
    }
    const now = ctx.currentTime;
    const chords = [
      [523.25, 659.25],           // C5 -> E5 (debris cleared)
      [587.33, 783.99],           // D5 -> G5 (dirt dissolved)
      [659.25, 880.00, 1046.50]   // E5 -> A5 -> C6 (foam crystal clear)
    ];
    const notes = chords[Math.max(0, Math.min(chords.length - 1, stageIndex))];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.072;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const tri = ctx.createOscillator();
      tri.type = 'triangle';
      tri.frequency.setValueAtTime(freq * 2.0, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.095, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      const gTri = ctx.createGain();
      gTri.gain.setValueAtTime(0.0001, t);
      gTri.gain.linearRampToValueAtTime(0.022, t + 0.01);
      gTri.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g);
      tri.connect(gTri);
      g.connect(masterGain);
      gTri.connect(masterGain);
      osc.start(t);
      tri.start(t);
      osc.stop(t + 0.46);
      tri.stop(t + 0.28);
    });
  }

  /**
   * Gentle cozy kalimba/chime arpeggio when a carpet reaches sparkling 100% clean!
   */
  function playCleanChime() {
    if (!enabled || !ensureContext()) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  return {
    ensureContext,
    setEnabled,
    isEnabled,
    updateStroke,
    updateWashTool,
    playDebrisTick,
    stopStroke,
    tickIdle,
    playSweepSfx,
    playMilestoneChime,
    playCleanChime
  };
}
