// The cat painted into the painting. Its fur keeps the model's markings at the
// painting's brush scale and is shaded in a few soft bands with warm shadows;
// its light takes the colour of the painting around where it stands (read
// from the cached backdrop texture), its outer edge catches the act's sun and
// the painting behind it (light wrap), and a thin warm line holds the
// silhouette together. At night a soft light from the camera side keeps it
// readable. Snow settles on it in clumps, lit cool and white over the fur.
import * as T from 'three';

const params = new URLSearchParams(location.search);
// Measurement knob: catplain draws the banded fur alone, without the painting
// samples, the light wrap and the line.
const PLAIN = params.has('catplain');
// Model units: the cat stands this tall at root scale 1 (INNER 1.2 x 0.583).
const HEIGHT = 0.7;
const v1 = new T.Vector3(), v2 = new T.Vector3(), q1 = new T.Quaternion(), m4 = new T.Matrix4(), buf = new T.Vector2();

// Shared by every cat: the painting, its mapping, and the act's light.
const shared = {
  uPaint: { value: null },
  uWrapOn: { value: 0 },
  uPaintRot: { value: new T.Matrix3() },
  uPaintPos: { value: new T.Vector3() },
  uPaintBase: { value: new T.Vector2(1, 1) },
  uSunDir: { value: new T.Vector3(0, 1, 0) },
  uKeyDir: { value: new T.Vector3(0, 1, 0) },
  uLampDir: { value: new T.Vector3(0, 0, 1) },
  uSunCol: { value: new T.Color() },
  uSkyCol: { value: new T.Color() },
  uGroundCol: { value: new T.Color() },
  uLantern: { value: new T.Color(0, 0, 0) },
  uLampOn: { value: 0 },
  uViewport: { value: new T.Vector2(1, 1) },
  uEdgePx: { value: 2 },
  uMinWidth: { value: 1 }
};

const COMMON = /* glsl */ `
  uniform sampler2D uPaint;
  uniform float uWrapOn;
  uniform mat3 uPaintRot;
  uniform vec3 uPaintPos;
  uniform vec2 uPaintBase;
  uniform vec3 uSunDir, uKeyDir, uLampDir, uSunCol, uSkyCol, uGroundCol, uLantern;
  uniform float uLampOn;
  uniform float uWrapLod;
  float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  // Where a world point lies in the cached painting (backdrop.js remap).
  vec2 paintUv(vec3 p) {
    vec3 d = uPaintRot * (p - uPaintPos);
    return clamp((d.xy / -d.z) / uPaintBase * 0.5 + 0.5, 0.0, 1.0);
  }
  // The texture holds screen-ready (sRGB) colour; lighting is done in linear.
  vec3 paintAt(vec2 uv, float lod) { return sRGBTransferEOTF(textureLod(uPaint, uv, lod)).rgb; }
`;

// Snow lies where the surface faces up, in clumps (seed: a per-vertex noise
// over the body); as uSnow rises the clumps grow and join.
const SNOW = /* glsl */ `
  uniform float uSnow;
  float snowCover(float up, float seed, float grain) {
    float want = smoothstep(-0.3, 0.8, up) * 0.5 + seed * 0.6 + grain;
    float edge = 1.0 - uSnow;
    return uSnow > 0.0 ? smoothstep(edge, edge + 0.22, want) : 0.0;
  }
`;

