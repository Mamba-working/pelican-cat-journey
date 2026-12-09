// Music and room sounds share one AudioContext, unlocked by the first click.
// Two pieces: the Bach prelude for the first acts, the Swan after she leaves.
const FILES = {
  quilt: 'assets/sound/quilt.m4a',
  purr: 'assets/sound/purr.m4a',
  lock: 'assets/sound/lockTurn.m4a',
  door: 'assets/sound/catAtDoor.m4a',
  clock: 'assets/sound/clockTick.m4a',
  paws: 'assets/sfx/paws.m4a'
};
const MUSIC = { bach: 'assets/sound/bach-prelude.m4a', swan: 'assets/sound/the-swan.m4a' };
const LEVEL = { bach: 0.42, swan: 0.5 };
// Paws: one sprite of CC0 hits (Kenney, Impact Sounds; assets/sfx/CREDITS.txt),
// fixed slots of 0.4 s, each hit 0.03 s in (played from `skip`, so it sounds
// at once), [first slot, count] for each kind.
const PAWS = { slot: 0.4, skip: 0.02, wood: [0, 5], rug: [5, 3], snow: [8, 5], soft: [13, 5], thud: [18, 3] };
// How a surface sounds under a paw: which hits, how much higher (they were
// recorded under a person, a cat weighs a twentieth of that), how muffled, how loud.
const SURFACE = {
  wood: { hits: 'wood', rate: 1.8, lp: 2600, gain: 0.5 },
  bench: { hits: 'wood', rate: 2.1, lp: 3400, gain: 0.4 },
  rug: { hits: 'rug', rate: 1.2, lp: 2200, gain: 0.34 },
  cloth: { hits: 'rug', rate: 1.4, lp: 2800, gain: 0.3 },
  soft: { hits: 'soft', rate: 1.6, lp: 1000, gain: 0.34 },
  snow: { hits: 'snow', rate: 1.3, lp: 7000, gain: 0.5 }
};
const STEP = 0.21;

export class GameAudio {
  constructor() {
    this.enabled = true;
    this.buffers = {};
    this.loops = {};
    this.tracks = {};
    this.ducked = false;
  }

