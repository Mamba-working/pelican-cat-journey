// The painting is rendered once per camera set-up into a texture, and each
// frame shows that texture turned and narrowed to the live camera. Seen from
// one fixed point, a turned or narrowed view is an exact remap of the same
// picture (no parallax), so the two million splats are not drawn every frame.
// The cat still goes behind the furniture: the scene's collision mesh is drawn
// into the depth buffer, and the cat is depth-tested against it.
// Standees breathe, lean and fade, so they are never in the picture. For each
// one standing in place, the patch of painting over it is captured twice with
// an opaque card in its place, once black and once white: black is the light
// of the splats in front of it, white minus black how much of what lies behind
// them shows through. Drawn over the painting, a standee shows
// black + (white - black) * itself, which is what those splats do to it live.
// The painting does not change when standees come and go: only their own
// layers are captured, while the cached painting goes on showing.
import * as THREE from 'three';
import { LIVING_GLSL, livingUniforms } from './living.js';

const PAINT_ASPECT = 16 / 9;
// Objects at this render order and above are overlays drawn after the splats.
const OVERLAY = 30;
// Texels between front layers in their atlas, so mip levels do not bleed.
const GAP = 8;
// The painting in miniature, read back once per capture: the light round
// each standee.
const GLANCE = [64, 36];
// The layer of standees drawn right over the painting, before the collision
// mesh's depth: their front layers cover them exactly, and the coarse mesh
// would cut into them.
export const UNDER = 1;

