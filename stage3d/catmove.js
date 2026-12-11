// The cat's body in the world: walking, stepping up, jumping, falling, and
// walking itself to a spot the player clicked. Every length scales with the
// scene (scene.unit, 1 = the old room) and with the cat's age (stage.size).
import * as THREE from 'three';
import { insidePolygon } from './world.js';
import { SecondOrder } from './dynamics.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);
export const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const forwardOf = (h, out = V()) => out.set(-Math.sin(h), 0, -Math.cos(h));
export const headingOf = (dx, dz) => Math.atan2(-dx, -dz);

// How each age turns: a spring (dynamics.js: frequency in Hz, damping) riding
// a ramp that turns no faster than the cat can (rad/s). A kitten swings about
// ten degrees past and bounces back once; a grown cat stops clean. A half
// turn takes about half a second either way.
const TURN = { kitten: [2.6, 0.42, 5.5], young: [2.2, 0.72, 5.8], adult: [2.6, 1, 6] };
// Turns nobody hurries: one a beat asks for, and the cat's own turn to see
// where the story waits. The eyes go first by these seconds.
const STORY = [2, 1, 3.5, 0.15], EASY = [1.6, 1, 2.5, 0.35];
// Sent off to a spot it has to turn for, a standing cat looks first: up to
// this many seconds for a spot right behind it, none within ~35 degrees.
const LOOK = 0.25;
// Asked to go while sitting or lying, it gets up first (seconds, once settled).
const RISE = { sit: 0.2, loaf: 0.4 };
// Gathering for a jump (seconds): up by height, down, soon after a landing,
// and the player's own (any longer would feel like lag).
const GATHER = { up: [0.2, 0.36], down: 0.15, chain: 0.09, quick: 0.1 };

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
    this.turner = new SecondOrder(TURN.adult[0], TURN.adult[1], 1);
    // The heading the cat means to face, unwrapped, and the way there at turning speed.
    this.aim = 0;
    this.toward = 0;
    // Heading angular velocity, rad/s.
    this.turn = 0;
    // A heading a script or the cat itself wants to face, and since when.
    this.faceAim = null;
    this.faceT = 0;
    // Getting ready to jump: turned to it, eyes on the landing, crouched.
    this.prep = null;
    // Where the cat's eyes are drawn this frame (a world point), or null.
    this.gaze = null;
    this.eye = V();
    this.leading = false;
    this.age = 'adult';
    // Game time, when it last landed, when it was last asked to go, how long
    // it still needs to get up, and whether there is no time to lose (the blizzard).
    this.clock = 0;
    this.landedAt = -9;
    this.askedAt = -9;
    this.rising = 0;
    this.urgent = false;
  }

  place(world, scene) {
    this.world = world;
    this.scene = scene;
    this.S = scene.unit ?? 1;
    this.blockers = [];
    this.goal = null;
    this.prep = null;
  }

  grow(stage, k = stage.size) {
    const S = this.S;
    this.stage = stage;
    this.age = stage.age ?? 'adult';
    this.k = k;
    this.R = 0.105 * S * k;
    this.HALF = 0.1 * S * k;
    // The drawn tail and paws as a thin rod (visualSeg).
    this.VR = 0.035 * S * k;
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
    this.jump = this.hop = this.land = this.goal = this.prep = null;
    this.rising = 0;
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

  // What the drawing spans across the picture (spritecat.js span: offsets a, b
  // along the card's horizontal direction from the body's spot). The tail and
  // the head are drawn there whatever way the body points, and must go into
  // furniture no more than the body may: what is seen is what collides.
  visualSeg(p) {
    const v = this.visual;
    if (!v) return null;
    const y = p.y + this.BODY_Y;
    return new THREE.Line3(V(p.x + v.dir.x * v.a, y, p.z + v.dir.z * v.a), V(p.x + v.dir.x * v.b, y, p.z + v.dir.z * v.b));
  }

  // How far the drawing goes into furniture and the room's standing things there.
  visualPen(p) {
    const seg = this.visualSeg(p);
    if (!seg) return 0;
    let worst = this.world.penetration(seg, this.VR);
    for (const b of this.blockers) {
      if (p.y >= b.y + b.h) continue;
      const q = seg.closestPointToPoint(V(b.x, seg.start.y, b.z), true, V());
      worst = Math.max(worst, b.r + this.VR - Math.hypot(q.x - b.x, q.z - b.z));
    }
    return worst;
  }

  easeClear(dt) {
    if (this.visualPen(this.pos) < 0.004 * this.S) return;
    const seg = this.visualSeg(this.pos), was = seg.getCenter(V());
    this.world.pushOut(seg, this.VR, 4);
    for (const b of this.blockers) {
      if (this.pos.y >= b.y + b.h) continue;
      const q = seg.closestPointToPoint(V(b.x, seg.start.y, b.z), true, V());
      const away = V(q.x - b.x, 0, q.z - b.z), d = away.length(), over = b.r + this.VR - d;
      if (over > 0 && d > 1e-6) { away.multiplyScalar(over / d); seg.start.add(away); seg.end.add(away); }
    }
    const step = seg.getCenter(V()).sub(was).setY(0).multiplyScalar(Math.min(1, 6 * dt));
    if (step.lengthSq() < 1e-12) return;
    const x = this.pos.x + step.x, z = this.pos.z + step.z;
    if (this.fits(x, this.pos.y, z, this.heading)) { this.pos.x = x; this.pos.z = z; }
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
      // Nor a step that takes the drawing (its tail, its head) further into furniture.
      if (this.visual && this.visualPen(V(next.x, g.y, next.z)) > Math.max(0.006 * S, this.visualPen(this.pos) + 0.002 * S)) continue;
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
    this.prep = null;
    this.turner.reset(this.heading);
    this.aim = this.toward = this.heading;
    this.turn = 0;
  }

  // Gather for a jump: stop, turn to it with the eyes on the landing, then
  // go. Only a real jump up earns a crouch and a wiggle, more for a higher
  // one (heights in grown-cat terms, so a kitten's cushion counts); a jump
  // down is a short look over the edge; the next jump soon after a landing
  // springs out of the landing's own crouch. The player's jump and the
  // blizzard leave no time to size anything up. A hop with a place (too high
  // to reach) still turns to it and sizes it up first.
  gather(to, { up = false, hop = false, quick = false } = {}) {
    const rise = (to.y - this.pos.y) / (this.S * this.k);
    const chain = this.clock - this.landedAt < 0.8;
    let dur = GATHER.down, wiggle = 0;
    if (up || hop) {
      dur = GATHER.up[0] + GATHER.up[1] * clamp(rise / 0.8, 0, 1);
      wiggle = rise > 0.3 ? 0.4 + 0.6 * clamp((rise - 0.3) / 0.5, 0, 1) : 0;
    }
    if (chain || quick || this.urgent) {
      dur = Math.min(dur, chain ? GATHER.chain : GATHER.quick);
      wiggle = 0;
    }
    // Sitting or lying, it gets up first.
    dur = Math.max(dur, this.rising);
    this.rising = 0;
    const toward = Math.hypot(to.x - this.pos.x, to.z - this.pos.z) > 0.05 * this.S;
    this.prep = {
      t: 0, dur, up, hop, wiggle,
      to: to.clone(),
      heading: toward ? headingOf(to.x - this.pos.x, to.z - this.pos.z) : this.heading,
      goal: Boolean(this.goal)
    };
    this.vel.set(0, 0, 0);
    this.speed = 0;
  }

  // One frame of gathering; the wiggle builds over the first two thirds and
  // holds until take-off, where the jump's own crouch takes over.
  gathering(dt, motion) {
    const P = this.prep;
    P.t += dt;
    this.steerHeading(dt, P.heading, TURN[this.age]);
    this.speed = 0;
    if (P.wiggle) motion.wiggle = P.wiggle * smooth(0, 0.66 * P.dur, P.t);
    this.gaze = this.eye.set(P.to.x, P.to.y + 0.1 * this.S, P.to.z);
    const facing = Math.abs(angleTo(this.heading, P.heading)) < 0.08;
    if ((P.t < P.dur || !facing) && P.t < P.dur + 0.5) return;
    this.prep = null;
    if (P.hop) { this.hop = { t: 0 }; return; }
    this.heading += angleTo(this.heading, P.heading);
    this.startJump(P.to, P.up);
  }

  // The heading rides a ramp toward its aim, no faster than `how` turns
  // ([Hz, damping, rad/s]; a little faster in a hurry), and a spring rides
  // the ramp with the ramp's own rate fed in, so it neither lags behind nor
  // whips past it. A heading set outright (a teleport, the basket, a script)
  // restarts it from there.
  steerHeading(dt, aim, how) {
    const T = this.turner;
    if (T.y !== this.heading) { T.reset(this.heading); this.aim = this.toward = this.heading; }
    if (aim !== null) this.aim = this.toward + angleTo(this.toward, aim);
    const most = how[2] * (this.urgent ? 1.25 : 1) * dt;
    const step = clamp(this.aim - this.toward, -most, most);
    this.toward += step;
    T.set(how[0], how[1], 1);
    this.heading = T.update(dt, this.toward, step / Math.max(dt, 1e-4));
    this.turn = T.yd;
  }

  // The player's jump: whatever lies ahead. Returns 'jump', 'tooHigh' or 'hop'.
  leap() {
    if (this.mode !== 'ground' || this.prep || performance.now() < this.calmUntil) return null;
    this.goal = null;
    const target = this.findLanding();
    if (target) {
      this.gather(target.pos, { up: target.up, quick: true });
      return 'jump';
    }
    const high = this.findLanding(this.heading, 1.05 * this.S);
    if (!this.hop) {
      if (high) this.gather(high.pos, { hop: true, quick: true });
      else this.hop = { t: 0 };
    }
    return high ? 'tooHigh' : 'hop';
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
      this.gather(to, { up: dy > 0 });
      return 'jump';
    }
    return tooHigh ? 'tooHigh' : 'none';
  }

  walkTo(p, { radius = 0.07, run = null } = {}) {
    this.prep = null;
    // Only a cat at a standstill, left alone a while, stops to look; one
    // already on its way, or just told, goes at once.
    const off = Math.abs(angleTo(this.heading, headingOf(p.x - this.pos.x, p.z - this.pos.z)));
    const settled = this.speed < 0.3 * this.walkSpeed && this.clock - this.askedAt > 1.5 && !this.urgent;
    const look = settled ? LOOK * smooth(0.6, 2.6, off) : 0;
    this.askedAt = this.clock;
    return new Promise((resolve) => {
      this.goal = { p: p.clone(), radius: radius * this.S, run, resolve, best: Infinity, still: 0, detour: null, tries: 0, replans: 0, look, lookT: 0 };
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
    // Sent somewhere closed to it (nav.js), the cat stops at the open spot
    // the route ends on instead of edging on into the closed one.
    if (this.nav.closed && plan.reached) G.p.copy(plan.goal);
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
        if (G.tooHigh) { this.cancelGoal('tooHigh'); this.gather(G.p, { hop: true }); }
        else this.cancelGoal('stuck');
        return null;
      }
      // From the last node, the last few centimetres straight to the spot.
      const dx = G.p.x - this.pos.x, dz = G.p.z - this.pos.z, d = Math.hypot(dx, dz);
      G.d = d;
      if (d < G.radius || d > 0.4 * S || Math.abs(G.p.y - this.pos.y) > 0.15 * S || G.still > 0.6) { this.cancelGoal('arrived'); return null; }
      if (d < G.best - 0.005 * S) { G.best = d; G.still = 0; } else if (!this.leading) G.still += dt;
      return forwardOf(headingOf(dx, dz)).multiplyScalar(this.walkSpeed * clamp(d / (0.25 * S), 0.35, 1));
    }
    if (next.jump) {
      this.gather(next.p, { up: next.p.y > this.pos.y });
      P.k++;
      G.best = Infinity;
      G.still = 0;
      return null;
    }
    const dx = next.p.x - this.pos.x, dz = next.p.z - this.pos.z, d = Math.hypot(dx, dz);
    G.d = d;
    const last = P.k === P.points.length - 1, beforeJump = P.points[P.k + 1]?.jump;
    if (d < (last || beforeJump ? 0.05 : 0.13) * S && depth < 4) {
      P.k++;
      G.best = Infinity;
      G.still = 0;
      return this.follow(G, dt, now, depth + 1);
    }
    // Turning on the spot is not being stuck.
    if (d < G.best - 0.01 * S) { G.best = d; G.still = 0; } else if (!this.leading) G.still += dt;
    // Snagged on a leg or a fold the map did not see: first a small sidestep,
    // then a new route that leaves out the spot it snagged on.
    if (G.still > 0.5 && !(G.detour && now < G.detour.until)) {
      // A lip a little higher than a step: hop onto the next point.
      const up = next.p.y - this.pos.y, h = headingOf(dx, dz);
      if (up > 0.6 * this.STEP_UP && up < this.MAX_UP && d < this.REACH && this.fits(next.p.x, next.p.y, next.p.z, h)) {
        this.gather(next.p, { up: true });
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
    if (this.prep?.goal) this.prep = null;
    g?.resolve(result);
  }

  // Walking toward the goal: straight when possible, a short sidestep when
  // stuck, a jump when the goal sits on another level.
  steer(dt, now) {
    const G = this.goal, S = this.S;
    if (G.lookT < G.look) {
      G.lookT += dt;
      this.gaze = this.eye.set(G.p.x, G.p.y + 0.05 * S, G.p.z);
      return V();
    }
    if (G.plan) return this.follow(G, dt, now);
    const dx = G.p.x - this.pos.x, dz = G.p.z - this.pos.z, dist = Math.hypot(dx, dz);
    G.d = dist;
    const dy = G.p.y - this.pos.y;
    if (dist < G.radius && Math.abs(dy) < 0.12 * S) {
      this.cancelGoal('arrived');
      return null;
    }
    if (Math.abs(dy) > 0.1 * S && dist < this.REACH + 0.05 * S) {
      const r = this.leapToward(G.p);
      if (r === 'jump') return null;
      if (r === 'tooHigh' && dist < 0.6 * this.REACH) {
        this.cancelGoal('tooHigh');
        this.gather(G.p, { hop: true });
        return null;
      }
      // Right under a seat or against its front: back off to take a run at it.
      if (dy > 0 && dist < 0.42 * S && !(G.detour && now < G.detour.until)) {
        G.detour = { heading: headingOf(-dx, -dz), until: now + 1.1 };
        G.best = Infinity;
      }
    }
    if (dist < G.best - 0.01 * S) { G.best = dist; G.still = 0; }
    else if (!this.leading) G.still += dt;
    if (G.still > 0.45) {
      G.still = 0;
      G.tries++;
      if (dy > 0.1 * S) {
        const up = this.findLanding(headingOf(dx, dz));
        if (up) { this.gather(up.pos, { up: up.up }); return null; }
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
  // to speed), or null; `face` a heading the story wants the cat to turn to
  // (`easy`: the cat's own unhurried turn). Returns the cat's pose hints for
  // the animator.
  update(dt, now, want, face = null, easy = false) {
    const motion = {};
    const S = this.S;
    this.clock = now;
    this.gaze = null;
    if (want) this.askedAt = now;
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
        this.landedAt = now;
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
        this.landedAt = now;
        this.vel.multiplyScalar(0.4);
      }
      if (this.pos.y < (this.scene.floorY ?? 0) - 3 * S) this.teleport(...this.scene.safe, this.heading);
      motion.jump = 0.86;
    } else if (this.mode === 'ground') {
      if (this.prep) this.gathering(dt, motion);
      else if (this.rising > 0) {
        // Getting up: the eyes may already go where it is sent, the feet wait.
        this.rising -= dt;
        if (this.goal) {
          this.goal.lookT += dt;
          this.gaze = this.eye.set(this.goal.p.x, this.goal.p.y + 0.05 * S, this.goal.p.z);
        }
        this.walk(dt, V());
      } else {
        let wish = want;
        if (!wish && this.goal) wish = this.steer(dt, now);
        if (this.mode === 'ground' && !this.prep) this.walk(dt, wish || V(), wish ? null : face, easy);
        if (this.prep) this.gathering(dt, motion);
      }
      // A drawing that now reaches into furniture (it turned round, it sat
      // down) eases the body clear, unless the script holds it where it is.
      if (this.mode === 'ground' && this.visual && !this.pinned) this.easeClear(dt);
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
    motion.look = this.gaze;
    motion.turn = this.mode === 'ground' ? this.turn : 0;
    return motion;
  }

  // Asked to go while sitting or lying (`settled`: seconds since it got
  // down): the feet wait while it gets up.
  rise(seat, settled) {
    this.rising = (RISE[seat] ?? 0) * clamp(settled / 0.8, 0, 1) * (this.urgent ? 0.5 : 1);
  }

  walk(dt, want, face = null, easy = false) {
    const S = this.S;
    const speed = Math.hypot(want.x, want.z);
    const moving = speed > 0.02 * S;
    let aim = moving ? headingOf(want.x, want.z) : null, how = TURN[this.age];
    if (!moving && face !== null) {
      // A turn nobody hurries: the eyes go first, then the body, slowly.
      how = easy ? EASY : STORY;
      if (this.faceAim === null || Math.abs(angleTo(this.faceAim, face)) > 0.05) { this.faceAim = face; this.faceT = 0; }
      this.faceT += dt;
      if (!this.gaze && Math.abs(angleTo(this.heading, face)) > 0.15) {
        this.gaze = forwardOf(face, this.eye).multiplyScalar(0.8 * S).add(this.pos);
        this.gaze.y += this.BODY_Y;
      }
      if (this.faceT >= how[3]) aim = face;
    } else this.faceAim = null;
    this.steerHeading(dt, aim, how);
    // A cat turns as it goes: well off its way it steps round along its own
    // nose, slower, and the turn carries it onto the way; within about twenty
    // degrees of it, it goes straight at full pace. In a hurry it sidesteps
    // toward the way sooner. A step or two from where it is going an arc
    // would carry it past, so there it turns on the spot first (in a hurry,
    // it just goes).
    const off = moving ? Math.abs(angleTo(this.heading, aim)) : 0;
    const room = this.goal ? smooth(0.12 * S, 0.4 * S, this.goal.d ?? Infinity) : 1;
    const nose = room * (this.urgent ? smooth(1.3, 2.6, off) : smooth(0.35, 1.4, off));
    const k = (1 - 0.3 * room * smooth(0.8, 2.8, off)) * (this.urgent ? 1 : 1 - (1 - room) * smooth(0.6, 1.8, off));
    let wx = want.x * k, wz = want.z * k;
    if (nose > 0) {
      wx = THREE.MathUtils.lerp(want.x / speed, -Math.sin(this.heading), nose);
      wz = THREE.MathUtils.lerp(want.z / speed, -Math.cos(this.heading), nose);
      const m = (Math.hypot(wx, wz) || 1) / (speed * k);
      wx /= m;
      wz /= m;
    }
    this.vel.x = damp(this.vel.x, wx, 8, dt);
    this.vel.z = damp(this.vel.z, wz, 8, dt);
    // The head leads a turn.
    this.leading = moving && off > (this.leading ? 0.2 : 0.4);
    if (this.leading && !this.gaze) {
      this.gaze = forwardOf(aim, this.eye).multiplyScalar(0.6 * S).add(this.pos);
      this.gaze.y += this.BODY_Y;
    }
    const bx = this.pos.x, bz = this.pos.z;
    let moved = this.tryMove(this.vel.x * dt, this.vel.z * dt);
    // Stepping round, it never steps off an edge it was not making for.
    if (moved?.drop && nose > 0.5) moved = null;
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
    this.speed = Math.hypot(this.pos.x - bx, this.pos.z - bz) / Math.max(dt, 1e-4);
  }

  poseMatrix(p, h) {
    return new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), h), V(1, 1, 1)).multiply(this.model.matrix);
  }

  pawGround = (x, z) => this.world.landing(x, this.pos.y + 0.12 * this.S, z, 0.3 * this.S, 0.03 * this.S)?.y ?? null;
}

