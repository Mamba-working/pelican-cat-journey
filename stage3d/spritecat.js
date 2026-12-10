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
// - the view: the way the body points against the camera picks the side,
//   three-quarter front or three-quarter back strips; mirroring squeezes the
//   card through its middle instead of flipping at once;
// - a gait advances by the ground covered, so the paws stay put at any pace;
// - a jump's drawings follow the jump's own phase (gather, flight, landing);
// - between two drawings (a change of pose or view, a slow loop) a short blend.
import * as THREE from 'three';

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
// The high-frame drawings of the grown cat (tools/anim_pipeline.py +
// tools/pack_atlas.py, sprites/atlas/), by view. Stretching and sitting down
// are MAGI-2 videos of the same drawings (tools/video_to_anim.py). A pose found here is drawn
// from the atlas; anything else still from the strips above.
const ATLAS = {
  side: { walk: 'walkv2', run: 'runv', idle: 'idlev', sit: 'sitidlev', lick: 'groom12', curl: 'sleep8', stretch: 'stretchv', eat: 'eatv', drink: 'drinkv', dig: 'digv', knead: 'knead8', jump: 'jumpup12', gather: 'jumpup12', tap: 'tap2v', lookup: 'lookupv', collapse: 'collapsev', sniff: 'sniffv', shiver: 'shiverv' },
  front: { walk: 'walkfrontv', run: 'runfrontv' },
  back: { walk: 'walkbackv', run: 'walkbackv' }
};
// Which way an atlas drawing faces across the picture (1: right), when not right.
const FACE = { walkfront12: -1 };
// The kitten's own filmed actions (chapter 1), drawn as big as the grown cat's
// in the atlas and made small by the body's size, as its strips are.
const ATLAS_KITTEN = { side: { crawl: 'kcrawlv', tap: 'ktap2v' } };
// Played once before a pose's loop when the cat was on its feet: sitting
// down before sitting, or before washing (it washes sitting).
const INTRO = { sit: 'sitdownv', lick: 'sitdownv' };
const STANDING = new Set(['idle', 'walk', 'run']);
// Ground covered by one cycle of a gait, in standing heights.
// The video gaits were measured: the walk by how fast a planted paw slides
// back under the body (tools/video_to_anim.py --track --cycle; the clip's
// stride), the run from its cycle at the game's running speed.
const STRIDE = { walkv2: 0.37, runv: 1.84, walk12: 1.15, run12: 1.7, walkfront12: 0.45, walkback12: 0.45, walkfrontv: 0.84, walkbackv: 0.6, runfrontv: 1.45, shiverv: 0.8, kcrawlv: 0.4 };
// A jump's three parts in its strip's frames (first and last of each).
const JUMP = { jump: { gather: [1, 2], air: [3, 5], land: [6, 7] }, kjump: { gather: [0, 1], air: [2, 3], land: [4, 5] }, jumpup12: { gather: [4, 8], air: [9, 19], land: [20, 22] } };
// The standing cat is this tall in the model's own units (catlook.js HEIGHT),
// and a strip's "h" is that height in its pixels; under the ground line every
// frame keeps this many pixels of margin (tools/sprites.py).
const STAND = 0.7, MARGIN = 4;
// The card reaches this far below the paws (model units), for a squash.
const BELOW = 0.04;
const GAITS = new Set(['walk', 'run', 'crawl', 'shiver']);
// The pace (speed over the cat's size) where the run takes over from the walk.
// The filmed walk's own pace is about 0.28 and the run's about 2.1: switching
// halfway between (by ratio) keeps either gait's legs within 2.8 times their
// filmed rate. The kitten's drawn gaits are closer together.
const RUN_PACE = { adult: 0.78, young: 0.78, kitten: 1.2 };
// Toward or away from the camera the walking drawings also serve the run; a
// longer stride there keeps the legs from spinning (paws sliding in depth hardly show).
const RUN_STRIDE = { walkfront12: 1.4, walkback12: 1.4, walkfrontv: 1.6, walkbackv: 2.0 };
// The floor's shade on the paws (as the standees: how dark at the soles, how
// much of the floor's colour, how high in model units) and the side light.
const FEET = { dark: 0.78, colour: 0.3, reach: 0.11 }, SIDE = 0.14;
// The room's light on the whole cat, from the floor round it: brighter in the
// sun, darker in the shade, a little of its colour.
const ROOM = { colour: 0.35, lo: 0.72, hi: 1.02 };
// A slow loop holds each drawing and dissolves into the next over its last
// moments (seconds); a change of pose or view dissolves as quickly.
const DISSOLVE = 0.12;
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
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
const look = `
  uniform sampler2D mapA, mapB;
  uniform vec4 rectA, rectB, fitA, fitB;
  uniform vec2 offA, offB;
  uniform vec3 card;
  uniform float mixB;
  varying vec2 vUv;
  vec2 at(vec4 fit, vec2 off) {
    vec2 w = vec2((vUv.x - 0.5) * card.x, vUv.y * card.y - card.z);
    return vec2(w.x * fit.x * fit.w + off.x, w.y * fit.y + off.y);
  }
  vec4 take(sampler2D m, vec4 rect, vec2 uv) {
    float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    return texture2D(m, rect.xy + clamp(uv, 0.0, 1.0) * rect.zw, -0.15) * inside;
  }
  // Cover of the drawing a little way off this pixel (model units), in the frame shown.
  float coverAt(vec2 shift) {
    vec2 w = vec2((vUv.x - 0.5) * card.x, vUv.y * card.y - card.z) + shift;
    return take(mapA, rectA, vec2(w.x * fitA.x * fitA.w + offA.x, w.y * fitA.y + offA.y)).a;
  }
  vec4 both() {
    vec4 a = take(mapA, rectA, at(fitA, offA)), b = take(mapB, rectB, at(fitB, offB));
    return mix(vec4(a.rgb * a.a, a.a), vec4(b.rgb * b.a, b.a), mixB);
  }`;
