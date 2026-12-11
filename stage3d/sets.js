// Scenes built here instead of captured as splats: a painting laid back onto
// rough shapes of what it shows, seen from where the painter stood (matte
// painters' camera projection), plus whatever must move for real.
// From the painter's point the picture is exactly the painting; a few
// centimetres away it has real depth, and the cat goes behind what it should.
// Each builder returns { group, collider, update(dt, time) }; the group is
// drawn live (story.js SCENES[id].live), the collider is what the cat stands
// on and bumps into.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const loader = new THREE.TextureLoader();
function texture(url) {
  return new Promise((resolve, reject) => loader.load(url, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    resolve(t);
  }, undefined, reject));
}

// What the painting shows at a world point, and its light overall, for the
// drawn figures standing in it: read as a cached painting is read
// (backdrop.js lightAt, average), from a small copy of the picture.
function paintLighting(image, P) {
  const W = 160, H = Math.max(2, Math.round((160 * P.size[1]) / P.size[0]));
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const sum = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += px[i + k];
  const avg = sum.map((v) => v / (px.length / 4) / 255);
  // Which side the painting's light comes from (backdrop.lean): its right third against its left.
  let l = 0, r = 0;
  const third = Math.floor(W / 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < third; x++) {
    const a = (y * W + x) * 4, b = (y * W + W - 1 - x) * 4;
    l += 0.2126 * px[a] + 0.7152 * px[a + 1] + 0.0722 * px[a + 2];
    r += 0.2126 * px[b] + 0.7152 * px[b + 1] + 0.0722 * px[b + 2];
  }
  const lean = THREE.MathUtils.clamp((3 * (r - l)) / Math.max(r + l, 1e-3), -1, 1);
  return {
    average(out) { out.setRGB(...avg); return true; },
    lean: () => lean,
    lightAt(p, out) {
      const z = Math.max(P.eye[2] - p.z, 1e-3);
      const u = (P.c[0] + (P.f * (p.x - P.eye[0])) / z) / P.size[0], v = (P.c[1] - (P.f * (p.y - P.eye[1])) / z) / P.size[1];
      const x = THREE.MathUtils.clamp(Math.round(u * W - 0.5), 0, W - 1), y = THREE.MathUtils.clamp(Math.round(v * H - 0.5), 0, H - 1);
      const i = (y * W + x) * 4;
      out.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255);
      return true;
    }
  };
}

// The painting as seen from `eye`, looking down -z: a world point lands on
// the painting's pixel (c + f * x / -z, c - f * y / -z).
function projected(map, P) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      eye: { value: new THREE.Vector3(...P.eye) },
      f: { value: P.f },
      c: { value: new THREE.Vector2(...P.c) },
      size: { value: new THREE.Vector2(...P.size) },
      tint: { value: new THREE.Color(1, 1, 1) },
      shade: { value: 0 }
    },
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 eye; uniform float f; uniform vec2 c; uniform vec2 size; uniform vec3 tint; uniform float shade;
      varying vec3 vW;
      void main() {
        vec3 d = vW - eye;
        float z = max(-d.z, 1e-3);
        vec2 px = vec2(c.x + f * d.x / z, c.y - f * d.y / z);
        vec2 uv = clamp(vec2(px.x / size.x, 1.0 - px.y / size.y), vec2(0.0005), vec2(0.9995));
        vec3 col = texture2D(map, uv).rgb * tint * (1.0 - shade);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  });
}

