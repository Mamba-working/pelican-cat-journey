// 猫的旅程 2.5D: painted scenes seen from a fixed camera, a 3D cat walking
// in them, Wu and Lin as painted standees in the background, memories from
// the film. The story (story.js) is a list of acts; each act is a list of
// beats the cat walks to, and each beat is a short script run by the director.
import * as THREE from 'three';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';
import { makeTripoCat } from './tripocat.js';
import { World, boundaryGeometry } from './world.js';
import { GameAudio } from './audio.js';
import { CatBody, angleTo, headingOf } from './catmove.js';
import { Figures, loadImage } from './figures.js';
import { Nav, buildNav } from './nav.js';
import { Blizzard, Snowfall } from './blizzard.js';
import { Backdrop } from './backdrop.js';
import { SCENES, ACTS, STAGES, GRADES, MEMORIES } from './story.js';

const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const params = new URLSearchParams(location.search);
const testMode = params.has('test');

// ---------------------------------------------------------------- renderer
// Phones get lighter paintings, fewer pixels, fewer sorts and 30 frames a second.
const phone = params.has('phone') || matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: testMode });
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
const camera = new THREE.PerspectiveCamera(42.6, innerWidth / innerHeight, 0.02, 400);
scene.add(camera);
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
const figures = new Figures(scene);
const riderArt = {};
const [cat] = await Promise.all([
  makeTripoCat(),
  ...['lin-torso', 'lin-head', 'lin-shoe', 'wu-torso', 'wu-head', 'wu-shoe', 'look-lin-back', 'look-wu-back'].map(async (k) => { riderArt[k] = await loadImage(`assets/riders/${k}.webp`); })
]);
const catHolder = new THREE.Group();
catHolder.add(cat.root);
scene.add(catHolder);
const body = new CatBody(cat.root);

// Snow settles on the cat's head and back as the blizzard goes on; the fur
// under it stays visible at the edges.
const catSnow = { value: 0 };
cat.root.traverse((o) => {
  if (!o.isMesh) return;
  for (const m of [].concat(o.material)) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uSnow = catSnow;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uSnow;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            float up = dot(normal, upView);
            #ifdef USE_MAP
              float grain = fract(sin(dot(floor(vMapUv * 80.0), vec2(12.9898, 78.233))) * 43758.5453);
            #else
              float grain = 0.5;
            #endif
            float cover = uSnow * (0.3 + 0.7 * smoothstep(-0.15, 0.55, up + (grain - 0.5) * 0.45));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 1.0), clamp(cover, 0.0, 0.94));
          }`);
    };
    m.needsUpdate = true;
  }
});
let shiver = 0, snowTo = null;

// The sister in the cattery: the same cat, warmer fur, staying in her nest.
const sister = { cat: null, holder: new THREE.Group(), pose: null, face: null, heading: 0, on: false };
scene.add(sister.holder);
sister.holder.visible = false;
async function placeSister(spec) {
  sister.on = Boolean(spec);
  sister.holder.visible = sister.on;
  if (!spec) return;
  if (!sister.cat) {
    sister.cat = await makeTripoCat();
    sister.cat.root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      o.material.color.set(0xffdcb8);
    });
    sister.holder.add(sister.cat.root);
  }
  const u = current.S.unit ?? 1;
  const g = current.world.landing(spec.at[0], spec.at[1] + 0.2 * u, spec.at[2], 1 * u, 0.05 * u);
  sister.holder.position.set(spec.at[0], g ? g.y : spec.at[1], spec.at[2]);
  sister.heading = spec.heading ?? 0;
  sister.cat.root.scale.setScalar(0.36 * u * (spec.size ?? 0.55));
  sister.cat.root.updateMatrix();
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
  sister.cat.animate(dt, gameTime, motion);
}

const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x3b2416, transparent: true, depthWrite: false, opacity: 0.5 }));
shadow.renderOrder = 20;
scene.add(shadow);

const loaded = {}, loading = {};
function loadScene(id) {
  loading[id] ??= (async () => {
    const S = SCENES[id];
    const splat = new SplatMesh({ url: knob('lite') ? S.splat.replace(/\.spz$/, '-lite.spz') : S.splat });
    splat.visible = false;
    scene.add(splat);
    const navData = fetch(`assets/nav/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [solid, nav] = await Promise.all([World.loadGeometry(S.collider), navData, splat.initialized]);
    const boundary = boundaryGeometry(S.polygon, S.floorY, S.wallHeight);
    loaded[id] = { id, S, splat, world: World.from([solid, boundary]), pick: World.from([solid]), nav: nav ? new Nav(nav) : null };
    return loaded[id];
  })();
  return loading[id];
}

