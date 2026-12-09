// Wu and Lin are flat painted standees in the 3D scene: a picture on a plane
// that stays upright and turns to the camera, feet on the floor, with a soft
// contact shadow. A rider redraws its canvas every frame (pedals, wheels).
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const loader = new THREE.TextureLoader();

const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.8)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.3)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片没有载入 ' + src));
    img.src = src;
  });
}

export class Figures {
  constructor(scene) {
    this.scene = scene;
    this.all = new Map();
    this.tint = new THREE.Color(1, 1, 1);
  }

  // spec: { src | paint(ctx, w, h, f, time), canvas: [w, h], height, at, anchor,
  //         flip, shadow (width in world units), hidden, block: { r, h } }
  async add(id, spec) {
    this.remove(id);
    let tex, aspect;
    if (spec.paint) {
      const [w, h] = spec.canvas || [512, 512];
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      tex = new THREE.CanvasTexture(canvas);
      tex.userData.canvas = canvas;
      aspect = w / h;
    } else {
      tex = await loader.loadAsync(spec.src);
      aspect = tex.image.width / tex.image.height;
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const anchor = spec.anchor || [0.5, 1];
    const geo = new THREE.PlaneGeometry(aspect, 1);
    geo.translate((0.5 - anchor[0]) * aspect, anchor[1] - 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(spec.height);
    mesh.renderOrder = 2;
    const holder = new THREE.Group();
    holder.add(mesh);
    let shadow = null;
    if (spec.shadow) {
      shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x2e1d12, transparent: true, depthWrite: false, opacity: 0.45 }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.scale.set(spec.shadow, spec.shadow * 0.32, 1);
      shadow.position.y = 0.01;
      shadow.renderOrder = 3;
      holder.add(shadow);
    }
    this.scene.add(holder);
    const f = {
      id, spec, holder, mesh, mat, tex, shadow,
      pos: V(...(spec.at || [0, 0, 0])),
      height: spec.height,
      opacity: spec.hidden ? 0 : 1,
      want: spec.hidden ? 0 : 1,
      fadeRate: 3,
      flip: spec.flip ? -1 : 1,
      lookFlip: spec.flip ? -1 : 1,
      path: null,
      state: { travel: 0, phase: 0, speed: 0, lean: 0 },
      block: spec.block || null
    };
    this.all.set(id, f);
    this.apply(f);
    return f;
  }

  get(id) { return this.all.get(id); }

  remove(id) {
    const f = this.all.get(id);
    if (!f) return;
    this.scene.remove(f.holder);
    f.mat.dispose();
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
    return f.pos.clone().addScaledVector(right, offset[0] * f.height * f.flip).add(V(0, offset[1] * f.height, 0)).addScaledVector(out, offset[2] * f.height);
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
    // A soft standee (a rider with a halo of light) always blends.
    const fading = f.opacity < 0.995 || Boolean(f.spec.soft);
    if (f.mat.transparent !== fading) {
      f.mat.transparent = fading;
      f.mat.depthWrite = !fading;
      f.mat.alphaTest = fading ? 0.02 : 0.4;
      f.mat.needsUpdate = true;
    }
    f.mesh.renderOrder = fading ? 40 : 2;
    f.mat.opacity = f.opacity;
    f.mat.color.copy(this.tint);
    if (f.shadow) f.shadow.material.opacity = 0.45 * f.opacity;
  }

  update(dt, time, camera) {
    const camPos = camera.position;
    for (const f of this.all.values()) {
      if (f.opacity !== f.want) {
        const step = f.fadeRate * dt;
        f.opacity = Math.abs(f.want - f.opacity) <= step ? f.want : f.opacity + Math.sign(f.want - f.opacity) * step;
      }
      if (f.path) this.follow(f, dt, camPos);
      else f.state.speed = damp(f.state.speed, 0, 3, dt);
      // Stand upright, face the camera.
      f.mesh.rotation.y = Math.atan2(camPos.x - f.pos.x, camPos.z - f.pos.z);
      f.mesh.scale.set(f.height * f.flip, f.height, f.height);
      if (f.spec.paint) {
        const c = f.tex.userData.canvas;
        const g = c.getContext('2d');
        g.clearRect(0, 0, c.width, c.height);
        f.spec.paint(g, c.width, c.height, f, time);
        f.tex.needsUpdate = true;
      }
      if (f.path && f.state.speed > 0.01 && f.path.points[0]) {
        // Face the way the figure moves across the screen, not across the world:
        // riding straight away from the camera still drifts toward the horizon.
        const a = f.pos.clone().project(camera), b = f.path.points[0].clone().project(camera);
        if (Math.abs(b.x - a.x) > 0.004) f.flip = Math.sign(b.x - a.x) * (f.spec.flip ? -1 : 1);
      }
      this.apply(f);
    }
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
