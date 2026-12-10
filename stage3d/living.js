// The painting breathes: plants sway, cloth ripples, clouds drift, sunlit
// patches waver, and dust floats in the sunbeams. The cached painting itself
// is moved by the backdrop's shader (LIVING_GLSL, included by backdrop.js), so
// the splats are still drawn only once per set-up. Regions are authored per
// scene in world space (story.js SCENES[id].living) and projected into the
// shot's frame whenever the painting is captured, so they hold for every
// camera set-up and every screen. A mask per shot (assets/living) says what
// may move at all; a shot without one stays still. ?still turns it all off.
import * as THREE from 'three';

// In the shader each region is an ellipse in the shot's own frame: p is in
// frame heights from the frame's centre, y up, so the regions stay put
// whatever the spread. The mask (R sky, G plants and cloth, B sunlight,
// A anything near) keeps window bars, furniture and walls still, and the
// hold maps keep standees painted into the capture still, with a margin
// round their outlines. Displacement comes from a small tiling noise texture
// (Catlike Coding, "Texture Distortion"), never a bare sine, and one wind
// blows over the whole frame, so a gust is seen moving from plant to plant.
const LIVING_MAX = 12;
// The backdrop's uniforms for it, at rest.
export function livingUniforms() {
  return {
    lvCount: { value: 0 },
    lvA: { value: Array.from({ length: LIVING_MAX }, () => new THREE.Vector4()) },
    lvB: { value: Array.from({ length: LIVING_MAX }, () => new THREE.Vector4()) },
    lvC: { value: Array.from({ length: LIVING_MAX }, () => new THREE.Vector4()) },
    lvNoise: { value: null },
    lvMask: { value: null },
    lvTime: { value: 0 },
    lvLevel: { value: 0 },
    lvSpread: { value: 1 },
    lvWind: { value: new THREE.Vector3(0, 0, 1) },
    lvWindDir: { value: new THREE.Vector2(-1, 0) },
    lvGust: { value: new THREE.Vector3(0, 1, 0) },
    lvSun: { value: 0 },
    lvHold0: { value: null },
    lvHold1: { value: null },
    lvHoldMix: { value: 0 },
    lvHolding: { value: 0 }
  };
}
// living(uv) replaces the backdrop's texture2D(map, uv, bias): it reads the
// backdrop's own map and bias.
export const LIVING_GLSL = `
  uniform sampler2D lvNoise; uniform sampler2D lvMask; uniform sampler2D lvHold0; uniform sampler2D lvHold1;
  uniform float lvTime; uniform float lvLevel; uniform float lvSpread; uniform float lvSun; uniform float lvHoldMix; uniform float lvHolding;
  uniform vec3 lvWind; uniform vec2 lvWindDir; uniform vec3 lvGust;
  uniform int lvCount; uniform vec4 lvA[${LIVING_MAX}]; uniform vec4 lvB[${LIVING_MAX}]; uniform vec4 lvC[${LIVING_MAX}];
  const vec2 LV_FRAME = vec2(16.0 / 9.0, 1.0);
  vec2 lvFlow(vec2 q) { return textureLod(lvNoise, q, 0.0).rg * 2.0 - 1.0; }
  vec4 living(vec2 uv) {
    if (lvCount == 0 || lvLevel <= 0.0) return texture2D(map, uv, bias);
    // Explicit gradients, taken before any branch: the mip level of the
    // painting where it is, not of a displacement's jump or a region's edge.
    vec2 gx = dFdx(uv) * exp2(bias), gy = dFdy(uv) * exp2(bias);
    vec2 f = (uv - 0.5) * lvSpread, p = f * LV_FRAME;
    // The mask's A: nothing within reach of this pixel moves.
    vec4 mk = textureLod(lvMask, f + 0.5, 0.0);
    if (mk.a < 0.004) return textureGrad(map, uv, gx, gy);
    float level = lvLevel;
    if (lvHolding > 0.0) level *= 1.0 - mix(textureLod(lvHold0, f + 0.5, 0.0).r, textureLod(lvHold1, f + 0.5, 0.0).r, lvHoldMix);
    // The wind: s runs downwind across the frame. Gusts roll along it, and now
    // and then a stronger one (lvGust: where its front is, how wide, how strong).
    float s = dot(p, lvWindDir), front = (s - lvGust.x) / lvGust.y;
    float boost = 1.0 + lvGust.z * exp(-front * front);
    vec2 gq = vec2(s * 0.22 - lvTime * 0.075, 0.31 + lvTime * 0.011);
    vec2 off = vec2(0.0), offA = vec2(0.0), offB = vec2(0.0);
    float lit = 0.0, drift = 0.0, a = 0.0, b = 0.0;
    for (int i = 0; i < ${LIVING_MAX}; i++) {
      if (i >= lvCount) break;
      // A: centre, 1/radii. B: anchor, unit axis (hanging or drifting). C: kind, amplitude, speed, reach.
      vec4 A = lvA[i];
      vec2 e = (p - A.xy) * A.zw;
      float r2 = dot(e, e);
      if (r2 >= 1.0) continue;
      vec4 B = lvB[i], C = lvC[i];
      float w = (1.0 - r2) * (1.0 - r2) * level, t = lvTime * C.z, seed = float(i) * 0.137;
      if (C.x < 1.5) {
        // Sway (0) and flutter (1): held at the anchor, freer towards the far
        // end, where the gust arrives a little late.
        w *= mk.g * C.y * lvWind.z * boost;
        float lever = clamp(dot(p - B.xy, B.zw) / C.w, 0.0, 1.0);
        vec2 q = gq + vec2(lever * 0.05, 0.0);
        float gust = smoothstep(0.2, 0.9, textureLod(lvNoise, q, 0.0).b);
        if (C.x < 0.5) {
          // Pushed downwind by the gust and let go, rocking a little across it,
          // leaves trembling on their own, and a storm leaning everything one way.
          float across = textureLod(lvNoise, q + vec2(0.5, 0.37), 0.0).a - 0.5;
          vec2 leaf = lvFlow(p * 2.1 + vec2(t * 0.11, seed - t * 0.08));
          off += (lvWindDir * ((gust - 0.3) * 1.3) + vec2(-B.w, B.z) * (across * 0.8) + leaf * 0.3 + lvWind.xy) * (w * lever);
        } else {
          // Ripples running down the cloth from the rod, fuller in a gust.
          vec2 ripple = lvFlow(p * 1.5 - B.zw * (t * 0.09) + seed) * (0.55 + 0.9 * gust);
          off += (ripple + lvWindDir * (gust * 0.4)) * (w * (0.2 + 0.8 * lever));
        }
      } else if (C.x < 2.5) {
        // Drift: two copies sliding along the axis half a cycle apart, each
        // faded out as it starts over, with a slow churn so clouds change shape.
        // Speed scales the slide; the cycle is shared.
        w *= mk.r * C.y;
        if (w <= 0.0) continue;
        if (drift == 0.0) {
          // One phase field for every drift region, so their copies start over together.
          a = fract(lvTime * 0.0625 + textureLod(lvNoise, p * 0.35, 0.0).a);
          b = fract(a + 0.5);
          drift = 1.0;
        }
        vec2 churn = lvFlow(p * 1.7 + vec2(t * 0.013, seed)) * 0.25;
        offA += (B.zw * ((a - 0.5) * C.z) + churn) * w;
        offB += (B.zw * ((b - 0.5) * C.z) + churn) * w;
      } else {
        // Shimmer: the edges of a sunlit patch waver as the leaves that cast it
        // move, more in a gust, and the patch brightens or darkens there by
        // C.y stops. Only in sun.
        float gust = textureLod(lvNoise, gq, 0.0).b;
        vec2 move = lvFlow(p * 1.3 + vec2(t * 0.05, seed - t * 0.03)) * (C.w / LV_FRAME) * ((0.6 + 0.8 * gust) * boost);
        lit += (textureLod(lvMask, f + 0.5 + move, 0.0).b - mk.b) * C.y * w * lvSun;
      }
    }
    vec2 toUv = 1.0 / (LV_FRAME * lvSpread);
    vec4 c;
    if (drift > 0.0) {
      c = mix(textureGrad(map, uv + (off + offB) * toUv, gx, gy), textureGrad(map, uv + (off + offA) * toUv, gx, gy), 1.0 - abs(1.0 - 2.0 * a));
    } else c = textureGrad(map, uv + off * toUv, gx, gy);
    c.rgb *= exp2(lit);
    return c;
  }`;

