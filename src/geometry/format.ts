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
