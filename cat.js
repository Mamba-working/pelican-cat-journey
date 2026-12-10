// A cat: hand-drawn frame animations (one strip per action), moved along the
// stage's levels. The player's cat and the sister are both Cats; they differ
// in which strip plays each pose. Kitten strips (names starting with k) are
// drawn at 200 px a standing kitten, the grown cat's at 240 px.
const HEIGHT = { kitten: 50, young: 62, adult: 74 };
const SPEED = { kitten: 100, young: 130, adult: 155 };
// A pose names a strip, or { strip, frame } to hold one drawing.
const KITTEN = { walk: 'kwalk', idle: 'kidle', jump: 'kjump', tap: 'kpaw', crawl: 'kcrawl', run: 'kwalk', sit: 'kpaw', lookup: 'kidle' };
export const SISTER = {
  walk: 'ksis-walk', run: 'ksis-walk', jump: 'ksis-walk', crawl: 'ksis-walk',
  idle: { strip: 'ksis-paw', frame: 0 }, sit: { strip: 'ksis-paw', frame: 0 },
  lift: { strip: 'ksis-paw', frame: 1 }, reach: { strip: 'ksis-paw', frame: 2 }, back: { strip: 'ksis-paw', frame: 3 }, reach2: { strip: 'ksis-paw', frame: 4 },
  tap: 'ksis-paw', happy: { strip: 'ksis-paw', frame: 5 }, cling: 'ksis-cling'
};

export class Cat {
  constructor(sprites, sound, { map = null, surface = 'wood' } = {}) {
    this.sprites = sprites;
    this.sound = sound;
    this.map = map;
    this.surface = surface;
    this.age = 'kitten';
    this.scale = 1;
    this.x = 0;
    this.y = 0;
    this.level = null;
    this.dir = 1;
    this.steps = [];
    this.anim = { name: 'idle', t: 0 };
    this.crawl = false;
    this.snowCover = 0;
    this.stepT = 0;
    this.alpha = 1;
  }

  get H() { return HEIGHT[this.age] * this.scale; }

  // The strip (and held frame, if any) a pose draws with.
  look(pose) {
    const want = this.map ? this.map[pose] || this.map.idle : this.age === 'kitten' ? KITTEN[pose] || pose : pose;
    const entry = typeof want === 'string' ? { strip: want } : want;
    if (pose === 'snowcurl') return { sp: this.sprites.collapse, frame: this.sprites.collapse.n - 1 };
    return { sp: this.sprites[entry.strip] || this.sprites[this.age === 'kitten' ? 'kidle' : 'idle'], frame: entry.frame };
  }

  place(level, x, dir = this.dir) {
    this.level = level.id;
    this.x = x;
    this.y = level.y;
    this.dir = dir;
    this.steps = [];
    this.jumping = null;
    this.anim = { name: this.rest || 'idle', t: 0 };
  }

  // Play a pose; a one-shot pose resolves when it ends (plus `hold` seconds).
  pose(name, { once = false, hold = 0 } = {}) {
    if (this.anim.name === name && !once) return Promise.resolve();
    return new Promise((resolve) => { this.anim = { name, t: 0, once, hold, resolve }; });
  }

  // Walk (and jump) to a point on a level, following the stage's plan.
  goTo(stage, levelId, x) {
    const steps = stage.plan(this.level, this.x, levelId, x, this.age);
    if (!steps) return null;
    this.steps = steps;
    // A long way is run, not walked.
    const far = Math.abs(x - this.x) + (levelId !== this.level ? 200 : 0);
    this.running = !this.crawl && far > 520;
    this.arrive?.(false);
    return new Promise((resolve) => { this.arrive = resolve; });
  }

  stop() {
    this.steps = [];
    this.running = false;
    if (this.arrive) { this.arrive(false); this.arrive = null; }
  }

  // A hop to a point that is not on any level line (into a palm, out of a house).
  hop(x, y, { dur = 0.45, arc = 30, level = this.level } = {}) {
    this.steps = [];
    this.jumping = { t: 0, dur, x0: this.x, y0: this.y, x1: x, y1: y, arc, to: level };
    this.dir = Math.sign(x - this.x) || this.dir;
    this.anim = { name: 'jump', t: 0 };
    return new Promise((resolve) => { this.landed = resolve; });
  }