const KIND = { sway: 0, flutter: 1, drift: 2, shimmer: 3 };
// Amplitudes are in pixels of the 1280x720 frame the paintings were posed at.
const FRAME_PX = 720;
// Hours with sun in them: sunlit patches waver and dust shows in the beams.
const SUNNY = new Set(['morning', 'winter', 'spring', 'day', 'evening', 'sunset', 'dream']);
// How hard the wind blows at each hour, on top of the storm's own gusts; the
// night is calmer than the day.
const WIND = { blizzard: 1.6 };
const CALM = { night: 0.55 };
// Now and then a stronger gust crosses the frame, in frame heights: how wide,
// how fast, how much stronger, and how long between two (seconds).
const GUST = { width: 0.32, speed: 0.7, strength: 0.6, every: [8, 15] };
// Standees painted in: the hold map's size, what stays still round their
// outlines (fully within `still` texels of it, fading out by `reach`), and
// how fast holds come and go when one is painted in or out (seconds).
const HOLD = { size: [320, 180], still: 1.5, reach: 4.5, release: 0.5 };
const smooth = (x) => x * x * (3 - 2 * x);

// A tiling gradient noise, four independent channels, made once.
function noiseTexture(n = 64) {
  let s = 0x9e3779b9;
  const rand = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const data = new Uint8Array(n * n * 4);
  for (let c = 0; c < 4; c++) {
    const octave = (period) => {
      const g = Array.from({ length: period * period }, () => { const a = rand() * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; });
      const dot = (ix, iy, fx, fy) => { const v = g[(iy % period) * period + (ix % period)]; return v[0] * fx + v[1] * fy; };
      return (x, y) => {
        const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
        const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
        const a = dot(ix, iy, fx, fy) + (dot(ix + 1, iy, fx - 1, fy) - dot(ix, iy, fx, fy)) * u;
        const b = dot(ix, iy + 1, fx, fy - 1) + (dot(ix + 1, iy + 1, fx - 1, fy - 1) - dot(ix, iy + 1, fx, fy - 1)) * u;
        return a + (b - a) * v;
      };
    };
    const lo = octave(4), hi = octave(8), v = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) v[y * n + x] = 0.7 * lo((x / n) * 4, (y / n) * 4) + 0.3 * hi((x / n) * 8, (y / n) * 8);
    // Stretched to the full range, so an amplitude means what it says.
    let min = Infinity, max = -Infinity;
    for (const x of v) { min = Math.min(min, x); max = Math.max(max, x); }
    for (let i = 0; i < n * n; i++) data[i * 4 + c] = Math.round(((v[i] - min) / (max - min)) * 255);
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// A full-screen triangle with its own little shader, for copies and masks.
function pass(fragmentShader, uniforms) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }'
  }));
  mesh.frustumCulled = false;
  return mesh;
}

