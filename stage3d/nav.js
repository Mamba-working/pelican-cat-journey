// The cat's map of a scene: every spot it can stand on (a grid of columns,
// a few levels per column) and the jumps between levels. It is built once,
// offline, with the same collision checks the cat uses (verify/nav.cjs), and
// at play time A* plans a route of walks and jumps over it.
import * as THREE from 'three';
import { insidePolygon } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const headingOf = (dx, dz) => Math.atan2(-dx, -dz);
// A capsule along heading h; it is the same capsule turned half a circle.
const orientBit = (h) => 1 << (((Math.round(h / (Math.PI / 4)) % 4) + 4) % 4);

export function buildNav(body, world, scene) {
  const S = scene.unit ?? 1;
  const cell = (scene.navCell ?? 0.08) * S;
  const xs = scene.polygon.map((p) => p[0]), zs = scene.polygon.map((p) => p[1]);
  const x0 = Math.min(...xs), z0 = Math.min(...zs);
  const ni = Math.floor((Math.max(...xs) - x0) / cell) + 1, nj = Math.floor((Math.max(...zs) - z0) / cell) + 1;
  const yTop = (scene.floorY ?? 0) + scene.wallHeight;
  const maxY = scene.navMaxY ?? Infinity;
  const nodes = [];
  const column = new Map();
  for (let i = 0; i < ni; i++) {
    for (let j = 0; j < nj; j++) {
      const x = x0 + i * cell, z = z0 + j * cell;
      if (!insidePolygon(scene.polygon, x, z)) continue;
      const list = world.surfaces(x, yTop, z, scene.wallHeight + 0.5 * S);
      for (let k = 0; k < list.length; k++) {
        const s = list[k];
        if (!s.walk || s.y > maxY) continue;
        if ((k > 0 ? list[k - 1].y : Infinity) - s.y < body.CAT_H) continue;
        let mask = 0;
        for (let o = 0; o < 4; o++) if (body.navFits(x, s.y, z, (o * Math.PI) / 4)) mask |= 1 << o;
        if (!mask) continue;
        const id = nodes.length;
        nodes.push([i, j, Math.round(s.y * 1000) / 1000, mask]);
        const key = i * nj + j;
        if (!column.has(key)) column.set(key, []);
        column.get(key).push(id);
      }
    }
  }
  const at = (id) => V(x0 + nodes[id][0] * cell, nodes[id][2], z0 + nodes[id][1] * cell);
  const levelAt = (i, j, y, tol) => {
    if (i < 0 || j < 0 || i >= ni || j >= nj) return -1;
    let best = -1, bd = tol;
    for (const id of column.get(i * nj + j) || []) {
      const d = Math.abs(nodes[id][2] - y);
      if (d <= bd) { bd = d; best = id; }
    }
    return best;
  };
  // Nodes near an edge or an obstacle are where jumps start and land.
  const open = nodes.map(([i, j, y]) => DIRS.filter(([di, dj]) => levelAt(i + di, j + dj, y, body.STEP_UP) >= 0).length);
  const gapBetween = (a, b) => {
    const [ia, ja, ya] = nodes[a], [ib, jb] = nodes[b];
    const n = Math.max(Math.abs(ib - ia), Math.abs(jb - ja));
    for (let t = 1; t < n; t++) {
      const i = Math.round(ia + ((ib - ia) * t) / n), j = Math.round(ja + ((jb - ja) * t) / n);
      if (levelAt(i, j, ya, 0.1 * S) < 0) return true;
    }
    return false;
  };
  const offsets = [];
  const rc = Math.ceil(body.REACH / cell);
  for (let di = -rc; di <= rc; di++) {
    for (let dj = -rc; dj <= rc; dj++) {
      const d = cell * Math.hypot(di, dj);
      if (d >= 0.15 * S && d <= body.REACH) offsets.push([di, dj, d]);
    }
  }
  offsets.sort((p, q) => p[2] - q[2]);
  const jumps = [];
  // Any spot can be a take-off (the floor in front of a sofa has floor all
  // round it); open floor is sampled every other cell to keep the build short.
  for (let a = 0; a < nodes.length; a++) {
    if (open[a] === 8 && (nodes[a][0] % 2 || nodes[a][1] % 2)) continue;
    const [ia, ja, ya, maskA] = nodes[a];
    const A = at(a);
    const taken = new Set();
    for (const [di, dj, d] of offsets) {
      if (ia + di < 0 || ja + dj < 0 || ia + di >= ni || ja + dj >= nj) continue;
      for (const b of column.get((ia + di) * nj + (ja + dj)) || []) {
        const yb = nodes[b][2], dy = yb - ya;
        if (dy > body.MAX_UP || dy < -body.MAX_DOWN) continue;
        if (Math.abs(dy) <= 0.1 * S && (d < 0.3 * S || !gapBetween(a, b))) continue;
        if (dy > 0 && open[b] === 8) continue;
        const key = (Math.round(Math.atan2(dj, di) / (Math.PI / 8)) & 15) * 1000 + Math.round(yb / (0.15 * S));
        if (taken.has(key)) continue;
        const B = at(b);
        const h = headingOf(B.x - A.x, B.z - A.z);
        if (!(maskA & orientBit(h))) continue;
        if (!body.navFits(B.x, B.y, B.z, h) || !body.flatFor(B.x, B.y, B.z, h) || !body.clearFlightFrom(A, B)) continue;
        taken.add(key);
        jumps.push([a, b, Math.round(dy * 1000) / 1000, Math.round(d * 1000) / 1000]);
      }
    }
  }
  return { cell, x0, z0, ni, nj, step: body.STEP_UP, drop: body.FALL_SNAP, nodes, jumps };
}

