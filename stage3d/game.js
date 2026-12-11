// 猫的旅程 2.5D: painted scenes seen from a fixed camera, a 3D cat walking
// in them, Wu and Lin as painted standees in the background, memories from
// the film. The story (story.js) is a list of acts; each act is a list of
// beats the cat walks to, and each beat is a short script run by the director.
import * as THREE from 'three';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';
import { makeTripoCat, previewMotion } from './tripocat.js';
import { makeSpriteCat } from './spritecat.js';
import { World, boundaryGeometry } from './world.js';
import { GameAudio } from './audio.js';
import { CatBody, Idler, Gaze, angleTo, headingOf } from './catmove.js';
import { Figures, loadImage } from './figures.js';
import { Living } from './living.js';
import { Nav, buildNav } from './nav.js';
import { Blizzard, Snowfall, NightLight, PawPrints } from './blizzard.js';
import { SecondOrder } from './dynamics.js';
import { Backdrop, Veil } from './backdrop.js';
import { paintLight, OFF_CAT } from './catlook.js';
import { SCENES, ACTS, STAGES, GRADES, MEMORIES, CALLS, SURFACES, TAPS, PAGES, ITEMS, FIRST_BACK, LITTLE, TIPS } from './story.js';
import { Album } from './album.js';
import { buildCage, buildPages, PAGE_RUN } from './sets.js';
import { initMenu } from './menu.js';
// Scenes built in code (sets.js), by SCENES[id].set. Chapter 5's pages run
// from the last memory back to the first (the station page shows its hug).
const RUN_ORDER = ['station', 'commute', 'tianai', 'hotel', 'friday', 'winter', 'computer', 'pretend', 'meet'];
const SETS = {
  cage: buildCage,
  pages: () => buildPages(RUN_ORDER.map((id) => { const p = PAGES.find((x) => x.id === id); return { ...p, flipPhoto: p.flip ? 'album/hug-5.webp' : null }; }))
};

const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const params = new URLSearchParams(location.search);
const testMode = params.has('test');
// Each stage knows its name: the animator and the way the body turns go by age.
for (const [age, stage] of Object.entries(STAGES)) stage.age = age;
// knob posetest=sit|loaf|lick|yawn|stretch|lie|crouch|wiggle|turn|run|look|purr|eat|drink|dig|knead, comma-joined, plus kitten|young|adult:
// hold the cat in that state where it stands (test only).
let posetest = testMode && params.get('posetest');

// ---------------------------------------------------------------- renderer
// Phones get lighter paintings, fewer pixels, fewer sorts and 30 frames a second.
const phone = params.has('phone') || matchMedia('(pointer: coarse)').matches;
// A stencil buffer: the cat marks its pixels, so the floor decals stay off its paws.
const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: true, powerPreference: 'high-performance', preserveDrawingBuffer: testMode });
// Measurement knobs (verify/perf.cjs): dpr, lite, nosplat, nocss, nocat, uncapped, perf.
const knob = (k) => params.has(k);
renderer.setPixelRatio(params.has('dpr') ? Number(params.get('dpr')) : Math.min(devicePixelRatio, phone ? 3 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('stage').appendChild(renderer.domElement);
const canvas = renderer.domElement;
const scene = new THREE.Scene();
const spark = new SparkRenderer({ renderer });
scene.add(spark);
const backdrop = new Backdrop(renderer, spark);
const veil = new Veil(renderer);
const camera = new THREE.PerspectiveCamera(42.6, innerWidth / innerHeight, 0.02, 400);
scene.add(camera);
// knob still: the painting holds still (no swaying, drifting or dust).
const living = knob('still') ? null : new Living(scene, backdrop, renderer);
const hemi = new THREE.HemisphereLight(0xffeccf, 0x7a5638, 1.05);
const sun = new THREE.DirectionalLight(0xffd29a, 1.6);
scene.add(hemi, sun, sun.target);
const fill = new THREE.DirectionalLight(0xfff1e0, 0.5);
camera.add(fill);
fill.position.set(0.3, 0.4, 1);
fill.target.position.set(0, 0, -1);
camera.add(fill.target);

// ---------------------------------------------------------------- loading
const say = (text) => ($('loadText').textContent = text);
say('正在铺开画…');
const audio = new GameAudio();
const figures = new Figures(scene, backdrop);
const riderArt = {};
// The hand-drawn cat on the stage (knob tripo: the six-act 3D cat, to compare).
const [cat] = await Promise.all([
  knob('tripo') ? makeTripoCat() : makeSpriteCat({ camera, backdrop, figures }),
  ...['lin-torso', 'lin-head', 'lin-shoe', 'wu-torso', 'wu-head', 'wu-shoe', 'look-lin-back', 'look-wu-back'].map(async (k) => { riderArt[k] = await loadImage(`assets/riders/${k}.webp`); })
]);
const catHolder = new THREE.Group();
catHolder.add(cat.root);
scene.add(catHolder);
if (cat.shade) scene.add(cat.shade);
const body = new CatBody(cat.root);
// The drawn cat collides by what it shows across the picture, tail and all (catmove.js visualSeg).
if (cat.span) body.visual = cat.span;

// Snow settles on the cat's head and back as the blizzard goes on; the fur
// under it stays visible at the edges (drawn by catlook.js).
const catSnow = cat.root.userData.look.snow;
let shiver = 0, snowTo = null;

// The sister in the cattery: the same cat, warmer fur, staying in her nest.
const sister = { cat: null, holder: new THREE.Group(), pose: null, face: null, heading: 0, on: false, callT: 0 };
scene.add(sister.holder);
sister.holder.visible = false;
async function placeSister(spec) {
  sister.on = Boolean(spec);
  sister.holder.visible = sister.on;
  if (!spec) return;
  if (!sister.cat) {
    sister.cat = await makeTripoCat();
    sister.cat.root.userData.look.fur.set(0xffdcb8);
    sister.holder.add(sister.cat.root);
    // Her own contact shadow, turning with her.
    sister.shadow = new THREE.Mesh(shadow.geometry, shadow.material.clone());
    sister.shadow.renderOrder = shadow.renderOrder;
    sister.shadow.rotation.x = -Math.PI / 2;
    sister.holder.add(sister.shadow);
  }
  const u = current.S.unit ?? 1;
  const g = current.world.landing(spec.at[0], spec.at[1] + 0.2 * u, spec.at[2], 1 * u, 0.05 * u);
  sister.holder.position.set(spec.at[0], g ? g.y : spec.at[1], spec.at[2]);
  sister.heading = spec.heading ?? 0;
  sister.cat.root.scale.setScalar(0.36 * u * (spec.size ?? 0.55));
  sister.cat.root.updateMatrix();
  sister.shadow.position.y = 0.012 * u;
  sister.shadow.scale.set(0.3 * u * (spec.size ?? 0.55), 0.46 * u * (spec.size ?? 0.55), 1);
  sister.pose = { kind: 'crouch', t: 0 };
}
function updateSister(dt) {
  if (!sister.on || !sister.cat) return;
  if (sister.face !== null) sister.heading += angleTo(sister.heading, sister.face) * Math.min(1, dt * 4);
  sister.holder.rotation.y = sister.heading;
  sister.holder.updateMatrixWorld(true);
  const motion = { pace: 0, base: sister.holder.position.y };
  if (sister.pose) {
    sister.pose.t += dt;
    const t = sister.pose.t;
    if (sister.pose.kind === 'paw') motion.reach = 0.75 * smoother(clamp(t / 0.7, 0, 1));
    else if (sister.pose.kind === 'rest') { motion.rest = smoother(clamp(t / 0.9, 0, 1)); motion.curl = 1; }
    else if (sister.pose.kind === 'crouch') motion.rest = 0.38 * smoother(clamp(t / 0.6, 0, 1));
    else if (sister.pose.kind === 'look') motion.glance = 0.25 * Math.sin(t * 1.3);
  }
  motion.call = clamp(sister.callT, 0, 0.58);
  sister.callT = Math.max(0, sister.callT - dt);
  sister.cat.animate(dt, gameTime, motion);
}

// The contact shadow: a wide soft penumbra, a long core under the body, and
// a denser spot under each pair of paws. Multiplied into the floor in a warm
// dark brown, so the painting's own colour stays under it.
const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const blob = (y, rx, ry, a) => {
    g.setTransform(rx / ry, 0, 0, 1, 64, y);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, ry);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${a * 0.55})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(-ry, -ry, 2 * ry, 2 * ry);
  };
  blob(64, 63, 63, 0.35);
  blob(64, 30, 52, 0.55);
  blob(34, 19, 19, 0.65);
  blob(94, 19, 19, 0.65);
  return new THREE.CanvasTexture(c);
})();
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x94705a, transparent: true, depthWrite: false, opacity: 0.9, blending: THREE.MultiplyBlending, premultipliedAlpha: true, ...OFF_CAT }));
shadow.renderOrder = 20;
scene.add(shadow);
// Under a grade's lantern (GRADES lantern[2]) the light also falls on the
// floor around the cat in a soft warm pool, screened over the painting
// beneath the contact shadow, as round Octopath's lamp-lit figures.
const pool = new THREE.Mesh(shadow.geometry, new THREE.MeshBasicMaterial({
  map: (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })(),
  transparent: true, depthWrite: false, opacity: 0, premultipliedAlpha: true, ...OFF_CAT,
  blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
  // Wider than the ground is flat: pulled toward the camera so the floor's
  // bumps do not cut it (live frames draw no floor depth, so it would pop);
  // the stencil keeps it off the cat standing in it.
  polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16
}));
pool.renderOrder = 19;
scene.add(pool);
let lanternPool = 0;

const loaded = {}, loading = {};
function loadScene(id) {
  loading[id] ??= (async () => {
    const S = SCENES[id];
    if (S.set) return loadSet(id, S);
    const splat = new SplatMesh({ url: knob('lite') ? S.splat.replace(/\.spz$/, '-lite.spz') : S.splat });
    splat.visible = false;
    // A generated scene that leans is turned upright (SCENES.level), splats and collider alike.
    const level = S.level && new THREE.Matrix4().compose(V(...S.level.position), new THREE.Quaternion(...S.level.quaternion), V(1, 1, 1));
    if (level) level.decompose(splat.position, splat.quaternion, splat.scale);
    scene.add(splat);
    const json = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [solid, nav, stage] = await Promise.all([World.loadGeometry(S.collider), json(S.nav ?? `assets/nav/${id}.json`), cat.sprite && !S.noStage ? json(`stage/${id}.json`) : null, splat.initialized]);
    if (level) solid.applyMatrix4(level);
    const boundary = boundaryGeometry(S.polygon, S.floorY, S.wallHeight);
    loaded[id] = { id, S, splat, world: World.from([solid, boundary]), pick: World.from([solid]), nav: nav ? new Nav(nav) : null, stage };
    return loaded[id];
  })();
  return loading[id];
}

// A scene built in code: drawn live (it is light), stood on and bumped into
// as built, its walk map made on loading (it is small).
async function loadSet(id, S) {
  const built = await SETS[S.set]();
  const splat = built.group;
  splat.visible = false;
  scene.add(splat);
  const world = World.from([built.collider, boundaryGeometry(S.polygon, S.floorY, S.wallHeight)]);
  // Its walk map is made when it becomes the stage (setupAct), with the cat in it.
  loaded[id] = { id, S, splat, world, pick: World.from([built.collider]), nav: null, stage: null, set: built };
  return loaded[id];
}

// ---------------------------------------------------------------- grading
// A painted scene changes its hour with a CSS filter on the canvas, a coloured
// wash over it and the light that falls on the 3D cat.
const light = { hemiColor: new THREE.Color(), hemiI: 1, sunColor: new THREE.Color(), sunI: 1 };
let gradeNow = null;
function setGrade(name, seconds = 0) {
  const G = GRADES[name];
  gradeNow = G;
  living?.setGrade(name, G);
  canvas.style.transition = `filter ${seconds}s ease-in-out`;
  canvas.style.filter = G.filter;
  for (const [id, color] of [['wash', G.mul], ['glaze', G.soft]]) {
    $(id).style.transition = `background-color ${seconds}s ease-in-out`;
    $(id).style.backgroundColor = color;
  }
  $('dream').classList.toggle('on', Boolean(G.dream));
  $('vignette').style.transition = `opacity ${seconds}s`;
  $('vignette').style.opacity = G.vignette ?? 0.3;
  light.fade = seconds;
  if (seconds <= 0) applyLight(1);
  figures.tintTo = new THREE.Color(G.tint ?? 0xffffff);
  if (seconds <= 0) figures.tint.copy(figures.tintTo);
  return wait(seconds);
}
function applyLight(k) {
  const G = gradeNow;
  hemi.color.lerp(new THREE.Color(G.hemi[0]), k);
  hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, G.hemi[1] * 1.45, k);
  sun.color.lerp(new THREE.Color(G.sun[0]), k);
  sun.intensity = THREE.MathUtils.lerp(sun.intensity, G.sun[1] * 1.3, k);
  fill.intensity = THREE.MathUtils.lerp(fill.intensity, (G.fill ?? 0.5) * 1.6, k);
}

// ---------------------------------------------------------------- glows
// Light from a screen, a phone or a window at night: soft spots laid over the
// painting at a point in the scene.
const glows = new Map();
function addGlow(g) {
  const el = document.createElement('div');
  el.className = 'glow';
  el.style.setProperty('--c', g.color);
  $('glows').appendChild(el);
  glows.set(g.id, { ...g, el, at: V(...(g.at || [0, 0, 0])), on: g.on ?? true, level: g.on === false ? 0 : 1 });
}
function clearGlows() { for (const g of glows.values()) g.el.remove(); glows.clear(); }
// The lamps' light on a figure standing at `p` (its middle): of the glows
// that light the room (`lamp`, how far they reach), the one strongest there,
// as a rim on the edges turned toward it (its bearing on the screen) and, as
// it comes round toward the camera, a flat fill on the near side.
const lampTmp = V(), lampTo = V(), lampCam = V(), lampMid = V();
function lampLight(p, out) {
  out.rim.setRGB(0, 0, 0);
  out.fill.setRGB(0, 0, 0);
  out.k = 0;
  const u = current?.S.unit ?? 1;
  let best = 0, bestG = null;
  for (const g of glows.values()) {
    if (!g.lamp || g.level < 0.01) continue;
    const d = g.at.distanceTo(p) / (g.lamp * u);
    const k = (g.level * (g.strength ?? 0.8)) / (1 + 4 * d * d);
    if (k > best) { best = k; bestG = g; }
  }
  if (!bestG || best < 0.02) return;
  if (!bestG.rgb) {
    const m = bestG.color.match(/[\d.]+/g).map(Number);
    bestG.rgb = new THREE.Color(m[0] / 255, m[1] / 255, m[2] / 255);
  }
  const a = lampTmp.copy(p).project(camera), b = lampTo.copy(bestG.at).project(camera);
  out.dir.set((b.x - a.x) * innerWidth, (b.y - a.y) * innerHeight);
  if (out.dir.lengthSq() > 1e-6) out.dir.normalize();
  // How far round toward the camera the lamp is, seen from the figure.
  const front = lampTo.copy(bestG.at).sub(p).normalize().dot(lampCam.copy(camera.position).sub(p).normalize());
  const k = Math.min(best, 1);
  // Where it is and how strongly it reaches (a standee's shadow falls away from it).
  out.k = k;
  (out.at ??= new THREE.Vector3()).copy(bestG.at);
  out.rim.copy(bestG.rgb).multiplyScalar(LAMP.rim * k * (1 - 0.6 * Math.max(0, front)));
  out.fill.copy(bestG.rgb).multiplyScalar(LAMP.fill * k * Math.max(0, front + 0.3));
}
const LAMP = { rim: 0.75, fill: 0.16 };
const glowTop = V();
function updateGlows(dt, time) {
  for (const g of glows.values()) {
    if (g.follow === 'cat') g.at.set(body.pos.x, body.pos.y + 0.18 * (current.S.unit ?? 1), body.pos.z);
    g.level = damp(g.level, g.on ? 1 : 0, g.rate || 2, dt);
    const s = g.at.clone().project(camera);
    // `world`: its radius in the scene, so it is small far off and wide close by; else a share of the screen.
    let size = (g.size || 0.3) * innerHeight;
    if (g.world) { const top = glowTop.copy(g.at); top.y += g.world * (current?.S.unit ?? 1); size = Math.max(9, Math.abs(top.project(camera).y - s.y) * innerHeight); }
    const flicker = g.flicker ? 1 - g.flicker * (0.5 + 0.5 * Math.sin(time * 7.1) * Math.sin(time * 2.3)) : 1;
    g.el.style.transform = `translate(${(s.x * 0.5 + 0.5) * innerWidth - size / 2}px, ${(-s.y * 0.5 + 0.5) * innerHeight - size / 2}px)`;
    g.el.style.width = g.el.style.height = size + 'px';
    g.el.style.opacity = (s.z < 1 ? g.level * (g.strength ?? 0.8) * flicker : 0).toFixed(3);
  }
}