// Standees painted into the capture must not move with the plants round them.
// Their outlines, seen from the shot, are drawn small and grown by the reach
// of a displacement, soft at the edge; the shader blends two such maps, so a
// standee painted in or out is held or let go gently.
class Holds {
  constructor(renderer, U) {
    this.renderer = renderer;
    this.U = U;
    const [w, h] = HOLD.size, opts = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.outline = new THREE.WebGLRenderTarget(w, h, opts);
    this.maps = [new THREE.WebGLRenderTarget(w, h, opts), new THREE.WebGLRenderTarget(w, h, opts)];
    U.lvHold0.value = this.maps[0].texture;
    U.lvHold1.value = this.maps[1].texture;
    const r = Math.ceil(HOLD.reach);
    this.grow = pass(`
      uniform sampler2D outline; uniform vec2 texel;
      varying vec2 vUv;
      void main() {
        float m = 0.0;
        for (int y = -${r}; y <= ${r}; y++) for (int x = -${r}; x <= ${r}; x++) {
          vec2 o = vec2(float(x), float(y));
          float near = 1.0 - smoothstep(${HOLD.still.toFixed(2)}, ${HOLD.reach.toFixed(2)}, length(o));
          m = max(m, step(0.2, texture2D(outline, vUv + o * texel).a) * near);
        }
        gl_FragColor = vec4(m, 0.0, 0.0, 1.0);
      }`, { outline: { value: this.outline.texture }, texel: { value: new THREE.Vector2(1 / w, 1 / h) } });
    this.cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.01, 4000);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.count = [0, 0];
    this.key = null;
    this.mix = 0;
    this.to = 0;
    this.rate = 0;
  }

  // Hold these figures from now on, easing over `seconds` (0: at once).
  // False if they are held already.
  show(list, shot, seconds) {
    const key = list.map((f) => `${f.id} ${f.pos.toArray().map((v) => v.toFixed(2))}`).sort().join('|');
    if (key === this.key && shot === this.shot) return false;
    this.key = key;
    this.shot = shot;
    // Mid-way through a change, the last one finishes at once.
    this.mix = this.to;
    const slot = this.to === 0 ? 1 : 0;
    this.draw(list, shot, slot);
    this.to = slot;
    this.rate = seconds > 0 ? 1 / seconds : Infinity;
    if (!(seconds > 0)) this.mix = slot;
    this.apply();
    return true;
  }

  draw(list, shot, slot) {
    const R = this.renderer, was = { target: R.getRenderTarget(), auto: R.autoClear, color: R.getClearColor(new THREE.Color()), alpha: R.getClearAlpha() };
    this.count[slot] = list.length;
    R.autoClear = false;
    R.setClearColor(0x000000, 0);
    if (list.length) {
      const C = this.cam;
      C.fov = shot.fov;
      C.position.copy(shot.position);
      C.quaternion.copy(shot.q);
      C.updateProjectionMatrix();
      C.updateMatrixWorld(true);
      R.setRenderTarget(this.outline);
      R.clear(true, false, false);
      for (const f of list) R.render(f.mesh, C);
      R.setRenderTarget(this.maps[slot]);
      R.render(this.grow, this.quadCam);
    } else {
      R.setRenderTarget(this.maps[slot]);
      R.clear(true, false, false);
    }
    R.setRenderTarget(was.target);
    R.setClearColor(was.color, was.alpha);
    R.autoClear = was.auto;
  }

  update(dt) {
    if (this.mix !== this.to) this.mix = this.to > this.mix ? Math.min(this.to, this.mix + dt * this.rate) : Math.max(this.to, this.mix - dt * this.rate);
    this.apply();
  }

  apply() {
    const U = this.U, m = smooth(this.mix);
    U.lvHoldMix.value = m;
    U.lvHolding.value = (m < 1 && this.count[0]) || (m > 0 && this.count[1]) ? 1 : 0;
  }
}

