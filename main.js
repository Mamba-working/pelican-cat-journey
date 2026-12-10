// 猫的旅程: boot, the frame loop, input, and the API the chapters are written in.
import { Stage } from './stage.js';
import { Cat } from './cat.js';
import { Album } from './album.js';
import { Sound } from './sound.js';
import { PAGES, ITEMS, SCENES, LIGHT, CHAPTERS, FIRST_BACK } from './story.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const AUTO = params.has('auto');
const FAST = AUTO ? Number(params.get('speed') || 3) : 1;
const wait = (s) => new Promise((r) => setTimeout(r, (s * 1000) / FAST));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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
  album = new Album(PAGES, { sound, items: ITEMS, hug: hugFrames, save, firstBack: FIRST_BACK, video: albumVideo });
  album.say = (t) => say(t, 2.6);
  album.auto = AUTO;
  // Album images and clips load in the background.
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

// ---------------------------------------------------------------- the paw
let pawWaiter = null;
function pawPress() {
  if (!pawWaiter) return;
  const btn = $('paw');
  btn.classList.add('tap');
  setTimeout(() => btn.classList.remove('tap'), 120);
  pawWaiter();
}
$('paw').addEventListener('pointerdown', (e) => { e.preventDefault(); sound.unlock(); pawPress(); });

// Two taps, a little apart: the cat's paw (or the player's) touches twice.
async function tapTwice({ kitten = false, door = false, patient = false } = {}) {
  const btn = $('paw');
  btn.classList.add('show');
  let n = 0;
  await new Promise((resolve) => {
    pawWaiter = () => {
      n++;
      sound.tap(false, 0.55);
      if (!patient) cat.pose('tap', { once: true });
      if (!cat.hidden) stage.ripple(cat.x + (patient ? 0 : cat.dir * cat.H * 0.55), cat.y - cat.H * (patient ? 0.25 : 0.35));
      if (n >= 2) { pawWaiter = null; resolve(); }
    };
    if (AUTO) setTimeout(() => { pawPress(); setTimeout(pawPress, 450 / FAST); }, 1200 / FAST);
  });
  btn.classList.remove('show');
  await wait(0.6);
}

// ---------------------------------------------------------------- the world
let fetchWant = null, reachWant = null, stripRun = null, camHold = null;

function setScene(id, lightName) {
  const base = SCENES[id];
  const L = LIGHT[lightName] || {};
  stage.setScene({ ...base, img: null, ...L, grade: L.grade || base.grade, glows: L.glows || base.glows });
  const def = stage.def;
  images[base.img].then((im) => { def.img = im; });
  stage.extra = null;
}

function setLight(name) {
  const L = LIGHT[name];
  stage.grade = L.grade || {};
  stage.glows = (L.glows || []).map((g) => ({ ...g, now: 0 }));
  stage.darkTo = L.dark || 0;
  stage.catLight = L.catLight || 0;
}

