// The blizzard on the road to Beijing. Snow falls everywhere; snow clumps drop
// where a shadow grows on the ground; gusts blow back down the road and the
// cat waits them out behind a rock. Nothing stops the cat for good: a clump or
// a gust only covers it in snow, makes it shiver and slows it down.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (x) => x * x * (3 - 2 * x);
const deg = THREE.MathUtils.degToRad;
const V2 = new THREE.Vector2();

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

// One small tiling texture of smooth value noise with four sizes in its four
// channels, shared by every shader here: on a phone a texture fetch is far
// cheaper than hashing noise in the shader, pixel by pixel.
let noiseTex = null;
function noiseTexture() {
  if (noiseTex) return noiseTex;
  const N = 128, data = new Uint8Array(N * N * 4);
  [8, 16, 32, 64].forEach((cells, ch) => {
    const grid = Array.from({ length: cells * cells }, Math.random);
    const at = (i, j) => grid[(j % cells) * cells + (i % cells)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = (x / N) * cells, fy = (y / N) * cells, i = Math.floor(fx), j = Math.floor(fy), u = smooth(fx - i), v = smooth(fy - j);
      const a = at(i, j) + (at(i + 1, j) - at(i, j)) * u, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u;
      data[(y * N + x) * 4 + ch] = Math.round(255 * (a + (b - a) * v));
    }
  });
  noiseTex = new THREE.DataTexture(data, N, N);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  // Blown up across the screen (the sky, the gusts), so filtered, not nearest.
  noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true;
  noiseTex.needsUpdate = true;
  return noiseTex;
}
// noise4(p): smooth noise in 0..1 with cells 1, 1/2, 1/4 and 1/8 of a unit of p in x, y, z, w.
const NOISE = `
  uniform sampler2D noiseTex;
  vec4 noise4(vec2 p) { return texture2D(noiseTex, p * 0.125); }`;

// Light and marks on the ground are drawn at the far plane. In the overlay
// pass only solid things have depth, so the cat and the standees always stay
// in front of them, paws included.
const GROUND_VS = `
  varying vec2 vXY;
  void main() {
    vXY = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position.z = gl_Position.w * 0.99999;
  }`;