  update(dt, stage) {
    // A jump between levels: the drawn leap plays while the body arcs over.
    if (this.jumping) {
      const J = this.jumping;
      J.t += dt;
      const u = Math.min(1, J.t / J.dur);
      this.x = J.x0 + (J.x1 - J.x0) * u;
      this.y = J.y0 + (J.y1 - J.y0) * u - Math.sin(Math.PI * u) * J.arc;
      if (u >= 1) {
        this.jumping = null;
        this.level = J.to;
        this.y = J.y1;
        this.sound?.paw(this.surface, 0.5);
        this.landed?.();
        this.landed = null;
      }
    } else if (this.steps.length) {
      const st = this.steps[0];
      if (st.walk !== undefined) {
        const dx = st.walk - this.x;
        if (Math.abs(dx) < 2) { this.steps.shift(); }
        else {
          this.dir = Math.sign(dx);
          const v = SPEED[this.age] * this.scale * (this.crawl ? 0.4 : this.running ? 1.65 : 1) * (this.slow ?? 1);
          this.x += Math.sign(dx) * Math.min(Math.abs(dx), v * dt);
          this.stepT += dt;
          if (this.stepT > (this.crawl ? 0.5 : this.running ? 0.17 : 0.27)) { this.stepT = 0; this.sound?.paw(stage.def.snowy ? 'snow' : this.surface, this.crawl ? 0.12 : 0.22); }
        }
      } else {
        const L = stage.level(st.jump);
        this.steps.shift();
        this.dir = Math.sign(st.x - this.x) || this.dir;
        const up = this.y - L.y;
        this.jumping = { t: 0, dur: 0.42 + Math.min(0.3, Math.abs(up) / 500), x0: this.x, y0: this.y, x1: st.x, y1: L.y, arc: Math.max(18, up * 0.35 + 22) * Math.min(this.scale, 1.4), to: L.id };
        this.anim = { name: 'jump', t: 0 };
      }
      if (!this.steps.length && !this.jumping && this.arrive) { this.running = false; this.arrive(true); this.arrive = null; }
    }
    const moving = this.steps.length && this.steps[0].walk !== undefined;
    if (!this.jumping && !this.anim.once) {
      const want = moving ? this.walkPose || (this.crawl ? 'crawl' : this.running ? 'run' : 'walk') : this.rest || 'idle';
      if (this.anim.name !== want) this.anim = { name: want, t: 0 };
    }
    this.anim.t += dt;
  }

  frame() {
    const a = this.anim, { sp, frame } = this.look(a.name);
    if (this.jumping) return [sp, Math.min(sp.n - 1, Math.floor((this.jumping.t / this.jumping.dur) * sp.n))];
    if (frame !== undefined) {
      if (a.once && a.t > a.hold + 0.3 && a.resolve) { const r = a.resolve; a.resolve = null; a.once = false; r(); }
      return [sp, frame];
    }
    let f = Math.floor(a.t * sp.fps);
    if (a.once || !sp.loop) {
      if (f >= sp.n) {
        f = sp.n - 1;
        if (a.once && a.t > sp.n / sp.fps + a.hold && a.resolve) { const r = a.resolve; a.resolve = null; a.once = false; r(); }
      }
    } else f %= sp.n;
    return [sp, f];
  }

  draw(c, stage) {
    const [sp, f] = this.frame(), s = stage.scale;
    const unit = sp.kitten ? 200 : 240;
    const k = (this.H / unit) * s * (this.grow ?? 1);
    const w = sp.fw * k, h = sp.fh * k;
    const [x, y] = stage.toScreen(this.x, this.y);
    c.save();
    c.globalAlpha = this.alpha;
    // A soft contact shadow on the ground under the paws; it stays down, and
    // fades, while the cat is in the air.
    if (!this.noShadow) {
      const J = this.jumping, u = J ? Math.min(1, J.t / J.dur) : 0, lift = J ? Math.sin(Math.PI * u) : 0;
      const gy = J ? stage.toScreen(0, J.y0 + (J.y1 - J.y0) * u)[1] : y;
      c.fillStyle = `rgba(40,22,10,${0.3 * (1 - 0.6 * lift)})`;
      c.beginPath();
      c.ellipse(x, gy + k, w * 0.3 * (1 - 0.4 * lift), 7 * k, 0, 0, 7);
      c.fill();
    }
    c.translate(x, y + 4 * k);
    if (this.dir < 0) c.scale(-1, 1);
    c.drawImage(sp.img, f * sp.fw, 0, sp.fw, sp.fh, -w / 2, -h, w, h);
    if (this.snowCover > 0.01) {
      c.globalAlpha = this.snowCover * this.alpha;
      c.fillStyle = '#f4f7ff';
      c.beginPath();
      c.ellipse(-w * 0.05, -h * 0.62, w * 0.3, h * 0.12, 0, Math.PI, 2 * Math.PI);
      c.fill();
    }
    c.restore();
  }
}