// ---------------------------------------------------------------- camera
// Each act looks at its painting from where the painter stood. The camera
// only turns a few degrees to keep the cat in view and glides between
// set-ups when the story moves on.
// The camera stays where the painter stood. It turns and narrows to keep the
// cat in view and a fair size on screen, but never past the painting's edges:
// a zoomed, turned view always lies inside the original frame.
const PAINT_ASPECT = 16 / 9, ZOOM_MIN = 0.55, CAT_SHARE = phone ? 0.17 : 0.11;
// The follow camera is handled like a person would: the cat moves about a
// window in the middle of the frame (x, y as shares of the half view) and the
// camera keeps still until it leaves; a small widening of the right size
// (zoom) is let be, a narrowing never (a narrower view may turn further, and
// so keeps the cat off the edges). Once the cat settles the window closes in
// and the frame comes to rest on it. The frame leads where the cat is going
// (seconds of its speed, which also make up for the easing's lag) and leans
// toward the next beat (a share of the way there, the way counted up to one
// unit), by at most a share of the half view. Whatever the window and the
// lead, the cat itself stays within KEEP of the middle (shares of the half
// view) wherever the painting's edges allow.
const DEAD = { x: 0.2, y: 0.14, zoom: 0.035 }, LEAD = { time: 1, beat: 0.2, view: 0.3 }, KEEP = { x: 0.42, y: 0.4 };
const cam = {
  base: null, from: null, t: 1, dur: 0, yaw: 0, pitch: 0, zoom: 1, overview: 0,
  // Where the window sits, and where the camera is heading inside its limits.
  aimYaw: 0, aimPitch: 0, aimZoom: 1, ground: null, rest: 0, last: V(), vel: V(), lead: V(),
  // Second-order easing (dynamics.js): no overshoot, a soft start; the height
  // answers a little sooner, so a landing is caught up without a lurch.
  ease: { yaw: new SecondOrder(0.6, 1, 0), pitch: new SecondOrder(0.6, 1, 0.5), zoom: new SecondOrder(0.4, 1, 0) }
};
const camInv = new THREE.Quaternion(), camLocal = V(), camFocus = V(), camLead = V(), camPt = V();
// Whatever the player has to see stays in the middle of the frame with the
// cat (shares of the half view, clear of the hint above and the keys below),
// the camera widening and turning as far as the shot allows: a place waiting
// for a tap, and whoever the moment is about (the hand at the cage door).
const FRAME = { x: 0.8, y: 0.66, pad: 0.03 };
// How fast a scripted gait goes against the walk (catmove.js walkSpeed).
const GAIT_PACE = { crawl: 0.6 };
// Held down, the long run of chapter 5 is a full gallop: this many times the
// trot's speed, which is the pace the filmed gallop's own stride and rhythm
// make (1.84 standing heights, 1.85 times a second).
const SPRINT = 2;
const attention = new Set();
function framePoints() {
  const out = [];
  for (const t of targets) {
    const a = typeof t.anchor === 'function' ? t.anchor() : t.anchor;
    if (a) out.push(Array.isArray(a) ? V(...a) : a);
  }
  for (const f of attention) { const p = f(); if (p) out.push(p); }
  return out;
}
// The painting's own shape (a built scene can be wider than 16:9).
const paintAspect = () => current?.S.aspect ?? PAINT_ASPECT;
const fullZoom = () => Math.min(1, paintAspect() / camera.aspect);
function settleCamera() {
  cam.yaw = cam.pitch = cam.aimYaw = cam.aimPitch = 0;
  cam.zoom = cam.aimZoom = fullZoom();
  cam.ease.yaw.reset(0);
  cam.ease.pitch.reset(0);
  cam.ease.zoom.reset(cam.zoom);
}
function shotPose(shot) {
  const q = new THREE.Quaternion();
  if (shot.quaternion) q.set(...shot.quaternion);
  else {
    const m = new THREE.Matrix4().lookAt(V(...shot.position), V(...shot.look), V(0, 1, 0));
    q.setFromRotationMatrix(m);
  }
  return { position: V(...shot.position), q, fov: shot.fov ?? 42.6, track: shot.track ?? null };
}
// Where the drawn cat may go in a shot. A flat drawing cannot pass between
// furniture: a leg or a rail standing at the cat's own depth cuts it in two,
// and the collision shapes that hide it only roughly follow the painting, so
// near furniture the cut falls where nothing is painted. Games that put drawn
// characters in 3D rooms keep them clear of such places and in sight; so
// does this. Seen from the shot's camera, over a grid of points on the
// drawing, a spot is closed to the cat (1) when furniture stands in the
// drawing or less than `near` (m) in front of it, too close to read as in
// front; or when something thin crosses the drawing, covering points between
// uncovered ones along a row or a column (a leg, a rail). It is closed (2)
// when more than `hidden` of the cat would be out of sight. Large furniture
// well in front may still hide a side or the paws. A jump is closed when any
// of this happens along its arc. The drawing tested is the walk, side on: its
// widest standing pose.
const STAGE = { half: 0.6, tall: 0.75, near: 0.5, hidden: 0.4, lift: 0.12, cols: [-0.85, -0.55, -0.27, 0, 0.27, 0.55, 0.85], rows: [0.3, 0.6, 0.9], arc: [0.3, 0.5, 0.7] };
const stageCache = new Map();
let shotName = null;
// Whether a covered point lies between uncovered ones in a line of n points.
function crossed(covered, n) {
  let first = -1, last = -1;
  for (let i = 0; i < n; i++) if (!covered(i)) { if (first < 0) first = i; last = i; }
  for (let i = first + 1; i < last; i++) if (covered(i)) return true;
  return false;
}
function stageCodes({ nav, pick, S }, shot, k) {
  const unit = S.unit ?? 1, C = V(...shot.position), s = 0.36 * unit * k;
  const half = STAGE.half * s, tall = STAGE.tall * s, near = STAGE.near * unit;
  const nc = STAGE.cols.length, nr = STAGE.rows.length, grid = new Uint8Array(nc * nr);
  const P = V(), Q = V(), D = V(), right = V(), A = V(), B = V();
  const test = (P) => {
    right.set(C.z - P.z, 0, P.x - C.x).normalize();
    let hid = 0;
    for (let r = 0; r < nr; r++) {
      for (let c = 0; c < nc; c++) {
        Q.copy(P).addScaledVector(right, STAGE.cols[c] * half);
        Q.y += STAGE.rows[r] * tall;
        const far = D.subVectors(Q, C).length();
        const hit = pick.cast(C, D, far);
        if (hit && hit.distance > far - near) return 1;
        hid += grid[r * nc + c] = hit ? 1 : 0;
      }
    }
    for (let r = 0; r < nr; r++) if (crossed((c) => grid[r * nc + c], nc)) return 1;
    for (let c = 0; c < nc; c++) if (crossed((r) => grid[r * nc + c], nr)) return 1;
    return hid > STAGE.hidden * nc * nr ? 2 : 0;
  };
  const spots = new Uint8Array(nav.nodes.length);
  for (let id = 0; id < spots.length; id++) spots[id] = test(nav.at(id, P));
  const jumps = new Uint8Array(nav.jumps.length);
  nav.jumps.forEach(([a, b], j) => {
    if (spots[a] || spots[b]) return;
    nav.at(a, A);
    nav.at(b, B);
    for (const t of STAGE.arc) {
      P.lerpVectors(A, B, t);
      P.y += STAGE.lift * unit * 4 * t * (1 - t);
      if ((jumps[j] = test(P))) break;
    }
  });
  return { spots, jumps };
}
// The places are worked out ahead (stage/<scene>.json, from bake-stage.cjs)
// as bits per shot and size; a shot or size missing there is worked out here.
const unbits = (b64, n) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (bytes[i >> 3] >> (i & 7)) & 1;
  return out;
};
function closeStage() {
  const nav = current?.nav;
  // (Between two chapters the new scene is in before its own shot is set: the old shot's name means nothing in it.)
  if (!nav || !shotName || !current.S.shots[shotName]) return;
  // The size it is growing to: while it grows, it keeps to the larger cat's places.
  const k = body.stage.size, key = `${current.id}:${shotName}:${k}`;
  if (nav.closedKey === key) return;
  if (!stageCache.has(key)) {
    const baked = current.stage?.[`${shotName}:${k}`];
    stageCache.set(key, baked
      ? { spots: unbits(baked.spots, nav.nodes.length), jumps: unbits(baked.jumps, nav.jumps.length) }
      : stageCodes(current, current.S.shots[shotName], k));
  }
  ({ spots: nav.closed, jumps: nav.closedJumps } = stageCache.get(key));
  nav.closedKey = key;
}
// A scene of several rooms (SCENES.zones): as the cat walks from one room
// into the next, the shot cuts to that room's, as fixed-camera games do.
function followZones() {
  const S = current?.S;
  if (!S?.zones || body.mode !== 'ground' || memory || cam.lock) return;
  const d = body.pos.x * S.axis[0] + body.pos.z * S.axis[1];
  const inside = (z) => d >= (z.from ?? -Infinity) && d <= (z.to ?? Infinity);
  const now = S.zones.find((z) => z.shot === shotName);
  if (now && inside(now)) return;
  const next = S.zones.find(inside);
  if (next) setShot(next.shot);
}
function setShot(name, seconds = 0) {
  shotName = name;
  const shot = current.S.shots[name];
  const next = shotPose(shot);
  cam.from = cam.base && seconds > 0 ? { position: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov } : null;
  cam.base = next;
  cam.t = 0;
  cam.dur = seconds;
  backdrop.invalidate();
  living?.setShot(name);
  if (!cam.from) {
    settleCamera();
    cam.ground = null;
    cam.last.copy(body.pos);
    cam.vel.set(0, 0, 0);
    cam.lead.set(0, 0, 0);
    camera.position.copy(next.position);
    camera.quaternion.copy(next.q);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(next.fov) / 2) * cam.zoom));
    camera.updateProjectionMatrix();
  }
  return wait(seconds);
}
const qYaw = new THREE.Quaternion(), qPitch = new THREE.Quaternion();
// The follow camera's turn limits hold for one axis at a time. Turned on both,
// a corner of the view swings a little past the painting's frame (perspective
// keystone). This is how far, as a factor on the frame, over every zoom and
// turn the camera allows for the current set-up; the cached picture is
// captured that much wider so it covers every view the camera can take.
const corner = new THREE.Vector3(), qTurn = new THREE.Quaternion();
function frameSpread() {
  const B = cam.base, Tv0 = Math.tan(THREE.MathUtils.degToRad(B.fov) / 2), Th0 = Tv0 * paintAspect();
  const full = fullZoom(), least = Math.min(game.act?.zoomMin ?? ZOOM_MIN, full);
  let most = 1;
  for (let i = 0; i <= 12; i++) {
    const Tv = Tv0 * (least + ((full - least) * i) / 12), Th = Tv * camera.aspect;
    const maxYaw = Math.max(0, Math.atan(Th0) - Math.atan(Th)), maxPitch = Math.max(0, Math.atan(Tv0) - Math.atan(Tv));
    for (const yaw of [-maxYaw, maxYaw]) for (const pitch of [-maxPitch, maxPitch]) {
      qTurn.setFromAxisAngle(V(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), pitch));
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        corner.set(sx * Th, sy * Tv, -1).applyQuaternion(qTurn);
        most = Math.max(most, Math.abs(corner.x / -corner.z) / Th0, Math.abs(corner.y / -corner.z) / Tv0);
      }
    }
  }
  return most * 1.003;
}
function updateCamera(dt) {
  const B = cam.base;
  if (!B) return;
  // A tracking shot (the album's pages): the camera rides alongside the cat,
  // `track` metres ahead of it along x.
  if (B.track !== null && B.track !== undefined) B.position.x = damp(B.position.x, body.pos.x + B.track, 2.6, dt);
  const Tv0 = Math.tan(THREE.MathUtils.degToRad(B.fov) / 2), Th0 = Tv0 * paintAspect();
  const u = body.S, inv = camInv.copy(B.q).invert(), J = body.jump;
  // Height from where the cat last stood: a jump up is framed once it lands;
  // a jump down, whose landing is known, from the top of its arc.
  if (body.mode === 'ground' || body.mode === 'held' || cam.ground === null) cam.ground = body.pos.y;
  else if (J && J.to.y < J.from.y && J.t > 0.4 * J.dur) cam.ground = J.to.y;
  // Its speed from how far it went, whatever moved it (a step, a jump, the
  // basket); a jump across the scene is a teleport, not speed.
  const vx = (body.pos.x - cam.last.x) / Math.max(dt, 1e-4), vz = (body.pos.z - cam.last.z) / Math.max(dt, 1e-4);
  const teleport = Math.hypot(vx, vz) > 6 * u;
  cam.last.copy(body.pos);
  cam.vel.x = damp(cam.vel.x, teleport ? 0 : vx, 4, dt);
  cam.vel.z = damp(cam.vel.z, teleport ? 0 : vz, 4, dt);
  const lead = camLead.set(cam.vel.x * LEAD.time, 0, cam.vel.z * LEAD.time);
  const b = game.busy ? null : beatNow();
  if (b) {
    const at = spotOf(b), dx = at[0] - body.pos.x, dz = at[2] - body.pos.z, d = Math.hypot(dx, dz);
    if (d > 1e-3) { lead.x += (dx * LEAD.beat * Math.min(d, u)) / d; lead.z += (dz * LEAD.beat * Math.min(d, u)) / d; }
  }
  cam.lead.lerp(lead, 1 - Math.exp(-2 * dt));
  const local = camLocal.set(body.pos.x, cam.ground + body.BODY_Y, body.pos.z).sub(B.position).applyQuaternion(inv);
  const focus = camFocus.set(body.pos.x + cam.lead.x, cam.ground + body.BODY_Y, body.pos.z + cam.lead.z).sub(B.position).applyQuaternion(inv);
  const follow = !cam.lock && gameTime > cam.overview;
  cam.rest = body.speed < 0.05 * u && body.mode === 'ground' ? cam.rest + dt : 0;
  const narrow = 1 - 0.6 * smoother(clamp((cam.rest - 1.5) / 2.5, 0, 1));
  const dist = Math.max(0.3 * body.S, -local.z);
  const least = Math.min(game.act?.zoomMin ?? ZOOM_MIN, fullZoom());
  // How much of the frame the cat should fill; a chapter can ask for closer (the kittens in the wide cage).
  const share = CAT_SHARE * (game.frameK ?? game.act?.catZoom ?? 1);
  let zoomTo = follow ? clamp((body.CAT_H * 1.25) / (2 * dist * share * Tv0), least, fullZoom()) : fullZoom();
  // The bearings the frame must hold: the cat's and those of what must be seen.
  const pts = follow ? framePoints() : [];
  const yawCat = -Math.atan2(local.x, -local.z), pitchCat = Math.atan2(local.y, Math.hypot(local.x, local.z));
  let gy0 = yawCat, gy1 = yawCat, gp0 = pitchCat, gp1 = pitchCat;
  for (const w of pts) {
    const l = camPt.copy(w).sub(B.position).applyQuaternion(inv);
    if (l.z > -1e-3) continue;
    const yw = -Math.atan2(l.x, -l.z), pt = Math.atan2(l.y, Math.hypot(l.x, l.z));
    gy0 = Math.min(gy0, yw); gy1 = Math.max(gy1, yw);
    gp0 = Math.min(gp0, pt); gp1 = Math.max(gp1, pt);
  }
  if (pts.length) {
    const needX = Math.tan((gy1 - gy0) / 2 + FRAME.pad) / (FRAME.x * Tv0 * camera.aspect);
    const needY = Math.tan((gp1 - gp0) / 2 + FRAME.pad) / (FRAME.y * Tv0);
    zoomTo = clamp(Math.max(zoomTo, needX, needY), least, fullZoom());
  }
  const band = DEAD.zoom * narrow;
  cam.aimZoom = follow ? clamp(cam.aimZoom, zoomTo - band, zoomTo) : zoomTo;
  cam.zoom = clamp(cam.ease.zoom.update(dt, clamp(cam.aimZoom, least, fullZoom())), least, fullZoom());
  const Tv = Tv0 * cam.zoom, Th = Tv * camera.aspect;
  const maxYaw = Math.max(0, Math.atan(Th0) - Math.atan(Th)), maxPitch = Math.max(0, Math.atan(Tv0) - Math.atan(Tv));
  if (follow) {
    // Where the cat is, led toward where it goes by at most a share of the view.
    const halfX = Math.atan(Th), halfY = Math.atan(Tv);
    const yawTo = clamp(-Math.atan2(focus.x, -focus.z), yawCat - LEAD.view * halfX, yawCat + LEAD.view * halfX);
    const pitchTo = clamp(Math.atan2(focus.y, Math.hypot(focus.x, focus.z)), pitchCat - LEAD.view * halfY, pitchCat + LEAD.view * halfY);
    const wx = DEAD.x * halfX * narrow, wy = DEAD.y * halfY * narrow;
    const kx = KEEP.x * halfX, ky = KEEP.y * halfY;
    let ay = clamp(clamp(cam.aimYaw, yawTo - wx, yawTo + wx), yawCat - kx, yawCat + kx);
    let ap = clamp(clamp(cam.aimPitch, pitchTo - wy, pitchTo + wy), pitchCat - ky, pitchCat + ky);
    if (pts.length) {
      // Turned so every bearing is inside the safe part of the frame; when
      // they cannot all be, centred between the outermost.
      const rx = Math.atan(Th * FRAME.x) - FRAME.pad, ry = Math.atan(Tv * FRAME.y) - FRAME.pad;
      ay = gy1 - rx <= gy0 + rx ? clamp(ay, gy1 - rx, gy0 + rx) : (gy0 + gy1) / 2;
      ap = gp1 - ry <= gp0 + ry ? clamp(ap, gp1 - ry, gp0 + ry) : (gp0 + gp1) / 2;
    }
    cam.aimYaw = clamp(ay, -maxYaw, maxYaw);
    cam.aimPitch = clamp(ap, -maxPitch, maxPitch);
  } else cam.aimYaw = cam.aimPitch = 0;
  cam.yaw = clamp(cam.ease.yaw.update(dt, cam.aimYaw), -maxYaw, maxYaw);
  cam.pitch = clamp(cam.ease.pitch.update(dt, cam.aimPitch), -maxPitch, maxPitch);
  if (cam.lock) settleCamera();
  qYaw.setFromAxisAngle(V(0, 1, 0), cam.yaw);
  qPitch.setFromAxisAngle(V(1, 0, 0), cam.pitch);
  const want = B.q.clone().multiply(qYaw).multiply(qPitch);
  let pos = B.position, fov = THREE.MathUtils.radToDeg(2 * Math.atan(Tv));
  if (cam.from && cam.t < 1) {
    cam.t = Math.min(1, cam.t + dt / Math.max(cam.dur, 1e-3));
    const k = smoother(cam.t);
    pos = cam.from.position.clone().lerp(B.position, k);
    want.copy(cam.from.q.clone().slerp(want, k));
    fov = THREE.MathUtils.lerp(cam.from.fov, fov, k);
  }
  camera.quaternion.copy(want);
  camera.position.copy(pos);
  if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

// ---------------------------------------------------------------- overlays
let captionTimer = 0;
function caption(text, seconds = 4.8) {
  if (!text) return;
  const el = $('caption');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => el.classList.remove('show'), seconds * 1000);
}
function setHint(text) {
  $('hint').textContent = text || '';
  $('hint').classList.toggle('show', Boolean(text));
}

// A memory opens like a page of the cat's own: the scene closes in on the cat
// (the veil, backdrop.js), lingers on it a moment and goes, motes of light
// lifting off the seam; the clip comes up on a sheet of paper with its words.
// Closing runs it backwards and the painting grows back out from the cat.
// Dark chapter cards stand on the same dusk. Real time, in step with the CSS.
const pause = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
const EASE = { inOut: (k) => k * k * (3 - 2 * k), in: (k) => k * k, out: (k) => 1 - (1 - k) * (1 - k) };
const fade = { from: 0, to: 0, t0: 0, ms: 0, ease: EASE.inOut, done: null, motes: 0 };

// The canvas is graded by CSS (setGrade: its filter, then the wash and the
// glaze over it), and the veil is drawn under that grade. Its dusk and its
// light are tinted beforehand so they come out as the page's own dusk and a
// warm light on every grade: the hand-over to the CSS dusk does not show.
const DUSK = [0x241911, 0x140e0a, 0x0b0806].map((hex) => [hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => v / 255));
const EMBER = [1, 0.62, 0.32];
const rgba = (css) => css.match(/[\d.]+/g).map(Number);
function graded(rgb, G) {
  let c = rgb;
  for (const [, fn, arg] of G.filter.matchAll(/(\w+)\(([\d.]+)\)/g)) {
    const a = Number(arg), [r, g, b] = c;
    if (fn === 'brightness') c = c.map((x) => x * a);
    else if (fn === 'contrast') c = c.map((x) => (x - 0.5) * a + 0.5);
    else if (fn === 'saturate') c = [
      (0.213 + 0.787 * a) * r + (0.715 - 0.715 * a) * g + (0.072 - 0.072 * a) * b,
      (0.213 - 0.213 * a) * r + (0.715 + 0.285 * a) * g + (0.072 - 0.072 * a) * b,
      (0.213 - 0.213 * a) * r + (0.715 - 0.715 * a) * g + (0.072 + 0.928 * a) * b
    ];
    c = c.map((x) => clamp(x, 0, 1));
  }
  const mul = rgba(G.mul), soft = rgba(G.soft);
  return c.map((x, i) => {
    x *= 1 - mul[3] + (mul[3] * mul[i]) / 255;
    const s = soft[i] / 255, D = x <= 0.25 ? ((16 * x - 12) * x + 4) * x : Math.sqrt(x);
    return x + (s <= 0.5 ? -(1 - 2 * s) * x * (1 - x) : (2 * s - 1) * (D - x)) * soft[3];
  });
}
// What to draw so that it shows as `rgb` through the grade.
function ungraded(rgb, G) {
  let c = rgb;
  for (let i = 0; i < 8; i++) { const g = graded(c, G); c = c.map((x, k) => clamp((x * (rgb[k] + 0.002)) / (g[k] + 0.002), 0, 1)); }
  return c;
}
// The veil closes in on the cat and grows back from it, tinted for the grade on now.
function aim() {
  const s = V(body.pos.x, body.pos.y + body.BODY_Y, body.pos.z).project(camera);
  veil.center = [clamp(s.x * 0.5 + 0.5, 0.15, 0.85), clamp(0.5 - s.y * 0.5, 0.2, 0.8)];
  const base = ungraded(DUSK[1], gradeNow), lit = ungraded(DUSK[1].map((v, i) => v + EMBER[i] * 0.3), gradeNow);
  veil.tint(DUSK.map((c) => ungraded(c, gradeNow)), lit.map((v, i) => (v - base[i]) / 0.3));
}
// Resolves true when it gets there, false when another one takes over.
function dissolve(to, seconds, ease = 'inOut') {
  fade.done?.(false);
  Object.assign(fade, { from: veil.dissolve, to, t0: performance.now(), ms: seconds * 1000, ease: EASE[ease] });
  return new Promise((resolve) => { fade.done = resolve; });
}
// Straight to open (0) or shut (1), under something that hides the change.
function shut(to) {
  const done = fade.done;
  fade.done = null;
  done?.(false);
  aim();
  veil.dissolve = to;
}
function updateFade(now, dt) {
  if (!fade.done) return;
  const k = Math.min(1, (now - fade.t0) / Math.max(fade.ms, 1));
  veil.dissolve = fade.from + (fade.to - fade.from) * fade.ease(k);
  // About sixteen motes a second while the seam is on screen.
  fade.motes += veil.dissolve > 0.01 && veil.dissolve < 0.995 ? dt * 16 : 0;
  for (; fade.motes >= 1; fade.motes--) mote();
  if (k >= 1) { const done = fade.done; fade.done = null; done(true); }
}
// A mote of light lifting off the seam, drifting up and going out.
function mote() {
  let at = null;
  for (let i = 0; i < 4 && !at; i++) at = veil.seamPoint(Math.random() * Math.PI * 2);
  if (!at) return;
  const el = document.createElement('i'), size = 3.5 + Math.random() ** 2 * 6;
  el.style.width = el.style.height = size.toFixed(1) + 'px';
  $('embers').appendChild(el);
  const x = at[0] * innerWidth - size / 2, y = at[1] * innerHeight - size / 2;
  const rise = 30 + Math.random() * 80, drift = (Math.random() - 0.5) * 50, sway = (Math.random() - 0.5) * 16;
  el.animate([
    { transform: `translate(${x}px, ${y}px)`, opacity: 0 },
    { transform: `translate(${x + sway}px, ${y - rise * 0.3}px)`, opacity: 0.9, offset: 0.2 },
    { transform: `translate(${x + drift}px, ${y - rise}px) scale(0.4)`, opacity: 0 }
  ], { duration: 1300 + Math.random() * 1200, easing: 'cubic-bezier(.3,.5,.5,1)' }).onfinish = () => el.remove();
}
// The scene closes in on the cat, lingers on it, and goes. Resolves as the
// last of it starts to go, which is when whatever comes next can rise.
async function burn(seconds = 0.75) {
  aim();
  if (await dissolve(veil.at(0.15), seconds)) dissolve(1, 0.5, 'in');
}
// The scene grows back out from the cat; its marks come back on the way.
let pending = 0;
function reveal(seconds = 1.2) {
  clearTimeout(pending);
  aim();
  setTimeout(() => { if (fade.to === 0 && !memory) document.body.classList.remove('remembering'); }, seconds * 450);
  return dissolve(0, seconds, 'out');
}
// After a memory or a film the scene comes back by itself, unless a card
// follows at once: then the dusk goes straight to the card.
function revealSoon() {
  clearTimeout(pending);
  pending = setTimeout(reveal, 60);
}