// ---------------------------------------------------------------- left alone
// A cat nobody asks anything of finds something to do: sits, loafs on
// something soft, licks a paw, yawns, stretches as it gets up from lying.
// Each idle is a small act the animator plays from t = 0 (dur is how long it
// lasts); any input ends it at once.
const IDLES = {
  sit: { dur: [5, 9], cool: 0 },
  loaf: { dur: [10, 18], cool: 16 },
  lick: { dur: [3.5, 6], cool: 12 },
  yawn: { dur: [3.1, 3.5], cool: 24 },
  stretch: { dur: [4.3, 4.5], cool: 18 }
};
// What may come next, by weight; `stand` ends the idle and the cat waits a
// while again. Sitting leads to grooming and yawning, lying to a stretch.
const NEXT = {
  none: { sit: 1, loaf: 0.8, lick: 0.5, yawn: 0.5 },
  sit: { lick: 1.4, yawn: 0.8, loaf: 0.8, stand: 0.8 },
  lick: { sit: 1.2, yawn: 0.6, loaf: 0.8, stand: 0.4 },
  yawn: { sit: 1, loaf: 1.4, stand: 0.4 },
  loaf: { stretch: 3, sit: 0.6 },
  stretch: { stand: 1 }
};
// Kittens fidget: shorter idles, more yawning, less grooming and loafing.
const AGE_IDLE = {
  kitten: { pace: 0.7, lick: 0.5, yawn: 1.6, loaf: 0.6 },
  young: { pace: 0.85, lick: 0.8, yawn: 1.2, loaf: 0.85 },
  adult: { pace: 1 }
};
// Out in the snow a cat only sits tight or hunkers down.
const COLD = new Set(['sit', 'loaf', 'stand']);

