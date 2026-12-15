import { azimuthDiff, normAzimuth, toDeg, toRad } from './angles';
import { describeLine, describePlane, fmtAngle, fmtAzimuth, fmtLine, fmtPlane } from './format';
import {
  dipVector,
  line as makeLine,
  lineToVector,
  normalToPlane,
  poleToPlane,
  planeNormal,
  poleOf,
  strikeOf,
  strikeVector,
  vectorToLine,
} from './orientation';
import { GeometryError, type Derivation, type Line, type Plane } from './types';
import { add, clampUnit, cross, dot, EPS, negate, norm, normalize, scale, sub } from './vector';

/** Below this angle (degrees) two orientations are treated as parallel. */
const PARALLEL_TOLERANCE_DEG = 0.01;

const deg = (x: number, d = 1) => `${fmtAngle(x, d)}°`;

// ---------------------------------------------------------------------------
// Poles
// ---------------------------------------------------------------------------

export function pole(p: Plane, name = 'the plane'): Derivation<Line> {
  const value = poleOf(p);
  return {
    value,
    summary: `Pole to ${name} is ${fmtLine(value)}.`,
    steps: [
      `${name} is ${describePlane(p)}.`,
      `The pole is the line perpendicular to the plane. It points opposite the dip direction: ${fmtAzimuth(p.dipDirection)}° + 180° = ${fmtAzimuth(value.trend)}°.`,
      `It plunges at 90° − dip = 90° − ${fmtAngle(p.dip)}° = ${fmtAngle(value.plunge)}°.`,
      `So the pole is ${describeLine(value)}. On the net it plots 90° away from the great circle, on the side opposite the dip.`,
    ],
  };
}

export function planeFromPole(l: Line, name = 'the line'): Derivation<Plane> {
  const value = poleToPlane(l);
  return {
    value,
    summary: `The plane with pole ${fmtLine(l)} is ${fmtPlane(value)}.`,
    steps: [
      `${name} is ${describeLine(l)}.`,
      `The plane perpendicular to it dips toward the opposite azimuth: ${fmtAzimuth(l.trend)}° + 180° = ${fmtAzimuth(value.dipDirection)}°.`,
      `Its dip is 90° − plunge = ${fmtAngle(value.dip)}°, giving ${describePlane(value)}.`,
    ],
  };
}

// ---------------------------------------------------------------------------
// Intersections and angles
// ---------------------------------------------------------------------------

export function intersection(a: Plane, b: Plane, names: [string, string] = ['A', 'B']): Derivation<Line> {
  const na = planeNormal(a);
  const nb = planeNormal(b);
  const c = cross(na, nb);
  const sinAngle = norm(c);
  if (toDeg(Math.asin(clampUnit(sinAngle))) < PARALLEL_TOLERANCE_DEG) {
    throw new GeometryError(`Planes ${names[0]} and ${names[1]} are parallel, so they have no single line of intersection.`);
  }
  const value = vectorToLine(c);
  return {
    value,
    summary: `Planes ${names[0]} and ${names[1]} intersect along ${fmtLine(value)}.`,
    steps: [
      `${names[0]} is ${describePlane(a)}; its pole is ${fmtLine(poleOf(a))}.`,
      `${names[1]} is ${describePlane(b)}; its pole is ${fmtLine(poleOf(b))}.`,
      `The intersection line lies in both planes, so it is perpendicular to both poles. It is the pole of the plane that contains the two poles (the cross product of the pole vectors).`,
      `On the net it is where the two great circles cross: ${describeLine(value)}.`,
    ],
  };
}

export interface AnglePair {
  /** Acute angle, 0–90°. */
  readonly acute: number;
  /** Obtuse (supplementary) angle, 90–180°. */
  readonly obtuse: number;
}

function anglePair(u: ReturnType<typeof lineToVector>, v: ReturnType<typeof lineToVector>): AnglePair {
  const acute = toDeg(Math.acos(Math.abs(clampUnit(dot(u, v)))));
  return { acute, obtuse: 180 - acute };
}

export function angleBetweenPlanes(a: Plane, b: Plane, names: [string, string] = ['A', 'B']): Derivation<AnglePair> {
  const value = anglePair(planeNormal(a), planeNormal(b));
  return {
    value,
    summary: `The dihedral angles between ${names[0]} and ${names[1]} are ${deg(value.acute)} and ${deg(value.obtuse)}.`,
    steps: [
      `${names[0]} = ${fmtPlane(a)} has pole ${fmtLine(poleOf(a))}; ${names[1]} = ${fmtPlane(b)} has pole ${fmtLine(poleOf(b))}.`,
      `The angle between two planes equals the angle between their poles. Measure it along the great circle through both poles.`,
      `cos θ = |pole₁ · pole₂| gives the acute angle θ = ${deg(value.acute)}; the other dihedral angle is 180° − θ = ${deg(value.obtuse)}.`,
    ],
  };
}

