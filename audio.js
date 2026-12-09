// Music and room sounds share one AudioContext, unlocked by the first click.
// Two pieces: the Bach prelude for the first acts, the Swan after she leaves.
const FILES = {
  quilt: 'assets/sound/quilt.m4a',
  purr: 'assets/sound/purr.m4a',
  lock: 'assets/sound/lockTurn.m4a',
  door: 'assets/sound/catAtDoor.m4a',
  clock: 'assets/sound/clockTick.m4a'
};
const MUSIC = { bach: 'assets/sound/bach-prelude.m4a', swan: 'assets/sound/the-swan.m4a' };
const LEVEL = { bach: 0.42, swan: 0.5 };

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

  loop(name, on, gain = 0.6) {
    if (!this.ctx) return;
    const active = this.loops[name];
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
      this.loops[name] = { src, g };
    } else if (!on && active) {
      active.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
      active.src.stop(this.ctx.currentTime + 1);
      delete this.loops[name];
    }
  }

  meow(kind = 'adult') {
    this.voices?.play(kind, { level: 0.75 });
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