// The page: warm paper with a torn (deckled) edge, a lighter fringe and loose
// fibres along it, faint grain and an aged rim, drawn once per memory at the
// page's size. Its shadow is CSS (.leaf::before).
let grainTile = null;
function drawPaper(cv, w, h) {
  const pad = 4, dpr = Math.min(devicePixelRatio, 2), K = 1.8;
  cv.width = Math.round((w + 2 * pad) * dpr);
  cv.height = Math.round((h + 2 * pad) * dpr);
  Object.assign(cv.style, { left: -pad + 'px', top: -pad + 'px', width: w + 2 * pad + 'px', height: h + 2 * pad + 'px' });
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr);
  // Each edge wanders on two scales, long shallow waves and small bites with
  // now and then a deeper nick, and meets the next edge at a shared corner.
  const edge = (len) => {
    const n = Math.ceil(len / 2) + 1, phase = Math.random() * 6.3, d = [];
    let bite = 0, nick = 0;
    for (let i = 0; i < n; i++) {
      bite = bite * 0.6 + (Math.random() - 0.5) * 0.9;
      if (nick <= 0 && Math.random() < 0.025) nick = 2 + Math.floor(Math.random() * 3);
      const s = (i / (n - 1)) * len, deep = nick-- > 0 ? 1 + Math.random() : 0;
      d.push(Math.sin(s / 23 + phase) * 0.6 + Math.sin(s / 9.7 + phase * 2) * 0.3 + bite + deep);
    }
    return d.map((v, i) => K + Math.max(0.4 - K, v - d[0] - ((d[n - 1] - d[0]) * i) / (n - 1)));
  };
  const sides = [
    [edge(w), (s, d) => [K + s * (w - 2 * K), d], [0, -1]],
    [edge(h), (s, d) => [w - d, K + s * (h - 2 * K)], [1, 0]],
    [edge(w), (s, d) => [w - K - s * (w - 2 * K), h - d], [0, 1]],
    [edge(h), (s, d) => [d, h - K - s * (h - 2 * K)], [-1, 0]]
  ];
  const page = new Path2D();
  page.moveTo(K, K);
  for (const [ds, at] of sides) ds.forEach((d, i) => page.lineTo(...at(i / (ds.length - 1), d)));
  page.closePath();
  g.fillStyle = '#efe2c9';
  g.fill(page);
  g.save();
  g.clip(page);
  const aged = g.createRadialGradient(w / 2, h * 0.42, Math.min(w, h) * 0.15, w / 2, h / 2, Math.hypot(w, h) * 0.58);
  aged.addColorStop(0, 'rgba(255,251,240,0.4)');
  aged.addColorStop(0.7, 'rgba(255,240,215,0)');
  aged.addColorStop(1, 'rgba(150,98,48,0.26)');
  g.fillStyle = aged;
  g.fillRect(0, 0, w, h);
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 96;
    const t = grainTile.getContext('2d'), img = t.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random(), dark = v < 0.5;
      img.data.set(dark ? [92, 62, 34] : [255, 250, 238], i);
      img.data[i + 3] = Math.abs(v - 0.5) ** 2 * (dark ? 150 : 90);
    }
    t.putImageData(img, 0, 0);
  }
  // Grain in canvas pixels, not stretched by the scale.
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = g.createPattern(grainTile, 'repeat');
  g.fillRect(0, 0, cv.width, cv.height);
  g.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr);
  g.strokeStyle = 'rgba(120,84,48,0.07)';
  g.lineWidth = 0.6;
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * Math.PI, l = 8 + Math.random() * 22;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // Torn paper shows its lighter core just inside the cut.
  g.strokeStyle = 'rgba(255,249,234,0.6)';
  g.lineWidth = 1.6;
  g.stroke(page);
  g.restore();
  // Loose fibres across the cut.
  g.strokeStyle = 'rgba(244,233,211,0.4)';
  g.lineWidth = 0.45;
  for (const [ds, at, [nx, ny]] of sides) {
    for (let k = 0; k < ds.length / 20; k++) {
      const i = Math.floor(Math.random() * ds.length), [x, y] = at(i / (ds.length - 1), ds[i]);
      const out = 0.5 + Math.random() * 1.4, back = 0.6 + Math.random() * 1.6, side = (Math.random() - 0.5) * 5;
      g.beginPath();
      g.moveTo(x - nx * back, y - ny * back);
      g.quadraticCurveTo(x + ny * side * 0.5, y + nx * side * 0.5, x + nx * out + ny * side, y + ny * out + nx * side);
      g.stroke();
    }
  }
}
// The clip's own picture without black bars baked into it, read off its
// first frame: its aspect, and where it sits up and down (object-position).
function framed(video) {
  return new Promise((resolve) => {
    const measure = () => {
      const vw = video.videoWidth, vh = video.videoHeight;
      if (!vw || !vh) return resolve(null);
      const w = 48, h = Math.min(320, Math.round(vh / 2)), cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(video, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h).data;
      const black = (y) => { for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (px[i] + px[i + 1] + px[i + 2] > 42) return false; } return true; };
      let top = 0, bottom = 0;
      while (top < h / 5 && black(top)) top++;
      while (bottom < h / 5 && black(h - 1 - bottom)) bottom++;
      // A row more, so no sliver of a bar is left; a frame black all over (a fade) has no bars.
      if (top >= h / 5 || bottom >= h / 5) top = bottom = 0;
      if (top) top++;
      if (bottom) bottom++;
      resolve({ aspect: vw / (vh * (1 - (top + bottom) / h)), y: top + bottom ? (100 * top) / (top + bottom) : 50 });
    };
    if (video.readyState >= 2) measure();
    else video.addEventListener('loadeddata', measure, { once: true });
    video.addEventListener('error', () => resolve(null), { once: true });
    setTimeout(() => resolve(null), 1500);
  });
}
// The biggest page that fits: frame as wide as allowed, then narrowed until
// the page with its words fits the height.
function layoutPage(el, frame) {
  const aspect = frame?.aspect || 16 / 9, video = el.querySelector('video');
  const W = innerWidth, H = innerHeight, mat = clamp(Math.round(Math.min(W, H) * 0.028), 9, 18), margin = clamp(H * 0.065, 14, 52);
  const leaf = el.querySelector('.leaf');
  if (video) video.style.objectPosition = `50% ${frame?.y ?? 50}%`;
  el.style.setProperty('--mat', mat + 'px');
  let fw = Math.min(W * 0.9, 1080) - 2 * mat;
  for (let i = 0; i < 3; i++) {
    el.style.setProperty('--fw', Math.round(fw) + 'px');
    el.style.setProperty('--fh', Math.round(fw / aspect) + 'px');
    const room = H - 2 * margin - (leaf.offsetHeight - fw / aspect);
    if (fw / aspect <= room + 0.5) break;
    fw = room * aspect;
  }
  drawPaper(leaf.querySelector('canvas'), leaf.offsetWidth, leaf.offsetHeight);
}

let memory = null;
async function openMemory(id) {
  const M = MEMORIES[id], el = $('memory');
  clearTimeout(pending);
  audio.duck(true);
  el.querySelector('.frames').innerHTML = `<video src="assets/memories/${id}.mp4" muted playsinline preload="auto"></video>`;
  const video = el.querySelector('video');
  el.querySelector('h2').textContent = M.title;
  el.querySelector('.note').textContent = M.note;
  el.classList.add('show');
  document.body.classList.add('remembering');
  const closed = new Promise((resolve) => { memory = { resolve, at: Infinity, video, frame: null, covered: false }; });
  video.addEventListener('ended', () => closeMemory(true));
  video.addEventListener('error', () => setTimeout(() => closeMemory(true), 2500));
  // The page is laid out and drawn while the scene goes, once the clip's first frame is in.
  const laid = framed(video).then((frame) => {
    if (memory?.video !== video) return;
    memory.frame = frame;
    layoutPage(el, frame);
  });
  await burn();
  // The page rises as the last of the cat goes.
  await Promise.all([laid, pause(0.4)]);
  if (memory?.video !== video) return closed;
  el.classList.add('open');
  memory.at = performance.now();
  video.play().catch(() => {});
  // With the page and its dusk up, nothing of the scene shows: it is not drawn.
  setTimeout(() => { if (memory?.video === video) memory.covered = true; }, 900);
  return closed;
}
function closeMemory(force = false) {
  if (!memory || (!force && performance.now() - memory.at < 900)) return;
  const el = $('memory'), { resolve, video } = memory;
  memory = null;
  el.classList.remove('open');
  audio.duck(false);
  body.calmUntil = performance.now() + 450;
  // As the page goes, the scene comes back from the cat beneath it.
  setTimeout(() => {
    if (!memory) revealSoon();
    resolve();
  }, 250);
  setTimeout(() => {
    video.remove();
    if (!memory) el.classList.remove('show');
  }, 500);
}
$('memory').addEventListener('click', () => closeMemory());
addEventListener('resize', () => { if (memory?.frame) layoutPage($('memory'), memory.frame); });

// A dark chapter card stands on the dusk a memory opens onto: the scene closes
// in on the cat first, and afterwards grows back from it. A white card is a
// sheet of paper laid over the scene. A card after a card turns over: its
// words go, the sheet changes, the new words come.
async function card(lines, { seconds = 0, white = false } = {}) {
  const el = $('card');
  clearTimeout(pending);
  document.body.classList.add('remembering');
  if (el.classList.contains('show')) {
    el.classList.add('swap');
    await pause(0.5);
    // The sheet turns (paper to dusk or back) before the new words come.
    if (el.classList.contains('white') !== white) {
      el.classList.toggle('white', white);
      await pause(0.8);
    }
  } else if (!white && veil.dissolve < 1) {
    await burn(0.7);
    // The card comes up as the last of the cat goes, not over it.
    await pause(0.35);
  } else if (white && veil.dissolve >= 1) {
    // From the dusk (after a memory) the paper spreads out of the middle like
    // light, instead of the whole frame passing through grey.
    el.classList.remove('white', 'swap', 'lift');
    el.classList.add('show');
    el.getBoundingClientRect();
  }
  el.classList.remove('swap', 'lift');
  el.classList.toggle('white', white);
  // A few words alone ("春天", "又一个冬天") are set larger than a chapter title.
  el.classList.toggle('word', !lines.chapter && !lines.line && (lines.title || '').length <= 6);
  el.querySelector('.chapter').textContent = lines.chapter || '';
  el.querySelector('.title').textContent = lines.title || '';
  el.querySelector('.line').textContent = lines.line || '';
  el.classList.add('show');
  await wait(seconds);
}
async function uncard() {
  const el = $('card');
  clearTimeout(pending);
  if (!el.classList.contains('show')) return;
  if (el.classList.contains('white')) {
    // The paper lifts straight off the scene, whole again beneath it.
    shut(0);
    document.body.classList.remove('remembering');
    el.classList.remove('show');
    return wait(1.2);
  }
  // Shut under the card, the scene grows back from the cat as the card lifts.
  shut(1);
  el.classList.add('lift');
  el.classList.remove('show');
  await pause(0.15);
  reveal(1.25);
  await pause(0.75);
}