// Bars and rods drawn as flat ribbons facing the camera with a round rod's
// shading and an edge one pixel soft whatever their distance (the renderer
// has no multisampling, so real thin cylinders would crawl).
function rodMaterial({ color = 0xb37a46, dark = 0x4a2e18, light = 0xffe2b0 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: { color: { value: new THREE.Color(color) }, dark: { value: new THREE.Color(dark) }, light: { value: new THREE.Color(light) }, dim: { value: 1 } },
    vertexShader: `
      attribute float across;
      varying float vU;
      void main() { vU = across; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 color; uniform vec3 dark; uniform vec3 light; uniform float dim;
      varying float vU;
      void main() {
        float u = abs(vU);
        float a = 1.0 - smoothstep(1.0 - 1.5 * fwidth(vU), 1.0, u);
        if (a < 0.01) discard;
        float n = sqrt(max(0.0, 1.0 - u * u));
        vec3 col = mix(dark, color, smoothstep(0.0, 0.7, n));
        col = mix(col, light, pow(max(0.0, 1.0 - abs(vU + 0.35) * 3.0), 3.0) * 0.55);
        gl_FragColor = vec4(col * dim, a);
        #include <colorspace_fragment>
      }`
  });
}
// One rod from a to b, `r` thick, as a ribbon in the plane facing +z (or +x for side walls).
function rodGeometry(rods) {
  const pos = [], across = [], index = [];
  for (const { a, b, r, face = 'z' } of rods) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const dir = B.clone().sub(A).normalize();
    const n = face === 'z' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const side = new THREE.Vector3().crossVectors(dir, n).normalize().multiplyScalar(r);
    const k = pos.length / 3;
    for (const [p, s] of [[A, -1], [A, 1], [B, 1], [B, -1]]) {
      pos.push(p.x + side.x * s, p.y + side.y * s, p.z + side.z * s);
      across.push(s);
    }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('across', new THREE.Float32BufferAttribute(across, 1));
  g.setIndex(index);
  return g;
}

const plane = (w, h) => new THREE.PlaneGeometry(w, h);
const placed = (g, { rx = 0, ry = 0, at = [0, 0, 0] }) => {
  g.rotateX(rx);
  g.rotateY(ry);
  g.translate(...at);
  return g;
};
const solid = (geometries) => mergeGeometries(geometries.map((g) => {
  const c = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(c.attributes)) if (name !== 'position') c.deleteAttribute(name);
  return c;
}), false);

// ---------------------------------------------------------------- the cage
// Inside the kittens' cage, seen through its door (the 2D game's painting,
// 6144 x 2048, here 4096 wide). Read off the painting: the horizon at row 850
// of 2048, the mat's back edge at row 1340, the house's foot at 1547, the
// bottom edge 2048. The kittens keep the 2D game's size against the house (a
// third of its doorway), which puts the eye 47 cm above the mat; a focal
// length of 3000 px (91° across the painting) makes the mat 1.7 m deep, from
// the bars 1.18 m off to the back bars at 2.88 m.
export const CAGE = {
  eye: [0, 0.47, 0],
  f: 2000,
  c: [2048, 566.7],
  size: [4096, 1365],
  back: -2.878,
  front: -1.177,
  side: 2.38,
  house: { front: -2.023, back: -2.72, x0: -1.753, x1: -0.634, eaves: 0.5725, peak: 0.967, door: [-1.436, -0.863, 0.623] },
  bowls: [[1.114, -2.338, 0.242, 0.265], [1.598, -2.338, 0.228, 0.265]],
  yarn: [1.199, 0.1, -1.411, 0.1],
  // The door in the front bars: its hinge on the left, 73 cm wide, 76 cm high.
  door: { x0: -0.051, x1: 0.681, top: 0.76 },
  // The front bars: how far apart, and one of them (x) to line the rest up on.
  bars: { gap: 0.0676, at: -0.153 }
};