export class Idler {
  constructor() {
    this.now = null;
    this.last = 'none';
    this.time = 0;
    this.quiet = 0;
    this.wait = rand(5, 8);
    // A beat left the cat lying down.
    this.lying = false;
    this.cool = {};
    // How the cat is settled (sit or loaf, as the animator holds it through a
    // lick or a yawn) and since when; what it was settled in when an idle was
    // cut short, for the body to get up from.
    this.seat = null;
    this.seatAt = 0;
    this.left = null;
    // Someone just came: no yawning or lying about for a while.
    this.company = 0;
  }

  // Input: stop at once and start waiting again.
  poke() {
    this.lying = false;
    this.settle();
  }

  settle(pace = 1) {
    if (this.seat) this.left = { seat: this.seat, t: this.time - this.seatAt };
    this.seat = null;
    this.now = null;
    this.last = 'none';
    this.quiet = 0;
    this.wait = rand(5, 8) * pace;
  }

  // A beat ended with the cat lying down: left alone, it gets up stretching.
  rose() { this.lying = true; }

  // Someone has come: the cat watches them, then sits down soon after.
  greet() {
    this.company = this.time + 15;
    if (!this.now) this.wait = Math.min(this.wait, this.quiet + 2.5);
  }

  // ctx: { free (nothing asks anything of the cat), age, soft (on something
  // soft), cold, settling (the drawing is still getting down or up to the
  // idle: its time has not begun) }. Returns the idle playing, or null.
  update(dt, ctx) {
    this.time += dt;
    const A = AGE_IDLE[ctx.age] ?? AGE_IDLE.adult;
    if (!ctx.free) {
      if (this.now || this.quiet > 0) this.settle(A.pace);
      return null;
    }
    this.quiet += dt;
    if (this.now) {
      if (!ctx.settling) this.now.t += dt;
      if (this.now.t < this.now.dur) return this.now;
      this.last = this.now.kind;
      this.start(this.pick(NEXT[this.last], ctx, A), A);
    } else if (this.lying ? this.quiet > 0.4 : this.quiet >= this.wait) {
      this.start(this.pick(this.lying ? NEXT.loaf : NEXT[this.last], ctx, A), A);
      this.lying = false;
    }
    return this.now;
  }