// Dust in the sunbeams: tiny bright specks drifting at random, lit only inside
// a beam, the colour of the sun patch the beam paints on the floor, showing
// against shade and lost against bright light, glinting now and then as they
// turn. Overlays, so the painting never hides them; the beams are kept in open
// air. A beam { from, to, r } runs from a window down to the patch of sun it lights.
const BEAMS = 3;
const MOTE_VERT = `
  attribute vec4 seed; attribute float born;
  uniform float time; uniform float scale; uniform float ref; uniform float level; uniform float mapOn;
  uniform sampler2D map; uniform mat4 shotVP;
  uniform vec3 beamFrom[${BEAMS}]; uniform vec3 beamTo[${BEAMS}]; uniform float beamR[${BEAMS}];
  varying float vA; varying float vSize; varying vec3 vColor;
  vec3 painted(vec3 w, float lod) { vec4 c = shotVP * vec4(w, 1.0); return textureLod(map, c.xy / c.w * 0.5 + 0.5, lod).rgb; }
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float light = 0.0;
    vec3 sun = vec3(1.0, 0.86, 0.66);
    for (int i = 0; i < ${BEAMS}; i++) {
      if (beamR[i] <= 0.0) continue;
      vec3 ab = beamTo[i] - beamFrom[i];
      float h = clamp(dot(position - beamFrom[i], ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
      float r = length(position - beamFrom[i] - ab * h) / beamR[i];
      float l = (1.0 - smoothstep(0.6, 1.2, r)) * smoothstep(0.0, 0.15, h) * (1.0 - smoothstep(0.8, 1.0, h));
      if (l > light) { light = l; if (mapOn > 0.0) sun = painted(beamTo[i], 5.0); }
    }
    // Warmed a little, so a pale patch never gives white, snow-like specks.
    vColor = mix(sun / max(max(sun.r, sun.g), max(sun.b, 0.05)), vec3(1.0, 0.84, 0.6), 0.3);
    float behind = mapOn > 0.0 ? dot(painted(position, 3.0), vec3(0.299, 0.587, 0.114)) : 0.5;
    float shade = mix(0.2, 1.0, smoothstep(0.9, 0.3, behind));
    float glint = pow(max(0.0, sin(time * (0.5 + 0.9 * seed.y) + seed.x * 6.283)), 24.0);
    // Mostly faint; a few at a time catch the light.
    vA = level * light * shade * smoothstep(0.0, 1.2, time - born) * (0.22 + 1.1 * glint) * (0.6 + 0.4 * seed.z);
    // A share of the screen at the beams' distance, a little larger nearer.
    vSize = scale * clamp(ref / -mv.z, 0.6, 1.5) * (0.8 + 0.5 * seed.w) * (1.0 + 0.3 * glint);
    gl_PointSize = vSize;
  }`;