const VERT = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  attribute vec3 paintNormal, edgeNormal;
  attribute float snowSeed;
  uniform float uGround, uHeight;
  varying vec2 vUv;
  varying vec3 vNormalW, vEdgeW, vWorld;
  varying float vSeed, vLow;
  void main() {
    vUv = uv;
    vSeed = snowSeed;
    vec3 objectNormal = paintNormal;
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec3 edge = edgeNormal;
    #ifdef USE_SKINNING
      edge = (skinMatrix * vec4(edge, 0.0)).xyz;
    #endif
    vec4 world = modelMatrix * vec4(transformed, 1.0);
    vWorld = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * objectNormal);
    vEdgeW = normalize(mat3(modelMatrix) * edge);
    vLow = (world.y - uGround) / uHeight;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAG = /* glsl */ `
  #include <common>
  ${COMMON}
  ${SNOW}
  uniform sampler2D map, uProbe;
  uniform vec3 uFur;
  uniform float uProbeOn, uEdgePx;
  varying vec2 vUv;
  varying vec3 vNormalW, vEdgeW, vWorld;
  varying float vSeed, vLow;
  void main() {
    vec3 N = normalize(vNormalW);
    vec3 E = normalize(vEdgeW);
    vec3 V = normalize(cameraPosition - vWorld);
    // Fur a little softer than the photo texture, its markings kept but its
    // specks (stray dark and light texels at the chin, eyes and ears) held
    // within a range of the fur around them.
    vec3 soft = texture2D(map, vUv, 2.5).rgb * uFur;
    vec3 fur = texture2D(map, vUv, 1.0).rgb * uFur;
    float marks = luma(soft), fl = luma(fur);
    float fibre = clamp(fl - marks, -0.08, 0.08);
    fur *= clamp(fl, 0.5 * marks, 1.35 * marks + 0.02) / max(fl, 1e-4);
    fur = max(mix(vec3(luma(fur)), fur, 1.25), 0.0);

    // The light of the place: the painting around the cat from above, the
    // ground in front of its paws from below (uProbe, held while the painting
    // is recaptured). Its hue is softened and its level kept in a range, so
    // the cat takes the place's colour without turning into it.
    float up = N.y * 0.5 + 0.5;
    vec3 place = sRGBTransferEOTF(mix(texture2D(uProbe, vec2(0.75, 0.5)), texture2D(uProbe, vec2(0.25, 0.5)), smoothstep(0.2, 0.8, up))).rgb;
    float pl = luma(place);
    place = mix(vec3(pl), place, 0.55) / max(pl, 1e-3) * (0.7 + 1.2 * clamp(pl, 0.0, 0.5));
    vec3 hemi = mix(uGroundCol, uSkyCol, up);
    vec3 key = mix(hemi, place, 0.6 * uProbeOn);
    // Where a lantern is lit, it takes over most of the place's light: the
    // night's own light only fills the shadow side.
    key *= mix(1.0, 0.45, uLampOn);

    // Form: three painted values from a light above, on the sun's side of
    // the picture: the back and head lit, the flank a middle tone, the belly,
    // the chin and the far legs in shadow. The shadow family is the same
    // light, darker and shifted to red-brown, with a little of the floor's
    // colour bounced up into it. The fur's broad marks break the band edges
    // like brush strokes.
    float s = 0.14;
    float brush = (marks - 0.2) * 0.5;
    float wf = dot(N, uKeyDir) + brush;
    float b1 = smoothstep(0.05 - s, 0.05 + s, wf), b2 = smoothstep(0.5 - s, 0.5 + s, wf);
    float form = 0.5 * (b1 + b2);
    vec3 shade = key * vec3(0.36, 0.29, 0.27) + place * 0.12 * smoothstep(0.1, -0.6, N.y) * uProbeOn;
    vec3 light = mix(mix(shade, key * 0.66, b1), key * 1.12, b2);
    // The act's sun where it reaches (mostly from behind in these paintings).
    float ndl = dot(N, uSunDir);
    light += uSunCol * smoothstep(0.5 - s, 0.5 + s, ndl * 0.5 + 0.5 + brush) * b1 * mix(1.0, 0.4, uLampOn);
    // The lantern is held up at the painter's shoulder: it lights the side
    // facing the viewer and still leaves a soft shadow under the body.
    float facing = smoothstep(0.0, 0.9, dot(N, uLampDir) + brush);
    light += uLantern * (0.05 + 0.95 * facing);
    // Near the ground the body sits in its own shade: it rests on the floor
    // rather than floating over it.
    light *= mix(0.6, 1.0, smoothstep(0.0, 0.3, vLow));
    vec3 col = fur * light;
    // Richer colour in the shade, and where a lantern falls, whose warmth the
    // night's cool grade would otherwise wash to grey.
    col = max(mix(vec3(luma(col)), col, 1.0 + 0.12 * (1.0 - form) + 0.7 * uLampOn * facing), 0.0);

    // Snow over the fur, a value step above it and cooler: pale where the
    // light falls, the sky's blue in its shade, and only part of the
    // lantern's warmth. It packs into the fur, so the fibres still show.
    float cover = snowCover(N.y, vSeed, fibre * 1.5);
    float snowForm = (0.3 + 0.7 * b2) * mix(0.75, 1.0, smoothstep(0.0, 0.3, vLow));
    vec3 snow = mix(uSkyCol * 0.45, vec3(luma(key) * 0.6 + 0.08), snowForm) + uLantern * 0.2 * (0.4 + 0.6 * facing);
    snow *= vec3(0.9, 0.94, 1.0) * (1.0 + 2.0 * fibre);
    col = mix(col, snow, cover);

    // The outer edge: how many pixels this point lies from the silhouette,
    // from the edge normal's fall-off. Only a thin band right at the edge,
    // only on the upper outline (back, head, ears, tail) and clear of the
    // ground, so folds, legs and the belly never take it.
    float nv = dot(E, V);
    float px = nv / max(length(vec2(dFdx(nv), dFdy(nv))), 1e-4);
    float edge = (1.0 - smoothstep(0.0, uEdgePx, px)) * (1.0 - smoothstep(0.2, 0.45, nv)) * smoothstep(0.0, 0.45, E.y) * smoothstep(0.25, 0.5, vLow);
    // Sunlight catching the fur along that edge, on the sun's side or against it.
    float sunSide = smoothstep(-0.2, 0.5, dot(E, uSunDir) + 0.6 * dot(-V, uSunDir));
    vec3 lit = col + uSunCol * (fur + 0.03) * edge * sunSide * 2.2;
    // Light wrap: the painting right behind the edge glows over it, as in a
    // film composite, never brighter than the lit fur would be.
    vec3 behind = paintAt(paintUv(vWorld), uWrapLod);
    vec3 wrap = lit + behind - lit * behind;
    col = mix(lit, min(wrap, col * 1.35 + 0.03), edge * 0.55 * uWrapOn);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

// Inverted hull: the skinned mesh again, back faces only, pushed out along its
// painting normal by a fixed number of screen pixels. The lit side gets a
// thinner line, so the edge facing the sun nearly dissolves.
const HULL_VERT = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  attribute vec3 paintNormal;
  attribute float snowSeed;
  uniform vec2 uViewport;
  uniform vec3 uSunDir;
  uniform float uWidth, uPush, uMinWidth, uGround, uHeight;
  varying vec3 vWorld;
  varying float vCover;
  ${SNOW}
  void main() {
    vec3 objectNormal = paintNormal;
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 world = modelMatrix * vec4(transformed, 1.0);
    vec3 nW = normalize(mat3(modelMatrix) * objectNormal);
    vWorld = world.xyz;
    vCover = snowCover(nW.y, snowSeed, 0.0);
    // Set back along the view ray, so where the body folds (chin, belly, legs)
    // the hull stays behind the near surface and only the silhouette shows.
    // Not at the paws: set back there it would sink under the floor.
    vec4 mv = viewMatrix * world;
    mv.xyz += normalize(mv.xyz) * uPush * smoothstep(0.02, 0.15, (world.y - uGround) / uHeight);
    vec4 clip = projectionMatrix * mv;
    vec3 n = normalize(mat3(viewMatrix) * nW);
    vec2 dir = n.xy * vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    float len = length(dir);
    dir = len > 1e-5 ? dir / len : vec2(0.0);
    // Never under uMinWidth pixels: thinner lines break into dots without MSAA.
    float width = max(uMinWidth, uWidth * mix(1.0, 0.6, smoothstep(0.0, 0.8, dot(nW, uSunDir))));
    clip.xy += dir * width * 2.0 / uViewport * clip.w;
    gl_Position = clip;
  }
`;