  pick(table, ctx, A) {
    const options = [];
    let sum = 0;
    const company = this.time < this.company;
    for (const [kind, w0] of Object.entries(table)) {
      let w = w0 * (A[kind] ?? 1) * (company && kind === 'sit' ? 2 : 1);
      if (kind !== 'stand' && this.time < (this.cool[kind] ?? 0)) w = 0;
      if (kind === 'loaf' && !ctx.soft && !ctx.cold) w = 0;
      if (ctx.cold && !COLD.has(kind)) w = 0;
      if (company && (kind === 'yawn' || kind === 'loaf')) w = 0;
      if (w > 0) { options.push([kind, w]); sum += w; }
    }
    let r = Math.random() * sum;
    for (const [kind, w] of options) if ((r -= w) <= 0) return kind;
    return 'stand';
  }

  start(kind, A) {
    const seat = kind === 'sit' || kind === 'lick' ? 'sit' : kind === 'loaf' ? 'loaf' : kind === 'yawn' ? this.seat : null;
    if (seat !== this.seat) this.seatAt = this.time;
    this.seat = seat;
    if (kind === 'stand') {
      this.now = null;
      this.last = 'none';
      this.quiet = 0;
      this.wait = rand(3, 6) * A.pace;
      return;
    }
    const [lo, hi] = IDLES[kind].dur;
    const dur = rand(lo, hi) * (kind === 'yawn' || kind === 'stretch' ? 1 : A.pace);
    this.now = { kind, t: 0, dur };
    this.cool[kind] = this.time + dur + IDLES[kind].cool;
  }
}