export function angleBetweenLines(a: Line, b: Line, names: [string, string] = ['A', 'B']): Derivation<AnglePair> {
  const value = anglePair(lineToVector(a), lineToVector(b));
  return {
    value,
    summary: `The angle between ${names[0]} and ${names[1]} is ${deg(value.acute)} (or ${deg(value.obtuse)}).`,
    steps: [
      `${names[0]} is ${describeLine(a)}; ${names[1]} is ${describeLine(b)}.`,
      `Both lines lie in one plane (the great circle through both points). The angle between them is measured along that great circle.`,
      `cos θ = |a · b| gives θ = ${deg(value.acute)}; its supplement is ${deg(value.obtuse)}.`,
    ],
  };
}

/** Angle between a line and a plane (0° = line lies in plane, 90° = line is the pole). */
export function angleLinePlane(l: Line, p: Plane, names: [string, string] = ['L', 'P']): Derivation<number> {
  const toPole = toDeg(Math.acos(Math.abs(clampUnit(dot(lineToVector(l), planeNormal(p))))));
  const value = 90 - toPole;
  return {
    value,
    summary: `${names[0]} makes an angle of ${deg(value)} with plane ${names[1]}.`,
    steps: [
      `${names[0]} is ${describeLine(l)}; ${names[1]} is ${describePlane(p)} with pole ${fmtLine(poleOf(p))}.`,
      `The angle between ${names[0]} and the pole is ${deg(toPole)}.`,
      `The angle to the plane itself is the complement: 90° − ${deg(toPole)} = ${deg(value)}.`,
    ],
  };
}

// ---------------------------------------------------------------------------
// Rake (pitch)
// ---------------------------------------------------------------------------

/**
 * Line in a plane from its rake. Convention: rake is measured within the plane
 * from the right-hand-rule strike direction, 0–180°, turning downward
 * (rake 90° = the dip line, rake 0° = strike direction, rake 180° = opposite strike).
 */
export function lineFromRake(p: Plane, rake: number, name = 'the plane'): Derivation<Line> {
  if (!Number.isFinite(rake) || rake < 0 || rake > 180) {
    throw new GeometryError(`Rake must be between 0° and 180° (got ${rake})`);
  }
  const r = toRad(rake);
  const v = add(scale(strikeVector(p), Math.cos(r)), scale(dipVector(p), Math.sin(r)));
  const value = vectorToLine(v);
  const s = strikeOf(p);
  return {
    value,
    summary: `A rake of ${deg(rake, 0)} on ${fmtPlane(p)} gives the line ${fmtLine(value)}.`,
    steps: [
      `${name} is ${describePlane(p)}.`,
      `Rake is measured in the plane from the RHR strike direction (${fmtAzimuth(s)}°), rotating downward toward the dip.`,
      `The plunge follows from sin(plunge) = sin(rake) · sin(dip) = sin ${fmtAngle(rake)}° · sin ${fmtAngle(p.dip)}°, so plunge = ${deg(value.plunge)}.`,
      `On the net, count ${fmtAngle(rake)}° along the great circle from its ${fmtAzimuth(s)}° end. The line is ${describeLine(value)}.`,
    ],
  };
}

/** Rake of a line that lies in a plane (within `toleranceDeg`). */
export function rakeOfLine(p: Plane, l: Line, toleranceDeg = 1, names: [string, string] = ['L', 'P']): Derivation<number> {
  const v = lineToVector(l);
  const off = Math.abs(toDeg(Math.asin(clampUnit(dot(v, planeNormal(p))))));
  if (off > toleranceDeg) {
    throw new GeometryError(`${names[0]} (${fmtLine(l)}) is ${deg(off)} out of plane ${names[1]} (${fmtPlane(p)}), so it has no rake in that plane.`);
  }
  let value = toDeg(Math.atan2(dot(v, dipVector(p)), dot(v, strikeVector(p))));
  if (value < 0) value += 180; // horizontal line counted from the other end
  if (value > 180 - 1e-9) value = 0;
  return {
    value,
    summary: `${names[0]} has a rake of ${deg(value)} in ${names[1]}.`,
    steps: [
      `${names[1]} is ${describePlane(p)}; ${names[0]} is ${describeLine(l)}${off > 0.05 ? ` (${deg(off)} off the plane, within tolerance)` : ''}.`,
      `Rake is the angle measured within the plane from the RHR strike direction ${fmtAzimuth(strikeOf(p))}°.`,
      `Counting along the great circle from that end gives ${deg(value)}${value > 90 ? ` (equivalently a pitch of ${deg(180 - value)} from the ${fmtAzimuth(normAzimuth(strikeOf(p) + 180))}° end)` : ''}.`,
    ],
  };
}

// ---------------------------------------------------------------------------
// Apparent and true dip
// ---------------------------------------------------------------------------

/**
 * Apparent dip of a plane in a vertical section with the given azimuth.
 * tan(apparent) = tan(dip) · cos(azimuth − dip direction).
 * The returned line plunges toward the azimuth or its opposite, whichever is downhill.
 */