const HULL_FRAG = /* glsl */ `
  #include <common>
  ${COMMON}
  uniform vec3 uLine;
  varying vec3 vWorld;
  varying float vCover;
  void main() {
    // Warm dark brown, part a darker shade of the painting behind it, so the
    // line sits in the picture rather than on it; cool and dark under snow.
    vec3 behind = paintAt(paintUv(vWorld), uWrapLod);
    vec3 col = mix(uLine, mix(behind * 0.4, uLine, 0.6), uWrapOn);
    col = mix(col, uSkyCol * 0.22, vCover);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

// Per-vertex attributes for painting, once per model file: normals welded
// across the UV seams (split copies would crack the pushed-out hull) and
// relaxed over their neighbours. Twenty-four rounds give the broad, simple
// light shapes a painter would put down (the model's own normals speckle a
// banded light); four rounds keep thin parts like the ears their own sides,
// for finding the true outer edge. And a clumpy noise over the body for snow.
const prepared = new Map();
function paintAttributes(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
  const id = new Int32Array(n), keys = new Map();
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    let k = keys.get(key);
    if (k === undefined) { k = keys.size; keys.set(key, k); }
    id[i] = k;
  }
  const m = keys.size;
  let sum = new Float32Array(m * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) sum[id[i] * 3 + c] += nor.array[i * 3 + c];
  // Neighbours over welded positions (compact rows, duplicates are harmless).
  const index = geo.index.array, deg = new Int32Array(m + 1);
  for (let t = 0; t < index.length; t++) deg[id[index[t]]] += 2;
  const start = new Int32Array(m + 1);
  for (let i = 0; i < m; i++) start[i + 1] = start[i] + deg[i];
  const adj = new Int32Array(start[m]), fill = start.slice(0, m);
  for (let t = 0; t < index.length; t += 3) {
    const a = id[index[t]], b = id[index[t + 1]], c = id[index[t + 2]];
    adj[fill[a]++] = b; adj[fill[a]++] = c; adj[fill[b]++] = a; adj[fill[b]++] = c; adj[fill[c]++] = a; adj[fill[c]++] = b;
  }
  const unit = (arr) => { for (let k = 0; k < m; k++) { const l = Math.hypot(arr[k * 3], arr[k * 3 + 1], arr[k * 3 + 2]) || 1; arr[k * 3] /= l; arr[k * 3 + 1] /= l; arr[k * 3 + 2] /= l; } };
  const relax = (arr) => {
    const next = new Float32Array(arr.length);
    for (let k = 0; k < m; k++) {
      let x = arr[k * 3], y = arr[k * 3 + 1], z = arr[k * 3 + 2];
      for (let e = start[k]; e < start[k + 1]; e++) { const j = adj[e] * 3; x += arr[j]; y += arr[j + 1]; z += arr[j + 2]; }
      next[k * 3] = x; next[k * 3 + 1] = y; next[k * 3 + 2] = z;
    }
    unit(next);
    return next;
  };
  unit(sum);
  let edge = null;
  for (let r = 1; r <= 24; r++) {
    sum = relax(sum);
    if (r === 4) edge = sum;
  }
  // Snow clumps: value noise over the welded positions, two octaves, the
  // coarse one about a tenth of the body long.
  geo.computeBoundingBox();
  const size = geo.boundingBox.getSize(v1), cell = Math.max(size.x, size.y, size.z) / 10;
  const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
  const sm = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, z) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = sm(x - ix), fy = sm(y - iy), fz = sm(z - iz);
    const L = (a, b, t) => a + (b - a) * t;
    const plane = (k) => L(L(hash(ix, iy, k), hash(ix + 1, iy, k), fx), L(hash(ix, iy + 1, k), hash(ix + 1, iy + 1, k), fx), fy);
    return L(plane(iz), plane(iz + 1), fz);
  };
  const seedOf = new Float32Array(m);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i) / cell, y = pos.getY(i) / cell, z = pos.getZ(i) / cell;
    seedOf[id[i]] = 0.6 * noise(x, y, z) + 0.4 * noise(x * 2.7 + 5.1, y * 2.7, z * 2.7 + 1.7);
  }
  // Stretched to the full 0..1 range: summed noise bunches round one half.
  let lo = Infinity, hi = -Infinity;
  for (const v of seedOf) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const spread = (src) => { const out = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = src[id[i] * 3 + c]; return out; };
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) seed[i] = (seedOf[id[i]] - lo) / (hi - lo || 1);
  return { paint: spread(sum), edge: spread(edge), seed };
}

// The tiny pass that reads each cat's light from the painting: two texels,
// the painting around the cat and the ground in front of its paws, at a mip
// level as wide as the cat. Drawn only while the painting is whole and its
// mapping known; otherwise the probe keeps the last reading. Each reading is
// blended over the last, so the light eases as the cat walks from sun into
// shade or the camera takes a new set-up.
const probeScene = new T.Scene(), probeCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const probeMat = new T.ShaderMaterial({
  uniforms: { uPaint: shared.uPaint, uSpot: { value: new T.Vector2() }, uFloor: { value: new T.Vector2() }, uLod: { value: 6 }, uEase: { value: 1 } },
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D uPaint; uniform vec2 uSpot, uFloor; uniform float uLod, uEase;
    void main() {
      vec4 c = gl_FragCoord.x < 1.0 ? textureLod(uPaint, uSpot, uLod) : textureLod(uPaint, uFloor, uLod - 1.0);
      gl_FragColor = vec4(c.rgb, uEase);
    }`,
  transparent: true,
  depthTest: false,
  depthWrite: false
});
const probeQuad = new T.Mesh(new T.PlaneGeometry(2, 2), probeMat);
probeQuad.frustumCulled = false;
probeScene.add(probeQuad);