const fragmentShader = `
  uniform float opacity, soft, side, mirror, wrap, snow;
  uniform vec4 feet;
  uniform vec3 tint;
  uniform vec3 lift;
  uniform sampler2D paint;
  uniform mat3 M;
  uniform vec2 cur, base, buf;
  ${look}
  void main() {
    vec4 c = both();
    float a = c.a;
    vec3 e = linearToOutputTexel(vec4(c.rgb / max(a, 1e-4) * tint, 1.0)).rgb;
    // Blacks at the room's darkest tone (figures.js).
    e = lift + e * (1.0 - lift);
    // The paws stand in the floor's shade, in its colour; the brighter side
    // of the room lights the near flank.
    float up = vUv.y * card.y - card.z;
    e *= mix(vec3(1.0), feet.rgb, 1.0 - smoothstep(0.0, feet.a, up));
    e *= 1.0 + side * (vUv.x * 2.0 - 1.0) * mirror;
    if (snow > 0.001 && a > 0.5) {
      // Snow settles on what faces up: fur with nothing just above it (the
      // back, the head, the top of the tail), thicker as more falls, broken
      // into clumps.
      vec2 cell = floor(vec2(vUv.x * card.x, vUv.y * card.y) * 70.0);
      float n = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
      float d = mix(0.01, 0.055, snow) * (0.55 + 0.7 * n);
      float open = 1.0 - max(coverAt(vec2(0.0, d)), coverAt(vec2(0.012, d * 0.7)) * 0.7);
      float lie = smoothstep(0.35, 0.85, open) * smoothstep(0.0, 0.25, snow);
      vec3 white = vec3(0.9, 0.93, 0.99) * (0.86 + 0.14 * n);
      e = mix(e, white, lie * 0.94);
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
    if (both().a < 0.5) discard;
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
  const atlas = await fetch(base + 'atlas/cat.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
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
    await loadGroup('core');
    const k = STAND / atlas.unit;   // model units per atlas pixel
    for (const [name, a] of Object.entries(atlas.actions)) {
      const frames = a.frames.map(([page, x, y, w, h, ox, oy]) => {
        const fw = w * k, fh = h * k, x0 = ox * k, y0 = -(oy + h) * k;
        // The page's texture is read when the frame is shown (it may have been let go and loaded again).
        return { page, px: [x, y, w, h], fw, fh, x0, y0, half: Math.max(Math.abs(x0), Math.abs(x0 + fw)), top: y0 + fh };
      });
      strips[name] = { name, atlas: true, group: a.group ?? 'core', frames, n: frames.length, fps: a.fps, loop: a.loop, stride: STRIDE[name], face: FACE[name] ?? 1, jump: JUMP[name] };
    }
  }
  // A drawing to use now: an atlas action only once its group is in.
  const has = (name) => { const s = name && strips[name]; return s && (!s.atlas || ready.has(s.group)) ? s : null; };

  const P = figures.shared;
  const U = {
    mapA: { value: null }, mapB: { value: null },
    rectA: { value: new THREE.Vector4() }, rectB: { value: new THREE.Vector4() },
    fitA: { value: new THREE.Vector4() }, fitB: { value: new THREE.Vector4() },
    offA: { value: new THREE.Vector2() }, offB: { value: new THREE.Vector2() },
    card: { value: new THREE.Vector3() },
    mixB: { value: 0 }, opacity: { value: 1 }, soft: { value: 0 }, pull: { value: 0 }, snow: { value: 0 },
    tint: { value: new THREE.Color(1, 1, 1) },
    feet: { value: new THREE.Vector4(1, 1, 1, FEET.reach) },
    side: { value: 0 }, mirror: { value: 1 },
    // The backdrop's painting and its remap, lent through the standees.
    paint: P.paint, M: P.M, cur: P.cur, base: P.base, buf: P.buf, wrap: P.wrap, lift: P.lift
  };
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  // Marks its pixels in the stencil, so the floor's shadow stays off the paws (catlook.js OFF_CAT).
  const mark = { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, ...mark });
  const depthMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader: depthShader, colorWrite: false, side: THREE.DoubleSide });
  const card = new THREE.Mesh(geo, mat);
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
  const st = { view: 'side', side: 1, pose: 'idle', strip: null, frame: 0, t: 0, cycle: 0, last: null, squash: 0, wasAir: false, litAt: -1 };
  const here = new THREE.Vector3(), cam = new THREE.Vector3(), tmp = new THREE.Vector3();
  const qParent = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
  const probe = { floor: new THREE.Color(), left: new THREE.Color(), right: new THREE.Color() };
  const feetTo = new THREE.Vector3(1, 1, 1), room = new THREE.Color(1, 1, 1), roomTo = new THREE.Color(1, 1, 1);
  let sideTo = 0;

  // Which way the body points, seen from the camera: along the line of sight
  // (back or front) or across it, and to which side of the screen. Between
  // the bands the last view holds, so it does not flicker.
  function view(heading, posed) {
    const dx = here.x - cam.x, dz = here.z - cam.z, d = Math.hypot(dx, dz) || 1;
    const fx = -Math.sin(heading), fz = -Math.cos(heading);
    const away = (fx * dx + fz * dz) / d, across = (fx * -dz + fz * dx) / d;
    st.away = away;
    st.across = across;
    if (posed || Math.abs(away) < 0.42) st.view = 'side';
    else if (away > 0.6) st.view = 'back';
    else if (away < -0.6) st.view = 'front';
    if (Math.abs(across) > 0.1) st.side = Math.sign(across);
  }

  function pick(motion, age) {
    if (motion.act && (has((age === 'kitten' ? ATLAS_KITTEN : ATLAS).side[motion.act]) || SETS[age === 'kitten' ? 'kitten' : 'adult'].side[motion.act])) return motion.act;
    if (motion.jump !== undefined) return 'jump';
    if ((motion.wiggle ?? 0) > 0.02) return 'gather';
    if ((motion.rest ?? 0) > 0.55 && motion.curl) return 'curl';
    if ((motion.reach ?? 0) > 0.3) return 'tap';
    if ((motion.rest ?? 0) > 0.3) return 'sit';
    const pace = motion.pace ?? 0;
    // Creeping low (the timid kitten) and the cold walk are gaits of their own.
    if (pace > 0.05 && motion.crawl) return 'crawl';
    if (pace > 0.05 && motion.shiver) return 'shiver';
    if (pace > 0.05) return pace > (RUN_PACE[age] ?? RUN_PACE.adult) ? 'run' : 'walk';
    const k = motion.idle?.kind;
    if (k === 'sit' || k === 'yawn') return 'sit';
    if (k === 'loaf') return 'curl';
    if (k === 'lick' || k === 'stretch') return k;
    return 'idle';
  }

  function stripFor(pose, age) {
    const drawn = has((age === 'kitten' ? ATLAS_KITTEN : ATLAS)[st.view]?.[pose]);
    if (drawn) return drawn;
    const set = SETS[age === 'kitten' ? 'kitten' : 'adult'];
    const name = pose === 'gather' ? set.side.jump : set[st.view]?.[pose] ?? set.side[pose] ?? set.side.idle;
    return strips[name] || strips[set.side.idle];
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
      box.w = Math.max(box.w, 2 * f.half);
      box.h = Math.max(box.h, f.top);
      box.lo = Math.min(box.lo, f.y0);
      return;
    }
    U['map' + slot].value = s.tex;
    U['rect' + slot].value.set(i / s.n, 0, 1 / s.n, 1);
    U['fit' + slot].value.set(1 / s.ww, 1 / s.hh, 0, s.face);
    U['off' + slot].value.set(0.5, MARGIN / s.fh);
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

  return {
    root,
    sprite: true,
    shadow,
    // The atlas groups a chapter uses (besides core): loaded now, the others let go.
    async need(groups = []) {
      const want = new Set(['core', ...groups]);
      for (const g of [...ready]) if (!want.has(g)) dropGroup(g);
      await Promise.all([...want].map(loadGroup));
    },
    animate(dt, time, motion) {
      root.updateMatrixWorld(true);
      root.getWorldPosition(here);
      camera.getWorldPosition(cam);
      const age = motion.age ?? 'adult';
      if (!st.last) st.last = here.clone();
      const moved = Math.hypot(here.x - st.last.x, here.z - st.last.z);
      st.last.copy(here);
      const pose = pick(motion, age);
      // A pose has only its side drawing; it still faces its own way.
      view(root.parent ? root.parent.rotation.y : 0, pose !== 'walk' && pose !== 'run' && pose !== 'idle');
      if (pose !== st.pose) st.intro = STANDING.has(st.pose) && age !== 'kitten' ? has(INTRO[pose]) : null;
      // A new pose or view cuts straight to its drawing, as drawn animation
      // does; two drawings dissolving into each other read as a double exposure.
      let s = stripFor(pose, age);
      if (st.intro && s.atlas) {
        if (st.strip === st.intro && st.t * st.intro.fps >= st.intro.n) st.intro = null;
        else s = st.intro;
      }
      if (s !== st.strip || pose !== st.pose) {
        st.t = 0;
        if (!GAITS.has(pose)) st.cycle = 0;
      }
      st.strip = s;
      st.pose = pose;
      st.t += dt;
      const scale = root.getWorldScale(tmp).y, H = STAND * scale;
      let f = 0, u = 0;
      if (pose === 'jump') {
        const air = motion.jump > 0.3 && motion.jump < 0.9;
        if (st.wasAir && !air && motion.jump >= 0.9) st.squash = 1;
        st.wasAir = air;
        // Drawing by drawing, as hand-drawn animation steps.
        f = Math.floor(jumpFrame(s, motion.jump));
      } else if (pose === 'gather') {
        f = s.jump?.gather[1] ?? 0;
      } else if (GAITS.has(pose) && s.stride) {
        // Distance over the drawn stride: the paws keep to the floor. Seen
        // from the side, only the way across the screen is drawn.
        const stride = (pose === 'run' && RUN_STRIDE[s.name]) || s.stride;
        st.cycle += (moved * (st.view === 'side' ? Math.abs(st.across ?? 1) : 1)) / (stride * H);
        const p = st.cycle * s.n;
        f = Math.floor(p);
        u = p - f;
      } else if (motion.frame != null && s.atlas) f = clamp(motion.frame, 0, s.n - 1);
      else if (s.loop === false) f = Math.min(s.n - 1, Math.floor(st.t * s.fps));
      else {
        const p = st.t * s.fps;
        f = Math.floor(p);
        // Held, then dissolving into the next drawing over its last moments.
        u = s.blend ? clamp((p - f - 1) * (1 / (s.fps * DISSOLVE)) + 1, 0, 1) : 0;
      }
      st.frame = f;
      const box = { w: 0, h: 0, lo: 0 };
      show('A', s, f, box);
      // A gait steps from drawing to drawing; a slow loop dissolves.
      show('B', s, f + 1, box);
      U.mixB.value = GAITS.has(pose) ? 0 : u;
      // Turning round flips the drawing at once, as drawn animation does: a
      // card squeezed through its middle reads as a sheet of paper.
      st.squash *= Math.exp(-11 * dt);
      const sq = st.squash;
      // Below the paws as far as the drawing goes (a tail swept toward the camera).
      const below = Math.max(BELOW, -box.lo);
      U.card.value.set(box.w, box.h + below, below);
      card.scale.set(box.w * st.side * (1 + 0.08 * sq), (box.h + below) * (1 - 0.1 * sq), 1);
      U.mirror.value = st.side;
      // Seen from the front or the back, the drawing's lowest paws are the
      // near pair, half a body toward the camera from the middle: the card
      // stands there. Seen from the side, the near flank is a half body's
      // width toward the camera: the depth is pulled that far.
      const end = st.view === 'side' ? 0 : 0.44 * H * Math.min(1, Math.abs(st.away ?? 0));
      U.pull.value = (st.view === 'side' ? 0.3 : 0.1) * H;
      // Upright, facing the camera; the root turns with the body, the card does not.
      const yaw = Math.atan2(cam.x - here.x, cam.z - here.z);
      qYaw.setFromAxisAngle(yAxis, yaw);
      root.getWorldQuaternion(qParent);
      card.quaternion.copy(qParent.invert().multiply(qYaw));
      // Gathering for a jump, the hindquarters shimmy side to side.
      const wiggle = pose === 'gather' ? Math.sin(time * 26) * 0.012 * scale * (motion.wiggle ?? 0) : 0;
      tmp.set(Math.cos(yaw) * wiggle + Math.sin(yaw) * end, 0, -Math.sin(yaw) * wiggle + Math.cos(yaw) * end).add(here);
      const side = st.view === 'side';
      shadow.x = here.x + Math.sin(yaw) * end * 0.5;
      shadow.z = here.z + Math.cos(yaw) * end * 0.5;
      shadow.yaw = yaw;
      shadow.length = box.w * scale * (side ? 0.95 : 1.1);
      shadow.depth = H * (side ? 1.1 : 1.5);
      card.position.copy(root.worldToLocal(tmp));
      card.position.y -= below;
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
          sideTo = SIDE * clamp((3 * (r - l)) / Math.max(r + l, 0.1), -1, 1);
          feetTo.set(...['r', 'g', 'b'].map((c) => FEET.dark * (1 + FEET.colour * (clamp(probe.floor[c] / g, 0.5, 1.8) - 1))));
          const bright = clamp(0.6 + 0.6 * g, ROOM.lo, ROOM.hi);
          roomTo.setRGB(...['r', 'g', 'b'].map((c) => bright * (1 + ROOM.colour * (clamp(probe.floor[c] / g, 0.6, 1.6) - 1))));
        }
      }
      const k = 1 - Math.exp(-3 * dt);
      U.side.value += (sideTo - U.side.value) * k;
      U.feet.value.x += (feetTo.x - U.feet.value.x) * k;
      U.feet.value.y += (feetTo.y - U.feet.value.y) * k;
      U.feet.value.z += (feetTo.z - U.feet.value.z) * k;
      room.lerp(roomTo, k);
      U.tint.value.copy(figures.tint).multiply(room);
    }
  };
}