export async function buildCage() {
  const C = CAGE;
  const map = await texture('sets/cage.webp');
  const mat = projected(map, C);
  const group = new THREE.Group();
  const parts = [];
  const add = (g) => { parts.push(g); group.add(new THREE.Mesh(g, mat)); return g; };
  // The mat (floor), the back bars, the side bars.
  add(placed(plane(5.2, 2.2), { rx: -Math.PI / 2, at: [0, 0, -2.05] }));
  add(placed(plane(5.2, 1.8), { at: [0, 0.9, C.back] }));
  add(placed(plane(1.8, 1.8), { ry: Math.PI / 2, at: [-C.side, 0.9, C.back + 0.9] }));
  add(placed(plane(1.8, 1.8), { ry: -Math.PI / 2, at: [C.side, 0.9, C.back + 0.9] }));
  // The little house: a front with its arched doorway, sides, a gable roof, a back.
  const H = C.house, [dx0, dx1, dh] = H.door, w = H.x1 - H.x0, depth = H.front - H.back;
  const front = new THREE.Shape();
  front.moveTo(H.x0, 0);
  front.lineTo(H.x1, 0);
  front.lineTo(H.x1, H.eaves);
  front.lineTo((H.x0 + H.x1) / 2, H.peak);
  front.lineTo(H.x0, H.eaves);
  front.closePath();
  const hole = new THREE.Path();
  const r = (dx1 - dx0) / 2, cx = (dx0 + dx1) / 2;
  hole.moveTo(dx0, 0);
  hole.lineTo(dx1, 0);
  hole.lineTo(dx1, dh - r);
  hole.absarc(cx, dh - r, r, 0, Math.PI, false);
  hole.lineTo(dx0, 0);
  front.holes.push(hole);
  const frontG = new THREE.ShapeGeometry(front, 24);
  frontG.translate(0, 0, H.front);
  add(frontG);
  add(placed(plane(depth, H.eaves), { ry: Math.PI / 2, at: [H.x0, H.eaves / 2, (H.front + H.back) / 2] }));
  add(placed(plane(depth, H.eaves), { ry: -Math.PI / 2, at: [H.x1, H.eaves / 2, (H.front + H.back) / 2] }));
  add(placed(plane(w, H.peak), { at: [(H.x0 + H.x1) / 2, H.peak / 2, H.back] }));
  const slope = Math.hypot(w / 2, H.peak - H.eaves), tilt = Math.atan2(H.peak - H.eaves, w / 2);
  for (const s of [-1, 1]) {
    const roof = plane(slope, depth + 0.04);
    roof.rotateX(-Math.PI / 2);
    roof.rotateZ(s * tilt);
    roof.translate((H.x0 + H.x1) / 2 + (s * w) / 4, (H.eaves + H.peak) / 2, (H.front + H.back) / 2);
    add(roof);
  }
  // The bowls and the yarn ball, as rough solids under their painted selves.
  for (const [x, z, rad, h] of C.bowls) {
    const g = new THREE.CylinderGeometry(rad, rad * 0.86, h, 24, 1);
    g.translate(x, h / 2, z);
    add(g);
  }
  const [yx, yy, yz, yr] = C.yarn;
  add(new THREE.SphereGeometry(yr, 20, 14).translate(yx, yy, yz));

  // The front bars, and the door in them (a hinged group of its own).
  // The bars stand where the sister's drawing holds two of them as she clings
  // at the door (story.js CAGE.sisDoor; her drawn rods, 7.2 cm apart at her
  // depth, seen from the eye): the real bars run over the drawn ones.
  const bars = [], doorBars = [], D = C.door, z = C.front, top = 0.9, R = 0.0036, GAP = C.bars.gap;
  for (let x = C.bars.at - Math.ceil((C.bars.at + 1.3) / GAP) * GAP; x <= 1.3; x += GAP) {
    if (x > D.x0 - 0.004 && x < D.x1 + 0.004) continue;
    bars.push({ a: [x, 0, z], b: [x, top, z], r: R });
  }
  for (const y of [0.012, 0.42, 0.84]) {
    bars.push({ a: [-1.3, y, z], b: [D.x0 - 0.01, y, z], r: R * 1.3 });
    bars.push({ a: [D.x1 + 0.01, y, z], b: [1.3, y, z], r: R * 1.3 });
  }
  // The door's own frame and bars, drawn about its hinge (x = 0 at the hinge).
  const dw = D.x1 - D.x0;
  for (let x = GAP * 0.6; x < dw - 0.02; x += GAP) doorBars.push({ a: [x, 0.03, 0], b: [x, D.top - 0.01, 0], r: R });
  doorBars.push({ a: [0, 0.005, 0], b: [0, D.top, 0], r: R * 1.8 }, { a: [dw, 0.005, 0], b: [dw, D.top, 0], r: R * 1.8 });
  doorBars.push({ a: [0, 0.03, 0], b: [dw, 0.03, 0], r: R * 1.6 }, { a: [0, D.top, 0], b: [dw, D.top, 0], r: R * 1.6 }, { a: [0, D.top * 0.55, 0], b: [dw, D.top * 0.55, 0], r: R * 1.3 });
  // The latch on the free side.
  doorBars.push({ a: [dw - 0.03, D.top * 0.5, 0.006], b: [dw + 0.035, D.top * 0.5, 0.006], r: R * 2.4 });
  const rods = rodMaterial();
  const barMesh = new THREE.Mesh(rodGeometry(bars), rods);
  barMesh.renderOrder = 5;
  group.add(barMesh);
  const door = new THREE.Group();
  door.position.set(D.x0, 0, z);
  const doorMesh = new THREE.Mesh(rodGeometry(doorBars), rods);
  doorMesh.renderOrder = 5;
  door.add(doorMesh);
  group.add(door);

  // What the cat stands on and bumps into: the mat, the walls, the house
  // (its doorway open), the bowls, the yarn, and the bars across the front.
  const barsSolid = placed(plane(5.2, 1.0), { at: [0, 0.5, z - 0.02] });
  const collider = solid([...parts, barsSolid]);
  let open = 0, openTo = 0;
  return {
    group,
    collider,
    door,
    // 0 shut, 1 open (swung out toward the camera about its hinge).
    open(k) { openTo = k; },
    get opened() { return open; },
    lighting: paintLighting(map.image, C),
    light(k) { mat.uniforms.tint.value.setRGB(1 + 0.08 * k, 1 + 0.05 * k, 1 + 0.02 * k); },
    update(dt) {
      open += (openTo - open) * (1 - Math.exp(-2.2 * dt));
      door.rotation.y = -open * 1.75;
    }
  };
}

