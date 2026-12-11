// A hand-drawn cat on the 3D stage. The 2D game's frame strips are drawn on a
// card that stands upright on the cat's spot and turns to the camera: the
// scene's perspective sizes it, a depth copy of it lets furniture in front
// hide it, the game's own contact shadow lies under it, and it takes the
// room's light the way the painted standees of Wu and Lin do (the floor's
// shade on its feet, the brighter side of the room on its near flank, the
// room's light round its outline). It answers to the same calls as the Tripo
// cat (root, animate), so the six-act game drives it unchanged.
//
// Which drawing shows:
// - the view: the way the body points against the camera picks the nearest
//   of the views the pose is drawn from, and the card turns toward the body's
//   heading as far as a real cat would be foreshortened (VIEW);
// - a change of posture (standing, sitting, lying) plays the clip that links
//   the two, either way (the route);
// - a gait advances by the ground covered, so the paws stay put at any pace,
//   and starts and stops on the drawings nearest to standing still;
// - a jump's drawings follow the jump's own phase (gather, flight, landing);
// - between two clips' drawings that nothing links, and inside a slow loop,
//   a short dissolve;
// - the head turns about the collar toward what the cat looks at.
import * as THREE from 'three';
import { makeShade, layShade } from './shade.js';

// The strips each age draws with, by view. Young cats use the grown cat's.
const SETS = {
  adult: {
    side: { walk: 'walk', run: 'run', idle: 'idle', jump: 'jump', sit: 'sit', lick: 'lick', stretch: 'stretch', curl: 'curl', tap: 'tap', lookup: 'lookup', shiver: 'shiver', collapse: 'collapse' },
    front: { walk: 'walk-front', run: 'walk-front', idle: 'idle-front' },
    back: { walk: 'walk-back', run: 'walk-back', idle: 'idle-back' }
  },
  kitten: {
    side: { walk: 'kwalk', run: 'krun', idle: 'kidle', jump: 'kjump', sit: 'kidle', tap: 'kpaw', curl: 'kidle', lick: 'kidle', stretch: 'kidle', crawl: 'kcrawl' },
    front: { walk: 'kwalk-front', run: 'kwalk-front', idle: 'kidle-front' },
    back: { walk: 'kwalk-back', run: 'kwalk-back', idle: 'kidle-back' }
  }
};
// The high-frame drawings (sprites/atlas/) come with their cards
// (sprites/actions.json, copied into the atlas index by tools/pack_atlas.py):
// which age, view and poses an action draws, its stride, its size against the
// others, the frame it holds standing still, the clip that leads into it. So
// a new action is a card and a pack; nothing here names a clip. A pose found
// in the cast (below, built from the cards) is drawn from the atlas; anything
// else still from the strips above.
// Five views are drawn: from the side, three-quarter from the front and from
// the back ("front" and "back"), and full on ("toward" and "away"). The side
// gaits were filmed with the camera still and the cat really crossing the
// picture, so their strides are the ones the paws make on the floor. The
// other walks are drawn ones (twelve drawings and their in-betweens): filmed
// from the front the cat's face came out a stranger's, long in the muzzle and
// small in the eye, so nothing that shows its face is taken from film without
// the reference sheet's front view beside it.
const STANDING = new Set(['idle', 'walk', 'run']);
// A jump's three parts in an old strip's frames (first and last of each); an atlas action's are on its card.
const JUMP = { jump: { gather: [1, 2], air: [3, 5], land: [6, 7] }, kjump: { gather: [0, 1], air: [2, 3], land: [4, 5] } };
// The standing cat is this tall in the model's own units (catlook.js HEIGHT),
// and a strip's "h" is that height in its pixels; under the ground line every
// frame keeps this many pixels of margin (tools/sprites.py).
const STAND = 0.7, MARGIN = 4;
// The card reaches this far below the paws (model units), for a squash.
const BELOW = 0.04;
const GAITS = new Set(['walk', 'run', 'gallop', 'crawl', 'shiver']);
// Poses that lie or sit: their whole underside gives into something soft.
const LYING = new Set(['curl', 'sit', 'collapse', 'knead', 'lick', 'stretch']);
// The pace (speed over the cat's size) where the run takes over from the
// walk: between the walking and running speeds of each age (story.js STAGES),
// a grown cat's 0.42 and 1.0, a kitten's 0.51 and 0.79.
const RUN_PACE = { adult: 0.78, young: 0.78, kitten: 0.65 };
// Which drawing a heading takes, and how far its card turns with the body.
// A heading is an angle from straight across the screen: 0 across, a quarter
// turn toward the camera or away from it. The views are places on that wheel
// (`at`, the angle each one's drawing faces): the side, three-quarter from
// the front and from the back ("front", "back"), and full on ("toward",
// "away"). The cat takes the nearest view its pose is drawn from, so a pose
// drawn from fewer shares them out wider and a new view needs only its card.
// `hold` keeps the view it has near a boundary, so it does not flicker, and
// the side trot counts `runSide` nearer than it is (the trot is only drawn
// from the side). The card then turns from square to the camera by what is
// left between its drawing's angle and the heading, up to `turn`: a turned
// card is a flat drawing seen at an angle, and much past twenty degrees it
// reads as a squashed cat. A pose drawn from one view turns only a little
// (`posed`).
const VIEW = { hold: 0.14, runSide: 0.42, at: { side: 0, front: Math.PI / 4, back: -Math.PI / 4, toward: Math.PI / 2, away: -Math.PI / 2 }, turn: 0.4, posed: 0.26 };
// The floor's shade on the paws (as the standees: how dark at the soles, how
// much of the floor's colour, how high in model units) and the side light.
const FEET = { dark: 0.78, colour: 0.3, reach: 0.11 }, SIDE = 0.14;
// The room's light on the whole cat, from the floor round it: brighter in the
// sun, darker in the shade, a little of its colour; and the colour of the
// whole picture's light (SCENE), so the grey fur takes the room's warmth.
const ROOM = { colour: 0.35, lo: 0.72, hi: 1.02 }, SCENE = 0.5;
// The key light's modelling on the drawing's rounded edges (fraction), and the
// floor's light thrown up onto the belly and legs.
const KEY = { base: 0.18, lean: 0.2 }, BOUNCE = 0.12;
// The shadow from the drawing: how dark the contact under the paws and the
// cast along the key light may get, and its colour (a warm dark, multiplied
// into the floor so the painting's own colour stays under it).
// How much of the drawing's width counts as solid against furniture (the
// tail's last wisp may brush past).
const SPAN = 0.9;
// A lamp near it (game.js lampLight) throws the cast away from the lamp, as
// the standees' (figures.js): as dark as `lamp` at the lamp's full strength,
// never from lower than `low`.
const SHADE = { contact: 0.85, cast: [0.24, 0.32], lamp: 0.35, low: 0.55, dark: [0.4, 0.3, 0.25], span: 3.4 };
// A slow loop holds each drawing and dissolves into the next over its last
// moments (seconds); a change of pose or view dissolves as quickly.
const DISSOLVE = 0.12;
// And between two clips' drawings that no clip links (seconds).
const SOFT = 0.1;
// The head turned toward what the cat looks at (motion.look), on a drawing
// whose collar the pack found (its card's neck): up to `up` and down to
// `down` (radians), only for what lies ahead of the drawn face (fully within
// `ahead[1]` of it, not at all past `ahead[0]`), seen from a point `eye` of
// the way from the neck toward the head; eased by a spring of rate `k`. What
// turns whole is the drawing within `reach` times the head's own reach (the
// pack's neckReach, to the ear tips) of the neck.
const NECK = { up: 0.31, down: 0.24, ahead: [Math.cos(1.92), Math.cos(1.57)], k: 7, eye: 0.3, reach: 1.05 };
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// Measurement knob: oldlook draws the cat as before the room's light and the
// drawing's shadow (to compare).
const OLD_LOOK = new URLSearchParams(location.search).has('oldlook');
// Drawings not yet approved are packed in a group of their own, loaded only when the address asks for them.
const ALWAYS = ['core', ...(new URLSearchParams(location.search).has('preview') ? ['preview'] : [])];
const clamp = THREE.MathUtils.clamp;

