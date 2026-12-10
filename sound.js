// All sound runs on one AudioContext, unlocked by the first tap.
// Recorded: the two pieces of music, a purr, a clock. Made here: the soft
// taps (the game's one word), paper, the bell, wind and footsteps.
const FILES = { purr: 'assets/sound/purr.m4a', clock: 'assets/sound/clockTick.m4a' };
const MUSIC = { bach: 'assets/sound/bach-prelude.m4a', swan: 'assets/sound/the-swan.m4a' };

export class Sound {
  constructor() {
    this.buffers = {};
    this.tracks = {};
    this.loops = {};
    this.want = null;
  }

  async unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    this.ctx = new C();
    this.out = this.ctx.createGain();
    this.out.gain.value = 0.9;
    this.out.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain();
    this.musicBus.connect(this.out);
    const load = async (url) => this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    this.musicLoad = Object.fromEntries(Object.entries(MUSIC).map(([k, u]) => [k, load(u).catch(() => null)]));
    await Promise.all(Object.entries(FILES).map(async ([k, u]) => { try { this.buffers[k] = await load(u); } catch {} }));
    if (this.want) this.music(this.want);
  }

  get t() { return this.ctx?.currentTime ?? 0; }

  // Crossfade to a piece (or to silence with null); it loops until changed.
  async music(name, level = 0.45) {
    this.want = name;
    if (!this.ctx || this.current === name) return;
    const old = this.tracks[this.current];
    this.current = name;
    if (old) {
      old.g.gain.setTargetAtTime(0, this.t, 1.4);
      old.src.stop(this.t + 7);
      delete this.tracks[old.name];
    }
    if (!name) return;
    const buffer = await this.musicLoad[name];
    if (!buffer || this.current !== name) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    g.gain.value = 0;
    src.connect(g).connect(this.musicBus);
    src.start();
    g.gain.setTargetAtTime(level, this.t, 2);
    this.tracks[name] = { name, src, g };
  }

  duck(on) { if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.25 : 1, this.t, 0.5); }

  play(name, gain = 0.7, rate = 1) {
    const b = this.buffers[name];
    if (!this.ctx || !b) return null;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = b;
    src.playbackRate.value = rate;
    g.gain.value = gain;
    src.connect(g).connect(this.out);
    src.start();
    return src;
  }

  loop(name, on, gain = 0.5) {
    if (!this.ctx) return;
    const cur = this.loops[name];
    if (on && !cur && this.buffers[name]) {
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = this.buffers[name];
      src.loop = true;
      g.gain.value = 0;
      g.gain.setTargetAtTime(gain, this.t, 0.4);
      src.connect(g).connect(this.out);
      src.start();
      this.loops[name] = { src, g };
    } else if (!on && cur) {
      cur.g.gain.setTargetAtTime(0, this.t, 0.3);
      cur.src.stop(this.t + 1.5);
      delete this.loops[name];
    }
  }

  noise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds), b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // One soft tap: a paw pad on wood or a fingertip on skin. `high` is the
  // answer, a little lighter and brighter.
  tap(high = false, gain = 0.55) {
    if (!this.ctx) return;
    const t0 = this.t;
    const o = this.ctx.createOscillator(), og = this.ctx.createGain();
    o.frequency.setValueAtTime(high ? 330 : 210, t0);
    o.frequency.exponentialRampToValueAtTime(high ? 190 : 120, t0 + 0.09);
    og.gain.setValueAtTime(0, t0);
    og.gain.linearRampToValueAtTime(gain, t0 + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    o.connect(og).connect(this.out);
    o.start(t0);
    o.stop(t0 + 0.2);
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), ng = this.ctx.createGain();
    n.buffer = this.noise(0.05);
    f.type = 'bandpass';
    f.frequency.value = high ? 2400 : 1500;
    ng.gain.value = gain * 0.35;
    n.connect(f).connect(ng).connect(this.out);
    n.start(t0);
  }

  // A page turning: a dry swish.
  paper(gain = 0.35) {
    if (!this.ctx) return;
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), t0 = this.t;
    n.buffer = this.noise(0.45);
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(900, t0);
    f.frequency.exponentialRampToValueAtTime(3800, t0 + 0.3);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
    n.connect(f).connect(g).connect(this.out);
    n.start(t0);
  }

  // The cat's bell, rung `times` times.
  bell(times = 2, gain = 0.22) {
    if (!this.ctx) return;
    const t0 = this.t;
    for (let k = 0; k < times; k++) {
      for (const [f, a] of [[2480, 1], [3720, 0.45], [5300, 0.18]]) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain(), at = t0 + k * 0.42;
        o.frequency.value = f;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(gain * a, at + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
        o.connect(g).connect(this.out);
        o.start(at);
        o.stop(at + 1.5);
      }
    }
  }

  // A soft step on wood, or crunching snow.
  step(snow = false, gain = 0.12) {
    if (!this.ctx) return;
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), t0 = this.t;
    n.buffer = this.noise(snow ? 0.12 : 0.05);
    f.type = snow ? 'highpass' : 'lowpass';
    f.frequency.value = snow ? 1800 : 500;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (snow ? 0.12 : 0.06));
    n.connect(f).connect(g).connect(this.out);
    n.start(t0);
  }

  // Wind as filtered noise; level 0..1.
  wind(level) {
    if (!this.ctx) return;
    if (!this.windNode) {
      if (level <= 0) return;
      const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      src.buffer = this.noise(2);
      src.loop = true;
      f.type = 'bandpass';
      f.Q.value = 0.6;
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.out);
      src.start();
      this.windNode = { f, g };
    }
    this.windNode.g.gain.setTargetAtTime(level > 0 ? 0.05 + 0.32 * level : 0, this.t, 0.5);
    this.windNode.f.frequency.setTargetAtTime(300 + 900 * level, this.t, 0.6);
  }
}
