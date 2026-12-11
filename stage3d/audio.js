// Music and room sounds share one AudioContext, unlocked by the first click.
// One recording carries the whole story (Down by the Salley Gardens, an Irish
// whistle and a cello), a part of it for each of the story's feelings: the
// whistle's verse for the days together, the cello's for after she has gone,
// and the two of them together, rising to the tune's height, from the moment
// the two taps are answered to the end.
const FILES = {
  quilt: 'assets/sound/quilt.m4a',
  purr: 'assets/sound/purr.m4a',
  lock: 'assets/sound/lockTurn.m4a',
  door: 'assets/sound/catAtDoor.m4a',
  clock: 'assets/sound/clockTick.m4a',
  paws: 'assets/sfx/paws.m4a'
};
const MUSIC = { salley: 'assets/sound/salley-gardens.m4a' };
// A cue is a stretch of a piece (seconds), cut where the players breathe: it
// loops by fading its end into its own beginning, or plays once to its end.
const CUES = {
  days: { piece: 'salley', from: 4.55, to: 65.2, level: 0.46, loop: true },
  home: { piece: 'salley', from: 4.55, to: 65.2, level: 0.34, loop: true },
  apart: { piece: 'salley', from: 65.45, to: 133.1, level: 0.56, loop: true },
  hope: { piece: 'salley', from: 133.05, to: 225.5, level: 0.6, loop: false }
};
// A loop's end and beginning overlap this long.
const SEAM = 0.7;
// The two taps are notes of one phrase (2D sound.js): the call, then the answer.
const CALL = [659.25, 830.61], ANSWER = [987.77, 1318.51];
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
    this.muted = false;
    this.paused = false;
    this.volume = { music: 1, sfx: 1 };
    // A phone tab in the background would otherwise play the music on.
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) { this.ctx.suspend().catch(() => {}); this.uiCtx.suspend().catch(() => {}); } else this.wake();
    });
    // Back in front, a phone may keep the sound asleep until it is touched: the next touch wakes it.
    addEventListener('pointerdown', () => { if (this.ctx && !document.hidden) this.wake(); }, true);
  }

  // The sound runs again, as far as it should: the game's own stays asleep under a pause.
  wake() {
    if (this.uiCtx.state === 'suspended') this.uiCtx.resume().catch(() => {});
    if (!this.paused && this.ctx.state === 'suspended') return this.ctx.resume().catch(() => {});
  }

  async unlock() {
    if (this.ctx) return this.wake();
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    this.ctx = new Context();
    // Effects and voices go through master, the music through musicBus (the
    // duck) and its own volume; both meet in out (mute, the pause's dip).
    this.out = this.ctx.createGain();
    this.out.connect(this.ctx.destination);
    this.master = this.ctx.createGain();
    this.master.connect(this.out);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 1;
    this.musicVolume = this.ctx.createGain();
    this.musicBus.connect(this.musicVolume).connect(this.out);
    // The pause sheet's own paper and buttons, on a context of their own: the game's sleeps under a pause.
    this.uiCtx = new Context();
    this.uiBus = this.uiCtx.createGain();
    this.uiBus.connect(this.uiCtx.destination);
    this.level(0);
    if (window.CatVoices && window.CatRecordings) this.voices = new window.CatVoices(this.ctx, this.master, window.CatRecordings);
    const load = async (url) => this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    await Promise.all(Object.entries(FILES).map(async ([k, url]) => {
      try { this.buffers[k] = await load(url); } catch (e) { console.warn('声音没有载入', k, e); }
    }));
    this.musicLoad = Object.fromEntries(Object.entries(MUSIC).map(([k, url]) => [k, load(url).catch((e) => { console.warn('配乐没有载入', k, e); return null; })]));
    if (this.wanted) this.music(this.wanted);
  }

  // Crossfade to a cue; a looping one keeps going until another is asked for.
  // `rise`: how long it takes to come up (the ending's enters under the wind).
  async music(name, rise = 1.8) {
    this.wanted = name;
    if (!this.ctx) return;
    if (this.current === name) return;
    const old = this.track;
    this.current = name;
    this.track = null;
    if (old) {
      clearTimeout(old.timer);
      old.g.gain.setTargetAtTime(0, this.ctx.currentTime, 1.2);
      for (const v of old.voices) v.stop(this.ctx.currentTime + 6);
    }
    const cue = CUES[name];
    if (!cue) return;
    const buffer = await this.musicLoad[cue.piece];
    if (!buffer || this.current !== name) return;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.connect(this.musicBus);
    g.gain.setTargetAtTime(cue.level, this.ctx.currentTime, rise / 3);
    this.track = { name, cue, buffer, g, voices: [], timer: 0, began: this.ctx.currentTime };
    this.pass(this.track, this.ctx.currentTime, true);
    this.duck(this.ducked);
  }

  // One pass over the cue's stretch from `at`; a looping cue's next pass is
  // started under this one's last SEAM seconds.
  pass(track, at, first = false) {
    const { cue } = track, len = cue.to - cue.from;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = track.buffer;
    src.connect(g).connect(track.g);
    g.gain.setValueAtTime(first ? 1 : 0, at);
    if (!first) g.gain.linearRampToValueAtTime(1, at + SEAM);
    const out = cue.loop ? SEAM : 2.5;
    g.gain.setValueAtTime(1, at + len - out);
    g.gain.linearRampToValueAtTime(0, at + len);
    src.start(at, cue.from, len + 0.05);
    track.voices = [...track.voices.slice(-1), src];
    if (!cue.loop) return;
    const next = at + len - SEAM;
    track.timer = setTimeout(() => { if (this.track === track) this.pass(track, Math.max(next, this.ctx.currentTime)); }, Math.max(0, (next - this.ctx.currentTime - 0.4) * 1000));
  }

  // How long the cue playing now has been going, in seconds (for a scene to keep time with it).
  get musicTime() { return this.track ? this.ctx.currentTime - this.track.began : 0; }

  duck(on) {
    this.ducked = on;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(on ? 0.35 : 1, this.ctx.currentTime, 0.6);
  }

  // `kind` 'music' or 'sfx', 0..1, heard on a square curve (half way is a quarter of the power, as the ear expects).
  setVolume(kind, v) {
    this.volume[kind] = Math.max(0, Math.min(1, v));
    this.level();
  }
  setMuted(on) {
    this.muted = Boolean(on);
    this.enabled = !this.muted;
    this.level();
  }
  toggle() {
    this.setMuted(!this.muted);
    return this.enabled;
  }
  // While the game is paused its sound stands still with it: it dips out, then its context sleeps, so
  // the music is where it was on resume (the ending's tune plays once and must not run out under a pause).
  setPaused(on) {
    this.paused = Boolean(on);
    if (!this.ctx) return;
    clearTimeout(this.sleep);
    this.level(on ? 0.06 : 0.15);
    if (on) this.sleep = setTimeout(() => { if (this.paused) this.ctx.suspend().catch(() => {}); }, 300);
    else this.wake();
  }
  level(tau = 0.05) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v, at = t) => (tau ? p.setTargetAtTime(v, at, tau) : p.setValueAtTime(v, at));
    set(this.out.gain, this.muted || this.paused ? 0 : 1);
    set(this.master.gain, 0.9 * this.volume.sfx ** 2);
    set(this.musicVolume.gain, 0.9 * this.volume.music ** 2);
    set(this.uiBus.gain, this.muted ? 0 : 0.9 * this.volume.sfx ** 2, this.uiCtx.currentTime);
  }
  // One of the sounds above for the pause sheet's own paper and buttons, heard while the game's sound
  // sleeps: every sound is made on `ctx` into `master`, so the sheet's context and bus stand in for
  // them for that one call (with a noise store of their own).
  ui(sound, ...args) {
    if (!this.uiCtx) return;
    const game = [this.ctx, this.master, this.noiseBufs];
    [this.ctx, this.master, this.noiseBufs] = [this.uiCtx, this.uiBus, this.uiNoise];
    try { this[sound](...args); } finally { this.uiNoise = this.noiseBufs; [this.ctx, this.master, this.noiseBufs] = game; }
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

  // White noise, `seconds` long, made once per length.
  noise(seconds) {
    this.noiseBufs = this.noiseBufs || {};
    if (!this.noiseBufs[seconds]) {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds)), buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBufs[seconds] = buf;
    }
    return this.noiseBufs[seconds];
  }

  // One note of the two taps' phrase: a soft music box over the touch itself.
  note(freq, gain = 0.3, at = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + at;
    for (const [m, a] of [[1, 1], [2, 0.28], [3, 0.07]]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.value = freq * m;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain * a, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8 / m);
      o.connect(g).connect(this.master);
      o.start(t0);
      o.stop(t0 + 2);
    }
  }

  // The n-th (1 or 2) touch of the call, or of the answer. The call rises
  // E5, G#5; the answer completes the phrase, B5, E6. Unanswered, it stops halfway.
  call(n, gain = 0.5) { this.tap(false, gain * 0.6); this.note(CALL[n - 1], gain * 0.5); }
  answer(n, gain = 0.5) { this.tap(true, gain * 0.5); this.note(ANSWER[n - 1], gain * 0.5); }

  // A soft touch: a paw pad on wood or a fingertip on skin; `high` is lighter and brighter.
  tap(high = false, gain = 0.55) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), og = this.ctx.createGain();
    o.frequency.setValueAtTime(high ? 330 : 210, t0);
    o.frequency.exponentialRampToValueAtTime(high ? 190 : 120, t0 + 0.09);
    og.gain.setValueAtTime(0, t0);
    og.gain.linearRampToValueAtTime(gain, t0 + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    o.connect(og).connect(this.master);
    o.start(t0);
    o.stop(t0 + 0.2);
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), ng = this.ctx.createGain();
    n.buffer = this.noise(0.05);
    f.type = 'bandpass';
    f.frequency.value = high ? 2400 : 1500;
    ng.gain.value = gain * 0.35;
    n.connect(f).connect(ng).connect(this.master);
    n.start(t0);
  }

  // A page turning: a dry swish.
  paper(gain = 0.35) {
    if (!this.ctx) return;
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), t0 = this.ctx.currentTime;
    n.buffer = this.noise(0.45);
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(900, t0);
    f.frequency.exponentialRampToValueAtTime(3800, t0 + 0.3);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
    n.connect(f).connect(g).connect(this.master);
    n.start(t0);
  }

  // One leaf of a flip-book passing the thumb: a short dry tick (a page's long
  // swish at every leaf was a whole burst of pages turning), never closer than
  // a sixteenth of a second apart.
  flick(gain = 0.1) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    if (t0 - (this.flicked ?? -1) < 0.06) return;
    this.flicked = t0;
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    n.buffer = this.noise(0.45);
    f.type = 'bandpass';
    f.Q.value = 1.6;
    f.frequency.value = 2400 + Math.random() * 1000;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04);
    n.connect(f).connect(g).connect(this.master);
    n.start(t0, Math.random() * 0.3, 0.06);
  }

  // A camera's shutter: two dry clicks close together, the mirror up and down.
  shutter(gain = 0.3) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    for (const [at, fq, a] of [[0, 3200, 1], [0.07, 1900, 0.7]]) {
      const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      n.buffer = this.noise(0.45);
      f.type = 'bandpass';
      f.Q.value = 1.2;
      f.frequency.value = fq;
      g.gain.setValueAtTime(gain * a, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.035);
      n.connect(f).connect(g).connect(this.master);
      n.start(t0 + at, 0, 0.05);
    }
  }

  // A small bright chime: a thing settling into the album.
  chime(gain = 0.25) {
    this.note(1318.51, gain * 0.6);
    this.note(1975.53, gain * 0.35, 0.09);
  }

  // The cat's own collar bell, rung `times` times (not the bicycle's).
  collar(times = 2, gain = 0.22) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    for (let k = 0; k < times; k++) {
      for (const [f, a] of [[2480, 1], [3720, 0.45], [5300, 0.18]]) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain(), at = t0 + k * 0.42;
        o.frequency.value = f;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(gain * a, at + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
        o.connect(g).connect(this.master);
        o.start(at);
        o.stop(at + 1.5);
      }
    }
  }
}
