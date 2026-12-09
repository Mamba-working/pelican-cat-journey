// The painting is rendered once per camera set-up into a texture, and each
// frame shows that texture turned and narrowed to the live camera. Seen from
// one fixed point, a turned or narrowed view is an exact remap of the same
// picture (no parallax), so the two million splats are not drawn every frame.
// The cat still goes behind the furniture: the scene's collision mesh is drawn
// into the depth buffer, and the cat is depth-tested against it. Figures that
// stand still are captured with the splats, so the painting covers them
// exactly as a live frame does.
import * as THREE from 'three';

const PAINT_ASPECT = 16 / 9;
// Objects at this render order and above are overlays drawn after the splats.
const OVERLAY = 30;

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
        bias: { value: -0.4 }
      },
      vertexShader: 'varying vec2 vNdc; void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D map; uniform mat3 M; uniform vec2 cur; uniform vec2 base; uniform vec3 bg; uniform float bias;
        varying vec2 vNdc;
        void main() {
          vec3 d = M * vec3(vNdc * cur, -1.0);
          vec2 uv = (d.xy / -d.z) / base * 0.5 + 0.5;
          bool out_ = uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0;
          // The texture holds screen-ready colour already: no conversion on the way out.
          gl_FragColor = out_ ? vec4(bg, 1.0) : texture2D(map, uv, bias);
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
    this.baked = [];
    this.spread = 1;
  }

  setOccluder(geometry) {
    if (this.occluder) this.occluderScene.remove(this.occluder);
    this.occluder = new THREE.Mesh(geometry, this.occMaterial);
    this.occluder.frustumCulled = false;
    this.occluderScene.add(this.occluder);
  }

  invalidate() { this.shot = null; this.ready = false; this.tiles = null; this.baked = []; this.key = ''; }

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
    for (let y = 0; y < H; y += buf.y) for (let x = 0; x < W; x += buf.x) this.tiles.push([x, y]);
  }

  // One tile, drawn with only `keep` visible from the shot's own pose. The
  // splat sort is kept per camera, so the live camera itself is borrowed and
  // put back afterwards. Sets `ready` once the last tile is in.
  step(scene, keep, camera) {
    const R = this.renderer, gl = R.getContext(), shot = this.shot;
    const W = this.rt.width, H = this.rt.height, [bw, bh] = this.tile, [x, y] = this.tiles.shift();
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
    R.render(scene, C);
    Object.assign(sp, was);
    for (const o of hidden) o.visible = true;
    const cw = Math.min(bw, W - x), ch = Math.min(bh, H - y);
    R.state.bindTexture(gl.TEXTURE_2D, R.properties.get(this.rt.texture).__webglTexture);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x, H - y - ch, 0, bh - ch, cw, ch);
    C.clearViewOffset();
    C.fov = saved.fov;
    C.aspect = saved.aspect;
    C.position.copy(saved.position);
    C.quaternion.copy(saved.q);
    C.updateProjectionMatrix();
    C.updateMatrixWorld(true);
    if (this.tiles.length) return;
    gl.generateMipmap(gl.TEXTURE_2D);
    if (scene.background?.isColor) this.material.uniforms.bg.value.copy(scene.background);
    const tb = Math.tan(THREE.MathUtils.degToRad(shot.fov) / 2) * this.spread;
    this.material.uniforms.base.value.set(tb * W / H, tb);
    this.tiles = null;
    this.ready = true;
  }

  // Texture texels per screen pixel for this camera's view.
  texels(camera) {
    const deg = THREE.MathUtils.degToRad, buf = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    return (this.rt.height * Math.tan(deg(camera.fov) / 2)) / (buf.y * Math.tan(deg(this.shot.fov) / 2) * this.spread);
  }

  // One frame: the remapped painting, the occluding depth, then everything else.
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
    if (this.occluder) R.render(this.occluderScene, camera);
    // The splat renderer stays out of this pass: with no splats it still
    // composites over the frame and would soften the cached painting.
    scene.background = null;
    for (const o of hide) o.visible = false;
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