// ---------------------------------------------------------------- speech
// Words in a bubble over whoever says them: the cat, a standee, or a point.
const bubbles = [];
// `name`: who it is, written small over the words, so a line is never taken
// for the story's own voice (which stands at the foot of the frame, unframed).
function speak(text, who, seconds = 3.2, name = '') {
  const el = document.createElement('div');
  el.className = 'bubble';
  el.textContent = text;
  if (name) { el.dataset.name = name; el.classList.add('named'); }
  document.body.appendChild(el);
  bubbles.push({ el, who, until: gameTime + seconds });
  requestAnimationFrame(() => el.classList.add('show'));
  return wait(seconds);
}
function bubbleAnchor(who) {
  const u = current.S.unit ?? 1;
  if (who === 'cat') return V(body.pos.x, body.pos.y + 0.42 * u * body.k, body.pos.z);
  if (Array.isArray(who)) return V(...who);
  const f = figures.get(who);
  return f ? f.pos.clone().add(V(0, f.height * 0.98, 0)) : null;
}
function updateBubbles() {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i], at = bubbleAnchor(b.who);
    if (at) {
      const s = at.project(camera);
      b.el.style.transform = `translate(${(s.x * 0.5 + 0.5) * innerWidth}px, ${(-s.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    }
    if (gameTime > b.until) {
      b.el.classList.remove('show');
      if (gameTime > b.until + 0.6) { b.el.remove(); bubbles.splice(i, 1); }
    }
  }
}

// A film clip as part of the story (no memory caption), with the line said
// over it, opened and closed through the veil like a memory. Without the clip
// yet, the line alone on a white card.
async function playFilm(id, { line = '', lineAt = 0.4, meow = true } = {}) {
  const url = `assets/memories/${id}.mp4`;
  const ok = await fetch(url, { method: 'HEAD' }).then((r) => r.ok).catch(() => false);
  audio.duck(true);
  if (!ok) {
    if (meow) audio.meow(body.stage.voice);
    await card({ title: line }, { seconds: testMode ? 1 : 4.5, white: true });
    audio.duck(false);
    // The paper lifts, unless the story turns straight to another card.
    clearTimeout(pending);
    pending = setTimeout(uncard, 60);
    return;
  }
  const el = $('film');
  el.querySelector('.frames').innerHTML = `<video src="${url}" muted playsinline preload="auto"></video>`;
  el.querySelector('.line').textContent = '';
  const video = el.querySelector('video');
  document.body.classList.add('remembering');
  await burn();
  await pause(0.4);
  el.classList.add('show');
  video.play().catch(() => {});
  await new Promise((resolve) => {
    let said = false;
    video.addEventListener('timeupdate', () => {
      if (!said && video.duration && video.currentTime > video.duration * lineAt) {
        said = true;
        if (meow) audio.meow(body.stage.voice);
        el.querySelector('.line').textContent = line;
        el.querySelector('.line').classList.add('show');
      }
    });
    video.addEventListener('ended', resolve);
    video.addEventListener('error', () => setTimeout(resolve, 1500));
  });
  await wait(1.2);
  el.classList.remove('show');
  el.querySelector('.line').classList.remove('show');
  audio.duck(false);
  await pause(0.9);
  video.remove();
  revealSoon();
}

// ---------------------------------------------------------------- weather
let blizzard = null, snowLayers = [], night = null, prints = null, windSaid = '', journeyK = 0, torchFrom = null;
const gust = new SecondOrder(0.6, 0.9, 0, 0), poolLevel = new SecondOrder(0.4, 1, 0, 0), torchLevel = new SecondOrder(0.5, 1, 0, 0);
// Snow in three depths (a fine dust over the valley, the flakes around the
// cat, a few big soft ones near the lens), the night's light on the road, and
// the cat's prints in the snow. knob nonight: no night light (measurement).
function setSnow(act) {
  for (const l of snowLayers) l.dispose();
  night?.dispose();
  prints?.dispose();
  snowLayers = [];
  night = prints = torchFrom = null;
  journeyK = 0;
  const u = current.S.unit ?? 1;
  if (!act.snow) return;
  // Far to near, so the nearer flakes are drawn over the farther ones.
  Object.values(act.snow).forEach((spec, i) => snowLayers.push(new Snowfall(scene, { ...spec, count: spec.count[phone ? 0 : 1], order: 58 + i }, u)));
  if (act.night && !knob('nonight')) night = new NightLight(scene, act.night, { world: current.world, ground: current.pick.geometry, unit: u, renderer, live: () => current.splat.visible });
  if (act.prints) prints = new PawPrints(scene, { ...act.prints, unit: u });
  gust.reset(0);
  poolLevel.reset(1);
  torchLevel.reset(0);
}
function startBlizzard(config) {
  const u = current.S.unit ?? 1;
  const base = { walk: body.walkSpeed, run: body.runSpeed };
  blizzard = new Blizzard({
    scene, body, world: current.world, unit: u, audio,
    onHit(amount) {
      // The journey leaves it snowy, never buried; the last of it comes when it stops.
      catSnow.value = Math.min(0.75, catSnow.value + amount);
      shiver = Math.max(shiver, 0.9);
      if (Math.random() < 0.45) D.meow();
    },
    onGust(phase) {
      const say = { warn: '风要来了！快躲到发亮的圈里', open: '被风吹回去了……', safe: '躲好了，等风过去', calm: '往北京走，躲开地上的影子' }[phase];
      if (say && say !== windSaid) { windSaid = say; setHint(say); }
    },
    onProgress(k) {
      journeyK = Math.max(journeyK, Math.min(1, k));
      $('journey').style.setProperty('--k', Math.min(1, k).toFixed(3));
    }
  });
  blizzard.base = base;
  $('journey').classList.add('show');
  setHint('往北京走，躲开地上的影子');
  return blizzard.run(config).then(() => {
    body.walkSpeed = base.walk;
    body.runSpeed = base.run;
    setHint('');
  });
}
const windDir = V(-0.93, 0, 0.37), wind = V(), flakeLight = V();
// How much of the act's snow falls (chapter 5 brings it in as the cat nears the blank pages).
let snowK = 1;
// The night's pools of light: around the cat, and under the torch that finds it.
const lights = [{ at: V(), level: 0 }, { at: V(), level: 0, r: 2.2 }];
function updateWeather(dt) {
  if (blizzard?.active) {
    blizzard.update(dt);
    const slow = 0.85 * (1 - 0.25 * catSnow.value);
    body.walkSpeed = blizzard.base.walk * slow;
    body.runSpeed = blizzard.base.run * slow;
  }
  const snowing = snowLayers.length > 0;
  // The wind swells into a gust and eases off again; between gusts it still breathes.
  const g = gust.update(dt, blizzard?.active ? blizzard.windStrength : snowing ? 0.2 : 0);
  const storm = clamp((g - 0.25) / 0.75, 0, 1);
  const u = current.S.unit ?? 1;
  if (snowing) {
    // Between gusts the air wanders a little; a gust blows straight down the road.
    const w = blizzard?.wind || windDir, speed = (0.4 + 6.5 * g * g) * (1 + 0.22 * Math.sin(gameTime * 0.7) * Math.sin(gameTime * 1.9)) * u;
    const turn = (1 - g) * 0.5 * Math.sin(gameTime * 0.23) * Math.sin(gameTime * 0.61 + 1), c = Math.cos(turn), s = Math.sin(turn);
    wind.set((w.x * c - w.z * s) * speed, 0, (w.x * s + w.z * c) * speed);
    // Focus on the cat; the flakes around it catch its light.
    const focus = camera.position.distanceTo(body.pos);
    flakeLight.set(body.pos.x, body.pos.y + 0.35 * u, body.pos.z);
    for (const l of snowLayers) l.update(dt, gameTime, { wind, fall: (1.1 + 0.8 * g) * u, density: (0.55 + 0.25 * g) * snowK, focus, streak: 0.012 + 0.018 * g * g, pool: flakeLight, poolI: 0.55 * poolLevel.y, renderer });
  }
  if (night) {
    // The cat's pool dims while it curls up in the snow; the torch brings its
    // own once it is held up next to the cat (moved there from where it lit).
    const [own, torch] = lights;
    own.level = poolLevel.update(dt, 1 - 0.45 * clamp((catSnow.value - 0.6) / 0.3, 0, 1));
    const ground = body.world.landing(body.pos.x, body.pos.y + 0.08 * u, body.pos.z, 2 * u, 0.05 * u);
    own.at.set(body.pos.x, ground ? ground.y : body.pos.y, body.pos.z);
    const lamp = glows.get('torch');
    if (lamp?.on && !torchFrom) torchFrom = lamp.at.clone();
    torch.level = torchLevel.update(dt, lamp?.on && !lamp.at.equals(torchFrom) ? 1 : 0);
    if (lamp && torch.level > 0.002) {
      const x = lamp.at.x - 0.85 * u, z = lamp.at.z + 0.15 * u, under = current.world.landing(x, lamp.at.y, z, 3 * u, 0.05 * u);
      torch.at.set(x, under ? under.y : lamp.at.y - 1.1 * u, z);
    }
    night.update(camera, { shot: cam.base, pools: lights, time: gameTime, gust: storm, wind, journey: journeyK });
  }
  prints?.update(dt, gameTime, body, 0.115 * u * body.k, 0.03 * u * body.k, renderer);
  // A gust whitens the air a little more; between gusts the night stays clear and dark.
  $('storm').style.opacity = snowing ? (0.03 + 0.17 * storm).toFixed(3) : '0';
  audio.wind(snowing ? g : 0);
  if (snowTo) {
    snowTo.t += dt;
    catSnow.value = THREE.MathUtils.lerp(snowTo.from, snowTo.to, Math.min(1, snowTo.t / snowTo.dur));
    if (snowTo.t >= snowTo.dur) snowTo = null;
  }
}

// ---------------------------------------------------------------- time
let gameTime = 0;
const timers = [], waiters = [];
function wait(seconds) {
  if (seconds <= 0) return Promise.resolve();
  return new Promise((resolve) => timers.push({ at: gameTime + seconds, resolve }));
}
function until(fn) { return new Promise((resolve) => waiters.push({ fn, resolve })); }
function tickTime(dt) {
  gameTime += dt;
  for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= gameTime) { timers[i].resolve(); timers.splice(i, 1); }
  for (let i = waiters.length - 1; i >= 0; i--) if (waiters[i].fn()) { waiters[i].resolve(); waiters.splice(i, 1); }
}

// ---------------------------------------------------------------- the cat's acting
// A beat can ask the cat to lie down, knead, reach out or look about; the
// animator reads these as the same pose hints the walk uses.
let pose = null, faceTo = null, callT = 0, held = null, growth = null, gaitNow = null;
function poseHints(motion, dt) {
  if (!pose) return;
  pose.t += dt;
  const t = pose.t;
  switch (pose.kind) {
    // (Asked to lie or sit down, the drawn cat starts at once: the levels begin past where its drawing changes.)
    case 'rest': motion.rest = Math.max(0.31, smoother(clamp(t / 0.9, 0, 1))); motion.curl = 1; break;
    case 'knead': motion.rest = 0.3 * smoother(clamp(t / 0.6, 0, 1)); motion.reach = 0.28 + 0.5 * Math.max(0, Math.sin(t * 6.2)); motion.act = 'knead'; break;
    case 'reach': motion.reach = 0.95 * Math.sin(Math.PI * clamp(t / 1.3, 0, 1)); break;
    case 'paw': motion.reach = 0.75 * smoother(clamp(t / 0.7, 0, 1)); break;
    case 'look': motion.glance = 0.25 * Math.sin(t * 1.3); break;
    case 'crouch': motion.rest = Math.max(0.31, 0.38 * smoother(clamp(t / 0.6, 0, 1))); break;
    case 'scrub': {
      // From and to: frames, or the action's own named ones (its card's marks).
      const at = (v) => (typeof v === 'string' ? cat.mark?.(pose.act, v, body.age) ?? 0 : v);
      const from = at(pose.from), span = at(pose.to) - from;
      motion.act = pose.act;
      motion.frame = from + Math.sign(span) * Math.min(Math.abs(span), Math.floor(t * 24 * (pose.rate ?? 1)));
      break;
    }
    // Any other pose is a drawn action of its own (eating, digging, looking up, whatever a card says
    // it draws): a new action needs its card, not a line here.
    default: motion.act = pose.kind;
  }
}

// ---------------------------------------------------------------- director
// What a beat's script can do. Everything that takes time returns a promise.
const D = {
  V,
  cat: body,
  wait,
  until,
  say: (text, seconds) => caption(text, seconds),
  hint: (text) => setHint(text),
  memory: (id) => openMemory(id),
  card: (lines, opts) => card(lines, opts),
  uncard,
  figure: (id) => figures.get(id),
  add: (id, spec) => addFigure(id, spec),
  show: (id, seconds) => figures.show(id, seconds),
  hide: (id, seconds) => figures.hide(id, seconds),
  travel: (id, points, speed, opts) => figures.travel(id, points, speed, opts),
  // A pose, by name; a 'scrub' plays a drawn action's frames from..to (numbers, or the names its card
  // marks them by; 24 a second, `rate` times; backwards when `to` is the earlier) and holds the last.
  pose(kind, opts = {}) { pose = kind ? { kind, t: 0, ...opts } : null; },
  // A thing that takes up floor (a bowl, the tray) lets the cat right up to it
  // while it uses it, and takes its floor back after.
  unblock(id, off) {
    const f = figures.get(id);
    if (!f) return;
    if (f.heldBlock === undefined) f.heldBlock = f.block;
    f.block = off ? null : f.heldBlock;
  },
  face(target) {
    if (target == null) faceTo = null;
    else if (typeof target === 'number') faceTo = target;
    else faceTo = headingOf(target[0] - body.pos.x, target[2] - body.pos.z);
  },
  async walk(to, { run = null, radius = 0.07 } = {}) {
    pose = null;
    const r = await body.walkTo(V(...to), { run, radius });
    if (r !== 'arrived') body.teleport(...to);
    return r;
  },
  leap(to) {
    pose = null;
    const p = V(...to);
    body.heading = headingOf(p.x - body.pos.x, p.z - body.pos.z);
    body.startJump(p, p.y > body.pos.y);
    return new Promise((resolve) => { body.jump.done = resolve; });
  },
  grow(stageName, seconds = 2.5) {
    const to = STAGES[stageName], from = body.k;
    growth = { to, from, t: 0, dur: seconds };
    return wait(seconds);
  },
  shot: (name, seconds) => setShot(name, seconds),
  grade: (name, seconds) => setGrade(name, seconds),
  glow(id, on) { const g = glows.get(id); if (g) g.on = on; },
  sound: (name, gain) => audio.play(name, gain),
  meow() { audio.meow(body.stage.voice); callT = 0.58; },
  purr(on) { purring = on; audio.loop('purr', on, 0.45); },
  bell: () => audio.bell(),
  buzz: () => audio.buzz(),
  music: (name, rise) => audio.music(name, rise),
  carry(id, offset, rear = offset) { held = { id, offset, rear }; body.mode = 'held'; body.goal = null; },
  // Where a point drawn on a standee sits in the world: x across the picture
  // (flipped with it), y up, z toward the camera, all in standee heights.
  onFigure: (id, offset) => figures.pointOn(id, offset, camera).toArray(),
  sister: {
    pose(kind) { sister.pose = kind ? { kind, t: 0 } : null; },
    face(target) { sister.face = target == null ? null : headingOf(target[0] - sister.holder.position.x, target[2] - sister.holder.position.z); }
  },
  release() { held = null; body.mode = 'ground'; },
  lockCamera(on) { cam.lock = on; },
  free(on) { game.free = on; },
  speak: (text, who, seconds, name) => speak(text, who, seconds, name),
  film: (id, opts) => playFilm(id, opts),
  blizzard: (config) => startBlizzard(config),
  journey(on) { $('journey').classList.toggle('show', on); },
  snow(amount, seconds = 0) { snowTo = { from: catSnow.value, to: amount, t: 0, dur: Math.max(seconds, 1e-3) }; },
  shiver(seconds) { shiver = Math.max(shiver, seconds); },
  glowAt(id, at) { const g = glows.get(id); if (g) g.at.set(...at); }
};

// ---------------------------------------------------------------- chapter scripts
// A chapter of the script (story.js) is one async script over D. It waits on
// beats the player brings the cat to, on taps at targets, on things the cat
// fetches, and on the album, as the 2D game's chapters do.
const PAW_SVG = '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="40" rx="13" ry="11"/><ellipse cx="17" cy="26" rx="5.5" ry="7"/><ellipse cx="27" cy="18" rx="5.5" ry="7.5"/><ellipse cx="38" cy="18" rx="5.5" ry="7.5"/><ellipse cx="48" cy="26" rx="5.5" ry="7"/></svg>';
// A place to tap: a soft ring with a paw on a point of the scene (or of a figure).
const targets = new Set();
// `anchor` may also be a place on the screen itself ({ screen: [x, y] }, fractions of it). `over`: it
// stands on a card (the prologue's dark), with `word` under it for what to do.
function target(anchor, { ring = 34, over = false, word = '' } = {}) {
  const el = document.createElement('div');
  el.className = over ? 'tgt over' : 'tgt';
  el.style.setProperty('--r', `${ring}px`);
  el.innerHTML = `<i></i><b>${PAW_SVG}</b><u></u>${word ? `<em>${word}</em>` : ''}`;
  document.body.appendChild(el);
  const t = { el, anchor, on: null, screen: null };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    rouse();
    if (t.on) t.on(e.clientX, e.clientY);
    else el.animate([{ scale: 1 }, { scale: 0.9 }, { scale: 1 }], { duration: 220 });
  });
  targets.add(t);
  placeTarget(t);
  return t;
}
function placeTarget(t) {
  const a = typeof t.anchor === 'function' ? t.anchor() : t.anchor;
  t.screen = a && (a.screen ? { x: a.screen[0] * innerWidth, y: a.screen[1] * innerHeight } : toScreen(Array.isArray(a) ? V(...a) : a));
  if (!t.screen) { t.el.style.transform = 'translate(-999px, 0)'; return; }
  // Past the edge of what the shot can show: kept at the edge, an arrow pointing on to it.
  const m = 48, x = clamp(t.screen.x, m, innerWidth - m), y = clamp(t.screen.y, m, innerHeight - m);
  const off = Math.hypot(x - t.screen.x, y - t.screen.y) > 1;
  t.el.classList.toggle('edge', off);
  if (off) t.el.style.setProperty('--turn', `${Math.atan2(t.screen.y - y, t.screen.x - x).toFixed(3)}rad`);
  t.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
}
function untarget(t) {
  if (!t || !targets.has(t)) return;
  targets.delete(t);
  t.el.classList.add('gone');
  setTimeout(() => t.el.remove(), 500);
}
function tapOn(t) {
  return new Promise((resolve) => {
    t.el.classList.add('wait');
    t.on = (x, y) => {
      t.on = null;
      t.el.classList.remove('wait');
      t.el.animate([{ scale: 1 }, { scale: 0.82 }, { scale: 1 }], { duration: 260 });
      ripple(x, y);
      resolve();
    };
  });
}
// Two taps, each answered by `each(n)` before the next is taken.
async function touchTwice(t, each) {
  for (let n = 1; n <= 2; n++) {
    await tapOn(t);
    await each(n, t);
  }
}
// The waiting target nearest the middle of the screen takes a key press.
function keyTarget() {
  const t = [...targets].find((x) => x.on && x.screen);
  if (t) t.on(t.screen.x, t.screen.y);
  return Boolean(t);
}

// Things the cat fetches: a small drawing of the thing, glowing, where it lies.
const things = new Map();
// Drawn half as large again as it would lie there, and named: a thing has to
// be known at a glance from across the room (its name on a small tag over it).
const THING_SIZE = 1.5;
async function placeThing(id, { item, at, height = 0.08, stand = at, verb = `叼起${ITEMS[item].name}`, flip = false }) {
  height *= THING_SIZE;
  await addFigure(`thing-${id}`, { src: ITEMS[item].src, at, height, ground: true, shadow: 0.35, flip });
  addGlow({ id: `thing-${id}`, at: [at[0], at[1] + height * 0.55, at[2]], color: 'rgba(255,226,160,0.9)', size: 0.09, strength: 0.75, flicker: 0.12 });
  const tag = document.createElement('div');
  tag.className = 'thingtag';
  tag.textContent = ITEMS[item].name;
  document.body.appendChild(tag);
  const u = current.S.unit ?? 1, top = V(at[0], at[1] + (height + 0.035) * u, at[2]);
  const follow = () => {
    const q = toScreen(top);
    tag.style.transform = q ? `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) translate(-50%, -100%)` : 'translate(-999px, 0)';
    tag.classList.toggle('show', Boolean(q) && !game.busy && !albumUp);
  };
  steps.add(follow);
  things.set(id, { id, item, at, stand, height, verb, drop() { steps.delete(follow); tag.remove(); } });
}
// The thing found, held up to the player: large in the middle of the screen,
// its name and what it is. A tap sends it on to the album (so does a moment).
function found(item, from) {
  const el = document.createElement('div');
  el.className = 'found';
  el.innerHTML = `<div><img src="${item.src}" alt=""><b>${item.name}</b><span>${item.what || ''}</span><em>点一下，收进相册</em></div>`;
  el.style.setProperty('--fx', `${from ? from.x - innerWidth / 2 : 0}px`);
  el.style.setProperty('--fy', `${from ? from.y - innerHeight * 0.4 : 0}px`);
  document.body.appendChild(el);
  el.getBoundingClientRect();
  el.classList.add('show');
  audio.chime(0.28);
  return new Promise((resolve) => {
    let timer = 0;
    const done = () => {
      if (!el.classList.contains('show')) return;
      clearTimeout(timer);
      const r = el.querySelector('img').getBoundingClientRect();
      el.classList.remove('show');
      setTimeout(() => el.remove(), 400);
      resolve({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    };
    // Not before it has been seen: a tap meant for the scene would send it off unread.
    setTimeout(() => el.addEventListener('pointerdown', (e) => { e.stopPropagation(); done(); }), 500);
    timer = setTimeout(done, testMode && knob('auto') ? 700 : 9000);
  });
}
// The cat touches the thing; it lifts off and flies into the album button.
async function pickUp(t) {
  D.face(t.at);
  await wait(0.3);
  // The grown cat lowers its head to the thing and takes it in its mouth (a part of the filmed sniff, standing
  // all the while); the kitten, who has no such drawing, puts a paw on it (the filmed tap).
  const grown = body.age !== 'kitten';
  pose = grown ? { kind: 'scrub', act: 'pick', from: 'up', to: 'down', rate: 1.5, t: 0 } : { kind: 'scrub', act: 'tap', from: 'lift', to: 'done', t: 0 };
  await wait(grown ? 0.85 : 0.72);
  const s = toScreen(V(t.at[0], t.at[1] + t.height * 0.5, t.at[2]));
  figures.hide(`thing-${t.id}`, 0.12);
  const g = glows.get(`thing-${t.id}`);
  if (g) g.on = false;
  audio.tap(true, 0.3);
  t.drop();
  // Its head comes up again while the thing is held up to the player.
  if (grown) pose = { kind: 'scrub', act: 'pick', from: 'down', to: 'up', rate: 1.2, t: 0 };
  const held = ITEMS[t.item].what ? await found(ITEMS[t.item], s) : s;
  await flyToAlbum(ITEMS[t.item].src, held);
  things.delete(t.id);
  pose = null;
}
function flyToAlbum(src, from) {
  const btn = $('albumBtn');
  btn.classList.remove('hide');
  const r = btn.getBoundingClientRect(), size = 58;
  const fx = from ? from.x : innerWidth / 2, fy = from ? from.y : innerHeight / 2;
  const el = document.createElement('img');
  el.src = src;
  el.className = 'flyer';
  Object.assign(el.style, { left: `${fx - size / 2}px`, top: `${fy - size / 2}px`, width: `${size}px`, height: `${size}px` });
  document.body.appendChild(el);
  const dx = r.left + r.width / 2 - fx, dy = r.top + r.height / 2 - fy;
  return el.animate([
    { transform: 'translate(0,0) scale(.7)', opacity: 0.7 },
    { transform: `translate(${dx * 0.45}px,${dy * 0.45 - 70}px) scale(1.35)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${dx}px,${dy}px) scale(.45)`, opacity: 0.9 }
  ], { duration: 950, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished.then(() => {
    el.remove();
    audio.chime(0.3);
    btn.animate([{ scale: 1 }, { scale: 1.25 }, { scale: 1 }], { duration: 420 });
  });
}

// iOS plays a video with sound only if that element was first started by a tap.
function unlockVideo() {
  if (!albumVideo.getAttribute('src')) albumVideo.src = 'assets/memories/meet.mp4';
  albumVideo.muted = true;
  albumVideo.play()?.then(() => { albumVideo.pause(); albumVideo.muted = false; }).catch(() => {});
}
// The album as it is on reaching chapter `index`: the pages the chapters
// before it filled, the first photo taped, 以后 still blank.
function albumAt(index) {
  album.filled = new Set(ACTS.slice(0, index).flatMap((a) => a.fills || []));
  album.sealed = true;
  album.laterShown = false;
  album.at = 1;
  album.persist();
  showAlbumButton();
}
async function albumWith(fn) {
  albumUp = true;
  game.busy = true;
  setHint('');
  body.cancelGoal('album');
  try { await fn(); } finally { albumUp = false; showAlbumButton(); }
}

Object.assign(D, {
  // Wait until the player brings the cat here (and the beat's own run has played).
  beat: (spec) => D.anyBeat([spec]),
  anyBeat(specs) {
    // The player has the cat again: whatever the scene had it doing ends.
    pose = null;
    faceTo = null;
    return new Promise((resolve) => {
      game.live = specs.map((x) => ({ radius: 0.3, ...x, resolve }));
      game.busy = false;
      showBeat();
    });
  },
  // A cutscene: the player's taps on the scene wait until it is over.
  busy(on) { game.busy = on; },
  target: (anchor, opts) => target(anchor, opts),
  untarget: (t) => untarget(t),
  tapOn: (t) => tapOn(t),
  touchTwice: (t, each) => touchTwice(t, each),
  ripple: (p) => { const q = toScreen(V(...p)); if (q) ripple(q.x, q.y); },
  thing: (id, spec) => placeThing(id, spec),
  // Wait until the cat has brought back one of these things; which one.
  fetch(ids, hint = '') {
    return D.anyBeat(ids.map((id, i) => {
      const t = things.get(id);
      return { id, hint: i ? '' : hint, verb: t.verb, at: t.stand, label: [t.at[0], t.at[1] + t.height + 0.02, t.at[2]], radius: 0.26, run: () => pickUp(t) };
    }));
  },
  put: (page, item) => albumWith(async () => {
    const img = new Image();
    img.src = ITEMS[item].src;
    await album.place(page, img, $('albumBtn').getBoundingClientRect());
  }),
  albumFirst: () => albumWith(() => album.first()),
  leaf: () => albumWith(() => album.leaf()),
  unseal: () => albumWith(() => album.unseal()),
  later: () => albumWith(() => album.later()),
  closeAlbum() { album.busy = false; album.close(); },
  call: (n) => audio.call(n),
  answer: (n) => audio.answer(n),
  tap: (high, gain) => audio.tap(high, gain),
  collar: (times) => audio.collar(times),
  clock: (on) => audio.loop('clock', on, 0.35),
  wind: (level) => audio.wind(level),
  footsteps: async (n = 4, gap = 0.5) => { for (let i = 0; i < n; i++) { audio.step('wood', { weight: 6, size: 3 }); await wait(gap); } },
  // Put the cat here at once (under a card or a cut).
  place(at, heading = body.heading) { body.cancelGoal('place'); body.teleport(...at, heading); },
  // A light in the scene, made now (a lamp coming on).
  light(spec) { addGlow({ ...spec, on: false }); requestAnimationFrame(() => { const g = glows.get(spec.id); if (g) g.on = true; }); },
  holdCamera(on) { cam.lock = on; },
  // Something to do on the way, not waited on (the durian).
  extra(spec) { game.more.push({ radius: 0.3, ...spec }); },
  // Atlas groups wanted now on top of the chapter's own (the bowl's eating, the tray's digging).
  needAtlas: (groups) => cat.need?.([...(game.act?.atlas ?? []), ...groups]) ?? Promise.resolve(),
  // (The test player's ?auto holds it down by itself.)
  runHold(on) { runHold = on ? { held: testMode && knob('auto'), burst: 0, at: 0, slow: 1, dir: V(1, 0, 0) } : null; game.free = on; },
  runSlow(k) { if (runHold) runHold.slow = k; },
  snowAmount(k) { snowK = k; },
  whiteWash(k) { $('storm').style.opacity = k.toFixed(3); },
  // The view pulls back to the whole painting, and holds there.
  async pullBack(seconds = 3) { cam.lock = true; await wait(seconds); },
  // The player holds the screen down (or the space bar) for `seconds` in all;
  // let go, it waits. `each(k, down, dt)` hears how far along it is, 0 to 1,
  // every frame. (The test player's ?auto holds it down by itself.)
  holdFor(seconds, each) {
    return new Promise((resolve) => { holding = { held: testMode && knob('auto'), t: 0, pace: 0, seconds, each, resolve }; });
  },
  // Something eased over some seconds: `each(k)` hears 0 to 1 every frame.
  glide(seconds, each) {
    let t = 0;
    return new Promise((resolve) => {
      const step = (dt) => { t = Math.min(1, t + dt / seconds); each(smoother(t)); if (t >= 1) { steps.delete(step); resolve(); } };
      steps.add(step);
    });
  },
  // How quickly a light comes on and goes out from now (a blink needs it quick).
  glowRate(id, rate) { const g = glows.get(id); if (g) g.rate = rate; },
  // Whoever is speaking stops (their bubbles go).
  hush() { for (const b of bubbles) b.until = Math.min(b.until, gameTime); },
  // A footfall on a kind of ground (a person's, not the cat's).
  step: (kind) => audio.step(kind, { weight: 6, size: 3 }),
  // The day's small list (以后·家): [[id, text]...] and which of them are done; null takes it away.
  today: (items, done) => today(items, done),
  // A point the frame keeps in view with the cat from now; call what it returns to let it go.
  watch(point) { const f = () => (typeof point === 'function' ? point() : V(...point)); attention.add(f); return () => attention.delete(f); },
  // How much of the frame the cat (or where it was) fills from now: smaller is wider.
  frame(k) { game.frameK = k; },
  // A person gives a small nod (they have noticed the cat).
  nod(id) { const f = figures.get(id); if (f) nods.push({ f, t: 0 }); },
  // A small heart lifts off the cat's back.
  heart() { mark('heart', V(body.pos.x, body.pos.y + body.CAT_H * 0.95, body.pos.z), 1.4, HEART, { '--x': `${Math.round((Math.random() - 0.5) * 26)}px` }); },
  // One of the cat's own small doings (story.js LITTLE) is done: noted, the first time.
  little: (id) => foundLittle(id),
  pageNames: (on) => namePages(on)
});
// The built scene's own moving parts (the cage door), read when asked.
Object.defineProperty(D, 'set', { get: () => current?.set ?? null });


// ---------------------------------------------------------------- chapter 1 kit
// The 2D game's drawings, stood in the 3D cage: the sister (one standee per
// drawing of hers, one shown at a time), the two kittens curled together, the
// hand that waits palm up, the eyes in the dark of the little house, the two
// visitors' shadows. Kitten strips are drawn at 200 px a standing height.
const KITTEN_PX = 200;
let stripMeta = null;
const kittenH = () => 0.7 * 0.36 * (current.S.unit ?? 1) * STAGES.kitten.size;
async function addStrip(id, name, at, { anchor = [0.5, 0.97], hidden = true, flip = false, shadow = 0.1, shade = true, height = null, ...more } = {}) {
  stripMeta ??= await fetch('sprites/sprites.json').then((r) => r.json());
  const m = stripMeta[name];
  await addFigure(id, { src: `sprites/${name}.webp`, frames: { cols: m.cols ?? m.n, rows: m.rows ?? 1, n: m.n, fps: m.fps }, at, height: height ?? (m.fh / KITTEN_PX) * kittenH(), anchor, hidden, flip, shadow, shade, idle: 0, ...more });
  return figures.get(id);
}
// Moves a standee to a point over some seconds, along an arc `arc` high;
// `each` hears how far along it is (0 to 1) every frame.
const tweens = [];
function tween(f, to, seconds, arc = 0, each = null) {
  return new Promise((resolve) => tweens.push({ f, from: f.pos.clone(), to: V(...to), arc, each, t: 0, dur: Math.max(seconds, 1e-3), resolve }));
}
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i];
    w.t = Math.min(1, w.t + dt / w.dur);
    const k = w.arc ? w.t : smoother(w.t);
    w.f.pos.lerpVectors(w.from, w.to, k);
    // The ground under a hop stays where it is; the figure rises off it.
    w.f.floorY = w.arc ? w.f.pos.y : undefined;
    w.f.pos.y += w.arc * 4 * w.t * (1 - w.t);
    w.each?.(w.t);
    if (w.t >= 1) { tweens.splice(i, 1); w.f.floorY = undefined; w.resolve(); }
  }
}
// Walks a standee drawn as a gait strip to a point: up to its pace in a fifth
// of a second, on at that pace, slowing over the last stretch so it stops on
// the spot. Its drawing goes by the ground covered (`stride`: world units a
// cycle of the strip), so the paws keep step with the floor at every speed
// instead of treading at the strip's own rate while the body eases about.
const paces = [];
function paceTo(f, to, speed, stride) {
  return new Promise((resolve) => paces.push({ f, from: f.pos.clone(), to: V(...to), speed, stride, d: 0, v: 0, resolve }));
}
// 以后·家: the day's small things on a slip of paper; each one done gets its paw print.
function today(items, done = []) {
  let el = $('today');
  if (!items) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'today';
    el.innerHTML = '<b>今天</b>' + items.map(([id, text]) => `<span data-id="${id}"><i>${PAW_SVG}</i>${text}</span>`).join('');
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
  }
  for (const id of done) {
    const row = el.querySelector(`[data-id="${id}"]`);
    if (row && !row.classList.contains('done')) { row.classList.add('done'); audio.chime(0.2); }
  }
}
// Chapter 5: each page's name over it while the cat runs past (from the last memory back to the first).
const pageNames = [];
function namePages(on) {
  for (const p of pageNames.splice(0)) p.el.remove();
  if (!on) return;
  RUN_ORDER.forEach((id, i) => {
    const el = Object.assign(document.body.appendChild(document.createElement('div')), { className: 'pagename', textContent: PAGES.find((p) => p.id === id).title });
    pageNames.push({ el, at: V(i * PAGE_RUN.gap, PAGE_RUN.cardW / 1.5 + 0.1, PAGE_RUN.back), seen: false });
  });
  steps.add(() => {
    for (const p of pageNames) {
      const s = Math.abs(body.pos.x - p.at.x) < 1.5 && toScreen(p.at);
      p.el.classList.toggle('show', Boolean(s));
      if (!s) continue;
      // On a phone the page's top is above the picture: the name keeps under the screen's edge, clear of the corners.
      p.el.style.transform = `translate(${clamp(s.x, 170, innerWidth - 150).toFixed(1)}px, ${Math.max(s.y, 58).toFixed(1)}px) translate(-50%, -100%)`;
      if (!p.seen) { p.seen = true; audio.flick(0.06); }
    }
  });
}
// Held down (D.holdFor): it eases into going and out of it, never a jolt.
let holding = null;
const steps = new Set();
function updateHolding(dt) {
  for (const step of [...steps]) step(dt);
  const h = holding;
  if (!h) return;
  const down = h.held || keys.has('Space') || keys.has('ArrowRight') || keys.has('KeyD');
  h.pace = damp(h.pace, down ? 1 : 0, 3, dt);
  h.t = Math.min(h.seconds, h.t + dt * h.pace);
  h.each?.(h.t / h.seconds, down, dt);
  if (h.t >= h.seconds) { holding = null; h.resolve(); }
}
function updatePaces(dt) {
  for (let i = paces.length - 1; i >= 0; i--) {
    const w = paces[i], total = w.from.distanceTo(w.to), a = w.speed / 0.2;
    w.v = Math.min(w.v + a * dt, w.speed, Math.sqrt(2 * a * Math.max(0, total - w.d)) + 0.1 * w.speed);
    w.d = Math.min(total, w.d + w.v * dt);
    w.f.pos.lerpVectors(w.from, w.to, total > 1e-6 ? w.d / total : 1);
    const n = w.f.spec.frames.n;
    w.f.hold = Math.floor((w.d / w.stride) * n) % n;
    if (w.d >= total) { paces.splice(i, 1); w.resolve(); }
  }
}
// Which way across the screen a standee goes from one point to another (1: right), 0 if straight in depth.
function acrossScreen(from, to) {
  const a = from.clone().project(camera).x, b = V(...to).project(camera).x;
  return Math.abs(b - a) > 1e-4 ? Math.sign(b - a) : 0;
}
const sis = {
  poses: { cling: 'ksis-cling', paw: 'ksis-paw', walk: 'ksis-walk', jump: 'ksis-jump' },
  now: null,
  async setup(at, flip = false) {
    for (const [pose, name] of Object.entries(sis.poses)) await addStrip(`sis-${pose}`, name, at, { flip, anchor: pose === 'cling' ? [0.5, 0.975] : [0.5, 0.97] });
    sis.now = null;
    attention.add(sis.seen);
  },
  seen: () => (sis.now && sis.fig()?.opacity > 0.1 ? sis.head() : null),
  fig: (pose = sis.now) => figures.get(`sis-${pose}`),
  // One drawing shown: looping, held on one frame, or played through once.
  pose(pose, { frame = null, once = false } = {}) {
    const prev = sis.fig(), f = sis.fig(pose);
    if (!f) return;
    // One drawing to the next is a cut, as drawn animation steps: two
    // drawings fading through each other read as a ghost.
    if (prev && prev !== f) {
      f.pos.copy(prev.pos);
      f.flip = prev.flip;
      figures.hide(`sis-${sis.now}`, 0);
    }
    // Clinging, she faces out between two of the cage's bars, drawn holding them (never mirrored).
    if (pose === 'cling') f.flip = 1;
    f.hold = frame;
    f.onceAt = once ? gameTime : null;
    figures.show(`sis-${pose}`, prev ? 0 : 0.6);
    sis.now = pose;
  },
  // Faces right (1) or left (-1) across the picture.
  face(dir) { for (const p of Object.keys(sis.poses)) { const f = sis.fig(p); if (f) f.flip = p === 'cling' ? 1 : dir; } },
  at: () => sis.fig()?.pos.toArray() ?? [0, 0, 0],
  head: () => { const p = sis.fig()?.pos; return p ? V(p.x, p.y + kittenH() * (sis.now === 'cling' ? 1.25 : 0.8), p.z) : V(); },
  // A hop by its own phase, not on a clock: she crouches, pushes off,
  // stretches out over the top, reaches down, lands and settles (the strip's
  // six drawings). Its two drawings in the air are already drawn off the
  // floor, so the arc itself is low.
  async hop(to, { arc = 0.045, seconds = 0.5 } = {}) {
    sis.face(acrossScreen(sis.fig().pos, to) || sis.fig().flip);
    sis.pose('jump', { frame: 0 });
    await wait(0.12);
    const f = sis.fig();
    await tween(f, to, seconds, arc * (current.S.unit ?? 1), (t) => { f.hold = t < 0.16 ? 1 : t < 0.5 ? 2 : t < 0.84 ? 3 : 4; });
    await wait(0.07);
    f.hold = 5;
    await wait(0.14);
    sis.pose('paw', { frame: 0 });
  },
  async walk(to, speed = 0.22) {
    sis.face(acrossScreen(sis.fig().pos, to) || sis.fig().flip);
    sis.pose('walk', { frame: 0 });
    const m = stripMeta[sis.poses.walk];
    await paceTo(sis.fig(), to, speed, (m.stride ?? 1) * kittenH() * (m.h / KITTEN_PX));
    sis.pose('paw', { frame: 0 });
  },
  hide() { for (const p of Object.keys(sis.poses)) figures.hide(`sis-${p}`, 0.4); sis.now = null; attention.delete(sis.seen); }
};
// The two kittens as one drawing (curled together), and back again.
async function pairUp(at) {
  await addStrip('pair', 'kkcurl', at, { hidden: true });
  const f = figures.get('pair');
  f.onceAt = gameTime;
  // A quick change, not a slow dissolve: two drawings fading through each
  // other read as a double exposure.
  figures.show('pair', 0.18);
  catHolder.visible = false;
  for (const p of Object.keys(sis.poses)) figures.hide(`sis-${p}`, 0.18);
}
function unpair() {
  figures.hide('pair', 0.18);
  catHolder.visible = true;
  if (sis.now) figures.show(`sis-${sis.now}`, 0.18);
}
// The hand: the 2D game's arm (3 drawings, palm up, the sleeve to the right),
// its sleeve drawn on far past where the drawing was cut (tools/sleeve.py), so
// that at any zoom it runs off the screen: a hand reached in from beyond the
// picture, not an arm ending in the air; were its end ever in view, it fades.
// The cupped palm, where the kitten sits, measured on the drawing from its
// anchor (story.js carries the kitten at the same point).
const PALM = [0.08, 0.55, 0.04];
// At night (the ending) the torch lights a small pool: the sleeve goes back
// into the dark a little past the cuff (`dark`), reaching down to the cat
// from someone crouched above it (`tilt`, radians).
const ARM = { anchor: [0.0755, 0.94], rig: { fade: [0.9, 0.995], feet: 0 }, dark: { fade: [0.6, 0.95], feet: 0 } };
const hand = {
  async come(at, from, height = kittenH() * 1.55, { seconds = 2.2, dark = false, tilt = 0 } = {}) {
    // Held out in the air, it throws no silhouette's shadow on the floor, only a wide faint round one.
    await addStrip('hand', 'arm', from, { hidden: true, anchor: ARM.anchor, rig: dark ? ARM.dark : ARM.rig, shadow: height * 1.3, shadowK: 0.3, shade: false, height, tilt, soft: dark, tint: dark ? [0.98, 0.9, 0.8] : null });
    figures.get('hand').hold = 0;
    figures.show('hand', 0.8);
    attention.add(hand.seen);
    await tween(figures.get('hand'), at, seconds);
  },
  seen: () => (figures.get('hand')?.opacity > 0.1 ? hand.palm() : null),
  palm: () => (figures.get('hand') ? figures.pointOn('hand', PALM, camera) : V()),
  answer(n) { const f = figures.get('hand'); if (f) f.hold = n % 3; },
  async lift(to, seconds = 2.6) { await tween(figures.get('hand'), to, seconds); },
  leave() { figures.hide('hand', 1); attention.delete(hand.seen); }
};
// Two eyes in the dark of the little house, blinking now and then.
const peekEl = document.createElement('div');
peekEl.className = 'peek';
peekEl.innerHTML = '<i></i><i></i>';
document.body.appendChild(peekEl);
let peekAt = null;
function placePeek() {
  const s = peekAt && toScreen(peekAt);
  peekEl.style.transform = s ? `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)` : 'translate(-999px, 0)';
}
// Two people in front of the cage: their shadows come up over it, then sink as they crouch.
const visitorsEl = document.createElement('div');
visitorsEl.id = 'visitors';
visitorsEl.innerHTML = '<img src="assets/figures/lin-stand.png" alt=""><img src="assets/figures/wu-stand.png" alt="">';
document.body.appendChild(visitorsEl);

// A person's shadow thrown on a wall (Lin in the old flat): their standing
// drawing, black and blurred, laid flat on the wall, faint.
const wallShadows = new Map();
async function wallShadow(id, src, at, height, opacity = 0.22, seconds = 2) {
  const img = await loadImage(src);
  const k = 256 / img.height, cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k) + 48;
  cv.height = 256 + 48;
  const g = cv.getContext('2d');
  g.filter = 'brightness(0) blur(7px)';
  g.drawImage(img, 24, 24, cv.width - 48, 256);
  const tex = new THREE.CanvasTexture(cv);
  const w = (height * cv.width) / cv.height;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, height * (cv.height / 256)).translate(0, (height * (cv.height / 256)) / 2 - height * (24 / 256), 0), new THREE.MeshBasicMaterial({ color: 0x1a1220, alphaMap: tex, transparent: true, opacity: 0, depthWrite: false }));
  mesh.position.set(...at);
  mesh.renderOrder = 2;
  scene.add(mesh);
  wallShadows.get(id)?.mesh.removeFromParent();
  wallShadows.set(id, { mesh, to: opacity, rate: opacity / Math.max(seconds, 0.01) });
}
function updateWallShadows(dt) {
  for (const [id, w] of wallShadows) {
    const m = w.mesh.material;
    m.opacity += Math.sign(w.to - m.opacity) * Math.min(Math.abs(w.to - m.opacity), w.rate * dt);
    if (w.to === 0 && m.opacity <= 0) { w.mesh.removeFromParent(); wallShadows.delete(id); }
  }
}
function clearWallShadows() { for (const w of wallShadows.values()) w.mesh.removeFromParent(); wallShadows.clear(); }

Object.assign(D, {
  wallShadow: (id, src, at, height, opacity, seconds) => wallShadow(id, src, at, height, opacity, seconds),
  unshadow(id, seconds = 1.5) { const w = wallShadows.get(id); if (w) { w.to = 0; w.rate = w.mesh.material.opacity / Math.max(seconds, 0.01); } },
  sis,
  pair: (at) => pairUp(at),
  unpair,
  hand,
  peek(at) { peekAt = at ? V(...at) : null; peekEl.classList.toggle('show', Boolean(at)); placePeek(); },
  catHidden(on) { catHolder.visible = !on; },
  // A gait of its own: creeping low goes slower than walking (the filmed creep's own pace).
  gait(name) {
    gaitNow = name;
    body.walkSpeed = body.stage.walk * body.S * (body.pace ?? 1) * (GAIT_PACE[name] ?? 1);
  },
  visitors(state) { visitorsEl.className = state || ''; },
  async leapTo(p) { const q = Array.isArray(p) ? p : p.toArray(); await D.leap(q); }
});

// ---------------------------------------------------------------- figures
const RIDER_PX = 194; // canvas pixels per metre of bike at scale 1
// A rider: the film's two cyclists, pedals turning with the distance ridden,
// seen from the side while crossing the view and from behind once the road
// leads away. Lit warm from the low sun behind them.
const RIDER_CANVAS = [512, 576], RIDER_GROUND = 481, REAR_SCALE = 3.2;
function riderPaint(name) {
  const off = document.createElement('canvas');
  [off.width, off.height] = RIDER_CANVAS;
  const o = off.getContext('2d');
  return (g, w, h, f, time) => {
    const s = f.state, m = (s.travel / f.height) * 2.59;
    o.clearRect(0, 0, w, h);
    if (s.view === 'rear') window.Cyclists.rear(o, name, w * 0.5 - 1.6 * REAR_SCALE, RIDER_GROUND + 0.85 * REAR_SCALE, REAR_SCALE, m * 3, m * RIDER_PX / 7, riderArt, false);
    else window.Cyclists.draw(o, name, w * 0.5, RIDER_GROUND, 1, m * RIDER_PX, m * 3, time, riderArt, s.lean || 0);
    o.globalCompositeOperation = 'source-atop';
    const light = o.createLinearGradient(f.flip > 0 ? 60 : 450, 0, f.flip > 0 ? 450 : 60, 0);
    light.addColorStop(0, 'rgba(255,200,140,0.42)');
    light.addColorStop(1, 'rgba(110,64,78,0.3)');
    o.fillStyle = light;
    o.fillRect(0, 0, w, h);
    o.globalCompositeOperation = 'source-over';
    g.save();
    g.filter = 'blur(0.5px) saturate(0.88)';
    g.drawImage(off, 0, 0);
    g.restore();
  };
}
function addFigure(id, spec) {
  const S = current.S;
  const u = S.unit ?? 1;
  const resolved = { ...spec, height: spec.height * u, shadow: spec.shadow ? spec.shadow * u : 0, block: spec.block ? { r: spec.block.r * u, h: spec.block.h * u } : null };
  if (spec.rider) Object.assign(resolved, { paint: riderPaint(spec.rider), canvas: RIDER_CANVAS, anchor: [0.5, RIDER_GROUND / RIDER_CANVAS[1]] });
  // A bare name is one of the 2D game's pictures; a path is the prototype's own (people/).
  else resolved.src = spec.src.includes('/') ? spec.src : `assets/figures/${spec.src}`;
  if (spec.at && spec.ground !== false) {
    const g = current.world.landing(spec.at[0], spec.at[1] + 0.4 * u, spec.at[2], 2 * u, 0.05 * u);
    if (g) resolved.at = [spec.at[0], g.y + (spec.lift || 0) * u, spec.at[2]];
  }
  return figures.add(id, resolved);
}

// ---------------------------------------------------------------- acts
let current = null;
// live: the beats a chapter's script is waiting on (any one of them will do).
// more: things to do that a chapter's script laid out on the way (optional, like extras).
// did: the extras done at least once this chapter (they stop twinkling; `seen` ones cannot be done again).
// rest: the thing the cat has just done where it stands (by id). Its prompt stays away until the cat
// has left the spot: offered again at once it is noise, and it lay over the next thing's light.
const game = { index: -1, act: null, beat: 0, busy: true, free: false, started: false, seen: new Set(), did: new Set(), rest: null, live: [], more: [] };
const store = {
  get() { try { return JSON.parse(localStorage.getItem('cat-journey-3d') || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem('cat-journey-3d', JSON.stringify(v)); } catch {} }
};
// The album's own part of the save (pages filled, the tape, the 以后 page),
// kept in the same record; the album calls store() whenever it changes.
const albumSave = (() => {
  const data = { ...(store.get().album || {}) };
  data.store = () => { const { store: _, ...rest } = data; store.set({ ...store.get(), album: rest }); };
  return data;
})();

// The album (album.js, from the 2D game): given at the end of chapter 1, and
// in the HUD from then on.
const albumVideo = document.createElement('video');
albumVideo.playsInline = true;
albumVideo.preload = 'auto';
Object.assign(albumVideo.style, { position: 'fixed', zIndex: 60, display: 'none', background: '#000', borderRadius: '2px' });
document.body.appendChild(albumVideo);
const album = new Album(PAGES, {
  sound: audio,
  items: ITEMS,
  hug: Array.from({ length: 6 }, (_, i) => `album/hug-${i}.webp`),
  save: albumSave,
  firstBack: FIRST_BACK,
  video: albumVideo,
  wait: (seconds) => pause(seconds),
  auto: testMode && knob('auto')
});
album.say = (text, seconds) => caption(text, seconds ?? 2.6);
let albumUp = false;
function showAlbumButton() { $('albumBtn').classList.toggle('hide', !album.filled.size); }
$('albumBtn').addEventListener('click', async () => {
  if (albumUp || !game.started || (game.busy && !game.free) || album.busy) return;
  albumUp = true;
  const was = game.busy;
  game.busy = true;
  body.cancelGoal('album');
  await album.open(album.at || 1);
  game.busy = was;
  albumUp = false;
});

// Only this act's painting and the next one stay loaded: three paintings of
// two million splats each are too much for a phone.
function keepScenes(act) {
  const next = ACTS[ACTS.indexOf(act) + 1]?.scene;
  for (const id of Object.keys(loaded)) {
    if (id === act.scene || id === next) continue;
    const s = loaded[id];
    scene.remove(s.splat);
    s.splat.dispose?.();
    delete loaded[id];
    delete loading[id];
  }
  if (next) loadScene(next).catch((e) => console.warn('场景没有载入', next, e));
}

async function setupAct(act) {
  // The cat's drawings this chapter uses (atlas groups, besides core); the rest are let go.
  const drawings = cat.need?.(act.atlas ?? []);
  const next = await loadScene(act.scene);
  await drawings;
  // From here to the scene's own moving parts being set (living, the body's world) nothing waits: a frame
  // drawn in between would follow the new scene's rooms with the last one's shots (it stopped on that once).
  current = next;
  // A built scene lights the figures from its own painting; one with none
  // (the album's pages) leaves them their drawn light.
  backdrop.override = current.set ? current.set.lighting ?? { lightAt: () => false, average: () => false } : null;
  for (const s of Object.values(loaded)) s.splat.visible = s === current;
  keepScenes(act);
  backdrop.setOccluder(current.pick.geometry);
  backdrop.invalidate();
  living?.setScene(act.scene, current.S);
  scene.background = new THREE.Color(current.S.background ?? 0x1d1712);
  sun.position.set(...(current.S.sunFrom || [3, 4, -5]));
  body.place(current.world, current.S);
  if (current.set && !current.nav && current.S.navStage) {
    body.grow(STAGES[current.S.navStage]);
    current.nav = new Nav(buildNav(body, current.world, current.S));
  }
  body.nav = current.nav;
  body.pace = act.pace ?? 1;
  body.grow(STAGES[act.stage], act.catSize ?? STAGES[act.stage].size);
  body.teleport(...act.spawn.at, act.spawn.heading ?? 0);
  await placeSister(act.sister);
  pose = null; faceTo = null; held = null; growth = null;
  cat.stand?.();
  // Whatever the last chapter left (the cat hidden in her arms at the ending,
  // carried on a palm), this one starts with it on its own feet, in sight.
  catHolder.visible = true;
  body.mode = 'ground';
  figures.clear();
  clearGlows();
  figures.shared.lift.value.fromArray(current.S.lift ?? [0, 0, 0]);
  await Promise.all((act.figures || []).map((f) => addFigure(f.id, f)));
  if (act.carry) D.carry(act.carry.id, act.carry.offset, act.carry.rear);
  for (const g of act.glows || []) addGlow(g);
  blizzard?.stop();
  blizzard = null;
  setSnow(act);
  $('journey').classList.remove('show');
  catSnow.value = act.catSnow ?? 0;
  snowTo = null;
  shiver = 0;
  setShot(act.shot, 0);
  setGrade(act.grade, 0);
  audio.music(act.music);
  setHint('');
  if (knob('nosplat')) current.splat.visible = false;
  if (knob('nocat')) catHolder.visible = false;
  if (knob('nocss')) {
    canvas.style.filter = 'none';
    for (const id of ['wash', 'glaze', 'vignette', 'glows', 'dream', 'storm', 'motes']) $(id).style.display = 'none';
  }
}

async function playAct(index) {
  const act = ACTS[index];
  game.index = index;
  game.act = act;
  game.beat = 0;
  game.busy = true;
  game.free = false;
  game.live = [];
  game.more = [];
  game.seen.clear();
  game.did.clear();
  game.rest = null;
  runHold = null;
  holding = null;
  for (const t of things.values()) t.drop();
  things.clear();
  steps.clear();
  namePages(false);
  today(null);
  D.hush();
  snowK = 1;
  game.frameK = null;
  clearWallShadows();
  cam.lock = false;
  $('storm').style.opacity = '';
  for (const t of [...targets]) untarget(t);
  attention.clear();
  things.clear();
  store.set({ ...store.get(), act: index });
  $('caption').classList.remove('show');
  setHint('');
  // Films that come before the chapter's card (chapter 4's two cities).
  if (act.before) await act.before(D);
  if (act.scene) {
    await card({ chapter: act.chapter, title: act.title, line: act.line }, { seconds: testMode ? 0.2 : act.cardSeconds ?? 2.6, white: Boolean(act.cardWhite) });
    await setupAct(act);
    renderChapter();
    // Each act opens on the whole painting before the camera finds the cat.
    cam.overview = gameTime + (testMode || act.script ? 0 : 3.2);
    if (!act.holdCard) await uncard();
  } else {
    // A chapter with no place (the prologue): the dusk alone.
    await card({}, { seconds: 0 });
    $('chapter').textContent = act.chapter;
  }
  if (act.script) {
    try {
      await act.script(D);
    } catch (e) {
      console.error('这一章出了错', act.id, e);
    }
    return finishAct();
  }
  game.busy = false;
  showBeat();
  if (act.enter) act.enter(D);
}
// The chapter is over: the next one, or (after the last of the story) the title again.
async function finishAct() {
  const act = game.act;
  game.busy = true;
  game.live = [];
  if (act.outro) await act.outro(D);
  const reached = Math.max(store.get().reached ?? 0, game.index + 1);
  store.set({ ...store.get(), reached });
  window.__chapterDone = act.id;
  if (!act.last && game.index + 1 < ACTS.length) return playAct(game.index + 1);
  ending();
}

function renderChapter() {
  const act = game.act;
  $('chapter').textContent = `${act.chapter} · ${act.title}`;
}

function beatNow() { return game.live[0] || game.act?.beats?.[game.beat] || null; }
function spotOf(b) { return typeof b.at === 'function' ? b.at(D) : b.at; }
function showBeat() {
  const b = beatNow();
  setHint(b ? b.hint : '');
  if (b?.auto) runBeat(b);
}

async function runBeat(b) {
  game.busy = true;
  body.cancelGoal('beat');
  setHint('');
  // A beat the chapter's script waits on: the script goes on from here.
  const live = game.live.includes(b);
  if (live) game.live = [];
  const extra = !live && !game.act.beats?.includes(b);
  if (b.face !== undefined) D.face(b.face);
  try {
    await b.run?.(D);
  } catch (e) {
    console.error('这一段出了错', b.id, e);
  }
  if (live) { game.rest = b.id; return b.resolve(b.id); }
  if (pose?.kind === 'rest') idler.rose();
  pose = null;
  faceTo = null;
  D.purr(false);
  if (extra) {
    if (b.little) foundLittle(b.little);
    // Most things are done once; some (the bowl, the tray) as often as it likes.
    game.did.add(b.id);
    game.rest = b.id;
    if (!b.again) game.seen.add(b.id);
    game.busy = false;
    showBeat();
    return;
  }
  game.beat++;
  if (game.beat < game.act.beats.length) {
    game.busy = false;
    showBeat();
    return;
  }
  finishAct();
}

function near(b) {
  if (!b || body.mode !== 'ground') return false;
  const at = spotOf(b);
  const u = current.S.unit ?? 1;
  return Math.hypot(body.pos.x - at[0], body.pos.z - at[2]) < (b.radius ?? 0.35) * u && Math.abs(body.pos.y - at[1]) < (b.dy ?? 0.15) * u;
}
function reachable() {
  if (game.busy) return null;
  for (const l of game.live) if (near(l)) return l;
  const b = beatNow();
  if (near(b)) return b;
  for (const x of [...(game.act.extras || []), ...game.more]) if (!game.seen.has(x.id) && x.id !== game.rest && near(x)) return x;
  return null;
}
// Once the cat has left the spot of what it just did, that thing can be offered again.
function leftRest() {
  if (!game.rest || game.busy || body.mode !== 'ground') return;
  const x = [...(game.act?.extras || []), ...game.more].find((e) => e.id === game.rest);
  if (!x || !near(x)) game.rest = null;
}
function interact() {
  if (memory) return closeMemory();
  const b = reachable();
  if (b) runBeat(b);
}

// After the last card: the credits, then the title, which now offers the whole way again
// and the home as it is now.
async function ending() {
  game.busy = true;
  game.started = false;
  setHint('');
  $('meow').classList.remove('show');
  $('menuBtn').classList.remove('show');
  $('albumBtn').classList.add('hide');
  chapters();
  await menu.credits();
  audio.music(null);
  $('title').classList.add('show');
}

// ---------------------------------------------------------------- input
const keys = new Set();
addEventListener('keydown', (e) => {
  rouse();
  if (memory) {
    if (['Space', 'Enter', 'KeyE', 'Escape'].includes(e.code)) closeMemory();
    e.preventDefault();
    return;
  }
  if ((e.code === 'KeyE' || e.code === 'Enter') && keyTarget()) return;
  keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); jumpKey(); }
  if (e.code === 'KeyE' || e.code === 'Enter') interact();
  if (e.code === 'KeyQ' && !e.repeat) callOut();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let tooHighSaid = 0;
function jumpKey() {
  if (game.busy && !game.free) return;
  const r = body.leap();
  if (r === 'tooHigh' && gameTime - tooHighSaid > 6) {
    tooHighSaid = gameTime;
    caption(body.stage.tooHigh || '还跳不上去。', 3);
  }
}

// Keys move the cat across the screen: left and right as seen, up is away.
function keyWish() {
  let x = 0, z = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  const m = Math.hypot(x, z);
  if (m < 0.05) return null;
  const fwd = V(0, 0, -1).applyQuaternion(camera.quaternion);
  fwd.y = 0;
  fwd.normalize();
  const right = V(-fwd.z, 0, fwd.x);
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
  return fwd.multiplyScalar(z / m).addScaledVector(right, x / m).multiplyScalar(run ? body.runSpeed : body.walkSpeed);
}

// Touch first. A tap on the floor walks the cat there, jumping up or down on
// the way; a tap on a person, a thing or the glowing marker takes it there to
// do what it does. A finger held on the cat makes it purr; drawn along the
// cat, it strokes it.
const TAP_SLOP = 12, HOLD_MS = 450, MATCH_PX = 40, SNAP_PX = 70, LOOK_LEAD = 0.1;
let press = null;
// Where a mouse is over the picture (a finger is nowhere until it touches).
let pointerAt = null;
// Chapter 5: holding the screen keeps the cat running on (a tap: a few strides).
let runHold = null;
canvas.addEventListener('pointerdown', (e) => {
  rouse();
  if (!e.isPrimary) return;
  if (runHold) { runHold.held = true; runHold.at = performance.now(); return; }
  if (holding) { holding.held = true; return; }
  press = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId, hold: 0, moved: false, purred: false, stroking: false, onCat: canPurr() && catAt(e.clientX, e.clientY) };
  if (press.onCat) {
    const p = press;
    p.hold = setTimeout(() => { p.purred = startPurr(); }, HOLD_MS);
    // (A mouse let go over a button would otherwise never tell the canvas, and the purr would go on.)
    canvas.setPointerCapture?.(e.pointerId);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') pointerAt = { x: e.clientX, y: e.clientY };
  if (!press || e.pointerId !== press.id) return;
  const far = Math.hypot(e.clientX - press.x, e.clientY - press.y) >= TAP_SLOP;
  // Begun on the cat and drawn along it: a hand stroking it (it purrs at once, no wait). A finger
  // held still trembles a pixel or two: that is still a hold, and the cat settles under it.
  if (press.onCat && (far || press.stroking) && canPurr() && catAt(e.clientX, e.clientY, 1.5)) {
    press.moved = press.stroking = true;
    clearTimeout(press.hold);
    if (!press.purred) press.purred = startPurr();
    stroke(Math.hypot(e.clientX - press.lx, e.clientY - press.ly));
    press.lx = e.clientX;
    press.ly = e.clientY;
    return;
  }
  // (Held and purring already, a small drift of the finger is nothing.)
  if (press.purred && !far) return;
  if (!far) return;
  press.moved = true;
  clearTimeout(press.hold);
  endPurr();
});
canvas.addEventListener('pointerleave', () => { pointerAt = null; });
function release(e, tap) {
  if (runHold) {
    if (runHold.held && performance.now() - runHold.at < 260) runHold.burst = gameTime + 0.9;
    runHold.held = false;
    return;
  }
  if (holding) { holding.held = false; return; }
  if (!press || e.pointerId !== press.id) return;
  const p = press;
  press = null;
  clearTimeout(p.hold);
  if (p.purred) endPurr();
  else if (tap && !p.moved) clickAt(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', (e) => release(e, true));
canvas.addEventListener('pointercancel', (e) => release(e, false));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const toScreen = (p) => {
  const s = p.clone().project(camera);
  return s.z > 1 ? null : { x: (s.x * 0.5 + 0.5) * innerWidth, y: (-s.y * 0.5 + 0.5) * innerHeight };
};
// How tall the cat stands on screen, in pixels.
function catPixels() {
  const a = toScreen(body.pos), b = toScreen(V(body.pos.x, body.pos.y + body.CAT_H, body.pos.z));
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 40;
}
// Is the screen point on the cat? Generously, for a finger (`reach` times as far for one already stroking it).
function catAt(x, y, reach = 1) {
  const c = toScreen(V(body.pos.x, body.pos.y + body.BODY_Y, body.pos.z));
  return Boolean(c) && Math.hypot(x - c.x, y - c.y) < Math.max(34, 0.8 * catPixels()) * reach;
}
const catHead = () => V(body.pos.x - Math.sin(body.heading) * body.HALF * 1.4, body.pos.y + body.CAT_H * 0.85, body.pos.z - Math.cos(body.heading) * body.HALF * 1.4);
const panAt = (p) => { const s = toScreen(p); return s ? clamp((s.x / innerWidth) * 2 - 1, -1, 1) * 0.6 : 0; };

const raycaster = new THREE.Raycaster();
// A standee under its front layer is drawn on a layer of its own (figures.js UNDER): a tap must still find it.
raycaster.layers.enableAll();
function hitAt(x, y) {
  raycaster.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  return current.pick.cast(raycaster.ray.origin, raycaster.ray.direction, 300);
}
function pickAt(x, y) {
  const hit = hitAt(x, y);
  if (!hit) return null;
  const u = current.S.unit ?? 1;
  if (hit.normal.y > 0.55) return hit.point;
  // The side of a bed or a cushion: take the top just behind it, or the floor in front.
  const back = hit.point.clone().addScaledVector(raycaster.ray.direction, 0.06 * u);
  const top = current.world.landing(back.x, back.y + 0.5 * u, back.z, 0.6 * u, body.CAT_H);
  if (top) return V(back.x, top.y, back.z);
  const front = hit.point.clone().addScaledVector(raycaster.ray.direction, -0.1 * u);
  const g = current.world.landing(front.x, front.y + 0.05 * u, front.z, 3 * u, body.CAT_H);
  return g ? V(front.x, g.y, front.z) : null;
}
// Where the floor under the finger is on the cat's map; off the map (a wall,
// the sky, a table leg) the spot it can get to that lies nearest on screen.
function groundAt(x, y) {
  const p = pickAt(x, y), nav = current.nav, S = current.S.unit ?? 1;
  if (!nav) return p;
  if (p) {
    const id = nav.nearest(p, 0.35 * S);
    if (id >= 0 && nav.at(id).distanceTo(p) < 0.25 * S) return p;
  }
  let best = -1, bd = SNAP_PX * SNAP_PX;
  const q = V();
  for (const id of nav.reachable(body.pos, { S, maxUp: body.MAX_UP + 0.02 * S, reach: body.REACH + 0.02 * S })) {
    const s = toScreen(nav.at(id, q));
    if (!s) continue;
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bd) { bd = d; best = id; }
  }
  return best >= 0 ? nav.at(best) : p;
}
// The person under the finger: a standee where its picture has paint, or the
// sister in her nest. Returns { id, at } (where to look) or null.
function personAt(x, y) {
  raycaster.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  let best = null;
  for (const f of figures.all.values()) {
    if (!f.holder.visible || f.opacity < 0.5) continue;
    const h = raycaster.intersectObject(f.mesh, false)[0];
    if (h && (!best || h.distance < best.d) && figures.painted(f, h.uv)) best = { d: h.distance, id: f.id, at: h.point };
  }
  if (best) return best;
  if (!sister.on) return null;
  const at = sister.holder.position.clone().add(V(0, 0.1 * (current.S.unit ?? 1), 0)), s = toScreen(at);
  return s && Math.hypot(s.x - x, s.y - y) < 36 ? { id: 'sister', at } : null;
}
// The things a tap can ask for: the beat now and the extras not yet tried.
function tappable() {
  if (game.busy || !game.act) return [];
  return [...new Set([...game.live, beatNow(), ...[...(game.act.extras || []), ...game.more].filter((x) => !game.seen.has(x.id))])].filter((b) => b && !b.auto);
}
const labelOf = (b) => (typeof b.label === 'function' ? b.label(D) : b.label);
// How far a screen point is from the line between two others.
function offLine(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, k = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - a.x - k * dx, y - a.y - k * dy);
}
// What a tap asks for: the beat or extra of the person tapped, or whose spot,
// marker or label is under the finger (anywhere from the spot up to where its
// marker floats), or whose spot or label the tap landed near in the scene.
// The closest of them, or null. A thing the story is waiting on wins a near
// tie with one that is only there to be tried (the bell beside the sofa's own spot).
function thingAt(x, y, hit, person) {
  const u = current.S.unit ?? 1;
  let best = null, score = Infinity;
  for (const b of tappable()) {
    // How far off the tap is, in the thing's own reach (under 1: on it).
    let k = Infinity;
    const consider = (v) => { if (v < k) k = v; };
    if (person && TAPS[person.id]?.includes(b.id)) consider(0);
    const at = V(...spotOf(b)), l = labelOf(b), label = l && V(...l);
    const foot = toScreen(at), top = toScreen(V(at.x, at.y + 0.22 * u, at.z)), tag = label && toScreen(label);
    if (foot && top) consider(offLine(x, y, foot, top) / MATCH_PX);
    if (tag) consider(Math.hypot(tag.x - x, tag.y - y) / MATCH_PX);
    if (hit && Math.abs(hit.y - at.y) < ((b.dy ?? 0.15) + 0.15) * u) consider(Math.hypot(hit.x - at.x, hit.z - at.z) / ((b.radius ?? 0.35) * u));
    if (hit && label) consider(hit.distanceTo(label) / (0.3 * u));
    if (k >= 1) continue;
    // Among those it is on, one the story waits on goes before one that is only there to be tried.
    const rank = game.live.includes(b) || b === beatNow() ? k : k * 1.4 + 0.15;
    if (rank < score) { score = rank; best = b; }
  }
  return best;
}
// A ring where a tap landed. `kind`: 'dim' for one the story has no use for just now
// (heard, all the same), 'no' for one on a place the cat cannot get to.
function ripple(x, y, kind = '') {
  const el = document.createElement('div');
  el.className = `ripple ${kind}`;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 700);
}
// Where the cat was sent: a ring lying on the floor there as the floor lies in
// the picture, and a paw print in it pointing the way the cat will come.
function floorMark(p) {
  const s = toScreen(p), c = toScreen(body.pos), u = current.S.unit ?? 1;
  if (!s) return;
  const view = p.clone().sub(camera.position).normalize();
  const side = toScreen(p.clone().addScaledVector(V(1, 0, 0).applyQuaternion(camera.quaternion), 0.13 * u));
  const r = clamp(side ? Math.hypot(side.x - s.x, side.y - s.y) : 16, 14, 32);
  const a = c ? Math.atan2(s.y - c.y, s.x - c.x) + Math.PI / 2 : 0;
  mark('step', p.clone(), 1, `<div class="flat"><i></i><i></i><b>${PAW_SVG}</b></div>`, { '--sq': clamp(Math.abs(view.y) + 0.12, 0.24, 0.9).toFixed(3), '--r': `${r.toFixed(1)}px`, '--a': `${a.toFixed(3)}rad` });
  audio.flick(0.05);
}
// A tap on a place it cannot get to (a wall, the sky, a shelf too high): it looks there, and stays.
let nowhereAt = -9;
function nowhere(x, y, p) {
  ripple(x, y, 'no');
  if (p) look(p, 0.7);
  if (gameTime - nowhereAt < 0.5) return;
  nowhereAt = gameTime;
  audio.tap(false, 0.1);
}
// The cat turns its head to what it is about to go to.
let lookAt = null, tapSeq = 0, chirpAt = -9;
function look(p, seconds) { lookAt = { p: p.clone(), until: gameTime + seconds }; }
async function clickAt(x, y) {
  if (memory) return closeMemory();
  if (!game.started) return;
  if ((game.busy && !game.free) || body.mode !== 'ground') return ripple(x, y, 'dim');
  const hit = hitAt(x, y), person = personAt(x, y);
  const thing = thingAt(x, y, hit?.point, person);
  const c = toScreen(V(body.pos.x, body.pos.y + body.BODY_Y, body.pos.z));
  if (!thing && c && Math.hypot(x - c.x, y - c.y) < 0.45 * catPixels()) return chirp(x, y);
  const to = thing ? null : groundAt(x, y);
  if (!thing && !to) return nowhere(x, y, hit?.point);
  endPurr();
  stretching = null;
  const seq = ++tapSeq;
  look(person?.at ?? hit?.point ?? to ?? V(...spotOf(thing)), 0.25);
  if (thing) {
    if (person) tried('people');
    // A ring closes on the thing or person, and the cat sees it before it goes.
    if (!focusOn(thing)) ripple(x, y);
    audio.flick(0.07);
    await wait(LOOK_LEAD);
    if (seq === tapSeq) goToBeat(thing);
    return;
  }
  floorMark(to);
  const r = await body.walkTo(to, {});
  if (r === 'tooHigh' && gameTime - tooHighSaid > 6) {
    tooHighSaid = gameTime;
    caption(body.stage.tooHigh || '还跳不上去。', 3);
  }
}
// Tapped, the cat lifts its head to you with a small chirp.
function chirp(x, y) {
  ripple(x, y);
  look(camera.position, 0.9);
  if (gameTime - chirpAt < 1.2) return;
  chirpAt = gameTime;
  callT = Math.max(callT, 0.32);
  audio.voice(body.stage.voice, { gain: 0.2, rate: 1.12, cut: 0.3, pan: panAt(body.pos) });
}
// The glowing marker, the prompt and a tap on the thing all take the cat to the beat.
async function goToBeat(b) {
  if (!b || (game.busy && !game.free) || body.mode !== 'ground') return;
  if (near(b)) return runBeat(b);
  const at = spotOf(b);
  const r = await body.walkTo(V(...at), { radius: Math.min(0.1, (b.radius ?? 0.35) * 0.4) * (current.S.unit ?? 1) });
  if (r === 'arrived' && near(b) && !game.busy) runBeat(b);
  else if (r === 'tooHigh' && gameTime - tooHighSaid > 6) { tooHighSaid = gameTime; caption(body.stage.tooHigh || '还跳不上去。', 3); }
}

// ---------------------------------------------------------------- marks
// Small drawings over the painting that keep to a point in the scene: the
// arcs of a meow, the waves of a purr, a ring closing on the thing tapped.
// A pinned mark whose point is off the screen waits at its edge.
const marks = [], EDGE = 14;
function mark(kind, anchor, seconds, html, vars = {}, pin = false) {
  const el = document.createElement('div');
  el.className = 'mark ' + kind;
  el.innerHTML = html;
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  document.body.appendChild(el);
  const m = { el, anchor, pin, until: gameTime + seconds };
  marks.push(m);
  placeMark(m);
}
function placeMark(m) {
  const s = toScreen(typeof m.anchor === 'function' ? m.anchor() : m.anchor);
  if (s && m.pin) { s.x = clamp(s.x, EDGE, innerWidth - EDGE); s.y = clamp(s.y, EDGE, innerHeight - EDGE); }
  m.el.style.transform = s ? `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)` : 'translate(-999px, 0)';
}
function updateMarks() {
  for (let i = marks.length - 1; i >= 0; i--) {
    if (gameTime < marks[i].until) placeMark(marks[i]);
    else { marks[i].el.remove(); marks.splice(i, 1); }
  }
}
// One ring closing on the thing tapped: on its label, or on its spot when the
// label lies under the chapter line or the menu button. False if both do.
function focusOn(b) {
  const u = current.S.unit ?? 1, l = labelOf(b), at = spotOf(b);
  const hud = ['hud', 'menuBtn'].map((id) => $(id).getBoundingClientRect());
  const clear = (p) => {
    const s = toScreen(p);
    return s && !hud.some((r) => s.x > r.left - 18 && s.x < r.right + 18 && s.y > r.top - 18 && s.y < r.bottom + 18);
  };
  const p = [l && V(...l), V(at[0], at[1] + 0.1 * u, at[2])].find((q) => q && clear(q));
  if (p) mark('focus', p, 0.8, '<i></i>');
  return Boolean(p);
}
// Sound arcs leaving a head along the way it faces on screen, leaning up. A
// head off the screen (the sister, on a phone) sends them in from its edge;
// in the storm the wind tears them off and drags them away.
function callArcs(head, heading, size, wind = null) {
  const a = toScreen(head);
  if (!a) return;
  const off = a.x < 0 || a.x > innerWidth;
  let dx = a.x < 0 ? 1 : -1, dy = 0;
  if (!off) {
    const b = toScreen(head.clone().add(V(-Math.sin(heading), 0, -Math.cos(heading)).multiplyScalar(0.25 * body.S)));
    dx = b ? b.x - a.x : 0;
    dy = b ? b.y - a.y : -1;
    const n = Math.hypot(dx, dy) || 1;
    dx /= n;
    dy /= n;
  }
  // Small arcs are lost at an edge or in the snow.
  const least = off || wind !== null ? 0.85 : 0.55;
  const vars = { '--a': `${Math.atan2(dy - 0.7, dx).toFixed(3)}rad`, '--s': clamp(size / 60, least, 1.5).toFixed(2) };
  let html = '<div class="drift"><div class="arcs"><i></i><i></i><i></i></div></div>';
  if (wind !== null) {
    const w = (blizzard?.wind || V(-0.93, 0, 0.37)).clone().normalize(), c = toScreen(head.clone().addScaledVector(w, body.S));
    const ex = c ? c.x - a.x : -1, ey = c ? c.y - a.y : 0, m = Math.hypot(ex, ey) || 1, reach = clamp(innerWidth * 0.32, 150, 420);
    vars['--wx'] = `${((ex / m) * reach).toFixed(0)}px`;
    vars['--wy'] = `${((ey / m) * reach * 0.3 - 16).toFixed(0)}px`;
    html += '<b></b><b></b><b></b><b></b><b></b>';
  }
  mark(wind === null ? 'call' : 'call wind', head, wind === null ? 1.2 : 1.3, html, vars, off);
}

// ---------------------------------------------------------------- meow
// The cat calls out (the round button, or Q) while it is the player's to
// move, or riding home in the basket; the button rests, dimmed, while the
// story plays. Who answers depends on the act (story.js CALLS); in the storm
// the wind tears the meow away.
let callAt = -9, answerAt = -9, callable = null;
const canCall = () => Boolean(game.started && !memory && (!game.busy || game.free || (CALLS[game.act?.id]?.ride && body.mode === 'held')));
function restButton() {
  if (canCall() === callable) return;
  callable = canCall();
  $('meow').classList.toggle('rest', !callable);
}
function windAcross(at) {
  const w = blizzard?.wind || V(-0.93, 0, 0.37), a = toScreen(at), b = toScreen(at.clone().addScaledVector(w, body.S));
  return a && b ? clamp((b.x - a.x) / (Math.hypot(b.x - a.x, b.y - a.y) || 1), -1, 1) : -1;
}
function callOut() {
  if (!canCall() || gameTime - callAt < 0.8) return;
  callAt = gameTime;
  tried('meow');
  const R = CALLS[game.act?.id] || {}, head = catHead();
  const wind = R.wind && snowLayers.length ? windAcross(head) : null;
  audio.voice(body.stage.voice, { pan: panAt(head), wind });
  callT = 0.58;
  callArcs(head, body.heading, catPixels(), wind);
  const btn = $('meow');
  btn.classList.remove('on');
  void btn.offsetWidth;
  btn.classList.add('on');
  if (gameTime - answerAt < 3) return;
  if (R.sister && sister.on && sister.cat) { answerAt = gameTime; sisterAnswers(); }
  const f = R.figure && figures.get(R.figure);
  if (f && f.opacity >= 0.99 && f.want === 1 && !f.path) { answerAt = gameTime; figureAnswers(f, R.word); }
}
// The sister turns to her brother and answers with a small meow.
async function sisterAnswers() {
  const at = sister.holder.position, back = sister.face ?? sister.heading;
  const toCat = headingOf(body.pos.x - at.x, body.pos.z - at.z);
  sister.face = toCat;
  await wait(0.5);
  const u = current.S.unit ?? 1, head = V(at.x - Math.sin(toCat) * 0.09 * u, at.y + 0.11 * u, at.z - Math.cos(toCat) * 0.09 * u);
  audio.voice('kitten', { gain: 0.3, rate: 1.16, lp: 3800, pan: panAt(head) });
  sister.callT = 0.58;
  callArcs(head, toCat, catPixels() * 0.65);
  look(head, 1.4);
  await wait(2.6);
  if (sister.face === toCat) sister.face = back;
}
// A standee looks up: she lifts a little, and a word.
async function figureAnswers(f, word) {
  await wait(0.45);
  if (figures.get(f.id) !== f || f.opacity < 0.99 || f.want !== 1) return;
  nods.push({ f, t: 0 });
  if (word) speak(word, f.id, 1.8);
  foundLittle('called');
  look(f.pos.clone().add(V(0, f.height * 0.8, 0)), 1.4);
}
// A nod: the figure lifts a little from its feet, quickly, back, and a smaller
// second time. Standees are drawn every frame under their front layers, so a
// table in front of her still covers her while she moves.
const NOD = 0.62, NOD_RISE = 0.022, nods = [];
function nodFigures(dt) {
  for (let i = nods.length - 1; i >= 0; i--) {
    const n = nods[i], f = n.f;
    n.t += dt;
    const k = n.t / NOD;
    if (k >= 1 || figures.get(f.id) !== f) { nods.splice(i, 1); continue; }
    f.mesh.scale.y *= 1 + NOD_RISE * Math.abs(Math.sin(2 * Math.PI * k)) * (k < 0.5 ? 1 : 0.35);
  }
}

// ---------------------------------------------------------------- purr
// Held on the cat, it settles into a loaf and purrs until let go.
let purr = null, purrLevel = 0;
// How far the purring cat settles, as the crouch of an animator that reads no loaf.
const LOAF = 0.5;
// A short wave, thick in the middle and thin at its ends, as an outline to fill.
const PURR_WAVE = (() => {
  const top = [], under = [];
  for (let i = 0; i <= 24; i++) {
    const x = i / 24, y = 20 + 6.5 * Math.sin(3 * Math.PI * x), t = 4 * Math.sin(Math.PI * x) ** 0.8;
    top.push(`${(100 * x).toFixed(1)} ${(y - t).toFixed(1)}`);
    under.unshift(`${(100 * x).toFixed(1)} ${(y + t).toFixed(1)}`);
  }
  return `<svg viewBox="0 0 100 40"><path d="M${top.join('L')}L${under.join('L')}Z"/></svg>`;
})();
function canPurr() { return game.started && !game.busy && !memory && body.mode === 'ground'; }
function startPurr() {
  if (!canPurr()) return false;
  tapSeq++;
  body.cancelGoal('purr');
  purr = { t: 0, wave: 0.4, side: 1, stroked: 0, heart: 70 };
  tried('pet');
  audio.loop('purr', true, 0.5, 'held');
  navigator.vibrate?.(10);
  return true;
}
function endPurr() {
  if (!purr) return;
  purr = null;
  audio.loop('purr', false, 0, 'held');
}
// A hand drawn along the purring cat, `px` more of it: a small heart lifts off
// its back now and then, and after a good few strokes it gets up into a long
// stretch (the filmed one, stand to stand, played through once even if the
// hand has gone; a tap that sends it somewhere ends it).
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.5C5.5 15.6 3 12.4 3 9a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 21 9c0 3.4-2.5 6.6-9 11.5z"/></svg>';
const STROKES = 240, STRETCH = 4.2;
let stretching = null;
function stroke(px) {
  if (!purr) return;
  purr.stroked += px;
  purr.strokedAt = gameTime;
  if (purr.stroked > purr.heart) {
    purr.heart = purr.stroked + 120;
    D.heart();
  }
  if (purr.stroked > 150) foundLittle('purr');
  if (purr.stroked > STROKES && !purr.stretched && !stretching) {
    purr.stretched = true;
    stretching = { t: 0 };
  }
}
// The cat's own feelings for the animator: where it looks, the purr, the loaf.
function feel(motion, dt, wish) {
  if (purr && (wish || game.busy || memory || body.goal || body.mode !== 'ground')) endPurr();
  if (stretching) {
    stretching.t += dt;
    if (stretching.t > STRETCH || wish || game.busy || memory || body.goal || body.mode !== 'ground' || pose) stretching = null;
    else motion.act = 'stretch';
  }
  if (purr) {
    purr.t += dt;
    if (purr.t > 2.5) foundLittle('purr');
    // Stroked, it stays on its feet under the hand until it has had its stretch; held still, it settles.
    purr.standing = !purr.stretched && gameTime - (purr.strokedAt ?? -9) < 1;
    motion.idle = purr.standing ? null : { kind: 'sit', t: purr.t };
    // Waves rise off its back, now this side, now that.
    if (purr.t > purr.wave) {
      purr.wave = purr.t + 0.55;
      purr.side = -purr.side;
      const w = clamp(catPixels() * 0.6, 20, 44);
      mark('purr', V(body.pos.x, body.pos.y + body.CAT_H * 0.72, body.pos.z), 1.7, PURR_WAVE, { '--w': `${Math.round(w)}px`, '--x': `${Math.round(purr.side * w * 0.25)}px` });
    }
  }
  purrLevel = damp(purrLevel, purr ? 1 : 0, purr ? 1.8 : 4, dt);
  if (purrLevel > 0.005) {
    motion.purr = purrLevel;
    if (!stretching && !purr?.standing) motion.rest = Math.max(motion.rest ?? 0, LOAF * purrLevel);
  }
  if (lookAt && gameTime < lookAt.until) motion.look = lookAt.p;
}

// ---------------------------------------------------------------- little things
// The cat's own small doings (story.js LITTLE): each is noted once, for good,
// on a slip of paper let down from the top as it happens, with its paw print.
// The menu keeps the list.
// (A save may name doings a later version no longer has: only the ones there are count.)
const slips = [], littleFound = new Set((store.get().little || []).filter((id) => LITTLE.some((x) => x.id === id)));
let slipUp = false;
function foundLittle(id) {
  const it = LITTLE.find((x) => x.id === id);
  if (!it || littleFound.has(id)) return;
  littleFound.add(id);
  store.set({ ...store.get(), little: [...littleFound] });
  slips.push(`<i>${PAW_SVG}</i><span>${it.text}</span><small>${littleFound.size} / ${LITTLE.length}</small>`);
  showSlips();
}
async function showSlips() {
  if (slipUp) return;
  slipUp = true;
  const el = $('slip') || Object.assign(document.body.appendChild(document.createElement('div')), { id: 'slip' });
  while (slips.length) {
    // Not over the album or a memory: it waits for the scene to be back.
    while (albumUp || memory || menu.paused || $('card').classList.contains('show')) await pause(0.5);
    el.innerHTML = slips.shift();
    el.getBoundingClientRect();
    el.classList.add('show');
    audio.chime(0.16);
    await pause(4.2);
    el.classList.remove('show');
    await pause(0.8);
  }
  slipUp = false;
}

// ---------------------------------------------------------------- help
// A word of help the first time there is something new to try (story.js TIPS),
// shown once ever, under the hint, when the cat has been the player's for a
// few seconds; it goes when the thing has been tried, or after a while.
const tips = { el: null, now: null, free: 0, until: 0, done: new Set(store.get().tips || []), tried: new Set() };
// The player has found it without being told (or with): its line is not needed again, in this game or the next.
function tried(what) {
  tips.tried.add(what);
  if (tips.done.has(what)) return;
  tips.done.add(what);
  store.set({ ...store.get(), tips: [...tips.done] });
}
function updateTips(dt) {
  const open = game.started && !game.busy && !memory && !albumUp && body.mode === 'ground';
  tips.free = open ? tips.free + dt : 0;
  if (tips.now) {
    if (!open || gameTime > tips.until || tips.tried.has(tips.now.id)) {
      tips.el.classList.remove('show');
      if (tips.now.nudge) $(tips.now.nudge)?.classList.remove('nudge');
      // Gone before it could be read (the story took the cat just then): it comes again another time.
      if (gameTime < tips.until - 6 && !tips.tried.has(tips.now.id)) tips.done.delete(tips.now.id);
      else store.set({ ...store.get(), tips: [...tips.done] });
      tips.now = null;
      tips.free = 0;
    }
    return;
  }
  const t = tips.free > 6 && TIPS.find((x) => !tips.done.has(x.id) && !tips.tried.has(x.id) && x.acts.includes(game.act?.id) && (!x.who || figures.get(x.who)?.opacity > 0.9));
  if (!t) return;
  tips.el ??= Object.assign($('hud').appendChild(document.createElement('div')), { id: 'tip' });
  tips.el.innerHTML = `${PAW_SVG}<span>${coarse && t.touch ? t.touch : t.text}</span>`;
  tips.el.classList.add('show');
  if (t.nudge) $(t.nudge)?.classList.add('nudge');
  tips.now = t;
  tips.until = gameTime + 9;
  tips.done.add(t.id);
}
// Left alone for a while with something to do: the hint leans out once more and its light beats.
let touchedAt = 0, nudgedAt = 0;
function nudge() {
  const waiting = [...targets].some((t) => t.on) || (!game.busy && beatNow());
  if (!game.started || !waiting || memory || albumUp || gameTime - touchedAt < 16 || gameTime - nudgedAt < 16) return;
  nudgedAt = gameTime;
  for (const el of [$('hint'), $('marker')]) {
    el.classList.remove('nudge');
    void el.offsetWidth;
    el.classList.add('nudge');
    // (Left on, the marker's three quick beats would stand in for its own slow one for good.)
    setTimeout(() => el.classList.remove('nudge'), 2600);
  }
}

// ---------------------------------------------------------------- a mouse
// A mouse shows what a click would do before it is made: a paw print where the
// cat would walk, a lit one on a thing to do (with the word for it), a paw with
// a heart on the cat itself, a faint one while the story has the cat. Drawn
// here, so there is no picture to load and none to go missing.
const coarse = matchMedia('(pointer:coarse)').matches;
(() => {
  const PADS = [[32, 41, 13, 11], [16.5, 27, 5.5, 7], [26.5, 18.5, 5.5, 7.5], [38, 18.5, 5.5, 7.5], [48, 27, 5.5, 7]];
  const draw = (px, { fill = '#fff3dc', alpha = 1, ring = false, heart = false }) => {
    const c = Object.assign(document.createElement('canvas'), { width: px, height: px }), g = c.getContext('2d');
    g.scale(px / 64, px / 64);
    g.globalAlpha = alpha;
    g.translate(32, 32);
    g.scale(0.72, 0.72);
    g.translate(-32, -31);
    g.lineJoin = 'round';
    if (ring) { g.beginPath(); g.arc(32, 31, 38, 0, 7); g.strokeStyle = 'rgba(40,22,10,.55)'; g.lineWidth = 6; g.stroke(); g.strokeStyle = '#ffe2a8'; g.lineWidth = 3; g.stroke(); }
    for (const pass of ['stroke', 'fill']) for (const [x, y, rx, ry] of PADS) {
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, 7);
      if (pass === 'stroke') { g.strokeStyle = 'rgba(40,22,10,.9)'; g.lineWidth = 7; g.stroke(); } else { g.fillStyle = fill; g.fill(); }
    }
    if (heart) {
      g.translate(44, -6);
      g.scale(1.25, 1.25);
      const h = new Path2D('M12 20.5C5.5 15.6 3 12.4 3 9a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 21 9c0 3.4-2.5 6.6-9 11.5z');
      g.strokeStyle = 'rgba(40,22,10,.9)'; g.lineWidth = 5; g.stroke(h);
      g.fillStyle = '#ffab98'; g.fill(h);
    }
    return c.toDataURL();
  };
  const looks = { walk: {}, do: { fill: '#ffd98a', ring: true }, pet: { heart: true }, wait: { alpha: 0.45 } };
  const vars = (make) => Object.keys(looks).map((k) => `--cur-${k}:${make(k)} 16 16,pointer`).join(';');
  const sharp = (fn) => `@supports (cursor:${fn}(url(x.png) 2x) 0 0,auto){:root{${vars((k) => `${fn}(url(${draw(64, looks[k])}) 2x)`)}}}`;
  document.head.appendChild(document.createElement('style')).textContent = `:root{${vars((k) => `url(${draw(32, looks[k])})`)}}
