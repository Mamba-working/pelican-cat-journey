// 猫的旅程: boot, the frame loop, input, and the API the chapters are written in.
import { Stage } from './stage.js';
import { Cat, SISTER } from './cat.js';
import { Album } from './album.js';
import { Sound } from './sound.js';
import { PAGES, ITEMS, SCENES, LIGHT, CHAPTERS, FIRST_BACK } from './story.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const AUTO = params.has('auto');
const FAST = AUTO ? Number(params.get('speed') || 3) : 1;
const wait = (s) => new Promise((r) => setTimeout(r, (s * 1000) / FAST));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (u) => u * u * (3 - 2 * u);

// ---------------------------------------------------------------- saving
const SAVE_KEY = 'cat-journey-2d';
const save = (() => {
  let data = {};
  try { data = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch {}
  data.store = () => { try { const { store, ...rest } = data; localStorage.setItem(SAVE_KEY, JSON.stringify(rest)); } catch {} };
  return data;
})();

// ---------------------------------------------------------------- assets
const images = {};
function loadImage(src) {
  return images[src] ||= new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

const sound = new Sound();
const stage = new Stage($('stage'));
let sprites = {}, cat, album, figureImgs = {}, itemImgs = {}, hugFrames = [];

async function boot() {
  const meta = await (await fetch('assets/sprites/sprites.json')).json();
  await Promise.all(Object.entries(meta).map(async ([name, m]) => {
    sprites[name] = { ...m, img: await loadImage(`assets/sprites/${name}.webp`), kitten: name.startsWith('k') };
  }));
  for (const [k, it] of Object.entries(ITEMS)) itemImgs[k] = await loadImage(it.src);
  for (const who of ['lin', 'wu']) figureImgs[who] = await loadImage(`assets/figures/${who}-stand.png`);
  figureImgs.suitcase = await loadImage('assets/items/suitcase.webp');
  figureImgs.durian = await loadImage('assets/items/durian.webp');
  hugFrames = Array.from({ length: 6 }, (_, i) => `assets/album/hug-${i}.webp`);
  await Promise.all(Object.values(SCENES).map((s) => loadImage(s.img)));
  cat = new Cat(sprites, sound);
  const albumVideo = document.createElement('video');
  albumVideo.playsInline = true;
  albumVideo.preload = 'auto';
  Object.assign(albumVideo.style, { position: 'fixed', zIndex: 60, display: 'none', background: '#000', borderRadius: '2px' });
  document.body.appendChild(albumVideo);
  album = new Album(PAGES, { sound, items: ITEMS, hug: hugFrames, save, firstBack: FIRST_BACK, video: albumVideo, wait, auto: AUTO });
  album.say = (t, s) => say(t, s ?? 2.6);
  // Album images load in the background.
  PAGES.forEach((p) => { if (p.photo) loadImage(p.photo); if (p.pop) loadImage(p.pop); p.stills?.forEach(loadImage); });
  hugFrames.forEach(loadImage);
  $('loading').textContent = '';
  titleScreen();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- HUD
let captionTimer = 0;
function say(text, seconds = 3) {
  const el = $('caption');
  el.textContent = text;
  el.classList.toggle('show', Boolean(text));
  clearTimeout(captionTimer);
  if (text && seconds) captionTimer = setTimeout(() => el.classList.remove('show'), (seconds * 1000) / FAST);
}
function hint(text) { $('hint').textContent = text; $('hint').classList.toggle('show', Boolean(text)); }

function card(t1, t2, t3, white = false) {
  const el = $('card');
  el.classList.toggle('white', white);
  el.querySelector('.t1').textContent = t1 || '';
  el.querySelector('.t2').textContent = t2 || '';
  el.querySelector('.t3').textContent = t3 || '';
  el.classList.add('show');
  const len = (t2 || '').length + (t3 || '').length;
  return new Promise((resolve) => {
    let done = false;
    const end = () => { if (done) return; done = true; el.onclick = null; el.classList.remove('show'); setTimeout(resolve, 900 / FAST); };
    setTimeout(() => { el.onclick = end; }, 900 / FAST);
    setTimeout(end, ((2.4 + len * 0.13) * 1000) / FAST);
  });
}

function fade(on, seconds = 1.2, white = false) {
  const el = $('fade');
  el.style.transitionDuration = seconds / FAST + 's';
  el.classList.toggle('white', white);
  el.classList.toggle('on', on);
}

// A cutscene: black bars come in, and taps wait until it is over.
function cut(on) { document.body.classList.toggle('cut', on); }
const cutting = () => document.body.classList.contains('cut');

async function film(src, line = '') {
  const el = $('film'), v = el.querySelector('video');
  sound.duck(true);
  v.src = src;
  el.querySelector('.line').textContent = '';
  el.classList.add('show');
  v.muted = false;
  try { await v.play(); } catch { v.muted = true; await v.play().catch(() => {}); }
  if (AUTO) v.playbackRate = Math.min(4, FAST * 2);
  setTimeout(() => { el.querySelector('.line').textContent = line; }, 600 / FAST);
  await new Promise((resolve) => {
    let done = false;
    const end = () => { if (done) return; done = true; el.onclick = null; resolve(); };
    v.onended = end;
    setTimeout(() => { el.onclick = end; }, 1200);
    setTimeout(end, ((v.duration || 12) * 1000 + 1500) / (AUTO ? Math.min(4, FAST * 2) : 1));
  });
  el.classList.remove('show');
  sound.duck(false);
  v.pause();
  await wait(0.8);
}

// ---------------------------------------------------------------- targets
// Things in the world the player can tap: they glow, and tapping one calls
// its onTap at once (the cat sets off, touches it, picks it up...).
function target(spec) { const t = { ring: 30, ...spec }; stage.targets.push(t); return t; }
function untarget(t) { if (t) { t.onTap = null; stage.targets = stage.targets.filter((x) => x !== t); } }
const spot = (t) => (t.at ? t.at() : [t.x, t.y]);

// Resolves on the player's next tap on t.
function tapOn(t) {
  t.hidden = false;
  return new Promise((resolve) => {
    t.onTap = () => { t.onTap = null; resolve(); };
    if (AUTO) setTimeout(() => t.onTap?.(), 900 / FAST);
  });
}

// The player touches t twice; each touch runs each(n) before the next is taken.
async function touchTwice(t, each) {
  t.paw = true;
  for (let n = 1; n <= 2; n++) { await tapOn(t); await each(n); }
  t.paw = false;
}

function hitTarget(sx, sy) {
  const d = stage.dpr;
  let best = null, bd = Infinity;
  for (const t of stage.targets) {
    if (t.hidden || !t.onTap) continue;
    const [x, y] = stage.toScreen(...spot(t));
    const dist = Math.hypot(x / d - sx, y / d - sy), r = Math.max(48, (t.ring || 30) * 1.8);
    if (dist < r && dist < bd) { bd = dist; best = t; }
  }
  return best;
}

// ---------------------------------------------------------------- moving
let free = false, fetchWant = null, reachWant = null, stripRun = null, camHold = null;

// Send the cat to a point on a level, marking where it is going; null if it cannot get there.
function go(levelId, x) {
  const L = stage.level(levelId);
  if (!L) return null;
  x = clamp(x, L.x0, L.x1);
  const p = cat.goTo(stage, levelId, x);
  if (!p) return null;
  const d = { x, y: L.y, k: cat.scale };
  stage.dest = d;
  p.then(() => { if (stage.dest === d) stage.dest = null; });
  return p;
}

function balk(wx) {
  cat.dir = Math.sign(wx - cat.x) || cat.dir;
  say(cat.age === 'adult' ? '那里上不去。' : '还太小了，跳不上去。', 2);
}

// ---------------------------------------------------------------- the world
function setScene(id, lightName) {
  const base = SCENES[id];
  const L = LIGHT[lightName] || {};
  stage.setScene({ ...base, img: null, ...L, grade: L.grade || base.grade, glows: L.glows || base.glows });
  const def = stage.def;
  images[base.img].then((im) => { def.img = im; });
  stage.extra = null;
  cat.scale = base.catScale || 1;
  cat.surface = base.surface || 'wood';
  cat.hidden = false;
}

function setLight(name) {
  const L = LIGHT[name];
  stage.grade = L.grade || {};
  stage.glows = (L.glows || []).map((g) => ({ ...g, now: 0 }));
  stage.darkTo = L.dark || 0;
  stage.catLight = L.catLight || 0;
}

// A drawing that plays on its own (the two kittens asleep), placed in the world.
function sprite(name, x, y, H, dir = 1) {
  const sp = sprites[name];
  return {
    x, y, H, dir, alpha: 1, t: 0,
    update(dt) { this.t += dt; },
    draw(c, st) {
      const f = Math.floor(this.t * sp.fps) % sp.n, k = (this.H / 200) * st.scale, w = sp.fw * k, h = sp.fh * k;
      const [sx, sy] = st.toScreen(this.x, this.y);
      c.save();
      c.globalAlpha = this.alpha;
      c.fillStyle = 'rgba(40,22,10,.28)';
      c.beginPath(); c.ellipse(sx, sy + k, w * 0.36, 8 * k, 0, 0, 7); c.fill();
      c.translate(sx, sy + 4 * k);
      if (this.dir < 0) c.scale(-1, 1);
      c.drawImage(sp.img, f * sp.fw, 0, sp.fw, sp.fh, -w / 2, -h, w, h);
      c.restore();
    }
  };
}

// The cage door, seen from inside: bars between us and the kittens, a little
// nearer than the cage so they slide a touch faster when the camera moves.
// The door's panel swings open on its right hinge.
function cageFront({ door = [1040, 1700], gap = 64 } = {}) {
  const state = { open: 0 };
  const bar = document.createElement('canvas');
  bar.width = 24; bar.height = 4;
  const g = bar.getContext('2d'), gr = g.createLinearGradient(0, 0, 24, 0);
  gr.addColorStop(0, 'rgba(46,30,18,0)');
  gr.addColorStop(0.22, 'rgba(58,40,24,.9)');
  gr.addColorStop(0.48, 'rgba(196,160,112,.95)');
  gr.addColorStop(0.62, 'rgba(104,74,44,.95)');
  gr.addColorStop(0.85, 'rgba(46,30,18,.85)');
  gr.addColorStop(1, 'rgba(46,30,18,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 24, 4);
  const rail = document.createElement('canvas');
  rail.width = 4; rail.height = 24;
  const r = rail.getContext('2d'), rr = r.createLinearGradient(0, 0, 0, 24);
  rr.addColorStop(0, 'rgba(46,30,18,0)');
  rr.addColorStop(0.3, 'rgba(70,48,28,.92)');
  rr.addColorStop(0.5, 'rgba(204,168,118,.95)');
  rr.addColorStop(0.75, 'rgba(70,48,28,.92)');
  rr.addColorStop(1, 'rgba(46,30,18,0)');
  r.fillStyle = rr;
  r.fillRect(0, 0, 4, 24);
  stage.fore = (c, st) => {
    const W = st.canvas.width, H = st.canvas.height, sF = st.scale * 1.08;
    const cx = st.cam.left + st.viewW / 2, cy = st.cam.top + st.viewH / 2;
    const X = (x) => W / 2 + (x - cx) * sF, Y = (y) => H / 2 + (y - cy) * sF;
    const bw = 13 * sF, top = Y(-6), bottom = Y(736);
    // The fixed bars, left and right of the door.
    for (let x = -260; x < st.def.w + 260; x += gap) {
      if (x > door[0] - gap * 0.5 && x < door[1] + gap * 0.5) continue;
      c.drawImage(bar, X(x) - bw / 2, top, bw, bottom - top);
    }
    for (const y of [10, 714]) c.drawImage(rail, X(-260), Y(y) - 9 * sF, X(st.def.w + 260) - X(-260), 18 * sF);
    // The door: its frame and bars turn away about the hinge as it opens.
    const a = state.open * Math.PI * 0.56, cos = Math.cos(a), grow = 1 + 0.35 * Math.sin(a);
    if (state.open < 0.999) {
      c.save();
      c.globalAlpha = 1 - 0.65 * state.open;
      const hx = X(door[1]);
      const px = (x) => hx - (hx - X(x)) * cos * grow;
      const ty = Y(40) - (Y(40) - H / 2) * (grow - 1), by = Y(690) + (Y(690) - H / 2) * (grow - 1);
      for (let x = door[0]; x <= door[1] + 1; x += gap) {
        const edge = x === door[0] || x >= door[1] - 1;
        const w = (edge ? 20 : 13) * sF * grow * Math.max(0.35, cos);
        c.drawImage(bar, px(x) - w / 2, ty - 8 * sF, w, by - ty + 16 * sF);
      }
      for (const y of [ty, by]) c.drawImage(rail, Math.min(px(door[0]), hx), y - 10 * sF, Math.abs(hx - px(door[0])), 20 * sF);
      c.restore();
    }
  };
  return state;
}

const G = {
  sound, wait, say, hint, card, cut, target, untarget, tapOn, touchTwice, go,
  get cat() { return cat; },
  album: () => album,
  music: (n) => sound.music(n),
  scene: setScene,
  light: setLight,
  chapter: (t) => { $('chapter').textContent = t; },
  quiet: (on) => document.body.classList.toggle('quiet', on),
  free: (on) => { free = on; },
  black: (on, s = 1.2) => fade(on, s),
  fade,
  view: (v) => { stage.def.view = v; stage.cam.snap = true; },
  place(levelId, x, dir = 1) { const L = stage.level(levelId); cat.place(L, x, dir); stage.cam.snap = true; },
  whiteCard: (a, b) => card(a, b, '', true),
  film,
  clock: (on) => sound.loop('clock', on, 0.35),
  night: (d) => { stage.darkTo = d; },
  glowOn: (i) => { const g = stage.glows[i]; if (g) g.on = true; },
  phone: (on) => { const g = stage.glows.find((x) => x.id === 'phone'); if (g) g.on = on; },
  ripple: (x, y, warm) => stage.ripple(x, y, warm),
  // Another cat (the sister) walking along a level.
  walk: (a, levelId, x) => a.goTo(stage, levelId, x) || Promise.resolve(false),
  glow: (g) => { const o = { a: 1, ...g, now: 0 }; stage.glows.push(o); return o; },
  grade: (g) => { stage.grade = g; },
  clearCage() { stage.fore = null; stage.extra = null; stage.shadows = []; stage.hand = null; stage.actors = []; },
  // Hold the camera on a point (or let it follow the cat again with null).
  frame(x, y, view) { camHold = x === null ? null : { x, y, view: view ?? stage.def.view }; },
  async pan(x, y, view, seconds = 1.5) {
    const from = camHold || { x: stage.cam.left + stage.viewW / 2, y: stage.cam.top + stage.viewH / 2, view: stage.def.view };
    camHold = { ...from };
    const n = Math.max(1, Math.round(seconds * 40));
    for (let i = 1; i <= n; i++) {
      const u = ease(i / n);
      camHold.x = from.x + (x - from.x) * u;
      camHold.y = from.y + (y - from.y) * u;
      camHold.view = from.view + ((view ?? from.view) - from.view) * u;
      await wait(1 / 40);
    }
  },

  // Wait until the cat is at a place. Tapping the target (if any) sends it there.
  reach(levelId, x, radius = 40, t = null) {
    if (t) { t.hidden = false; t.onTap = () => { if (!go(levelId, x)) balk(x); }; }
    if (AUTO) go(levelId, x);
    return new Promise((resolve) => { reachWant = { levelId, x, radius, resolve, t }; });
  },

  // The sister: a Cat of her own, with her own drawings.
  sister(levelId, x, dir = -1) {
    const s = new Cat(sprites, sound, { map: SISTER, surface: cat.surface });
    s.scale = cat.scale;
    s.place(stage.level(levelId), x, dir);
    stage.actors.push(s);
    return s;
  },
  actor(a) { stage.actors.push(a); return a; },
  drop(a) { stage.actors = stage.actors.filter((x) => x !== a); },
  sprite,

  // Two eyes in the dark of the little house's doorway, blinking.
  peek(on, x = 525, y = 440) {
    if (!on) { stage.extra = null; return; }
    let next = 1.5, shut = 0;
    stage.extra = (c, st, time) => {
      if (time > next) { shut = time + 0.14; next = time + 2.2 + Math.random() * 2.4; }
      const open = time < shut ? 0.12 : 1, s = (st.scale * cat.scale) / 2 * 1.7;
      for (const dx of [-12, 12]) {
        const [ex, ey] = st.toScreen(x + (dx * cat.scale) / 2, y);
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.35 * open;
        c.drawImage(st.glowSprite('rgba(210,230,140,A)'), ex - 14 * s, ey - 14 * s, 28 * s, 28 * s);
        c.restore();
        c.fillStyle = 'rgba(206,224,128,.95)';
        c.beginPath(); c.ellipse(ex, ey, 5.2 * s, 6 * s * open, 0, 0, 7); c.fill();
        if (open > 0.5) {
          c.fillStyle = 'rgba(20,14,8,.95)';
          c.beginPath(); c.ellipse(ex, ey, 1.9 * s, 5 * s, 0, 0, 7); c.fill();
          c.fillStyle = 'rgba(255,255,240,.95)';
          c.beginPath(); c.arc(ex + 1.6 * s, ey - 2.2 * s, 1.3 * s, 0, 7); c.fill();
        }
      }
    };
  },

  cageFront,
  // Two people in front of the cage take some of the light.
  visitorsLight(on) {
    stage.darkColor = '34,20,10';
    stage.darkTo = on ? 0.2 : 0;
    for (const s of stage.shadows) s.alpha = on ? 0.5 : 0.22;
  },

  // Two people come to the cage: their shadows fall in from the front.
  async visitors(on = true) {
    if (!on) { stage.shadows = []; return; }
    const sh = [
      { img: figureImgs.lin, x: 820, y: 1160, h: 1100, alpha: 0.5, fade: 0 },
      { img: figureImgs.wu, x: 1360, y: 1200, h: 1160, alpha: 0.5, fade: 0, flip: true }
    ];
    stage.shadows.push(...sh);
    G.visitorsLight(true);
    for (let i = 1; i <= 60; i++) { for (const s of sh) { s.fade = ease(i / 60); s.y -= 1.2; } if (i % 15 === 0) sound.paw('thud', 0.35); await wait(1 / 30); }
    // They crouch: the shadows sink a little.
    for (let i = 1; i <= 30; i++) { for (const s of sh) s.y += 2; await wait(1 / 30); }
  },

  // A hand reaches in from the right, palm up, and waits.
  hand(levelId, x, { h = 78, rise = 4 } = {}) {
    const L = stage.level(levelId);
    const hd = { sprite: sprites.hand, x: x + 520, y: L.y - rise, h, frame: 0 };
    stage.hand = hd;
    const fw = () => hd.sprite.fw * (hd.h / hd.sprite.fh) * (hd.grow ?? 1);
    const palm = () => [hd.x + 0.24 * fw(), hd.y - hd.h * 0.06 * (hd.grow ?? 1)];
    let entering = true;
    (async () => {
      for (let i = 1; i <= 88 && entering; i++) { hd.x = x + 520 * Math.pow(1 - i / 88, 3); await wait(1 / 40); }
      entering = false;
    })();
    return {
      hd, palm,
      // The hand slides under the cat, so it sits in the palm.
      async scoop(c) {
        entering = false;
        const x0 = hd.x, y0 = hd.y, x1 = c.x - 0.24 * fw(), y1 = c.y + hd.h * 0.06 + 4;
        for (let i = 1; i <= 36; i++) { const e = ease(i / 36); hd.x = x0 + (x1 - x0) * e; hd.y = y0 + (y1 - y0) * e; await wait(1 / 40); }
        await wait(0.3);
      },
      // Up (and, with grow, nearer to us), the cat sitting in the palm.
      async lift(c, dy = 81, grow = 0, seconds = 1.5) {
        const y0 = hd.y, n = Math.round(seconds * 40);
        for (let i = 1; i <= n; i++) {
          const e = ease(i / n);
          hd.y = y0 - dy * e;
          hd.grow = 1 + grow * e;
          c.grow = 1 + grow * e;
          [c.x, c.y] = palm();
          c.y += 3;
          await wait(1 / 40);
        }
      },
      // The fingers tap back twice: the answer.
      async answer() {
        for (let n = 1; n <= 2; n++) {
          hd.frame = 1; await wait(0.16);
          hd.frame = 2; sound.answer(n); stage.ripple(...palm(), true); await wait(0.26);
          hd.frame = 1; await wait(0.16);
        }
        hd.frame = 0;
      },
      remove() { stage.hand = null; }
    };
  },

  // Things to fetch: each glows; tap it and the cat goes to it.
  prop(id, itemKey, levelId, x, h) {
    const L = stage.level(levelId);
    const p = { id, item: itemKey, img: itemImgs[itemKey], x, y: L.y, level: levelId, h, glow: false };
    p.target = target({ at: () => [p.x, p.y - p.h * 0.5], ring: Math.max(22, h * 0.9), hidden: true });
    stage.props.set(id, p);
  },
  // Wait until the cat has picked up one of these; resolves with its id.
  fetchAny(ids) {
    for (const id of ids) {
      const p = stage.props.get(id);
      p.target.hidden = false;
      p.target.onTap = () => { if (!go(p.level, p.x)) balk(p.x); };
    }
    if (AUTO) { const p = stage.props.get(ids[0]); go(p.level, p.x); }
    return new Promise((resolve) => { fetchWant = { ids, resolve }; });
  },
  fetch(id) { return G.fetchAny([id]); },
  // The thing the cat just picked up opens its page in the album.
  async put(pageId) {
    const img = picked;
    picked = null;
    await album.place(pageId, img, $('albumBtn').getBoundingClientRect());
  },

  shadow(who, x, y, h, alpha) { stage.shadows.push({ img: figureImgs[who], x, y, h, alpha }); },

  suitcase() {
    if (!figureImgs.suitcase) return;
    const p = { id: 'suitcase', img: figureImgs.suitcase, x: 60, y: 642, h: 120, glow: false };
    stage.props.set('suitcase', p);
    (async () => { for (let i = 1; i <= 64; i++) { p.x = 60 + 230 * (1 - Math.pow(1 - i / 64, 3)); await wait(1 / 40); } })();
    sound.paw('thud', 0.3);
  },

  // A little joke: the durian on the floor, and the cat's opinion of it.
  durian() {
    if (!figureImgs.durian) return;
    stage.props.set('durian', { id: 'durian', img: figureImgs.durian, x: 470, y: 642, h: 40, glow: false, sniff: true });
  },

  // The album is given: the player opens it, develops the first photo, stands
  // its page up and watches; the photo's back is taped shut.
  albumFirst: () => album.first(),

  leaf: () => album.leaf().then(() => album.close()),

  // Chapter 5's world: the album's pages laid side by side, back to the first.
  // Each page shows its memory in its frame; the two blank pages after the first are the snow.
  strip() {
    const order = ['station', 'commute', 'tianai', 'hotel', 'friday', 'winter', 'computer', 'pretend', 'meet'];
    const pages = order.map((id) => PAGES.find((p) => p.id === id));
    stage.setScene({ w: 0, h: 724, view: 520, catAt: 0.7, strip: [...pages.map(() => ({})), {}, {}], levels: [], links: [], grade: { vignette: 0.35 } });
    pages.forEach((p, i) => {
      const pg = stage.pages[i];
      loadImage(p.pop).then((im) => { pg.img = im; });
      loadImage(p.flip ? hugFrames[hugFrames.length - 1] : p.photo).then((im) => { pg.photo = im; pg.frame = p.frame; });
    });
    stage.def.levels = [{ id: 'floor', y: 640, x0: 60, x1: stage.def.w - 40 }];
    stage.extra = null;
    cat.scale = 1;
    cat.surface = 'soft';
  },

  async runPages() {
    const pages = stage.pages, whiteAt = pages[pages.length - 2].x, endX = whiteAt + 900;
    stripRun = { endX };
    cat.running = true;
    let collapsed = false;
    while (!collapsed) {
      const p = clamp((cat.x - 300) / (whiteAt - 300), 0, 1);
      stage.wind = 0.2 + 0.6 * p;
      sound.wind(stage.wind);
      const w = clamp((cat.x - (whiteAt - 1400)) / 1400, 0, 1);
      stage.wash = w > 0 ? `rgba(246,248,252,${(w * 0.85).toFixed(3)})` : null;
      if (cat.x > whiteAt - 200) {
        stage.snow = clamp((cat.x - whiteAt + 200) / 500, 0, 1);
        stage.def.snowy = true;
        cat.running = false;
        cat.walkPose = 'shiver';
        cat.slow = clamp(1 - (cat.x - whiteAt) / 1100, 0.22, 1);
        cat.snowCover = clamp((cat.x - whiteAt) / 900, 0, 0.8);
        hint('');
      }
      if (cat.x >= endX - 20) collapsed = true;
      if (AUTO && !cat.steps.length) cat.goTo(stage, 'floor', Math.min(endX, cat.x + 600));
      await wait(0.1);
    }
    stripRun = null;
    cat.stop();
    cat.walkPose = null;
    cut(true);
    await cat.pose('collapse', { once: true, hold: 0.6 });
    cat.rest = 'snowcurl';
    cat.anim = { name: 'snowcurl', t: 0 };
    await wait(2.4);
    fade(true, 2.2, true);
    await wait(2.6);
    cut(false);
  },

  whiteField() {
    stage.setScene({ w: 2172, h: 724, view: 360, catAt: 0.72, bg: '#eef1f7', snow: 0.75, snowy: true, levels: [{ id: 'floor', y: 560, x0: 0, x1: 2172 }], links: [], grade: { vignette: 0.25 }, glows: [] });
    cat.scale = 1;
    cat.surface = 'snow';
    stage.extra = (c, st) => {
      const [, y0] = st.toScreen(0, 560);
      const g = c.createLinearGradient(0, y0 - 60 * st.scale, 0, st.canvas.height);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(214,222,238,.9)');
      c.fillStyle = g;
      c.fillRect(0, y0 - 60 * st.scale, st.canvas.width, st.canvas.height);
    };
  },

  // A light finds the cat: the white around it goes to a snowy night, the cat stays lit.
  beam() {
    stage.darkColor = '18,30,66';
    stage.darkTo = 0.7;
    stage.glows.push({ x: cat.x + 36, y: cat.y - 30, r: 190, color: 'rgba(255,208,140,A)', a: 0.55, now: 0, hole: true, holeK: 1.05 });
  },

  // From the cat in the hand out to the two of them in the snow, holding it.
  async pullBack() {
    const snap = stage.snapshot();
    stage.hand = null;
    setScene('far');
    stage.snow = 0.5;
    cat.hidden = true;
    camHold = { x: 1065, y: 440, view: 230 };
    stage.overlay = { img: snap, a: 1 };
    for (let i = 0; i <= 260; i++) {
      const u = i / 260;
      camHold.view = 230 + (724 - 230) * (1 - Math.pow(1 - u, 3));
      stage.overlay.a = clamp(1 - u * 3.2, 0, 1);
      await wait(1 / 40);
    }
    stage.overlay = null;
    await wait(2.6);
    fade(true, 1.6);
    await wait(1.8);
  },

  async albumEnding() {
    fade(false, 0.6);
    await album.unseal();
    await album.later();
    await wait(1);
    album.close();
  },

  // "明天也一起回家吗？" — answered by touching the three of them twice.
  async askHome() {
    say('明天也一起回家吗？', 0);
    const t = target({ x: 1080, y: 420, ring: 40 });
    hint('碰两下，回答它');
    await touchTwice(t, async (n) => { sound.call(n); stage.ripple(1080, 440, true); await wait(0.45); });
    untarget(t);
    hint('');
    say('', 0);
  },

  // Far off in the snow, a small house; its window lights up. They are home.
  async windowLight() {
    stage.setScene({ w: 2172, h: 724, view: 724, bg: '#04060c', snow: 0.22, levels: [{ id: 'floor', y: 700, x0: 0, x1: 2172 }], links: [] });
    cat.hidden = true;
    const w = { a: 0 };
    stage.extra = (c, st) => {
      const W = st.canvas.width, H = st.canvas.height, u = H / 100;
      const sky = c.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#02040a');
      sky.addColorStop(0.66, '#0a1222');
      sky.addColorStop(1, '#121b31');
      c.fillStyle = sky;
      c.fillRect(0, 0, W, H);
      c.fillStyle = '#18213b';
      c.beginPath();
      c.moveTo(0, H * 0.76);
      c.bezierCurveTo(W * 0.3, H * 0.71, W * 0.62, H * 0.77, W, H * 0.73);
      c.lineTo(W, H);
      c.lineTo(0, H);
      c.fill();
      const hx = W * 0.6, hy = H * 0.742, hw = 11 * u, hh = 7 * u;
      const wx = hx - 1.8 * u, wy = hy - hh * 0.78, ww = 3.6 * u, wh = 3.4 * u;
      const g = c.createRadialGradient(wx + ww / 2, wy + wh / 2, 0, wx + ww / 2, wy + wh / 2, 14 * u);
      g.addColorStop(0, `rgba(255,196,120,${0.42 * w.a})`);
      g.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = g;
      c.fillRect(wx - 14 * u, wy - 14 * u, ww + 28 * u, wh + 28 * u);
      c.fillStyle = '#060912';
      c.beginPath();
      c.moveTo(hx - hw / 2, hy);
      c.lineTo(hx - hw / 2, hy - hh);
      c.lineTo(hx, hy - hh - 3.6 * u);
      c.lineTo(hx + hw / 2, hy - hh);
      c.lineTo(hx + hw / 2, hy);
      c.fill();
      c.fillStyle = `rgba(255,212,148,${w.a})`;
      c.fillRect(wx, wy, ww, wh);
      c.fillStyle = '#060912';
      c.fillRect(wx + ww / 2 - 0.14 * u, wy, 0.28 * u, wh);
      c.fillRect(wx, wy + wh / 2 - 0.14 * u, ww, 0.28 * u);
    };
    fade(false, 1.2);
    for (let i = 0; i <= 150; i++) { w.a = i / 150; await wait(1 / 30); }
    await wait(1.5);
    fade(true, 2);
    await wait(2.2);
  }
};
window.__G = G;
window.__stage = stage;

// ---------------------------------------------------------------- input
$('albumBtn').addEventListener('click', () => {
  sound.unlock();
  if (cutting() || album.busy) return;
  album.open(album.at || 1);
});

let press = null, holdRun = false;
$('stage').addEventListener('pointerdown', (e) => { sound.unlock(); press = { x: e.clientX, y: e.clientY }; if (stripRun) holdRun = true; });
addEventListener('pointerup', () => { holdRun = false; });
$('stage').addEventListener('pointerup', (e) => {
  if (!press || !cat || !stage.def) return;
  const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  press = null;
  if (moved > 30) return;
  tapWorld(e.clientX, e.clientY);
});

// Every tap answers at once: a ring where it landed, then the target's
// response, or the cat setting off, or the reason it cannot.
function tapWorld(sx, sy) {
  if (cutting()) return;
  const [wx, wy] = stage.toWorld(sx, sy);
  if (stripRun) { stage.ripple(wx, wy); cat.goTo(stage, 'floor', Math.min(stripRun.endX, cat.x + 340)); return; }
  const t = hitTarget(sx, sy);
  if (t) { stage.ripple(...spot(t), true); t.bump = 1; sound.tap(true, 0.12); t.onTap(); return; }
  stage.ripple(wx, wy);
  if (!free || cat.hidden) return;
  const L = stage.levelAt(wx, wy);
  if (!L) { cat.dir = Math.sign(wx - cat.x) || cat.dir; return; }
  if (!go(L.id, wx)) balk(wx);
}

addEventListener('keydown', (e) => {
  if (!cat || !stage.def || cutting()) return;
  if (e.key === ' ' || e.key === 'Enter') {
    const t = stage.targets.find((x) => !x.hidden && x.onTap);
    if (t) { t.bump = 1; t.onTap(); }
    e.preventDefault();
    return;
  }
  if (!free) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const L = stage.level(cat.level);
    if (L) go(L.id, clamp(cat.x + (e.key === 'ArrowRight' ? 160 : -160), L.x0, L.x1));
  }
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    const up = e.key === 'ArrowUp';
    const k = (stage.def.links || []).map((l) => (l.a === cat.level ? { to: l.b, x: l.ax, tx: l.bx } : l.b === cat.level ? { to: l.a, x: l.bx, tx: l.ax } : null))
      .filter(Boolean).filter((l) => (stage.level(l.to).y < stage.level(cat.level).y) === up).sort((a, b) => Math.abs(a.x - cat.x) - Math.abs(b.x - cat.x))[0];
    if (k && !go(k.to, k.tx)) balk(k.tx);
  }
});

// ---------------------------------------------------------------- loop
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  if (innerHeight > innerWidth && matchMedia('(pointer: coarse)').matches) return;
  const dt = Math.min(0.05, (now - last) / 1000) * FAST;
  last = now;
  const time = now / 1000;
  if (!stage.def || !cat) return;
  if (holdRun && stripRun && !cat.steps.length) cat.goTo(stage, 'floor', Math.min(stripRun.endX, cat.x + 200));
  cat.update(dt, stage);
  for (const a of stage.actors) a.update?.(dt, stage);
  if (AUTO) autoWalk();
  checkWaits();
  if (camHold) {
    stage.def.view = camHold.view;
    stage.cam.left = clamp(camHold.x - stage.viewW / 2, 0, Math.max(0, stage.def.w - stage.viewW));
    stage.cam.top = clamp(camHold.y - camHold.view / 2, 0, Math.max(0, stage.def.h - camHold.view));
  } else stage.follow(cat.x, cat.y - cat.H * 0.5, dt);
  // Nothing to draw under a full-screen card, film, album or the title: the last frame stays.
  if (!stage.overlay && COVERS.some((el) => el.classList.contains(el.id === 'title' ? 'hide' : 'show') !== (el.id === 'title'))) return;
  stage.render(cat.hidden ? null : cat, dt, time);
}
const COVERS = ['title', 'film', 'card', 'album'].map((id) => $(id));

// The test player: whenever the cat stands idle with something to do, send it again.
function autoWalk() {
  if (cat.steps.length || cat.jumping || cat.anim.once || cat.hidden) return;
  if (fetchWant) {
    const p = [...stage.props.values()].find((q) => fetchWant.ids.includes(q.id) && q.visible !== false);
    if (p) go(p.level, p.x);
  } else if (reachWant) go(reachWant.levelId, reachWant.x);
}

let picked = null;
function checkWaits() {
  if (reachWant && cat.level === reachWant.levelId && Math.abs(cat.x - reachWant.x) <= reachWant.radius && !cat.jumping) {
    const { resolve, t } = reachWant;
    reachWant = null;
    if (t) { t.hidden = true; t.onTap = null; }
    cat.stop();
    stage.dest = null;
    resolve();
  }
  // Touching a thing picks it up (or, for the durian, sniffs at it).
  for (const p of stage.props.values()) {
    if (p.visible === false || cat.jumping || p.taking) continue;
    const near = Math.abs(cat.x - p.x) < 28 * cat.scale && Math.abs(cat.y - p.y) < 24;
    if (!near) continue;
    if (p.sniff && !p.sniffed) { p.sniffed = true; sniffDurian(); continue; }
    if (fetchWant && fetchWant.ids.includes(p.id)) {
      const { ids, resolve } = fetchWant;
      fetchWant = null;
      for (const id of ids) { const q = stage.props.get(id); if (q?.target) { q.target.hidden = true; q.target.onTap = null; } }
      p.taking = true;
      cat.stop();
      stage.dest = null;
      collect(p).then(() => { picked = p.img; resolve(p.id); });
    }
  }
}

// The thing lifts off with a little light and flies up into the album.
async function collect(p) {
  cat.dir = Math.sign(p.x - cat.x) || cat.dir;
  cat.pose('tap', { once: true });
  sound.note(1318.51, 0.14);
  sound.paper(0.15);
  const d = stage.dpr, [x, y] = stage.toScreen(p.x, p.y - p.h * 0.5), size = Math.max(54, (p.h * stage.scale) / d * 1.5);
  const el = document.createElement('img');
  el.src = p.img.src;
  el.className = 'flyer';
  Object.assign(el.style, { left: x / d - size / 2 + 'px', top: y / d - size / 2 + 'px', width: size + 'px', height: size + 'px' });
  document.body.appendChild(el);
  p.visible = false;
  const b = $('albumBtn').getBoundingClientRect(), dx = b.left + b.width / 2 - x / d, dy = b.top + b.height / 2 - y / d;
  await el.animate([
    { transform: 'translate(0,0) scale(1)', opacity: 1 },
    { transform: 'translate(0,-46px) scale(1.4)', opacity: 1, offset: 0.3 },
    { transform: `translate(${dx}px,${dy}px) scale(.3)`, opacity: 0.85 }
  ], { duration: 1150 / FAST, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' }).finished;
  el.remove();
  $('albumBtn').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }], { duration: 420 });
  sound.paper(0.3);
  await wait(0.25);
}

