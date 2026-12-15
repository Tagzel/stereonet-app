import { normAzimuth, toDeg, toRad } from './angles';
import { GeometryError, type Line, type Plane } from './types';
import { EPS, normalize, type Vec3 } from './vector';

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new GeometryError(`${name} must be a number`);
}

function assertRange(value: number, min: number, max: number, name: string): void {
  assertFinite(value, name);
  if (value < min || value > max) {
    throw new GeometryError(`${name} must be between ${min}° and ${max}° (got ${value})`);
  }
}

// ---------------------------------------------------------------------------
// Constructors (all user input enters the engine through these)
// ---------------------------------------------------------------------------

/** Plane from dip direction / dip (default convention), e.g. plane(120, 30) = 120/30. */
export function plane(dipDirection: number, dip: number): Plane {
  assertFinite(dipDirection, 'Dip direction');
  assertRange(dip, 0, 90, 'Dip');
  return { dipDirection: normAzimuth(dipDirection), dip };
}

/**
 * Plane from right-hand-rule strike / dip: the plane dips to the right when you
 * look along the strike direction, so dip direction = strike + 90°.
 */
export function planeFromStrikeRHR(strike: number, dip: number): Plane {
  assertFinite(strike, 'Strike');
  return plane(strike + 90, dip);
}

const QUADRANT_AZIMUTH: Record<string, number> = {
  N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315,
};

/**
 * Plane from strike / dip plus dip quadrant, e.g. 030/40 SE (common in textbooks).
 * Either strike end may be given; the quadrant picks which side the plane dips.
 */
export function planeFromStrikeQuadrant(strike: number, dip: number, quadrant: string): Plane {
  const q = QUADRANT_AZIMUTH[quadrant.trim().toUpperCase()];
  if (q === undefined) throw new GeometryError(`Unknown dip quadrant "${quadrant}"`);
  assertFinite(strike, 'Strike');
  const a = normAzimuth(strike + 90);
  const b = normAzimuth(strike - 90);
  const diff = (x: number) => Math.abs(((x - q + 540) % 360) - 180);
  if (Math.abs(diff(a) - diff(b)) < 1e-6) {
    throw new GeometryError(`Quadrant ${quadrant} is parallel to strike ${strike}°; it cannot pick a dip side`);
  }
  return plane(diff(a) < diff(b) ? a : b, dip);
}

/** Line from trend / plunge. */
export function line(trend: number, plunge: number): Line {
  assertFinite(trend, 'Trend');
  assertRange(plunge, 0, 90, 'Plunge');
  return { trend: normAzimuth(trend), plunge };
}

/** Right-hand-rule strike of a plane (dip direction − 90°). */
export const strikeOf = (p: Plane): number => normAzimuth(p.dipDirection - 90);

// ---------------------------------------------------------------------------
// Vector conversions (x = North, y = East, z = Down)
// ---------------------------------------------------------------------------

export function lineToVector(l: Line): Vec3 {
  const t = toRad(l.trend);
  const p = toRad(l.plunge);
  return [Math.cos(p) * Math.cos(t), Math.cos(p) * Math.sin(t), Math.sin(p)];
}

/**
 * Convert any direction to a line in the lower hemisphere. Lines are axial
 * (v and −v are the same line), so an upward vector is flipped.
 * Horizontal lines are reported with trend in [0°, 180°) so results are stable.
 */
export function vectorToLine(v: Vec3): Line {
  let [x, y, z] = normalize(v);
  if (z < -EPS) {
    x = -x; y = -y; z = -z;
  }
  if (Math.abs(z) <= EPS) {
    z = 0;
    const t = normAzimuth(toDeg(Math.atan2(y, x)));
    if (t >= 180 - 1e-9) { x = -x; y = -y; }
  }
  if (Math.hypot(x, y) < 1e-12) return { trend: 0, plunge: 90 };
  const trend = normAzimuth(toDeg(Math.atan2(y, x)));
  const plunge = toDeg(Math.asin(Math.min(1, z)));
  return { trend, plunge };
}

/** Pole (normal) of a plane as a lower-hemisphere line. */
export function poleOf(p: Plane): Line {
  return { trend: normAzimuth(p.dipDirection + 180), plunge: 90 - p.dip };
}

/** Plane whose pole is the given line. */
export function poleToPlane(pole: Line): Plane {
  return { dipDirection: normAzimuth(pole.trend + 180), dip: 90 - pole.plunge };
}

export const planeNormal = (p: Plane): Vec3 => lineToVector(poleOf(p));

/** Convert a plane normal (either sense) back to a plane. */
export const normalToPlane = (n: Vec3): Plane => poleToPlane(vectorToLine(n));

/** Unit vector along the RHR strike of a plane (horizontal). */
export function strikeVector(p: Plane): Vec3 {
  const s = toRad(strikeOf(p));
  return [Math.cos(s), Math.sin(s), 0];
}

/** Unit vector down the dip of a plane. */
export const dipVector = (p: Plane): Vec3 => lineToVector({ trend: p.dipDirection, plunge: p.dip });
