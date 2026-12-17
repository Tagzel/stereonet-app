/**
 * Fold geometry from two limbs: hinge (fold axis), interlimb angle, axial
 * plane and the descriptive classification (Fleuty 1964).
 */
import { fmtAngle, describeLine, describePlane, fmtLine, fmtPlane } from './format';
import { bisectingPlanes, intersection } from './operations';
import type { Derivation, Line, Plane } from './types';

const deg = (x: number, d = 0) => `${fmtAngle(x, d)}°`;

export interface FoldGeometry {
  readonly hinge: Line;
  readonly axialPlane: Plane;
  /** The other bisecting plane, in case the steeper one is not the axial plane. */
  readonly otherBisector: Plane;
  readonly interlimbAngle: number;
  readonly tightness: string;
  readonly hingeClass: string;
  readonly axialPlaneClass: string;
  readonly name: string;
}

/** Fleuty (1964) tightness from the interlimb angle. */
export function tightnessOf(interlimb: number): string {
  if (interlimb < 1) return 'isoclinal';
  if (interlimb < 30) return 'tight';
  if (interlimb < 70) return 'close';
  if (interlimb < 120) return 'open';
  return 'gentle';
}

/** Fleuty (1964) terms for the plunge of the hinge line. */
export function hingePlungeClass(plunge: number): string {
  if (plunge < 10) return 'horizontal';
  if (plunge < 30) return 'gently plunging';
  if (plunge < 60) return 'moderately plunging';
  if (plunge < 80) return 'steeply plunging';
  return 'vertical';
}

/** Fleuty (1964) terms for the dip of the axial plane. */
export function axialPlaneClass(dip: number): string {
  if (dip < 10) return 'recumbent';
  if (dip < 30) return 'gently inclined';
  if (dip < 60) return 'moderately inclined';
  if (dip < 80) return 'steeply inclined';
  return 'upright';
}

/**
 * Treat two planes as the limbs of a fold. The axial plane is taken to be the
 * steeper of the two bisecting planes (true for all but recumbent folds), and
 * the interlimb angle is the dihedral angle it bisects.
 */
export function foldFromLimbs(a: Plane, b: Plane, names: [string, string] = ['A', 'B']): Derivation<FoldGeometry> {
  const hinge = intersection(a, b, names).value;
  const bis = bisectingPlanes(a, b, names).value;
  const acuteIsAxial = bis.acute.dip >= bis.obtuse.dip;
  const axialPlane = acuteIsAxial ? bis.acute : bis.obtuse;
  const otherBisector = acuteIsAxial ? bis.obtuse : bis.acute;
  const interlimbAngle = acuteIsAxial ? bis.angle : 180 - bis.angle;
  const tightness = tightnessOf(interlimbAngle);
  const hingeClass = hingePlungeClass(hinge.plunge);
  const apClass = axialPlaneClass(axialPlane.dip);
  const name = apClass === 'upright' && hingeClass === 'horizontal'
    ? `${tightness}, upright, horizontal fold`
    : `${tightness}, ${apClass}, ${hingeClass} fold`;
  const value: FoldGeometry = { hinge, axialPlane, otherBisector, interlimbAngle, tightness, hingeClass, axialPlaneClass: apClass, name };
  return {
    value,
    summary: `If ${names[0]} and ${names[1]} are fold limbs: hinge ${fmtLine(hinge)}, axial plane ${fmtPlane(axialPlane)}, interlimb angle ${deg(interlimbAngle)}: a ${name}.`,
    steps: [
      `Limbs: ${names[0]} ${describePlane(a)} and ${names[1]} ${describePlane(b)}.`,
      `The hinge line (fold axis) lies in both limbs, so it is their intersection: ${describeLine(hinge)}.`,
      `The axial plane contains the hinge and bisects the angle between the limbs. Of the two bisecting planes, the steeper one is taken as the axial plane (true unless the fold is recumbent): ${describePlane(axialPlane)}.`,
      `The interlimb angle is the angle between the limbs that this axial plane bisects: ${deg(interlimbAngle)} (${tightness}: gentle 180–120°, open 120–70°, close 70–30°, tight < 30°, isoclinal ≈ 0°).`,
      `Hinge plunge ${deg(hinge.plunge)} → ${hingeClass}; axial plane dip ${deg(axialPlane.dip)} → ${apClass} (Fleuty 1964).`,
      `So this is a ${name}. (If the fold is recumbent, the axial plane is the other bisector, ${fmtPlane(otherBisector)}, and the interlimb angle is ${deg(180 - interlimbAngle)}.)`,
    ],
  };
}