// The depth the card is drawn at is pulled toward the camera along each
// pixel's own ray (the picture does not move): by about half a body, so the
// near flank of a real cat would be there, and a bump of the coarse
// collision floor never cuts the paws.
const vertexShader = `
  uniform float pull;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 v = modelViewMatrix * vec4(position, 1.0);
    v.xyz *= max(0.0, 1.0 - pull / length(v.xyz));
    gl_Position = projectionMatrix * v;
  }`;
// Where a point of the card (model units from the paws) falls in a frame:
// fit = (1 / frame width, 1 / frame height, -, mirror), off = where the paws'
// spot falls in it (u, v).
// The head turns about the neck: neck.xy the pivot (model units from the
// paws, as drawn), neck.zw the way the head lies from it, as long as the
// reach of what turns whole (it fades out over a third more). What lies on
// the head's side of the collar is drawn from where it was before the turn
// (by bend, up positive); the turn fades in across the collar, so the neck
// bends rather than breaks.
const look = `
  uniform sampler2D mapA, mapB;
  uniform vec4 rectA, rectB, fitA, fitB, neckA, neckB;
  uniform vec2 offA, offB;
  uniform vec3 card;
  uniform float mixB, bend;
  varying vec2 vUv;
  vec2 bent(vec2 d, vec4 n) {
    float R = length(n.zw);
    if (bend == 0.0 || R == 0.0) return d;
    // Across the collar (toward the head) and along it (toward the throat), in reaches. Toward the
    // throat the turn starts higher: the bell hangs there and stays as drawn.
    vec2 r = d - n.xy, h = n.zw / R, u = vec2(h.y, -h.x) * sign(h.x);
    float lo = 0.02 + 0.35 * max(0.0, dot(r, u) / R);
    float k = smoothstep(lo, lo + 0.18, dot(r, h) / R) * (1.0 - smoothstep(R, 1.3 * R, length(r)));
    float t = bend * k * sign(n.z), c = cos(t), s = sin(t);
    return n.xy + vec2(c * r.x + s * r.y, c * r.y - s * r.x);
  }
  vec2 at(vec4 fit, vec2 off, vec4 n) {
    vec2 w = vec2((vUv.x - 0.5) * card.x, vUv.y * card.y - card.z);
    vec2 d = bent(vec2(w.x * fit.w, w.y), n);
    return vec2(d.x * fit.x + off.x, d.y * fit.y + off.y);
  }
  vec4 take(sampler2D m, vec4 rect, vec2 uv) {
    float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    return texture2D(m, rect.xy + clamp(uv, 0.0, 1.0) * rect.zw, -0.15) * inside;
  }
  // Cover of the drawing a little way off this pixel (model units), in the frame shown.
  float coverAt(vec2 shift) {
    vec2 w = vec2((vUv.x - 0.5) * card.x, vUv.y * card.y - card.z) + shift;
    vec2 d = bent(vec2(w.x * fitA.w, w.y), neckA);
    return take(mapA, rectA, vec2(d.x * fitA.x + offA.x, d.y * fitA.y + offA.y)).a;
  }
  vec4 both() {
    vec4 a = take(mapA, rectA, at(fitA, offA, neckA)), b = take(mapB, rectB, at(fitB, offB, neckB));
    return mix(vec4(a.rgb * a.a, a.a), vec4(b.rgb * b.a, b.a), mixB);
  }
  // On something soft (a duvet, a sofa, snow) the cat lies in it, not on it:
  // the card stands lower by sink.x and what is under the surface's line does
  // not show; the line is soft (sink.y) and, in snow, uneven (sink.z). Model units.
  uniform vec3 sink;
  float buried() {
    if (sink.x <= 0.0) return 0.0;
    float up = vUv.y * card.y - card.z, x = (vUv.x - 0.5) * card.x;
    float n = sin(x * 31.0) * 0.5 + sin(x * 73.0 + 1.7) * 0.3 + sin(x * 157.0 + 0.6) * 0.2;
    return 1.0 - smoothstep(-sink.y, sink.y, up - sink.x - sink.z * n);
  }`;