const MOTE_FRAG = `
  varying float vA; varying float vSize; varying vec3 vColor;
  void main() {
    // A crisp speck with a faint glow round it.
    float r = length(gl_PointCoord * 2.0 - 1.0), aa = 2.0 / vSize;
    float a = ((1.0 - smoothstep(0.24 - aa, 0.24 + aa, r)) + 0.2 * exp(-7.0 * r * r)) * vA;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor * a, a);
  }`;
class Motes {
  constructor(scene, map, count = 96) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.born = new Float32Array(count);
    this.time = 0;
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('born', new THREE.BufferAttribute(this.born, 1));
    this.uniforms = {
      time: { value: 0 }, scale: { value: 1 }, ref: { value: 1 }, level: { value: 0 }, mapOn: { value: 0 }, map, shotVP: { value: new THREE.Matrix4() },
      beamFrom: { value: Array.from({ length: BEAMS }, () => new THREE.Vector3()) }, beamTo: { value: Array.from({ length: BEAMS }, () => new THREE.Vector3()) }, beamR: { value: new Array(BEAMS).fill(0) }
    };
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true
    }));
    this.points.renderOrder = 32;
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
    this.beams = [];
  }

  // This shot's beams, in scene units; motes fill each beam and a margin around it.
  set(beams, unit, shot) {
    this.beams = beams.slice(0, BEAMS).map((b) => ({ from: new THREE.Vector3(...b.from), to: new THREE.Vector3(...b.to), r: b.r * unit }));
    this.unit = unit;
    const U = this.uniforms;
    for (let i = 0; i < BEAMS; i++) {
      const b = this.beams[i];
      U.beamFrom.value[i].copy(b ? b.from : new THREE.Vector3());
      U.beamTo.value[i].copy(b ? b.to : new THREE.Vector3());
      U.beamR.value[i] = b ? b.r : 0;
    }
    if (!this.beams.length) return;
    const eye = new THREE.Vector3(...shot.position);
    U.ref.value = this.beams.reduce((d, b) => d + b.from.clone().add(b.to).multiplyScalar(0.5).distanceTo(eye), 0) / this.beams.length;
    this.tan = Math.tan(THREE.MathUtils.degToRad(shot.fov ?? 42.6) / 2);
    for (let i = 0; i < this.count; i++) this.spawn(i);
  }

  spawn(i) {
    const b = this.beams[i % Math.max(1, this.beams.length)];
    if (!b) return;
    const h = Math.random(), a = Math.random() * Math.PI * 2, r = b.r * 1.15 * Math.sqrt(Math.random());
    const axis = b.to.clone().sub(b.from), n = axis.clone().normalize();
    const side = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = side.cross(n).normalize(), v = n.clone().cross(u);
    const p = b.from.clone().addScaledVector(axis, h).addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.fill(0, i * 3, i * 3 + 3);
    // Fades in where it appears.
    this.born[i] = this.time;
    this.points.geometry.attributes.born.needsUpdate = true;
  }

  update(dt, time, camera, renderer, level) {
    const U = this.uniforms, on = level > 0.002 && this.beams.length > 0;
    this.time = time;
    U.time.value = time;
    U.level.value = level;
    this.points.visible = on;
    if (!on) return;
    // About 6 points of a 390-point-tall phone screen at the beams' distance
    // (the speck itself is a quarter of that), zoomed with the camera.
    U.scale.value = 0.016 * renderer.getDrawingBufferSize(new THREE.Vector2()).y * this.tan / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    // Brownian drift: a random push each frame, air drag, and a faint lift
    // from the warm air in the sun.
    const P = this.pos, Vl = this.vel, u = this.unit, kick = 0.08 * u * Math.sqrt(Math.max(dt, 1e-4)), drag = Math.exp(-dt * 0.8);
    const d = new THREE.Vector3(), ab = new THREE.Vector3();
    for (let i = 0; i < this.count; i++) {
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        Vl[j] = Vl[j] * drag + (Math.random() - 0.5) * kick + (k === 1 ? 0.003 * u * dt : 0);
        P[j] += Vl[j] * dt;
      }
      const b = this.beams[i % this.beams.length];
      ab.subVectors(b.to, b.from);
      d.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(b.from);
      const h = d.dot(ab) / ab.lengthSq();
      if (h < -0.05 || h > 1.05 || d.addScaledVector(ab, -h).length() > b.r * 1.4) this.spawn(i);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

export class Living {
  constructor(scene, backdrop, renderer) {
    this.backdrop = backdrop;
    this.renderer = renderer;
    this.U = backdrop.material.uniforms;
    this.U.lvNoise.value = noiseTexture();
    this.masks = {};
    this.motes = new Motes(scene, this.U.map);
    this.holds = new Holds(renderer, this.U);
    this.spec = null;
    this.time = 0;
    this.level = 0;
    this.sun = 0;
    this.sunTo = 0;
    this.windBase = 0;
    this.calm = 1;
    this.windDir = new THREE.Vector2(-1, 0);
    this.gust = { at: null, next: 4 + Math.random() * 3, range: 1 };
    this.regions = [];
    this.free = new Map();
  }

  // A scene's regions, masks and beams; the last scene's dust goes at once.
  setScene(id, S) {
    this.id = id;
    this.S = S;
    this.spec = S.living || null;
    this.shotName = null;
    this.shot = null;
    this.free.clear();
    this.motes.set([], S.unit ?? 1);
  }

  // Masks load once per shot; the regions wait for theirs.
  setShot(name) {
    this.shotName = name;
    this.shot = null;
    this.motes.set((this.spec?.beams || []).filter((b) => !b.shots || b.shots.includes(name)), this.S.unit ?? 1, this.S.shots[name]);
    const key = `${this.id}-${name}`;
    if (!this.spec?.masks?.includes(name) || this.masks[key]) return;
    this.masks[key] = 'loading';
    new THREE.TextureLoader().load(`assets/living/${key}.png`, (tex) => {
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      this.masks[key] = tex;
      this.shot = null;
    }, undefined, () => { this.masks[key] = null; });
  }

  // Sunlit patches and dust need sun; a storm brings wind, the night calm.
  setGrade(name) {
    this.sunTo = SUNNY.has(name) ? 1 : 0;
    this.windBase = WIND[name] ?? 0;
    this.calm = CALM[name] ?? 1;
  }

  // The standees laid over the painting with front layers cut from it.
  standees() { return [...this.backdrop.layers.keys()]; }

  // Which standees have layers, as one value to notice a change by.
  layersKey() { return this.standees().map((f) => f.id).join(' '); }

  // Each frame: time, the fade in after a capture, the wind and its gusts,
  // and the plants in front of a character kept still while it is behind them.
  update(dt, camera, gust = 0, cat = null, figures = null) {
    const B = this.backdrop, U = this.U;
    this.time += dt;
    this.sun += (this.sunTo - this.sun) * (1 - Math.exp(-dt * 1.5));
    const mask = this.masks[`${this.id}-${this.shotName}`];
    if (B.ready && B.shot && mask?.isTexture && (this.shot !== B.shot || this.spread !== B.spread || this.mask !== mask || this.key !== this.layersKey())) this.project(B.shot, B.spread, mask);
    // Live frames (a capture, a camera move) show the painting at rest; the
    // motion comes back softly once the cached painting is up again.
    const on = B.ready && this.shot === B.shot && U.lvCount.value > 0;
    this.level = on ? Math.min(1, this.level + dt / 0.6) : 0;
    U.lvLevel.value = smooth(this.level);
    U.lvTime.value = this.time;
    this.holds.update(dt);
    const w = this.windBase + gust;
    // Leaning downwind by a fraction of each region's own sway, and swaying wider.
    U.lvWind.value.set(this.windDir.x * 0.2 * w, this.windDir.y * 0.2 * w, (1 + 0.35 * w) * this.calm);
    U.lvWindDir.value.copy(this.windDir);
    this.gusts(dt, w);
    U.lvSun.value = this.sun;
    if (on) this.shelter(dt, cat, figures);
    this.motes.uniforms.mapOn.value = on ? 1 : 0;
    this.motes.update(dt, this.time, camera, this.renderer, this.sun);
  }

  // A stronger gust now and then, its front crossing the frame downwind. A
  // storm has gusts of its own.
  gusts(dt, storm) {
    const G = this.gust, edge = G.range + 2 * GUST.width;
    if (G.at === null && this.time >= G.next) G.at = -edge;
    else if (G.at !== null && (G.at += dt * GUST.speed) > edge) {
      G.at = null;
      G.next = this.time + GUST.every[0] + Math.random() * (GUST.every[1] - GUST.every[0]);
    }
    const strength = G.at === null || storm > 0 ? 0 : GUST.strength * this.calm * this.calm;
    this.U.lvGust.value.set(G.at ?? 0, GUST.width, strength);
  }

  // Characters drawn live (the cat, a rider, a figure on its way) are hidden
  // by the scene's fixed collision mesh, not by the painted plants: a plant in
  // front of one rests while it is behind, so the two outlines agree.
  shelter(dt, cat, figures) {
    const baked = new Set(this.standees()), boxes = [];
    const box = new THREE.Box3(), corner = new THREE.Vector3();
    const add = (o, ground = -Infinity) => {
      box.setFromObject(o);
      if (box.isEmpty()) return;
      // Nothing of a standee is drawn below the ground it stands on.
      box.min.y = Math.max(box.min.y, Math.min(ground, box.max.y));
      const lo = new THREE.Vector2(Infinity, Infinity), hi = new THREE.Vector2(-Infinity, -Infinity);
      for (let c = 0; c < 8; c++) {
        const v = this.local(corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z));
        if (v.z > -0.01) return;
        const q = this.frame(v);
        lo.min(q);
        hi.max(q);
      }
      boxes.push({ lo, hi, depth: -this.local(box.getCenter(corner)).z });
    };
    if (cat?.visible) add(cat);
    for (const f of figures?.all.values() ?? []) if (f.holder.visible && !baked.has(f)) add(f.mesh, f.pos.y);
    // Coming to rest a little before the character reaches the plant.
    const margin = 0.06, k = 1 - Math.exp(-dt / 0.15);
    for (const r of this.regions) {
      if (r.kind !== KIND.sway && r.kind !== KIND.flutter) continue;
      // The character's box, grown by the margin, against the region's ellipse.
      const behind = boxes.some((b) => {
        if (b.depth <= r.depth) return false;
        const dx = (THREE.MathUtils.clamp(r.at.x, b.lo.x - margin, b.hi.x + margin) - r.at.x) / r.radii.x;
        const dy = (THREE.MathUtils.clamp(r.at.y, b.lo.y - margin, b.hi.y + margin) - r.at.y) / r.radii.y;
        return dx * dx + dy * dy < 1;
      });
      const free = this.free.get(r.spec) ?? 1, to = behind ? 0 : 1, now = free + (to - free) * k;
      this.free.set(r.spec, Math.abs(now - to) < 1e-3 ? to : now);
      this.U.lvC.value[r.slot].y = r.amp * this.free.get(r.spec);
    }
  }

  // World to the shot's camera, and to its frame: p = tangent / (2 tan(fov/2)),
  // in frame heights from the centre, y up.
  local(v) { return v.clone().sub(this.shot.position).applyQuaternion(this.inv); }
  frame(v) { return new THREE.Vector2((v.x / -v.z) * this.k, (v.y / -v.z) * this.k); }

  // World regions into the shot's frame. Sway and flutter reach from the
  // anchor to the far edge of their ellipse.
  project(shot, spread, mask) {
    const B = this.backdrop, U = this.U;
    this.shot = shot;
    this.inv = shot.q.clone().invert();
    this.k = 1 / (2 * Math.tan(THREE.MathUtils.degToRad(shot.fov) / 2));
    const local = (a) => this.local(new THREE.Vector3(...a)), frame = (v) => this.frame(v);
    const halfW = (8 / 9) * spread, halfH = 0.5 * spread;
    this.regions = [];
    let n = 0;
    for (const r of this.spec.regions || []) {
      if (n >= LIVING_MAX) break;
      if (r.shots && !r.shots.includes(this.shotName)) continue;
      const c = local(r.at);
      if (c.z > -0.05) continue;
      const pc = frame(c), size = [].concat(r.size), rx = (size[0] / -c.z) * this.k, ry = ((size[1] ?? size[0]) / -c.z) * this.k;
      if (Math.abs(pc.x) > halfW + rx || Math.abs(pc.y) > halfH + ry) continue;
      const kind = KIND[r.kind];
      let anchor = pc.clone(), axis = new THREE.Vector2(0, -1), reach = ry;
      if (r.anchor) {
        anchor = frame(local(r.anchor));
        axis = pc.clone().sub(anchor);
        const len = axis.length();
        axis.normalize();
        reach = len + 1 / Math.hypot(axis.x / rx, axis.y / ry);
      }
      if (r.dir) {
        const ahead = frame(local(r.at.map((v, i) => v + r.dir[i])));
        axis = ahead.sub(pc).normalize();
      }
      const amp = (r.amp ?? 3) / FRAME_PX;
      U.lvA.value[n].set(pc.x, pc.y, 1 / rx, 1 / ry);
      U.lvB.value[n].set(anchor.x, anchor.y, axis.x, axis.y);
      // Shimmer: C.y is stops of light, C.w how far the patch edges wander.
      if (kind === KIND.shimmer) U.lvC.value[n].set(kind, r.stops ?? 0.7, r.speed ?? 1, (r.amp ?? 4) / FRAME_PX);
      else U.lvC.value[n].set(kind, amp * (this.free.get(r) ?? 1), r.speed ?? 1, Math.max(reach, 1e-3));
      this.regions.push({ spec: r, slot: n, kind, amp, depth: -c.z, at: pc, radii: new THREE.Vector2(rx, ry) });
      n++;
    }
    // The wind as seen from this shot, a few units in front of it.
    const ahead = new THREE.Vector3(0, 0, -5).applyQuaternion(shot.q).add(shot.position).toArray(), wd = this.spec.wind ?? [-1, 0];
    this.windDir.copy(frame(local([ahead[0] + wd[0], ahead[1], ahead[2] + wd[1]])).sub(frame(local(ahead)))).normalize();
    this.gust.range = halfW * Math.abs(this.windDir.x) + halfH * Math.abs(this.windDir.y);
    // Standees painted into this capture hold still; a new shot starts held.
    this.holds.show(this.standees(), shot, this.level > 0 ? HOLD.release : 0);
    // The dust reads the painting behind it from the capture.
    const tb = Math.tan(THREE.MathUtils.degToRad(shot.fov) / 2) * spread, cap = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(tb)), B.rt.width / B.rt.height, 0.01, 4000);
    cap.position.copy(shot.position);
    cap.quaternion.copy(shot.q);
    cap.updateMatrixWorld(true);
    this.motes.uniforms.shotVP.value.multiplyMatrices(cap.projectionMatrix, cap.matrixWorldInverse);
    U.lvCount.value = n;
    U.lvSpread.value = spread;
    U.lvMask.value = mask;
    this.spread = spread;
    this.mask = mask;
    this.key = this.layersKey();
  }
}
