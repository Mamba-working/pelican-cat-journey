// Wu and Lin are flat painted standees in the 3D scene: a picture on a plane
// that stays upright and turns to the camera, feet on the floor, with a soft
// contact shadow. A rider redraws its canvas every frame (pedals, wheels).
// People quietly live: they breathe, shift their weight and tilt their heads,
// all in the vertex shader, so the cached painting is never drawn again for it.
// They take the room's light: their feet sit in the floor's shade and colour,
// the brighter side of the room lights their nearer flank, and over the
// cached painting their edges are soft, with a little of the room's light
// round the silhouette and whatever the painting holds in front of them laid
// back over them (the backdrop's front layer).
import * as THREE from 'three';
import { SecondOrder } from './dynamics.js';
import { UNDER } from './backdrop.js';
import { makeShade, layShade } from './shade.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tmp = new THREE.Vector3(), to = new THREE.Vector3(), lamp = new THREE.Vector3();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smooth = (x) => x * x * (3 - 2 * x);
const clamp = THREE.MathUtils.clamp;
const DEG = Math.PI / 180;
// A repeatable pseudo-random number in 0..1, its seed kept on `o`.
const roll = (o) => (o.rng = (o.rng * 9301 + 0.49297) % 1);
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// Measurement knobs: ?stillfig holds every standee at rest; ?hardfig draws
// them over the cached painting as a live frame does (hard edges, no light
// wrap), leaving only the front layers to compare against live frames.
const knobs = new URLSearchParams(location.search);
const STILL = knobs.has('stillfig'), HARD = knobs.has('hardfig');

// How each picture lives and sits in the room, in picture coordinates (u from
// the left, v from the bottom). root is the pivot at the feet, chest the
// centre of what swells with a breath and its radius in picture heights, neck
// the pivot of the head and how far either side of it the head reaches; a
// picture with neither stays still. From edge[0] to edge[1] across the
// picture the body gives way to something that stays put (the suitcase).
// sway: how far the body leans (less sitting). A lying figure only breathes;
// Lin's hand held out only drifts about the elbow, and keeps pointing the
// way it was painted as it moves (turns: false). feet: how far up the floor's
// shade reaches, in picture heights (0: not standing on a floor). feather:
// the picture fades out on purpose (the duvet), between these two alphas,
// turning into shade on the way.
// fade: the picture is cut off at its right edge (the sleeve of the hand held
// out), so it fades out between these two u instead.
const RIGS = {
  'lin-stand.png': { root: [0.5, 0.02], chest: [0.55, 0.6, 0.13], neck: [0.6, 0.73, 0.2] },
  'lin-wait.webp': { root: [0.3, 0.02], chest: [0.42, 0.58, 0.12], neck: [0.5, 0.72, 0.2], edge: [0.55, 0.72] },
  'wu-stand.png': { root: [0.45, 0.02], chest: [0.42, 0.58, 0.13], neck: [0.47, 0.72, 0.2] },
  'wu-desk.png': { root: [0.5, 0], chest: [0.6, 0.35, 0.22], neck: [0.47, 0.52, 0.3], sway: 0.6, feet: 0.16 },
  'wu-pillow.png': { chest: [0.6, 0.38, 0.25], lying: true, feet: 0, feather: [0.5, 0.85] },
  'lin-hand.webp': { root: [1, 0.3], sway: 0.7, turns: false, feet: 0, fade: [0.8, 0.97] },
  'computer-box.webp': {}
};
// The quad is subdivided so a breath bends it smoothly.
const SEGMENTS = [10, 32];
// The front-layer card reaches this far past the picture (in standee heights),
// so the figure never leans or rises out of it.
const PAD = 0.035;
// Contact shadow strength and depth (a share of its width), for what keeps a
// round one: a rider is drawn over the road against the coarse collision
// mesh, which would cut a deep, dark one at every bump; a picture held up in
// the air (the hand) has no foot to throw one from.
const SHADOW = { standee: [0.7, 0.75], rider: [0.45, 0.32] };
// A standee standing or sitting on something throws its own silhouette's
// shadow (shade.js, as the drawn cat does): how dark under what touches the
// ground, how dark the cast at most and how much more where one side of the
// room is the lit one, its colour, and how far round its foot it reaches (in
// standee heights). A lamp near it (game.js lampLight) casts it away from the
// lamp, as dark as `lamp` at full strength, never from lower than `low` (a
// candle at the height of a seated figure's chest would lay it across the
// whole room). The contact spreads `spread` standee heights in depth, and the
// shadow lies `lift` above the foot, so the collision mesh's coarse bumps (a
// sofa's cushions) do not cut it into steps.
const SHADE = { contact: 0.8, cast: [0.2, 0.25], lamp: 0.35, low: 0.55, dark: [0.4, 0.3, 0.25], span: 2.4, spread: 0.12, lift: 0.04 };
const UP = new THREE.Vector3(0, 1, 0);
// The floor's shade on a standee's feet: how dark at the soles, how much of
// the floor's colour, and how high it reaches by default (standee heights).
const FEET = { dark: 0.76, colour: 0.3, reach: 0.12 };
// The brighter side of the room lights the nearer flank: at most this much
// lighter on one side and darker on the other, reached when one side of the
// room is twice as bright as the other.
const SIDE = 0.14;
// The key light's modelling of a figure's rounded edges, the floor's light
// thrown up onto its legs, and how much of the whole picture's colour it takes
// (spritecat.js keeps the cat to the same).
const KEY = { base: 0.16, lean: 0.18 }, BOUNCE = 0.1, SCENE = 0.5;