// ---------------------------------------------------------------- grading
// A painted scene changes its hour with a CSS filter on the canvas, a coloured
// wash over it and the light that falls on the 3D cat.
const light = { hemiColor: new THREE.Color(), hemiI: 1, sunColor: new THREE.Color(), sunI: 1 };
let gradeNow = null;
function setGrade(name, seconds = 0) {
  const G = GRADES[name];
  gradeNow = G;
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
function updateGlows(dt, time) {
  for (const g of glows.values()) {
    if (g.follow === 'cat') g.at.set(body.pos.x, body.pos.y + 0.18 * (current.S.unit ?? 1), body.pos.z);
    g.level = damp(g.level, g.on ? 1 : 0, g.rate || 2, dt);
    const s = g.at.clone().project(camera);
    const size = (g.size || 0.3) * innerHeight;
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
const cam = { base: null, from: null, t: 1, dur: 0, yaw: 0, pitch: 0, zoom: 1, overview: 0 };
const fullZoom = () => Math.min(1, PAINT_ASPECT / camera.aspect);
function shotPose(shot) {
  const q = new THREE.Quaternion();
  if (shot.quaternion) q.set(...shot.quaternion);
  else {
    const m = new THREE.Matrix4().lookAt(V(...shot.position), V(...shot.look), V(0, 1, 0));
    q.setFromRotationMatrix(m);
  }
  return { position: V(...shot.position), q, fov: shot.fov ?? 42.6 };
}
function setShot(name, seconds = 0) {
  const shot = current.S.shots[name];
  const next = shotPose(shot);
  cam.from = cam.base && seconds > 0 ? { position: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov } : null;
  cam.base = next;
  cam.t = 0;
  cam.dur = seconds;
  backdrop.invalidate();
  if (!cam.from) {
    cam.yaw = cam.pitch = 0;
    cam.zoom = fullZoom();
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
  const B = cam.base, Tv0 = Math.tan(THREE.MathUtils.degToRad(B.fov) / 2), Th0 = Tv0 * PAINT_ASPECT;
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
  const Tv0 = Math.tan(THREE.MathUtils.degToRad(B.fov) / 2), Th0 = Tv0 * PAINT_ASPECT;
  const local = V(body.pos.x, body.pos.y + body.BODY_Y, body.pos.z).sub(B.position).applyQuaternion(B.q.clone().invert());
  const follow = !cam.lock && gameTime > cam.overview;
  const dist = Math.max(0.3 * body.S, -local.z);
  const zoomTo = follow ? clamp((body.CAT_H * 1.25) / (2 * dist * CAT_SHARE * Tv0), Math.min(game.act?.zoomMin ?? ZOOM_MIN, fullZoom()), fullZoom()) : fullZoom();
  cam.zoom = damp(cam.zoom, zoomTo, 1.3, dt);
  const Tv = Tv0 * cam.zoom, Th = Tv * camera.aspect;
  const maxYaw = Math.max(0, Math.atan(Th0) - Math.atan(Th)), maxPitch = Math.max(0, Math.atan(Tv0) - Math.atan(Tv));
  const yawTo = -Math.atan2(local.x, -local.z), pitchTo = Math.atan2(local.y, Math.hypot(local.x, local.z));
  cam.yaw = clamp(damp(cam.yaw, follow ? yawTo : 0, 2.2, dt), -maxYaw, maxYaw);
  cam.pitch = clamp(damp(cam.pitch, follow ? pitchTo : 0, 2.2, dt), -maxPitch, maxPitch);
  if (cam.lock) { cam.yaw = cam.pitch = 0; cam.zoom = fullZoom(); }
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

let memory = null;
function openMemory(id) {
  const M = MEMORIES[id];
  audio.duck(true);
  const el = $('memory');
  el.querySelector('.frames').innerHTML = `<video src="assets/memories/${id}.mp4" muted playsinline autoplay preload="auto"></video>`;
  const video = el.querySelector('video');
  video.play().catch(() => {});
  el.querySelector('h2').textContent = M.title;
  el.querySelector('.note').textContent = M.note;
  el.classList.add('show');
  return new Promise((resolve) => {
    memory = { resolve, at: performance.now() };
    video.addEventListener('ended', () => closeMemory(true));
    video.addEventListener('error', () => setTimeout(() => closeMemory(true), 2500));
  });
}
function closeMemory(force = false) {
  if (!memory || (!force && performance.now() - memory.at < 1500)) return;
  const el = $('memory');
  el.classList.remove('show');
  el.querySelector('video')?.pause();
  audio.duck(false);
  body.calmUntil = performance.now() + 450;
  const { resolve } = memory;
  memory = null;
  setTimeout(resolve, 500);
}
$('memory').addEventListener('click', () => closeMemory());

function card(lines, { seconds = 0, white = false } = {}) {
  const el = $('card');
  el.classList.toggle('white', white);
  el.querySelector('.chapter').textContent = lines.chapter || '';
  el.querySelector('.title').textContent = lines.title || '';
  el.querySelector('.line').textContent = lines.line || '';
  el.classList.add('show');
  return wait(seconds);
}
function uncard() { $('card').classList.remove('show'); return wait(1.2); }

// ---------------------------------------------------------------- speech
// Words in a bubble over whoever says them: the cat, a standee, or a point.
const bubbles = [];
function speak(text, who, seconds = 3.2) {
  const el = document.createElement('div');
  el.className = 'bubble';
  el.textContent = text;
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
// over it. Without the clip yet, the line alone on a white card.
async function playFilm(id, { line = '', lineAt = 0.4 } = {}) {
  const url = `assets/memories/${id}.mp4`;
  const ok = await fetch(url, { method: 'HEAD' }).then((r) => r.ok).catch(() => false);
  audio.duck(true);
  if (!ok) {
    audio.meow(body.stage.voice);
    await card({ title: line }, { seconds: testMode ? 1 : 4.5, white: true });
    await uncard();
    audio.duck(false);
    return;
  }
  const el = $('film');
  el.querySelector('.frames').innerHTML = `<video src="${url}" muted playsinline autoplay preload="auto"></video>`;
  el.querySelector('.line').textContent = '';
  el.classList.add('show');
  const video = el.querySelector('video');
  video.play().catch(() => {});
  await new Promise((resolve) => {
    let said = false;
    video.addEventListener('timeupdate', () => {
      if (!said && video.duration && video.currentTime > video.duration * lineAt) {
        said = true;
        audio.meow(body.stage.voice);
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
  await wait(0.8);
}

// ---------------------------------------------------------------- weather
let blizzard = null, snowfall = null, nearSnow = null, windSaid = '';
// Snow over the whole road, and bigger flakes close to the lens.
function setSnow(box, near) {
  snowfall?.dispose();
  nearSnow?.dispose();
  const u = current.S.unit ?? 1;
  snowfall = box ? new Snowfall(scene, new THREE.Box3(V(...box[0]), V(...box[1])), phone ? 2600 : 5200, 0.075 * u) : null;
  nearSnow = near ? new Snowfall(scene, new THREE.Box3(V(...near[0]), V(...near[1])), phone ? 300 : 550, 0.11 * u) : null;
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
    onProgress(k) { $('journey').style.setProperty('--k', Math.min(1, k).toFixed(3)); }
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
function updateWeather(dt) {
  const strength = blizzard?.active ? blizzard.windStrength : snowfall ? 0.2 : 0;
  if (blizzard?.active) {
    blizzard.update(dt);
    const slow = 0.85 * (1 - 0.25 * catSnow.value);
    body.walkSpeed = blizzard.base.walk * slow;
    body.runSpeed = blizzard.base.run * slow;
  }
  for (const layer of [snowfall, nearSnow]) {
    if (!layer) continue;
    const w = blizzard?.wind || V(-0.93, 0, 0.37);
    layer.wind.set(w.x * (0.5 + 6 * strength), 0, w.z * (0.5 + 6 * strength));
    layer.fall = 1.1 + 0.8 * strength;
    layer.update(dt, gameTime);
  }
  $('storm').style.opacity = snowfall ? (0.25 + 0.5 * strength).toFixed(3) : '0';
  audio.wind(snowfall ? strength : 0);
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
let pose = null, faceTo = null, callT = 0, held = null, growth = null;
function poseHints(motion, dt) {
  if (!pose) return;
  pose.t += dt;
  const t = pose.t;
  switch (pose.kind) {
    case 'rest': motion.rest = smoother(clamp(t / 0.9, 0, 1)); motion.curl = 1; break;
    case 'knead': motion.rest = 0.3 * smoother(clamp(t / 0.6, 0, 1)); motion.reach = 0.28 + 0.5 * Math.max(0, Math.sin(t * 6.2)); break;
    case 'reach': motion.reach = 0.95 * Math.sin(Math.PI * clamp(t / 1.3, 0, 1)); break;
    case 'paw': motion.reach = 0.75 * smoother(clamp(t / 0.7, 0, 1)); break;
    case 'look': motion.glance = 0.25 * Math.sin(t * 1.3); break;
    case 'crouch': motion.rest = 0.38 * smoother(clamp(t / 0.6, 0, 1)); break;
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
  pose(kind) { pose = kind ? { kind, t: 0 } : null; },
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
  purr: (on) => audio.loop('purr', on, 0.45),
  bell: () => audio.bell(),
  buzz: () => audio.buzz(),
  music: (name) => audio.music(name),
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
  speak: (text, who, seconds) => speak(text, who, seconds),
  film: (id, opts) => playFilm(id, opts),
  blizzard: (config) => startBlizzard(config),
  journey(on) { $('journey').classList.toggle('show', on); },
  snow(amount, seconds = 0) { snowTo = { from: catSnow.value, to: amount, t: 0, dur: Math.max(seconds, 1e-3) }; },
  shiver(seconds) { shiver = Math.max(shiver, seconds); },
  glowAt(id, at) { const g = glows.get(id); if (g) g.at.set(...at); }
};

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
  else resolved.src = `assets/figures/${spec.src}`;
  if (spec.at && spec.ground !== false) {
    const g = current.world.landing(spec.at[0], spec.at[1] + 0.4 * u, spec.at[2], 2 * u, 0.05 * u);
    if (g) resolved.at = [spec.at[0], g.y + (spec.lift || 0) * u, spec.at[2]];
  }
  return figures.add(id, resolved);
}

// ---------------------------------------------------------------- acts
let current = null;
const game = { index: -1, act: null, beat: 0, busy: true, free: false, started: false, seen: new Set() };
const store = {
  get() { try { return JSON.parse(localStorage.getItem('cat25d') || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem('cat25d', JSON.stringify(v)); } catch {} }
};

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
  current = await loadScene(act.scene);
  for (const s of Object.values(loaded)) s.splat.visible = s === current;
  keepScenes(act);
  backdrop.setOccluder(current.pick.geometry);
  backdrop.invalidate();
  scene.background = new THREE.Color(current.S.background ?? 0x1d1712);
  sun.position.set(...(current.S.sunFrom || [3, 4, -5]));
  body.place(current.world, current.S);
  body.nav = current.nav;
  body.pace = act.pace ?? 1;
  body.grow(STAGES[act.stage], act.catSize ?? STAGES[act.stage].size);
  body.teleport(...act.spawn.at, act.spawn.heading ?? 0);
  await placeSister(act.sister);
  pose = null; faceTo = null; held = null; growth = null;
  figures.clear();
  clearGlows();
  await Promise.all((act.figures || []).map((f) => addFigure(f.id, f)));
  if (act.carry) D.carry(act.carry.id, act.carry.offset, act.carry.rear);
  for (const g of act.glows || []) addGlow(g);
  blizzard?.stop();
  blizzard = null;
  setSnow(act.snow || null, act.snowNear || null);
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
  store.set({ ...store.get(), act: index });
  $('caption').classList.remove('show');
  await card({ chapter: act.chapter, title: act.title, line: act.line }, { seconds: testMode ? 0.2 : 2.6, white: Boolean(act.cardWhite) });
  await setupAct(act);
  renderChapter();
  // Each act opens on the whole painting before the camera finds the cat.
  cam.overview = gameTime + (testMode ? 0 : 3.2);
  await uncard();
  game.busy = false;
  showBeat();
  if (act.enter) act.enter(D);
}

function renderChapter() {
  const act = game.act;
  $('chapter').textContent = `${act.chapter} · ${act.title}`;
}

function beatNow() { return game.act?.beats[game.beat] || null; }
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
  const extra = !game.act.beats.includes(b);
  if (b.face !== undefined) D.face(b.face);
  try {
    await b.run(D);
  } catch (e) {
    console.error('这一段出了错', b.id, e);
  }
  pose = null;
  faceTo = null;
  audio.loop('purr', false);
  if (extra) {
    game.seen.add(b.id);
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
  if (game.act.outro) await game.act.outro(D);
  if (game.index + 1 < ACTS.length) playAct(game.index + 1);
  else ending();
}

function near(b) {
  if (!b || body.mode !== 'ground') return false;
  const at = spotOf(b);
  const u = current.S.unit ?? 1;
  return Math.hypot(body.pos.x - at[0], body.pos.z - at[2]) < (b.radius ?? 0.35) * u && Math.abs(body.pos.y - at[1]) < (b.dy ?? 0.15) * u;
}
function reachable() {
  if (game.busy) return null;
  const b = beatNow();
  if (near(b)) return b;
  for (const x of game.act.extras || []) if (!game.seen.has(x.id) && near(x)) return x;
  return null;
}
function interact() {
  if (memory) return closeMemory();
  const b = reachable();
  if (b) runBeat(b);
}

function ending() {
  game.busy = true;
  setHint('');
  $('ending').classList.add('show');
  audio.duck(true);
}

// ---------------------------------------------------------------- input
const keys = new Set();
addEventListener('keydown', (e) => {
  if (memory) {
    if (['Space', 'Enter', 'KeyE', 'Escape'].includes(e.code)) closeMemory();
    e.preventDefault();
    return;
  }
  keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); jumpKey(); }
  if (e.code === 'KeyE' || e.code === 'Enter') interact();
  if (e.code === 'KeyM') $('mute').textContent = audio.toggle() ? '声音 开' : '声音 关';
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

// Click or tap a spot: the cat walks there, jumping up or down on the way.
let press = null;
canvas.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (!press) return;
  const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  press = null;
  if (moved < 12) clickAt(e.clientX, e.clientY);
});
const raycaster = new THREE.Raycaster();
function pickAt(x, y) {
  raycaster.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  const hit = current.pick.cast(raycaster.ray.origin, raycaster.ray.direction, 300);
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
function ripple(x, y) {
  const el = document.createElement('div');
  el.className = 'ripple';
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 700);
}
async function clickAt(x, y) {
  if (memory) return closeMemory();
  if (!game.started || (game.busy && !game.free) || body.mode !== 'ground') return;
  const p = pickAt(x, y);
  if (!p) return;
  ripple(x, y);
  const r = await body.walkTo(p, {});
  if (r === 'tooHigh' && gameTime - tooHighSaid > 6) {
    tooHighSaid = gameTime;
    caption(body.stage.tooHigh || '还跳不上去。', 3);
  }
}
// The glowing marker and the prompt both take the cat to the beat.
async function goToBeat(b) {
  if (!b || (game.busy && !game.free) || body.mode !== 'ground') return;
  if (near(b)) return runBeat(b);
  const at = spotOf(b);
  const r = await body.walkTo(V(...at), { radius: Math.min(0.1, (b.radius ?? 0.35) * 0.4) * (current.S.unit ?? 1) });
  if (r === 'arrived' && near(b) && !game.busy) runBeat(b);
  else if (r === 'tooHigh' && gameTime - tooHighSaid > 6) { tooHighSaid = gameTime; caption(body.stage.tooHigh || '还跳不上去。', 3); }
}
$('marker').addEventListener('click', () => goToBeat(beatNow()));
$('prompt').addEventListener('click', () => interact());
$('mute').addEventListener('click', () => ($('mute').textContent = audio.toggle() ? '声音 开' : '声音 关'));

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
  const list = game.busy || memory ? [] : (game.act?.extras || []).filter((x) => !game.seen.has(x.id));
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

const clock = new THREE.Clock();
function update(dt) {
  tickTime(dt);
  if (!body.world) return;
  if (growth) {
    growth.t += dt;
    const k = smoother(clamp(growth.t / growth.dur, 0, 1));
    body.grow(growth.to, THREE.MathUtils.lerp(growth.from, growth.to.size, k));
    if (growth.t >= growth.dur) growth = null;
  }
  if (light.fade !== undefined && gradeNow) applyLight(light.fade > 0 ? 1 - Math.exp(-dt * 3 / light.fade) : 1);
  if (figures.tintTo) figures.tint.lerp(figures.tintTo, 1 - Math.exp(-dt * 2));

  const wish = (!game.busy || game.free) && !memory ? keyWish() : null;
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
    motion = body.update(dt, gameTime, wish);
  }
  poseHints(motion, dt);
  if (faceTo !== null && body.mode === 'ground' && !body.goal) body.heading += angleTo(body.heading, faceTo) * Math.min(1, dt * 5);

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
  cat.animate(dt, gameTime, motion);

  const u = body.S;
  const g = body.mode === 'held' ? null : body.world.landing(body.pos.x, body.pos.y + 0.08 * u, body.pos.z, 2 * u, 0.05 * u);
  if (g) {
    const lift = clamp((catHolder.position.y - g.y) / (0.5 * u), 0, 1);
    shadow.position.set(body.pos.x, g.y + 0.012 * u, body.pos.z);
    shadow.quaternion.setFromUnitVectors(V(0, 0, 1), g.normal);
    shadow.rotateZ(-body.heading);
    const k = body.k * u;
    shadow.scale.set(0.2 * k * (1 - 0.3 * lift), 0.36 * k * (1 - 0.3 * lift), 1);
    shadow.material.opacity = 0.42 * (1 - 0.7 * lift) * (gradeNow?.shadow ?? 1);
    shadow.visible = true;
  } else shadow.visible = false;

  updateSister(dt);
  figures.update(dt, gameTime, camera);
  updateCamera(dt);
  updateGlows(dt, gameTime);
  updateWeather(dt);
  updateBubbles();
  placeMarker();
  placeSparks();
  placePrompt();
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
// Figures standing still are painted into the cached picture with the
// splats, so a lamp or a plant in front of one covers it exactly as live. A
// figure that moves, fades or draws itself anew each frame stays out of it.
function stillFigures() {
  const out = [];
  for (const f of figures.all.values()) if (f.holder.visible && !f.path && !f.spec.paint && !f.spec.soft && f.opacity === f.want && f.opacity >= 0.995) out.push(f);
  return out;
}
function figuresKey(still) {
  if (!still.length) return '';
  return still.map((f) => `${f.id} ${f.pos.toArray().map((v) => v.toFixed(3))} ${f.flip} ${f.height}`).join('|') + ' ' + figures.tint.getHexString();
}
function draw() {
  spark.maxPixelRadius = splatCap();
  const moving = cam.from && cam.t < 1;
  if (knob('live') || forceLive || !current || !cam.base || moving) {
    if (current) current.splat.visible = !knob('nosplat');
    renderer.render(scene, camera);
    return;
  }
  // After a new set-up: a few live frames while the splat sort for this
  // camera position settles, then the painting is captured a tile per frame
  // (still showing live frames) until the texture is complete.
  const still = stillFigures(), key = figuresKey(still);
  if (backdrop.shot !== cam.base || backdrop.key !== key) {
    // Only the figures changed: the splat sort is already settled.
    const settled = backdrop.shot === cam.base;
    backdrop.invalidate();
    backdrop.shot = cam.base;
    backdrop.key = key;
    backdrop.baked = still;
    backdrop.warm = settled ? 1 : params.has('warm') ? Number(params.get('warm')) : 16;
  }
  if (!backdrop.ready) {
    current.splat.visible = true;
    if (backdrop.warm > 0) backdrop.warm--;
    else {
      if (!backdrop.tiles) {
        const spread = frameSpread(), h = backdropHeight(spread);
        backdrop.begin(h, spread, (SPLAT_CAP * (h / spread) * fullZoom()) / renderer.getDrawingBufferSize(new THREE.Vector2()).y);
      }
      backdrop.step(scene, new Set([spark, current.splat, ...backdrop.baked.map((f) => f.holder)]), camera);
    }
    renderer.render(scene, camera);
    return;
  }
  // A view narrower than the texture serves sharply (a big desktop screen,
  // zoomed in) is drawn live instead, never softer.
  if (backdrop.texels(camera) < MIN_TEXELS) {
    current.splat.visible = true;
    renderer.render(scene, camera);
    return;
  }
  drawCached();
}
// The cached painting, then everything else. Figures baked into the painting
// still write depth, so the cat goes behind them, but draw no colour.
function drawCached() {
  current.splat.visible = false;
  for (const f of backdrop.baked) { f.mat.colorWrite = false; if (f.shadow) f.shadow.visible = false; }
  backdrop.render(scene, camera, [spark], biasKnob);
  for (const f of backdrop.baked) { f.mat.colorWrite = true; if (f.shadow) f.shadow.visible = true; }
}
window.__renderOnce = draw;
renderer.setAnimationLoop((now) => {
  if (phone && !knob('uncapped') && now - lastFrame < 1000 / 61) return;
  lastFrame = now;
  const dt = Math.min(clock.getDelta(), 1 / 20);
  // Held upright, a phone shows the turn-me-sideways card and the game waits.
  if (phone && innerHeight > innerWidth) return;
  const t0 = performance.now();
  if (game.started) for (let i = 0; i < (testMode ? window.__speed ?? 1 : 1); i++) update(dt);
  draw();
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
function chapters() {
  $('chapters').innerHTML = ACTS.map((a, i) => `<button data-i="${i}">${a.chapter}<small>${a.title}</small></button>`).join('');
  $('chapters').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => begin(Number(b.dataset.i))));
}
async function begin(index) {
  $('title').classList.remove('show');
  $('ending').classList.remove('show');
  game.started = true;
  clock.getDelta();
  await audio.unlock();
  playAct(index);
}
$('start').addEventListener('click', () => begin(0));
$('again').addEventListener('click', () => begin(0));
chapters();
// Warm the first scene while the title is up, then the rest in turn.
const first = clamp(Number(params.get('act') || 1) - 1, 0, ACTS.length - 1);
// The title sits over the first painting.
try { await setupAct(ACTS[first]); } catch (e) { console.warn('场景没有载入', e); }
$('loading').classList.add('done');
$('title').classList.add('show');

if (testMode) {
  game.started = true;
  $('title').classList.remove('show');
  playAct(first);
}

window.__game = {
  game, body, figures, camera, D, loaded, glows,
  get current() { return current; },
  pickAt,
  goToBeat,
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
  keys,
  get memory() { return memory; },
  get blizzard() { return blizzard; },
  cam,
  phone,
  backdrop,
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
  catSnow,
  get busy() { return game.busy; }
};
window.__ready = true;