// A binary heap of [priority, id].
class Heap {
  constructor() { this.a = []; }
  push(p, id) {
    const a = this.a;
    a.push([p, id]);
    let i = a.length - 1;
    while (i > 0) {
      const k = (i - 1) >> 1;
      if (a[k][0] <= a[i][0]) break;
      [a[k], a[i]] = [a[i], a[k]];
      i = k;
    }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() { return this.a.length; }
}

export class Nav {
  constructor(data) {
    Object.assign(this, data);
    this.column = new Map();
    this.nodes.forEach(([i, j], id) => {
      const key = i * this.nj + j;
      if (!this.column.has(key)) this.column.set(key, []);
      this.column.get(key).push(id);
    });
    this.jumpsFrom = this.nodes.map(() => []);
    this.jumps.forEach(([a, b, dy, d], j) => this.jumpsFrom[a].push([b, dy, d, j]));
    // Spots and jumps closed to the cat in the present shot (non-zero), or null.
    this.closed = null;
    this.closedJumps = null;
  }

  at(id, out = V()) {
    const n = this.nodes[id];
    return out.set(this.x0 + n[0] * this.cell, n[2], this.z0 + n[1] * this.cell);
  }

  levelAt(i, j, y, tol) {
    if (i < 0 || j < 0 || i >= this.ni || j >= this.nj) return -1;
    let best = -1, bd = tol;
    for (const id of this.column.get(i * this.nj + j) || []) {
      const d = Math.abs(this.nodes[id][2] - y);
      if (d <= bd) { bd = d; best = id; }
    }
    return best;
  }

  // The node a point stands on: same level first, then anything close.
  nearest(p, tolY) {
    const ci = Math.round((p.x - this.x0) / this.cell), cj = Math.round((p.z - this.z0) / this.cell);
    let best = -1, bd = Infinity;
    // A spot closed to the cat sends it to the nearest open one, which may lie
    // a piece of furniture away.
    const far = this.closed ? 24 : 8;
    for (let r = 0; r <= far && best < 0; r += 2) {
      for (let di = -r - 1; di <= r + 1; di++) {
        for (let dj = -r - 1; dj <= r + 1; dj++) {
          if (ci + di < 0 || cj + dj < 0 || ci + di >= this.ni || cj + dj >= this.nj) continue;
          for (const id of this.column.get((ci + di) * this.nj + (cj + dj)) || []) {
            if (this.closed?.[id]) continue;
            const n = this.nodes[id];
            const dy = Math.abs(n[2] - p.y);
            if (dy > tolY) continue;
            const d = Math.hypot(this.x0 + n[0] * this.cell - p.x, this.z0 + n[1] * this.cell - p.z) + 2 * dy;
            if (d < bd) { bd = d; best = id; }
          }
        }
      }
    }
    return best;
  }