const fragmentShader = `
  uniform float opacity, soft, side, mirror, wrap, snow, keyK;
  uniform vec4 feet;
  uniform vec3 tint, key, bounce, lampRim, lampFill;
  uniform vec2 lampDir;
  uniform vec3 lift;
  uniform sampler2D paint;
  uniform mat3 M;
  uniform vec2 cur, base, buf;
  ${look}
  void main() {
    vec4 c = both();
    float a = c.a * (1.0 - buried());
    vec3 e = linearToOutputTexel(vec4(c.rgb / max(c.a, 1e-4) * tint, 1.0)).rgb;
    // Blacks at the room's darkest tone (figures.js).
    e = lift + e * (1.0 - lift);
    // The paws stand in the floor's shade, in its colour; the brighter side
    // of the room lights the near flank.
    float up = vUv.y * card.y - card.z;
    e *= mix(vec3(1.0), feet.rgb, 1.0 - smoothstep(0.0, feet.a, up - sink.x));
    // Where it presses into something soft, the fur just above is in its own dent's shade.
    if (sink.x > 0.0) e *= mix(0.72, 1.0, smoothstep(0.0, 0.085, up - sink.x));
    // The room's key light on a body with volume: the drawing's outline read
    // as a pillow (its matte, blurred, gives the slope), lit from where the
    // room is brightest. Flat fur inside keeps its own drawn light; the edges
    // turned to the light catch it, the far ones fall into shade.
    if ((keyK > 0.0 || lampRim.r + lampRim.g > 0.0) && a > 0.02) {
      float r = 0.04;
      float gx = (coverAt(vec2(r, 0.0)) - coverAt(vec2(-r, 0.0))) + 0.5 * (coverAt(vec2(2.0 * r, 0.0)) - coverAt(vec2(-2.0 * r, 0.0)));
      float gy = (coverAt(vec2(0.0, r)) - coverAt(vec2(0.0, -r))) + 0.5 * (coverAt(vec2(0.0, 2.0 * r)) - coverAt(vec2(0.0, -2.0 * r)));
      vec3 n = normalize(vec3(-gx * mirror, -gy, 0.9));
      e *= 1.0 + keyK * dot(n.xy, key.xy);
      // A lamp near it (game.js lampLight) catches the edges turned toward it, in its colour.
      float f = max(0.0, dot(n.xy, lampDir));
      e = 1.0 - (1.0 - e) * (1.0 - lampRim * f * f);
    }
    // ... and what of it falls on the near side, flat.
    e = 1.0 - (1.0 - e) * (1.0 - lampFill);
    // Light thrown up from the floor onto the belly and legs, in its colour.
    e = 1.0 - (1.0 - e) * (1.0 - bounce * (1.0 - smoothstep(0.0, 0.3, up)));
    if (snow > 0.001 && a > 0.5) {
      // Snow settles on what faces up: fur with nothing just above it (the
      // back, the head, the top of the tail), thicker as more falls, in soft
      // clumps (smooth noise: square cells read as a jagged white line), and
      // in the night's own light, not a white of its own.
      vec2 q = vec2(vUv.x * card.x, vUv.y * card.y) * 34.0;
      vec2 qi = floor(q), qf = fract(q);
      qf = qf * qf * (3.0 - 2.0 * qf);
      float h00 = fract(sin(dot(qi, vec2(12.9898, 78.233))) * 43758.5453), h10 = fract(sin(dot(qi + vec2(1.0, 0.0), vec2(12.9898, 78.233))) * 43758.5453);
      float h01 = fract(sin(dot(qi + vec2(0.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453), h11 = fract(sin(dot(qi + vec2(1.0, 1.0), vec2(12.9898, 78.233))) * 43758.5453);
      float n = mix(mix(h00, h10, qf.x), mix(h01, h11, qf.x), qf.y);
      float d = mix(0.01, 0.055, snow) * (0.55 + 0.7 * n);
      float open = 1.0 - max(coverAt(vec2(0.0, d)), coverAt(vec2(0.012, d * 0.7)) * 0.7);
      float lie = smoothstep(0.25, 0.9, open) * smoothstep(0.0, 0.25, snow);
      vec3 white = linearToOutputTexel(vec4(min(vec3(1.0), vec3(0.94, 0.96, 1.0) * tint * 1.25) * (0.88 + 0.12 * n), 1.0)).rgb;
      e = mix(e, white, lie * 0.92);
    }
    if (wrap > 0.0) {
      // Light wrap, over the cached painting: where the room behind is
      // bright its light spills over the outer pixel or two, screened.
      vec3 r = M * vec3((gl_FragCoord.xy / buf * 2.0 - 1.0) * cur, -1.0);
      vec2 uv = (r.xy / -r.z) / base * 0.5 + 0.5;
      float rim = smoothstep(0.85, 0.35, a) * wrap;
      vec3 room = textureLod(paint, uv, 4.0).rgb;
      // Only a breath of it: on the drawing's dark outline more reads as a pale line round the cat.
      e = mix(e, 1.0 - (1.0 - e) * (1.0 - room), rim * 0.06 * smoothstep(0.3, 0.75, dot(room, vec3(0.2126, 0.7152, 0.0722))));
    }
    // Over the cached painting the edge blends; in a live frame the splats
    // behind are drawn after the cat, so the edge is cut at half cover.
    // Only what shows of the cat marks the stencil that keeps the floor's
    // shadow off it: the nearly clear fringe round it must not, or a ring of
    // unshadowed floor shines round the cat like a pale outline.
    if (soft < 0.5 ? a < 0.5 : a < 0.3) discard;
    // Drawn larger than its pixels, the drawing's soft matte would show the
    // floor through a wide band round it (a halo): the edge is cut at half
    // cover and anti-aliased over about a screen pixel and a half instead.
    float edge = clamp((a - 0.5) / max(fwidth(a) * 1.5, 1e-3) + 0.5, 0.0, 1.0);
    a = (soft < 0.5 ? 1.0 : mix(a, edge, smoothstep(0.02, 0.06, fwidth(a)))) * opacity;
    gl_FragColor = vec4(e * a, a);
  }`;
const depthShader = `
  ${look}
  void main() {
    if (both().a * (1.0 - buried()) < 0.5) discard;
    gl_FragColor = vec4(0.0);
  }`;

