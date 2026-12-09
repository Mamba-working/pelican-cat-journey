// The Tripo-generated cat, driven by code. Same interface as cat.js:
// makeTripoCat() -> { root, animate(dt, time, motion) }. The model faces +x;
// an inner group turns it so the cat looks down the root's -z like the old one.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const clamp = T.MathUtils.clamp;
const mix = T.MathUtils.lerp;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const pulse = (t, lo, hi) => Math.sin(Math.PI * clamp((t - lo) / (hi - lo), 0, 1)) ** 2;
const TAU = Math.PI * 2;
const INNER = 1.2; // model units -> root units, so 0.36 root scale gives a 42 cm cat

export async function makeTripoCat(url = new URL('assets/cat-tripo.glb', import.meta.url).href) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  const root = new T.Group();
  const inner = new T.Group();
  inner.rotation.y = Math.PI / 2;
  inner.scale.setScalar(INNER);
  inner.add(model);
  root.add(inner);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  root.updateMatrixWorld(true);

  const B = {};
  model.traverse((o) => { if (o.isBone) B[o.name.replace(/[^A-Za-z0-9_]/g, '')] = o; });
  const rest = new Map();
  for (const b of Object.values(B)) rest.set(b, { p: b.position.clone(), q: b.quaternion.clone() });
  const V = () => new T.Vector3();
  const wp = (b) => b.getWorldPosition(V());

  const legs = [
    { hip: B.tripo1_Left_Limb_0, knee: B.tripo1_Left_Limb_1, ankle: B.tripo1_Left_Limb_2, front: false, left: true, phase: 0.0 },
    { hip: B.bone_11, knee: B.tripo0_Left_Limb_0, ankle: B.tripo0_Left_Limb_1, front: true, left: true, phase: 0.25 },
    { hip: B.bone_25, knee: B.bone_26, ankle: B.bone_27, front: false, left: false, phase: 0.5, twin: B.bone_30 },
    { hip: B.tripo0_Right_Limb_0, knee: B.tripo0_Right_Limb_1, ankle: B.tripo0_Right_Limb_2, front: true, left: false, phase: 0.75 }
  ];
  const s0 = model.getWorldScale(V()).y;
  for (const L of legs) {
    L.home = model.worldToLocal(wp(L.ankle));
    // Bone lengths in model units; scaled to the world every frame.
    L.l1 = wp(L.hip).distanceTo(wp(L.knee)) / s0;
    L.l2 = wp(L.knee).distanceTo(wp(L.ankle)) / s0;
    L.ankleRestQ = L.ankle.getWorldQuaternion(new T.Quaternion()).premultiply(model.getWorldQuaternion(new T.Quaternion()).invert());
  }
  reweight(model, B, legs, wp);

  const q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion();
  const modelQ = new T.Quaternion();
  function pointJoint(joint, child, target) {
    const jp = wp(joint);
    const from = wp(child).sub(jp).normalize();
    const to = target.clone().sub(jp).normalize();
    q1.setFromUnitVectors(from, to);
    joint.getWorldQuaternion(q2).premultiply(q1);
    joint.parent.getWorldQuaternion(q3).invert();
    joint.quaternion.copy(q3.multiply(q2));
    joint.updateMatrixWorld(true);
  }
  let unit = 1;
  function solveLeg(L, target, roll) {
    const hip = wp(L.hip);
    const l1 = L.l1 * unit, l2 = L.l2 * unit;
    const line = target.clone().sub(hip);
    const d = clamp(line.length(), Math.abs(l1 - l2) + 1e-5, l1 + l2 - 1e-5);
    line.normalize();
    // A cat's elbow points back, its knee points forward.
    const pole = new T.Vector3(L.front ? -1 : 1, 0, 0).applyQuaternion(modelQ);
    pole.addScaledVector(line, -pole.dot(line)).normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const knee = hip.addScaledVector(line, along).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
    pointJoint(L.hip, L.knee, knee);
    pointJoint(L.knee, L.ankle, target);
    if (L.twin) {
      L.twin.quaternion.copy(rest.get(L.twin).q).multiply(rest.get(L.hip).q.clone().invert().multiply(L.hip.quaternion));
      L.twin.updateMatrixWorld(true);
    }
    // Pads stay level with the floor, tipping only with the step.
    L.ankle.parent.getWorldQuaternion(q3).invert();
    q2.setFromAxisAngle(new T.Vector3(0, 0, 1).applyQuaternion(modelQ), roll).multiply(modelQ.clone().multiply(L.ankleRestQ));
    L.ankle.quaternion.copy(q3.multiply(q2));
    L.ankle.updateMatrixWorld(true);
  }

  let phase = 0, moving = 0, tailYaw = 0;
  const toWorldFromPose = (pose, local) => local.clone().applyMatrix4(inner.matrix).applyMatrix4(pose);

  function animate(dt, time, m = {}) {
    const { pace = 0, rest: lie = 0, reach = 0, glance = 0, jump = -1, floor, cushion, curl = 0, call = 0, terrain, base = 0 } = m;
    for (const [b, s] of rest) { b.position.copy(s.p); b.quaternion.copy(s.q); }
    root.updateMatrixWorld(true);
    model.getWorldQuaternion(modelQ);
    const modelScale = model.getWorldScale(V()).y;
    unit = modelScale;

    // Gait from ground speed, in model units per second.
    const v = pace / INNER;
    moving = T.MathUtils.damp(moving, ss(0.03, 0.25, v), 10, dt);
    const stride = mix(0.17, 0.3, ss(0.1, 1.3, v));
    const duty = mix(0.66, 0.52, ss(0.5, 1.5, v));
    if (v > 0.01) phase = (phase + (dt * v) / stride) % 1;
    const air = jump >= 0;
    const gait = moving * (1 - lie) * (air ? 0 : 1);
    const w = phase * TAU;
    const breath = Math.sin(time * 2.1);

    const crouch = pulse(jump, 0, 0.34), extension = pulse(jump, 0.25, 0.5), folded = pulse(jump, 0.43, 0.81);
    const foreLand = pulse(jump, 0.73, 0.97), hindLand = pulse(jump, 0.86, 1.12);

    // Body: a level back while walking, a deep crouch before a jump, low when lying.
    const root0 = B.tripoRoot;
    root0.position.y += (-0.0025 * Math.cos(2 * w) - 0.022) * gait - 0.006 * (1 - gait) * (1 - lie)
      + 0.0016 * breath * (1 - gait) - 0.075 * crouch + 0.02 * extension - 0.035 * hindLand - 0.12 * lie;
    root0.position.z += 0.0016 * Math.sin(w) * gait;
    B.tripoSpine_0.rotateZ(0.016 * Math.sin(w) * gait + 0.16 * crouch - 0.22 * extension + 0.1 * foreLand);
    B.tripoSpine_2.rotateY(0.012 * Math.sin(w + 0.6) * gait);
    B.tripoSpine_4.rotateZ(-0.014 * Math.sin(w + Math.PI) * gait - 0.12 * crouch + 0.18 * extension - 0.08 * folded);
    B.tripoHead_0.rotateY(glance + 0.03 * Math.sin(time * 0.7) * (1 - gait));
    B.tripoHead_0.rotateZ(0.12 * crouch - 0.08 * extension + 0.1 * call + 0.06 * reach);
    // Tail: one bone. Sways with the stride, swings slowly at rest, lifts for balance in the air.
    tailYaw = T.MathUtils.damp(tailYaw, 1.1 * curl * lie, 3, dt);
    B.bone_2.rotateY(0.05 * Math.sin(w - 0.8) * gait + 0.07 * Math.sin(time * 0.9) * (1 - gait) + tailYaw);
    B.bone_2.rotateZ(0.03 + 0.008 * Math.sin(2 * w) * gait + 0.25 * extension + 0.15 * folded - 0.05 * lie);
    root.updateMatrixWorld(true);

    for (const L of legs) {
      const home = L.home.clone();
      const f = (phase + L.phase) % 1;
      let x = home.x, lift = 0, roll = 0;
      if (f < duty) x += stride * (0.5 - f / duty) * gait;
      else {
        const s = (f - duty) / (1 - duty);
        x += stride * (s * s * (3 - 2 * s) - 0.5) * gait;
        lift = Math.sin(Math.PI * s) ** 1.4 * (L.front ? 0.03 : 0.024) * (1 + 0.6 * ss(0.8, 1.6, v)) * gait;
        roll = (L.front ? 0.42 : -0.28) * Math.sin(Math.PI * s) * (L.front ? (s < 0.5 ? 1 : -0.3) : 1) * gait;
      }
      // Lying down: paws tucked a little forward under the chest and hips.
      x += (L.front ? 0.05 : 0.03) * lie;
      // Reaching / kneading uses the left forepaw.
      if (L.front && L.left && reach > 0) {
        x += 0.1 * reach;
        lift += 0.09 * reach;
        roll -= 0.6 * reach;
      }
      if (L.front && !L.left && reach > 0 && lie > 0.15) lift += 0.03 * Math.max(0, -Math.sin(time * 6.2));
      // In the air the legs fold under the body, then reach for the landing.
      if (air) {
        if (L.front) { x += 0.12 * extension - 0.02 * folded + 0.05 * foreLand; lift += 0.08 * extension + 0.12 * folded; }
        else { x += -0.08 * extension + 0.02 * folded; lift += 0.03 * extension + 0.13 * folded; }
      }
      let target = model.localToWorld(new T.Vector3(x, home.y + lift, home.z));
      if (terrain && !air) {
        const s = terrain(target.x, target.z);
        if (s !== null) target.y += clamp(s - base, -0.04, 0.09) * (lift > 0.005 ? 0.6 : 1) * (1 / 1) ;
      }
      if (air && floor && cushion) {
        const take = 1 - ss(L.front ? 0.22 : 0.3, L.front ? 0.33 : 0.42, jump);
        const land = ss(L.front ? 0.78 : 0.9, L.front ? 0.9 : 1.02, jump);
        if (take > 0) target.lerp(toWorldFromPose(floor, home), take);
        if (land > 0) target.lerp(toWorldFromPose(cushion, home), land);
      }
      solveLeg(L, target, roll);
    }
  }
  animate(0, 0);
  return { root, animate };
}

