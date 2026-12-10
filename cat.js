// The cat: hand-drawn frame animations (one strip per action), moved along
// the stage's levels. Kitten strips are drawn at 200 px a standing cat, the
// grown cat's at 240 px; the cat's size in the world comes from its age.
const HEIGHT = { kitten: 50, young: 62, adult: 74 };
const SPEED = { kitten: 62, young: 84, adult: 96 };
// Which strip plays a pose at each age (kitten strips start with k).
const KITTEN = { walk: 'kwalk', idle: 'kidle', jump: 'kjump', tap: 'kpaw', crawl: 'kcrawl', run: 'kwalk', sit: 'kpaw', lookup: 'kidle' };

export class Cat {
  constructor(sprites, sound) {
    this.sprites = sprites;
    this.sound = sound;
    this.age = 'kitten';
    this.x = 0;
    this.y = 0;
    this.level = null;
    this.dir = 1;
    this.steps = [];
    this.anim = { name: 'idle', t: 0 };
    this.carry = null;
    this.crawl = false;
    this.tint = null;
    this.snowCover = 0;
    this.stepT = 0;
  }

  get H() { return HEIGHT[this.age]; }
  strip(pose) {
    // Curled in the snow: the collapse strip's last frame, held.
    if (pose === 'snowcurl') return this.sprites.collapse;
    const name = this.age === 'kitten' ? KITTEN[pose] || pose : pose;
    return this.sprites[name] || this.sprites[this.age === 'kitten' ? 'kidle' : 'idle'];
  }

  place(level, x, dir = this.dir) {
    this.level = level.id;
    this.x = x;
    this.y = level.y;
    this.dir = dir;
    this.steps = [];
    this.jumping = null;
    this.pose('idle');
  }

  // Play a pose; for a one-shot pose the promise resolves when it ends (or
  // after `hold` seconds on the last frame).
  pose(name, { once = false, hold = 0 } = {}) {
    if (this.anim.name === name && !once) return Promise.resolve();
    return new Promise((resolve) => { this.anim = { name, t: 0, once, hold, resolve }; });
  }

  // Walk (and jump) to a point on a level, following the stage's plan.
  goTo(stage, levelId, x) {
    const steps = stage.plan(this.level, this.x, levelId, x, this.age);
    if (!steps) return null;
    this.steps = steps;
    return new Promise((resolve) => { this.arrive = resolve; });
  }

  stop() {
    this.steps = [];
    if (this.arrive) { this.arrive(false); this.arrive = null; }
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
        this.sound?.step(false, 0.25);
      }
    } else if (this.steps.length) {
      const st = this.steps[0];
      if (st.walk !== undefined) {
        const dx = st.walk - this.x;
        if (Math.abs(dx) < 2) { this.steps.shift(); }
        else {
          this.dir = Math.sign(dx);
          const v = SPEED[this.age] * (this.crawl ? 0.38 : 1) * (this.slow ?? 1);
          this.x += Math.sign(dx) * Math.min(Math.abs(dx), v * dt);
          this.stepT += dt;
          if (this.stepT > (this.crawl ? 0.55 : 0.3)) { this.stepT = 0; this.sound?.step(stage.def.snowy); }
        }
      } else {
        const L = stage.level(st.jump);
        this.steps.shift();
        this.dir = Math.sign(st.x - this.x) || this.dir;
        const up = this.y - L.y;
        this.jumping = { t: 0, dur: 0.42 + Math.min(0.3, Math.abs(up) / 500), x0: this.x, y0: this.y, x1: st.x, y1: L.y, arc: Math.max(18, up * 0.35 + 22), to: L.id };
        this.anim = { name: 'jump', t: 0 };
      }
      if (!this.steps.length && !this.jumping && this.arrive) { this.arrive(true); this.arrive = null; }
    }
    const moving = this.steps.length && this.steps[0].walk !== undefined;
    if (!this.jumping && !this.anim.once) {
      const want = moving ? this.walkPose || (this.crawl ? 'crawl' : this.running ? 'run' : 'walk') : this.rest || 'idle';
      if (this.anim.name !== want) this.anim = { name: want, t: 0 };
    }
    this.anim.t += dt;
  }

  frame() {
    const a = this.anim, sp = this.strip(a.name);
    if (this.jumping) return [sp, Math.min(sp.n - 1, Math.floor((this.jumping.t / this.jumping.dur) * sp.n))];
    let f = Math.floor(a.t * sp.fps);
    if (a.name === 'snowcurl') return [sp, sp.n - 1];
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
    const k = (this.H / unit) * s;
    const w = sp.fw * k, h = sp.fh * k;
    const [x, y] = stage.toScreen(this.x, this.y);
    c.save();
    c.translate(x, y + 4 * k);
    if (this.dir < 0) c.scale(-1, 1);
    // A soft contact shadow under the paws.
    if (!this.jumping) {
      c.fillStyle = 'rgba(40,22,10,.28)';
      c.beginPath();
      c.ellipse(0, -3 * k, w * 0.3, 7 * k, 0, 0, 7);
      c.fill();
    }
    c.drawImage(sp.img, f * sp.fw, 0, sp.fw, sp.fh, -w / 2, -h, w, h);
    if (this.snowCover > 0.01) {
      c.globalAlpha = this.snowCover;
      c.fillStyle = '#f4f7ff';
      c.beginPath();
      c.ellipse(-w * 0.05, -h * 0.62, w * 0.3, h * 0.12, 0, Math.PI, 2 * Math.PI);
      c.fill();
      c.globalAlpha = 1;
    }
    if (this.carry) {
      const ih = this.H * 0.42 * s, iw = ih * (this.carry.width / this.carry.height);
      c.drawImage(this.carry, w * 0.28 - iw / 2, -h * 0.58, iw, ih);
    }
    c.restore();
  }
}