// The cut-outs' edge pixels carry the colour of what they were cut from (a
// bluish halo on the hair), and the transparent pixels round them are black,
// which filtering and mipmaps would pull in as a dark fringe. So every pixel
// short of opaque takes the colour of the nearest opaque one; the alpha is
// kept. A feathered picture keeps its own semi-transparent colours and only
// fills the transparent ones. Done once per picture.
const cleaned = new Map();
function clean(src, rig = {}) {
  // One picture can be cleaned two ways (the arm by day and by night).
  const key = rig.fade ? `${src}#${rig.fade}` : src;
  if (!cleaned.has(key)) cleaned.set(key, loadImage(src).then((img) => bleed(img, rig)));
  return cleaned.get(key);
}
function bleed(img, { feather, fade }) {
  const solid = feather ? 1 : 242;
  const w = img.naturalWidth, h = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h).data;
  // Nearest solid pixel, carried across the picture in two sweeps.
  const near = new Int32Array(w * h).fill(-1), dist = new Float32Array(w * h).fill(Infinity);
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] >= solid) { near[i] = i; dist[i] = 0; }
  const look = (i, x, y, j) => {
    const s = near[j];
    if (s < 0) return;
    const dx = (s % w) - x, dy = ((s / w) | 0) - y, e = dx * dx + dy * dy;
    if (e < dist[i]) { dist[i] = e; near[i] = s; }
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (x > 0) look(i, x, y, i - 1);
    if (y > 0) { look(i, x, y, i - w); if (x > 0) look(i, x, y, i - w - 1); if (x < w - 1) look(i, x, y, i - w + 1); }
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (x < w - 1) look(i, x, y, i + 1);
    if (y < h - 1) { look(i, x, y, i + w); if (x < w - 1) look(i, x, y, i + w + 1); if (x > 0) look(i, x, y, i + w - 1); }
  }
  // Rows bottom up, as the texture expects.
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, s = (near[i] >= 0 ? near[i] : i) * 4, o = ((h - 1 - y) * w + x) * 4;
    const keep = fade ? 1 - smooth(clamp((x / w - fade[0]) / (fade[1] - fade[0]), 0, 1)) : 1;
    out[o] = d[s];
    out[o + 1] = d[s + 1];
    out[o + 2] = d[s + 2];
    out[o + 3] = d[i * 4 + 3] * keep;
  }
  return { img, data: out, width: w, height: h };
}

