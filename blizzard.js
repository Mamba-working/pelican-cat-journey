// The blizzard on the road to Beijing. Snow falls everywhere; snow clumps drop
// where a shadow grows on the ground; gusts blow back down the road and the
// cat waits them out behind a rock. Nothing stops the cat for good: a clump or
// a gust only covers it in snow, makes it shiver and slows it down.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (x) => x * x * (3 - 2 * x);

function dotTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.45, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 10, 64, 64, 63);
  grad.addColorStop(0, 'rgba(20,30,60,0.55)');
  grad.addColorStop(0.7, 'rgba(20,30,60,0.45)');
  grad.addColorStop(0.86, 'rgba(230,240,255,0.9)');
  grad.addColorStop(1, 'rgba(230,240,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// Flakes in a box over the scene, falling and drifting with the wind.
export class Snowfall {
  constructor(scene, box, count = 2600, size = 0.07) {
    this.box = box;
    const pos = new Float32Array(count * 3);
    this.speed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rand(box.min.x, box.max.x);
      pos[i * 3 + 1] = rand(box.min.y, box.max.y);
      pos[i * 3 + 2] = rand(box.min.z, box.max.z);
      this.speed[i] = rand(0.7, 1.3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: dotTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false, opacity: 0.9, sizeAttenuation: true }));
    this.points.renderOrder = 60;
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.fall = 1.1;
    this.wind = V(-0.4, 0, 0);
  }

  update(dt, time) {
    const p = this.points.geometry.attributes.position, a = p.array, b = this.box;
    for (let i = 0; i < this.speed.length; i++) {
      const s = this.speed[i];
      a[i * 3] += (this.wind.x * s + Math.sin(time * 1.3 + i) * 0.15) * dt;
      a[i * 3 + 1] -= this.fall * s * dt;
      a[i * 3 + 2] += this.wind.z * s * dt;
      if (a[i * 3 + 1] < b.min.y) a[i * 3 + 1] += b.max.y - b.min.y;
      if (a[i * 3] < b.min.x) a[i * 3] += b.max.x - b.min.x;
      if (a[i * 3] > b.max.x) a[i * 3] -= b.max.x - b.min.x;
      if (a[i * 3 + 2] < b.min.z) a[i * 3 + 2] += b.max.z - b.min.z;
      if (a[i * 3 + 2] > b.max.z) a[i * 3 + 2] -= b.max.z - b.min.z;
    }
    p.needsUpdate = true;
  }

  dispose() {
    this.points.parent?.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

export class Blizzard {
  // ctx: { scene, body, world, unit, audio, onSnow(amount), onHit(), onGust(phase), onProgress(k) }
  constructor(ctx) {
    this.ctx = ctx;
    this.clumps = [];
    this.bursts = [];
    this.rings = [];
    this.ringTex = ringTexture();
    this.ballGeo = new THREE.IcosahedronGeometry(1, 1);
    this.ballMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.9 });
    this.active = false;
  }

  run(config) {
    const u = this.ctx.unit;
    this.cfg = config;
    this.path = config.path.map((p) => V(...p));
    this.lengths = [0];
    for (let i = 1; i < this.path.length; i++) this.lengths.push(this.lengths[i - 1] + this.path[i].distanceTo(this.path[i - 1]));
    this.wind = V(config.wind[0], 0, config.wind[1]).normalize();
    this.t = 0;
    this.nextClump = 2.5;
    this.nextGust = config.firstGust ?? 6;
    this.gust = null;
    this.active = true;
    // A warm ring marks each place out of the wind.
    this.shelters = config.shelters.map(({ at, r }) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      const g = this.ctx.world.landing(at[0], at[1] + 0.5 * u, at[2], 2 * u, 0.05 * u);
      ring.position.set(at[0], (g ? g.y : at[1]) + 0.02 * u, at[2]);
      ring.scale.setScalar(r * u);
      ring.renderOrder = 30;
      this.ctx.scene.add(ring);
      return { at: V(at[0], ring.position.y, at[2]), r: r * u, ring };
    });
    return new Promise((resolve) => { this.done = resolve; });
  }

  progress() {
    const p = this.ctx.body.pos;
    let best = 0, bestD = Infinity;
    for (let i = 1; i < this.path.length; i++) {
      const a = this.path[i - 1], b = this.path[i];
      const ab = b.clone().sub(a).setY(0), ap = p.clone().sub(a).setY(0);
      const t = THREE.MathUtils.clamp(ap.dot(ab) / ab.lengthSq(), 0, 1);
      const d = ap.sub(ab.multiplyScalar(t)).length();
      if (d < bestD) { bestD = d; best = this.lengths[i - 1] + t * (this.lengths[i] - this.lengths[i - 1]); }
    }
    return best / this.lengths[this.lengths.length - 1];
  }

  sheltered() {
    const p = this.ctx.body.pos;
    return this.shelters.some((s) => Math.hypot(p.x - s.at.x, p.z - s.at.z) < s.r);
  }

  dropClump() {
    const { body, world, unit: u, scene } = this.ctx;
    const ahead = V(body.vel.x, 0, body.vel.z).multiplyScalar(1.1);
    const a = rand(0, Math.PI * 2), d = rand(0.15, 0.75) * u;
    const x = body.pos.x + ahead.x + Math.cos(a) * d, z = body.pos.z + ahead.z + Math.sin(a) * d;
    const g = world.landing(x, body.pos.y + 0.8 * u, z, 2 * u, 0.05 * u);
    if (!g) return;
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.ringTex, transparent: true, depthWrite: false, opacity: 0 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, g.y + 0.015 * u, z);
    ring.renderOrder = 31;
    scene.add(ring);
    const ball = new THREE.Mesh(this.ballGeo, this.ballMat);
    ball.scale.setScalar(0.17 * u);
    ball.visible = false;
    scene.add(ball);
    this.clumps.push({ at: V(x, g.y, z), ring, ball, t: 0, warn: 1.15, fall: 0.28, r: 0.42 * u });
  }

  burst(at) {
    const n = 40, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      pos.set([at.x, at.y + 0.05, at.z], i * 3);
      const a = Math.random() * Math.PI * 2, s = rand(0.4, 1.4) * this.ctx.unit;
      vel.push(V(Math.cos(a) * s, rand(0.8, 2.2) * this.ctx.unit, Math.sin(a) * s));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.06 * this.ctx.unit, map: dotTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false }));
    pts.renderOrder = 61;
    this.ctx.scene.add(pts);
    this.bursts.push({ pts, vel, t: 0 });
  }

  update(dt) {
    if (!this.active) return;
    const { body, unit: u } = this.ctx;
    this.t += dt;
    const k = this.progress();
    this.ctx.onProgress(k);
    if (k >= 0.97 && body.mode === 'ground') { this.finish(); return; }

    // Snow clumps: a shadow grows, then the clump lands where it was.
    this.nextClump -= dt;
    if (this.nextClump <= 0 && !this.gust) { this.dropClump(); this.nextClump = rand(...(this.cfg.clumpEvery || [1.8, 2.6])); }
    for (const c of this.clumps) {
      c.t += dt;
      const w = Math.min(1, c.t / c.warn);
      c.ring.material.opacity = 0.25 + 0.7 * w;
      c.ring.scale.setScalar(c.r * 2 * (0.35 + 0.65 * smooth(w)));
      if (c.t > c.warn) {
        const f = Math.min(1, (c.t - c.warn) / c.fall);
        c.ball.visible = true;
        c.ball.position.set(c.at.x, c.at.y + (1 - f * f) * 3.2 * u + 0.12 * u, c.at.z);
        if (f >= 1 && !c.landed) {
          c.landed = true;
          this.burst(c.at);
          this.ctx.audio.thud?.();
          if (body.mode !== 'held' && Math.hypot(body.pos.x - c.at.x, body.pos.z - c.at.z) < c.r + body.R) this.ctx.onHit(0.13);
        }
      }
    }
    this.clumps = this.clumps.filter((c) => {
      if (!c.landed) return true;
      this.ctx.scene.remove(c.ring, c.ball);
      c.ring.geometry.dispose();
      c.ring.material.dispose();
      return false;
    });
    for (const b of this.bursts) {
      b.t += dt;
      const a = b.pts.geometry.attributes.position.array;
      b.vel.forEach((v, i) => {
        v.y -= 6 * u * dt;
        a[i * 3] += v.x * dt;
        a[i * 3 + 1] = Math.max(a[i * 3 + 1] + v.y * dt, 0);
        a[i * 3 + 2] += v.z * dt;
      });
      b.pts.geometry.attributes.position.needsUpdate = true;
      b.pts.material.opacity = Math.max(0, 1 - b.t / 0.9);
    }
    this.bursts = this.bursts.filter((b) => {
      if (b.t < 0.9) return true;
      this.ctx.scene.remove(b.pts);
      b.pts.geometry.dispose();
      b.pts.material.dispose();
      return false;
    });

    // Gusts: a warning, then wind down the road. Behind a rock the cat is safe.
    this.nextGust -= dt;
    if (!this.gust && this.nextGust <= 0) {
      this.gust = { t: 0, warn: 1.9, blow: 2.6 };
      this.ctx.onGust('warn');
    }
    const lit = this.gust ? (this.gust.t < this.gust.warn ? 0.35 + 0.35 * Math.sin(this.t * 10) ** 2 : 0.55) : 0.18;
    for (const s of this.shelters) s.ring.material.opacity += (lit - s.ring.material.opacity) * Math.min(1, dt * 6);
    if (this.gust) {
      const G = this.gust;
      G.t += dt;
      if (G.t >= G.warn && !G.blowing) { G.blowing = true; this.ctx.onGust('blow'); }
      if (G.blowing) {
        const safe = this.sheltered();
        if (!safe && body.mode === 'ground') {
          body.cancelGoal?.('wind');
          const push = this.wind.clone().multiplyScalar(0.7 * u * dt);
          const moved = body.tryMove(push.x, push.z);
          if (moved) { body.pos.x = moved.x; body.pos.z = moved.z; body.pos.y = moved.y; }
          G.hurt = (G.hurt || 0) + dt;
          if (G.hurt > 0.5) { G.hurt = 0; this.ctx.onHit(0.07); }
        }
        this.ctx.onGust(safe ? 'safe' : 'open');
      }
      if (G.t >= G.warn + G.blow) {
        this.gust = null;
        this.nextGust = rand(...(this.cfg.gustEvery || [7, 9]));
        this.ctx.onGust('calm');
      }
    }
  }

  get windStrength() {
    if (!this.gust) return 0.25;
    return this.gust.t < this.gust.warn ? 0.25 + 0.5 * (this.gust.t / this.gust.warn) : 1;
  }

  finish() {
    this.stop();
    this.done?.();
  }

  stop() {
    this.active = false;
    for (const c of this.clumps) this.ctx.scene.remove(c.ring, c.ball);
    for (const b of this.bursts) this.ctx.scene.remove(b.pts);
    for (const s of this.shelters || []) this.ctx.scene.remove(s.ring);
    this.clumps = [];
    this.bursts = [];
    this.shelters = [];
    this.gust = null;
  }
}
