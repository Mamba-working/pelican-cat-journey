// The Tripo-generated cat, driven by code. Same interface as cat.js:
// makeTripoCat() -> { root, animate(dt, time, motion) }. The model faces +x;
// an inner group turns it so the cat looks down the root's -z like the old one.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dressCat } from './catlook.js';
import { SecondOrder } from './dynamics.js';

const clamp = T.MathUtils.clamp;
const mix = T.MathUtils.lerp;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const pulse = (t, lo, hi) => Math.sin(Math.PI * clamp((t - lo) / (hi - lo), 0, 1)) ** 2;
const TAU = Math.PI * 2;
const INNER = 1.2; // model units -> root units, so 0.36 root scale gives a 42 cm cat
// The cat's axes in model space: up, across to its right, and ahead.
const UP = new T.Vector3(0, 1, 0), SIDE = new T.Vector3(0, 0, 1), AHEAD = new T.Vector3(1, 0, 0);
// How each age carries itself: the landing spring (Hz, damping, depth), the
// bounce in the step, stride length, how high the tail rides and how loose it is.
const AGES = {
  kitten: { f: 2.6, z: 0.3, land: 1.5, bob: 1.8, stride: 0.85, tail: 1.3, tailZ: 0.7 },
  young: { f: 3.2, z: 0.5, land: 1.2, bob: 1.3, stride: 0.92, tail: 1.15, tailZ: 0.85 },
  adult: { f: 4, z: 0.85, land: 1, bob: 1, stride: 1, tail: 1, tailZ: 1 }
};
// How far each tail joint bends to wrap the tail round the body; the root
// bends least so the rump never folds.
const WRAP = [0.08, 0.3, 0.55, 0.65, 0.6, 0.5];
// How a lift of the tail is shared out from its root, so the rump never creases.
const LIFT = [0.25, 0.4, 0.35, 0, 0, 0];
let made = 0;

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

  // phase: where in the stride each paw lifts when walking; gallop: when bounding.
  const legs = [
    { hip: B.tripo1_Left_Limb_0, knee: B.tripo1_Left_Limb_1, ankle: B.tripo1_Left_Limb_2, front: false, left: true, phase: 0.0, gallop: 0 },
    { hip: B.bone_11, knee: B.tripo0_Left_Limb_0, ankle: B.tripo0_Left_Limb_1, front: true, left: true, phase: 0.25, gallop: 0.6 },
    { hip: B.bone_25, knee: B.bone_26, ankle: B.bone_27, front: false, left: false, phase: 0.5, gallop: 0.1, twin: B.bone_30 },
    { hip: B.tripo0_Right_Limb_0, knee: B.tripo0_Right_Limb_1, ankle: B.tripo0_Right_Limb_2, front: true, left: false, phase: 0.75, gallop: 0.5 }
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
  const tail = growTail(model, B);
  for (const b of tail) rest.set(b, { p: b.position.clone(), q: b.quaternion.clone() });
  // The painted fur and its outline (catlook.js); the game reaches it through the root.
  root.userData.look = dressCat(model, root, url);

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

  // The cat's own axes as each bone sees them at rest, so a bend reads as
  // "nose left" or "nose up" whichever way Tripo pointed the bone.
  const fromModel = model.getWorldQuaternion(new T.Quaternion()).invert();
  const axes = new Map();
  for (const b of rest.keys()) {
    const q = b.getWorldQuaternion(new T.Quaternion()).premultiply(fromModel).invert();
    axes.set(b, [UP.clone().applyQuaternion(q), SIDE.clone().applyQuaternion(q), AHEAD.clone().applyQuaternion(q)]);
  }
  // yaw turns the nose to the cat's left, pitch lifts it, roll drops the right side.
  function bend(b, yaw, pitch = 0, roll = 0) {
    const [u, s, a] = axes.get(b);
    if (yaw) b.rotateOnAxis(u, yaw);
    if (pitch) b.rotateOnAxis(s, pitch);
    if (roll) b.rotateOnAxis(a, roll);
  }
  // The whole body turned about a point under or behind it (model space):
  // sitting rocks back onto the haunches, a stretch tips over the hind legs.
  const root0 = B.tripoRoot, qa = new T.Quaternion();
  function rock(axis, angle, pivot) {
    if (!angle) return;
    qa.setFromAxisAngle(axis, angle);
    root0.quaternion.premultiply(qa);
    root0.position.sub(pivot).applyQuaternion(qa).add(pivot);
  }
  const HIPS = new T.Vector3(-0.11, 0.33, 0), CENTRE = new T.Vector3();
  // Where the mouth is, held in the head's frame, for a paw raised to lick.
  const mouth = B.tripoHead_0.worldToLocal(model.localToWorld(new T.Vector3(0.43, 0.33, -0.03)));
  const headAt = model.worldToLocal(wp(B.tripoHead_0));
  const neckQ = new T.Quaternion();

  // Motion with weight: each of these follows its target like a body would.
  const so = (f, z, r = 0) => new SecondOrder(f, z, r);
  const dyn = {
    turn: so(2.5, 1), sit: so(0.9, 1), loaf: so(0.8, 1), lick: so(1.3, 1), yawn: so(1.5, 0.9), stretch: so(1.2, 1),
    wiggle: so(3, 0.8), purr: so(0.6, 1), look: so(1.2, 1),
    headYaw: so(2.6, 0.7), headPitch: so(2.4, 0.75), neckYaw: so(1.2, 0.9), neckPitch: so(1.2, 0.9),
    sink: so(4, 0.85, 1), nod: so(3.2, 0.85), coil: so(0.8, 1)
  };
  // Each tail joint, swing and lift: the further down, the slower and looser.
  const tailDyn = tail.map(() => [so(1, 1), so(1, 1)]);
  let ageNow = null;
  function setAge(A) {
    ageNow = A;
    dyn.sink.set(A.f, A.z, 1);
    dyn.nod.set(A.f * 0.8, A.z, 0);
    tail.forEach((b, k) => {
      const u = k / (tail.length - 1);
      tailDyn[k][0].set(mix(3.4, 1.7, u), mix(0.8, 0.42, u) * A.tailZ, 0);
      tailDyn[k][1].set(mix(3, 1.5, u), mix(0.85, 0.48, u) * A.tailZ, 0);
    });
  }

  // What the body feels: how fast it turns, and its acceleration in its own
  // axes (model units/s²), which the tail answers by lagging behind.
  let heading = null, turn = 0;
  const lastPos = V(), vel = V(), lastVel = V(), acc = V(), here = V(), toBody = new T.Quaternion();
  function sense(dt, given) {
    root.getWorldPosition(here);
    const f = AHEAD.clone().applyQuaternion(modelQ), h = Math.atan2(-f.z, f.x);
    if (heading === null || dt <= 0) { heading = h; lastPos.copy(here); return; }
    const spin = Math.atan2(Math.sin(h - heading), Math.cos(h - heading)) / dt;
    heading = h;
    turn = dyn.turn.update(dt, clamp(given ?? spin, -6, 6));
    const v = here.clone().sub(lastPos).divideScalar(dt * unit).applyQuaternion(toBody.copy(modelQ).invert());
    lastPos.copy(here);
    // More than a few body lengths in a frame is a teleport, not a motion.
    if (v.length() > 25) { vel.set(0, 0, 0); lastVel.set(0, 0, 0); acc.set(0, 0, 0); return; }
    vel.lerp(v, 1 - Math.exp(-30 * dt));
    acc.lerp(vel.clone().sub(lastVel).divideScalar(dt), 1 - Math.exp(-14 * dt)).clampLength(0, 14);
    lastVel.copy(vel);
  }

  // Small life at rest: the head glances about in quick turns, then holds;
  // the tail tip flicks now and then. Each cat has its own dice and its own
  // clock, so two cats never move in step.
  let seed = 12345 + 7919 * made++, glanceIn = 1, seat = 'stand', flickAt = -9, flickDir = 1, swishAt = -9, still = 0;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const drift = 100 * rand();
  const gaze = { yaw: 0, pitch: 0 };

  // A wrapped tail curls round on the side the camera sees, and only partway
  // when the camera is low, where a full curl would point the tail straight
  // at it. Both are picked as the wrap begins and kept, unless the camera
  // stays round the other side a while.
  const eye = V();
  let seen = false, wrapTo = 0, wrongFor = 0;
  model.traverse((o) => { if (o.isSkinnedMesh) o.onBeforeRender = (r, s, camera) => { eye.setFromMatrixPosition(camera.matrixWorld); seen = true; }; });
  function wrapToward(dt, wrap) {
    if (wrap < 0.01) { wrapTo = 0; return 0; }
    let d = 0, up = 0.3;
    if (seen) {
      const to = eye.clone().sub(root.getWorldPosition(V())).normalize();
      d = to.dot(SIDE.clone().negate().applyQuaternion(modelQ));
      up = to.y;
    }
    const amount = mix(0.62, 1, ss(0.35, 0.8, up));
    if (!wrapTo) wrapTo = (d < 0 ? -1 : 1) * amount;
    else if (Math.abs(d) > 0.2 && Math.sign(d) !== Math.sign(wrapTo)) {
      if ((wrongFor += dt) > 2.5) { wrapTo = Math.sign(d) * amount; wrongFor = 0; }
    } else wrongFor = 0;
    return wrapTo;
  }

  let phase = 0, moving = 0, run = 0;
  const toWorldFromPose = (pose, local) => local.clone().applyMatrix4(inner.matrix).applyMatrix4(pose);

  function animate(dt, time, m = {}) {
    const { pace = 0, rest: lie = 0, reach = 0, glance = 0, jump = -1, floor, cushion, curl = 0, call = 0, terrain, base = 0,
      look = null, idle = null, wiggle = 0, purr = 0, age = 'adult' } = m;
    time += drift;
    for (const [b, s] of rest) { b.position.copy(s.p); b.quaternion.copy(s.q); }
    root.updateMatrixWorld(true);
    model.getWorldQuaternion(modelQ);
    unit = model.getWorldScale(V()).y;
    const A = AGES[age] ?? AGES.adult;
    if (A !== ageNow) setAge(A);
    sense(dt, m.turn);

    // Gait from ground speed, in model units per second. Above a brisk walk
    // the cat bounds: the legs pair up, each paw is down for a shorter share
    // of the stride and the body floats between, so short legs cover the
    // ground in a few long strides instead of a patter. Each paw moves back
    // exactly as fast as the body goes forward, so it never skates.
    const v = pace / INNER;
    moving = T.MathUtils.damp(moving, ss(0.03, 0.25, v), 10, dt);
    run = T.MathUtils.damp(run, ss(0.95, 1.3, v), 4, dt);
    const cycle = mix(mix(0.2, 0.34, ss(0.1, 0.9, v)), 0.64, run) * A.stride;
    const duty = mix(mix(0.68, 0.6, ss(0.3, 0.9, v)), 0.34, run);
    const sweep = cycle * duty;
    if (v > 0.01) phase = (phase + (dt * v) / cycle) % 1;
    const air = jump >= 0;
    const gait = moving * (1 - lie) * (air ? 0 : 1);
    const bound = gait * run, walk = gait * (1 - run);
    const w = phase * TAU;
    const breath = Math.sin(time * 2.1);

    const crouch = pulse(jump, 0, 0.34), extension = pulse(jump, 0.25, 0.5), folded = pulse(jump, 0.43, 0.81);
    const foreLand = pulse(jump, 0.73, 0.97), hindLand = pulse(jump, 0.86, 1.12);

    // Resting poses blend in and out; a yawn keeps whatever the cat was doing.
    const kind = air || gait > 0.4 ? null : idle?.kind;
    const t = idle?.t ?? 0;
    if (!kind || kind === 'sit' || kind === 'loaf') seat = kind ?? 'stand';
    const sit = clamp(dyn.sit.update(dt, kind === 'sit' || kind === 'lick' || (kind === 'yawn' && seat === 'sit') ? 1 : 0), 0, 1);
    const loaf = clamp(dyn.loaf.update(dt, kind === 'loaf' || (kind === 'yawn' && seat === 'loaf') ? 1 : 0), 0, 1);
    const lick = clamp(dyn.lick.update(dt, kind === 'lick' ? ss(0.5, 1.1, t) : 0), 0, 1);
    const yawn = clamp(dyn.yawn.update(dt, kind === 'yawn' ? ss(0.1, 0.7, t) * (1 - ss(1.9, 2.6, t)) : 0), 0, 1.2);
    const stretch = clamp(dyn.stretch.update(dt, kind === 'stretch' ? ss(0, 1, t) * (1 - ss(2.4, 3.3, t)) : 0), 0, 1);
    const wig = clamp(dyn.wiggle.update(dt, air ? 0 : wiggle), 0, 1);
    const pur = clamp(dyn.purr.update(dt, purr), 0, 1);
    const shake = kind === 'yawn' ? Math.sin(TAU * 6 * (t - 2.5)) * pulse(t, 2.5, 3.1) : 0;
    // Standing, a yawn comes with a small stretch: chest down, front paws forward.
    const yawnBow = yawn * (1 - sit) * (1 - loaf);
    const calm = (1 - gait) * (1 - wig) * (1 - lick) * (1 - stretch) * (air ? 0 : 1);
    // A beat holds the cat to its pose: it makes no glances of its own then,
    // and lying down its tail only stirs at the tip.
    still = T.MathUtils.damp(still, lie > 0.02 || reach > 0 || glance !== 0 || call > 0 ? 1 : 0, 4, dt);
    const lying = ss(0.05, 0.35, lie), curled = curl * lie;
    const wrap = Math.max(curled, sit, 0.8 * loaf), side = wrapToward(dt, wrap);
    // Curled up, the body bends round toward the tail and the head tucks in.
    const coil = dyn.coil.update(dt, side * curled);

    // Body: a level back while walking, a deep crouch before a jump, low when
    // lying. A landing goes through the age's spring: a kitten bounces.
    const sink = -0.075 * crouch + 0.02 * extension + dyn.sink.update(dt, -0.035 * hindLand * A.land);
    root0.position.y += (-0.0025 * A.bob * Math.cos(2 * w) - 0.022) * walk - 0.006 * (1 - gait) * (1 - lie)
      + 0.0016 * breath * (1 - gait) + sink - 0.12 * lie - 0.115 * loaf - 0.15 * sit - 0.012 * pur - 0.045 * wig
      // Bounding: up between the pairs of paws, down as each pair takes the weight.
      + bound * (0.012 * A.bob * Math.cos(2 * TAU * (phase - 0.46)) - 0.018);
    root0.position.z += 0.0016 * Math.sin(w) * walk;
    // In a turn the hind end lags and the front leads; at speed the cat leans in.
    const swerve = clamp(turn * 0.13, -0.36, 0.36) * (1 - lie) * (1 - sit) * (1 - loaf) * (air ? 0.4 : 1);
    const arc = swerve + 0.6 * coil;
    const lean = clamp(-turn * v * 0.07, -0.16, 0.16) * gait;
    // Sitting: the rump goes down to the floor and the back curves up to the
    // shoulders, which stay over the planted front paws (the legs are short and
    // nearly straight); the neck rises from there and the head comes level.
    // A bound rocks the body over the hips.
    const pitchBody = 0.2 * sit - 0.38 * stretch - 0.2 * yawnBow - 0.09 * wig + 0.05 * loaf;
    rock(SIDE, pitchBody + 0.05 * bound * Math.sin(TAU * (phase - 0.15)), HIPS);
    rock(UP, -0.45 * arc, CENTRE);
    rock(AHEAD, lean, CENTRE);

    const bodyFlex = 0.016 * Math.sin(w) * walk - 0.16 * crouch + 0.22 * extension - 0.1 * foreLand;
    bend(B.tripoSpine_0, 0, bodyFlex);
    // A wiggle sways the hips under a still chest.
    const sway = 0.15 * wig * Math.sin(time * 19);
    bend(B.tripoSpine_1, sway, -0.06 * bound * Math.cos(TAU * (phase - 0.96)));
    bend(B.tripoSpine_2, 0.45 * arc - sway, 0.06 * stretch + 0.12 * sit, 0.012 * Math.sin(w + 0.6) * walk);
    bend(B.tripoSpine_3, 0.45 * arc, 0.05 * stretch + 0.12 * sit);
    const neck = 0.014 * Math.sin(w + Math.PI) * walk + 0.12 * crouch - 0.18 * extension + 0.08 * folded;

    // Head: where it wants to look, relative to the body, eased with a lag
    // that lets the head lead the neck. Body pitch is taken out so the gaze
    // stays level when the cat sits up or stretches.
    let lookYaw = 0, lookPitch = 0, lookOn = 0;
    if (look) {
      const d = model.worldToLocal(look.clone()).sub(headAt);
      const yaw = Math.atan2(-d.z, d.x);
      lookOn = 1 - ss(1.9, 2.5, Math.abs(yaw));
      lookYaw = clamp(yaw, -1.3, 1.3);
      lookPitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.55, 0.6);
    }
    const looking = clamp(dyn.look.update(dt, lookOn), 0, 1);
    // Glances: look somewhere and hold it; now and then look ahead again.
    if ((glanceIn -= dt) <= 0) {
      const ahead = rand() < 0.35;
      glanceIn = 1.6 + 3.8 * rand();
      gaze.yaw = ahead ? 0 : (rand() - 0.5) * 0.6;
      gaze.pitch = ahead ? 0 : (rand() - 0.3) * 0.3;
    }
    const glancing = calm * (1 - still) * (1 - 0.3 * sit - 0.5 * loaf) * (1 - 0.6 * pur);
    const lickT = kind === 'lick' ? t : 0;
    const stroke = (lickT * 2.2) % 1, dip = stroke < 0.3 ? ss(0, 0.3, stroke) : 1 - ss(0.3, 1, stroke);
    const licking = lick * (1 - pulse(lickT % 4.4, 3.3, 4.4));
    const settle = kind === 'yawn' ? pulse(t, 1.9, 2.9) : 0;
    const yawTo = mix(gaze.yaw * glancing, lookYaw, looking) + 0.5 * swerve + 0.3 * lick + glance + 0.2 * coil;
    const pitchTo = mix(gaze.pitch * glancing, lookPitch, looking) - lick * (0.3 + 0.16 * dip * licking) + 0.65 * yawn - 0.15 * settle - 0.3 * curled;
    const headYaw = dyn.headYaw.update(dt, yawTo), neckYaw = dyn.neckYaw.update(dt, yawTo);
    const headPitch = dyn.headPitch.update(dt, pitchTo), neckPitch = dyn.neckPitch.update(dt, pitchTo);
    const nod = dyn.nod.update(dt, 0.12 * foreLand + 0.1 * hindLand);
    bend(B.tripoSpine_3, 0.12 * neckYaw);
    // Spine_4 is the neck but also carries the shoulder blades: they stay with
    // the chest, so a raised head never lifts the front paws.
    neckQ.copy(B.tripoSpine_4.quaternion);
    bend(B.tripoSpine_4, 0.25 * neckYaw, -neck + 0.3 * neckPitch + 0.1 * yawn + 0.5 * sit);
    bend(B.tripoHead_0, 0.6 * headYaw, 0.6 * headPitch - 0.9 * pitchBody - 0.6 * sit - (0.12 * crouch - 0.08 * extension + 0.1 * call + 0.06 * reach) - nod,
      0.03 * Math.sin(time * 0.7) * (1 - gait) + 0.13 * pur + 0.1 * yawn + 0.2 * shake);
    neckQ.premultiply(q1.copy(B.tripoSpine_4.quaternion).invert());
    for (const b of [B.bone_10, B.tripoSpine_5]) { b.quaternion.premultiply(neckQ); b.position.applyQuaternion(neckQ); }

    // Tail: a chain that follows through. Its shape comes from the pose; a
    // travelling wave sways it with the stride or swishes it lazily at rest;
    // it lags behind turns and starts, and every joint eases toward its aim
    // a little later than the one before.
    const n = tail.length;
    if (time > swishAt) { swishAt = time + (3 + 5 * rand()) * (1 + lying); flickAt = time; flickDir = rand() < 0.5 ? -1 : 1; }
    const flick = pulse(time - flickAt, 0, 0.5) * flickDir * calm;
    const called = call > 0 ? 0.58 - call : 1;
    const lift0 = (0.15 * (1 - gait) + 0.8 * walk * A.tail + 1.05 * bound + 0.45 * lie * (1 - curl * 0.3)) * (1 - wrap)
      + 0.55 * wrap + 0.9 * sit + 0.45 * (extension + folded) + 0.25 * wig + 0.8 * stretch;
    const straight = 0.35 * walk + 0.85 * bound + 0.6 * (extension + folded) + 0.7 * wig + 0.4 * stretch;
    const tip = 0.2 * walk * A.tail * A.tail + 0.5 * pulse(called, 0, 0.45) - 0.25 * wig;
    const lazy = 0.2 * calm * mix(1, 0.55, pur) * (1 - 0.85 * lying), slow = mix(1, 0.5, pur);
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1);
      const wave = 0.14 * (0.3 + 0.7 * u) * Math.sin(w - 0.9 - 0.8 * k) * walk
        + lazy * (0.15 + 0.85 * u) * (Math.sin(time * 2 * slow - 1.0 * k) + 0.4 * Math.sin(time * 4.6 * slow + 1.7 - 1.3 * k))
        + mix(0.35 * u * u, 0.22 * ss(0.6, 1, u), lying) * flick + 0.3 * wig * u * u * Math.sin(time * 13 - 1.2 * k)
        + 0.25 * u * Math.sin(TAU * called / 0.45) * pulse(called, 0, 0.45);
      const swingTo = WRAP[k] * wrap * side + wave - turn * 0.06 * (0.4 + u) * (1 - wrap) + acc.z * 0.02 * (0.3 + u);
      // A wrapped tail lies flat along the floor: its tip uncurls, its root keeps its bend.
      const liftTo = LIFT[k] * lift0 + (straight + (k > 2 ? 0.8 * wrap : 0)) * tail.bends[k] + tip * ss(0.4, 1, u)
        + 0.1 * bound * Math.sin(w - 1.2 - 0.6 * k) - (acc.y * 0.022 - acc.x * 0.008) * (0.3 + u) - 0.08 * wrap * u;
      const [sw, li] = tailDyn[k];
      tail[k].rotateZ(-li.update(dt, liftTo));
      tail[k].rotateX(-sw.update(dt, swingTo));
    }
    root.updateMatrixWorld(true);

    // Legs. Each paw's place comes from the stride, then from the pose.
    for (const L of legs) {
      const home = L.home.clone();
      const f = (phase + mix(L.phase, L.gallop, run)) % 1;
      let x = 0, lift = 0, roll = 0;
      if (f < duty) x += sweep * (0.5 - f / duty) * gait;
      else {
        const s = (f - duty) / (1 - duty);
        x += sweep * (s * s * (3 - 2 * s) - 0.5) * gait;
        lift = Math.sin(Math.PI * s) ** 1.4 * (L.front ? 0.03 : 0.024) * (1 + 0.6 * ss(0.8, 1.6, v) + 0.6 * run) * gait;
        roll = (L.front ? 0.42 : -0.28) * Math.sin(Math.PI * s) * (L.front ? (s < 0.5 ? 1 : -0.3) : 1) * gait;
      }
      // Lying down: paws tucked a little forward under the chest and hips.
      x += (L.front ? 0.05 : 0.03) * lie;
      // Sitting: the front paws step back under the chest, one after the other.
      if (L.front) {
        const a = L.left ? 0.2 : 0.4;
        x -= 0.07 * ss(a, a + 0.4, sit);
        lift += 0.025 * pulse(sit, a, a + 0.4);
      }
      // ...and the hind feet lie flat, heel down behind the toes.
      if (!L.front) { x -= 0.06 * sit; lift -= 0.04 * sit; roll += 0.5 * sit; }
      // Loafing or curled up: every paw folded away under the body.
      x += (L.front ? -0.07 : 0.04) * loaf;
      lift += (L.front ? 0.045 : 0.035) * Math.max(loaf, curled);
      // Stretching: the front paws reach far out and press down.
      if (L.front) {
        x += 0.14 * stretch;
        lift += 0.03 * pulse(stretch, 0.1, 0.7);
        x += 0.08 * yawnBow;
      }
      // The wiggle treads the hind paws, left and right in turn.
      if (!L.front) lift += 0.014 * wig * Math.max(0, Math.sin(time * 19 + (L.left ? 0 : Math.PI)));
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
      // Paws follow the body's arc in a turn: front ones lead, hind ones lag.
      const yaw = (L.front ? 0.45 : -0.45) * arc, c = Math.cos(yaw), sn = Math.sin(yaw);
      const px = home.x + x, pz = home.z;
      let target = model.localToWorld(new T.Vector3(px * c + pz * sn, home.y + lift, -px * sn + pz * c));
      if (terrain && !air) {
        const s = terrain(target.x, target.z);
        if (s !== null) target.y += clamp(s - base, -0.04, 0.09) * (lift > 0.005 ? 0.6 : 1);
      }
      if (air && floor && cushion) {
        const take = 1 - ss(L.front ? 0.22 : 0.3, L.front ? 0.33 : 0.42, jump);
        const land = ss(L.front ? 0.78 : 0.9, L.front ? 0.9 : 1.02, jump);
        if (take > 0) target.lerp(toWorldFromPose(floor, home), take);
        if (land > 0) target.lerp(toWorldFromPose(cushion, home), land);
      }
      // Licking: the left forepaw comes up to the mouth, pad turned in.
      if (L.front && L.left && lick > 0) {
        const at = B.tripoHead_0.localToWorld(mouth.clone());
        target.lerp(at, lick * (1 - 0.25 * (1 - licking)));
        roll += 1.1 * lick;
      }
      solveLeg(L, target, roll);
    }
  }
  animate(0, 0);
  return { root, animate };
}