// dst * 2 * src: from black to twice as bright, per channel, so light can lift
// the painting and turn it warmer in one pass while keeping its texture.
const LIGHT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor };
// A patch of light on the ground (unit disc, scaled and placed by the caller).
// It lifts what lies there (up to 2x) and adds a little warmth of its own:
// snow under the night is blue, and no factor alone turns blue warm. shape:
// GLSL that sets k (0..1) from vXY and level.
function lightPatch(shape, tint, warm, order) {
  const uniforms = { tint: { value: new THREE.Color(...tint) }, warm: { value: new THREE.Color(...warm) }, level: { value: 0 } };
  const head = 'uniform vec3 tint, warm; uniform float level; varying vec2 vXY;';
  const geo = new THREE.CircleGeometry(1, 48);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, vertexShader: GROUND_VS,
    fragmentShader: `${head} void main() { float k = 0.0; ${shape} gl_FragColor = vec4(mix(vec3(1.0), tint, k) * 0.5, 1.0); }`,
    ...LIGHT
  }));
  const glow = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, vertexShader: GROUND_VS,
    fragmentShader: `${head} void main() { float k = 0.0; ${shape} gl_FragColor = vec4(warm * k, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  mesh.add(glow);
  mesh.rotation.x = -Math.PI / 2;
  mesh.frustumCulled = glow.frustumCulled = false;
  mesh.renderOrder = order;
  glow.renderOrder = order + 0.05;
  return mesh;
}

// Flakes in a box over the scene, falling and drifting with the wind. The
// motion is all in the vertex shader (the box wraps around), so a layer costs
// one draw and no per-frame uploads. Each flake is a quad stretched along its
// screen motion (streaks in a gust) and widened by depth of field: big, soft
// and faint near the lens, crisp at the cat, a fine dust far away.
const SNOW_VS = `
  attribute vec4 seed;
  attribute vec4 trait;
  uniform vec3 boxMin, boxSize, drift, vel, pool, cold, warm;
  uniform vec2 viewport;
  uniform float time, size, density, flutter, focus, nearBlur, farBlur, streak, opacity, poolR, poolI, travel;
  varying vec2 vLocal;
  varying float vCore, vSoft, vAlpha;
  varying vec3 vColor;
  // Each flake tumbles on its own small loop.
  vec3 swirl(float t) {
    float ph = trait.z * 6.2832, f = 0.8 + trait.z;
    return flutter * vec3(sin(t * 1.3 * f + ph), 0.35 * sin(t * 2.1 * f + ph * 2.3), cos(t * 0.9 * f + ph * 1.7));
  }
  void main() {
    // Carried along by the wind, some flakes rise and some sink.
    float lift = (trait.z - 0.5) * 0.35;
    vec3 base = seed.xyz * boxSize + drift * trait.x + vec3(0.0, lift * travel, 0.0);
    vec3 p = boxMin + mod(base + swirl(time), boxSize);
    vec3 q = (p - boxMin) / boxSize;
    vec3 e3 = min(q, 1.0 - q);
    float edge = smoothstep(0.0, 0.07, min(e3.x, min(e3.y, e3.z)));
    vec4 c0 = projectionMatrix * viewMatrix * vec4(p, 1.0);
    if (seed.w > density || c0.w < 0.2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // Where the flake was a moment ago, eddies included. Each flake has its
    // own exposure, so a gust is not a field of equal dashes.
    float jit = fract(trait.z * 7.31);
    vec3 v = (vel * trait.x + vec3(0.0, lift * length(vel.xz), 0.0)) * (0.4 + 1.2 * jit);
    vec4 c1 = projectionMatrix * viewMatrix * vec4(p - v * streak + swirl(time - streak) - swirl(time), 1.0);
    vec2 s0 = c0.xy / c0.w * 0.5 * viewport;
    vec2 s1 = c1.w > 0.1 ? c1.xy / c1.w * 0.5 * viewport : s0;
    float d = c0.w;
    float r0 = size * trait.y * projectionMatrix[1][1] * 0.5 * viewport.y / d;
    float coc = viewport.y * (nearBlur * max(focus / d - 1.0, 0.0) + farBlur * max(1.0 - focus / d, 0.0));
    float R = max(sqrt(r0 * r0 + coc * coc), 0.75);
    // ...and a slightly different line, a few degrees either way.
    float tilt = (fract(trait.z * 13.7) - 0.5) * 0.28;
    vec2 sv = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * (s0 - s1);
    // Stretched only by the motion beyond its own size: a slow flake stays round.
    // A streak is thinner than the flake: the eye reads a line of driven
    // snow, not a dash.
    float L = max(0.0, 0.5 * length(sv) - R);
    float W = R * mix(1.0, 0.6, smoothstep(0.5, 3.0, L / R));
    vec2 dir = length(sv) > 0.01 ? normalize(sv) : vec2(1.0, 0.0);
    vec2 off = dir * position.x * (L + W) + vec2(-dir.y, dir.x) * position.y * W;
    vLocal = vec2(position.x * (L + W) / W, position.y);
    vCore = L / W;
    vSoft = clamp(coc / R * 1.4, 0.0, 1.0);
    // Light spread over a bigger disc or a streak is fainter per pixel. Flakes
    // near the density cut fade, so a gust thickens the snow without popping.
    float spread = min(1.0, max(r0 * r0, 0.6) / (R * R));
    vAlpha = opacity * trait.w * edge * mix(spread, 1.0, 0.18) * R / (R + 1.3 * L) * (1.0 - smoothstep(density - 0.08, density, seed.w));
    vec3 dp = p - pool;
    vColor = cold + warm * poolI * exp(-dot(dp, dp) / (poolR * poolR));
    gl_Position = vec4(((s0 + s1) * 0.5 + off) / (0.5 * viewport) * c0.w, c0.z, c0.w);
  }`;
const SNOW_FS = `
  varying vec2 vLocal;
  varying float vCore, vSoft, vAlpha;
  varying vec3 vColor;
  void main() {
    float r = length(vec2(max(abs(vLocal.x) - vCore, 0.0), vLocal.y));
    // A real streak fades in from its tail; a flake barely moving stays a dot.
    float along = clamp((vLocal.x + vCore) / (2.0 * vCore + 0.001), 0.0, 1.0);
    float tail = mix(1.0, 0.15 + 0.85 * along * along, smoothstep(0.8, 2.5, vCore));
    float a = mix(1.0 - smoothstep(0.4, 1.0, r), exp(-3.2 * r * r) * (1.0 - smoothstep(0.8, 1.0, r)), vSoft) * vAlpha * tail;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor, a);
  }`;

export class Snowfall {
  // spec: { box: [[min], [max]], count, size (flake radius), fall, wind (share
  // of the wind), opacity, flutter, color, order }
  constructor(scene, spec, unit = 1) {
    const box = new THREE.Box3(V(...spec.box[0]), V(...spec.box[1]));
    const n = spec.count;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(n * 4), trait = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
      // Speed, size, flutter phase, brightness: bigger flakes fall a little faster.
      const s = 0.55 + 1.3 * Math.random() ** 2;
      trait.set([rand(0.65, 1.35) * (0.85 + 0.15 * s), s, Math.random(), rand(0.6, 1)], i * 4);
    }
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    geo.setAttribute('trait', new THREE.InstancedBufferAttribute(trait, 4));
    geo.instanceCount = n;
    this.uniforms = {
      boxMin: { value: box.min }, boxSize: { value: box.getSize(V()) },
      drift: { value: V() }, vel: { value: V() }, pool: { value: V(0, -1e3, 0) },
      cold: { value: new THREE.Color(...(spec.color || [0.9, 0.93, 1])) }, warm: { value: new THREE.Color(0xffc98a) },
      viewport: { value: new THREE.Vector2(1, 1) },
      time: { value: 0 }, size: { value: spec.size * unit }, density: { value: 1 }, flutter: { value: (spec.flutter ?? 0.12) * unit },
      focus: { value: 8 * unit }, nearBlur: { value: 0.012 }, farBlur: { value: 0.0006 }, streak: { value: 0.045 },
      opacity: { value: spec.opacity ?? 0.9 }, poolR: { value: 1.6 * unit }, poolI: { value: 0 }, travel: { value: 0 }
    };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SNOW_VS, fragmentShader: SNOW_FS, transparent: true, depthWrite: false }));
    this.mesh.renderOrder = spec.order ?? 60;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.spec = spec;
  }

  // wind: world velocity of the air (units/s), fall: units/s down, density 0..1.
  // streak: seconds of motion each flake is smeared over (longer in a gust).
  update(dt, time, { wind, fall, density, focus, streak, pool, poolI, renderer }) {
    const U = this.uniforms, k = this.spec.wind ?? 1, f = (this.spec.fall ?? 1) * fall;
    U.streak.value = streak;
    U.vel.value.set(wind.x * k, -f, wind.z * k);
    U.drift.value.addScaledVector(U.vel.value, dt);
    U.travel.value += Math.hypot(U.vel.value.x, U.vel.value.z) * dt;
    U.time.value = time;
    U.density.value = density;
    U.focus.value = focus;
    if (pool) U.pool.value.copy(pool);
    U.poolI.value = poolI ?? 0;
    renderer.getDrawingBufferSize(U.viewport.value);
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// Night over the storm. The painting is a summer sunset, so the night is laid
// over the finished picture in a few cheap passes, never by drawing the
// splats again:
// - snow lies on the scene's own surfaces (its collision mesh), so it sits
//   under everything else and the night, over the cached painting and the
//   live splats alike;
// - the whole view is multiplied toward a blue night, darkest in the sky;
// - a veil of snow-laden air covers the sky (hiding the sunset's clouds and
//   sun), thickens toward the far skyline and, in a gust, drives sheets of
//   snow across the view;
// - light is added back on the road up to the window and in pools around the
//   cat and the torch.
// The sky and the distance follow a skyline measured from the painter's place
// (azimuth, elevation), so they stay put while the camera turns.
// Drawn on a grid over the screen, the direction, the skyline and the height
// above it are worked out per vertex; the pixels only blend.
const SKY_VS = `
  uniform mat3 rot; uniform vec2 tanHalf;
  uniform vec2 skyline[SKYLINE_N];
  varying vec2 vAzEl; varying float vH, vTop;
  // Elevation of the skyline at an azimuth (radians), between measured points.
  float skylineAt(float az) {
    float e = skyline[0].y;
    for (int i = 1; i < SKYLINE_N; i++) if (az > skyline[i - 1].x) e = mix(skyline[i - 1].y, skyline[i].y, clamp((az - skyline[i - 1].x) / (skyline[i].x - skyline[i - 1].x), 0.0, 1.0));
    return e;
  }
  void main() {
    vec3 d = normalize(rot * vec3(position.xy * tanHalf, -1.0));
    vAzEl = vec2(atan(d.x, -d.z), asin(d.y));
    vTop = skylineAt(vAzEl.x);
    vH = vAzEl.y - vTop;
    gl_Position = vec4(position.xy, 0.99999, 1.0);
  }`;
const LAY = `${NOISE}
  // How thick the snow lies here: drifts at a few sizes, fixed to the ground.
  float lay(vec2 p) { return dot(noise4(p * 1.3), vec4(0.5, 0.25, 0.15, 0.1)); }
  // 1 well inside the measured ground (min x, min z, max x, max z), 0 at its edges and past them.
  float inside(vec2 p, vec4 b) { vec2 e = min(p - b.xy, b.zw - p); return smoothstep(0.0, 3.0, min(e.x, e.y)); }`;
// How far the nearest surface is from the eye, one direction per texel (see
// NightLight.see), packed in 24 bits of colour; cleared to white, past everything.
const EYE_RANGE = 200, EYE_MAP = [2048, 1152];
const UNPACK = `float unpack(vec3 e) { return dot(e, vec3(1.0, 1.0 / 255.0, 1.0 / 65025.0)) * ${EYE_RANGE.toFixed(1)}; }`;
// No discard here: on a phone's tile-based GPU a shader that may discard loses
// the early depth test, and this one covers the whole ground, hidden layers
// included.
const COVER_FS = `${LAY}
  ${UNPACK}
  uniform vec3 color, eye; uniform vec4 bounds; uniform vec2 wind, eyeSize; uniform float amount, gust, time, ratio, live;
  uniform sampler2D eyeMap;
  varying vec3 vW, vN; varying vec4 vEye; varying float vNear;
  void main() {
    // Snow lies on what faces up, thicker in some places than in others, and
    // thins out before the edges of the measured ground and close to the lens.
    float keep = smoothstep(0.3, 0.75, normalize(vN).y) * vNear * inside(vW.xz, bounds);
    // Only the surface nearest the eye takes snow. Over the cached painting
    // the occluder's depth sees to that; a live frame has no depth of the
    // scene, so the eye map does, allowing for its texels on ground seen at
    // a slant. Of two texels the farther counts: a blade thinner than a
    // texel must not punch a hole in the snow behind it.
    if (live > 0.5) {
      vec2 uv = vEye.xy / vEye.w * 0.5 + 0.5, h = 0.5 / eyeSize;
      float d = distance(vW, eye), seen = max(unpack(texture2D(eyeMap, uv - h).rgb), unpack(texture2D(eyeMap, uv + h).rgb));
      if (vEye.w > 0.0 && uv == clamp(uv, 0.0, 1.0) && d > seen + 0.015 + 0.002 * d + 1.5 * ratio * fwidth(d)) keep = 0.0;
    }
    float cover = smoothstep(0.25, 0.65, lay(vW.xz) + amount - 0.5);
    // In a gust, snow streams over the ground along the wind, in long wavy ribbons.
    float stream = 0.0;
    if (gust > 0.003) {
      vec2 w = vec2(dot(vW.xz, wind), dot(vW.xz, vec2(-wind.y, wind.x)));
      vec4 n = noise4(vec2(w.x * 0.5 - time * 2.4, w.y * 2.2 + 0.4 * sin(w.x * 0.9)));
      stream = gust * smoothstep(0.55, 0.9, 0.6 * n.x + 0.4 * n.z);
    }
    gl_FragColor = vec4(mix(color, vec3(1.0), stream), keep * max(cover * 0.88, stream * 0.5));
  }`;

// The collision mesh comes as loose triangles, wound to face up and out. For
// the snow on it, vertices at the same place (to a millimetre) share the sum
// of their faces' normals, so the snow's edge flows over the ground instead of
// showing every facet, and only the triangles that can hold snow are drawn
// (a quarter of them are walls and undersides). The positions are the
// collision mesh's own buffer, so the snow matches the occluder's depth
// exactly; the result is kept while the scene stays loaded.
const smoothed = new WeakMap();
function snowGeometry(ground) {
  if (smoothed.has(ground)) return smoothed.get(ground);
  const pos = ground.attributes.position.array, n = pos.length / 3;
  const ids = new Uint32Array(n), map = new Map();
  for (let i = 0; i < n; i++) {
    const q = (k) => Math.round(pos[i * 3 + k] * 1000) + 65536;
    const key = q(0) * 17179869184 + q(1) * 131072 + q(2);
    let id = map.get(key);
    if (id === undefined) map.set(key, (id = map.size));
    ids[i] = id;
  }
  const sum = new Float32Array(map.size * 3), out = new Int8Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    const a = i * 3, ux = pos[a + 3] - pos[a], uy = pos[a + 4] - pos[a + 1], uz = pos[a + 5] - pos[a + 2], vx = pos[a + 6] - pos[a], vy = pos[a + 7] - pos[a + 1], vz = pos[a + 8] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (let j = 0; j < 3; j++) { const o = ids[i + j] * 3; sum[o] += nx; sum[o + 1] += ny; sum[o + 2] += nz; }
  }
  for (let i = 0; i < n; i++) {
    const o = ids[i] * 3, l = Math.hypot(sum[o], sum[o + 1], sum[o + 2]) || 1;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.round((127 * sum[o + k]) / l);
  }
  const keep = [];
  for (let i = 0; i < n; i += 3) if (Math.max(out[i * 3 + 1], out[i * 3 + 4], out[i * 3 + 7]) > 0.25 * 127) keep.push(i, i + 1, i + 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', ground.attributes.position);
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3, true));
  geo.setIndex(keep);
  smoothed.set(ground, geo);
  return geo;
}

export class NightLight {
  // spec: act 5 `night` in story.js. ground: the collision geometry the
  // occluder draws; live(): whether this frame draws the splats rather than
  // the cached painting.
  constructor(scene, spec, { world, ground, unit = 1, renderer, live }) {
    this.scene = scene;
    this.spec = spec;
    this.u = unit;
    this.renderer = renderer;
    this.live = live;
    const c = (a) => new THREE.Color(...a);
    const skyline = spec.skyline.map(([a, e]) => new THREE.Vector2(deg(a), deg(e)));
    this.view = { rot: { value: new THREE.Matrix3() }, tanHalf: { value: new THREE.Vector2(1, 1) }, skyline: { value: skyline } };
    const defines = { SKYLINE_N: skyline.length };
    this.quad = this.screen(new THREE.ShaderMaterial({
      defines,
      uniforms: { ...this.view, sky: { value: c(spec.sky) }, horizon: { value: c(spec.horizon) }, ground: { value: c(spec.ground) }, depth: { value: deg(spec.fog.depth) } },
      vertexShader: SKY_VS,
      fragmentShader: `
        uniform vec3 sky, horizon, ground; uniform float depth;
        varying float vH;
        void main() { gl_FragColor = vec4(vH > 0.0 ? mix(horizon, sky, smoothstep(0.0, 0.06, vH)) : mix(horizon, ground, smoothstep(0.0, -depth, vH)), 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor
    }), 30);
    const { haze, fog, gust } = spec;
    this.veil = this.screen(new THREE.ShaderMaterial({
      defines,
      uniforms: {
        ...this.view, noiseTex: { value: noiseTexture() }, time: { value: 0 }, gust: { value: 0 },
        hazeColor: { value: c(haze.color) }, hazeAt: { value: new THREE.Vector2(...haze.alpha) },
        fogColor: { value: c(fog.color) }, fogAt: { value: V(fog.alpha, deg(fog.depth), fog.hill) },
        gustColor: { value: c(gust.color) }, gustAt: { value: new THREE.Vector2(gust.alpha, gust.speed) }
      },
      vertexShader: SKY_VS,
      fragmentShader: `${NOISE}
        uniform vec3 hazeColor, fogColor, gustColor, fogAt; uniform vec2 hazeAt, gustAt; uniform float time, gust;
        varying vec2 vAzEl; varying float vH, vTop;
        void main() {
          float sky = smoothstep(-0.006, 0.012, vH);
          // Low snow clouds drift over the sky, lighter low down where the
          // snow-laden air meets the distance.
          float cloud = dot(noise4(vec2(vAzEl.x * 7.0 + time * 0.04, vAzEl.y * 16.0)).xy, vec2(0.65, 0.35));
          float up = smoothstep(0.0, 0.1, vH);
          float aSky = sky * mix(hazeAt.x, hazeAt.y, up) * (0.8 + 0.4 * cloud);
          // The snow in the air hides the distance, most along the skyline; the hill is nearer.
          float aFog = (1.0 - sky) * mix(fogAt.x * exp(min(vH, 0.0) / fogAt.y), fogAt.z, smoothstep(0.3, 1.0, vTop));
          vec3 col = mix(fogColor, hazeColor, up) * aSky + fogColor * aFog;
          float a = aSky + aFog;
          // A gust drives sheets of snow down the road, across the whole view.
          if (gust > 0.003) {
            float sheet = smoothstep(0.3, 0.85, dot(noise4(vec2(vAzEl.x * 4.0 + time * gustAt.y, vAzEl.y * 10.0 + 0.3 * sin(vAzEl.x * 9.0 + time))).xy, vec2(0.7, 0.3)));
            float aGust = gust * gustAt.x * (0.3 + 0.7 * sheet);
            col = col * (1.0 - aGust) + gustColor * aGust;
            a += aGust * (1.0 - a);
          }
          gl_FragColor = vec4(col, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
    }), 30.1);
    if (ground) {
      ground.computeBoundingBox();
      const b = ground.boundingBox;
      this.bounds = new THREE.Vector4(b.min.x, b.min.z, b.max.x, b.max.z);
      this.cover = this.snowCover(ground);
    } else this.bounds = new THREE.Vector4(1e4, 1e4, -1e4, -1e4);
    this.ribbon(spec, world);
    this.pools = [];
  }

  screen(material, order) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 64, 32), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.scene.add(mesh);
    return mesh;
  }

  // Snow on the ground the cat walks on, drawn in the main pass over the
  // painting (right after the splats in a live frame) and under the night like
  // the painting itself. The occluder is pushed back from the surface; the
  // snow is pulled forward a hair, so no crumb of the coarse mesh pokes
  // through it, but by a fixed depth, not by the slope: seen at a slant a
  // slope-scaled pull would lay the snow over a paw on the ground.
  snowCover(ground) {
    const u = this.u, geo = snowGeometry(ground);
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color(...this.spec.cover.color) }, bounds: { value: this.bounds },
        wind: { value: new THREE.Vector2(1, 0) }, amount: { value: 0 }, gust: { value: 0 }, time: { value: 0 }, near: { value: (this.spec.cover.near ?? 3) * u }, noiseTex: { value: noiseTexture() },
        eyeMap: { value: null }, eyeView: { value: new THREE.Matrix4() }, eye: { value: V() }, ratio: { value: 1 }, live: { value: 0 }, eyeSize: { value: new THREE.Vector2(...EYE_MAP) }
      },
      vertexShader: `
        uniform float near; uniform mat4 eyeView;
        varying vec3 vW, vN; varying vec4 vEye; varying float vNear;
        void main() {
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          vN = normal;
          vEye = eyeView * vec4(vW, 1.0);
          vNear = smoothstep(near * 0.6, near, distance(vW, cameraPosition));
          // The occluder's own arithmetic, so the depths compare exactly.
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
        }`,
      fragmentShader: COVER_FS,
      transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth,
      polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.onBeforeRender = () => { mesh.material.uniforms.live.value = this.live() ? 1 : 0; };
    this.scene.add(mesh);
    const rt = new THREE.WebGLRenderTarget(EYE_MAP[0], EYE_MAP[1], { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    mesh.material.uniforms.eyeMap.value = rt.texture;
    const seen = new THREE.Scene();
    seen.add(new THREE.Mesh(ground, new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: `
        varying vec3 vW;
        void main() {
          vec3 e = fract(min(distance(vW, cameraPosition) / ${EYE_RANGE.toFixed(1)}, 0.999) * vec3(1.0, 255.0, 65025.0));
          gl_FragColor = vec4(e - e.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0), 1.0);
        }`,
      side: THREE.DoubleSide
    })));
    seen.children[0].frustumCulled = false;
    this.eye = { rt, scene: seen, camera: new THREE.PerspectiveCamera(40, EYE_MAP[0] / EYE_MAP[1], 0.3, EYE_RANGE), at: null, shot: null };
    return mesh;
  }

  // The eye map: how far from the camera the nearest surface of the scene's
  // collision mesh lies, over the shot's frame and a margin for the camera's
  // turns. The camera only turns and narrows where it stands, so the map
  // holds until it moves.
  see(camera, shot) {
    const E = this.eye, C = E.camera;
    if (E.at?.equals(camera.position) && E.shot === shot) return;
    E.at = camera.position.clone();
    E.shot = shot;
    C.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(deg(shot?.fov ?? camera.fov) / 2) * 1.35));
    C.position.copy(camera.position);
    C.quaternion.copy(shot?.q ?? camera.quaternion);
    C.updateProjectionMatrix();
    C.updateMatrixWorld(true);
    const R = this.renderer, target = R.getRenderTarget(), clear = R.getClearColor(new THREE.Color()), alpha = R.getClearAlpha(), auto = R.autoClear;
    R.setRenderTarget(E.rt);
    R.setClearColor(0xffffff, 1);
    R.autoClear = true;
    R.render(E.scene, C);
    R.setRenderTarget(target);
    R.setClearColor(clear, alpha);
    R.autoClear = auto;
    const U = this.cover.material.uniforms;
    U.eye.value.copy(C.position);
    U.eyeView.value.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse);
  }

  // The road: a strip laid on the ground along the route. Past the measured
  // ground it carries the snow on to the window (main pass, like the cover);
  // all along, it is the lit road, brightest down its middle, a little uneven
  // like drifted snow, fading up the hill and brightening again under the
  // light at its end. Where its edge would land well above or below the road
  // (a bank, a drop) it stays near the road's height and lets go, rather
  // than fold over itself in a hard line. Its triangles are wound to face
  // down: only the side seen from above is drawn, so where the road dips
  // behind a crest its light goes with it.
  ribbon(spec, world) {
    const u = this.u, pts = spec.route.map((p) => V(...p));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const total = curve.getLength(), n = Math.max(8, Math.ceil(total / (0.35 * u)));
    const across = [-1.7, -1.1, -0.55, 0, 0.55, 1.1, 1.7];
    const pos = [], att = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = curve.getPointAt(t), d = curve.getTangentAt(t).setY(0).normalize();
      const w = THREE.MathUtils.lerp(spec.width[0], spec.width[1], smooth(Math.min(1, (t * total) / (spec.widthOver ?? total)))) * u;
      for (const a of across) {
        const x = p.x - d.z * a * w, z = p.z + d.x * a * w;
        const g = world.landing(x, p.y + 1.5 * u, z, 3 * u, 0.02 * u), dy = g ? g.y - p.y : 0;
        pos.push(x, p.y + THREE.MathUtils.clamp(dy, -0.3 * u, 0.3 * u), z);
        att.push(a, t * total, 1 - smooth(THREE.MathUtils.clamp((Math.abs(dy) - 0.25 * u) / (0.5 * u), 0, 1)));
      }
    }
    const m = across.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) {
      const a = i * m + j, b = a + m;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('road', new THREE.Float32BufferAttribute(att, 3));
    geo.setIndex(idx);
    this.roadSnow = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(...spec.cover.color) }, bounds: { value: this.bounds }, noiseTex: { value: noiseTexture() } },
      vertexShader: `
        attribute vec3 road;
        varying vec3 vRoad; varying vec3 vWorld;
        void main() { vRoad = road; vWorld = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `${LAY}
        uniform vec3 color; uniform vec4 bounds;
        varying vec3 vRoad; varying vec3 vWorld;
        void main() {
          float across = (1.0 - smoothstep(0.5, 1.4, abs(vRoad.x))) * vRoad.z;
          float a = (1.0 - inside(vWorld.xz, bounds)) * across * smoothstep(0.25, 0.7, lay(vWorld.xz) + 0.15) * mix(0.85, 0.65, smoothstep(10.0, 30.0, vRoad.y));
          if (a < 0.004) discard;
          gl_FragColor = vec4(color, a);
        }`,
      transparent: true, depthWrite: false, side: THREE.BackSide
    }));
    this.roadSnow.frustumCulled = false;
    this.roadSnow.renderOrder = 1;
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color(...spec.road) }, total: { value: total }, fade: { value: V(...(spec.fade || [6, 18, 0.45])) }, goal: { value: spec.goalLift ?? 0.6 }, noiseTex: { value: noiseTexture() } },
      vertexShader: `
        attribute vec3 road;
        varying vec3 vRoad; varying vec3 vWorld;
        void main() {
          vRoad = road;
          vWorld = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w * 0.99999;
        }`,
      fragmentShader: `${NOISE}
        uniform vec3 tint, fade; uniform float total, goal;
        varying vec3 vRoad; varying vec3 vWorld;
        void main() {
          float across = exp(-vRoad.x * vRoad.x * 1.6) * (1.0 - smoothstep(1.35, 1.7, abs(vRoad.x))) * vRoad.z;
          float along = (mix(1.0, fade.z, smoothstep(fade.x, fade.y, vRoad.y)) + goal * smoothstep(total - 7.0, total, vRoad.y)) * smoothstep(0.0, 1.5, vRoad.y);
          vec4 n = noise4(vWorld.xz * 0.23);
          float drift = 0.7 + 0.6 * n.x * n.z;
          gl_FragColor = vec4(mix(vec3(1.0), tint, clamp(across * along * drift, 0.0, 1.0)) * 0.5, 1.0);
        }`,
      side: THREE.BackSide, ...LIGHT
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 30.2;
    this.road = mesh;
    this.scene.add(this.roadSnow, mesh);
  }

  // A soft round pool of light on the ground (the cat's, a torch's), dimmer
  // right under whoever stands in it, so they keep a shadow to stand on. The
  // light lifts the ground (up to 2x) and adds a little warmth of its own:
  // snow under the night is blue, and no factor alone turns blue warm.
  pool(spec) {
    return lightPatch('float r2 = dot(vXY, vXY); k = level * exp(-3.0 * r2) * (1.0 - r2) * (0.5 + 0.5 * smoothstep(0.015, 0.1, r2));', spec.color, spec.warm, 30.3);
  }

  // pools: [{ at: Vector3 on the ground, level 0..1, r (units, optional) }];
  // time, gust 0..1, wind: the wind's velocity; journey: how far along the
  // road the cat has come, 0..1 (more snow lies toward Beijing).
  // shot: the camera set-up ({ q, fov }) the camera turns from.
  update(camera, { shot, pools, time, gust, wind, journey }) {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    this.view.rot.value.setFromMatrix4(camera.matrixWorld);
    this.view.tanHalf.value.set(t * camera.aspect, t);
    const W = this.veil.material.uniforms;
    W.time.value = time;
    W.gust.value = gust;
    if (this.cover) {
      this.see(camera, shot);
      const C = this.cover.material.uniforms;
      // Screen pixels per texel of the eye map.
      C.ratio.value = (Math.tan(deg(this.eye.camera.fov) / 2) * this.renderer.getDrawingBufferSize(V2).y) / (t * EYE_MAP[1]);
      C.time.value = time;
      C.gust.value = gust;
      const [a, b] = this.spec.cover.amount;
      C.amount.value = a + (b - a) * journey;
      C.wind.value.set(wind.x, wind.z).normalize();
    }
    while (this.pools.length < pools.length) this.scene.add(this.pools[this.pools.push(this.pool(this.spec.pool)) - 1]);
    this.pools.forEach((m, i) => {
      const p = pools[i];
      m.visible = Boolean(p && p.level > 0.002);
      if (!m.visible) return;
      m.position.copy(p.at);
      m.scale.setScalar((p.r ?? this.spec.pool.r) * this.u);
      m.material.uniforms.level.value = p.level;
    });
  }

  dispose() {
    for (const o of [this.quad, this.veil, this.road, this.roadSnow, ...this.pools]) {
      this.scene.remove(o);
      o.geometry.dispose();
      o.material.dispose();
      for (const c of o.children) c.material.dispose();
    }
    // The cover's geometry stays with the scene's collision mesh (snowGeometry).
    if (this.cover) {
      this.scene.remove(this.cover);
      this.cover.material.dispose();
      this.eye.scene.children[0].material.dispose();
      this.eye.rt.dispose();
    }
  }
}

