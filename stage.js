// The stage: one painted scene seen side on, the walkable levels in it, the
// light, the weather and the few things drawn over the painting.
// World units are pixels of the painting at its generated size (scene.w x scene.h).
const AGES = { kitten: 0, young: 1, adult: 2 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cam = { x: 0, y: 0, top: 0, left: 0 };
    this.props = new Map();
    this.shadows = [];
    this.glows = [];
    this.flakes = [];
    this.marker = null;
    this.hand = null;
    this.actors = [];
    this.targets = [];
    this.dest = null;
    this.fore = null;
    this.snow = 0;
    this.wind = 0;
    this.wash = null;
    this.darkCanvas = document.createElement('canvas');
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(innerWidth * this.dpr);
    this.canvas.height = Math.round(innerHeight * this.dpr);
    this.darkCanvas.width = Math.ceil(this.canvas.width / 2);
    this.darkCanvas.height = Math.ceil(this.canvas.height / 2);
  }

  // def: { w, h, img, view, levels, links, grade, dark, strip }
  setScene(def) {
    this.def = def;
    this.props.clear();
    this.shadows = [];
    this.glows = (def.glows || []).map((g) => ({ ...g, a: g.a ?? 1, now: g.on === false ? 0 : g.a ?? 1 }));
    this.marker = null;
    this.hand = null;
    this.actors = [];
    this.targets = [];
    this.dest = null;
    this.fore = null;
    this.dark = def.dark || 0;
    this.darkTo = this.dark;
    this.grade = def.grade || {};
    this.snow = def.snow || 0;
    this.catLight = def.catLight || 0;
    this.darkColor = def.darkColor || '6,9,22';
    this.overlay = null;
    this.wash = null;
    this.ripples = [];
    if (def.strip) {
      // Pages are laid at the shape of the album's pop-up images (3:2).
      const w = def.h * 1.5;
      this.pages = def.strip.map((pg, i) => ({ ...pg, x: i * w, w }));
      def.w = this.pages.length * w;
    }
    this.cam.snap = true;
  }

  get viewH() { return this.def.view; }
  get viewW() { return this.def.view * (this.canvas.width / this.canvas.height); }
  get scale() { return this.canvas.height / this.def.view; }

  toScreen(x, y) { return [(x - this.cam.left) * this.scale, (y - this.cam.top) * this.scale]; }
  toWorld(sx, sy) { return [sx * this.dpr / this.scale + this.cam.left, sy * this.dpr / this.scale + this.cam.top]; }

  follow(x, y, dt) {
    const d = this.def, vw = this.viewW, vh = this.viewH;
    const tx = clamp(x - vw / 2 + (this.lead || 0), 0, Math.max(0, d.w - vw));
    const ty = clamp(y - vh * (this.def.catAt ?? 0.66), 0, Math.max(0, d.h - vh));
    if (this.cam.snap) { this.cam.left = tx; this.cam.top = ty; this.cam.snap = false; }
    this.cam.left = damp(this.cam.left, tx, 2.6, dt);
    this.cam.top = damp(this.cam.top, ty, 2.2, dt);
    if (d.w < vw) this.cam.left = (d.w - vw) / 2;
  }

  // ------------------------------------------------------------ walking
  level(id) { return this.def.levels.find((l) => l.id === id); }

  // The level a tap means: the nearest walkable line at or below the point.
  levelAt(x, y) {
    let best = null, bestD = Infinity;
    for (const l of this.def.levels) {
      if (x < l.x0 - 30 || x > l.x1 + 30) continue;
      const d = y <= l.y + 12 ? (l.y - y) : (y - l.y) * 3;
      if (d < bestD) { bestD = d; best = l; }
    }
    return best;
  }

  // Steps from (level a, x) to (level b, tx) for a cat of this age, or null.
  plan(a, x, b, tx, age) {
    const rank = AGES[age];
    const links = (this.def.links || []).flatMap((k) => [k, { a: k.b, b: k.a, ax: k.bx, bx: k.ax, min: k.min, down: !k.down ? false : 'rev' }]);
    const prev = new Map([[a, null]]), queue = [a];
    while (queue.length) {
      const cur = queue.shift();
      if (cur === b) break;
      for (const k of links) {
        if (k.a !== cur || prev.has(k.b)) continue;
        if (AGES[k.min || 'kitten'] > rank) continue;
        if (k.down === 'rev') continue;
        prev.set(k.b, k);
        queue.push(k.b);
      }
    }
    if (!prev.has(b)) return null;
    const hops = [];
    for (let k = prev.get(b); k; k = prev.get(k.a)) hops.unshift(k);
    const steps = [];
    for (const k of hops) { steps.push({ walk: k.ax }); steps.push({ jump: k.b, x: k.bx }); }
    const L = this.level(b);
    steps.push({ walk: clamp(tx, L.x0, L.x1) });
    return steps;
  }

  // ------------------------------------------------------------ drawing
  render(cat, dt, time) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height, s = this.scale, d = this.def;
    c.fillStyle = d.bg || '#120d09';
    c.fillRect(0, 0, W, H);
    if (d.strip) this.drawStrip();
    else if (d.img) {
      const k = d.img.width / d.w;
      c.drawImage(d.img, this.cam.left * k, this.cam.top * k, this.viewW * k, this.viewH * k, 0, 0, W, H);
    }
    for (const sh of this.shadows) this.drawShadow(sh);
    for (const p of this.props.values()) if (p.visible !== false) this.drawProp(p, time);
    if (this.extra) this.extra(c, this, time);
    // Back to front: actors behind the cat, the cat, actors in front, the
    // hand, and whatever stands between all of them and us (cage bars).
    for (const a of this.actors) if (!a.front && !a.hidden) a.draw(c, this);
    cat?.draw(c, this);
    for (const a of this.actors) if (a.front && !a.hidden) a.draw(c, this);
    if (this.hand) this.drawHand(this.hand);
    if (this.fore) this.fore(c, this, time);
    if (this.dest) this.drawDest(this.dest, dt);
    if (this.marker) this.drawMarker(this.marker, time);
    this.drawGrade(dt);
    this.drawLights(dt, cat);
    this.drawTargets(time);
    this.drawRipples(dt);
    if (this.snow > 0) this.drawSnow(dt, time);
    if (this.wash) { c.fillStyle = this.wash; c.fillRect(0, 0, W, H); }
    if (this.overlay?.a > 0) { c.globalAlpha = this.overlay.a; c.drawImage(this.overlay.img, 0, 0, W, H); c.globalAlpha = 1; }
  }

  // The current frame, kept to dissolve from.
  snapshot() {
    const t = document.createElement('canvas');
    t.width = this.canvas.width;
    t.height = this.canvas.height;
    t.getContext('2d').drawImage(this.canvas, 0, 0);
    return t;
  }

  // A soft ring where a tap landed.
  ripple(x, y, warm = false) { this.ripples.push({ x, y, t: 0, warm }); }

  drawRipples(dt) {
    const c = this.ctx, s = this.scale;
    this.ripples = this.ripples.filter((r) => (r.t += dt) < 1.4);
    for (const r of this.ripples) {
      const [x, y] = this.toScreen(r.x, r.y), u = r.t / 1.4;
      c.strokeStyle = r.warm ? `rgba(255,222,170,${0.75 * (1 - u)})` : `rgba(255,250,240,${0.8 * (1 - u)})`;
      c.lineWidth = (2.4 - 1.6 * u) * this.dpr;
      c.beginPath();
      c.ellipse(x, y, (10 + 46 * u) * s * 0.5, (4 + 16 * u) * s * 0.5, 0, 0, 7);
      c.stroke();
    }
  }

  // Chapter 5: the album's pop-up pages side by side, each with its memory in its frame.
  drawStrip() {
    const c = this.ctx, s = this.scale, top = (0 - this.cam.top) * s, h = this.def.h * s;
    for (const p of this.pages) {
      const x = (p.x - this.cam.left) * s, w = p.w * s;
      if (x > this.canvas.width || x + w < 0) continue;
      if (p.img) c.drawImage(p.img, x, top, w, h);
      else { c.fillStyle = '#f7f4ee'; c.fillRect(x, top, w, h); }
      if (!p.photo || !p.frame) continue;
      const [fx, fy, fw, fh] = p.frame, rx = x + fx * w, ry = top + fy * h, rw = fw * w, rh = fh * h, b = 4 * this.dpr;
      c.fillStyle = '#fbf8f1';
      c.fillRect(rx - b, ry - b, rw + 2 * b, rh + 2 * b);
      const im = p.photo, k = Math.max(rw / im.width, rh / im.height), sw = rw / k, sh = rh / k;
      c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, rx, ry, rw, rh);
    }
  }

  drawProp(p, time) {
    const c = this.ctx, s = this.scale, [x, y] = this.toScreen(p.x, p.y);
    const h = p.h * s, w = h * (p.img.width / p.img.height);
    if (p.glow) {
      const r = Math.max(w, h) * 0.95, a = 0.45 + 0.25 * Math.sin(time * 3);
      const g = c.createRadialGradient(x, y - h / 2, 0, x, y - h / 2, r);
      g.addColorStop(0, `rgba(255,226,160,${a})`);
      g.addColorStop(1, 'rgba(255,200,120,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - h / 2 - r, 2 * r, 2 * r);
    }
    c.drawImage(p.img, x - w / 2, y - h, w, h);
  }

  // People in this game stay far: they show as their shadows on the wall. The
  // silhouette is kept small and drawn large, so the scaling itself softens it.
  drawShadow(sh) {
    if (!sh.soft) {
      const t = document.createElement('canvas');
      t.height = sh.h > 600 ? 260 : 120;
      t.width = Math.round(t.height * (sh.img.width / sh.img.height));
      const g = t.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(sh.img, 0, 0, t.width, t.height);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#2b1a10';
      g.fillRect(0, 0, t.width, t.height);
      sh.soft = t;
    }
    const c = this.ctx, s = this.scale, [x, y] = this.toScreen(sh.x, sh.y);
    const h = sh.h * s, w = h * (sh.img.width / sh.img.height);
    c.save();
    c.globalAlpha = (sh.alpha ?? 0.3) * (sh.fade ?? 1);
    c.translate(x, y);
    if (sh.flip) c.scale(-1, 1);
    c.drawImage(sh.soft, -w / 2, -h, w, h);
    c.restore();
  }

  // Soft round lights and the vignette are drawn once, small, and scaled up each frame.
  sprite(key, paint, size = 128) {
    this.sprites ||= new Map();
    let t = this.sprites.get(key);
    if (!t) {
      t = document.createElement('canvas');
      t.width = size;
      t.height = Array.isArray(paint) ? paint[1] : size;
      (Array.isArray(paint) ? paint[0] : paint)(t.getContext('2d'), t.width, t.height);
      this.sprites.set(key, t);
    }
    return t;
  }

  glowSprite(color) {
    return this.sprite('glow ' + color, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, color.replace('A', '0.55'));
      gr.addColorStop(1, color.replace('A', '0'));
      g.fillStyle = gr;
      g.fillRect(0, 0, w, w);
    });
  }

  // The hand reaches in from the right edge of the screen, palm up.
  drawHand(h) {
    const c = this.ctx, s = this.scale, sp = h.sprite, [x, y] = this.toScreen(h.x, h.y);
    const fh = h.h * s * (h.grow ?? 1), k = fh / sp.fh, fw = sp.fw * k, f = h.frame | 0;
    c.drawImage(sp.img, f * sp.fw, 0, sp.fw, sp.fh, x - fw * 0.18, y - fh * 0.62, fw, fh);
  }

  // Where a tap sent the cat: a small warm spot on the surface, fading in.
  drawDest(d, dt) {
    const c = this.ctx, s = this.scale, [x, y] = this.toScreen(d.x, d.y);
    d.t = (d.t || 0) + dt;
    const a = Math.min(1, d.t * 4) * 0.55, rx = 22 * s * (d.k || 1), ry = rx * 0.32;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = a;
    c.drawImage(this.glowSprite('rgba(255,226,170,A)'), x - rx, y - ry, 2 * rx, 2 * ry);
    c.restore();
  }

  // Things the player can tap glow and breathe; a paw marks "touch twice".
  // One off the screen gets an arrow at the edge pointing its way.
  drawTargets(time) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height, d = this.dpr;
    for (const t of this.targets) {
      if (t.hidden) continue;
      const [wx, wy] = t.at ? t.at() : [t.x, t.y];
      const [x, y] = this.toScreen(wx, wy);
      const r = (t.ring || 30) * d * (1 + 0.06 * Math.sin(time * 3)) * (1 + 0.25 * (t.bump || 0));
      t.bump = Math.max(0, (t.bump || 0) - 0.06);
      if (x < -r || x > W + r || y < -r || y > H + r) { this.drawArrow(x, y, time); continue; }
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.5;
      c.drawImage(this.glowSprite('rgba(255,214,150,A)'), x - r * 2, y - r * 2, r * 4, r * 4);
      c.restore();
      const u = (time * 0.6 + (t.phase || 0)) % 1;
      c.lineWidth = 2 * d;
      c.strokeStyle = 'rgba(255,240,210,.85)';
      c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
      c.strokeStyle = `rgba(255,232,190,${0.6 * (1 - u)})`;
      c.beginPath(); c.arc(x, y, r * (1 + 0.9 * u), 0, 7); c.stroke();
      if (t.paw) this.drawPaw(x, y, r * 0.62, 'rgba(255,246,230,.95)');
    }
  }

  drawPaw(x, y, r, color) {
    const c = this.ctx;
    c.fillStyle = color;
    c.beginPath(); c.ellipse(x, y + r * 0.28, r * 0.42, r * 0.36, 0, 0, 7); c.fill();
    for (const [dx, dy, rr] of [[-0.5, -0.12, 0.17], [-0.18, -0.42, 0.18], [0.18, -0.42, 0.18], [0.5, -0.12, 0.17]]) {
      c.beginPath(); c.ellipse(x + dx * r, y + dy * r, rr * r, rr * r * 1.25, 0, 0, 7); c.fill();
    }
  }

  drawArrow(x, y, time) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height, d = this.dpr, m = 34 * d;
    const cx = W / 2, cy = H / 2, ang = Math.atan2(y - cy, x - cx);
    const k = Math.min((W / 2 - m) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(ang) || 1e-6));
    const ax = cx + Math.cos(ang) * k, ay = cy + Math.sin(ang) * k, bob = Math.sin(time * 4) * 4 * d;
    c.save();
    c.translate(ax + Math.cos(ang) * bob, ay + Math.sin(ang) * bob);
    c.rotate(ang);
    c.fillStyle = 'rgba(40,26,14,.45)';
    c.beginPath(); c.arc(0, 0, 18 * d, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,236,200,.95)';
    c.beginPath(); c.moveTo(10 * d, 0); c.lineTo(-6 * d, -8 * d); c.lineTo(-6 * d, 8 * d); c.closePath(); c.fill();
    c.restore();
  }

  drawMarker(m, time) {
    const c = this.ctx, s = this.scale, [x, y] = this.toScreen(m.x, m.y);
    const r = 26 * this.dpr * (1 + 0.08 * Math.sin(time * 2.4));
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,253,240,1)');
    g.addColorStop(0.18, 'rgba(255,236,196,.95)');
    g.addColorStop(0.45, 'rgba(255,210,140,.35)');
    g.addColorStop(1, 'rgba(255,190,110,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
    const ring = (time * 0.6) % 1;
    c.strokeStyle = `rgba(255,230,180,${0.6 * (1 - ring)})`;
    c.lineWidth = 1.5 * this.dpr;
    c.beginPath();
    c.arc(x, y, r * (0.6 + ring), 0, 7);
    c.stroke();
  }

  drawGrade() {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height, g = this.grade;
    if (g.mul) { c.globalCompositeOperation = 'multiply'; c.fillStyle = g.mul; c.fillRect(0, 0, W, H); }
    if (g.screen) { c.globalCompositeOperation = 'screen'; c.fillStyle = g.screen; c.fillRect(0, 0, W, H); }
    c.globalCompositeOperation = 'source-over';
    if (g.vignette) {
      const vw = 256, vh = Math.round((256 * H) / W);
      c.drawImage(this.sprite(`vignette ${g.vignette} ${vh}`, [(v, w, h) => {
        const gr = v.createRadialGradient(w / 2, h * 0.55, h * 0.35, w / 2, h * 0.55, Math.hypot(w, h) * 0.62);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(1, `rgba(12,6,2,${g.vignette})`);
        v.fillStyle = gr;
        v.fillRect(0, 0, w, h);
      }, vh], vw), 0, 0, W, H);
    }
  }

  // Warm lamps glow; in the dark, only their pools (and the cat's own edge) show.
  drawLights(dt, cat) {
    const c = this.ctx, s = this.scale, W = this.canvas.width, H = this.canvas.height;
    this.dark = damp(this.dark, this.darkTo, 0.8, dt);
    for (const g of this.glows) g.now = damp(g.now, g.on === false ? 0 : g.a, 1.2, dt);
    if (this.dark > 0.01) {
      const D = this.darkCanvas, dc = D.getContext('2d'), k = D.width / W;
      dc.globalCompositeOperation = 'source-over';
      dc.clearRect(0, 0, D.width, D.height);
      dc.fillStyle = `rgba(${this.darkColor},${this.dark})`;
      dc.fillRect(0, 0, D.width, D.height);
      dc.globalCompositeOperation = 'destination-out';
      // Lamps, the window, the phone; and at night the cat's own small light.
      const holes = this.glows.filter((g) => g.hole && g.now > 0.01);
      if (cat && this.catLight > 0) holes.push({ x: cat.x, y: cat.y - cat.H * 0.45, r: cat.H * 1.7, now: this.catLight, holeK: 1 });
      const hole = this.sprite('hole', (g, w) => {
        const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        gr.addColorStop(0, 'rgba(0,0,0,0.95)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, w);
      });
      for (const g of holes) {
        const [x, y] = this.toScreen(g.x, g.y), r = g.r * s * k * (g.holeK || 1.4);
        dc.globalAlpha = Math.min(1, g.now);
        dc.drawImage(hole, x * k - r, y * k - r, 2 * r, 2 * r);
      }
      dc.globalAlpha = 1;
      c.drawImage(D, 0, 0, W, H);
    }
    c.globalCompositeOperation = 'lighter';
    for (const g of this.glows) {
      if (g.now < 0.01) continue;
      const [x, y] = this.toScreen(g.x, g.y), r = g.r * s;
      c.globalAlpha = Math.min(1, g.now);
      c.drawImage(this.glowSprite(g.color), x - r, y - r, 2 * r, 2 * r);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }

  drawSnow(dt, time) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
    const want = Math.round(260 * this.snow);
    while (this.flakes.length < want) this.flakes.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7, p: Math.random() * 6 });
    this.flakes.length = Math.min(this.flakes.length, want);
    // Soft flakes: a small round gradient, nearer flakes larger, brighter and faster.
    const flake = this.sprite('flake', (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.4, 'rgba(250,252,255,.8)');
      gr.addColorStop(1, 'rgba(240,246,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, w);
    }, 32);
    for (const f of this.flakes) {
      f.y += (30 + 70 * f.z) * dt * this.dpr;
      f.x += (Math.sin(time * 0.8 + f.p) * 12 - this.wind * 260 * f.z) * dt * this.dpr;
      if (f.y > H) { f.y = -4; f.x = Math.random() * W; }
      if (f.x < -10) f.x = W + 10; else if (f.x > W + 10) f.x = -10;
      const r = (1.6 + 4.4 * f.z * f.z) * this.dpr;
      c.globalAlpha = 0.3 + 0.6 * f.z;
      c.drawImage(flake, f.x - r, f.y - r, 2 * r, 2 * r);
    }
    c.globalAlpha = 1;
  }
}
