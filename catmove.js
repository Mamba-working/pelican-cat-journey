// The cat's body in the world: walking, stepping up, jumping, falling, and
// walking itself to a spot the player clicked. Every length scales with the
// scene (scene.unit, 1 = the old room) and with the cat's age (stage.size).
import * as THREE from 'three';
import { insidePolygon } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const forwardOf = (h, out = V()) => out.set(-Math.sin(h), 0, -Math.cos(h));
export const headingOf = (dx, dz) => Math.atan2(-dx, -dz);

export class CatBody {
  constructor(model) {
    this.model = model;
    this.pos = V();
    this.heading = 0;
    this.vel = V();
    this.vy = 0;
    // ground | jump | fall | held (riding in the basket, placed by the story)
    this.mode = 'ground';
    this.speed = 0;
    this.jump = null;
    this.hop = null;
    this.land = null;
    this.goal = null;
    this.blockers = [];
    this.calmUntil = 0;
  }

  place(world, scene) {
    this.world = world;
    this.scene = scene;
    this.S = scene.unit ?? 1;
    this.blockers = [];
    this.goal = null;
  }

  grow(stage, k = stage.size) {
    const S = this.S;
    this.stage = stage;
    this.k = k;
    this.R = 0.105 * S * k;
    this.HALF = 0.1 * S * k;
    this.BODY_Y = 0.14 * S * k;
    this.CAT_H = 0.27 * S * k;
    this.STEP_UP = 0.075 * S;
    this.FALL_SNAP = 0.13 * S;
    this.GRAVITY = 9 * S;
    this.MAX_UP = stage.maxUp * S;
    this.MAX_DOWN = 1.3 * S;
    this.REACH = 0.82 * S * (0.6 + 0.4 * k);
    this.walkSpeed = stage.walk * S * (this.pace ?? 1);
    this.runSpeed = stage.run * S * (this.pace ?? 1);
    this.model.scale.setScalar(0.36 * S * k);
    this.model.updateMatrix();
  }

  teleport(x, y, z, heading = this.heading) {
    this.pos.set(x, y, z);
    this.heading = heading;
    this.mode = 'ground';
    this.jump = this.hop = this.land = this.goal = null;
    this.vel.set(0, 0, 0);
    const g = this.world.landing(x, y + 0.12 * this.S, z, 2 * this.S, this.CAT_H);
    if (g) this.pos.y = g.y;
  }

  capsuleAt(p, h) {
    const f = forwardOf(h);
    return new THREE.Line3(
      V(p.x - f.x * this.HALF, p.y + this.BODY_Y, p.z - f.z * this.HALF),
      V(p.x + f.x * this.HALF, p.y + this.BODY_Y, p.z + f.z * this.HALF)
    );
  }

  blocked(x, z, y = this.pos.y) {
    return this.blockers.some((b) => y < b.y + b.h && Math.hypot(x - b.x, z - b.z) < b.r + this.R);
  }

  fits(x, y, z, h) {
    if (!insidePolygon(this.scene.polygon, x, z) || y < (this.scene.minY ?? -Infinity)) return false;
    if (this.blocked(x, z, y)) return false;
    const seg = this.capsuleAt(V(x, y, z), h);
    return this.world.penetration(seg, this.R * 0.92) < 0.012 * this.S && this.world.clearance(x, y + 0.03 * this.S, z, this.CAT_H) >= this.CAT_H;
  }

  // The map keeps a margin over what walking allows, so a route never asks
  // for a squeeze the body then refuses.
  navFits(x, y, z, h) {
    if (!insidePolygon(this.scene.polygon, x, z) || y < (this.scene.minY ?? -Infinity)) return false;
    const seg = this.capsuleAt(V(x, y, z), h);
    return this.world.penetration(seg, this.R * 1.05) < 0.008 * this.S && this.world.clearance(x, y + 0.03 * this.S, z, this.CAT_H) >= this.CAT_H;
  }

