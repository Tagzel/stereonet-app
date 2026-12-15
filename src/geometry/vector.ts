/**
 * Minimal 3D vector maths.
 *
 * Coordinate system used throughout the engine (geographic, right-handed):
 *   x = North, y = East, z = Down.
 * A line with trend t and plunge p is the unit vector
 *   (cos p · cos t, cos p · sin t, sin p).
 * "Lower hemisphere" therefore means z ≥ 0.
 */
export type Vec3 = readonly [number, number, number];

export const EPS = 1e-9;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const negate = (a: Vec3): Vec3 => [-a[0], -a[1], -a[2]];

export function normalize(a: Vec3): Vec3 {
  const n = norm(a);
  if (n < EPS) throw new Error('Cannot normalize a zero-length vector');
  return [a[0] / n, a[1] / n, a[2] / n];
}

/** Clamp to [-1, 1] before acos/asin to absorb floating-point noise. */
export const clampUnit = (x: number): number => Math.max(-1, Math.min(1, x));

/** Angle between two vectors in radians, 0..π. */
export const angleBetween = (a: Vec3, b: Vec3): number =>
  Math.acos(clampUnit(dot(normalize(a), normalize(b))));