export async function makeSpriteCat({ base = 'sprites/', camera, backdrop, figures }) {
  const meta = await (await fetch(base + 'sprites.json')).json();
  const loader = new THREE.TextureLoader();
  const strips = {};
  const wanted = new Set(Object.values(SETS).flatMap((s) => Object.values(s).flatMap((v) => Object.values(v))));
  await Promise.all([...wanted].filter((n) => meta[n]).map(async (name) => {
    const tex = await loader.loadAsync(`${base}${name}.webp`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const m = meta[name];
    // Card size of a frame in model units, from the strip's standing height.
    const hh = STAND * (m.fh / m.h);
    strips[name] = { name, tex, ...m, face: m.face ?? 1, hh, ww: hh * (m.fw / m.fh), jump: JUMP[name] };
  }));

  // The atlas: pages of trimmed frames, each placed by its offset from the paws.
  // The atlas: pages of trimmed frames, each placed by its offset from the
  // paws, packed by group (tools/pack_atlas.py). The core group is loaded at
  // once; a chapter asks for the others it uses (need) and the rest are let
  // go, so a phone holds only a few pages at a time.
  const views = () => Object.fromEntries(Object.keys(VIEW.at).map((v) => [v, {}]));
  const CAST = { adult: views(), kitten: views() };
  // How the cat is settled when a pose is drawn (stand unless its card says sit or lie), and the clips
  // that lead from one posture to another.
  const POSTURE = { adult: {}, kitten: {} }, LINKS = { adult: {}, kitten: {} };
  // Young cats are drawn as the grown cat.
  const cast = (age) => CAST[age === 'kitten' ? 'kitten' : 'adult'];
  // (A published page names the index by its content, window.__atlas, so it is never read with another packing's pages: tools/stamp.py.)
  const atlas = await fetch(base + 'atlas/' + (window.__atlas ?? 'cat.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const pages = [], ready = new Set(), loading = new Map();
  const groupPages = atlas?.groups ?? (atlas ? { core: atlas.pages.map((_, i) => i) } : {});
  // The page size, known before a page loads (all are 2048 wide; a group's last may be shorter).
  const pageSize = (i) => pages[i]?.image ? [pages[i].image.width, pages[i].image.height] : [2048, 2048];
  async function loadGroup(g) {
    if (ready.has(g)) return;
    if (!loading.has(g)) loading.set(g, Promise.all((groupPages[g] || []).map(async (i) => {
      const tex = await loader.loadAsync(base + 'atlas/' + atlas.pages[i]);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      pages[i] = tex;
    })).then(() => { ready.add(g); loading.delete(g); }));
    return loading.get(g);
  }
  function dropGroup(g) {
    if (!ready.has(g)) return;
    for (const i of groupPages[g] || []) { pages[i]?.dispose(); pages[i] = null; }
    ready.delete(g);
  }
  if (atlas) {
    await Promise.all(ALWAYS.map(loadGroup));
    for (const [name, a] of Object.entries(atlas.actions)) {
      // Model units per atlas pixel (an action packed with more pixels, res, has smaller ones).
      const k = (STAND / (atlas.unit * (a.res ?? 1))) * (a.size ?? 1);
      const frames = a.frames.map(([page, x, y, w, h, ox, oy], i) => {
        const fw = w * k, fh = h * k, x0 = ox * k, y0 = -(oy + h) * k;
        // Its neck (tools/pack_atlas.py: the pivot, the head's way in degrees), as the shader takes it.
        const nk = a.neck?.[i], ang = nk && THREE.MathUtils.degToRad(nk[2]), reach = NECK.reach * (a.neckReach ?? 0) * k;
        const neck = nk ? [nk[0] * k, -nk[1] * k, Math.cos(ang) * reach, Math.sin(ang) * reach] : null;
        // The page's texture is read when the frame is shown (it may have been let go and loaded again).
        return { page, px: [x, y, w, h], fw, fh, x0, y0, half: Math.max(Math.abs(x0), Math.abs(x0 + fw)), top: y0 + fh, neck };
      });
      // A measured gait (tools/root_motion.py): how far along the cycle each
      // drawing's planted paws have been carried, in standing heights.
      let root = null;
      if (a.adv) {
        const R = [0];
        for (const v of a.adv) R.push(R[R.length - 1] + (v * (a.size ?? 1)) / (atlas.unit * (a.res ?? 1)));
        root = { R, total: R[R.length - 1] };
      }
      // Its stride: measured (root), or its card's (a three-quarter walk steps at the side walk's own
      // rate, so it takes that walk's measured stride; runStride when it serves the run, a little brisker).
      strips[name] = { name, atlas: true, group: a.group ?? 'core', frames, n: frames.length, fps: a.fps, loop: a.loop, stride: root ? root.total : a.stride, runStride: a.runStride, root, face: a.face ?? 1, jump: a.jump, hold: a.hold, join: a.join, marks: a.marks ?? {} };
      const age = a.age ?? 'adult';
      // The cast: which action draws a pose, for each age and view. And what a pose is, from what draws it.
      for (const pose of a.as ?? []) {
        CAST[age][a.view ?? 'side'][pose] = name;
        // A walk that also draws standing still (the frame its card holds) does not make standing a gait.
        if (a.gait && !(pose === 'idle' && a.hold !== undefined)) GAITS.add(pose);
        if (a.lying) LYING.add(pose);
        if (a.posture && (a.view ?? 'side') === 'side') POSTURE[age][pose] = a.posture;
      }
      // A clip that takes the cat from one posture to another (its card's link: the frame of each), played either way.
      if (a.link) {
        const [[p, fp], [q, fq]] = Object.entries(a.link);
        ((LINKS[age][p] ??= {})[q] = { name, a: fp, b: fq });
        ((LINKS[age][q] ??= {})[p] = { name, a: fq, b: fp });
      }
    }
  }
  // A drawing to use now: an atlas action only once its group is in.
  const has = (name) => { const s = name && strips[name]; return s && (!s.atlas || ready.has(s.group)) ? s : null; };

  const P = figures.shared;
  const U = {
    mapA: { value: null }, mapB: { value: null },
    rectA: { value: new THREE.Vector4() }, rectB: { value: new THREE.Vector4() },
    fitA: { value: new THREE.Vector4() }, fitB: { value: new THREE.Vector4() },
    neckA: { value: new THREE.Vector4() }, neckB: { value: new THREE.Vector4() }, bend: { value: 0 },
    offA: { value: new THREE.Vector2() }, offB: { value: new THREE.Vector2() },
    card: { value: new THREE.Vector3() },
    mixB: { value: 0 }, opacity: { value: 1 }, soft: { value: 0 }, pull: { value: 0 }, snow: { value: 0 },
    key: { value: new THREE.Vector3(0, 0.55, 0.83) }, keyK: { value: 0 }, bounce: { value: new THREE.Color(0, 0, 0) },
    lampRim: { value: new THREE.Color(0, 0, 0) }, lampFill: { value: new THREE.Color(0, 0, 0) }, lampDir: { value: new THREE.Vector2(0, 1) },
    tint: { value: new THREE.Color(1, 1, 1) },
    feet: { value: new THREE.Vector4(1, 1, 1, FEET.reach) },
    side: { value: 0 }, mirror: { value: 1 }, sink: { value: new THREE.Vector3() },
    // The backdrop's painting and its remap, lent through the standees.
    paint: P.paint, M: P.M, cur: P.cur, base: P.base, buf: P.buf, wrap: P.wrap, lift: P.lift
  };
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  // Marks its pixels in the stencil, so the floor's shadow stays off the paws (catlook.js OFF_CAT).
  const mark = { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, ...mark });
  const depthMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader: depthShader, colorWrite: false, side: THREE.DoubleSide });
  const card = new THREE.Mesh(geo, mat);
  // The floor's shadow from the drawing (shade.js; the game lays it on the ground under the card),
  // kept off the cat itself by the stencil its own pixels mark.
  const S = makeShade({ mapA: U.mapA, rectA: U.rectA, fitA: U.fitA, offA: U.offA, mirror: U.mirror }, {
    height: STAND, dark: SHADE.dark, contact: SHADE.contact,
    extra: { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc }
  });
  const shade = S.mesh, SU = S.U;
  const depth = new THREE.Mesh(geo, depthMat);
  // Before the splats in a live frame, like the standees, so the painting in front covers it.
  card.renderOrder = depth.renderOrder = -1;
  card.frustumCulled = depth.frustumCulled = false;
  card.add(depth);
  // The edge blends only over the cached painting (known as the frame is drawn).
  card.onBeforeRender = () => { U.soft.value = figures.cached ? 1 : 0; };
  const root = new THREE.Group();
  root.add(card);
  // The snow lying on the cat is the game's (catSnow), drawn by the card.
  root.userData.look = { snow: U.snow, fur: new THREE.Color(), ground: null };

  // side: which way the body points across the screen, and so the drawing's
  // mirroring; squash: a landing's.
  const st = { view: 'side', side: 1, turn: 0, pose: 'idle', posture: 'stand', kept: 0, gait: null, fade: null, hard: false, cut: false, needSide: false, sideWait: 0, strip: null, frame: 0, t: 0, cycle: 0, last: null, squash: 0, wasAir: false, litAt: -1 };
  const here = new THREE.Vector3(), cam = new THREE.Vector3(), tmp = new THREE.Vector3();
  const qParent = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
  const probe = { floor: new THREE.Color(), left: new THREE.Color(), right: new THREE.Color() };
  const feetTo = new THREE.Vector3(1, 1, 1), room = new THREE.Color(1, 1, 1), roomTo = new THREE.Color(1, 1, 1);
  const keyTo = new THREE.Vector3(0, 0.55, 0.83), bounceTo = new THREE.Color(0, 0, 0), lightTo = new THREE.Vector3(0.3, 0.8, -0.42).normalize();
  let castTo = SHADE.cast[0];
  // Where the card stands on the floor this frame (for the shadow), and the floor's frame there.
  const span = { dir: new THREE.Vector3(1, 0, 0), a: 0, b: 0 };
  const lay = { x: 0, z: 0, yaw: 0, scale: 1 };
  probe.all = new THREE.Color();
  let sideTo = 0, keyKTo = 0;

  // Which drawing the body's heading takes, seen from the camera (VIEW), and
  // to which side of the screen it faces; then how far the card turns from
  // square to the camera so the drawing faces the way the body does: from the
  // way the drawing faces on a square card (across the screen, swung toward
  // the camera or away from it by the view's own angle) to the heading.
  function view(heading, pose, dt, age) {
    const dx = here.x - cam.x, dz = here.z - cam.z, d = Math.hypot(dx, dz) || 1;
    const fx = -Math.sin(heading), fz = -Math.cos(heading);
    const away = (fx * dx + fz * dz) / d, across = (fx * -dz + fz * dx) / d;
    st.away = away;
    st.across = across;
    const was = st.view, wasSide = st.side;
    // Toward the camera (positive) or away, as an angle from straight across.
    const lean = Math.asin(clamp(-away, -1, 1));
    let nearest = 'side', least = Infinity, drawnFrom = 0;
    for (const v in VIEW.at) {
      if (v !== 'side' && (OLD_LOOK || !drawn(age, v, pose))) continue;
      drawnFrom += 1;
      const off = Math.abs(lean - VIEW.at[v]) - (v === st.view ? VIEW.hold : 0) - (v === 'side' && pose === 'run' ? VIEW.runSide : 0);
      if (off < least) (nearest = v), (least = off);
    }
    st.view = nearest;
    const round = drawnFrom > 1;
    if (Math.abs(across) > 0.1) st.side = Math.sign(across);
    // The drawing's facing on a square card: across the screen (x) swung toward the camera (n) by the view's angle.
    const nx = -dx / d, nz = -dz / d, at = VIEW.at[st.view], c = Math.cos(at), sn = Math.sin(at);
    const ax = c * st.side * nz + sn * nx, az = -c * st.side * nx + sn * nz;
    // Turning about the vertical takes (x, z) to (x cos b + z sin b, z cos b - x sin b).
    const want = Math.atan2(az * fx - ax * fz, ax * fx + az * fz);
    const reach = round ? VIEW.turn : VIEW.posed;
    const to = OLD_LOOK ? 0 : clamp(want, -reach, reach);
    // A new drawing is put down already turned; the same one turns with the body.
    // A change of drawing that cuts: the mirror flipping, and the side view giving way to a three-quarter one
    // or back (a long cat and a short one do not blend). Between a three-quarter view and the full one it dissolves.
    st.cut = st.side !== wasSide || (st.view !== was && (st.view === 'side' || was === 'side'));
    st.turn = st.view !== was || st.side !== wasSide ? to : st.turn + (to - st.turn) * (1 - Math.exp(-10 * dt));
    // What is left between the way the drawing faces, card turned, and the way the body does.
    st.off = want - st.turn;
  }

  function pick(motion, age) {
    if (motion.act && (has(cast(age).side[motion.act]) || SETS[age === 'kitten' ? 'kitten' : 'adult'].side[motion.act])) return motion.act;
    if (motion.jump !== undefined) return 'jump';
    if ((motion.wiggle ?? 0) > 0.02) return 'gather';
    if ((motion.rest ?? 0) > 0.3 && motion.curl) return 'curl';
    if ((motion.reach ?? 0) > 0.3) return 'tap';
    if ((motion.rest ?? 0) > 0.3) return 'sit';
    const pace = motion.pace ?? 0;
    // Creeping low (the timid kitten) and the cold walk are gaits of their own.
    if (pace > 0.05 && motion.crawl) return 'crawl';
    if (pace > 0.05 && motion.shiver) return 'shiver';
    // The full run (a gallop) is asked for (the long run of chapter 5); it has a drawing only for the grown cat.
    if (pace > 0.05 && motion.gallop && age !== 'kitten' && has(CAST.adult.side.gallop)) return 'gallop';
    // Walk or trot goes by the pace it has kept lately (a step checked by a bowl it brushes past is not a change
    // of gait), and once trotting it keeps to the trot till it has clearly slowed.
    if (pace > 0.05) return st.kept > (RUN_PACE[age] ?? RUN_PACE.adult) * (st.gait === 'run' ? 0.8 : 1) ? 'run' : 'walk';
    const k = motion.idle?.kind;
    if (k === 'sit' || k === 'yawn') return 'sit';
    if (k === 'loaf') return 'curl';
    if (k === 'lick' || k === 'stretch') return k;
    return 'idle';
  }

  // Whether a pose is drawn from a view at this age: an atlas action whose group is in, or an old strip.
  const drawn = (age, v, pose) => Boolean(has(cast(age)[v]?.[pose]) || strips[SETS[age === 'kitten' ? 'kitten' : 'adult'][v]?.[pose]]);

  function stripFor(pose, age) {
    const drawn = has(cast(age)[st.view]?.[pose]);
    if (drawn) return drawn;
    const set = SETS[age === 'kitten' ? 'kitten' : 'adult'];
    const name = pose === 'gather' ? set.side.jump : set[st.view]?.[pose] ?? set.side[pose] ?? set.side.idle;
    return strips[name] || strips[set.side.idle];
  }

  // ---- the route
  // A change of posture is played, not cut: from standing to sitting the cat
  // sits down through its own drawings, and gets up through them again, at
  // whatever point it had reached when asked. The route is what is still to
  // be shown before the wanted pose: stretches of linking clips (either way)
  // and the last steps of a gait to where its paws are nearest to standing.
  // Asked to hurry (it has been sent somewhere) it goes through them several
  // times as fast.
  const route = [];
  const RATE = { link: 1.6, hurry: 5 };
  const ages = (age) => (age === 'kitten' ? 'kitten' : 'adult');
  const seg = (s, a, b, from, to, rate = 1) => ({ s, a, f: a, end: b, dir: Math.sign(b - a) || 1, from, to, rate });
  function plan(k, from, to) {
    const L = LINKS[k], leg = (p, q) => { const l = L[p]?.[q], s = l && has(l.name); return s ? seg(s, l.a, l.b, p, q, RATE.link) : null; };
    const direct = leg(from, to);
    if (direct) return [direct];
    // By way of standing (from sitting to lying it gets up first). With a drawing missing for any of it, a cut as before.
    const legs = [];
    if (from !== 'stand') legs.push(leg(from, 'stand'));
    if (to !== 'stand') legs.push(leg('stand', to));
    if (legs.every(Boolean)) return legs;
    st.posture = to;
    st.hard = true;
    return [];
  }
  // Where the route ends up, and steering it when what is wanted changes on the way.
  function steer(k, want) {
    const now = route[0], last = route[route.length - 1];
    if ((last ? last.to : st.posture) === want) return;
    if (!now) return void route.push(...plan(k, st.posture, want));
    // Back the way it came, from where it is; or on to the new posture once this stretch is done.
    if (now.from === want && now.from !== now.to) {
      route.length = 1;
      Object.assign(now, { a: now.end, end: now.a, dir: -now.dir, from: now.to, to: now.from });
    } else {
      route.length = 1;
      route.push(...plan(k, now.to, want));
    }
  }
  // The posture a frame a script has set leaves the cat in: an end of a linking clip, or the pose's own.
  function postureOf(k, pose, s, f) {
    for (const [p, to] of Object.entries(LINKS[k])) for (const [q, l] of Object.entries(to)) {
      if (l.name === s.name && Math.abs(f - l.b) <= 1) return q;
    }
    return POSTURE[k][pose] ?? null;
  }

  // A frame of a strip into one of the shader's two slots; the card grows to hold it.
  function show(slot, s, frame, box) {
    const i = ((frame % s.n) + s.n) % s.n;
    if (s.atlas) {
      const f = s.frames[i], [W, H] = pageSize(f.page), [x, y, w, h] = f.px;
      U['map' + slot].value = pages[f.page];
      U['rect' + slot].value.set(x / W, 1 - (y + h) / H, w / W, h / H);
      U['fit' + slot].value.set(1 / f.fw, 1 / f.fh, 0, s.face);
      U['off' + slot].value.set(-f.x0 / f.fw, -f.y0 / f.fh);
      U['neck' + slot].value.set(...(f.neck ?? [0, 0, 0, 0]));
      box.w = Math.max(box.w, 2 * f.half);
      box.h = Math.max(box.h, f.top);
      box.lo = Math.min(box.lo, f.y0);
      return;
    }
    U['map' + slot].value = s.tex;
    U['rect' + slot].value.set(i / s.n, 0, 1 / s.n, 1);
    U['fit' + slot].value.set(1 / s.ww, 1 / s.hh, 0, s.face);
    U['off' + slot].value.set(0.5, MARGIN / s.fh);
    U['neck' + slot].value.set(0, 0, 0, 0);
    box.w = Math.max(box.w, s.ww);
    box.h = Math.max(box.h, s.hh);
  }

  // The jump strip's frame for a phase of the body's jump (catmove.js: 0 to
  // 1.25; in the air from 0.3 to 0.92; landing from 0.86).
  function jumpFrame(s, phase) {
    const J = s.jump || { gather: [0, 0], air: [1, Math.max(1, s.n - 2)], land: [s.n - 1, s.n - 1] };
    const span = ([a, b], u) => a + Math.min(b - a + 0.999, clamp(u, 0, 1) * (b - a + 1));
    if (phase < 0.3) return span(J.gather, phase / 0.3);
    if (phase < 0.9) return span(J.air, (phase - 0.3) / 0.6);
    return span(J.land, (phase - 0.9) / 0.35);
  }

  // The contact shadow the game lays under the drawing: its middle, the
  // camera's bearing, its length across the picture and its depth.
  const shadow = { x: 0, z: 0, yaw: 0, length: 0, depth: 0 };
  // The nearest lamp's light on it (game.js lampLight fills it: rim and fill
  // colours, its bearing on the screen, where it is and how strongly it reaches).
  const lampOut = OLD_LOOK ? null : { rim: U.lampRim.value, fill: U.lampFill.value, dir: U.lampDir.value };
  const castNow = new THREE.Vector3(), lampDir = new THREE.Vector3(), sinkTo = new THREE.Vector3();

  // The head's turn now (radians, up positive) and how fast it is turning.
  const head = { a: 0, v: 0 };
  // Turns the head toward what the cat looks at, and returns the card's size
  // with room for the turned head (box: the drawings' own).
  function turnHead(dt, motion, s, f, via, yaw, scale, box) {
    const at = (g) => (s.atlas ? s.frames[((g % s.n) + s.n) % s.n] : null);
    const n = at(f)?.neck;
    let want = 0;
    // Not while it gets up or down (that clip only carries the turn as it eases out).
    if (n && motion.look && !(via && via.from !== via.to)) {
      const ex = n[0] + n[2] * NECK.eye, ey = n[1] + n[3] * NECK.eye, across = ex * s.face * st.side * scale;
      const lx = motion.look.x - (here.x + Math.cos(yaw) * across), lz = motion.look.z - (here.z - Math.sin(yaw) * across);
      const flat = Math.hypot(lx, lz), facing = Math.sign(n[2]) * s.face * st.side;
      const ahead = flat > 1e-4 ? (facing * (Math.cos(yaw) * lx - Math.sin(yaw) * lz)) / flat : 0;
      const e = Math.atan2(motion.look.y - (here.y + ey * scale), flat);
      const lim = e > 0 ? NECK.up : NECK.down;
      want = THREE.MathUtils.smoothstep(ahead, NECK.ahead[0], NECK.ahead[1]) * lim * Math.tanh(e / lim);
    }
    const w = NECK.k, h = Math.min(dt, 0.1);
    head.v += (w * w * (want - head.a) - 2 * w * head.v) * h;
    head.a += head.v * h;
    U.bend.value = Math.abs(head.a) < 1e-4 ? 0 : head.a;
    // The card holds the frame turned whole about the neck, as far as what turns reaches.
    let half = box.w / 2, top = box.h;
    for (const g of U.bend.value ? [f, f + 1] : []) {
      const fr = at(g), m = fr?.neck;
      if (!m) continue;
      const t = U.bend.value * Math.sign(m[2]), c = Math.cos(t), sn = Math.sin(t), R = 1.3 * Math.hypot(m[2], m[3]);
      for (const [x, y] of [[fr.x0, fr.y0], [fr.x0 + fr.fw, fr.y0], [fr.x0, fr.top], [fr.x0 + fr.fw, fr.top]]) {
        const rx = x - m[0], ry = y - m[1];
        half = Math.max(half, Math.min(Math.abs(m[0] + c * rx - sn * ry), Math.abs(m[0]) + R) + 0.02);
        top = Math.max(top, Math.min(m[1] + sn * rx + c * ry, m[1] + R) + 0.02);
      }
    }
    return { w: 2 * half, h: top };
  }

  return {
    root,
    sprite: true,
    shadow,
    shade: OLD_LOOK ? null : shade,
    span,
    // Test only: what is drawn now.
    // The drawing is still on its way to what was asked (turning side-on, getting down or up).
    get settling() { return route.length > 0 || st.needSide; },
    get state() { return { pose: st.pose, strip: st.strip?.name, frame: st.frame, cycle: st.cycle, view: st.view, side: st.side, turn: st.turn, off: st.off, posture: st.posture, route: route.length, fading: Boolean(st.fade), H: STAND * root.getWorldScale(tmp).y, stride: st.strip?.stride }; },
    // On its feet, with nothing of getting up still to show: the body may move it (game.js holds the feet until then).
    get afoot() { return st.posture === 'stand' && !route.some((r) => r.from !== r.to); },
    // About to sit or lie down, on the way, or down: the body is to be (and stay) side-on, as these are drawn.
    get needSide() { return st.needSide || st.posture !== 'stand' || route.some((r) => r.from !== r.to); },
    // Put on its feet at once (a new chapter, a cut): nothing is left to play.
    stand() { route.length = 0; st.posture = 'stand'; st.fade = null; },
    lamp: lampOut,
    // Lays the drawing's shadow on the floor under the card: the floor's
    // height and normal there, how dark (the grade's share, less in the air).
    // `lift` (world units) keeps it clear of a soft thing's coarse collision mesh (a duvet's folds).
    layShade(groundY, normal, strength, lift = 0) {
      // Sunk into something soft, the drawing's foot is below the surface: the shadow starts at the surface.
      SU.rise.value = Math.max(0, here.y - groundY) / Math.max(lay.scale, 1e-6) - U.sink.value.x;
      SU.contact.value = SHADE.contact * strength;
      layShade(S, tmp.set(lay.x, groundY + lift, lay.z), lay.yaw, normal, SHADE.span * STAND, lay.scale, cam);
      shade.visible = root.visible !== false;
    },
    // A named frame of the action that draws a pose (its card's marks), for a script to scrub between.
    mark(pose, name, age = 'adult') {
      const m = strips[cast(age).side[pose]]?.marks?.[name];
      if (m === undefined) console.warn('没有这个帧标记', pose, name);
      return m ?? 0;
    },
    // The atlas groups a chapter uses (besides core): loaded now, the others let go.
    async need(groups = []) {
      const want = new Set([...ALWAYS, ...groups]);
      for (const g of [...ready]) if (!want.has(g)) dropGroup(g);
      await Promise.all([...want].map(loadGroup));
    },
    animate(dt, time, motion) {
      root.updateMatrixWorld(true);
      root.getWorldPosition(here);
      camera.getWorldPosition(cam);
      const age = motion.age ?? 'adult';
      if (!st.last) st.last = here.clone();
      const mx = here.x - st.last.x, mz = here.z - st.last.z;
      st.last.copy(here);
      const kin = ages(age), hurry = Boolean(motion.hurry) || (motion.pace ?? 0) > 0.05;
      st.kept += ((motion.pace ?? 0) - st.kept) * (1 - Math.exp(-6 * dt));
      let pose = pick(motion, age);
      // Frames a script sets itself, and a jump, are shown as they come; anything else is reached by the route.
      const scripted = motion.frame != null && Boolean(has(cast(age).side[pose]));
      const free = !scripted && pose !== 'jump' && pose !== 'gather';
      // Sitting and lying down are drawn from the side only. Seen from the front or the back, the cat
      // first turns side-on (game.js turns the body while needSide is set) and stands as it is till then;
      // not when the story has it face something (motion.faced): it sits as it stands.
      const wants = POSTURE[kin][pose] ?? 'stand';
      st.needSide = free && !route.length && st.posture === 'stand' && wants !== 'stand' && st.view !== 'side' && !motion.faced && st.sideWait < 1.6;
      st.sideWait = st.needSide ? st.sideWait + dt : wants === st.posture ? 0 : st.sideWait;
      if (st.needSide) pose = 'idle';
      else if (free) steer(kin, wants);
      else route.length = 0;
      // A cat that jumps is on its feet, whatever it was doing.
      if (pose === 'jump' || pose === 'gather') st.posture = 'stand';
      // The last steps of a gait (below) give way at once to anything the cat is asked to do.
      if (route[0]?.gait && pose !== 'idle') route.shift();
      // Leaving a gait for standing still: the last steps to where the paws are nearest to standing (its
      // card's join; the frame it holds, for a walk that draws standing still itself).
      const stops = st.strip?.hold !== undefined ? [st.strip.hold] : st.strip?.join;
      if (free && !route.length && !hurry && pose === 'idle' && GAITS.has(st.pose) && stops) {
        const n = st.strip.n, on = ((st.frame % n) + n) % n;
        const ahead = Math.min(...stops.map((j) => (j - on + n) % n));
        if (ahead > 0 && ahead <= n / 3) route.push(Object.assign(seg(st.strip, st.frame, st.frame + ahead, 'stand', 'stand'), { gait: st.pose }));
      }
      let via = route[0] ?? null;
      // A pose has only its side drawing; it still faces its own way.
      view(root.parent ? root.parent.rotation.y : 0, via ? via.gait ?? 'via' : pose, dt, age);
      // Upright, facing the camera, turned with the body (view).
      const yaw = Math.atan2(cam.x - here.x, cam.z - here.z) + st.turn;
      const s = via ? via.s : stripFor(pose, age);
      if (via) {
        pose = 'via';
        via.f += via.dir * s.fps * (hurry ? RATE.hurry : via.rate) * dt;
        if ((via.end - via.f) * via.dir <= 0) {
          via.f = via.end;
          st.posture = via.to;
          route.shift();
        }
      }
      // From one clip's drawing to another's, with no clip between: a short dissolve, where the two lie over
      // each other (the cat settled the same way, seen from the same view or the next one round;
      // tools/lineup.py stands every clip on one spot at one size). A turn to or from the side (view), and a
      // posture changed with no clip for it, cut as drawn animation does: two different cats at once are a
      // double exposure.
      const left = (s !== st.strip || pose !== st.pose) && st.strip && !st.cut && !st.hard ? { s: st.strip, f: st.frame, t: SOFT } : null;
      if (s !== st.strip || pose !== st.pose) {
        st.fade = left && s !== st.strip ? left : null;
        st.hard = false;
        st.t = 0;
        // A gait starts from the drawing it stood still on, or where its paws are nearest to standing (its
        // card's join), not wherever its first drawing is.
        const from = st.strip === s ? ((st.frame % s.n) + s.n) % s.n : s.join?.[0];
        if (GAITS.has(pose) && !GAITS.has(st.pose) && from !== undefined) st.cycle = s.root ? (s.root.R[from] + 1e-4) / s.stride : (from + 0.01) / s.n;
        else if (!GAITS.has(pose)) st.cycle = 0;
      }
      st.strip = s;
      st.pose = pose;
      if (!via) st.gait = GAITS.has(pose) ? pose : null;
      st.t += dt;
      const scale = root.getWorldScale(tmp).y, H = STAND * scale;
      let f = 0, u = 0, lock = 0;
      if (via) f = Math.round(via.f);
      else if (pose === 'jump') {
        const air = motion.jump > 0.3 && motion.jump < 0.9;
        if (st.wasAir && !air && motion.jump >= 0.9) st.squash = 1;
        st.wasAir = air;
        // Drawing by drawing, as hand-drawn animation steps.
        f = Math.floor(jumpFrame(s, motion.jump));
      } else if (pose === 'gather') {
        f = s.jump?.gather[1] ?? 0;
      } else if (GAITS.has(pose) && s.stride) {
        // Distance over the drawn stride: the paws keep to the floor. A gait
        // measured from the side counts only the way along its card (what
        // its paws were measured against); the others, all the ground covered.
        const stride = (!s.root && pose === 'run' && s.runStride) || s.stride;
        const along = s.root ? mx * Math.cos(yaw) - mz * Math.sin(yaw) : Math.hypot(mx, mz);
        st.cycle += Math.abs(along) / (stride * H);
        if (s.root) {
          // A measured gait: the drawing whose planted paws were carried back
          // as far as the body has come, and the drawing held back by what the
          // body went on past it, so the paw on the floor does not slide.
          const R = s.root.R, d = (st.cycle - Math.floor(st.cycle)) * stride;
          let i = 0;
          while (i < s.n - 1 && R[i + 1] <= d) i++;
          f = i;
          lock = (d - R[i]) * H;
        } else {
          const p = st.cycle * s.n;
          f = Math.floor(p);
          u = p - f;
        }
      } else if (pose === 'idle' && s.hold !== undefined) {
        f = s.hold;
      } else if (scripted) f = clamp(motion.frame, 0, s.n - 1);
      else if (s.loop === false) f = Math.min(s.n - 1, Math.floor(st.t * s.fps));
      else {
        const p = st.t * s.fps;
        f = Math.floor(p);
        // Held, then dissolving into the next drawing over its last moments.
        u = s.blend ? clamp((p - f - 1) * (1 / (s.fps * DISSOLVE)) + 1, 0, 1) : 0;
      }
      // A script's own frames leave the cat in the posture they show (it sat it down: it is sitting).
      if (scripted) st.posture = postureOf(kin, pose, s, f) ?? st.posture;
      // Within one clip too, when what is asked next lies some drawings away (a script takes it to another
      // part of the clip, a stop falls far from the drawing held): the same dissolve.
      if (left && left.s === s) {
        const far = Math.abs(f - left.f) % s.n;
        if (Math.min(far, s.n - far) > 2) st.fade = left;
      }
      st.frame = f;
      const box = { w: 0, h: 0, lo: 0 };
      show('A', s, f, box);
      // The drawing just left, while it fades (if its pages are still held); else the next of this clip's,
      // which a slow loop dissolves into (a gait steps from drawing to drawing).
      if (st.fade && ((st.fade.t -= dt) <= 0 || (st.fade.s.atlas && !ready.has(st.fade.s.group)))) st.fade = null;
      if (st.fade) show('B', st.fade.s, st.fade.f, box);
      else show('B', s, f + 1, box);
      const cardBox = turnHead(dt, motion, s, f, via, yaw, scale, box);
      U.mixB.value = st.fade ? THREE.MathUtils.smoothstep(st.fade.t / SOFT, 0, 1) : GAITS.has(pose) ? 0 : u;
      // Turning round flips the drawing at once, as drawn animation does: a
      // card squeezed through its middle reads as a sheet of paper.
      st.squash *= Math.exp(-11 * dt);
      const sq = st.squash;
      // Below the paws as far as the drawing goes (a tail swept toward the camera).
      const below = Math.max(BELOW, -box.lo);
      U.card.value.set(cardBox.w, cardBox.h + below, below);
      // A held drawing breathes a little, so it is not a still.
      const breath = s.n === 1 || (pose === 'idle' && s.hold !== undefined) ? 1 + 0.008 * Math.sin(time * 2.3) : 1;
      card.scale.set(cardBox.w * st.side * (1 + 0.08 * sq), (cardBox.h + below) * (1 - 0.1 * sq) * breath, 1);
      U.mirror.value = st.side;
      // Seen from the front or the back, the drawing's lowest paws are the
      // near pair, half a body toward the camera from the middle: the card
      // stands there. Seen from the side, the near flank is a half body's
      // width toward the camera: the depth is pulled that far.
      const end = st.view === 'side' ? 0 : 0.3 * H * Math.min(1, Math.abs(st.away ?? 0));
      U.pull.value = (st.view === 'side' ? 0.3 : 0.1) * H;
      // The root turns with the body; the card faces the camera, turned by the view's share.
      qYaw.setFromAxisAngle(yAxis, yaw);
      root.getWorldQuaternion(qParent);
      card.quaternion.copy(qParent.invert().multiply(qYaw));
      // Gathering for a jump, the hindquarters shimmy side to side.
      // A planted paw held where it was put: the drawing stays back by what the body went past it.
      const across = (pose === 'gather' ? Math.sin(time * 26) * 0.012 * scale * (motion.wiggle ?? 0) : 0) - lock * st.side;
      tmp.set(Math.cos(yaw) * across + Math.sin(yaw) * end, 0, -Math.sin(yaw) * across + Math.cos(yaw) * end).add(here);
      const side = st.view === 'side';
      shadow.x = here.x + Math.sin(yaw) * end * 0.5 + Math.cos(yaw) * across;
      shadow.z = here.z + Math.cos(yaw) * end * 0.5 - Math.sin(yaw) * across;
      shadow.yaw = yaw;
      shadow.length = box.w * scale * (side ? 0.95 : 1.1);
      shadow.depth = H * (side ? 1.1 : 1.5);
      // What the drawing spans across the picture, from the body's spot (catmove.js visualSeg).
      const ext = s.atlas ? s.frames[((f % s.n) + s.n) % s.n] : null;
      const lo = ext ? (s.face > 0 ? ext.x0 : -(ext.x0 + ext.fw)) : -box.w / 2, hi = ext ? (s.face > 0 ? ext.x0 + ext.fw : -ext.x0) : box.w / 2;
      const ea = st.side > 0 ? lo : -hi, eb = st.side > 0 ? hi : -lo;
      span.dir.set(Math.cos(yaw), 0, -Math.sin(yaw));
      span.a = SPAN * ea * scale + across;
      span.b = SPAN * eb * scale + across;
      lay.x = tmp.x;
      lay.z = tmp.z;
      lay.yaw = yaw;
      lay.scale = scale;
      SU.depthAt.value = -end / Math.max(scale, 1e-6);
      // A dent in something soft is wider than a paw's contact on a floor.
      SU.depthSpread.value = (side ? 0.085 : 0.2) * (1 + 9 * U.sink.value.x);
      card.position.copy(root.worldToLocal(tmp));
      card.position.y -= below;
      // What it stands or lies on gives under it (game.js: motion.soft, in
      // standing heights: how deep lying down, the line's softness, its
      // unevenness): all the way lying or sitting, less on its feet, not at all in the air.
      const give = !motion.soft || pose === 'jump' || pose === 'gather' ? 0 : LYING.has(pose) || (via && via.from !== via.to) ? 1 : 0.45;
      sinkTo.set((motion.soft?.[0] ?? 0) * give, motion.soft?.[1] ?? 0.01, (motion.soft?.[2] ?? 0) * give).multiplyScalar(STAND);
      U.sink.value.lerp(sinkTo, 1 - Math.exp(-8 * dt));
      if (U.sink.value.x < 1e-4) U.sink.value.x = 0;
      card.position.y -= U.sink.value.x;
      // The room's light where it stands, looked up now and then and eased toward.
      if (time - st.litAt > 0.2) {
        const toward = tmp.copy(cam).sub(here).setY(0).normalize();
        if (backdrop.lightAt(here.clone().addScaledVector(toward, 0.1 * H), probe.floor)) {
          st.litAt = time;
          const right = new THREE.Vector3(toward.z, 0, -toward.x);
          const mid = here.clone().setY(here.y + 0.5 * H);
          backdrop.lightAt(mid.clone().addScaledVector(right, -0.9 * H), probe.left);
          backdrop.lightAt(mid.clone().addScaledVector(right, 0.9 * H), probe.right);
          const l = lum(probe.left), r = lum(probe.right), g = Math.max(lum(probe.floor), 0.04);
          const lean = clamp((3 * (r - l)) / Math.max(r + l, 0.1), -1, 1);
          sideTo = 0;
          // The key light comes from the brighter side, from above; always a
          // little modelling, more where the room is lit from one side.
          keyTo.set(0.9 * lean, 0.55, 0.5).normalize();
          keyKTo = OLD_LOOK ? 0 : KEY.base + KEY.lean * Math.abs(lean);
          // The shadow falls away from the brighter side of the whole room, and
          // toward the camera (the windows and lamps of these rooms are mostly
          // behind the cat): the one light every figure's shadow takes (backdrop.lean).
          const roomLean = OLD_LOOK ? lean : backdrop.lean?.() ?? lean;
          lightTo.set(0.85 * roomLean, 0.8, -0.42).normalize();
          castTo = SHADE.cast[0] + SHADE.cast[1] * Math.abs(roomLean);
          feetTo.set(...['r', 'g', 'b'].map((c) => FEET.dark * (1 + FEET.colour * (clamp(probe.floor[c] / g, 0.5, 1.8) - 1))));
          const bright = clamp(0.6 + 0.6 * g, ROOM.lo, ROOM.hi);
          // The light of the whole picture (its average, half its colour): a warm
          // lamp-lit room warms the grey fur, a blue night cools it.
          const sky = !OLD_LOOK && backdrop.average?.(probe.all) ? probe.all : null;
          const sl = sky ? Math.max(lum(sky), 0.04) : 1;
          roomTo.setRGB(...['r', 'g', 'b'].map((c) => bright * (1 + ROOM.colour * (clamp(probe.floor[c] / g, 0.6, 1.6) - 1)) * (sky ? 1 + SCENE * (clamp((0.5 * sky[c] + 0.5 * sl) / sl, 0.6, 1.6) - 1) : 1)));
          bounceTo.setRGB(...['r', 'g', 'b'].map((c) => (OLD_LOOK ? 0 : BOUNCE) * clamp(probe.floor[c] / g, 0.5, 1.8) * clamp(g * 1.4, 0.25, 1)));
          if (OLD_LOOK) sideTo = SIDE * lean;
        }
      }
      const k = 1 - Math.exp(-3 * dt);
      U.side.value += (sideTo - U.side.value) * k;
      U.key.value.lerp(keyTo, k).normalize();
      // The room's light is read square to the camera; the card may be turned from that.
      const ct = Math.cos(st.turn), sn = Math.sin(st.turn);
      castNow.set(lightTo.x * ct - lightTo.z * sn, lightTo.y, lightTo.x * sn + lightTo.z * ct);
      let castAim = castTo;
      if (lampOut?.k > 0.02 && lampOut.at) {
        // The lamp's bearing in the card's frame: across it, up, toward the camera.
        const w = Math.min(1, 2 * lampOut.k);
        lampDir.copy(lampOut.at).sub(tmp.set(here.x, here.y + 0.5 * H, here.z)).normalize();
        lampDir.set(lampDir.x * Math.cos(yaw) - lampDir.z * Math.sin(yaw), Math.max(SHADE.low, lampDir.y), lampDir.x * Math.sin(yaw) + lampDir.z * Math.cos(yaw)).normalize();
        castNow.lerp(lampDir, w).normalize();
        castAim = Math.max(castAim, SHADE.lamp * w);
      }
      SU.toLight.value.lerp(castNow, k).normalize();
      SU.castK.value += (castAim - SU.castK.value) * k;
      U.keyK.value += (keyKTo - U.keyK.value) * k;
      U.bounce.value.lerp(bounceTo, k);
      U.feet.value.x += (feetTo.x - U.feet.value.x) * k;
      U.feet.value.y += (feetTo.y - U.feet.value.y) * k;
      U.feet.value.z += (feetTo.z - U.feet.value.z) * k;
      room.lerp(roomTo, k);
      U.tint.value.copy(figures.tint).multiply(room);
    }
  };
}