// Contact shadow: a dark core right under the feet in a wide, faint pool.
const shadowTex = (() => {
  const n = 128, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
    const a = (0.75 * Math.exp(-((r / 0.26) ** 2)) + 0.3 * Math.exp(-((r / 0.6) ** 2))) * smooth(Math.max(0, 1 - r) ** 0.5);
    data.set([255, 255, 255, Math.round(255 * Math.min(1, a))], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  Object.assign(t, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
  return t;
})();

const vertexShader = `
  uniform vec2 root;
  uniform vec3 chest;
  uniform vec3 neck;
  uniform vec2 edge;
  uniform vec4 idle; // breath 0..1, lean and head angles, 1 standing or 0 lying
  varying vec2 vUv;
  varying float vH;
  vec2 turn(vec2 p, vec2 c, float a) {
    vec2 d = p - c;
    float s = sin(a), k = cos(a);
    return c + vec2(k * d.x - s * d.y, s * d.x + k * d.y);
  }
  void main() {
    vUv = uv;
    vH = position.y - root.y;
    vec2 p = position.xy;
    float body = 1.0 - smoothstep(edge.x, edge.y, p.x);
    float b = idle.x * body;
    // A breath swells the chest; standing, the shoulders and head rise with it.
    vec2 d = p - chest.xy;
    float swell = 1.0 - smoothstep(0.0, 1.0, length(d * vec2(1.0, 1.3)) / chest.z);
    float above = smoothstep(chest.y - 0.6 * chest.z, chest.y + 0.5 * chest.z, p.y);
    p += d * swell * b * 0.03;
    p.y += b * mix(swell * 0.012, above * 0.007, idle.w);
    // The head tips about the neck, and the whole body leans over its feet.
    float head = smoothstep(neck.y - 0.03, neck.y + 0.05, p.y) * (1.0 - smoothstep(neck.z, neck.z * 1.5, abs(p.x - neck.x)));
    p = turn(p, neck.xy, idle.z * head * body);
    p = turn(p, root, idle.y * body);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, position.z, 1.0);
  }`;

// An ordered 4x4 threshold: a live frame fades a standee in and out by
// leaving out a growing share of its pixels (at three device pixels to a
// point the pattern does not show), so the splats in front still cover it
// and those behind show through.
const bayer = `
  float bayer(vec2 p) {
    const float m[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
    ivec2 q = ivec2(mod(p, 4.0));
    return (m[q.x + 4 * q.y] + 0.5) / 16.0;
  }`;

// Colour, premultiplied. Over the cached painting the edge blends (soft): a
// cut-out's matte, blurred over several of its pixels, is cut at half cover
// like a live frame but anti-aliased over about a pixel and a half; a
// feathered picture (the duvet) fades between its two alphas. In a live frame
// the splats behind are drawn after the figure, so the edge is cut hard.
const fragmentShader = `
  uniform sampler2D map;
  uniform vec3 tint;
  uniform vec3 lift;
  uniform float opacity;
  uniform float soft;
  uniform vec2 feather;
  uniform vec4 feet;
  uniform float side;
  uniform float flip;
  uniform float keyK;
  uniform float aspect;
  uniform vec3 key;
  uniform vec3 bounce;
  uniform vec3 lampRim;
  uniform vec3 lampFill;
  uniform vec2 lampDir;
  uniform float wrap;
  uniform float front;
  uniform sampler2D paint;
  uniform sampler2D atlas;
  uniform mat3 M;
  uniform vec2 cur;
  uniform vec2 base;
  uniform vec2 buf;
  uniform float bias;
  uniform vec4 rect;
  uniform vec4 black;
  uniform vec4 white;
  uniform vec4 cell;
  varying vec2 vUv;
  varying float vH;
  ${bayer}
  void main() {
    // The picture, or the frame of a grid of them that shows now.
    vec2 fuv = cell.xy + vUv * cell.zw;
    // A little sharper than plain trilinear filtering, as the painting is
    // shown (it is drawn larger than the screen and sampled with a like bias).
    vec4 t = texture2D(map, fuv, -0.15);
    // Picture texels to a screen pixel.
    float texels = max(length(fwidth(fuv * vec2(textureSize(map, 0)))), 1e-4);
    float a = feather.y > 0.0 ? smoothstep(feather.x, feather.y, t.a)
      : mix(t.a, clamp((t.a - 0.5) / max(fwidth(t.a) * 1.5, 1e-3) + 0.5, 0.0, 1.0), smoothstep(0.03, 0.07, fwidth(t.a) / texels));
    vec3 e = linearToOutputTexel(vec4(t.rgb * tint, 1.0)).rgb;
    // Its blacks sit at the room's darkest tone, as a painter mixes the room
    // into a figure's shadows; pure black reads as pasted on.
    e = lift + e * (1.0 - lift);
    // A feathered edge turns away into shade before it fades (a duvet's fold).
    if (feather.y > 0.0) e *= 0.7 + 0.3 * smoothstep(feather.x, 1.0, t.a);
    // The feet stand in the floor's shade, in its colour; the room's brighter
    // side lights the nearer flank.
    e *= mix(vec3(1.0), feet.rgb, feet.a > 0.0 ? 1.0 - smoothstep(0.0, feet.a, vH) : 0.0);
    e *= 1.0 + side * (vUv.x * 2.0 - 1.0) * flip;
    // The room's key light on a rounded body: the outline read as a pillow
    // (the matte's slope a little way in), lit from the room's brighter side;
    // the light the floor throws up onto the legs, in its colour (spritecat.js).
    if ((keyK > 0.0 || lampRim.r + lampRim.g > 0.0) && t.a > 0.02) {
      vec2 lo = cell.xy, hi = cell.xy + cell.zw;
      vec2 dx = vec2(0.035 / aspect * cell.z, 0.0), dy = vec2(0.0, 0.035 * cell.w);
      float gx = texture2D(map, clamp(fuv + dx, lo, hi)).a - texture2D(map, clamp(fuv - dx, lo, hi)).a
        + 0.5 * (texture2D(map, clamp(fuv + 2.0 * dx, lo, hi)).a - texture2D(map, clamp(fuv - 2.0 * dx, lo, hi)).a);
      float gy = texture2D(map, clamp(fuv + dy, lo, hi)).a - texture2D(map, clamp(fuv - dy, lo, hi)).a
        + 0.5 * (texture2D(map, clamp(fuv + 2.0 * dy, lo, hi)).a - texture2D(map, clamp(fuv - 2.0 * dy, lo, hi)).a);
      vec3 n = normalize(vec3(-gx * flip, -gy, 0.9));
      e *= 1.0 + keyK * dot(n.xy, key.xy);
      // A lamp near it (game.js lampLight) catches the edges turned toward it, in its colour.
      float f = max(0.0, dot(n.xy, lampDir));
      e = 1.0 - (1.0 - e) * (1.0 - lampRim * f * f);
    }
    e = 1.0 - (1.0 - e) * (1.0 - lampFill);
    e = 1.0 - (1.0 - e) * (1.0 - bounce * (1.0 - smoothstep(0.0, 0.22, vH)));
    if (wrap > 0.0 || front > 0.5) {
      // Where this pixel falls in the cached painting (the backdrop's remap).
      vec3 r = M * vec3((gl_FragCoord.xy / buf * 2.0 - 1.0) * cur, -1.0);
      vec2 uv = (r.xy / -r.z) / base * 0.5 + 0.5;
      // Light wrap: where the room behind is bright, its blurred light spills
      // over the outer pixel or two of the silhouette (a fixed share of the
      // screen), screened. A feathered picture fades into the room already.
      float rim = feather.y > 0.0 ? 0.0 : smoothstep(0.95, 0.5, textureLod(map, fuv, log2(texels * buf.y / 360.0)).a) * wrap;
      vec3 room = textureLod(paint, uv, 4.0).rgb;
      e = mix(e, 1.0 - (1.0 - e) * (1.0 - room), rim * 0.3 * smoothstep(0.3, 0.75, dot(room, vec3(0.2126, 0.7152, 0.0722))));
      if (front > 0.5) {
        vec2 q = clamp((uv - rect.xy) / rect.zw, 0.0, 1.0);
        vec3 lo = texture2D(atlas, black.xy + q * black.zw, bias).rgb;
        vec3 hi = texture2D(atlas, white.xy + q * white.zw, bias).rgb;
        e = lo + (hi - lo) * e;
      }
    }
    // Discarded last, so the mipmapped lookups above keep their derivatives.
    // What is drawn marks the stencil that keeps the shadows on the ground off
    // the figure; its nearly clear fringe must not, or a ring of unshadowed
    // ground would shine round it (a feathered picture fades on its own).
    if (soft < 0.5 ? t.a < 0.5 || bayer(gl_FragCoord.xy) > opacity : a < (feather.y > 0.0 ? 0.003 : 0.3)) discard;
    a = soft < 0.5 ? 1.0 : a * opacity;
    gl_FragColor = vec4(e * a, a);
  }`;

const depthShader = `
  uniform sampler2D map;
  uniform float opacity;
  uniform vec4 cell;
  varying vec2 vUv;
  ${bayer}
  void main() {
    if (texture2D(map, cell.xy + vUv * cell.zw).a < 0.5 || bayer(gl_FragCoord.xy) > opacity) discard;
    gl_FragColor = vec4(0.0);
  }`;

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片没有载入 ' + src));
    img.src = src;
  });
}

