// Small helpers to build detailed models as one merged geometry each,
// so a whole lattice tower costs a single draw call.

import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type P = [number, number, number];
const UP = new Vector3(0, 1, 0);

export const box = (size: P, at: P) => new BoxGeometry(...size).translate(...at);

/** A square bar between two points. */
export function beam(from: P, to: P, width: number, depth = width): BufferGeometry {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const direction = b.clone().sub(a);
  const length = direction.length();
  const turn = new Quaternion().setFromUnitVectors(UP, direction.normalize());
  return new BoxGeometry(width, length, depth).applyMatrix4(
    new Matrix4().compose(a.add(b).multiplyScalar(0.5), turn, new Vector3(1, 1, 1)),
  );
}

/** A round pipe between two points. */
export function pipe(from: P, to: P, radius: number, sides = 10): BufferGeometry {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const direction = b.clone().sub(a);
  const length = direction.length();
  const turn = new Quaternion().setFromUnitVectors(UP, direction.normalize());
  return new CylinderGeometry(radius, radius, length, sides).applyMatrix4(
    new Matrix4().compose(a.add(b).multiplyScalar(0.5), turn, new Vector3(1, 1, 1)),
  );
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  // Some three.js shapes are indexed and some are not; make them all alike.
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  parts.forEach((g) => g.dispose());
  return merged;
}