// Paw prints pressed into the snow behind the cat as it walks, left and right
// in pairs; the snow fills them in and they fade away. A round print seen this
// low over the ground is a thin ellipse: a soft cold hollow, lit a little on
// its far rim, never thinner than a pixel or two.
export class PawPrints {
  constructor(scene, { count = 120, size = 0.05, life = 20, unit = 1 } = {}) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4).fill(-1e4), 4);
    this.at.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('at', this.at);
    geo.instanceCount = count;
    this.uniforms = { time: { value: 0 }, life: { value: life }, size: { value: size * unit }, viewport: { value: new THREE.Vector2(1, 1) } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        attribute vec4 at;
        uniform float time, life, size;
        uniform vec2 viewport;
        varying vec2 vUv; varying float vAge;
        void main() {
          vAge = (time - at.w) / life;
          if (vAge < 0.0 || vAge > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          // Drawn at a point a little toward the lens, so the ground does not cut it.
          vec3 eye = cameraPosition - at.xyz;
          float dist = length(eye);
          vec4 c = projectionMatrix * viewMatrix * vec4(at.xyz + eye * (0.6 * size / dist), 1.0);
          // No two prints quite the same size.
          float px = size * (0.8 + 0.4 * fract(sin(dot(at.xz, vec2(12.9898, 78.233))) * 43758.5)) * projectionMatrix[1][1] * 0.5 * viewport.y / c.w;
          float squash = clamp(max(eye.y / dist, 1.2 / max(px, 0.01)), 0.0, 1.0);
          vUv = position.xy;
          gl_Position = c + vec4(position.xy * vec2(px, px * squash) / (0.5 * viewport) * c.w, 0.0, 0.0);
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vAge;
        void main() {
          // Filling in, the hollow shrinks and grows shallow, then the rim settles too.
          float r = length(vUv);
          float hollow = (1.0 - smoothstep(0.3 - 0.2 * vAge, 0.95 - 0.3 * vAge, r)) * (1.0 - smoothstep(0.1, 0.85, vAge));
          float rim = smoothstep(0.55, 0.8, r) * (1.0 - smoothstep(0.8, 1.0, r)) * smoothstep(0.0, 0.7, vUv.y) * (1.0 - smoothstep(0.0, 0.6, vAge));
          // A cool shadow in the snow rather than a hole.
          float h = 0.42 * hollow, l = 0.25 * rim, a = max(h, l);
          if (a < 0.004) discard;
          gl_FragColor = vec4(mix(vec3(0.95, 0.97, 1.0), vec3(0.45, 0.52, 0.72), h / (h + l + 1e-4)), a);
        }`,
      transparent: true, depthWrite: false
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 22;
    scene.add(this.mesh);
    this.count = count;
    this.next = 0;
    this.walked = 0;
    this.side = 1;
  }

  // body: the cat's body; step: distance between prints; spread: half the
  // distance between the left and right paws.
  update(dt, time, body, step, spread, renderer) {
    this.uniforms.time.value = time;
    renderer.getDrawingBufferSize(this.uniforms.viewport.value);
    if (body.mode !== 'ground' || body.speed < 0.02 * body.S) return;
    this.walked += body.speed * dt;
    // Short and long steps by turns: the prints fall in pairs.
    const gap = step * (this.side > 0 ? 0.6 : 1.4);
    if (this.walked < gap) return;
    this.walked -= gap;
    this.side = -this.side;
    const h = body.heading, s = spread * this.side * rand(0.8, 1.2);
    const x = body.pos.x - Math.cos(h) * s, z = body.pos.z + Math.sin(h) * s;
    const y = body.pawGround(x, z);
    if (y === null) return;
    this.at.setXYZW(this.next, x, y, z, time);
    this.at.needsUpdate = true;
    this.next = (this.next + 1) % this.count;
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// A place out of the wind: a warm patch of light on the snow, a little
// brighter toward its soft edge so it still reads as a place. Seen this low,
// the far half lies over whatever stands behind it: that half is fainter.
const SHELTER = `
  float r = length(vXY);
  k = level * (0.6 * (1.0 - smoothstep(0.1, 1.0, r)) + 0.38 * exp(-pow((r - 0.76) / 0.16, 2.0))) * (1.0 - smoothstep(0.88, 1.0, r)) * (1.0 - 0.4 * smoothstep(0.0, 0.9, vXY.y));`;
// The shadow of a clump about to land: dark and cold, unlike the warm places
// out of the wind, with only a faint edge.
const SHADOW_FS = `
  uniform float level;
  varying vec2 vXY;
  void main() {
    float r = length(vXY);
    float core = 1.0 - smoothstep(0.5, 0.88, r), edge = exp(-pow((r - 0.9) / 0.05, 2.0));
    float a = level * max(0.72 * core, 0.22 * edge);
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(vec3(0.62, 0.7, 0.9), vec3(0.02, 0.035, 0.09), smoothstep(0.86, 0.7, r)), a);
  }`;
// A falling clump of snow: a lumpy ball facing the lens, lit from above,
// and over it, as it gathers speed, a short soft trail of the snow it sheds.
// Drawn after the night, so its colours are the night's already.
const CLUMP_VS = `
  varying vec2 vUv; varying float vStretch; varying vec2 vSeed;
  void main() {
    vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
    vUv = position.xy;
    vStretch = max(s.y / s.x - 1.0, 0.0);
    vSeed = modelMatrix[3].xz;
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mv.xy += position.xy * s;
    gl_Position = projectionMatrix * mv;
  }`;
const CLUMP_FS = `${NOISE}
  varying vec2 vUv; varying float vStretch; varying vec2 vSeed;
  void main() {
    // In the ball's own size, the ball at the bottom of the quad, the trail above.
    float k = vStretch;
    vec2 q = vec2(vUv.x, vUv.y * (1.0 + k) + k);
    vec2 rim = normalize(q + 1e-4);
    float r = length(q) * (1.0 + 0.18 * (noise4(rim * 1.6 + vSeed * 3.0).x - 0.5) + 0.1 * (noise4(rim * 0.7 + vSeed).w - 0.5));
    float ball = 1.0 - smoothstep(0.6, 0.78, r);
    float up = clamp(q.y / (2.0 * k + 0.001), 0.0, 1.0), w = mix(0.5, 0.1, up);
    float trail = step(0.0, q.y) * (1.0 - smoothstep(0.3 * w, w, abs(q.x))) * (1.0 - up) * (1.0 - up) * 0.45 * min(2.0 * k, 1.0);
    float a = max(ball, trail);
    if (a < 0.02) discard;
    float lit = clamp(0.5 + 0.5 * q.y - 0.2 * q.x + 0.25 * (noise4(q * 4.0 + vSeed).z - 0.5), 0.0, 1.0);
    gl_FragColor = vec4(ball >= trail ? mix(vec3(0.15, 0.19, 0.33), vec3(0.72, 0.77, 0.9), lit) : vec3(0.6, 0.66, 0.82), a);
  }`;

export class Blizzard {
  // ctx: { scene, body, world, unit, audio, onSnow(amount), onHit(), onGust(phase), onProgress(k) }
  constructor(ctx) {
    this.ctx = ctx;
    this.clumps = [];
    this.bursts = [];
    this.disc = new THREE.PlaneGeometry(2, 2);
    this.shadowMat = { vertexShader: GROUND_VS, fragmentShader: SHADOW_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true };
    this.clumpMat = new THREE.ShaderMaterial({ uniforms: { noiseTex: { value: noiseTexture() } }, vertexShader: CLUMP_VS, fragmentShader: CLUMP_FS, transparent: true, depthWrite: false });
    this.puff = dotTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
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
    // A warm light marks each place out of the wind.
    this.shelters = config.shelters.map(({ at, r }) => {
      const ring = lightPatch(SHELTER, [1.9, 1.5, 1.0], [0.17, 0.1, 0.03], 32);
      const g = this.ctx.world.landing(at[0], at[1] + 0.5 * u, at[2], 2 * u, 0.05 * u);
      ring.position.set(at[0], g ? g.y : at[1], at[2]);
      ring.scale.setScalar(r * u);
      this.ctx.scene.add(ring);
      return { at: V(at[0], ring.position.y, at[2]), r: r * u, ring, level: 0 };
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
    const ring = new THREE.Mesh(this.disc, new THREE.ShaderMaterial({ ...this.shadowMat, uniforms: { level: { value: 0 } } }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, g.y, z);
    ring.renderOrder = 33;
    ring.frustumCulled = false;
    scene.add(ring);
    const ball = new THREE.Mesh(this.disc, this.clumpMat);
    ball.renderOrder = 34;
    ball.frustumCulled = false;
    ball.visible = false;
    scene.add(ball);
    this.clumps.push({ at: V(x, g.y, z), ring, ball, t: 0, warn: 1.15, fall: 0.28, r: 0.42 * u });
  }

  burst(at) {
    const n = 46, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      pos.set([at.x, at.y + 0.05, at.z], i * 3);
      const a = Math.random() * Math.PI * 2, s = rand(0.4, 1.5) * this.ctx.unit;
      vel.push(V(Math.cos(a) * s, rand(0.8, 2.2) * this.ctx.unit, Math.sin(a) * s));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.07 * this.ctx.unit, map: this.puff, color: 0xa8b4d2, transparent: true, depthWrite: false }));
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
      c.ring.material.uniforms.level.value = 0.25 + 0.7 * w;
      c.ring.scale.setScalar(c.r * (0.35 + 0.65 * smooth(w)));
      if (c.t > c.warn) {
        const f = Math.min(1, (c.t - c.warn) / c.fall), s = 0.15 * u;
        c.ball.visible = true;
        // The quad grows upward over the trail; the ball stays at its bottom.
        c.ball.position.set(c.at.x, c.at.y + (1 - f * f) * 3.2 * u + s * (0.6 + 1.6 * f), c.at.z);
        c.ball.scale.set(s, s * (1 + 1.6 * f), 1);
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
    // The places out of the wind glow faintly, pulse brightly while a gust
    // is coming and stay lit while it blows; the one the cat is in glows
    // warmest: it is safe there.
    const lit = this.gust ? (this.gust.t < this.gust.warn ? 0.55 + 0.45 * Math.sin(this.t * 7) ** 2 : 0.8) : 0.48 + 0.06 * Math.sin(this.t * 1.6);
    for (const s of this.shelters) {
      const inside = Math.hypot(body.pos.x - s.at.x, body.pos.z - s.at.z) < s.r;
      s.level += ((inside ? 1 : lit) - s.level) * Math.min(1, dt * 6);
      s.ring.material.uniforms.level.value = s.level;
    }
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
    for (const c of this.clumps) { this.ctx.scene.remove(c.ring, c.ball); c.ring.material.dispose(); }
    for (const b of this.bursts) this.ctx.scene.remove(b.pts);
    for (const s of this.shelters || []) {
      this.ctx.scene.remove(s.ring);
      s.ring.geometry.dispose();
      s.ring.material.dispose();
      s.ring.children[0].material.dispose();
    }
    this.clumps = [];
    this.bursts = [];
    this.shelters = [];
    this.gust = null;
  }
}