// For things laid on the floor after the cat (its shadow, a lantern's pool):
// drawn only where the cat is not.
export const OFF_CAT = { stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc };

// Load-time set-up of a cat model (under `root`, the object the game moves
// and scales): the painted material and its outline. `key` names the model
// file: a second cat from the same file shares its prepared attributes and
// fur texture. Returns the handle the game drives: fur tint, snow cover,
// per-cat samples.
export function dressCat(model, root, key) {
  let sk = null;
  model.traverse((o) => { if (o.isSkinnedMesh) sk = o; });
  const geo = sk.geometry;
  let prep = prepared.get(key);
  if (!prep) prepared.set(key, (prep = { ...paintAttributes(geo), map: sk.material.map }));
  else sk.material.map.dispose();
  geo.setAttribute('paintNormal', new T.BufferAttribute(prep.paint, 3));
  geo.setAttribute('edgeNormal', new T.BufferAttribute(prep.edge, 3));
  geo.setAttribute('snowSeed', new T.BufferAttribute(prep.seed, 1));
  const probe = new T.WebGLRenderTarget(2, 1, { depthBuffer: false, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const own = {
    map: { value: prep.map },
    uFur: { value: new T.Color(1, 1, 1) },
    uSnow: { value: 0 },
    uProbe: { value: probe.texture },
    uProbeOn: { value: 0 },
    uWrapLod: { value: 2 },
    uWidth: { value: 2 },
    uPush: { value: 0 },
    uGround: { value: 0 },
    uHeight: { value: 1 },
    uLine: { value: new T.Color(0x3a2016) }
  };
  const uniforms = { ...shared, ...own };
  sk.material.dispose();
  // The cat marks its pixels in the stencil, so the floor's shadow and
  // lantern pool, drawn after it, never fall over its paws.
  const mark = { stencilWrite: true, stencilRef: 1, stencilZPass: T.ReplaceStencilOp };
  sk.material = new T.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, ...mark });
  if (!PLAIN) {
    // Marked transparent only so the overlay pass (backdrop.js) leaves it out
    // of its depth-only redraw (the body alone hides the snow); it draws
    // opaque. Ordered before the splats, which cover it like the body in a
    // live frame.
    const hull = new T.SkinnedMesh(geo, new T.ShaderMaterial({ uniforms, vertexShader: HULL_VERT, fragmentShader: HULL_FRAG, side: T.BackSide, transparent: true, ...mark }));
    hull.bind(sk.skeleton, sk.bindMatrix);
    hull.frustumCulled = false;
    hull.renderOrder = -1;
    sk.add(hull);
  }
  return { root, u: own, probe, fur: own.uFur.value, snow: own.uSnow };
}