// Test only (?test&posetest=sit,purr,kitten ...): hold the cat in a state
// where it stands, so it can be looked at and screenshotted.
export function previewMotion(spec, time, root, m) {
  const on = new Set(spec.split(','));
  for (const kind of ['sit', 'loaf', 'lick', 'yawn', 'stretch']) if (on.has(kind)) m.idle = { kind, t: kind === 'yawn' || kind === 'stretch' ? time % 5 : time };
  if (on.has('lie')) { m.rest = 1; m.curl = 1; }
  if (on.has('crouch')) m.rest = 0.38;
  if (on.has('wiggle')) m.wiggle = ss(0, 0.6, time % 4) * (1 - ss(2.8, 3.2, time % 4));
  if (on.has('purr')) m.purr = 1;
  // The drawn cat's own actions (spritecat.js ATLAS).
  for (const act of ['eat', 'drink', 'dig', 'knead']) if (on.has(act)) m.act = act;
  if (on.has('turn')) { m.pace = 0.8; m.turn = 2.8 * Math.sin(time * 1.2); }
  if (on.has('run')) m.pace = 1.8;
  if (on.has('look')) m.look = root.localToWorld(new T.Vector3(1.1 * Math.sin(time * 0.8), 0.45 + 0.35 * Math.sin(time * 1.9), -1.2));
  for (const age of ['kitten', 'young', 'adult']) if (on.has(age)) m.age = age;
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

// Tripo gave the tail a single bone, so it swung like a stick. Grow a chain
// of bones down its middle and share its skin out along the chain. The middle
// line joins the centres of rings at equal distance over the surface from
// where the tail leaves the body; each vertex is split between the two chain
// bones either side of its place along that line, so the skin bends smoothly.
function growTail(model, B, count = 6) {
  let sk;
  model.traverse((o) => { if (o.isSkinnedMesh) sk = o; });
  const old = sk.skeleton, slot = old.bones.indexOf(B.bone_2);
  const geo = sk.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const n = pos.count;
  model.updateMatrixWorld(true);
  const toModel = model.matrixWorld.clone().invert().multiply(sk.matrixWorld);
  const own = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === slot) own[i] += sw.getComponent(i, k);
  // The tail proper, welded across texture seams.
  const id = new Int32Array(n).fill(-1), keys = new Map(), pts = [];
  const v = new T.Vector3();
  for (let i = 0; i < n; i++) {
    if (own[i] <= 0.5) continue;
    v.fromBufferAttribute(pos, i).applyMatrix4(toModel);
    const key = `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
    let k = keys.get(key);
    if (k === undefined) { k = pts.length; keys.set(key, k); pts.push(v.clone()); }
    id[i] = k;
  }
  // Distance over the surface from the rim next to the body, relaxed edge by
  // edge until nothing shortens.
  const dist = new Float64Array(pts.length).fill(Infinity), edges = [], index = geo.index;
  for (let t = 0; t < index.count; t += 3) {
    const a = id[index.getX(t)], b = id[index.getX(t + 1)], c = id[index.getX(t + 2)];
    if (a >= 0 && b >= 0 && c >= 0) edges.push(a, b, b, c, c, a);
    else for (const k of [a, b, c]) if (k >= 0) dist[k] = 0;
  }
  const lens = new Float32Array(edges.length / 2);
  for (let e = 0; e < lens.length; e++) lens[e] = pts[edges[2 * e]].distanceTo(pts[edges[2 * e + 1]]);
  for (let changed = true; changed;) {
    changed = false;
    for (let e = 0; e < lens.length; e++) {
      const a = edges[2 * e], b = edges[2 * e + 1];
      if (dist[a] + lens[e] < dist[b]) { dist[b] = dist[a] + lens[e]; changed = true; }
      else if (dist[b] + lens[e] < dist[a]) { dist[a] = dist[b] + lens[e]; changed = true; }
    }
  }
  let far = 0;
  for (const d of dist) if (d < Infinity) far = Math.max(far, d);
  const RINGS = 10, rings = Array.from({ length: RINGS + 1 }, () => ({ sum: new T.Vector3(), count: 0 }));
  pts.forEach((p, k) => {
    if (dist[k] === Infinity) return;
    const r = rings[dist[k] === 0 ? 0 : 1 + Math.min(RINGS - 1, Math.floor((dist[k] / far) * RINGS))];
    r.sum.add(p);
    r.count++;
  });
  let line = resample(rings.filter((r) => r.count).map((r) => r.sum.divideScalar(r.count)), 48);
  for (let it = 0; it < 40; it++) line = line.map((p, j) => (j === 0 || j === line.length - 1 ? p : p.clone().multiplyScalar(0.5).addScaledVector(line[j - 1], 0.25).addScaledVector(line[j + 1], 0.25)));
  line = resample(line, 48);
  const joints = resample(line, count + 1);

  // The chain: each bone points down the tail, its z axis across the cat, so
  // bending about z lifts the tail and about x swings it sideways.
  const bones = [], z = new T.Vector3(0, 0, 1), x = new T.Vector3(), y = new T.Vector3(), frame = new T.Matrix4(), local = new T.Matrix4();
  const modelInv = model.matrixWorld.clone().invert();
  bones.bends = [0];
  let parent = B.tripoSpine_0;
  for (let k = 0; k < count; k++) {
    const last = y.clone();
    y.subVectors(joints[k + 1], joints[k]).normalize();
    x.crossVectors(y, z).normalize();
    frame.makeBasis(x, y, new T.Vector3().crossVectors(x, y)).setPosition(joints[k]);
    const bone = new T.Bone();
    bone.name = `tail_${k}`;
    local.copy(modelInv).multiply(parent.matrixWorld).invert().multiply(frame).decompose(bone.position, bone.quaternion, bone.scale);
    parent.add(bone);
    bone.updateMatrixWorld(true);
    if (k) bones.bends.push(Math.atan2(last.clone().cross(y).z, last.dot(y)));
    bones.push(bone);
    parent = bone;
  }

  // Where along the line each vertex lies. Skin that is only partly the
  // tail's (the rump round its root) stays on the first bone.
  const acc = [0];
  for (let j = 1; j < line.length; j++) acc.push(acc[j - 1] + line[j].distanceTo(line[j - 1]));
  const seg = acc[acc.length - 1] / count, first = old.bones.length, l3 = new T.Line3(), cp = new T.Vector3();
  for (let i = 0; i < n; i++) {
    if (!own[i]) continue;
    v.fromBufferAttribute(pos, i).applyMatrix4(toModel);
    let best = Infinity, s = 0;
    for (let j = 1; j < line.length; j++) {
      l3.set(line[j - 1], line[j]);
      const f = l3.closestPointToPointParameter(v, true);
      const d = l3.at(f, cp).distanceToSquared(v);
      if (d < best) { best = d; s = acc[j - 1] + f * (acc[j] - acc[j - 1]); }
    }
    const at = clamp((s * ss(0.2, 0.8, own[i])) / seg - 0.5, 0, count - 1);
    const a = Math.floor(at), f = at - a;
    let k0 = 0;
    for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === slot) k0 = k;
    si.setComponent(i, k0, first + a);
    sw.setComponent(i, k0, own[i] * (1 - f));
    if (f < 0.004 || a + 1 >= count) { sw.setComponent(i, k0, own[i]); continue; }
    // The next bone takes the free (or weakest) slot.
    let k1 = -1;
    for (let k = 0; k < 4; k++) if (k !== k0 && (k1 < 0 || sw.getComponent(i, k) < sw.getComponent(i, k1))) k1 = k;
    si.setComponent(i, k1, first + a + 1);
    sw.setComponent(i, k1, own[i] * f);
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += sw.getComponent(i, k);
    for (let k = 0; k < 4; k++) sw.setComponent(i, k, sw.getComponent(i, k) / sum);
  }
  si.needsUpdate = sw.needsUpdate = true;
  sk.updateMatrixWorld(true);
  const inverses = bones.map((b) => b.matrixWorld.clone().invert().multiply(sk.matrixWorld));
  sk.bind(new T.Skeleton([...old.bones, ...bones], [...old.boneInverses, ...inverses]), sk.bindMatrix);
  return bones;
}

// Points spaced evenly along a polyline.
function resample(points, count) {
  const acc = [0];
  for (let i = 1; i < points.length; i++) acc.push(acc[i - 1] + points[i].distanceTo(points[i - 1]));
  const out = [];
  for (let j = 0, i = 1; j < count; j++) {
    const s = (acc[acc.length - 1] * j) / (count - 1);
    while (i < points.length - 1 && acc[i] < s) i++;
    out.push(points[i - 1].clone().lerp(points[i], clamp((s - acc[i - 1]) / Math.max(acc[i] - acc[i - 1], 1e-9), 0, 1)));
  }
  return out;
}