async function sniffDurian() {
  cat.stop();
  stage.dest = null;
  await cat.pose('lookup', { once: true, hold: 0.3 });
  cat.dir *= -1;
  say('……（猫闻了一下，嫌弃地退开了）', 2.6);
  const L = stage.level(cat.level);
  cat.goTo(stage, L.id, clamp(cat.x + cat.dir * 90, L.x0, L.x1));
}

// ---------------------------------------------------------------- title & flow
function titleScreen() {
  const reached = save.reached || 0;
  $('chapters').innerHTML = CHAPTERS.map((c, i) => `<button data-i="${i}" ${i > reached ? 'disabled' : ''}>${c.name}</button>`).join('');
  $('chapters').querySelectorAll('button').forEach((b) => { b.onclick = () => { unlockVideo(); begin(Number(b.dataset.i)); }; });
  $('start').onclick = () => { unlockVideo(); begin(params.has('ch') ? Number(params.get('ch')) : 0); };
  $('title').classList.remove('hide');
  if (AUTO) setTimeout(() => $('start').click(), 300);
}

// iOS plays a video with sound only if that element was first started by a tap.
// Start both players silently inside the tap; they keep that permission.
function unlockVideo() {
  for (const v of [$('film').querySelector('video'), album.video]) {
    if (!v.getAttribute('src')) v.src = 'assets/clips/meet.mp4';
    v.muted = true;
    v.play()?.then(() => { v.pause(); v.muted = false; }).catch(() => {});
  }
}

async function begin(index) {
  await sound.unlock();
  $('title').classList.add('hide');
  fade(true, 0);
  camHold = null;
  // The album as it is on reaching this chapter.
  album.filled = new Set(CHAPTERS.slice(0, index).flatMap((c) => c.fills || []));
  album.sealed = true;
  album.laterShown = false;
  album.persist();
  for (let i = index; i < CHAPTERS.length; i++) {
    hint('');
    say('', 0);
    cut(false);
    G.chapter('');
    free = false;
    camHold = null;
    stage.targets = [];
    Object.assign(cat, { rest: 'idle', crawl: false, running: false, snowCover: 0, slow: 1, grow: 1, hidden: false, walkPose: null });
    await CHAPTERS[i].run(G);
    save.reached = Math.max(save.reached || 0, i + 1);
    save.store();
    window.__chapterDone = CHAPTERS[i].id;
  }
  fade(true, 1);
  sound.music(null);
  await wait(1.5);
  $('start').textContent = '再来一次';
  titleScreen();
  fade(false, 0);
}

boot();
