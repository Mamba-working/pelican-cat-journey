// The shadow a drawing on a card throws on the ground under it (the drawn
// cat, the standees), made from the drawing shown now: a quad lying under the
// card, x along the picture, y away from the camera, in the drawing's own
// units from its foot. The parts of the drawing close to the ground darken it
// most (a planted paw leaves a dark spot, a lifted one fades from it, a seat
// a softer band), spread a body's depth; and the drawing laid down along the
// light, softer the higher the part that throws it. It multiplies the floor,
// so the painting's own colour stays under it.
import * as THREE from 'three';

const shadeVertex = `
  varying vec2 vQ;
  uniform vec2 span;
  void main() {
    vQ = (uv - 0.5) * span;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
// fitA = (1 / drawing width, 1 / drawing height, -, which way it faces),
// offA = where the foot falls in it (u, v); rectA = the drawing's place in its texture.
const shadeFragment = `
  uniform sampler2D mapA;
  uniform vec4 rectA, fitA;
  uniform vec2 offA;
  uniform float mirror, depthAt, depthSpread, graze, contact, castK, height, rise;
  uniform vec3 toLight, dark;
  uniform vec2 span;
  varying vec2 vQ;
  float cover(vec2 m) {
    m.y -= rise;
    vec2 uv = vec2(m.x * mirror * fitA.x * fitA.w + offA.x, m.y * fitA.y + offA.y);
    float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    return texture2D(mapA, rectA.xy + clamp(uv, 0.0, 1.0) * rectA.zw).a * inside * step(0.0, m.y);
  }
  float near(float x) {
    float h = height;
    return cover(vec2(x, 0.012 * h)) + 0.8 * cover(vec2(x, 0.04 * h)) + 0.55 * cover(vec2(x, 0.08 * h))
      + 0.35 * cover(vec2(x, 0.14 * h)) + 0.2 * cover(vec2(x, 0.22 * h));
  }
  void main() {
    float x = vQ.x, t = -vQ.y;
    float h = height;
    // Contact: the drawing's foot of it, blurred along the picture, spread in depth.
    float b = 0.025 * h;
    float occ = (near(x) * 0.36 + (near(x - b) + near(x + b)) * 0.22 + (near(x - 2.0 * b) + near(x + 2.0 * b)) * 0.1) / 2.9;
    // Seen from low, the floor toward the camera is a sliver: the contact is
    // spread further that way (up to a few times), so it still reads.
    float d = (t - depthAt) / (depthSpread * (t > depthAt ? graze : 1.0));
    float c = clamp(occ * 1.25, 0.0, 1.0) * exp(-d * d) * contact;
    // Cast: back along the light to the picture's plane, and what of the drawing is there.
    float k = 0.0;
    if (castK > 0.0 && toLight.z * t < 0.0) {
      float lam = -t / toLight.z;
      float y = lam * toLight.y, xs = x + lam * toLight.x;
      if (y < 1.6 * h) {
        float r = 0.008 * h + 0.09 * y;
        k = (cover(vec2(xs, y)) * 0.4 + (cover(vec2(xs - r, y)) + cover(vec2(xs + r, y)) + cover(vec2(xs, y - r)) + cover(vec2(xs, y + r))) * 0.15);
        k *= castK * (1.0 - smoothstep(0.6 * h, 1.6 * h, y));
        // A long shadow (a low lamp) fades out before the quad ends, never cut off by its edge.
        k *= 1.0 - smoothstep(0.3, 0.48, max(abs(x), abs(t)) / max(span.x, 1e-4));
      }
    }
    float s = 1.0 - (1.0 - c) * (1.0 - k);
    if (s < 0.004) discard;
    gl_FragColor = vec4(mix(vec3(1.0), dark, s), 1.0);
  }`;

// A shade quad for a drawing. `draw` lends the drawing's uniforms (mapA,
// rectA, fitA, offA, mirror), shared so the shadow follows the frame shown;
// `height` is the drawing's standing height in its own units; `extra` adds
// material settings (the cat keeps its shadow off itself by the stencil).
export function makeShade(draw, { height = 1, dark = [0.4, 0.3, 0.25], contact = 0.85, extra = {} } = {}) {
  const U = {
    ...draw,
    span: { value: new THREE.Vector2(1, 1) }, depthAt: { value: 0 }, depthSpread: { value: 0.1 }, graze: { value: 1 },
    contact: { value: contact }, castK: { value: 0 }, height: { value: height }, rise: { value: 0 },
    toLight: { value: new THREE.Vector3(0.5, 0.7, -0.4).normalize() }, dark: { value: new THREE.Color(...dark) }
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: U, vertexShader: shadeVertex, fragmentShader: shadeFragment, transparent: true, depthWrite: false,
    premultipliedAlpha: true, blending: THREE.MultiplyBlending, ...extra
  }));
  mesh.renderOrder = 20;
  mesh.visible = false;
  mesh.frustumCulled = false;
  return { mesh, U };
}

const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), basis = new THREE.Matrix4(), toCam = new THREE.Vector3();
// Lays a shade on the ground at `at` (the card's foot, on the ground): x
// along a card turned to `yaw`, y away from the camera, the ground's normal
// up. `span` is its size in the drawing's units, `scale` world units to one.
export function layShade({ mesh, U }, at, yaw, normal, span, scale, camPos) {
  U.span.value.set(span, span);
  bx.set(Math.cos(yaw), 0, -Math.sin(yaw));
  bz.copy(normal).normalize();
  by.crossVectors(bz, bx).normalize();
  bx.crossVectors(by, bz).normalize();
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
  mesh.position.copy(at).addScaledVector(bz, 0.004 * span * scale);
  mesh.scale.set(span * scale, span * scale, 1);
  toCam.copy(camPos).sub(mesh.position).normalize();
  U.graze.value = THREE.MathUtils.clamp(0.45 / Math.max(0.05, Math.abs(toCam.dot(bz))), 1, 2.6);
}
