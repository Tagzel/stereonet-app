import {
  dipVector,
  lineToVector,
  normalize,
  strikeVector,
  toRad,
  type Line,
  type Plane,
  type Vec3,
} from '../geometry';
import { add, cross, dot, scale } from '../geometry/vector';

/**
 * Equal-area (Schmidt / Lambert) preserves area: use it for statistics and contouring.
 * Equal-angle (Wulff / stereographic) preserves angles and maps circles to circles.
 */
export type NetType = 'equal-area' | 'equal-angle';

/** A point on the unit-radius net: x = East, y = North (math orientation, y up). */
export interface NetPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Project a lower-hemisphere unit vector (x = N, y = E, z = Down) onto the
 * unit circle. Upper-hemisphere vectors are flipped first (lines are axial).
 */
export function projectVector(v: Vec3, net: NetType): NetPoint {
  let [n, e, d] = normalize(v);
  if (d < 0) { n = -n; e = -e; d = -d; }
  const h = Math.hypot(n, e);
  if (h < 1e-12) return { x: 0, y: 0 };
  // Angle from the vertical (centre of the net).
  const theta = Math.atan2(h, d);
  const r = net === 'equal-area' ? Math.SQRT2 * Math.sin(theta / 2) : Math.tan(theta / 2);
  return { x: (r * e) / h, y: (r * n) / h };
}

export const projectLine = (l: Line, net: NetType): NetPoint => projectVector(lineToVector(l), net);

/** Inverse projection: net point (inside the unit circle) → lower-hemisphere line vector. */
export function unprojectPoint(p: NetPoint, net: NetType): Vec3 | null {
  const r = Math.hypot(p.x, p.y);
  if (r > 1 + 1e-9) return null;
  const theta = net === 'equal-area' ? 2 * Math.asin(Math.min(1, r / Math.SQRT2)) : 2 * Math.atan(r);
  if (r < 1e-12) return [0, 0, 1];
  const s = Math.sin(theta);
  return [(s * p.y) / r, (s * p.x) / r, Math.cos(theta)];
}

/** Sample a plane's great circle from one strike end to the other (lower hemisphere). */
export function greatCirclePoints(p: Plane, net: NetType, steps = 90): NetPoint[] {
  const s = strikeVector(p);
  const d = dipVector(p);
  const pts: NetPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (Math.PI * i) / steps;
    pts.push(projectVector(add(scale(s, Math.cos(a)), scale(d, Math.sin(a))), net));
  }
  return pts;
}

/**
 * Small circle (cone) of half-angle `halfAngleDeg` around an axis. Returns one or
 * more polylines: only the lower-hemisphere part is drawn, and where the cone
 * crosses the primitive the antipodal cone's part is drawn too (as on a real net).
 */
export function smallCirclePolylines(axis: Vec3, halfAngleDeg: number, net: NetType, steps = 180): NetPoint[][] {
  const a = normalize(axis);
  // Two unit vectors perpendicular to the axis.
  const helper: Vec3 = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = normalize(cross(a, helper));
  const w = cross(a, u);
  const c = Math.cos(toRad(halfAngleDeg));
  const s = Math.sin(toRad(halfAngleDeg));
  const lines: NetPoint[][] = [];
  for (const sign of [1, -1]) {
    let current: NetPoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const phi = (2 * Math.PI * i) / steps;
      const v = add(scale(a, sign * c), add(scale(u, s * Math.cos(phi)), scale(w, s * Math.sin(phi))));
      if (v[2] >= -1e-12) {
        current.push(projectVector(v, net));
      } else if (current.length) {
        lines.push(current);
        current = [];
      }
    }
    if (current.length) lines.push(current);
  }
  // Arcs that wrap past phi = 0 come out as two pieces sharing an end point; that draws seamlessly.
  return lines.filter((l) => l.length > 1);
}

export interface NetGrid {
  readonly greatCircles: NetPoint[][];
  readonly smallCircles: NetPoint[][];
}

/**
 * Meridional net grid: great circles striking N–S (dipping E and W) and small
 * circles about the horizontal N–S axis, every `spacing` degrees.
 */
export function netGrid(net: NetType, spacing = 10): NetGrid {
  const greatCircles: NetPoint[][] = [];
  const smallCircles: NetPoint[][] = [];
  for (let dip = spacing; dip < 90; dip += spacing) {
    greatCircles.push(greatCirclePoints({ dipDirection: 90, dip }, net));
    greatCircles.push(greatCirclePoints({ dipDirection: 270, dip }, net));
    smallCircles.push(...smallCirclePolylines([1, 0, 0], dip, net));
  }
  return { greatCircles, smallCircles };
}

/** Is a vector within `tolDeg` of lying in a plane? Handy for click-to-snap. */
export const isInPlane = (v: Vec3, normal: Vec3, tolDeg = 1): boolean =>
  Math.abs(dot(normalize(v), normalize(normal))) <= Math.sin(toRad(tolDeg));