  async unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    this.ctx = new Context();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.9 : 0;
    this.master.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 1;
    this.musicBus.connect(this.master);
    if (window.CatVoices && window.CatRecordings) this.voices = new window.CatVoices(this.ctx, this.master, window.CatRecordings);
    const load = async (url) => this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    await Promise.all(Object.entries(FILES).map(async ([k, url]) => {
      try { this.buffers[k] = await load(url); } catch (e) { console.warn('声音没有载入', k, e); }
    }));
    this.musicLoad = Object.fromEntries(Object.entries(MUSIC).map(([k, url]) => [k, load(url).catch((e) => { console.warn('配乐没有载入', k, e); return null; })]));
    if (this.wanted) this.music(this.wanted);
  }

  // Crossfade to a piece; it keeps looping until another is asked for.
  async music(name) {
    this.wanted = name;
    if (!this.ctx) return;
    if (this.current === name) return;
    const old = this.tracks[this.current];
    this.current = name;
    if (old) {
      old.g.gain.setTargetAtTime(0, this.ctx.currentTime, 1.2);
      old.src.stop(this.ctx.currentTime + 6);
      delete this.tracks[old.name];
    }
    if (!name) return;
    const buffer = await this.musicLoad[name];
    if (!buffer || this.current !== name) return;
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    g.gain.value = 0;
    src.connect(g).connect(this.musicBus);
    src.start();
    g.gain.setTargetAtTime(LEVEL[name], this.ctx.currentTime, 1.8);
    this.tracks[name] = { name, src, g };
    this.duck(this.ducked);
  }

  duck(on) {
    this.ducked = on;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(on ? 0.35 : 1, this.ctx.currentTime, 0.6);
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.ctx) this.master.gain.setTargetAtTime(this.enabled ? 0.9 : 0, this.ctx.currentTime, 0.05);
    return this.enabled;
  }

  play(name, gain = 0.8, rate = 1) {
    const buffer = this.buffers[name];
    if (!this.ctx || !buffer) return null;
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    g.gain.value = gain;
    src.connect(g).connect(this.master);
    src.start();
    return { src, g };
  }

  // `key` lets two loops of one sound be switched apart (the story's purr and the player's).
  loop(name, on, gain = 0.6, key = name) {
    if (!this.ctx) return;
    const active = this.loops[key];
    if (on && !active) {
      const buffer = this.buffers[name];
      if (!buffer) return;
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      src.buffer = buffer;
      src.loop = true;
      g.gain.value = 0;
      g.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.3);
      src.connect(g).connect(this.master);
      src.start();
      this.loops[key] = { src, g };
    } else if (!on && active) {
      active.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
      active.src.stop(this.ctx.currentTime + 1);
      delete this.loops[key];
    }
  }

  meow(kind = 'adult') {
    this.voices?.play(kind, { level: 0.75 });
  }

  // One of the cat recordings on a voice of its own, so it never cuts off the
  // story's meows: `rate` pitch, `pan` across the screen, `lp` a muffle, `cut`
  // seconds of it at most (the start of a meow is a chirp). With `wind`
  // (-1 .. 1, the way the wind blows across the screen) a gust takes it:
  // thinned to a band, pitched down, dragged off to that side and gone before
  // it ends.
  async voice(name, { gain = 0.75, rate = 1, pan = 0, lp = 20000, cut = Infinity, wind = null } = {}) {
    const V = this.voices;
    if (!this.ctx || !V) return;
    const buffer = await V.decoded, cue = V.cues[name];
    if (!buffer || !cue) return;
    const c = this.ctx, t = c.currentTime, offset = cue[0], length = Math.min(cue[1], cut * rate);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = this.panner(pan);
    src.buffer = buffer;
    src.playbackRate.value = rate;
    f.frequency.value = lp;
    g.gain.value = 0;
    src.connect(f).connect(g).connect(p ?? this.master);
    p?.connect(this.master);
    if (wind === null) {
      f.type = 'lowpass';
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.015);
      g.gain.setValueAtTime(gain, t + length / rate - 0.09);
      g.gain.linearRampToValueAtTime(0, t + length / rate);
    } else {
      f.type = 'bandpass';
      f.Q.value = 1.4;
      f.frequency.setValueAtTime(1500, t);
      f.frequency.exponentialRampToValueAtTime(480, t + 0.6);
      src.playbackRate.setValueAtTime(rate, t);
      src.playbackRate.exponentialRampToValueAtTime(rate * 0.58, t + 0.5);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain * 2.4, t + 0.02);
      g.gain.setTargetAtTime(0, t + 0.14, 0.15);
      p?.pan.setValueAtTime(pan, t);
      p?.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, pan + 0.9 * wind)), t + 0.7);
      this.gust(t, pan, wind);
    }
    src.start(t, offset, length);
    src.stop(t + 1.6);
  }

  // A rush of wind across the screen toward `wind`'s side.
  gust(t, pan, wind) {
    const c = this.ctx;
    if (!this.noise) {
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = this.panner(pan);
    src.buffer = this.noise;
    f.type = 'bandpass';
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(1100, t);
    f.frequency.exponentialRampToValueAtTime(380, t + 0.9);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.13, t + 0.18);
    g.gain.setTargetAtTime(0, t + 0.3, 0.22);
    src.connect(f).connect(g).connect(p ?? this.master);
    p?.connect(this.master);
    p?.pan.setValueAtTime(pan, t);
    p?.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, pan + wind)), t + 0.9);
    src.start(t);
    src.stop(t + 1.4);
  }

  panner(pan) {
    if (!this.ctx.createStereoPanner) return null;
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    return p;
  }

  // A paw coming down on a surface. `size` is the cat's (a kitten 0.6 is
  // lighter and higher), `weight` how hard, `pan` where across the screen,
  // `delay` seconds from now.
  step(surface, { weight = 1, size = 1, pan = 0, delay = 0 } = {}) {
    const S = SURFACE[surface] || SURFACE.wood, [first, n] = PAWS[S.hits];
    let i = first + Math.floor(Math.random() * n);
    if (i === this.lastPaw) i = first + ((i - first + 1) % n);
    this.lastPaw = i;
    const rate = S.rate * (1.3 - 0.3 * size) * (0.94 + 0.12 * Math.random());
    this.hit(i, { rate, lp: S.lp, gain: STEP * S.gain * weight * (0.4 + 0.6 * size) * (0.85 + 0.3 * Math.random()), pan, delay });
  }

  // A landing: the body's soft thump, then the paws on the surface.
  land(surface, { weight = 1, size = 1, pan = 0 } = {}) {
    const [first, n] = PAWS.thud;
    this.hit(first + Math.floor(Math.random() * n), { rate: 1.5 * (1.3 - 0.3 * size), lp: 1300, gain: STEP * 0.65 * weight * size, pan });
    this.step(surface, { weight: 1.5 * weight, size, pan });
  }

  hit(slot, { rate, lp, gain, pan, delay = 0 }) {
    const buffer = this.buffers.paws;
    if (!this.ctx || !buffer) return;
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = this.panner(pan);
    src.buffer = buffer;
    src.playbackRate.value = rate;
    f.type = 'lowpass';
    f.frequency.value = lp;
    g.gain.value = gain;
    src.connect(f).connect(g).connect(p ?? this.master);
    p?.connect(this.master);
    src.start(c.currentTime + delay, slot * PAWS.slot + PAWS.skip, PAWS.slot - PAWS.skip);
  }

  // Wind made of filtered noise; level 0..1 sets how hard it blows.
  wind(level) {
    if (!this.ctx) return;
    if (!this.windNode) {
      if (level <= 0) return;
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 0.7;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(band).connect(g).connect(this.master);
      src.start();
      this.windNode = { band, g, level: -1 };
    }
    const W = this.windNode;
    if (Math.abs(W.level - level) < 0.02) return;
    W.level = level;
    const t = this.ctx.currentTime;
    W.g.gain.setTargetAtTime(level > 0 ? 0.04 + 0.28 * level : 0, t, 0.35);
    W.band.frequency.setTargetAtTime(320 + 900 * level, t, 0.4);
  }

  // A snow clump landing: a soft low thump.
  thud() {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime, len = Math.floor(this.ctx.sampleRate * 0.25);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    const src = this.ctx.createBufferSource(), lp = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = buf;
    lp.type = 'lowpass';
    lp.frequency.value = 600;
    g.gain.value = 0.5;
    src.connect(lp).connect(g).connect(this.master);
    src.start(t0);
  }

  // A bicycle bell: two bright partials with a quick ring-down, struck twice.
  bell(gain = 0.25) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    for (const at of [0, 0.16]) {
      for (const [f, a] of [[2380, 1], [3570, 0.45], [5120, 0.18]]) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t0 + at);
        g.gain.linearRampToValueAtTime(gain * a, t0 + at + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.9);
        o.connect(g).connect(this.master);
        o.start(t0 + at);
        o.stop(t0 + at + 1);
      }
    }
  }

  // A phone buzzing on the quilt: short low pulses.
  buzz(gain = 0.18) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    for (const at of [0, 0.32, 1.1, 1.42]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'square';
      o.frequency.value = 148;
      g.gain.setValueAtTime(0, t0 + at);
      g.gain.linearRampToValueAtTime(gain, t0 + at + 0.02);
      g.gain.setValueAtTime(gain, t0 + at + 0.2);
      g.gain.linearRampToValueAtTime(0, t0 + at + 0.24);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      o.connect(lp).connect(g).connect(this.master);
      o.start(t0 + at);
      o.stop(t0 + at + 0.3);
    }
  }
}