export class Backdrop {
  constructor(renderer, spark) {
    this.renderer = renderer;
    this.spark = spark;
    this.rt = null;
    this.shot = null;
    this.warm = 0;
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: null },
        M: { value: new THREE.Matrix3() },
        cur: { value: new THREE.Vector2(1, 1) },
        base: { value: new THREE.Vector2(1, 1) },
        bg: { value: new THREE.Color() },
        bias: { value: -0.4 },
        // The living painting (living.js); with no regions it samples as before.
        ...livingUniforms()
      },
      vertexShader: 'varying vec2 vNdc; void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D map; uniform mat3 M; uniform vec2 cur; uniform vec2 base; uniform vec3 bg; uniform float bias;
        varying vec2 vNdc;
        ${LIVING_GLSL}
        void main() {
          vec3 d = M * vec3(vNdc * cur, -1.0);
          vec2 uv = (d.xy / -d.z) / base * 0.5 + 0.5;
          bool out_ = uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0;
          // The texture holds screen-ready colour already: no conversion on the way out.
          gl_FragColor = out_ ? vec4(bg, 1.0) : living(uv);
        }`,
      depthTest: false,
      depthWrite: false
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
    this.occluderScene = new THREE.Scene();
    // Pushed a little away from the camera so the cat's paws do not flicker into the floor.
    this.occMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
    this.occluder = null;
    // Front layers by standee: { key, rect, black, white, ready }.
    this.layers = new Map();
    this.atlas = null;
    this.atlasMap = { value: null };
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }));
    this.card.matrixAutoUpdate = false;
    this.shotCam = new THREE.PerspectiveCamera();
    this.glanceCam = new THREE.PerspectiveCamera();
    this.glanceRT = new THREE.WebGLRenderTarget(...GLANCE, { depthBuffer: false });
    this.glanceScene = new THREE.Scene();
    this.glanceScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { map: this.material.uniforms.map, lod: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float lod; varying vec2 vUv; void main() { gl_FragColor = textureLod(map, vUv, lod); }',
      depthTest: false,
      depthWrite: false
    })));
    this.glance = null;
    this.looks = 0;
    this.glances = 0;
    this.spread = 1;
  }

  setOccluder(geometry) {
    if (this.occluder) this.occluderScene.remove(this.occluder);
    this.occluder = new THREE.Mesh(geometry, this.occMaterial);
    this.occluder.frustumCulled = false;
    this.occluderScene.add(this.occluder);
  }

  invalidate() { this.shot = null; this.ready = false; this.painted = false; this.tiles = null; this.layers.clear(); }

  // Start capturing `this.shot` into a texture `height` texels tall. The
  // painting is rendered tile by tile on the screen's own canvas and each tile
  // copied into the texture. Drawing on the canvas keeps every pixel exactly
  // as a live frame computes it (same colour encoding, same blending); a
  // separate sRGB target would blend the soft splat edges in linear light and
  // change them. step() draws one tile per frame, so no single frame stalls.
  // `spread` widens the frame past the set-up's own (a factor on both
  // tangents); `radius` is the splat radius cap in texture pixels.
  begin(height, spread, radius) {
    this.spread = spread;
    this.radius = radius;
    const R = this.renderer;
    const buf = R.getDrawingBufferSize(new THREE.Vector2());
    const H = height, W = Math.ceil(height * PAINT_ASPECT);
    if (!this.rt || this.rt.width !== W || this.rt.height !== H) {
      this.rt?.dispose();
      this.rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      R.setRenderTarget(this.rt);
      R.setRenderTarget(null);
      this.material.uniforms.map.value = this.rt.texture;
    }
    this.tile = [buf.x, buf.y];
    this.tiles = [];
    for (let y = 0; y < H; y += buf.y) for (let x = 0; x < W; x += buf.x) {
      const w = Math.min(buf.x, W - x), h = Math.min(buf.y, H - y);
      this.tiles.push({ x, y, w, h, to: [x, H - y - h] });
    }
    this.tiles.at(-1).last = true;
    const C = this.shotCam, S = this.shot;
    C.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(S.fov) / 2) * spread));
    C.aspect = W / H;
    C.position.copy(S.position);
    C.quaternion.copy(S.q);
    C.updateProjectionMatrix();
    C.updateMatrixWorld(true);
    this.shelf = { x: 0, y: 0, row: 0 };
  }

  // Front layers for these standees. One without a current layer (new, or
  // moved, flipped or resized since) gets one planned and its tiles queued;
  // the rest keep theirs, shown or hidden, until the set-up changes.
  // key(f) names where a standee stands, card(f) places its card.
  want(figs, key, card) {
    if (!this.tiles) return;
    for (const f of figs) {
      const k = key(f);
      if (this.layers.get(f)?.key === k) continue;
      if (this.plan(f, k, card(f))) continue;
      // The atlas is full of layers no longer needed: start it again.
      this.tiles = this.tiles.filter((t) => !t.layer);
      this.layers.clear();
      this.shelf = { x: 0, y: 0, row: 0 };
      for (const g of figs) if (!this.plan(g, key(g), card(g))) this.layers.set(g, { key: key(g), ready: false });
      return;
    }
  }

  // The card's rectangle in the painting, a place for it twice (black and
  // white) in the atlas, and the tiles that fill them. False when the atlas
  // has no room left.
  plan(f, key, m) {
    this.forget(f);
    const C = this.shotCam, W = this.rt.width, H = this.rt.height, [bw, bh] = this.tile, S = this.shelf;
    const most = Math.min(4096, this.renderer.capabilities.maxTextureSize), p = new THREE.Vector3();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
      p.set(u, v, 0).applyMatrix4(m).project(C);
      const x = (p.x * 0.5 + 0.5) * W, y = (0.5 - p.y * 0.5) * H;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const rx = Math.max(0, Math.floor(x0) - 2), ry = Math.max(0, Math.floor(y0) - 2);
    const rw = Math.min(W, Math.ceil(x1) + 2) - rx, rh = Math.min(H, Math.ceil(y1) + 2) - ry;
    // Out of the picture, or too big to hold: drawn without a layer.
    if (rw <= 0 || rh <= 0 || 2 * (rw + GAP) > most || rh > most) {
      this.layers.set(f, { key, ready: false });
      return true;
    }
    if (S.x + 2 * (rw + GAP) > most) { S.x = 0; S.y += S.row + GAP; S.row = 0; }
    if (S.y + rh > most) return false;
    const L = { key, px: [rx, ry, rw, rh], at: [S.x, S.y], rect: new THREE.Vector4(rx / W, (H - ry - rh) / H, rw / W, rh / H), black: new THREE.Vector4(), white: new THREE.Vector4(), left: 0, ready: false };
    S.x += 2 * (rw + GAP);
    S.row = Math.max(S.row, rh);
    this.grow(S.x, S.y + S.row);
    this.fit(L);
    for (const [shade, lx] of [[0, L.at[0]], [1, L.at[0] + rw + GAP]]) {
      for (let y = 0; y < rh; y += bh) for (let x = 0; x < rw; x += bw) {
        const w = Math.min(bw, rw - x), h = Math.min(bh, rh - y);
        this.tiles.push({ x: rx + x, y: ry + y, w, h, to: [lx + x, L.at[1] + rh - y - h], card: m, shade, layer: L });
        L.left++;
      }
    }
    this.layers.set(f, L);
    return true;
  }

  // A standee's layer, once captured.
  layer(f) {
    const L = this.layers.get(f);
    return L?.ready ? L : null;
  }

  forget(f) {
    const L = this.layers.get(f);
    if (!L) return;
    this.layers.delete(f);
    if (this.tiles) this.tiles = this.tiles.filter((t) => t.layer !== L);
  }

  // Where a layer's black and white captures lie in the atlas, in texture coordinates.
  fit(L) {
    const A = this.atlas, [, , rw, rh] = L.px;
    L.black.set(L.at[0] / A.width, L.at[1] / A.height, rw / A.width, rh / A.height);
    L.white.set((L.at[0] + rw + GAP) / A.width, L.at[1] / A.height, rw / A.width, rh / A.height);
  }

  // Grown only, so one act's standees do not reallocate it at every set-up.
  // Layers already in it are copied over.
  grow(w, h) {
    const R = this.renderer, gl = R.getContext(), old = this.atlas;
    if (old && old.width >= w && old.height >= h) return;
    const A = new THREE.WebGLRenderTarget(Math.max(w, old?.width || 0), Math.max(h, old?.height || 0), { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    R.setRenderTarget(A);
    if (old) {
      R.setRenderTarget(old);
      R.state.bindTexture(gl.TEXTURE_2D, R.properties.get(A.texture).__webglTexture);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, old.width, old.height);
      gl.generateMipmap(gl.TEXTURE_2D);
      old.dispose();
    }
    R.setRenderTarget(null);
    this.atlas = A;
    this.atlasMap.value = A.texture;
    for (const L of this.layers.values()) if (L.px) this.fit(L);
  }

  // One tile from the shot's own pose: of the painting, drawn with the splats
  // alone, or of a front layer, drawn with the splats and a card. The splat
  // sort is kept per camera, so the live camera itself is borrowed and put
  // back afterwards. Sets `painted` with the painting's last tile, and
  // `ready` once nothing is left to capture.
  step(scene, splats, camera) {
    const R = this.renderer, gl = R.getContext(), shot = this.shot;
    const W = this.rt.width, H = this.rt.height, [bw, bh] = this.tile, tile = this.tiles.shift(), { x, y } = tile;
    const keep = new Set(splats);
    if (tile.layer) {
      this.card.matrix.copy(tile.card);
      this.card.material.color.setScalar(tile.shade);
      scene.add(this.card);
      keep.add(this.card);
    }
    const C = camera, saved = { fov: C.fov, aspect: C.aspect, position: C.position.clone(), q: C.quaternion.clone() };
    C.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(shot.fov) / 2) * this.spread));
    C.aspect = W / H;
    C.position.copy(shot.position);
    C.quaternion.copy(shot.q);
    C.updateMatrixWorld(true);
    C.setViewOffset(W, H, x, y, bw, bh);
    const hidden = [];
    for (const o of scene.children) if (!keep.has(o) && o.visible) { o.visible = false; hidden.push(o); }
    for (const o of keep) o.visible = true;
    R.setRenderTarget(null);
    // The splat renderer culls splats centred outside 1.4 frames of the view
    // and caps each splat's radius in pixels. Both are for the whole painting
    // here, not for one tile of it.
    const sp = this.spark, was = { clipXY: sp.clipXY, maxPixelRadius: sp.maxPixelRadius };
    sp.clipXY = 2.4 * Math.max(W / bw, H / bh);
    sp.maxPixelRadius = this.radius;
    // Only the part copied out is drawn: a front layer's patch is small.
    const pr = R.getPixelRatio();
    R.setScissor(0, (bh - tile.h) / pr, tile.w / pr, tile.h / pr);
    R.setScissorTest(true);
    R.render(scene, C);
    R.setScissorTest(false);
    Object.assign(sp, was);
    for (const o of hidden) o.visible = true;
    scene.remove(this.card);
    const into = tile.layer ? this.atlas : this.rt;
    R.state.bindTexture(gl.TEXTURE_2D, R.properties.get(into.texture).__webglTexture);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, tile.to[0], tile.to[1], 0, bh - tile.h, tile.w, tile.h);
    C.clearViewOffset();
    C.fov = saved.fov;
    C.aspect = saved.aspect;
    C.position.copy(saved.position);
    C.quaternion.copy(saved.q);
    C.updateProjectionMatrix();
    C.updateMatrixWorld(true);
    if (tile.layer && !--tile.layer.left) {
      gl.generateMipmap(gl.TEXTURE_2D);
      tile.layer.ready = true;
    }
    if (tile.last) {
      gl.generateMipmap(gl.TEXTURE_2D);
      if (scene.background?.isColor) this.material.uniforms.bg.value.copy(scene.background);
      const tb = Math.tan(THREE.MathUtils.degToRad(shot.fov) / 2) * this.spread;
      this.material.uniforms.base.value.set(tb * W / H, tb);
      this.look();
      this.painted = true;
    }
    if (this.painted && !this.tiles.length) this.ready = true;
  }

  // The finished painting at a few dozen texels across, kept on the CPU. Read
  // back without waiting on the GPU; `glances` counts the readings in.
  look() {
    const R = this.renderer, [w, h] = GLANCE, cam = this.shotCam.clone(), n = ++this.looks;
    this.glanceScene.children[0].material.uniforms.lod.value = Math.log2(this.rt.width / w);
    R.setRenderTarget(this.glanceRT);
    R.render(this.glanceScene, this.quadCam);
    R.setRenderTarget(null);
    R.readRenderTargetPixelsAsync(this.glanceRT, 0, 0, w, h, new Uint8Array(w * h * 4)).then((px) => {
      if (n !== this.looks) return;
      this.glance = px;
      this.glanceCam.copy(cam);
      this.glances++;
    });
  }

  // The painting's blurred colour where a world point falls in it (screen-ready
  // values 0..1), or false before the first capture.
  lightAt(point, out) {
    // A scene built in code (sets.js) is read from its own painting.
    if (this.override) return this.override.lightAt(point, out);
    if (!this.glance) return false;
    const [w, h] = GLANCE, p = point.clone().project(this.glanceCam);
    const fx = THREE.MathUtils.clamp((p.x * 0.5 + 0.5) * w - 0.5, 0, w - 1), fy = THREE.MathUtils.clamp((p.y * 0.5 + 0.5) * h - 0.5, 0, h - 1);
    const x = Math.min(Math.floor(fx), w - 2), y = Math.min(Math.floor(fy), h - 2), ax = fx - x, ay = fy - y, G = this.glance;
    const c = [0, 1, 2].map((k) => {
      const at = (i, j) => G[((y + j) * w + x + i) * 4 + k];
      return ((at(0, 0) * (1 - ax) + at(1, 0) * ax) * (1 - ay) + (at(0, 1) * (1 - ax) + at(1, 1) * ax) * ay) / 255;
    });
    out.setRGB(c[0], c[1], c[2]);
    return true;
  }

  // The light of the whole picture: the average of the glance.
  average(out) {
    if (this.override) return this.override.average(out);
    if (!this.glance) return false;
    if (this.averaged !== this.glances) {
      const G = this.glance, sum = [0, 0, 0];
      for (let i = 0; i < G.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += G[i + k];
      this.mean = sum.map((v) => v / (G.length / 4) / 255);
      this.averaged = this.glances;
    }
    out.setRGB(...this.mean);
    return true;
  }

  // Which side of the whole picture the room's light comes from, -1 (left) to
  // 1 (right): its right third against its left third, as each figure reads
  // the room round it. Every shadow in the scene falls by this one light (a
  // lamp near one adds its own), so two figures side by side never throw
  // theirs opposite ways.
  lean() {
    if (this.override) return this.override.lean?.() ?? 0;
    if (!this.glance) return 0;
    if (this.leaned !== this.glances) {
      const G = this.glance, [w, h] = GLANCE, third = Math.floor(w / 3);
      let l = 0, r = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < third; x++) {
        const a = (y * w + x) * 4, b = (y * w + w - 1 - x) * 4;
        l += 0.2126 * G[a] + 0.7152 * G[a + 1] + 0.0722 * G[a + 2];
        r += 0.2126 * G[b] + 0.7152 * G[b + 1] + 0.0722 * G[b + 2];
      }
      this.leanAt = THREE.MathUtils.clamp((3 * (r - l)) / Math.max(r + l, 1e-3), -1, 1);
      this.leaned = this.glances;
    }
    return this.leanAt;
  }

  // Texture texels per screen pixel for this camera's view.
  texels(camera) {
    const deg = THREE.MathUtils.degToRad, buf = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    return (this.rt.height * Math.tan(deg(camera.fov) / 2)) / (buf.y * Math.tan(deg(this.shot.fov) / 2) * this.spread);
  }

  // One frame: the remapped painting, the standees layered over it, the
  // occluding depth, then everything else.
  // The mip bias follows the texel ratio, measured against live frames: -0.4
  // matches best at 1.5 texels a pixel, -0.2 at 1.9, 0 at 2.24.
  render(scene, camera, hide = [], bias = null) {
    const R = this.renderer, S = this.shot, U = this.material.uniforms;
    U.bias.value = bias ?? THREE.MathUtils.clamp(-0.4 + 0.69 * Math.log2(this.texels(camera) / 1.5), -0.4, 0);
    U.M.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(S.q.clone().invert().multiply(camera.quaternion)));
    const tc = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    U.cur.value.set(tc * camera.aspect, tc);
    const auto = R.autoClear, bg = scene.background;
    R.autoClear = false;
    R.clear(true, true, true);
    R.render(this.quadScene, this.quadCam);
    // The splat renderer stays out of this pass: with no splats it still
    // composites over the frame and would soften the cached painting.
    scene.background = null;
    for (const o of hide) o.visible = false;
    const mask = camera.layers.mask;
    camera.layers.set(UNDER);
    R.render(scene, camera);
    camera.layers.mask = mask;
    if (this.occluder) R.render(this.occluderScene, camera);
    const overlays = [], solids = [], others = [];
    scene.traverseVisible((o) => {
      if (!o.material) return;
      if (o.renderOrder >= OVERLAY) overlays.push(o);
      else if ([o.material].flat().some((m) => m.transparent)) others.push(o);
      else solids.push(o);
    });
    for (const o of overlays) o.visible = false;
    R.render(scene, camera);
    for (const o of overlays) o.visible = true;
    // Overlays (snow, hint rings, a figure fading) come after the splats in a
    // live frame, and splats write no depth, so nothing in the painting hides
    // them; only solid things do. They are drawn against the solids' depth alone.
    if (overlays.length) {
      R.clearDepth();
      const writes = [];
      for (const o of others) o.visible = false;
      for (const o of solids) for (const m of [o.material].flat()) { writes.push([m, m.colorWrite]); m.colorWrite = false; }
      R.render(scene, camera);
      for (const [m, w] of writes) m.colorWrite = w;
      for (const o of others) o.visible = true;
    }
    for (const o of hide) o.visible = true;
    scene.background = bg;
    R.autoClear = auto;
  }
}

// ---------------------------------------------------------------- dissolve
// A memory opens with the frame closing in on the cat: the scene goes from the
// edges to the dusk the memory opens onto, a thin thread of warm light along
// the seam; it closes the other way round, the painting growing back out from
// the cat. The veil is one quad drawn last over everything on the canvas
// (painting, cat, figures, snow), cached or live, and only while `dissolve`
// is above 0.
// The seam is a level of a field: distance from `center` (the cat), torn by
// soft noise in proportion to that distance, so the edge is ragged far out and
// a calm iris round the cat, with no islands left near it. Script reads the
// same field (field, seamPoint) to lift motes off the seam.
const VEIL_NOISE = 128, VEIL_TEAR = 0.75, VEIL_SEAM = 0.035;
function veilNoise() {
  // Tileable value noise, four octaves, from a fixed seed: every memory dissolves alike.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = VEIL_NOISE, sum = new Float32Array(n * n);
  for (let cells = 4, amp = 1; cells <= 32; cells *= 2, amp *= 0.5) {
    const lattice = Array.from({ length: cells * cells }, rand);
    const at = (x, y) => lattice[(y % cells) * cells + (x % cells)];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = (x / n) * cells, fy = (y / n) * cells, ix = Math.floor(fx), iy = Math.floor(fy);
      const sx = fx - ix, sy = fy - iy, ux = sx * sx * (3 - 2 * sx), uy = sy * sy * (3 - 2 * sy);
      const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * ux, bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * ux;
      sum[y * n + x] += amp * (top + (bottom - top) * uy);
    }
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of sum) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return Uint8Array.from(sum, (v) => Math.round(((v - lo) / (hi - lo)) * 255));
}

export class Veil {
  constructor(renderer) {
    this.renderer = renderer;
    this.noise = veilNoise();
    this.top = 1;
    const tex = new THREE.DataTexture(this.noise, VEIL_NOISE, VEIL_NOISE, THREE.RedFormat, THREE.UnsignedByteType);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    const color = (hex) => new THREE.Vector3(...new THREE.Color(hex).toArray());
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        noise: { value: tex }, dissolve: { value: 0 }, top: { value: 1 }, aspect: { value: 1 }, dpr: { value: 1 },
        center: { value: new THREE.Vector2(0.5, 0.5) },
        // The page's dusk (index.html --dusk) and the light of the seam;
        // script tints them to come out right through the canvas's CSS grade.
        dusk0: { value: color(0x241911) }, dusk1: { value: color(0x140e0a) }, dusk2: { value: color(0x0b0806) },
        ember: { value: new THREE.Vector3(1, 0.62, 0.32) }
      },
      vertexShader: 'varying vec2 vNdc; void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D noise; uniform float dissolve, top, aspect, dpr; uniform vec2 center;
        uniform vec3 dusk0, dusk1, dusk2, ember;
        varying vec2 vNdc;
        void main() {
          vec2 p = vec2(vNdc.x * aspect, vNdc.y), c = vec2((center.x * 2.0 - 1.0) * aspect, 1.0 - center.y * 2.0);
          float r = length(p - c) / length(vec2(aspect, 1.0) + abs(c));
          float n = texture2D(noise, p * 0.3 + 0.5).r * 0.78 + texture2D(noise, p * 1.15 + 0.27).r * 0.22;
          float f = r * exp(${VEIL_TEAR} * (n - 0.5));
          // d: how far a point is from the seam (positive on the side still there); u: one CSS pixel of it.
          float T = mix(top, -${VEIL_SEAM}, dissolve), d = T - f;
          float u = max(fwidth(f) * dpr, 1e-5);
          // The last of it, round the cat, closes soft: the cat fades into the dusk, not cut out of it.
          float w = 0.8 * u + 0.03 * (1.0 - smoothstep(0.0, 0.15, T));
          float gone = 1.0 - smoothstep(-w, w, d);
          float line = exp(-(d * d) / (2.0 * u * u));
          float halo = exp(-max(d, 0.0) / (7.0 * u)) * (1.0 - gone);
          float ash = exp(min(d, 0.0) / (3.0 * u)) * gone;
          // The dusk as the CSS draws it: ellipse at 50% 46%, farthest corner, stops 0, .58, 1.
          vec2 uv = vec2(vNdc.x * 0.5 + 0.5, 0.5 - vNdc.y * 0.5);
          float t = length(vec2((uv.x - 0.5) / 0.7711, (uv.y - 0.46) / 0.7094));
          vec3 dark = t < 0.58 ? mix(dusk0, dusk1, t / 0.58) : mix(dusk1, dusk2, min((t - 0.58) / 0.42, 1.0));
          // A whisper of noise so the dark does not band.
          dark += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
          // Premultiplied: the dark replaces the frame, the light only adds to it.
          // The light dies down as the last of the scene closes on the cat, so no ring is left glowing.
          vec3 glow = ember * (line * 0.3 + halo * 0.11 + ash * 0.16) * smoothstep(0.03, 0.12, T);
          gl_FragColor = vec4(dark * gone + glow, gone);
        }`,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  // Where the dissolve closes in on, 0..1 across and down the screen. The
  // seam starts just beyond the farthest point of the frame, so the first
  // frames of a dissolve already show it.
  set center([x, y]) {
    this.material.uniforms.center.value.set(x, y);
    let top = 0;
    for (let j = 0; j <= 24; j++) for (let i = 0; i <= 40; i++) top = Math.max(top, this.field(i / 40, j / 24));
    this.top = this.material.uniforms.top.value = top + VEIL_SEAM;
  }
  get dissolve() { return this.material.uniforms.dissolve.value; }
  set dissolve(v) { this.material.uniforms.dissolve.value = v; }
  // Where the seam is now, in field units, and the dissolve that puts it at `f`.
  get seam() { return this.top + (-VEIL_SEAM - this.top) * this.dissolve; }
  at(f) { return (this.top - f) / (this.top + VEIL_SEAM); }
  // The dusk stops and the seam's light, as [r, g, b] 0..1.
  tint(dusk, ember) {
    const u = this.material.uniforms;
    dusk.forEach((c, i) => u['dusk' + i].value.set(...c));
    u.ember.value.set(...ember);
  }

  // The field at a point of the screen (0..1 across and down), as the shader
  // computes it from the same noise, bilinear and wrapped.
  field(x, y) {
    const aspect = innerWidth / innerHeight, px = (2 * x - 1) * aspect, py = 1 - 2 * y, c = this.material.uniforms.center.value;
    const cx = (2 * c.x - 1) * aspect, cy = 1 - 2 * c.y;
    const sample = (u, v) => {
      const n = VEIL_NOISE, fx = u * n - 0.5, fy = v * n - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), sx = fx - ix, sy = fy - iy;
      const at = (i, j) => this.noise[(((j % n) + n) % n) * n + (((i % n) + n) % n)] / 255;
      const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx, bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
      return top + (bottom - top) * sy;
    };
    const n = sample(px * 0.3 + 0.5, py * 0.3 + 0.5) * 0.78 + sample(px * 1.15 + 0.27, py * 1.15 + 0.27) * 0.22;
    const r = Math.hypot(px - cx, py - cy) / Math.hypot(aspect + Math.abs(cx), 1 + Math.abs(cy));
    return r * Math.exp(VEIL_TEAR * (n - 0.5));
  }
  // Where the seam crosses the ray from the centre at `angle`, 0..1 across
  // and down the screen, or null when that part of it is off screen.
  seamPoint(angle) {
    const T = this.seam, c = this.material.uniforms.center.value, aspect = innerWidth / innerHeight;
    const dx = Math.cos(angle) / aspect, dy = Math.sin(angle);
    const point = (s) => [c.x + dx * s, c.y + dy * s];
    let lo = 0, hi = 0;
    for (let s = 0.01; s < 1.5; s += 0.01) {
      const [x, y] = point(s);
      if (x < 0 || x > 1 || y < 0 || y > 1) return null;
      if (this.field(x, y) >= T) { hi = s; break; }
      lo = s;
    }
    if (!hi) return null;
    for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (this.field(...point(mid)) >= T) hi = mid; else lo = mid; }
    return point(hi);
  }

  draw() {
    if (this.dissolve <= 0) return;
    const R = this.renderer, auto = R.autoClear, buf = R.getDrawingBufferSize(new THREE.Vector2());
    this.material.uniforms.aspect.value = buf.x / buf.y;
    this.material.uniforms.dpr.value = buf.y / innerHeight;
    R.autoClear = false;
    R.render(this.scene, this.camera);
    R.autoClear = auto;
  }
}