const G = {
  sound, wait, say, hint, card,
  get cat() { return cat; },
  album: () => album,
  music: (n) => sound.music(n),
  scene: setScene,
  light: setLight,
  chapter: (t) => { $('chapter').textContent = t; },
  quiet: (on) => document.body.classList.toggle('quiet', on),
  black: (on, s = 1.2) => fade(on, s),
  fade,
  mark: (x, y) => { stage.marker = x === null ? null : { x, y }; },
  view: (v) => { stage.def.view = v; stage.cam.snap = true; },
  place(levelId, x, dir = 1) { const L = stage.level(levelId); cat.place(L, x, dir); stage.cam.snap = true; },
  whiteCard: (a, b) => card(a, b, '', true),
  film,
  tapTwice,
  clock: (on) => sound.loop('clock', on, 0.35),
  night: (d) => { stage.darkTo = d; },
  glowOn: (i) => { const g = stage.glows[i]; if (g) g.on = true; },
  phone: (on) => { const g = stage.glows.find((x) => x.id === 'phone'); if (g) g.on = on; },

  // Wait until the player has brought the cat to a place.
  reach(levelId, x, radius = 40) {
    if (AUTO) cat.goTo(stage, levelId, x);
    return new Promise((resolve) => { reachWant = { levelId, x, radius, resolve }; });
  },

  // The sister: a kitten on the next ledge, a little lighter, facing her brother.
  sister(levelId, x) {
    const L = stage.level(levelId);
    const s = { x, y: L.y, t: 0, pose: 'kpaw', hold: 3, back: 0 };
    stage.extra = (c, st, time) => {
      // back: 0 at the cage door, 1 stepped back inside (smaller, higher, dimmer).
      const sp = sprites[s.pose], k = (50 / 200) * st.scale * (1 - 0.14 * s.back), w = sp.fw * k, h = sp.fh * k;
      s.t += 1 / 60;
      const f = s.pose === 'kpaw' ? Math.min(s.hold, Math.floor(s.t * sp.fps)) : Math.floor(s.t * sp.fps) % sp.n;
      const [sx, sy] = st.toScreen(s.x + 14 * s.back, s.y - 12 * s.back);
      c.save();
      c.translate(sx, sy + 4 * k);
      c.scale(-1, 1);
      c.globalAlpha = 0.96 - 0.2 * s.back;
      c.drawImage(sp.img, f * sp.fw, 0, sp.fw, sp.fh, -w / 2, -h, w, h);
      c.restore();
    };
    return {
      async answer() { await wait(0.5); for (let i = 0; i < 2; i++) { s.pose = 'kpaw'; s.t = 0; s.hold = 5; sound.tap(true, 0.4); stage.ripple(s.x - 14, s.y - 16); await wait(0.45); } s.hold = 3; },
      async stepBack() { for (let i = 1; i <= 40; i++) { s.back = i / 40; await wait(1 / 40); } },
      remove() { stage.extra = null; }
    };
  },

  // A hand reaches in from the right, palm up, and waits.
  hand(levelId, x, ending = false) {
    const L = stage.level(levelId);
    const h = { sprite: sprites.hand, x: x + 500, y: L.y - (ending ? 8 : 4), h: ending ? 92 : 78, frame: 0 };
    stage.hand = h;
    const enter = { t: 0 };
    const tick = setInterval(() => { enter.t += 0.016; h.x = x + 500 * Math.pow(1 - Math.min(1, enter.t / 2.2), 3); if (enter.t > 2.2) clearInterval(tick); }, 16);
    return {
      // The hand slides under the cat, so it sits in the palm, then lifts.
      async scoop(c) {
        clearInterval(tick);
        const fw = h.sprite.fw * (h.h / h.sprite.fh), x0 = h.x, y0 = h.y, x1 = c.x - 0.22 * fw, y1 = c.y + 0.09 * h.h + 4;
        for (let i = 1; i <= 36; i++) { const u = i / 36, e = u * u * (3 - 2 * u); h.x = x0 + (x1 - x0) * e; h.y = y0 + (y1 - y0) * e; await wait(1 / 40); }
        await wait(0.4);
      },
      async lift(c) {
        for (let i = 0; i < 90; i++) { h.y -= 0.9; c.y -= 0.9; await wait(1 / 60); }
      },
      async answer() {
        for (let k = 0; k < 2; k++) {
          h.frame = 1; await wait(0.16);
          h.frame = 2; sound.tap(true, 0.5); stage.ripple(h.x + 40, h.y - 2, true); await wait(0.24);
          h.frame = 1; await wait(0.16);
        }
        h.frame = 0;
      },
      remove() { stage.hand = null; }
    };
  },

  // Things to fetch.
  prop(id, itemKey, levelId, x, h) {
    const L = stage.level(levelId);
    stage.props.set(id, { id, item: itemKey, img: itemImgs[itemKey], x, y: L.y, level: levelId, h, glow: true });
  },
  fetch(id) { return G.fetchAny([id]); },
  fetchAny(ids) {
    if (AUTO) { const p = stage.props.get(ids[0]); cat.goTo(stage, p.level, p.x); }
    return new Promise((resolve) => { fetchWant = { ids, resolve }; });
  },
  async put(pageId) {
    hint('把它放进相册');
    $('albumBtn').classList.add('call');
    await new Promise((resolve) => { G.albumWant = resolve; if (AUTO) setTimeout(() => G.albumWant?.(), 900 / FAST); });
    $('albumBtn').classList.remove('call');
    hint('');
    const img = cat.carry;
    cat.carry = null;
    if (AUTO) setTimeout(() => document.querySelector('.slot.ready')?.click(), 1500 / FAST);
    await album.place(pageId, img);
  },

  shadow(who, x, y, h, alpha) { stage.shadows.push({ img: figureImgs[who], x, y, h, alpha }); },

  suitcase() {
    if (!figureImgs.suitcase) return;
    const p = { id: 'suitcase', img: figureImgs.suitcase, x: 60, y: 642, h: 120, glow: false };
    stage.props.set('suitcase', p);
    const t0 = performance.now();
    const tick = setInterval(() => { const u = Math.min(1, (performance.now() - t0) / 1600); p.x = 60 + 230 * (1 - Math.pow(1 - u, 3)); if (u >= 1) clearInterval(tick); }, 16);
  },

  // A little joke: the durian on the stool, and the cat's opinion of it.
  durian() {
    if (!figureImgs.durian) return;
    stage.props.set('durian', { id: 'durian', img: figureImgs.durian, x: 470, y: 642, h: 40, glow: false, sniff: true });
  },

  async albumFirst() {
    fade(false, 0.6);
    album.at = 0;
    album.render();
    $('album').classList.add('show');
    sound.paper();
    await wait(3.2);
    album.turn(1);
    await wait(0.8);
    // The first photo needs nothing brought: it was taken that day.
    const p = PAGES[1];
    album.filled.add('meet');
    album.persist();
    album.render();
    const ph = document.querySelector('#album .photo');
    ph.classList.remove('developed');
    await wait(0.3);
    ph.classList.add('developed');
    await wait(4);
    document.querySelector('#album .pop')?.classList.add('up');
    await wait(1.6);
    await album.playMemory(p);
    await wait(0.6);
    if (AUTO) { ph.click(); await wait(1.5); }
    else { say('点一点照片，看看背面。', 3); await waitAlbumClose(); }
    album.close();
  },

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
    await cat.pose('collapse', { once: true, hold: 0.6 });
    cat.rest = 'snowcurl';
    cat.anim = { name: 'snowcurl', t: 0 };
    await wait(2.4);
    fade(true, 2.2, true);
    await wait(2.6);
  },

  whiteField() {
    stage.setScene({ w: 2172, h: 724, view: 360, catAt: 0.72, bg: '#eef1f7', snow: 0.75, levels: [{ id: 'floor', y: 560, x0: 0, x1: 2172 }], links: [], grade: { vignette: 0.25 }, glows: [] });
    stage.extra = (c, st) => {
      const [x0, y0] = st.toScreen(0, 560);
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

  async askHome() {
    say('明天也一起回家吗？', 0);
    await tapTwice({ patient: true });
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

function waitAlbumClose() { return new Promise((r) => { album.onClose = r; }); }

// ---------------------------------------------------------------- input
$('albumBtn').addEventListener('click', () => {
  sound.unlock();
  if (G.albumWant) { const r = G.albumWant; G.albumWant = null; r(); return; }
  album.open(album.at || 1);
});

let press = null;
$('stage').addEventListener('pointerdown', (e) => { sound.unlock(); press = { x: e.clientX, y: e.clientY, t: performance.now() }; if (stripRun) holdRun = true; });
let holdRun = false;
addEventListener('pointerup', () => { holdRun = false; });
$('stage').addEventListener('pointerup', (e) => {
  if (!press || !cat || !stage.def) return;
  const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  press = null;
  if (moved > 30) return;
  tapWorld(e.clientX, e.clientY);
});

function tapWorld(sx, sy) {
  if (stripRun) { cat.goTo(stage, 'floor', Math.min(stripRun.endX, cat.x + 340)); return; }
  const [wx, wy] = stage.toWorld(sx, sy);
  // A thing to pick up, or the durian to inspect.
  for (const p of stage.props.values()) {
    if (p.visible === false || !p.img) continue;
    if (Math.hypot(wx - p.x, wy - (p.y - p.h / 2)) < Math.max(46, p.h)) {
      const L = stage.levelAt(p.x, p.y - 4) || stage.level(p.level || 'floor');
      if (!cat.goTo(stage, p.level || L.id, p.x)) say(cat.age === 'adult' ? '那里去不了。' : '还太小了，跳不上去。', 2.2);
      return;
    }
  }
  const L = stage.levelAt(wx, wy);
  if (!L) return;
  if (!cat.goTo(stage, L.id, wx)) say('还太小了，跳不上去。', 2.2);
}

addEventListener('keydown', (e) => {
  if (!cat || !stage.def) return;
  if (e.key === ' ' || e.key === 'Enter') { if (pawWaiter) pawPress(); e.preventDefault(); return; }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const L = stage.level(cat.level);
    if (L) cat.goTo(stage, L.id, clamp(cat.x + (e.key === 'ArrowRight' ? 160 : -160), L.x0, L.x1));
  }
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    const up = e.key === 'ArrowUp';
    const k = (stage.def.links || []).map((l) => (l.a === cat.level ? { to: l.b, x: l.ax, tx: l.bx } : l.b === cat.level ? { to: l.a, x: l.bx, tx: l.ax } : null))
      .filter(Boolean).filter((l) => (stage.level(l.to).y < stage.level(cat.level).y) === up).sort((a, b) => Math.abs(a.x - cat.x) - Math.abs(b.x - cat.x))[0];
    if (k && !cat.goTo(stage, k.to, k.tx)) say('还太小了，跳不上去。', 2.2);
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
  if (AUTO) autoWalk();
  checkWaits();
  if (camHold) {
    stage.def.view = camHold.view;
    stage.cam.left = clamp(camHold.x - stage.viewW / 2, 0, Math.max(0, stage.def.w - stage.viewW));
    stage.cam.top = clamp(camHold.y - camHold.view / 2, 0, Math.max(0, stage.def.h - camHold.view));
  } else stage.follow(cat.x, cat.y - cat.H * 0.5, dt);
  // Nothing to draw under a full-screen card, film, album or the title: the last frame stays.
  if (!stage.overlay && COVERS.some((el) => el.classList.contains(el.id === 'title' ? 'hide' : 'show') !== (el.id === 'title' ? true : false))) return;
  stage.render(cat.hidden ? null : cat, dt, time);
}
const COVERS = ['title', 'film', 'card', 'album'].map((id) => $(id));

// The test player: whenever the cat stands idle with something to do, send it again.
function autoWalk() {
  if (cat.steps.length || cat.jumping || cat.anim.once) return;
  if (fetchWant) {
    const p = [...stage.props.values()].find((q) => fetchWant.ids.includes(q.id) && q.visible !== false);
    if (p) cat.goTo(stage, p.level, p.x);
  } else if (reachWant) cat.goTo(stage, reachWant.levelId, reachWant.x);
}

function checkWaits() {
  if (reachWant && cat.level === reachWant.levelId && Math.abs(cat.x - reachWant.x) <= reachWant.radius && !cat.jumping) {
    const r = reachWant.resolve;
    reachWant = null;
    cat.stop();
    r();
  }
  // Touching a thing picks it up (or, for the durian, sniffs at it).
  for (const p of stage.props.values()) {
    if (p.visible === false || cat.jumping) continue;
    const near = Math.abs(cat.x - p.x) < 26 && Math.abs(cat.y - p.y) < 24;
    if (!near) continue;
    if (p.sniff && !p.sniffed) { p.sniffed = true; sniffDurian(); continue; }
    if (fetchWant && fetchWant.ids.includes(p.id)) {
      p.visible = false;
      cat.carry = p.img;
      cat.stop();
      sound.paper(0.15);
      const r = fetchWant.resolve;
      fetchWant = null;
      r(p.id);
    }
  }
}

async function sniffDurian() {
  cat.stop();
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
  cat.hidden = false;
  // The album as it is on reaching this chapter.
  album.filled = new Set(CHAPTERS.slice(0, index).flatMap((c) => c.fills || []));
  album.sealed = true;
  album.laterShown = false;
  album.persist();
  for (let i = index; i < CHAPTERS.length; i++) {
    hint('');
    say('', 0);
    G.chapter('');
    cat.rest = 'idle';
    cat.crawl = false;
    cat.running = false;
    cat.snowCover = 0;
    cat.slow = 1;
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