${sharp('-webkit-image-set')}${sharp('image-set')}
@media (pointer:fine){#stage canvas{cursor:var(--cur-walk)}
body[data-cur="do"] #stage canvas,.tgt,#marker,#prompt.show{cursor:var(--cur-do)}
body[data-cur="pet"] #stage canvas{cursor:var(--cur-pet)}
body[data-cur="wait"] #stage canvas{cursor:var(--cur-wait)}}`;
})();
const hoverTip = Object.assign(document.body.appendChild(document.createElement('div')), { className: 'hovertip' });
let hoverTick = 0;
function updateHover() {
  if (coarse || hoverTick++ % 3) return;
  let cur = 'wait', tip = null;
  if (pointerAt && game.started && !memory) {
    if (runHold || holding) cur = 'walk';
    else if ((!game.busy || game.free) && body.mode === 'ground') {
      const { x, y } = pointerAt, thing = thingAt(x, y, hitAt(x, y)?.point, personAt(x, y));
      cur = thing ? 'do' : canPurr() && catAt(x, y, 0.7) ? 'pet' : 'walk';
      // (Beside the thing, the prompt already says it.)
      if (thing?.verb && thing !== reachable()) tip = thing;
    }
  }
  if (document.body.dataset.cur !== cur) document.body.dataset.cur = cur;
  const s = tip && toScreen(V(...(labelOf(tip) || spotOf(tip))).add(V(0, labelOf(tip) ? 0 : 0.2 * (current.S.unit ?? 1), 0)));
  hoverTip.classList.toggle('show', Boolean(s));
  if (s) {
    if (hoverTip.textContent !== tip.verb) hoverTip.textContent = tip.verb;
    hoverTip.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -135%)`;
  }
}

// ---------------------------------------------------------------- paws
// A step sounds as a paw comes down, watched on the skeleton so it keeps time
// with whatever gait the animator draws; a landing thumps. What it sounds
// like comes from where the cat is (story.js SURFACES). The front paws carry
// the step; a hind one, landing in the print a front one left, is a soft
// second beat on a hard floor and silent on a soft one, which also swallows
// some front steps. A creep is near silent, and no step falls quite on the
// beat.
const FRONT_GAP = 0.12, MERGE = 0.05, HIND = 0.35, JITTER = 0.024, SOFT = new Set(['soft', 'rug', 'cloth']);
const paws = [['tripo1_Left_Limb_2', false], ['tripo0_Left_Limb_1', true], ['bone_27', false], ['tripo0_Right_Limb_2', true]]
  .map(([name, front]) => ({ bone: cat.root.getObjectByName(name), front, lo: 0, up: false })).filter((p) => p.bone);
const pawAt = V();
let pawMode = 'ground', pawHop = false, stepAt = 0, frontAt = 0;
function surfaceAt(p) {
  const R = SURFACES[current.id];
  if (!R) return 'wood';
  const r = (R.regions || []).find(({ min, max, hd }) => {
    // The house stands askew to the axes: its things are boxed along its own (story.js HD: depth, right, height).
    if (hd) { const d = -0.6 * p.x - 0.8 * p.z, r = 0.8 * p.x - 0.6 * p.z; return d >= hd.d[0] && d <= hd.d[1] && r >= hd.r[0] && r <= hd.r[1] && p.y >= hd.y[0] && p.y <= hd.y[1]; }
    return p.x >= min[0] && p.x <= max[0] && p.y >= min[1] && p.y <= max[1] && p.z >= min[2] && p.z <= max[2];
  });
  return r ? r.kind : R.ground;
}
// How far the cat sinks into what it is on (spritecat.js: lying, in standing
// heights; how soft the line; how uneven), so it lies in a duvet or the snow
// and not on top of them like a cut-out. A floor gives nothing.
const GIVE = { soft: [0.07, 0.012, 0.004], snow: [0.11, 0.022, 0.03], rug: [0.015, 0.008, 0.003] };
function listenPaws(dt) {
  const was = pawMode, hopped = pawHop, size = body.k;
  pawMode = body.mode;
  pawHop = Boolean(body.hop);
  if (pawMode === 'held') return;
  const where = { size, pan: panAt(body.pos) };
  if (was !== 'ground' && was !== 'held' && pawMode === 'ground') audio.land(surfaceAt(body.pos), { ...where, weight: was === 'fall' ? 1.3 : 1 });
  if (was === 'ground' && pawMode === 'jump') audio.step(surfaceAt(body.pos), { ...where, weight: 0.6 });
  if (hopped && !pawHop) audio.step(surfaceAt(body.pos), { ...where, weight: 1.2 });
  const walking = pawMode === 'ground' && !pawHop && body.speed > 0.04 * body.S * body.k;
  const pace = body.speed / body.walkSpeed, n = 1 / (body.S * body.k);
  const weight = THREE.MathUtils.smoothstep(pace, 0.15, 0.9) * (1 + 0.25 * clamp(pace - 1, 0, 1));
  for (const p of paws) {
    p.bone.getWorldPosition(pawAt);
    catHolder.worldToLocal(pawAt);
    const h = pawAt.y * n;
    p.lo = Math.min(h, p.lo + dt * 0.03);
    if (!walking) { p.up = false; continue; }
    if (!p.up && h - p.lo > 0.006) p.up = true;
    else if (p.up && h - p.lo < 0.0018) {
      p.up = false;
      if (gameTime - stepAt < MERGE || (p.front && gameTime - frontAt < FRONT_GAP)) continue;
      catHolder.localToWorld(pawAt);
      const ground = surfaceAt(pawAt);
      stepAt = gameTime;
      if (p.front) frontAt = gameTime;
      if (weight < 0.05 || (SOFT.has(ground) && (!p.front || Math.random() < 0.2))) continue;
      audio.step(ground, { ...where, weight: weight * (p.front ? 1 : HIND), delay: Math.random() * JITTER });
    }
  }
}

$('marker').addEventListener('click', () => {
  const b = beatNow();
  if (b && !game.busy) look(V(...(labelOf(b) || spotOf(b))), 0.25);
  goToBeat(b);
});
// The press is a user gesture: it also wakes the audio if the phone suspended it.
$('meow').addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); callOut(); });
$('prompt').addEventListener('click', () => interact());

// ---------------------------------------------------------------- frame
function placeMarker() {
  const b = game.busy ? null : beatNow();
  const marker = $('marker');
  if (!b || memory) { marker.classList.remove('show'); return; }
  const at = b.label ? (typeof b.label === 'function' ? b.label(D) : b.label) : spotOf(b);
  const lift = b.label ? 0 : 0.22 * (current.S.unit ?? 1);
  const s = V(at[0], at[1] + lift, at[2]).project(camera);
  let x = (s.x * 0.5 + 0.5) * innerWidth, y = (-s.y * 0.5 + 0.5) * innerHeight;
  if (s.z > 1) { x = innerWidth - x; y = innerHeight - y; }
  // Out of view: pin it to the screen edge as an arrow pointing the way.
  const m = 40, edge = s.z > 1 || x < m || y < m || x > innerWidth - m || y > innerHeight - m;
  if (edge) {
    const cx = innerWidth / 2, cy = innerHeight / 2, dx = x - cx, dy = y - cy;
    const k = Math.min((cx - m) / Math.max(Math.abs(dx), 1e-3), (cy - m) / Math.max(Math.abs(dy), 1e-3));
    x = cx + dx * Math.min(k, 1);
    y = cy + dy * Math.min(k, 1);
    marker.style.setProperty('--a', `${Math.atan2(dy, dx)}rad`);
  }
  marker.classList.toggle('edge', edge);
  marker.classList.toggle('show', !near(b));
  marker.style.transform = `translate(${x}px, ${y}px)`;
}
// Small things worth a look shimmer once the cat comes close.
const sparks = [];
function placeSparks() {
  const list = game.busy || memory ? [] : [...(game.act?.extras || []), ...game.more].filter((x) => !game.did.has(x.id));
  const u = current.S.unit ?? 1;
  let n = 0;
  for (const x of list) {
    const at = x.label || spotOf(x);
    if (Math.hypot(body.pos.x - at[0], body.pos.z - at[2]) > 1.6 * u || near(x)) continue;
    const s = V(at[0], at[1] + (x.label ? 0 : 0.15 * u), at[2]).project(camera);
    if (s.z > 1) continue;
    if (!sparks[n]) { sparks[n] = document.createElement('div'); sparks[n].className = 'spark'; document.body.appendChild(sparks[n]); }
    sparks[n].style.transform = `translate(${(s.x * 0.5 + 0.5) * innerWidth}px, ${(-s.y * 0.5 + 0.5) * innerHeight}px)`;
    sparks[n].classList.add('show');
    n++;
  }
  for (let i = n; i < sparks.length; i++) sparks[i].classList.remove('show');
}
function placePrompt() {
  const el = $('prompt');
  const b = memory ? null : reachable();
  if (!b) { el.classList.remove('show'); return; }
  const at = b.label ? (typeof b.label === 'function' ? b.label(D) : b.label) : spotOf(b);
  const s = V(at[0], at[1] + (b.label ? 0 : 0.2 * (current.S.unit ?? 1)), at[2]).project(camera);
  el.style.transform = `translate(${(s.x * 0.5 + 0.5) * innerWidth}px, ${(-s.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -130%)`;
  el.querySelector('span').textContent = b.verb;
  el.classList.add('show');
}

// ---------------------------------------------------------------- the cat's own life
// Between the story's beats the cat lives a little: idles when left alone,
// looks once at each person who comes into view, glances at the people it
// passes, looks toward the next beat when that lies out of view. All of it
// reaches the animator as motion hints.
const idler = new Idler(), gaze = new Gaze();
let purring = false, content = 0, motionNow = null, turnToSee = null;
// Input or a walk ends an idle at once; a cat sitting or lying gets up first.
function getUp() {
  if (idler.left) body.rise(idler.left.seat, idler.left.t);
  idler.left = null;
}
function rouse() {
  touchedAt = gameTime;
  idler.poke();
  getUp();
}
// Who the cat may look at: Wu's and Lin's heads, Lin's hand, the sister;
// whether each is in view, and how near the next beat it is (the one the
// story is about comes first). Reused every frame.
const LOOKABLE = new Set(['wu', 'lin', 'hand']), people = [], lookPool = [], seenAt = V(), hintAt = V();
function lookable(id, key, x, y, z, spot) {
  const p = (lookPool[people.length] ??= { at: V() });
  p.id = id;
  p.key = key;
  p.at.set(x, y, z);
  seenAt.copy(p.at).project(camera);
  p.seen = seenAt.z < 1 && Math.abs(seenAt.x) < 0.95 && Math.abs(seenAt.y) < 0.95;
  p.rank = spot ? Math.hypot(x - spot[0], z - spot[2]) : Math.hypot(x - body.pos.x, z - body.pos.z);
  people.push(p);
}
function lookables() {
  const b = game.busy ? null : beatNow(), spot = b ? spotOf(b) : null;
  people.length = 0;
  for (const f of figures.all.values()) {
    if (f.opacity < 0.5 || !LOOKABLE.has(f.id)) continue;
    lookable(f.id, f, f.pos.x, f.pos.y + f.height * (f.id === 'hand' ? 0.5 : 0.9), f.pos.z, spot);
  }
  const s = sister.holder.position;
  if (sister.on) lookable('sister', sister, s.x, s.y + 0.12 * body.S, s.z, spot);
  return people;
}
// The next beat's spot while it lies out of view (its marker an arrow at the edge).
function hintSpot() {
  const b = game.busy ? null : beatNow();
  if (!b) return null;
  hintAt.set(...spotOf(b));
  seenAt.copy(hintAt).project(camera);
  return seenAt.z > 1 || Math.abs(seenAt.x) > 0.9 || Math.abs(seenAt.y) > 0.85 ? hintAt : null;
}
function behave(motion, dt, wish) {
  const u = body.S;
  motion.age = body.age;
  const ground = body.mode === 'ground' && !held;
  const still = ground && !body.goal && !body.prep && !body.hop && !body.land && body.rising <= 0 && !wish && body.speed < 0.05 * u;
  // The story leaves the cat to itself: no beat running (or a free one), no memory, no scripted pose.
  const open = (!game.busy || game.free) && !memory && !pose && ground;
  const soft = body.pos.y - (current.S.floorY ?? 0) > 0.25 * u;
  // Out in a gust it is being blown back, not sitting about.
  const blown = Boolean(blizzard?.gust?.blowing) && !blizzard.sheltered();
  motion.idle = idler.update(dt, { free: open && still && !blown, age: body.age, soft, cold: body.urgent || catSnow.value > 0.3, settling: cat.settling === true });
  getUp();
  const look = gaze.update(dt, { open, pos: body.pos, heading: body.heading, walking: body.speed > 0.15 * body.walkSpeed, still, idle: motion.idle?.kind ?? null, quiet: idler.quiet, people: lookables(), hint: hintSpot(), S: u });
  if (gaze.greeted) idler.greet();
  motion.look ??= look;
  // Someone came, or the way on lies, behind it: a cat standing about turns
  // partway round, unhurried, its eyes first.
  turnToSee = null;
  if (look && (gaze.who === 'hint' || gaze.greeting) && still && !motion.idle) {
    const off = angleTo(body.heading, headingOf(look.x - body.pos.x, look.z - body.pos.z));
    if (Math.abs(off) > 1.6) turnToSee = body.heading + off - Math.sign(off) * 1.0;
  }
  content = damp(content, purring ? 1 : motion.idle?.kind === 'loaf' ? 0.5 : 0, 1.5, dt);
  motion.purr = content;
}

const clock = new THREE.Clock();
function update(dt) {
  tickTime(dt);
  updateTweens(dt);
  updatePaces(dt);
  updateHolding(dt);
  updateWallShadows(dt);
  if (!body.world) return;
  if (growth) {
    growth.t += dt;
    const k = smoother(clamp(growth.t / growth.dur, 0, 1));
    body.grow(growth.to, THREE.MathUtils.lerp(growth.from, growth.to.size, k));
    if (growth.t >= growth.dur) growth = null;
  }
  if (cat.sprite) closeStage();
  if (light.fade !== undefined && gradeNow) applyLight(light.fade > 0 ? 1 - Math.exp(-dt * 3 / light.fade) : 1);
  if (figures.tintTo) figures.tint.lerp(figures.tintTo, 1 - Math.exp(-dt * 2));

  let wish = (!game.busy || game.free) && !memory ? keyWish() : null;
  if (runHold && (runHold.held || gameTime < runHold.burst || keys.has('ArrowRight') || keys.has('KeyD') || keys.has('Space'))) wish = runHold.dir.clone().multiplyScalar(body.runSpeed * runHold.slow * (gaitNow ? 1 : SPRINT));
  body.blockers = figures.blockers();
  let motion = {};
  if (body.mode === 'held' && held) {
    const f = figures.get(held.id);
    if (f) {
      // In the basket: where the basket is drawn in the side or the back view,
      // facing the way the bike goes.
      body.pos.copy(figures.pointOn(held.id, f.state.view === 'rear' ? held.rear : held.offset, camera));
      if (f.dir) body.heading += angleTo(body.heading, headingOf(f.dir.x, f.dir.z)) * Math.min(1, dt * 4);
    }
    motion.rest = 1;
    motion.curl = 1;
  } else {
    body.urgent = Boolean(blizzard?.active);
    // A scripted pose or scene holds the body where the script put it.
    body.pinned = Boolean(pose) || (game.busy && !game.free);
    // Sent somewhere while it sits or lies, the drawing gets up first (spritecat.js: the route), quickly; the feet wait for it.
    const sent = Boolean(body.goal || wish);
    if (sent && cat.afoot === false) body.rising = Math.max(body.rising, 0.04);
    // About to sit or lie down, which is drawn from the side: it turns across the view first, the nearer way.
    let sideOn = null;
    if (cat.needSide && faceTo === null) {
      const dx = body.pos.x - camera.position.x, dz = body.pos.z - camera.position.z, a = headingOf(-dz, dx), b = headingOf(dz, -dx);
      sideOn = Math.abs(angleTo(body.heading, a)) < Math.abs(angleTo(body.heading, b)) ? a : b;
    }
    motion = body.update(dt, gameTime, wish, body.goal ? null : faceTo ?? sideOn ?? turnToSee, faceTo === null && sideOn === null);
    motion.hurry = sent;
    motion.faced = faceTo !== null;
  }
  poseHints(motion, dt);
  // A gait the story asks for: creeping low, walking in the cold.
  if (gaitNow) motion[gaitNow] = 1;
  // Running flat out (the hold of chapter 5), once past the trot's speed.
  else if (runHold && body.speed > body.runSpeed * 1.2) motion.gallop = 1;
  // What it is on gives under it (a duvet, a sofa, the snow).
  motion.soft = body.mode === 'held' ? null : GIVE[surfaceAt(body.pos)] ?? null;
  behave(motion, dt, wish);
  followZones();
  motionNow = motion;

  catHolder.position.set(body.pos.x, body.pos.y + (motion.hopLift || 0), body.pos.z);
  catHolder.rotation.y = body.heading;
  // Shivering: a fast small shake, strongest right after a hit or when deep in snow.
  const cold = Math.max(Math.min(shiver, 1), catSnow.value > 0.55 ? 0.35 : 0);
  catHolder.rotation.z = cold ? Math.sin(gameTime * 47) * 0.05 * cold : 0;
  shiver = Math.max(0, shiver - dt);
  catHolder.updateMatrixWorld(true);
  motion.pace = body.mode === 'ground' && !pose ? body.speed / (0.36 * body.S * body.k) : 0;
  if (body.mode === 'ground' && !body.hop && !body.land) {
    motion.base = body.pos.y;
    motion.terrain = body.pawGround;
  }
  motion.call = clamp(callT, 0, 0.58);
  callT = Math.max(0, callT - dt);
  feel(motion, dt, wish);
  if (posetest) previewMotion(posetest, gameTime, cat.root, motion);
  cat.animate(dt, gameTime, motion);
  listenPaws(dt);

  const u = body.S;
  const g = body.mode === 'held' ? null : body.world.landing(body.pos.x, body.pos.y + 0.08 * u, body.pos.z, 2 * u, 0.05 * u);
  cat.root.userData.look.ground = g ? g.y : null;
  if (g) {
    const lift = clamp((catHolder.position.y - g.y) / (0.5 * u), 0, 1);
    shadow.position.set(body.pos.x, g.y + 0.012 * u, body.pos.z);
    shadow.quaternion.setFromUnitVectors(V(0, 0, 1), g.normal);
    shadow.rotateZ(body.heading);
    const k = body.k * u;
    // Seen from low, the decal is a sliver: it is drawn longer toward the
    // painter, up to twice, so it still reads as the cat resting on the floor.
    const to = V().subVectors(camera.position, shadow.position).normalize();
    const graze = clamp(0.5 / Math.max(0.05, Math.abs(to.dot(g.normal))), 1, 2);
    to.addScaledVector(g.normal, -to.dot(g.normal)).normalize();
    const across = Math.abs(to.dot(V(1, 0, 0).applyQuaternion(shadow.quaternion)));
    const shrink = 1 - 0.3 * lift;
    shadow.scale.set(0.3 * k * shrink * THREE.MathUtils.lerp(1, graze, across), 0.46 * k * shrink * THREE.MathUtils.lerp(1, graze, 1 - across), 1);
    // The drawn cat: the shadow lies under the paws as drawn, long across
    // the picture (spritecat.js says where, which way and how big).
    if (cat.sprite) {
      const c = cat.shadow;
      shadow.position.set(c.x, g.y + 0.012 * u, c.z);
      shadow.quaternion.setFromUnitVectors(V(0, 0, 1), g.normal);
      shadow.rotateZ(c.yaw - Math.PI / 2);
      shadow.scale.set(c.depth * shrink * Math.min(graze, 1.4), c.length * shrink, 1);
    }
    shadow.material.opacity = 0.9 * (1 - 0.7 * lift) * (gradeNow?.shadow ?? 1);
    shadow.visible = true;
    // The drawn cat throws its own shadow, from the drawing it shows (spritecat.js).
    if (cat.shade) {
      cat.layShade(g.y, g.normal, gradeNow?.shadow ?? 1, GIVE[surfaceAt(body.pos)] ? 0.025 * u : 0);
      shadow.visible = false;
    }
    // Hidden (in the little house), it throws none.
    if (!catHolder.visible) {
      shadow.visible = false;
      if (cat.shade) cat.shade.visible = false;
    }
    // The lantern's pool, a little toward the painter, level: tilted with a
    // bump under the paws it would cut into the floor along a straight line.
    const L = gradeNow?.lantern;
    lanternPool = damp(lanternPool, L?.[2] ?? 0, 2, dt);
    if (L) pool.material.color.set(L[0]);
    pool.position.copy(shadow.position).addScaledVector(to, 0.12 * k);
    pool.quaternion.setFromUnitVectors(V(0, 0, 1), V(0, 1, 0));
    pool.scale.set(1.3 * k, 1.3 * k, 1);
    pool.material.opacity = lanternPool * (1 - 0.5 * lift);
    pool.visible = lanternPool > 0.005;
  } else {
    shadow.visible = pool.visible = false;
    if (cat.shade) cat.shade.visible = false;
  }

  updateSister(dt);
  figures.update(dt, gameTime, camera);
  // The lamps on the cat and the figures.
  if (cat.lamp) lampLight(lampMid.set(body.pos.x, body.pos.y + 0.5 * body.CAT_H, body.pos.z), cat.lamp);
  for (const f of figures.all.values()) {
    if (!f.U.lampRim || !f.holder.visible) continue;
    f.lampOut ??= { rim: f.U.lampRim.value, fill: f.U.lampFill.value, dir: f.U.lampDir.value };
    lampLight(lampMid.set(f.pos.x, f.pos.y + 0.5 * f.height, f.pos.z), f.lampOut);
  }
  nodFigures(dt);
  updateCamera(dt);
  updateGlows(dt, gameTime);
  updateWeather(dt);
  updateBubbles();
  updateMarks();
  for (const t of targets) placeTarget(t);
  if (peekAt) placePeek();
  restButton();
  placeMarker();
  placeSparks();
  leftRest();
  placePrompt();
  updateHover();
  updateTips(dt);
  nudge();
}

let lastFrame = 0, frameMs = 0, fpsAt = 0, fpsCount = 0;
// ?fps shows the real frame rate on the device.
const fpsEl = params.has('fps') ? Object.assign(document.body.appendChild(document.createElement('div')), { style: 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:99;font:12px monospace;color:#fff;background:rgba(0,0,0,.5);padding:3px 8px;border-radius:6px;pointer-events:none' }) : null;
// Draw a frame: the cached painting while the camera only turns and zooms
// from its set-up's point, the live splats while it moves between set-ups.
let forceLive = false;
// Texels per screen pixel in the cached painting at the act's tightest zoom.
// Measured against live frames: at 1:1 the bilinear lookup blurs (edge energy
// 0.81 of live); 1.25 matches best (46 dB, edges 0.97); above 2 the copy turns
// over-sharp. Below MIN_TEXELS a frame is drawn live.
const SUPERSAMPLE = 1.25, MIN_TEXELS = 1.2;
// knob bias=N: a fixed mip bias (measurement only).
const biasKnob = params.has('bias') ? Number(params.get('bias')) : null;
// The splat renderer caps a splat's radius at 512 screen pixels by default.
// The cap is held at 512 pixels of the act's widest view, so a big soft splat
// keeps one size whatever the zoom, live or cached.
const SPLAT_CAP = 512;
function splatCap() {
  return (SPLAT_CAP * fullZoom()) / (cam.zoom || fullZoom());
}
function backdropHeight(spread) {
  const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
  const zoomed = Math.min(game.act?.zoomMin ?? ZOOM_MIN, fullZoom());
  // knob rt=N: texture height as N x the screen buffer (measurement only).
  if (params.has('rt')) return Math.round(buf.y * Number(params.get('rt')));
  const most = Math.min(4096, Math.floor(renderer.capabilities.maxTextureSize / 16 * 9));
  return Math.min(most, Math.ceil((SUPERSAMPLE * buf.y * spread) / zoomed));
}
// Standees in place, shown or not, each get a front layer from the cached
// picture, so a lamp or a plant in front of one covers it exactly as live
// while it breathes, leans and fades in or out. None is painted into the
// picture itself, so one coming, going or fading never recaptures it. A
// figure that travels or draws itself anew each frame is drawn over the
// picture without one.
function stillFigures() {
  const out = [];
  for (const f of figures.all.values()) if (!f.path && !f.spec.paint && !f.spec.soft) out.push(f);
  return out;
}
// Where a standee stands and which way it faces: its layer is captured again
// only when this changes.
function figureKey(f) {
  return `${f.pos.toArray().map((v) => v.toFixed(3))} ${f.mesh.rotation.y.toFixed(3)} ${f.flip} ${f.height}`;
}
function wantLayers() {
  backdrop.want(stillFigures(), figureKey, (f) => figures.card(f));
}
function draw() {
  spark.maxPixelRadius = splatCap();
  const moving = cam.from && cam.t < 1;
  if (knob('live') || forceLive || !current || !cam.base || moving || current.S.live) {
    if (current) current.splat.visible = !knob('nosplat');
    figures.frame(false);
    renderer.render(scene, camera);
    return;
  }
  // After a new set-up: a few live frames while the splat sort for this
  // camera position settles, then the painting and the standees' layers are
  // captured a tile per frame (still showing live frames) until all are in.
  if (backdrop.shot !== cam.base) {
    backdrop.invalidate();
    backdrop.shot = cam.base;
    backdrop.warm = params.has('warm') ? Number(params.get('warm')) : 16;
  }
  wantLayers();
  if (!backdrop.ready) {
    current.splat.visible = true;
    if (backdrop.warm > 0) backdrop.warm--;
    else {
      if (!backdrop.tiles) {
        const spread = frameSpread(), h = backdropHeight(spread);
        backdrop.begin(h, spread, (SPLAT_CAP * (h / spread) * fullZoom()) / renderer.getDrawingBufferSize(new THREE.Vector2()).y);
        wantLayers();
      }
      backdrop.step(scene, [spark, current.splat], camera);
      // A front layer's tiles are small patches: two of them a frame.
      if (backdrop.tiles[0]?.layer) backdrop.step(scene, [spark, current.splat], camera);
    }
    figures.frame(false);
    renderer.render(scene, camera);
    return;
  }
  // A view narrower than the texture serves sharply (a big desktop screen,
  // zoomed in) is drawn live instead, never softer.
  if (backdrop.texels(camera) < MIN_TEXELS) {
    current.splat.visible = true;
    figures.frame(false);
    renderer.render(scene, camera);
    return;
  }
  // A standee new to the set-up gets its layer a tile a frame, under the
  // cached frame; until then it is drawn over the painting.
  if (backdrop.tiles.length) backdrop.step(scene, [spark, current.splat], camera);
  drawCached();
}
// The cached painting, then everything else, the standees with their front layers.
function drawCached() {
  current.splat.visible = false;
  figures.frame(true);
  backdrop.render(scene, camera, [spark], biasKnob);
}
window.__renderOnce = draw;
renderer.setAnimationLoop((now) => {
  if (phone && !knob('uncapped') && now - lastFrame < 1000 / 61) return;
  lastFrame = now;
  const dt = Math.min(clock.getDelta(), 1 / 20);
  // Held upright, a phone shows the turn-me-sideways card and the game waits.
  if (phone && innerHeight > innerWidth) return;
  // Paused, the scene is drawn as it stands and nothing in it moves on.
  const run = !menu.paused;
  if (run) living?.update(dt, camera, blizzard?.active ? blizzard.windStrength : 0, catHolder, figures);
  if (run) current?.set?.update?.(dt, gameTime);
  const t0 = performance.now();
  if (game.started && run) for (let i = 0; i < (testMode ? window.__speed ?? 1 : 1); i++) update(dt);
  updateFade(now, dt);
  // The cats' light and their samples of the cached painting, for this frame's view.
  // Under an open memory page nothing of the scene shows.
  if (!memory?.covered) {
    paintLight(dt, { backdrop, camera, sun, hemi, grade: gradeNow }, [!cat.sprite && cat.root.userData.look, sister.on && sister.cat?.root.userData.look]);
    draw();
    veil.draw();
  }
  window.__frames = (window.__frames || 0) + 1;
  frameMs += (performance.now() - t0 - frameMs) * 0.05;
  if (fpsEl) {
    fpsCount++;
    if (now - fpsAt > 1000) { fpsEl.textContent = `${Math.round((fpsCount * 1000) / (now - fpsAt))} fps · ${canvas.width}×${canvas.height}`; fpsAt = now; fpsCount = 0; }
  }
});
addEventListener('resize', () => {
  backdrop.invalidate();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------------------------------------------------------------- start
// A chapter opens once the story has reached it; the home as it is now (家)
// once the story is over.
function chapters() {
  // ?all opens every chapter (for looking at one without playing up to it).
  const reached = testMode || knob('all') ? ACTS.length : store.get().reached ?? 0;
  $('chapters').innerHTML = ACTS.map((a, i) => `<button data-i="${i}" ${i > reached ? 'disabled' : ''}>${a.chapter}<small>${a.title}</small></button>`).join('');
  $('chapters').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { unlockVideo(); begin(Number(b.dataset.i)); }));
}
async function begin(index) {
  const unlocked = audio.unlock();
  // The title sinks into the dusk the first card stands on.
  const sheet = [$('title')].find((el) => el.classList.contains('show'));
  if (sheet) {
    if (sheet.classList.contains('away')) return;
    sheet.classList.add('away');
    await pause(0.8);
    shut(1);
    // The sheet goes on the veil's dusk; its own dusk stays over it until then.
    sheet.classList.remove('show');
    setTimeout(() => sheet.classList.remove('away'), 800);
  }
  game.started = true;
  $('meow').classList.add('show');
  $('menuBtn').classList.add('show');
  // The chapter a link named (or 重玩这一章) has done its work: a later reload of the tab offers 继续, not that chapter again.
  if (params.has('act') && !testMode) {
    const q = new URLSearchParams(location.search);
    q.delete('act');
    history.replaceState(null, '', location.pathname + (q.size ? `?${q}` : ''));
  }
  albumAt(index);
  clock.getDelta();
  await unlocked;
  playAct(index);
}
chapters();
// Warm the first scene while the title is up, then the rest in turn.
// The story opens on its prologue unless the link names another chapter.
const first = clamp(Number(params.get('act') || 1) - 1, 0, ACTS.length - 1);
const menu = initMenu({
  audio, store, acts: ACTS, little: LITTLE,
  chapter: () => game.index,
  ready: () => game.started && !memory,
  start: (index) => { unlockVideo(); begin(index); },
  first: params.has('act') ? first : null,
  test: testMode,
  onPause: (on) => {
    if (!on) return;
    keys.clear();
    if (press) { clearTimeout(press.hold); if (press.purred) endPurr(); press = null; }
    // A finger that was holding the screen down (the long run, the way home) is taken as lifted.
    if (runHold) runHold.held = false;
    if (holding) holding.held = false;
  }
});
// The title sits over the first chapter's painting (the prologue has none: the next one's).
try { await setupAct(ACTS.slice(first).find((a) => a.scene)); } catch (e) { console.warn('场景没有载入', e); }
$('loading').classList.add('done');
$('title').classList.add('show');

if (testMode) {
  game.started = true;
  $('meow').classList.add('show');
  $('menuBtn').classList.add('show');
  $('title').classList.remove('show');
  albumAt(first);
  playAct(first);
}

window.__game = {
  menu, ending,
  game, body, figures, camera, D, loaded, glows, cat, scene, renderer,
  get current() { return current; },
  pickAt,
  personAt,
  thingAt,
  hitAt,
  goToBeat,
  clickAt,
  callOut,
  surfaceAt,
  get purring() { return Boolean(purr); },
  // Test only: the cat's own idles and eyes (a bench resets them to start from the same state).
  idler,
  gaze,
  get time() { return gameTime; },
  get look() { return lookAt && gameTime < lookAt.until ? lookAt.p : null; },
  get purrLevel() { return purrLevel; },
  nods,
  sister,
  audio,
  stage: { STAGE, codes: stageCodes, get shot() { return shotName; } },
  // Test only: change the held pose (the posetest knob) while playing.
  set posetest(spec) { if (testMode) posetest = spec; },
  // Offline: map where a cat of this age can stand and jump in the current scene.
  buildNav(stageName) {
    const keep = body.stage;
    body.grow(STAGES[stageName]);
    const t0 = performance.now();
    const data = buildNav(body, current.world, current.S);
    body.grow(keep);
    return { ...data, seconds: Math.round((performance.now() - t0) / 100) / 10 };
  },
  playAct,
  runBeat,
  beatNow,
  near,
  interact,
  closeMemory,
  veil,
  keys,
  get memory() { return memory; },
  get blizzard() { return blizzard; },
  cam,
  phone,
  backdrop,
  living,
  renderer,
  get frameMs() { return frameMs; },
  // WebGL cost alone: render and wait for the GPU, n times.
  benchRender(n = 20) {
    const gl = renderer.getContext(), t0 = performance.now();
    for (let i = 0; i < n; i++) { renderer.render(scene, camera); gl.finish(); }
    return (performance.now() - t0) / n;
  },
  // How far the cached painting is from drawing the splats live, same frame.
  async compare({ cat = true } = {}) {
    const gl = renderer.getContext(), w = canvas.width, h = canvas.height;
    const read = () => { const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const shown = catHolder.visible, speed = window.__speed;
    if (knob('lockcam')) cam.lock = true;
    // Draw live for a moment so the splats are prepared, and hold the cat still.
    forceLive = true;
    await new Promise((r) => setTimeout(r, 1500));
    window.__speed = 0;
    await new Promise((r) => setTimeout(r, 100));
    catHolder.visible = cat;
    current.splat.visible = true;
    renderer.render(scene, camera);
    const live = read();
    forceLive = false;
    drawCached();
    const cached = read();
    catHolder.visible = shown;
    window.__speed = speed;
    let se = 0, off = 0;
    for (let i = 0; i < live.length; i += 4) {
      for (let c = 0; c < 3; c++) { const d = live[i + c] - cached[i + c]; se += d * d; if (Math.abs(d) > 16) off++; }
    }
    const mse = se / (w * h * 3);
    // Edge energy: mean |Laplacian| of the green channel. A softer copy scores lower.
    const edges = (px) => { let e = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4 + 1; e += Math.abs(4 * px[i] - px[i - 4] - px[i + 4] - px[i - w * 4] - px[i + w * 4]); } return e / ((w - 2) * (h - 2)); };
    const sharp = +(edges(cached) / edges(live)).toFixed(3);
    if (window.__keepDiff) {
      const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
      const g = c2.getContext('2d'), im = g.createImageData(w, h);
      const pack = (src) => { for (let y = 0; y < h; y++) im.data.set(src.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); g.putImageData(im, 0, 0); return c2.toDataURL('image/png'); };
      const diff = new Uint8Array(live.length);
      for (let i = 0; i < live.length; i += 4) { for (let c = 0; c < 3; c++) diff[i + c] = Math.min(255, Math.abs(live[i + c] - cached[i + c]) * 6); diff[i + 3] = 255; }
      window.__diff = { live: pack(live), cached: pack(cached), diff: pack(diff) };
    }
    return { psnr: +(10 * Math.log10((255 * 255) / Math.max(mse, 1e-9))).toFixed(1), offShare: +(off / (w * h * 3) * 100).toFixed(3), sharp, zoom: +(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(cam.base.fov) / 2)).toFixed(3), texels: +backdrop.texels(camera).toFixed(2), tex: backdrop.rt && [backdrop.rt.width, backdrop.rt.height] };
  },
  // The texture itself against a live frame, bypassing the remap (one-to-one case only).
  async compareTexture() {
    const gl = renderer.getContext(), w = canvas.width, h = canvas.height;
    forceLive = true;
    catHolder.visible = false;
    await new Promise((r) => setTimeout(r, 1500));
    window.__speed = 0;
    renderer.render(scene, camera);
    const live = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, live);
    const rt = backdrop.rt, tex = new Uint8Array(rt.width * rt.height * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, tex);
    forceLive = false;
    catHolder.visible = true;
    window.__speed = 1;
    if (rt.width !== w || rt.height !== h) return { size: [rt.width, rt.height, w, h] };
    let se = 0;
    for (let i = 0; i < live.length; i += 4) for (let c = 0; c < 3; c++) { const d = live[i + c] - tex[i + c]; se += d * d; }
    return { psnr: +(10 * Math.log10((255 * 255) / Math.max(se / (w * h * 3), 1e-9))).toFixed(1) };
  },
  // Two live frames a second apart: how steady the live picture is by itself.
  async compareLive() {
    const gl = renderer.getContext(), w = canvas.width, h = canvas.height;
    const read = () => { const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    forceLive = true;
    catHolder.visible = false;
    await new Promise((r) => setTimeout(r, 1500));
    const speed = window.__speed;
    window.__speed = 0;
    renderer.render(scene, camera);
    const a = read();
    await new Promise((r) => setTimeout(r, 1000));
    renderer.render(scene, camera);
    const b = read();
    forceLive = false;
    catHolder.visible = true;
    window.__speed = speed;
    let se = 0;
    for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 3; c++) { const d = a[i + c] - b[i + c]; se += d * d; }
    return +(10 * Math.log10((255 * 255) / Math.max(se / (w * h * 3), 1e-9))).toFixed(1);
  },
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, buffer: [canvas.width, canvas.height] }),
  // Test: with window.__speed = 0, advance the game n steps of dt and draw one frame.
  step(n = 1, dt = 1 / 30) {
    for (let i = 0; i < n; i++) { living?.update(dt, camera, 0, catHolder, figures); update(dt); }
    paintLight(dt, { backdrop, camera, sun, hemi, grade: gradeNow }, [!cat.sprite && cat.root.userData.look, sister.on && sister.cat?.root.userData.look]);
    draw();
    veil.draw();
  },
  catSnow,
  get busy() { return game.busy; },
  // The motion hints the animator got this frame.
  get motion() { return motionNow; }
};
window.__ready = true;