export function apparentDip(p: Plane, azimuth: number, name = 'the plane'): Derivation<Line> {
  const beta = azimuthDiff(azimuth, p.dipDirection);
  const tanApp = Math.tan(toRad(p.dip)) * Math.cos(toRad(beta));
  const app = toDeg(Math.atan(Math.abs(tanApp)));
  const trend = tanApp >= 0 ? azimuth : azimuth + 180;
  const value = p.dip === 90
    ? (Math.abs(Math.cos(toRad(beta))) < 1e-9 ? makeLine(azimuth, 0) : makeLine(azimuth, 90))
    : makeLine(trend, app);
  return {
    value,
    summary: `In a section trending ${fmtAzimuth(normAzimuth(azimuth))}°, ${fmtPlane(p)} shows an apparent dip of ${deg(value.plunge)} toward ${fmtAzimuth(value.trend)}°.`,
    steps: [
      `${name} is ${describePlane(p)}.`,
      `The angle between the section and the dip direction is β = ${deg(Math.abs(beta))}.`,
      `tan(apparent dip) = tan(true dip) · cos β = tan ${fmtAngle(p.dip)}° · cos ${fmtAngle(Math.abs(beta), 1)}° → apparent dip = ${deg(value.plunge)}.`,
      `Apparent dip is always ≤ true dip; it equals the true dip when the section is parallel to the dip direction and is 0° along strike.`,
      `On the net, it is where the great circle crosses the ${fmtAzimuth(normAzimuth(azimuth))}°–${fmtAzimuth(normAzimuth(azimuth + 180))}° diameter: ${describeLine(value)}.`,
    ],
  };
}

/** Plane that contains two non-parallel lines. */
export function planeFromTwoLines(a: Line, b: Line, names: [string, string] = ['A', 'B']): Derivation<Plane> {
  const c = cross(lineToVector(a), lineToVector(b));
  if (toDeg(Math.asin(clampUnit(norm(c)))) < PARALLEL_TOLERANCE_DEG) {
    throw new GeometryError(`${names[0]} and ${names[1]} are parallel, so they do not define a single plane.`);
  }
  const value = normalToPlane(c);
  return {
    value,
    summary: `The plane containing ${names[0]} and ${names[1]} is ${fmtPlane(value)}.`,
    steps: [
      `${names[0]} is ${describeLine(a)}; ${names[1]} is ${describeLine(b)}.`,
      `Rotate the net until both points lie on the same great circle. That great circle is the plane.`,
      `(Numerically, the pole of the plane is the cross product of the two line vectors: ${fmtLine(vectorToLine(c))}.)`,
      `The plane is ${describePlane(value)}.`,
    ],
  };
}

/** True dip of a plane from two apparent dips (each given as a line: plunge toward trend). */
export function trueDipFromApparentDips(a: Line, b: Line): Derivation<Plane> {
  const inner = planeFromTwoLines(a, b, ['apparent dip 1', 'apparent dip 2']);
  const value = inner.value;
  return {
    value,
    summary: `Apparent dips ${fmtLine(a)} and ${fmtLine(b)} give a true dip of ${deg(value.dip)} toward ${fmtAzimuth(value.dipDirection)}° (${fmtPlane(value)}).`,
    steps: [
      `Each apparent dip is a line lying in the bed: ${describeLine(a)} and ${describeLine(b)}.`,
      ...inner.steps.slice(1),
      `The true dip is the steepest line in that plane: ${deg(value.dip)} toward ${fmtAzimuth(value.dipDirection)}°. It is never less than either apparent dip.`,
    ],
  };
}

// ---------------------------------------------------------------------------
// Bisectors
// ---------------------------------------------------------------------------

export interface Bisectors {
  /** Bisects the acute angle. */
  readonly acute: Line;
  /** Bisects the obtuse angle. */
  readonly obtuse: Line;
}

export function bisectorsOfLines(a: Line, b: Line, names: [string, string] = ['A', 'B']): Derivation<Bisectors> {
  let u = lineToVector(a);
  const v = lineToVector(b);
  if (dot(u, v) < 0) u = negate(u); // take the senses that make the acute angle
  const s = add(u, v);
  const d = sub(u, v);
  if (norm(s) < EPS || norm(d) < EPS) {
    throw new GeometryError(`${names[0]} and ${names[1]} are parallel, so their bisectors are undefined.`);
  }
  const value = { acute: vectorToLine(normalize(s)), obtuse: vectorToLine(normalize(d)) };
  const angle = anglePair(u, v).acute;
  return {
    value,
    summary: `Bisectors of ${names[0]} and ${names[1]}: acute ${fmtLine(value.acute)}, obtuse ${fmtLine(value.obtuse)}.`,
    steps: [
      `${names[0]} is ${describeLine(a)}; ${names[1]} is ${describeLine(b)}. They are ${deg(angle)} apart.`,
      `Both bisectors lie on the great circle through the two lines (${fmtPlane(normalToPlane(cross(u, v)))}).`,
      `The acute bisector is ${deg(angle / 2)} from each line: ${fmtLine(value.acute)}. The obtuse bisector is 90° from it: ${fmtLine(value.obtuse)}.`,
      `(For conjugate faults, the acute bisector is commonly taken as σ1 and the obtuse bisector as σ3.)`,
    ],
  };
}