// Where the eyes go when nothing in particular holds them: once at each
// person who comes into view, a glance at a person the cat walks past, and,
// left alone, now and then toward someone in view, or toward where the story
// waits when that lies out of view.
const BUSY_FACE = new Set(['lick', 'yawn', 'stretch']);
const flatTo = (ctx, at) => Math.hypot(at.x - ctx.pos.x, at.z - ctx.pos.z);
const within = (ctx, at, most) => Math.abs(angleTo(ctx.heading, headingOf(at.x - ctx.pos.x, at.z - ctx.pos.z))) < most;

export class Gaze {
  constructor() {
    this.time = 0;
    this.who = null;
    this.until = 0;
    // Looking at someone who just came.
    this.greeting = false;
    this.seen = new Map();
    this.met = new WeakSet();
    this.greeted = false;
    this.nextGreet = 0;
    this.nextHint = 0;
    this.nextNear = 0;
    this.lastNear = null;
  }

  // ctx: { open (the story leaves the cat to itself), pos, heading, walking,
  // still, idle (kind or null), quiet (seconds left alone), people: [{ id,
  // key (the figure), at (a point to look at), seen (in view), rank (lower
  // matters more) }], hint (the next beat's spot when out of view, or null),
  // S }. Returns a world point or null; `greeted` is true on the frame it
  // first turns to someone who came.
  update(dt, ctx) {
    this.time += dt;
    this.greeted = false;
    const T = this.time;
    if (!ctx.open) { this.who = null; return null; }
    const busy = BUSY_FACE.has(ctx.idle);
    // Someone came into view: look at them once, however far, the one the
    // story is about first.
    if (!busy && T > this.nextGreet && !(this.greeting && T < this.until)) {
      let come = null;
      for (const p of ctx.people) if (p.seen && !this.met.has(p.key) && within(ctx, p.at, ctx.walking ? 1.9 : 2.6) && (!come || p.rank < come.rank)) come = p;
      if (come) {
        this.met.add(come.key);
        this.greeted = true;
        this.nextGreet = T + 4;
        this.nextNear = Math.max(this.nextNear, T + 6);
        return this.hold(come.id, rand(2, 3), come.at, true);
      }
    }
    if (this.who && T < this.until && !(ctx.walking && this.who === 'hint') && !busy) {
      const at = this.who === 'hint' ? ctx.hint : ctx.people.find((p) => p.id === this.who)?.at;
      if (at) return at;
    }
    this.who = null;
    if (ctx.walking) {
      for (const p of ctx.people) {
        if (flatTo(ctx, p.at) > ctx.S || T < (this.seen.get(p.id) ?? 0) || !within(ctx, p.at, 1.9)) continue;
        this.seen.set(p.id, T + 8);
        return this.hold(p.id, rand(1, 1.5), p.at);
      }
      return null;
    }
    if (!ctx.still || busy) return null;
    if (ctx.hint && ctx.quiet > 2 && T > this.nextHint) {
      this.nextHint = T + rand(6, 9);
      return this.hold('hint', rand(1.6, 2.4), ctx.hint);
    }
    if (ctx.quiet > 3 && T > this.nextNear) {
      // The nearest one close by or in view, not the same one every time.
      this.nextNear = T + rand(7, 12);
      let near = null, best = Infinity;
      for (const p of ctx.people) {
        const d = flatTo(ctx, p.at), score = d * (p.id === this.lastNear ? 2 : 1);
        if ((d < 2.5 * ctx.S || (p.seen && d < 5 * ctx.S)) && within(ctx, p.at, 1.6) && score < best) { near = p; best = score; }
      }
      if (near) {
        this.lastNear = near.id;
        return this.hold(near.id, rand(2, 3), near.at);
      }
    }
    return null;
  }

  hold(who, seconds, at, greeting = false) {
    this.who = who;
    this.greeting = greeting;
    this.until = this.time + seconds;
    return at;
  }
}
