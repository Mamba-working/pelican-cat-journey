// Collision for the generated room. The Atlas mesh carries the same shape as the
// splats the player sees, so the cat collides with what is drawn, not with a guess.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);

export class World {
  constructor(geometry) {
    this.geometry = geometry;
    this.bvh = new MeshBVH(geometry);
    this.ray = new THREE.Ray();
    this.box = new THREE.Box3();
    this.n = new THREE.Vector3();
    this.p1 = new THREE.Vector3();
    this.p2 = new THREE.Vector3();
    this.dir = new THREE.Vector3();
    this.tri = new THREE.Triangle();
  }

  static async loadGeometry(url) {
    const gltf = await new GLTFLoader().loadAsync(url);
    gltf.scene.updateMatrixWorld(true);
    const parts = [];
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      let g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
      if (g.index) g = g.toNonIndexed();
      parts.push(g);
    });
    return mergeGeometries(parts, false);
  }

  static from(geometries) {
    return new World(mergeGeometries(geometries.map((g) => (g.index ? g.toNonIndexed() : g)), false));
  }

  normalOf(hit, out) {
    if (hit.face?.normal) return out.copy(hit.face.normal);
    const pos = this.geometry.attributes.position;
    const index = this.geometry.index;
    const i = hit.faceIndex * 3;
    const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2;
    this.tri.setFromAttributeAndIndices(pos, a, b, c);
    return this.tri.getNormal(out);
  }

  cast(origin, direction, far) {
    this.ray.origin.copy(origin);
    this.ray.direction.copy(direction).normalize();
    const hit = this.bvh.raycastFirst(this.ray, THREE.DoubleSide, 0, far);
    if (!hit) return null;
    const normal = this.normalOf(hit, new THREE.Vector3());
    if (normal.dot(this.ray.direction) > 0) normal.negate();
    return { distance: hit.distance, point: hit.point.clone(), normal };
  }

  // Every surface a downward ray crosses, top first.
  surfaces(x, yTop, z, depth) {
    const out = [];
    let y = yTop;
    for (let i = 0; i < 12; i++) {
      const hit = this.cast(new THREE.Vector3(x, y, z), DOWN, depth - (yTop - y));
      if (!hit) break;
      out.push({ y: hit.point.y, normal: hit.normal, walk: hit.normal.y > 0.55 });
      y = hit.point.y - 0.004;
      if (yTop - y >= depth) break;
    }
    return out;
  }

  // The surface directly under (x, yFrom, z). A steep first hit (the side of a
  // pillow, the lip of a cushion) means there is nothing to stand on here.
  ground(x, yFrom, z, maxDrop = 3) {
    const hit = this.cast(new THREE.Vector3(x, yFrom, z), DOWN, maxDrop);
    if (!hit || hit.normal.y <= 0.55) return null;
    return { y: hit.point.y, normal: hit.normal };
  }

  // The highest walkable surface at or below yTop with `room` of free space
  // above it: a cabinet top under a shelf is skipped when the shelf is too low.
  landing(x, yTop, z, depth, room) {
    const list = this.surfaces(x, yTop, z, depth);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s.walk) continue;
      const above = i > 0 ? list[i - 1].y : Infinity;
      if (above - s.y >= room) return s;
    }
    return null;
  }

  // Distance by which `to` sits beyond the first surface between `from` and
  // `to`; 0 when the segment is clear. Orientation-free clipping test.
  crossing(from, to) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 1e-6) return 0;
    const hit = this.cast(from, dir, len);
    return hit ? len - hit.distance : 0;
  }

  clearance(x, y, z, height) {
    const hit = this.cast(new THREE.Vector3(x, y, z), UP, height);
    return hit ? hit.distance : Infinity;
  }

  // Push a horizontal capsule out of walls and furniture sides. Floors and
  // tabletops are left to ground(); ceilings are left to clearance().
  pushOut(segment, radius, iterations = 3) {
    let moved = false;
    for (let k = 0; k < iterations; k++) {
      let any = false;
      this.box.makeEmpty();
      this.box.expandByPoint(segment.start).expandByPoint(segment.end).expandByScalar(radius);
      this.bvh.shapecast({
        intersectsBounds: (b) => b.intersectsBox(this.box),
        intersectsTriangle: (tri) => {
          tri.getNormal(this.n);
          if (Math.abs(this.n.y) > 0.72) return false;
          const d = tri.closestPointToSegment(segment, this.p1, this.p2);
          if (d >= radius) return false;
          this.dir.subVectors(this.p2, this.p1);
          this.dir.y = 0;
          if (this.dir.lengthSq() < 1e-10) this.dir.set(this.n.x, 0, this.n.z);
          if (this.dir.lengthSq() < 1e-10) return false;
          this.dir.normalize();
          const depth = radius - d;
          segment.start.addScaledVector(this.dir, depth);
          segment.end.addScaledVector(this.dir, depth);
          any = moved = true;
          return false;
        }
      });
      if (!any) break;
    }
    return moved;
  }

  // Depth of a point behind the nearest surface (0 when it is in front of it).
  // Used by the test hooks to catch paws, head or camera inside furniture.
  inside(point, maxDistance = 0.25) {
    const hit = this.bvh.closestPointToPoint(point, {}, 0, maxDistance);
    if (!hit) return 0;
    const normal = this.normalOf(hit, this.n);
    const behind = this.dir.subVectors(point, hit.point).dot(normal);
    return behind < 0 ? hit.distance : 0;
  }

  // How far the capsule sits inside steep geometry; 0 means clear.
  penetration(segment, radius) {
    let worst = 0;
    this.box.makeEmpty();
    this.box.expandByPoint(segment.start).expandByPoint(segment.end).expandByScalar(radius);
    this.bvh.shapecast({
      intersectsBounds: (b) => b.intersectsBox(this.box),
      intersectsTriangle: (tri) => {
        tri.getNormal(this.n);
        if (Math.abs(this.n.y) > 0.72) return false;
        const d = tri.closestPointToSegment(segment, this.p1, this.p2);
        if (d < radius) worst = Math.max(worst, radius - d);
        return false;
      }
    });
    return worst;
  }
}

// A floor slab under the explored area and walls along its edge, so a hole in
// the generated mesh never drops the cat out of the room.
export function boundaryGeometry(polygon, floorY, height) {
  const pos = [];
  for (let i = 0; i < polygon.length; i++) {
    const [ax, az] = polygon[i], [bx, bz] = polygon[(i + 1) % polygon.length];
    pos.push(ax, floorY - 0.05, az, bx, floorY - 0.05, bz, bx, floorY + height, bz);
    pos.push(ax, floorY - 0.05, az, bx, floorY + height, bz, ax, floorY + height, az);
  }
  const [cx, cz] = polygon.reduce(([x, z], [px, pz]) => [x + px / polygon.length, z + pz / polygon.length], [0, 0]);
  for (let i = 0; i < polygon.length; i++) {
    const [ax, az] = polygon[i], [bx, bz] = polygon[(i + 1) % polygon.length];
    pos.push(cx, floorY - 0.012, cz, bx, floorY - 0.012, bz, ax, floorY - 0.012, az);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

export function insidePolygon(polygon, x, z) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i], [xj, zj] = polygon[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
