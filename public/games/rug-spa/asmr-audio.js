// =========================================================
// COZY CLEAN HOUSE — Procedural Binaural ASMR Carpet Brushing Synthesizer
// Zero external audio assets: uses filtered Pink/Brown noise + resonant
// material profiles + stereo panning + velocity-reactive bristle grain.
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

// Tool acoustic modifiers:
const TOOL_PROFILES = {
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
  let initialized = false;
  let active = false;
  let lastMoveTime = 0;

  const saved = localStorage.getItem(SOUND_PREF_KEY);
  let enabled = saved !== 'off';

  function ensureContext() {
    if (!enabled) return false;
    if (!initialized) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();

      // Generate 3-second seamless stereo-friendly pink-tinted noise buffer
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

      // Primary fiber friction bandpass
      mainBandpass = ctx.createBiquadFilter();
      mainBandpass.type = 'bandpass';
      mainBandpass.frequency.value = 1000;
      mainBandpass.Q.value = 1.0;

      // Warm wool/velvet body lowpass
      bodyLowpass = ctx.createBiquadFilter();
      bodyLowpass.type = 'lowpass';
      bodyLowpass.frequency.value = 380;

      // Gentle high-pass to keep sub-bass mud out
      const subClean = ctx.createBiquadFilter();
      subClean.type = 'highpass';
      subClean.frequency.value = 110;

      mainGain = ctx.createGain();
      mainGain.gain.value = 0.0001;

      bodyGain = ctx.createGain();
      bodyGain.gain.value = 0.0001;

      // Subtle bristle-grain AM LFO for realistic brush/comb texture
      tickOsc = ctx.createOscillator();
      tickOsc.type = 'triangle';
      tickOsc.frequency.value = 26;
      tickDepth = ctx.createGain();
      tickDepth.gain.value = 0.0;
      tickOsc.connect(tickDepth);
      tickDepth.connect(mainGain.gain);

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
        panner.connect(masterGain);
      } else {
        mainGain.connect(masterGain);
        bodyGain.connect(masterGain);
      }
      masterGain.connect(ctx.destination);

      noiseSrc.start();
      tickOsc.start();
      initialized = true;
    }

    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return Boolean(ctx);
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
   * Drive continuous brushing ASMR from real-time brush speed, tool, carpet material, and stereo X (-1..+1).
   */
  function updateStroke({ speed = 0, matType = 0, toolKey = 'brush', panX = 0 }) {
    if (!enabled || !ensureContext()) return;
    const now = ctx.currentTime;
    lastMoveTime = performance.now();
    active = true;

    const mp = MAT_PROFILES[matType] || MAT_PROFILES[0];
    const tp = TOOL_PROFILES[toolKey] || TOOL_PROFILES.brush;

    // Normalize world speed (units/sec) into smooth 0..1 intensity curve
    const vNorm = Math.min(1.0, Math.pow(Math.max(0, speed) / 5.5, 0.72));

    const targetFreq = (mp.baseFreq + mp.speedFreq * vNorm) * tp.freqMult;
    mainBandpass.frequency.setTargetAtTime(Math.max(260, Math.min(4800, targetFreq)), now, 0.035);
    mainBandpass.Q.setTargetAtTime(mp.q, now, 0.05);
    bodyLowpass.frequency.setTargetAtTime(mp.bodyFreq * (0.85 + 0.45 * vNorm), now, 0.04);

    const gMain = vNorm * mp.brightGain * tp.gainMult * 0.58;
    const gBody = vNorm * mp.bodyGain * tp.gainMult * 0.52;
    mainGain.gain.setTargetAtTime(Math.max(0.0001, gMain), now, 0.028);
    bodyGain.gain.setTargetAtTime(Math.max(0.0001, gBody), now, 0.035);

    // Modulate bristle-tick micro grain with stroke velocity
    tickOsc.frequency.setTargetAtTime(tp.tickFreq * (0.65 + 1.15 * vNorm), now, 0.04);
    tickDepth.gain.setTargetAtTime(gMain * tp.bristleTick * 0.35, now, 0.04);

    if (panner) {
      panner.pan.setTargetAtTime(Math.max(-0.68, Math.min(0.68, panX * 0.65)), now, 0.04);
    }
  }

  function stopStroke() {
    if (!ctx || !mainGain) return;
    active = false;
    const now = ctx.currentTime;
    mainGain.gain.setTargetAtTime(0.0001, now, 0.055);
    bodyGain.gain.setTargetAtTime(0.0001, now, 0.065);
    tickDepth.gain.setTargetAtTime(0.0, now, 0.04);
  }

  /**
   * Call gently from requestAnimationFrame so pausing the hand mid-drag fades out cleanly!
   */
  function tickIdle() {
    if (!active) return;
    if (performance.now() - lastMoveTime > 75) {
      stopStroke();
    }
  }

  /**
   * Lush binaural sweep sound for "一键顺毛" or playful soft ruffle for "揉乱毛流".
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

  return {
    ensureContext,
    setEnabled,
    isEnabled,
    updateStroke,
    stopStroke,
    tickIdle,
    playSweepSfx
  };
}