// Where the painting is in the cached texture. The mapping is the one the
// texture was captured with; while the camera moves to a new set-up the light
// wrap and the line's painting colour fade out, and come back when it is ready.
const held = { rt: null, shot: null, base: new T.Vector2(), q: new T.Quaternion(), pos: new T.Vector3() };
const lantern = new T.Color(), lanternTo = new T.Color();

// Once a frame, before drawing: the act's light and each cat's samples.
// `look.ground` (optional) is the floor height under that cat.
export function paintLight(dt, { backdrop, camera, sun, hemi, grade }, looks) {
  const U = shared, R = backdrop.renderer;
  const fresh = !PLAIN && backdrop.ready && backdrop.shot;
  if (fresh) {
    held.rt = backdrop.rt;
    held.shot = backdrop.shot;
    held.base.copy(backdrop.material.uniforms.base.value);
    held.q.copy(backdrop.shot.q);
    held.pos.copy(backdrop.shot.position);
  }
  // The same set-up being recaptured (a figure moved) keeps the same mapping.
  const valid = !PLAIN && held.rt && backdrop.rt === held.rt && (backdrop.ready || backdrop.shot === held.shot);
  U.uWrapOn.value += ((valid ? 1 : 0) - U.uWrapOn.value) * (dt > 0 ? 1 - Math.exp(-dt * 6) : 1);
  if (held.rt) {
    U.uPaint.value = held.rt.texture;
    U.uPaintRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q1.copy(held.q).invert()));
    U.uPaintPos.value.copy(held.pos);
    U.uPaintBase.value.copy(held.base);
  }
  U.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
  // The painter's key: from above, leaning to the sun's side of the picture
  // and a little toward the painter, so the flank facing us keeps a middle tone.
  const right = v1.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
  const front = v2.set(0, 0, 1).applyQuaternion(camera.quaternion).setY(0).normalize();
  const side = Math.sign(U.uSunDir.value.dot(right)) || 1;
  U.uKeyDir.value.set(0, 1, 0).addScaledVector(right, 0.6 * side).addScaledVector(front, 0.45).normalize();
  // The lantern: up at the painter's shoulder on the same side.
  U.uLampDir.value.set(0.6 * side, 0.8, 0.7).normalize().applyQuaternion(camera.quaternion);
  U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity * 0.36);
  U.uSkyCol.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.5);
  U.uGroundCol.value.copy(hemi.groundColor).lerp(hemi.color, 0.5).multiplyScalar(hemi.intensity * 0.5);
  const L = grade?.lantern;
  lanternTo.set(L ? L[0] : 0x000000).multiplyScalar(L ? L[1] : 0);
  const ease = dt > 0 ? 1 - Math.exp(-dt * 2) : 1;
  lantern.lerp(lanternTo, ease);
  U.uLantern.value.copy(lantern);
  U.uLampOn.value += ((L ? 1 : 0) - U.uLampOn.value) * ease;
  R.getDrawingBufferSize(buf);
  U.uViewport.value.copy(buf);
  const pr = R.getPixelRatio();
  // The lit edge is about a point wide; the line never thinner than a device
  // pixel, or one and a half on a low-density screen without anti-aliasing.
  U.uEdgePx.value = 1.6 * pr;
  U.uMinWidth.value = pr < 2 ? 1.5 : 1;
  const tc = Math.tan(T.MathUtils.degToRad(camera.fov) / 2), line = grade?.line ?? 1;
  for (const look of looks) {
    if (!look) continue;
    look.root.getWorldPosition(v1);
    const h = HEIGHT * look.root.getWorldScale(v2).y;
    look.u.uHeight.value = h;
    look.u.uGround.value = look.ground ?? v1.y;
    // Screen pixels the cat spans now: the line keeps a near-constant width.
    const dCam = Math.max(1e-3, -v2.copy(v1).applyMatrix4(camera.matrixWorldInverse).z);
    const px = (h * buf.y) / (2 * tc * dCam);
    look.u.uWidth.value = T.MathUtils.clamp(0.016 * px, 0.5 * pr, 1.25 * pr) * line;
    look.u.uPush.value = 0.06 * h;
    if (!fresh) continue;
    // Texels the cat spans in the painting: the sample footprints follow its size.
    const dShot = Math.max(1e-3, -v2.copy(v1).sub(held.pos).applyQuaternion(q1.copy(held.q).invert()).z);
    const texels = (h * held.rt.height) / (2 * held.base.y * dShot);
    look.u.uWrapLod.value = Math.max(0, Math.log2(0.1 * texels));
    probeMat.uniforms.uLod.value = Math.max(0, Math.log2(1.8 * texels));
    toUv(v2.copy(v1).setY(v1.y + 0.5 * h), probeMat.uniforms.uSpot.value);
    // The ground a little in front of the paws, toward the painter.
    v2.copy(held.pos).sub(v1).setY(0).normalize().multiplyScalar(0.25 * h).add(v1);
    toUv(v2, probeMat.uniforms.uFloor.value);
    const was = R.getRenderTarget(), auto = R.autoClear;
    R.autoClear = false;
    probeMat.uniforms.uEase.value = look.u.uProbeOn.value && dt > 0 ? 1 - Math.exp(-dt * 5) : 1;
    R.setRenderTarget(look.probe);
    R.render(probeScene, probeCam);
    R.setRenderTarget(was);
    R.autoClear = auto;
    look.u.uProbeOn.value = 1;
  }
}

const d = new T.Vector3();
function toUv(p, out) {
  d.copy(p).sub(held.pos).applyQuaternion(q1.copy(held.q).invert());
  const z = Math.min(-1e-4, d.z);
  return out.set(T.MathUtils.clamp((d.x / -z) / held.base.x * 0.5 + 0.5, 0, 1), T.MathUtils.clamp((d.y / -z) / held.base.y * 0.5 + 0.5, 0, 1));
}
