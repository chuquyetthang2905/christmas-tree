import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type V3 = [number, number, number];

/** Khối cơ bản dùng chung (chỉ dùng lúc dựng, không render trực tiếp). */
export const PRIM = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(0.5, 12, 8),
  sphereHi: new THREE.SphereGeometry(0.5, 18, 12),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone: new THREE.ConeGeometry(0.5, 1, 12),
  cone8: new THREE.ConeGeometry(0.5, 1, 8),
  torus: new THREE.TorusGeometry(0.5, 0.18, 8, 20),
};

/**
 * Gộp nhiều khối thành MỘT BufferGeometry có màu theo đỉnh
 * => cả một ngôi nhà/người tuyết/đống quà chỉ tốn 1 draw call.
 */
export class GeoBuilder {
  private parts: THREE.BufferGeometry[] = [];
  /** ma trận gốc áp cho mọi khối thêm vào (vd vị trí ngôi nhà) */
  base = new THREE.Matrix4();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private c = new THREE.Color();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 | number = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    this.e.set(rot[0], rot[1], rot[2]);
    this.q.setFromEuler(this.e);
    if (typeof scale === 'number') this.s.setScalar(scale);
    else this.s.set(scale[0], scale[1], scale[2]);
    this.m.compose(this.p.set(pos[0], pos[1], pos[2]), this.q, this.s).premultiply(this.base);
    g.applyMatrix4(this.m);
    this.c.set(color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = this.c.r;
      arr[i * 3 + 1] = this.c.g;
      arr[i * 3 + 2] = this.c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
    return this;
  }

  /** Thêm thanh (dầm gỗ, cành) nối hai điểm. */
  beam(a: V3, b: V3, thick: number, color: THREE.ColorRepresentation) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    const g = PRIM.box.clone();
    g.scale(thick, len, thick);
    // căn trục Y của hộp theo hướng a→b
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.applyQuaternion(quat);
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    this.add(g, color);
    g.dispose();
    return this;
  }

  get size() {
    return this.parts.length;
  }

  build(): THREE.BufferGeometry {
    const out = this.parts.length ? mergeGeometries(this.parts, false) : new THREE.BufferGeometry();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    out.computeBoundingSphere();
    return out;
  }
}