// ---------------------------------------------------------------- the album's pages
// Chapter 5 (✎ imagined): the album's pop-up pages stood side by side on a
// long strip of its kraft paper, from the last memory back to the first, each
// with its photo in its frame; then two blank white pages where the snow is.
// The cat runs along it from left to right, seen from the side.
export const PAGE_RUN = { gap: 2.5, cardW: 2.3, back: -1.25, lane: -0.45, blanks: 2 };
function loadImage(src) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}
// The pop-up stage with the page's photo set in its frame (white border, a slight tilt).
async function popCard(p) {
  const [pop, photo] = await Promise.all([loadImage(p.pop), loadImage(p.flipPhoto || p.photo)]);
  const cv = document.createElement('canvas');
  cv.width = 1536;
  cv.height = 1024;
  const g = cv.getContext('2d');
  if (pop) g.drawImage(pop, 0, 0, cv.width, cv.height);
  if (photo && p.frame) {
    const [fx, fy, fw, fh] = p.frame, x = fx * cv.width, y = fy * cv.height, w = fw * cv.width, h = fh * cv.height;
    g.save();
    g.fillStyle = '#111';
    g.shadowColor = 'rgba(0,0,0,.35)';
    g.shadowBlur = 14;
    g.fillRect(x - 6, y - 6, w + 12, h + 12);
    g.shadowBlur = 0;
    const k = Math.max(w / photo.width, h / photo.height), pw = photo.width * k, ph = photo.height * k;
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.drawImage(photo, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph);
    g.restore();
    g.strokeStyle = '#fbf8f1';
    g.lineWidth = 8;
    g.strokeRect(x - 4, y - 4, w + 8, h + 8);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// Blank paper: off-white with a faint grain.
function blankCard() {
  const cv = document.createElement('canvas');
  cv.width = 768;
  cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = '#f6f3ec';
  g.fillRect(0, 0, cv.width, cv.height);
  const img = g.getImageData(0, 0, cv.width, cv.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export async function buildPages(pages) {
  const R = PAGE_RUN;
  const group = new THREE.Group();
  const kraftMap = await texture('album/kraft.webp');
  kraftMap.wrapS = kraftMap.wrapT = THREE.RepeatWrapping;
  const n = pages.length + R.blanks, length = n * R.gap;
  // The kraft strip the pages lie on, then the snow over the blank ones.
  const paper = kraftMap.clone();
  paper.repeat.set((pages.length * R.gap) / 1.6, 2.6 / 1.6);
  paper.needsUpdate = true;
  const groundG = new THREE.PlaneGeometry(pages.length * R.gap + 4, 2.6).rotateX(-Math.PI / 2).translate((pages.length * R.gap) / 2 - 2 - R.gap / 2 + 2, 0, -0.35);
  const ground = new THREE.Mesh(groundG, new THREE.MeshBasicMaterial({ map: paper, color: 0xd8bf9a }));
  group.add(ground);
  const snowStart = pages.length * R.gap - R.gap / 2;
  const snowG = new THREE.PlaneGeometry(R.blanks * R.gap + 8, 2.6).rotateX(-Math.PI / 2).translate(snowStart + (R.blanks * R.gap + 8) / 2, 0.001, -0.35);
  group.add(new THREE.Mesh(snowG, new THREE.MeshBasicMaterial({ color: 0xf3f5fa })));
  // A darker crease between each page and the next (the spine of the spread).
  for (let i = 0; i < n; i++) {
    const x = i * R.gap - R.gap / 2;
    const crease = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 2.4).rotateX(-Math.PI / 2).translate(x, 0.002, -0.35), new THREE.MeshBasicMaterial({ color: i < pages.length ? 0x8d6a45 : 0xd8dde8, transparent: true, opacity: 0.45 }));
    group.add(crease);
  }
  // Behind the cards: the album's inside, a darker kraft wall, and past the
  // last memory a white haze that goes on (the snow's blank).
  const wall = kraftMap.clone();
  wall.repeat.set((pages.length * R.gap + 4) / 2.2, 1.4);
  wall.needsUpdate = true;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(pages.length * R.gap + 4, 3.2).translate(snowStart - (pages.length * R.gap + 4) / 2, 1.2, R.back - 0.45), new THREE.MeshBasicMaterial({ map: wall, color: 0x7a5a3a }));
  group.add(back);
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(40, 6).translate(snowStart + 20, 1.6, R.back - 0.45), new THREE.MeshBasicMaterial({ color: 0xeef1f7 }));
  group.add(haze);
  const hazeGround = new THREE.Mesh(new THREE.PlaneGeometry(40, 8).rotateX(-Math.PI / 2).translate(snowStart + 20, -0.002, 1.5), new THREE.MeshBasicMaterial({ color: 0xf3f5fa }));
  group.add(hazeGround);

  // The pop-up cards, standing at the back of each page, a little leaning back.
  const cardH = R.cardW / 1.5;
  const cards = await Promise.all(pages.map((p) => popCard(p)));
  const blank = blankCard();
  for (let i = 0; i < n; i++) {
    const map = i < pages.length ? cards[i] : blank;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(R.cardW, cardH), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
    card.position.set(i * R.gap, cardH / 2 - 0.02, R.back);
    card.rotation.x = -0.06;
    group.add(card);
    // A torn paper strip folded up in front of each card's foot, as on the album's pages.
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(R.cardW * 1.02, 0.16), new THREE.MeshBasicMaterial({ map: i < pages.length ? kraftMap : blank, color: i < pages.length ? 0xb08a5c : 0xf0f2f6 }));
    strip.position.set(i * R.gap, 0.07, R.back + 0.32);
    strip.rotation.x = -0.25;
    group.add(strip);
  }
  // What the cat walks on: the strip; the cards behind it as a wall.
  const collider = solid([
    new THREE.PlaneGeometry(length + 12, 2.6).rotateX(-Math.PI / 2).translate(length / 2 - 2, 0, -0.35),
    new THREE.PlaneGeometry(length + 12, 1.6).translate(length / 2 - 2, 0.8, R.back + 0.02)
  ]);
  return { group, collider, length, snowStart, end: snowStart + R.blanks * R.gap * 0.7, update() {} };
}