// Tripo's auto-skin ties the belly to the legs; hand most of it to the spine,
// fading the hand-over across the surface so the seam never tears.
function reweight(model, B, legs, wp) {
  let sk;
  model.traverse((o) => { if (o.isSkinnedMesh) sk = o; });
  if (!sk) return;
  const bones = sk.skeleton.bones, idx = (b) => bones.indexOf(b);
  const geo = sk.geometry;
  const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const n = pos.count;
  const world = new Float32Array(n * 3), weld = new Int32Array(n), keyToId = new Map();
  const v = new T.Vector3();
  let ids = 0;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(sk.matrixWorld);
    world[i * 3] = v.x; world[i * 3 + 1] = v.y; world[i * 3 + 2] = v.z;
    const key = `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
    let id = keyToId.get(key);
    if (id === undefined) { id = ids++; keyToId.set(key, id); }
    weld[i] = id;
  }
  // Compact adjacency (CSR) over welded vertices.
  const index = geo.index;
  const deg = new Int32Array(ids + 1);
  for (let t = 0; t < index.count; t += 3) for (let k = 0; k < 3; k++) deg[weld[index.getX(t + k)]] += 2;
  const start = new Int32Array(ids + 1);
  for (let i = 0; i < ids; i++) start[i + 1] = start[i] + deg[i];
  const adj = new Int32Array(start[ids]), fill = start.slice(0, ids);
  for (let t = 0; t < index.count; t += 3) {
    const a = weld[index.getX(t)], b = weld[index.getX(t + 1)], c = weld[index.getX(t + 2)];
    adj[fill[a]++] = b; adj[fill[a]++] = c; adj[fill[b]++] = a; adj[fill[b]++] = c; adj[fill[c]++] = a; adj[fill[c]++] = b;
  }
  const s3 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const scale = new T.Vector3();
  model.getWorldScale(scale);
  const u = scale.y; // distances below are in model units
  for (const L of legs) {
    const chain = [idx(L.hip), idx(L.knee)].concat(L.twin ? [idx(L.twin)] : []).concat(L.front ? [idx(L.hip.parent)] : []);
    const torso = idx(L.front ? B.tripoSpine_4 : B.tripoSpine_1);
    const a = wp(L.hip), b = wp(L.ankle), seg = new T.Line3(a, b), cp = new T.Vector3();
    const legW = new Float32Array(ids), want = new Float32Array(ids), cnt = new Float32Array(ids);
    for (let i = 0; i < n; i++) {
      let wsum = 0;
      for (let k = 0; k < 4; k++) if (chain.includes(si.getComponent(i, k))) wsum += sw.getComponent(i, k);
      if (!wsum) continue;
      v.set(world[i * 3], world[i * 3 + 1], world[i * 3 + 2]);
      seg.closestPointToPoint(v, true, cp);
      const off = Math.hypot(v.x - cp.x, v.z - cp.z) / u;
      const side = 1 - s3(0.08, 0.16, off);
      const height = 1 - s3(a.y - 0.1 * u, a.y + 0.02 * u, v.y);
      const id = weld[i];
      legW[id] += wsum; want[id] += wsum * Math.max(0.15, side * height); cnt[id]++;
    }
    for (let id = 0; id < ids; id++) if (cnt[id]) { legW[id] /= cnt[id]; want[id] /= cnt[id]; }
    let g = want;
    for (let it = 0; it < 16; it++) {
      const next = new Float32Array(ids);
      for (let id = 0; id < ids; id++) {
        if (!legW[id]) continue;
        let s = 0, m = 0;
        for (let e = start[id]; e < start[id + 1]; e++) { const j = adj[e]; s += legW[j] ? g[j] : 0; m++; }
        next[id] = Math.min(m ? 0.5 * g[id] + 0.5 * (s / m) : g[id], legW[id]);
      }
      g = next;
    }
    for (let i = 0; i < n; i++) {
      const id = weld[i];
      if (!legW[id]) continue;
      let wsum = 0;
      for (let k = 0; k < 4; k++) if (chain.includes(si.getComponent(i, k))) wsum += sw.getComponent(i, k);
      if (!wsum) continue;
      const keep = clamp(g[id] / wsum, 0, 1), moved = wsum * (1 - keep);
      if (moved < 1e-4) continue;
      for (let k = 0; k < 4; k++) if (chain.includes(si.getComponent(i, k))) sw.setComponent(i, k, sw.getComponent(i, k) * keep);
      let slot = -1;
      for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === torso) slot = k;
      if (slot < 0) {
        let low = Infinity;
        for (let k = 0; k < 4; k++) { const wk = sw.getComponent(i, k); if (wk < low) { low = wk; slot = k; } }
        si.setComponent(i, slot, torso);
        sw.setComponent(i, slot, 0);
      }
      sw.setComponent(i, slot, sw.getComponent(i, slot) + moved);
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += sw.getComponent(i, k);
      for (let k = 0; k < 4; k++) sw.setComponent(i, k, sw.getComponent(i, k) / sum);
    }
  }
  si.needsUpdate = sw.needsUpdate = true;
}