  // A landing spot must hold the whole cat: fore and hind paws find support
  // within a few centimetres of the centre, not a step or a drop.
  flatFor(x, y, z, h) {
    const f = forwardOf(h);
    for (const s of [-1.25, 1.25]) {
      const g = this.world.landing(x + f.x * this.HALF * s, y + 0.08 * this.S, z + f.z * this.HALF * s, 0.2 * this.S, 0.05 * this.S);
      if (!g || Math.abs(g.y - y) > 0.045 * this.S) return false;
    }
    return true;
  }

  // Try a horizontal move; slide along an axis if the full move is blocked.
  tryMove(dx, dz) {
    const S = this.S;
    for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
      if (!mx && !mz) continue;
      const next = V(this.pos.x + mx, this.pos.y, this.pos.z + mz);
      if (!insidePolygon(this.scene.polygon, next.x, next.z)) continue;
      if (this.blocked(next.x, next.z) && !this.blocked(this.pos.x, this.pos.z)) continue;
      const seg = this.capsuleAt(next, this.heading);
      this.world.pushOut(seg, this.R, 4);
      if (this.world.penetration(seg, this.R) > 0.008 * S) continue;
      next.x = (seg.start.x + seg.end.x) / 2;
      next.z = (seg.start.z + seg.end.z) / 2;
      const g = this.world.ground(next.x, this.pos.y + this.STEP_UP + 0.03 * S, next.z, 3 * S);
      if (!g || g.y < (this.scene.minY ?? -Infinity)) continue;
      const dy = g.y - this.pos.y;
      if (dy > this.STEP_UP) continue;
      // The map passes headroom of exactly one cat height; walking allows a hair
      // less so a route under a low bed is never refused by rounding.
      if (this.world.clearance(next.x, Math.max(g.y, this.pos.y) + 0.03 * S, next.z, this.CAT_H) < 0.96 * this.CAT_H) continue;
      return { x: next.x, z: next.z, y: g.y, normal: g.normal, drop: dy < -this.FALL_SNAP };
    }
    return null;
  }

  inNoLanding(p) {
    return (this.scene.noLanding || []).some(({ min, max }) => p.x > min[0] && p.x < max[0] && p.y > min[1] && p.y < max[1] && p.z > min[2] && p.z < max[2]);
  }

  // The body travels over the edge, not through it: the line from take-off to
  // the top of the arc and on to the landing must not cross any surface.
  clearFlight(to) {
    return this.clearFlightFrom(this.pos, to);
  }

  clearFlightFrom(from, to) {
    if (this.inNoLanding(to)) return false;
    const a = V(from.x, from.y + this.BODY_Y, from.z);
    const b = V(to.x, to.y + this.BODY_Y, to.z);
    const top = V((a.x + b.x) / 2, Math.max(a.y, b.y) + 0.08 * this.S, (a.z + b.z) / 2);
    return !this.world.crossing(a, top) && !this.world.crossing(top, b);
  }

  // Scan ahead for somewhere to jump to. With `limit` above MAX_UP this also
  // tells a kitten that a surface is there but still too high.
  findLanding(heading = this.heading, limit = this.MAX_UP) {
    const S = this.S;
    const f = forwardOf(heading);
    let gap = false;
    for (let d = 0.14 * S; d <= this.REACH; d += 0.03 * S) {
      const x = this.pos.x + f.x * d, z = this.pos.z + f.z * d;
      if (!insidePolygon(this.scene.polygon, x, z)) return null;
      const g = this.world.landing(x, this.pos.y + limit + 0.02 * S, z, limit + this.MAX_DOWN + 0.05 * S, this.CAT_H);
      if (!g) continue;
      const dy = g.y - this.pos.y;
      const across = gap && Math.abs(dy) <= 0.1 * S && d > 0.3 * S;
      const up = dy > 0.1 * S || across, down = !across && dy < -0.12 * S && d > 0.2 * S;
      if (dy < -0.15 * S && d < 0.5 * S) { gap = true; continue; }
      if (!up && !down) continue;
      for (const extra of [0.13, 0.09, 0.05, 0.02]) {
        const x2 = this.pos.x + f.x * (d + extra * S), z2 = this.pos.z + f.z * (d + extra * S);
        const g2 = this.world.landing(x2, g.y + 0.12 * S, z2, 0.3 * S, this.CAT_H);
        if (g2 && Math.abs(g2.y - g.y) < 0.07 * S && g2.normal.y > 0.75 && this.fits(x2, g2.y, z2, heading) && this.flatFor(x2, g2.y, z2, heading) && this.clearFlight(V(x2, g2.y, z2)))
          return { pos: V(x2, g2.y, z2), up, dy: g2.y - this.pos.y };
      }
    }
    return null;
  }

  startJump(to, up) {
    const dy = to.y - this.pos.y;
    const dist = Math.hypot(to.x - this.pos.x, to.z - this.pos.z) / this.S;
    const k = Math.abs(dy) / this.S;
    this.mode = 'jump';
    this.jump = {
      t: 0,
      from: this.pos.clone(),
      to: to.clone(),
      up,
      dur: 0.78 + 0.32 * k + 0.3 * dist,
      apex: up ? (0.07 + 0.12 * k) * this.S : 0.05 * this.S,
      heading: this.heading
    };
    this.vel.set(0, 0, 0);
  }

  // The player's jump: whatever lies ahead. Returns 'jump', 'tooHigh' or 'hop'.
  leap() {
    if (this.mode !== 'ground' || performance.now() < this.calmUntil) return null;
    this.goal = null;
    const target = this.findLanding();
    if (target) {
      this.startJump(target.pos, target.up);
      return 'jump';
    }
    if (!this.hop) this.hop = { t: 0 };
    return this.findLanding(this.heading, 1.05 * this.S) ? 'tooHigh' : 'hop';
  }

  // Jump straight at a spot on another level, or at the nearest point of that
  // surface on the way to it.
  leapToward(p) {
    const S = this.S;
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return 'none';
    const ux = dx / dist, uz = dz / dist, h = headingOf(dx, dz);
    let tooHigh = false;
    for (let back = 0; back < dist - 0.1 * S; back += 0.06 * S) {
      const x = p.x - ux * back, z = p.z - uz * back;
      const d = dist - back;
      if (d > this.REACH) continue;
      const g = this.world.landing(x, p.y + 0.15 * S, z, 0.35 * S, this.CAT_H);
      if (!g || Math.abs(g.y - p.y) > 0.1 * S) continue;
      const dy = g.y - this.pos.y;
      if (dy > this.MAX_UP) { tooHigh = true; continue; }
      if (dy < -this.MAX_DOWN || Math.abs(dy) < 0.08 * S) continue;
      const to = V(x, g.y, z);
      if (!this.fits(x, g.y, z, h) || !this.flatFor(x, g.y, z, h) || !this.clearFlight(to)) continue;
      this.heading = h;
      this.startJump(to, dy > 0);
      return 'jump';
    }
    return tooHigh ? 'tooHigh' : 'none';
  }

  walkTo(p, { radius = 0.07, run = null } = {}) {
    return new Promise((resolve) => {
      this.goal = { p: p.clone(), radius: radius * this.S, run, resolve, best: Infinity, still: 0, detour: null, tries: 0, replans: 0 };
      this.planRoute(this.goal);
    });
  }

  // A route over the scene's map for the cat's present age. When the spot
  // can only be reached by a bigger jump, the cat goes as close as it can.
  planRoute(G) {
    G.plan = null;
    if (!this.nav) return;
    const S = this.S;
    const blocked = (x, y, z) => this.blocked(x, z, y);
    const plan = this.nav.plan(this.pos, G.p, { S, maxUp: this.MAX_UP + 0.02 * S, reach: this.REACH + 0.02 * S }, blocked, G.avoid);
    if (!plan) return;
    if (!plan.reached) {
      const grown = this.nav.plan(this.pos, G.p, { S, maxUp: 1.05 * S, reach: 0.9 * S }, blocked);
      G.tooHigh = Boolean(grown?.reached);
    }
    G.plan = { points: plan.points, k: 0, reached: plan.reached };
    G.best = Infinity;
    G.still = 0;
  }

  follow(G, dt, now, depth = 0) {
    const S = this.S, P = G.plan;
    if (G.needReplan) {
      G.needReplan = false;
      this.planRoute(G);
      if (!G.plan) return null;
      return this.follow(G, dt, now, depth);
    }
    const next = P.points[P.k];
    if (!next) {
      if (!P.reached) {
        if (G.tooHigh) { this.hop = { t: 0 }; this.cancelGoal('tooHigh'); }
        else this.cancelGoal('stuck');
        return null;
      }
      // From the last node, the last few centimetres straight to the spot.
      const dx = G.p.x - this.pos.x, dz = G.p.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < G.radius || d > 0.4 * S || Math.abs(G.p.y - this.pos.y) > 0.15 * S || G.still > 0.6) { this.cancelGoal('arrived'); return null; }
      if (d < G.best - 0.005 * S) { G.best = d; G.still = 0; } else G.still += dt;
      return forwardOf(headingOf(dx, dz)).multiplyScalar(this.walkSpeed * clamp(d / (0.25 * S), 0.35, 1));
    }
    if (next.jump) {
      const to = next.p;
      const h = headingOf(to.x - this.pos.x, to.z - this.pos.z);
      if (Math.abs(angleTo(this.heading, h)) > 0.3) {
        this.heading += angleTo(this.heading, h) * Math.min(1, dt * 10);
        return V();
      }
      this.heading = h;
      this.startJump(to.clone(), to.y > this.pos.y);
      P.k++;
      G.best = Infinity;
      G.still = 0;
      return null;
    }
    const dx = next.p.x - this.pos.x, dz = next.p.z - this.pos.z, d = Math.hypot(dx, dz);
    const last = P.k === P.points.length - 1, beforeJump = P.points[P.k + 1]?.jump;
    if (d < (last || beforeJump ? 0.05 : 0.13) * S && depth < 4) {
      P.k++;
      G.best = Infinity;
      G.still = 0;
      return this.follow(G, dt, now, depth + 1);
    }
    if (d < G.best - 0.01 * S) { G.best = d; G.still = 0; } else G.still += dt;
    // Snagged on a leg or a fold the map did not see: first a small sidestep,
    // then a new route that leaves out the spot it snagged on.
    if (G.still > 0.5 && !(G.detour && now < G.detour.until)) {
      // A lip a little higher than a step: hop onto the next point.
      const up = next.p.y - this.pos.y, h = headingOf(dx, dz);
      if (up > 0.6 * this.STEP_UP && up < this.MAX_UP && d < this.REACH && this.fits(next.p.x, next.p.y, next.p.z, h)) {
        this.heading = h;
        this.startJump(next.p.clone(), true);
        G.still = 0;
        G.best = Infinity;
        return null;
      }
      G.sidesteps = (G.sidesteps || 0) + 1;
      if (G.sidesteps <= 2) {
        const base = headingOf(dx, dz);
        for (const a of G.sidesteps % 2 ? [1.2, -1.2] : [-1.2, 1.2]) {
          const f = forwardOf(base + a);
          if (this.tryMove(f.x * 0.06 * S, f.z * 0.06 * S)) { G.detour = { heading: base + a, until: now + 0.35 }; break; }
        }
        G.still = 0;
      } else {
        if (++G.replans > 4) { this.cancelGoal('stuck'); return null; }
        G.avoid ||= new Set();
        const r = Math.ceil((0.12 * S) / this.nav.cell);
        const ci = Math.round((next.p.x - this.nav.x0) / this.nav.cell), cj = Math.round((next.p.z - this.nav.z0) / this.nav.cell);
        for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
          const id = this.nav.levelAt(ci + di, cj + dj, next.p.y, 0.1 * S);
          if (id >= 0) G.avoid.add(id);
        }
        G.sidesteps = 0;
        this.planRoute(G);
        return null;
      }
    }
    if (G.detour && now < G.detour.until) return forwardOf(G.detour.heading).multiplyScalar(this.walkSpeed);
    const left = P.points.length - P.k;
    const run = G.run ?? (left > 2 || d > 1.4 * S);
    const slow = last || beforeJump ? clamp(d / (0.25 * S), 0.35, 1) : 1;
    return forwardOf(headingOf(dx, dz)).multiplyScalar((run ? this.runSpeed : this.walkSpeed) * slow);
  }

  cancelGoal(result = 'cancel') {
    const g = this.goal;
    this.goal = null;
    g?.resolve(result);
  }

  // Walking toward the goal: straight when possible, a short sidestep when
  // stuck, a jump when the goal sits on another level.
  steer(dt, now) {
    const G = this.goal, S = this.S;
    if (G.plan) return this.follow(G, dt, now);
    const dx = G.p.x - this.pos.x, dz = G.p.z - this.pos.z, dist = Math.hypot(dx, dz);
    const dy = G.p.y - this.pos.y;
    if (dist < G.radius && Math.abs(dy) < 0.12 * S) {
      this.cancelGoal('arrived');
      return null;
    }
    if (Math.abs(dy) > 0.1 * S && dist < this.REACH + 0.05 * S) {
      const r = this.leapToward(G.p);
      if (r === 'jump') return null;
      if (r === 'tooHigh' && dist < 0.6 * this.REACH) {
        this.hop = { t: 0 };
        this.cancelGoal('tooHigh');
        return null;
      }
      // Right under a seat or against its front: back off to take a run at it.
      if (dy > 0 && dist < 0.42 * S && !(G.detour && now < G.detour.until)) {
        G.detour = { heading: headingOf(-dx, -dz), until: now + 1.1 };
        G.best = Infinity;
      }
    }
    if (dist < G.best - 0.01 * S) { G.best = dist; G.still = 0; }
    else G.still += dt;
    if (G.still > 0.45) {
      G.still = 0;
      G.tries++;
      if (dy > 0.1 * S) {
        const up = this.findLanding(headingOf(dx, dz));
        if (up) { this.heading = headingOf(dx, dz); this.startJump(up.pos, up.up); return null; }
      }
      const base = headingOf(dx, dz);
      const sides = G.tries % 2 ? [0.7, -0.7, 1.3, -1.3, 1.9, -1.9] : [-0.7, 0.7, -1.3, 1.3, -1.9, 1.9];
      G.detour = null;
      for (const a of sides) {
        const f = forwardOf(base + a);
        if (this.tryMove(f.x * 0.08 * S, f.z * 0.08 * S)) { G.detour = { heading: base + a, until: now + 0.55 + 0.1 * G.tries }; break; }
      }
      if (G.tries > 7) { this.cancelGoal('stuck'); return null; }
    }
    const heading = G.detour && now < G.detour.until ? G.detour.heading : headingOf(dx, dz);
    const run = G.run ?? dist > 1.4 * S;
    const slow = clamp(dist / (0.25 * S), 0.35, 1);
    return forwardOf(heading).multiplyScalar((run ? this.runSpeed : this.walkSpeed) * slow);
  }

  // One frame. `want` is the keyboard's wish in world space (already scaled
  // to speed), or null. Returns the cat's pose hints for the animator.
  update(dt, now, want) {
    const motion = {};
    const S = this.S;
    if (want && this.goal) this.cancelGoal('player');
    if (this.mode === 'jump') {
      const J = this.jump;
      J.t += dt;
      const u = J.t / J.dur;
      const phase = 1.3 * u;
      const air = clamp((phase - 0.3) / 0.62, 0, 1);
      const k = air * air * air * (air * (air * 6 - 15) + 10);
      this.pos.x = THREE.MathUtils.lerp(J.from.x, J.to.x, k);
      this.pos.z = THREE.MathUtils.lerp(J.from.z, J.to.z, k);
      const dy = J.to.y - J.from.y;
      const rise = J.up ? 1 - (1 - air) ** 3 : air * air;
      this.pos.y = J.from.y + dy * rise + J.apex * Math.sin(Math.PI * air);
      motion.jump = Math.min(phase, 1.25);
      motion.floor = this.poseMatrix(J.from, J.heading);
      motion.cushion = this.poseMatrix(J.to, J.heading);
      if (phase >= 1.25) {
        this.mode = 'ground';
        this.jump = null;
        this.pos.copy(J.to);
        J.done?.();
      }
      this.speed = 0;
    } else if (this.mode === 'fall') {
      this.vy -= this.GRAVITY * dt;
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
      const seg = this.capsuleAt(this.pos, this.heading);
      this.world.pushOut(seg, this.R);
      this.pos.x = (seg.start.x + seg.end.x) / 2;
      this.pos.z = (seg.start.z + seg.end.z) / 2;
      const g = this.world.landing(this.pos.x, this.pos.y + 0.05 * S, this.pos.z, 3 * S, this.CAT_H * 0.6);
      this.pos.y += this.vy * dt;
      if (g && this.pos.y <= g.y) {
        this.pos.y = g.y;
        this.mode = 'ground';
        this.land = { t: 0 };
        this.vel.multiplyScalar(0.4);
      }
      if (this.pos.y < (this.scene.floorY ?? 0) - 3 * S) this.teleport(...this.scene.safe, this.heading);
      motion.jump = 0.86;
    } else if (this.mode === 'ground') {
      let wish = want;
      if (!wish && this.goal) wish = this.steer(dt, now);
      if (this.mode === 'ground') this.walk(dt, wish || V());
    }
    if (this.hop) {
      this.hop.t += dt;
      const phase = (this.hop.t / 0.55) * 1.3;
      motion.jump = Math.min(phase, 1.25);
      motion.hopLift = this.mode === 'ground' ? 4 * 0.11 * S * this.k * clamp((phase - 0.23) / 0.62, 0, 1) * (1 - clamp((phase - 0.23) / 0.62, 0, 1)) : 0;
      if (phase >= 1.25) this.hop = null;
    }
    if (this.land) {
      this.land.t += dt;
      motion.jump = 0.86 + this.land.t * 1.4;
      if (motion.jump >= 1.25) this.land = null;
    }
    return motion;
  }

  walk(dt, want) {
    this.vel.x = damp(this.vel.x, want.x, 8, dt);
    this.vel.z = damp(this.vel.z, want.z, 8, dt);
    if (want.lengthSq() > 0.0004 * this.S * this.S) {
      this.heading += angleTo(this.heading, headingOf(want.x, want.z)) * Math.min(1, dt * 7);
    }
    const before = this.pos.clone();
    const moved = this.tryMove(this.vel.x * dt, this.vel.z * dt);
    if (moved) {
      this.pos.x = moved.x;
      this.pos.z = moved.z;
      if (moved.drop) {
        // Off an edge: hop down to the spot ahead when there is one.
        if (this.goal?.plan) this.goal.needReplan = true;
        const down = this.findLanding();
        if (down && down.dy < 0) this.startJump(down.pos, false);
        else { this.mode = 'fall'; this.vy = 0; }
      } else {
        this.pos.y = Math.abs(moved.y - this.pos.y) < 0.004 * this.S ? moved.y : damp(this.pos.y, moved.y, 22, dt);
      }
    } else {
      this.vel.multiplyScalar(0.2);
    }
    this.speed = Math.hypot(this.pos.x - before.x, this.pos.z - before.z) / Math.max(dt, 1e-4);
  }

  poseMatrix(p, h) {
    return new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), h), V(1, 1, 1)).multiply(this.model.matrix);
  }

  pawGround = (x, z) => this.world.landing(x, this.pos.y + 0.12 * this.S, z, 0.3 * this.S, 0.03 * this.S)?.y ?? null;
}