export class Figures {
  // The backdrop lends its painting, its remap and its front layers.
  constructor(scene, backdrop) {
    this.scene = scene;
    this.backdrop = backdrop;
    this.all = new Map();
    this.tint = new THREE.Color(1, 1, 1);
    const P = backdrop.material.uniforms;
    // lift: the room's darkest tone (SCENES.lift), shared by the standees and the drawn cat.
    this.shared = { paint: P.map, M: P.M, cur: P.cur, base: P.base, bias: P.bias, atlas: backdrop.atlasMap, buf: { value: new THREE.Vector2(1, 1) }, wrap: { value: 0 }, lift: { value: new THREE.Vector3() } };
    this.wrapLevel = 0;
    this.cached = false;
    this.probe = { floor: new THREE.Color(), left: new THREE.Color(), right: new THREE.Color(), all: new THREE.Color() };
    // Every picture is cleaned now, behind the loading screen, one after
    // another, so no beat waits for one.
    Object.entries(RIGS).reduce((chain, [name, rig]) => chain.then(() => clean(`assets/figures/${name}`, rig)).catch(() => {}), Promise.resolve());
  }

  // spec: { src | paint(ctx, w, h, f, time), canvas: [w, h], height, at, anchor,
  //         flip, shadow (width in world units), hidden, block: { r, h },
  //         idle: strength of breathing, leaning and head tilt (default 1 for
  //         pictures with a rig, 0 for the rest), a number for all three or
  //         { breathe, shift, tilt },
  //         frames: { cols, rows, n, fps }: the picture is a grid of drawings
  //         (rows from the top), played in a loop; the anchor is a cell's,
  //         rig: how this picture lives (as RIGS, for one not listed there),
  //         tilt: turned in its own plane about its foot (radians, anticlockwise),
  //         soft: always drawn over the painting, nothing of it in front,
  //         tint: [r, g, b] the light on it, in place of the scene's (a figure in a torch's beam at night),
  //         shadowK: how dark its round shadow is against the usual (1) }
  async add(id, spec) {
    this.remove(id);
    const rig = (!spec.paint && (spec.rig ?? RIGS[spec.src.split('/').pop()])) || {};
    let tex, aspect, picture = null;
    if (spec.paint) {
      const [w, h] = spec.canvas || [512, 512];
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      tex = new THREE.CanvasTexture(canvas);
      tex.userData.canvas = canvas;
      aspect = w / h;
    } else {
      const { img, data, width, height } = await clean(spec.src, rig);
      picture = img;
      tex = new THREE.DataTexture(data, width, height);
      Object.assign(tex, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
      aspect = spec.frames ? (width / spec.frames.cols) / (height / spec.frames.rows) : width / height;
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const anchor = spec.anchor || [0.5, 1];
    const geo = new THREE.PlaneGeometry(aspect, 1, ...(spec.paint ? [1, 1] : SEGMENTS));
    geo.translate((0.5 - anchor[0]) * aspect, anchor[1] - 0.5, 0);
    // Picture coordinates to the plane's own (standee heights, origin at the anchor).
    const at = ([u, v]) => [(u - anchor[0]) * aspect, v + anchor[1] - 1];
    const moves = Boolean(rig.chest || rig.root);
    const idle = spec.idle ?? (moves ? 1 : 0);
    const amount = typeof idle === 'number' ? { breathe: idle, shift: idle, tilt: idle } : { breathe: idle.breathe ?? 0, shift: idle.shift ?? 0, tilt: idle.tilt ?? 0 };
    if (!rig.chest) amount.breathe = 0;
    const U = {
      ...this.shared,
      // A rider's canvas paints its own light, and its spokes are too thin to wrap.
      wrap: spec.paint ? { value: 0 } : this.shared.wrap,
      map: { value: tex },
      tint: { value: new THREE.Color(1, 1, 1) },
      opacity: { value: 1 },
      soft: { value: 0 },
      feather: { value: new THREE.Vector2(...(rig.feather || [0, 0])) },
      feet: { value: new THREE.Vector4(1, 1, 1, spec.paint ? 0 : rig.feet ?? FEET.reach) },
      side: { value: 0 },
      flip: { value: 1 },
      keyK: { value: 0 },
      aspect: { value: aspect },
      key: { value: new THREE.Vector3(0, 0.55, 0.83) },
      bounce: { value: new THREE.Color(0, 0, 0) },
      lampRim: { value: new THREE.Color(0, 0, 0) },
      lampFill: { value: new THREE.Color(0, 0, 0) },
      lampDir: { value: new THREE.Vector2(0, 1) },
      front: { value: 0 },
      rect: { value: new THREE.Vector4() },
      black: { value: new THREE.Vector4() },
      white: { value: new THREE.Vector4() },
      cell: { value: new THREE.Vector4(0, 0, 1, 1) },
      idle: { value: new THREE.Vector4() },
      root: { value: new THREE.Vector2(...at(rig.root || [0.5, 0])) },
      chest: { value: new THREE.Vector3(...at(rig.chest || [0.5, 0.5]), rig.chest?.[2] || 1) },
      neck: { value: new THREE.Vector3(...at(rig.neck || [0.5, 2]), rig.neck?.[2] || 1) },
      edge: { value: new THREE.Vector2(...(rig.edge ? rig.edge.map((u) => (u - anchor[0]) * aspect) : [1e3, 1e3 + 1])) }
    };
    // Its pixels mark the stencil, so the shadows on the ground (its own, the cat's) stay off it (shade.js).
    const mark = spec.paint ? {} : { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp };
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, ...mark });
    const depthMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader: depthShader, colorWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(spec.height * (spec.flip ? -1 : 1), spec.height, spec.height);
    const depth = new THREE.Mesh(geo, depthMat);
    // Drawn before the splats in a live frame, so the painting in front covers them.
    mesh.renderOrder = depth.renderOrder = -1;
    // The depth pass rides on the colour mesh, so whatever turns or stretches
    // the picture moves its depth with it.
    mesh.add(depth);
    const holder = new THREE.Group();
    holder.add(mesh);
    // The shadow stands apart from the holder. A silhouette's lies on the
    // ground after the collision mesh's depth, so the furniture in front of it
    // covers it; a round one is drawn, over the cached painting, with the
    // standees' front layers, the figure itself after it.
    let shadow = null, shade = null;
    const [dark, deep] = SHADOW[spec.paint ? 'rider' : 'standee'];
    if (spec.shadow && !spec.paint && spec.shade !== false) {
      shade = makeShade({
        mapA: { value: tex }, rectA: U.cell, mirror: U.flip,
        fitA: { value: new THREE.Vector4(1 / aspect, 1, 0, 1) }, offA: { value: new THREE.Vector2(anchor[0], 1 - anchor[1]) }
      }, { height: 1, dark: SHADE.dark, contact: SHADE.contact, extra: { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc } });
      shade.U.depthSpread.value = SHADE.spread;
      this.scene.add(shade.mesh);
    } else if (spec.shadow) {
      shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x2a170c, transparent: true, depthWrite: false, opacity: dark }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.scale.set(spec.shadow, spec.shadow * deep, 1);
      shadow.renderOrder = 3;
      this.scene.add(shadow);
    }
    this.scene.add(holder);
    const seed = [...id].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) % 9973, 7) / 9973;
    const f = {
      // picture: the loaded image itself (the texture holds its cleaned pixels).
      id, spec, holder, mesh, depth, mat, depthMat, U, tex, picture, shadow, shade, dark: dark * (spec.shadowK ?? 1), aspect,
      start: Math.floor(seed * 1000),
      pos: V(...(spec.at || [0, 0, 0])),
      height: spec.height,
      quad: { x0: -anchor[0] * aspect - PAD, x1: (1 - anchor[0]) * aspect + PAD, y0: anchor[1] - 1 - PAD * 0.3, y1: anchor[1] + PAD },
      opacity: spec.hidden ? 0 : 1,
      want: spec.hidden ? 0 : 1,
      fadeRate: 3,
      flip: spec.flip ? -1 : 1,
      lookFlip: spec.flip ? -1 : 1,
      path: null,
      state: { travel: 0, phase: 0, speed: 0, lean: 0 },
      block: spec.block || null,
      // The room's light on it, eased toward what the painting shows.
      lit: !spec.paint && { feet: new THREE.Vector3(1, 1, 1), side: 0, at: -1, from: V(), key: new THREE.Vector3(0, 0.55, 0.83), keyK: 0, bounce: new THREE.Color(0, 0, 0), scene: new THREE.Color(1, 1, 1), toLight: new THREE.Vector3(0.5, 0.7, -0.4).normalize(), castK: SHADE.cast[0] },
      life: moves && Object.values(amount).some((v) => v > 0) && {
        rig, amount, seed,
        breath: (rig.lying ? 5.2 : 4.2) * (0.93 + 0.14 * seed),
        lean: new SecondOrder(0.3, 0.75, 0),
        head: new SecondOrder(0.45, 0.7, 0),
        leanTo: 0, headTo: 0, leanAt: 1 + 3 * seed, headAt: 2.5 - seed, rng: seed
      }
    };
    this.all.set(id, f);
    this.apply(f);
    return f;
  }

  get(id) { return this.all.get(id); }

  remove(id) {
    const f = this.all.get(id);
    if (!f) return;
    this.backdrop.forget(f);
    this.scene.remove(f.holder);
    for (const m of [f.shadow, f.shade?.mesh]) {
      if (!m) continue;
      this.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    f.mat.dispose();
    f.depthMat.dispose();
    f.tex.dispose();
    f.mesh.geometry.dispose();
    this.all.delete(id);
  }

  clear() { for (const id of [...this.all.keys()]) this.remove(id); }

  show(id, seconds = 0.8) { this.fade(id, 1, seconds); }
  hide(id, seconds = 0.8) { this.fade(id, 0, seconds); }
  fade(id, to, seconds) {
    const f = this.all.get(id);
    if (!f) return;
    f.want = to;
    f.fadeRate = seconds > 0 ? 1 / seconds : 1e6;
    if (seconds <= 0) f.opacity = to;
  }

  // Move along world points at a speed (units per second). Resolves on arrival.
  travel(id, points, speed, { ease = 0.6 } = {}) {
    const f = this.all.get(id);
    if (!f) return Promise.resolve();
    return new Promise((resolve) => {
      f.path = { points: points.map((p) => V(...p)), speed, ease, resolve, v: f.state.speed || 0 };
    });
  }

  // A point drawn on a standee, in the world: x across the picture (mirrored
  // with it), y up, z out of the picture toward the camera, in standee heights.
  // The standee turns to face the camera's position, so its own axes are used.
  pointOn(id, offset, camera) {
    const f = this.all.get(id);
    const yaw = Math.atan2(camera.position.x - f.pos.x, camera.position.z - f.pos.z);
    const right = V(Math.cos(yaw), 0, -Math.sin(yaw)), out = V(Math.sin(yaw), 0, Math.cos(yaw));
    // A tilted picture (spec.tilt) carries its points round its foot with it.
    const t = (f.spec.tilt ?? 0) * f.flip, c = Math.cos(t), n = Math.sin(t);
    const x = offset[0] * f.flip, y = offset[1];
    return f.pos.clone().addScaledVector(right, (x * c - y * n) * f.height).add(V(0, (x * n + y * c) * f.height, 0)).addScaledVector(out, offset[2] * f.height);
  }

  // Whether a point of a standee's card (the mesh's own uv) has paint under it in the drawing it
  // shows now, or within a fingertip of it.
  painted(f, uv) {
    const { data, width, height } = f.tex.image, c = f.U.cell.value;
    if (!data) return true;
    const x = (c.x + uv.x * c.z) * width, y = (c.y + uv.y * c.w) * height, m = Math.max(2, Math.round((height * c.w) / 40));
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const px = clamp(Math.floor(x + i * m), 0, width - 1), py = clamp(Math.floor(y + j * m), 0, height - 1);
      if (data[(py * width + px) * 4 + 3] > 60) return true;
    }
    return false;
  }

  // The world placement of a card a little larger than the standee's picture,
  // as a transform of the unit square: what the backdrop renders in its place.
  card(f) {
    const q = f.quad;
    f.holder.updateMatrixWorld(true);
    return f.mesh.matrixWorld.clone()
      .multiply(new THREE.Matrix4().makeTranslation((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, 0))
      .multiply(new THREE.Matrix4().makeScale(q.x1 - q.x0, q.y1 - q.y0, 1));
  }

  // Figures standing on the floor are obstacles the cat walks round.
  blockers() {
    const out = [];
    for (const f of this.all.values()) if (f.block && f.opacity > 0.5) out.push({ x: f.pos.x, z: f.pos.z, y: f.pos.y, r: f.block.r, h: f.block.h });
    return out;
  }

  apply(f) {
    f.holder.position.copy(f.pos);
    const visible = f.opacity > 0.01;
    f.holder.visible = visible;
    f.U.opacity.value = f.opacity;
    f.U.tint.value.copy(this.tint);
    if (f.lit) f.U.tint.value.multiply(f.lit.scene);
    // Lit by a light of its own (a torch at night), whatever the scene's tint: spec.tint, its colour.
    if (f.spec.tint) f.U.tint.value.fromArray(f.spec.tint);
    f.U.flip.value = f.flip;
    if (f.shadow) {
      f.shadow.position.set(f.pos.x, f.pos.y + 0.01, f.pos.z);
      f.shadow.material.opacity = f.dark * f.opacity;
    }
  }

  // Before each frame is drawn. `cached`: the frame shows the backdrop's
  // painting, so edges blend over it and its light wraps the silhouettes. A
  // standee with a front layer is drawn right over the painting (backdrop
  // UNDER), its shadow first, then the layer laid over it; fading, it blends
  // between itself under the layer and the bare painting. Otherwise a live
  // frame: hard edges, drawn before the splats so the splats in front cover
  // them, fading by leaving pixels out. A standee still waiting for its layer,
  // and a rider, is drawn over the painting, over everything while it fades.
  frame(cached) {
    const B = this.backdrop, S = this.shared;
    this.cached = cached;
    B.renderer.getDrawingBufferSize(S.buf.value);
    S.wrap.value = cached && !HARD ? this.wrapLevel : 0;
    for (const f of this.all.values()) {
      const L = cached && B.ready ? B.layer(f) : null;
      const fading = f.opacity < 0.995;
      const over = Boolean(f.spec.soft) || (fading && !L && (cached || Boolean(f.spec.paint)));
      f.mesh.renderOrder = over ? 40 : -1;
      f.mesh.layers.set(L ? UNDER : 0);
      f.depth.visible = !over && !(cached && fading);
      f.U.soft.value = (cached && !HARD) || over ? 1 : 0;
      f.U.front.value = L ? 1 : 0;
      if (L) {
        f.U.rect.value.copy(L.rect);
        f.U.black.value.copy(L.black);
        f.U.white.value.copy(L.white);
      }
      if (f.shadow) {
        f.shadow.visible = f.holder.visible;
        f.shadow.layers.set(L ? UNDER : 0);
        f.shadow.renderOrder = L ? -2 : 3;
      }
    }
  }

  // Breathing on a slow in-breath and a longer out-breath; the weight moves
  // from one foot to the other now and then and the head tips and settles,
  // each followed with second-order dynamics so it eases and slightly overshoots.
  live(f, dt, time) {
    const L = f.life, A = L.amount;
    if (STILL) {
      f.U.idle.value.set(0, 0, 0, L.rig.lying ? 0 : 1);
      return;
    }
    if (time >= L.leanAt) {
      // Weight onto the other foot, now and then back to both.
      L.leanTo = roll(L) < 0.2 ? 0 : -Math.sign(L.leanTo || 1) * (0.25 + 0.25 * roll(L)) * DEG;
      L.leanAt = time + 4 + 5 * roll(L);
    }
    if (time >= L.headAt) {
      L.headTo = roll(L) < 0.3 ? 0 : (roll(L) * 2 - 1) * 1.3 * DEG;
      L.headAt = time + 2.5 + 5 * roll(L);
    }
    const s = ((time / L.breath) + L.seed) % 1;
    const breath = s < 0.4 ? smooth(s / 0.4) : 1 - smooth(Math.min(1, (s - 0.4) / 0.48));
    const drift = Math.sin(time * 0.71 + L.seed * 20) * 0.08 * DEG;
    const lean = L.lean.update(dt, L.leanTo * (L.rig.sway ?? 1)) + drift;
    // The head keeps its eyes level against half the lean.
    const head = L.head.update(dt, L.headTo) - 0.5 * lean;
    f.U.idle.value.set(A.breathe * breath, L.rig.lying ? 0 : A.shift * lean, L.rig.lying ? 0 : A.tilt * head, L.rig.lying ? 0 : 1);
  }

  // The room's light on a standee, from the painting round it (the backdrop's
  // miniature of it): the floor just in front of its feet gives the shade and
  // colour they stand in, the room left and right of it which side is lit.
  // Looked up again when the painting or the standee's place changes, and
  // eased toward, except the first time.
  light(f, dt, camera) {
    const T = f.lit, P = this.probe, B = this.backdrop, h = f.height, U = f.U;
    if (T.at !== B.glances || !T.from.equals(f.pos)) {
      const right = V(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
      const toward = camera.position.clone().sub(f.pos).setY(0).normalize();
      if (!B.lightAt(f.pos.clone().addScaledVector(toward, 0.1 * h), P.floor)) return;
      const mid = f.pos.clone().setY(f.pos.y + 0.55 * h), half = (0.5 * f.aspect + 0.2) * h;
      B.lightAt(mid.clone().addScaledVector(right, -half), P.left);
      B.lightAt(mid.clone().addScaledVector(right, half), P.right);
      const l = lum(P.left), r = lum(P.right), g = Math.max(lum(P.floor), 0.04);
      const lean = clamp((3 * (r - l)) / Math.max(r + l, 0.1), -1, 1);
      // The brighter side models the figure's rounded edges now (the key, below), not a flat ramp.
      T.side = 0;
      T.key.set(0.9 * lean, 0.55, 0.5).normalize();
      T.keyK = KEY.base + KEY.lean * Math.abs(lean);
      T.feet.set(...['r', 'g', 'b'].map((c) => FEET.dark * (1 + FEET.colour * (clamp(P.floor[c] / g, 0.5, 1.8) - 1))));
      T.bounce.setRGB(...['r', 'g', 'b'].map((c) => BOUNCE * clamp(P.floor[c] / g, 0.5, 1.8) * clamp(g * 1.4, 0.25, 1)));
      // Its shadow falls away from the brighter side of the whole room and
      // toward the camera (the windows and lamps of these rooms are mostly
      // behind the figures), as the cat's (backdrop.lean).
      const room = B.lean?.() ?? lean;
      T.toLight.set(0.85 * room, 0.8, -0.42).normalize();
      T.castK = SHADE.cast[0] + SHADE.cast[1] * Math.abs(room);
      // The light of the whole picture, half its colour: the room's warmth or the night's blue on the figure.
      if (B.average?.(P.all)) {
        const sl = Math.max(lum(P.all), 0.04);
        T.scene.setRGB(...['r', 'g', 'b'].map((c) => 1 + SCENE * (clamp((0.5 * P.all[c] + 0.5 * sl) / sl, 0.6, 1.6) - 1)));
      }
      if (T.at < 0) dt = Infinity;
      T.at = B.glances;
      T.from.copy(f.pos);
    }
    const k = 1 - Math.exp(-3 * dt);
    U.side.value += (T.side - U.side.value) * k;
    U.key.value.lerp(T.key, k).normalize();
    U.keyK.value += (T.keyK - U.keyK.value) * k;
    U.bounce.value.lerp(T.bounce, k);
    U.feet.value.x += (T.feet.x - U.feet.value.x) * k;
    U.feet.value.y += (T.feet.y - U.feet.value.y) * k;
    U.feet.value.z += (T.feet.z - U.feet.value.z) * k;
  }

  update(dt, time, camera) {
    this.wrapLevel = this.cached ? damp(this.wrapLevel, 1, 3, dt) : 0;
    const camPos = camera.position;
    for (const f of this.all.values()) {
      if (f.opacity !== f.want) {
        const step = f.fadeRate * dt;
        f.opacity = Math.abs(f.want - f.opacity) <= step ? f.want : f.opacity + Math.sign(f.want - f.opacity) * step;
      }
      if (f.path) this.follow(f, dt, camPos);
      else f.state.speed = damp(f.state.speed, 0, 3, dt);
      if (f.life) this.live(f, dt, time);
      if (f.lit) this.light(f, dt, camera);
      const F = f.spec.frames;
      if (F) {
        // Each figure starts its loop at its own place, so two never move together.
        // A drawing can also be held (hold: its index) or played through once
        // from a moment (onceAt), stopping on its last.
        const i = f.hold != null ? f.hold : f.onceAt != null ? Math.min(F.n - 1, Math.max(0, Math.floor((time - f.onceAt) * F.fps))) : (Math.floor(time * F.fps) + f.start) % F.n;
        f.U.cell.value.set((i % F.cols) / F.cols, 1 - (Math.floor(i / F.cols) + 1) / F.rows, 1 / F.cols, 1 / F.rows);
      }
      // Stand upright, face the camera.
      f.mesh.rotation.y = Math.atan2(camPos.x - f.pos.x, camPos.z - f.pos.z);
      f.mesh.rotation.z = f.spec.tilt ?? 0;
      f.mesh.scale.set(f.height * f.flip, f.height, f.height);
      if (f.shade) this.shadeOf(f, dt, camPos);
      if (f.spec.paint) {
        const c = f.tex.userData.canvas;
        const g = c.getContext('2d');
        g.clearRect(0, 0, c.width, c.height);
        f.spec.paint(g, c.width, c.height, f, time);
        f.tex.needsUpdate = true;
      }
      if (f.path && f.state.speed > 0.01 && f.path.points[0] && RIGS[f.spec.src?.split('/').pop()]?.turns !== false) {
        // Face the way the figure moves across the screen, not across the world:
        // riding straight away from the camera still drifts toward the horizon.
        const a = f.pos.clone().project(camera), b = f.path.points[0].clone().project(camera);
        if (Math.abs(b.x - a.x) > 0.004) f.flip = Math.sign(b.x - a.x) * (f.spec.flip ? -1 : 1);
      }
      this.apply(f);
    }
  }

  // The silhouette's shadow, laid on the ground under the foot: where the
  // figure stands, or the ground it left on a hop (floorY), the drawing lifted
  // off it by as much. The room's light, or a lamp near enough, throws it.
  shadeOf(f, dt, camPos) {
    const S = f.shade, U = S.U, floor = f.floorY ?? f.pos.y, T = f.lit;
    U.rise.value = Math.max(0, f.pos.y - floor) / f.height;
    U.contact.value = SHADE.contact * f.opacity;
    layShade(S, tmp.set(f.pos.x, floor + SHADE.lift * f.height, f.pos.z), f.mesh.rotation.y, UP, SHADE.span, f.height, camPos);
    let castK = T ? T.castK : SHADE.cast[0];
    to.copy(T ? T.toLight : U.toLight.value);
    const L = f.lampOut;
    if (L?.k > 0.02 && L.at) {
      // The lamp's bearing in the card's frame: across it, up, toward the camera.
      const yaw = f.mesh.rotation.y, w = Math.min(1, 2 * L.k);
      lamp.copy(L.at).sub(tmp.set(f.pos.x, f.pos.y + 0.5 * f.height, f.pos.z)).normalize();
      lamp.set(lamp.x * Math.cos(yaw) - lamp.z * Math.sin(yaw), Math.max(SHADE.low, lamp.y), lamp.x * Math.sin(yaw) + lamp.z * Math.cos(yaw)).normalize();
      to.lerp(lamp, w).normalize();
      castK = Math.max(castK, SHADE.lamp * w);
    }
    const k = 1 - Math.exp(-3 * dt);
    U.toLight.value.lerp(to, k).normalize();
    U.castK.value += (castK * f.opacity - U.castK.value) * k;
    S.mesh.visible = f.holder.visible;
  }

  follow(f, dt, camPos) {
    const P = f.path;
    const target = P.points[0];
    if (!target) {
      f.path = null;
      P.resolve();
      return;
    }
    const last = P.points.length === 1;
    const d = target.clone().sub(f.pos);
    const dist = d.length();
    const want = last ? Math.min(P.speed, dist * 2.2 + 0.05) : P.speed;
    P.v = damp(P.v, want, 1 / Math.max(P.ease, 0.05), dt);
    const step = Math.min(dist, P.v * dt);
    if (dist > 1e-6) f.pos.addScaledVector(d, step / dist);
    // Which way the rider is seen: from the side while crossing the view,
    // from behind once the road leads away from the camera.
    if (dist > 1e-6 && camPos) {
      const dir = V(d.x, 0, d.z).normalize();
      f.dir = dir;
      const away = dir.dot(V(f.pos.x - camPos.x, 0, f.pos.z - camPos.z).normalize());
      if (away > 0.8) f.state.view = 'rear';
      else if (away < 0.6) f.state.view = 'side';
    }
    f.state.speed = P.v;
    f.state.travel += step;
    if (dist - step < 0.01) {
      P.points.shift();
      if (!P.points.length) {
        f.path = null;
        P.resolve();
      }
    }
  }
}
