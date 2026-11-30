// Every sound in CINDERREACH is synthesised here with WebAudio: no audio files and nothing borrowed.
// Mining is a low thump of stone, placing a short wooden click, quartz a rising three-note chime,
// the Tide a deep rumble, and the Hearth a warm chord. The context starts on the first click.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  let ambient = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.17;
    master.connect(ctx.destination);
    return ctx;
  }

  function noise() {
    if (!ctx) return null;
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    return source;
  }

  function tone(freq, duration, { type = 'sine', volume = 0.5, slide = 0, delay = 0 } = {}) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function burst(duration, { frequency = 900, volume = 0.4, delay = 0 } = {}) {
    if (!ensure()) return;
    const source = noise();
    if (!source) return;
    const t0 = ctx.currentTime + delay;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(t0);
    source.stop(t0 + duration + 0.02);
  }

  /**
   * The isle's own quiet: three low sines through a slow-breathing filter, so silence never feels like
   * the game has stopped. It runs while a run is live and fades out on pause and on either ending.
   */
  function startAmbient() {
    if (!ensure() || ambient) return;
    const t0 = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.13, t0 + 2.4);
    gain.connect(master);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300;
    filter.Q.value = 0.6;
    filter.connect(gain);
    const oscs = [55, 82.5, 110].map((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (i - 1) * 6;
      const level = ctx.createGain();
      level.gain.value = [0.55, 0.26, 0.14][i];
      osc.connect(level).connect(filter);
      osc.start(t0);
      return osc;
    });
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start(t0);
    ambient = { gain, filter, oscs, lfo, lfoGain };
  }

  function stopAmbient() {
    if (!ambient || !ctx) return;
    const t = ctx.currentTime;
    const a = ambient;
    ambient = null;
    a.gain.gain.cancelScheduledValues(t);
    a.gain.gain.setValueAtTime(Math.max(0.0001, a.gain.gain.value), t);
    a.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    const stopAt = t + 0.7;
    a.oscs.forEach((osc) => osc.stop(stopAt));
    a.lfo.stop(stopAt);
  }

  const api = {
    unlock() {
      ensure();
    },
    setMuted(value) {
      muted = Boolean(value);
      if (ctx && master) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(muted ? 0 : 0.17, ctx.currentTime, 0.02);
      }
      return muted;
    },
    isMuted() {
      return muted;
    },
    startAmbient,
    stopAmbient,
    click() {
      tone(520, 0.06, { type: 'square', volume: 0.12, slide: 680 });
    },
    jump() {
      tone(190, 0.12, { type: 'triangle', volume: 0.16, slide: 330 });
    },
    land(force = 6) {
      burst(0.09, { frequency: 260, volume: Math.min(0.3, force / 40) });
    },
    /** A boot on the isle: the block underfoot changes the pitch of the scuff. */
    step(block = 1) {
      const freq = block === 1 ? 300 : block === 2 ? 640 : block === 3 ? 980 : block === 4 ? 1500 : 520;
      burst(0.055, { frequency: freq, volume: 0.11 });
      tone(block === 1 ? 96 : 132, 0.05, { type: 'triangle', volume: 0.05, slide: 70 });
    },
    /** The hush of a held glide: air moving past, no thump. */
    glide() {
      burst(0.4, { frequency: 1400, volume: 0.07 });
    },
    /** The Tide's warning: one note when it nears, two urgent ones when the isle is failing. */
    danger(level = 1) {
      tone(440, 0.22, { type: 'triangle', volume: 0.12, slide: 392 });
      if (level > 1) tone(587, 0.28, { type: 'triangle', volume: 0.12, slide: 523, delay: 0.18 });
    },
    mine(block = 2) {
      const base = block === 1 ? 120 : block === 3 ? 210 : 150;
      tone(base, 0.11, { type: 'triangle', volume: 0.32, slide: base * 0.55 });
      burst(0.08, { frequency: 520 + block * 90, volume: 0.24 });
    },
    place() {
      tone(240, 0.055, { type: 'square', volume: 0.16, slide: 180 });
      burst(0.05, { frequency: 900, volume: 0.14 });
    },
    pickup() {
      tone(660, 0.16, { type: 'sine', volume: 0.26 });
      tone(880, 0.2, { type: 'sine', volume: 0.23, delay: 0.09 });
      tone(1320, 0.3, { type: 'sine', volume: 0.18, delay: 0.18 });
    },
    decay() {
      tone(52, 0.55, { type: 'sine', volume: 0.32, slide: 34 });
      burst(0.5, { frequency: 150, volume: 0.24 });
    },
    deny() {
      tone(120, 0.12, { type: 'square', volume: 0.12, slide: 90 });
    },
    /** The forge: a struck anvil, then a warm ring as the new block settles. */
    forge() {
      burst(0.12, { frequency: 2400, volume: 0.2 });
      tone(392, 0.3, { type: 'triangle', volume: 0.2, slide: 523 });
      tone(784, 0.5, { type: 'sine', volume: 0.12, delay: 0.06 });
    },
    kindle() {
      [262, 330, 392, 524].forEach((f, i) => tone(f, 0.9, { type: 'triangle', volume: 0.14, delay: i * 0.08 }));
    },
    /** Something is under the isle: a low, patient growl with no melody to it. */
    wraithStalk() {
      tone(58, 0.9, { type: 'sine', volume: 0.16, slide: 44 });
      burst(0.7, { frequency: 220, volume: 0.07 });
    },
    /** The telegraph: a rising, torn hiss that says exactly where the Deep will break through. */
    wraithRise() {
      tone(96, 0.7, { type: 'sawtooth', volume: 0.11, slide: 196 });
      tone(148, 0.7, { type: 'triangle', volume: 0.08, slide: 294, delay: 0.04 });
      burst(0.5, { frequency: 700, volume: 0.08 });
    },
    wraithStrike() {
      burst(0.28, { frequency: 1500, volume: 0.16 });
      tone(180, 0.22, { type: 'sawtooth', volume: 0.1, slide: 90 });
    },
    wraithHit() {
      tone(64, 0.4, { type: 'square', volume: 0.24, slide: 38 });
      burst(0.35, { frequency: 320, volume: 0.22 });
    },
    /** A ward turning a wraith back: cold, clean, and a little triumphant. */
    wraithRepelled() {
      [392, 523, 784].forEach((f, i) => tone(f, 0.35, { type: 'sine', volume: 0.14, delay: i * 0.07 }));
    },
    win() {
      [330, 415, 494, 659, 830].forEach((f, i) => tone(f, 1.1, { type: 'triangle', volume: 0.2, delay: i * 0.13 }));
      burst(0.8, { frequency: 1800, volume: 0.12 });
    },
    lose() {
      tone(220, 0.8, { type: 'sawtooth', volume: 0.16, slide: 55 });
      burst(0.7, { frequency: 120, volume: 0.24 });
    },
    start() {
      [196, 262, 330].forEach((f, i) => tone(f, 0.7, { type: 'triangle', volume: 0.14, delay: i * 0.07 }));
    },
  };

  return api;
}
