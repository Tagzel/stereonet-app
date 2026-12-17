import type { Line, Plane } from './types';
import { strikeOf } from './orientation';

/** Round for display; integers are shown without decimals. */
export function fmtAngle(x: number, decimals = 0): string {
  const r = Number(x.toFixed(decimals));
  return (Object.is(r, -0) ? 0 : r).toFixed(decimals);
}

/** Azimuth as three digits: 5 → "005", 359.6 → "000". */
export function fmtAzimuth(x: number, decimals = 0): string {
  let r = Number(x.toFixed(decimals));
  if (r >= 360) r -= 360;
  const [int, frac] = r.toFixed(decimals).split('.');
  return int.padStart(3, '0') + (frac ? `.${frac}` : '');
}

/** Dip/plunge as two digits: 5 → "05". */
export function fmtInclination(x: number, decimals = 0): string {
  const [int, frac] = fmtAngle(x, decimals).split('.');
  return int.padStart(2, '0') + (frac ? `.${frac}` : '');
}

/** Plane in dip-direction/dip notation, e.g. "120/30". */
export const fmtPlane = (p: Plane): string => `${fmtAzimuth(p.dipDirection)}/${fmtInclination(p.dip)}`;

/** Plane in right-hand-rule strike/dip notation, e.g. "030/30 (RHR)". */
export const fmtPlaneRHR = (p: Plane): string => `${fmtAzimuth(strikeOf(p))}/${fmtInclination(p.dip)} RHR`;

/** Line in plunge→trend notation, e.g. "30→120". */
export const fmtLine = (l: Line): string => `${fmtInclination(l.plunge)}→${fmtAzimuth(l.trend)}`;

/** Long, unambiguous wording for explanations. */
export const describePlane = (p: Plane): string =>
  `${fmtPlane(p)} (dips ${fmtAngle(p.dip)}° toward ${fmtAzimuth(p.dipDirection)}°, RHR strike ${fmtAzimuth(strikeOf(p))}°)`;

export const describeLine = (l: Line): string =>
  `${fmtLine(l)} (plunges ${fmtAngle(l.plunge)}° toward ${fmtAzimuth(l.trend)}°)`;

/** Dip quadrant of a dip direction, e.g. 120 → "SE", 90 → "E". */
export function dipQuadrant(dipDirection: number): string {
  const d = Number(dipDirection.toFixed(0)) % 360;
  const exact: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  if (d in exact) return exact[d];
  return d < 90 ? 'NE' : d < 180 ? 'SE' : d < 270 ? 'SW' : 'NW';
}

/** Strike as a quadrant bearing from North, e.g. 030 → "N30°E", 330 → "N30°W", 090 → "N90°E". */
export function strikeBearing(strike: number): string {
  let a = Number(strike.toFixed(0)) % 360;
  if (a > 90 && a < 270) a = (a + 180) % 360;
  else if (a === 270) a = 90;
  if (a > 180) a -= 360;
  return a === 0 ? 'N0°E' : a > 0 ? `N${a}°E` : `N${-a}°W`;
}

/** Plane in textbook strike-and-quadrant notation, e.g. "N30°E, 40°SE". */
export const fmtPlaneQuadrant = (p: Plane): string =>
  `${strikeBearing(strikeOf(p))}, ${fmtAngle(p.dip)}°${dipQuadrant(p.dipDirection)}`;