  // limits: { maxUp, reach } for the cat's age; blocked(x, y, z) for people.
  plan(fromP, toP, limits, blocked = () => false, avoid = null) {
    const S = limits.S;
    const start = this.nearest(fromP, 0.2 * S), goal = this.nearest(toP, 0.35 * S);
    if (start < 0 || goal < 0) return null;
    const startP = this.at(start);
    const G = this.at(goal);
    const h = (id) => this.at(id, this._t || (this._t = V())).distanceTo(G);
    const g = new Map([[start, 0]]), from = new Map(), jumpTo = new Set();
    const open = new Heap();
    open.push(h(start), start);
    let closest = start, closestH = h(start), steps = 0;
    const P = V(), Q = V();
    while (open.size && steps++ < 120000) {
      const [, u] = open.pop();
      if (u === goal) { closest = u; closestH = 0; break; }
      const gu = g.get(u);
      const hu = h(u);
      if (hu < closestH) { closest = u; closestH = hu; }
      const [iu, ju, yu, mu] = this.nodes[u];
      this.at(u, P);
      const relax = (v, cost, jump) => {
        if (avoid?.has(v) || this.closed?.[v]) return;
        const ng = gu + cost;
        if (ng >= (g.get(v) ?? Infinity)) return;
        this.at(v, Q);
        // People block the way, except right where the cat already stands.
        if (blocked(Q.x, Q.y, Q.z) && Q.distanceTo(startP) > 0.45 * S) return;
        g.set(v, ng);
        from.set(v, u);
        if (jump) jumpTo.add(v); else jumpTo.delete(v);
        open.push(ng + h(v), v);
      };
      for (const [di, dj] of DIRS) {
        const bit = orientBit(headingOf(di, dj));
        if (!(mu & bit)) continue;
        let v = this.levelAt(iu + di, ju + dj, yu, this.step);
        if (v < 0) v = this.levelAt(iu + di, ju + dj, yu - this.drop / 2, this.drop / 2);
        if (v < 0 || !(this.nodes[v][3] & bit)) continue;
        relax(v, this.cell * (di && dj ? Math.SQRT2 : 1), false);
      }
      for (const [v, dy, d, j] of this.jumpsFrom[u]) {
        if (dy > limits.maxUp || d > limits.reach || this.closedJumps?.[j]) continue;
        relax(v, d + 0.3 * S + Math.max(0, dy) * 0.5, true);
      }
    }
    const ids = [closest];
    while (from.has(ids[0])) ids.unshift(from.get(ids[0]));
    const points = ids.map((id) => ({ id, p: this.at(id), jump: jumpTo.has(id) && ids[0] !== id }));
    return { points: this.simplify(points, blocked), reached: closest === goal, goal: G };
  }

  // Every spot the cat can get to from here at its present age.
  reachable(fromP, limits) {
    const start = this.nearest(fromP, 0.2 * limits.S);
    if (start < 0) return [];
    const seen = new Set([start]), queue = [start];
    while (queue.length) {
      const u = queue.pop();
      const [iu, ju, yu, mu] = this.nodes[u];
      for (const [di, dj] of DIRS) {
        const bit = orientBit(headingOf(di, dj));
        if (!(mu & bit)) continue;
        let v = this.levelAt(iu + di, ju + dj, yu, this.step);
        if (v < 0) v = this.levelAt(iu + di, ju + dj, yu - this.drop / 2, this.drop / 2);
        if (v >= 0 && this.nodes[v][3] & bit && !seen.has(v) && !this.closed?.[v]) { seen.add(v); queue.push(v); }
      }
      for (const [v, dy, d, j] of this.jumpsFrom[u]) {
        if (dy <= limits.maxUp && d <= limits.reach && !seen.has(v) && !this.closed?.[v] && !this.closedJumps?.[j]) { seen.add(v); queue.push(v); }
      }
    }
    return [...seen];
  }

  // Walks become straight lines where the ground allows; jumps stay as they are.
  simplify(points, blocked) {
    const out = [points[0]];
    let k = 0;
    while (k < points.length - 1) {
      let e = k + 1;
      if (!points[e].jump) {
        while (e + 1 < points.length && !points[e + 1].jump && this.lineClear(points[k].p, points[e + 1].p, blocked)) e++;
      }
      out.push(points[e]);
      k = e;
    }
    return out;
  }

  lineClear(a, b, blocked = () => false) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (this.cell * 0.5));
    const bit = orientBit(headingOf(b.x - a.x, b.z - a.z));
    let y = a.y;
    for (let t = 1; t <= n; t++) {
      const x = a.x + ((b.x - a.x) * t) / n, z = a.z + ((b.z - a.z) * t) / n;
      const id = this.levelAt(Math.round((x - this.x0) / this.cell), Math.round((z - this.z0) / this.cell), y, this.step);
      if (id < 0 || this.closed?.[id] || !(this.nodes[id][3] & bit) || blocked(x, this.nodes[id][2], z)) return false;
      y = this.nodes[id][2];
    }
    return true;
  }
}
