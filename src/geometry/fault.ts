/**
 * Fault-slip kinematics and stress: sense of slip, fault names, M-plane,
 * principal stress axes (Anderson / Coulomb), the conjugate fault, and slip
 * components (net slip, strike-slip, dip-slip, throw, heave) from a separation.
 *
 * Vectors use x = North, y = East, z = Down. "Hanging-wall slip" is the
 * movement of the hanging wall relative to the footwall, as a unit vector
 * that keeps its sense (it is not flipped to the lower hemisphere).
 */
import { toDeg, toRad } from './angles';
import { describeLine, describePlane, fmtAngle, fmtAzimuth, fmtLine, fmtPlane } from './format';
import { dipVector, lineToVector, normalToPlane, planeNormal, strikeOf, strikeVector, vectorToLine } from './orientation';
import { intersection, rakeOfLine } from './operations';
import { GeometryError, type Derivation, type Line, type Plane } from './types';
import { add, clampUnit, cross, dot, negate, normalize, scale, sub, type Vec3 } from './vector';

const deg = (x: number, d = 1) => `${fmtAngle(x, d)}°`;
const m = (x: number) => `${fmtAngle(x, 1)} m`;

/** Sense of slip as the student usually knows it: one word is enough when the slickenline is given. */
export type SlipSense = 'normal' | 'reverse' | 'sinistral' | 'dextral';

/** Below this pitch (from horizontal) a fault is called strike-slip; above 90° minus it, dip-slip. */
export const PURE_SLIP_TOLERANCE_DEG = 10;

const VERTICAL_TOLERANCE_DEG = 0.5;

export interface FaultSlip {
  readonly fault: Plane;
  /** The slickenline (axial, lower hemisphere). */
  readonly slickenline: Line;
  /** Rake of the slickenline, 0–180° from the RHR strike. */
  readonly rake: number;
  /** Acute angle between slickenline and strike (0–90°). */
  readonly pitch: number;
  /** Hanging-wall movement relative to the footwall (unit vector, sense kept). */
  readonly hangingWallSlip: Vec3;
  readonly dipComponent: 'normal' | 'reverse' | 'none';
  readonly strikeComponent: 'sinistral' | 'dextral' | 'none';
  /** Full descriptive name, e.g. "sinistral-reverse oblique-slip fault". */
  readonly name: string;
}

/** Upward normal of a plane, i.e. pointing from the footwall into the hanging wall. */
const hangingWallNormal = (p: Plane): Vec3 => negate(planeNormal(p));

const isVertical = (p: Plane) => p.dip >= 90 - VERTICAL_TOLERANCE_DEG;

/** Trend and plunge of a direction that keeps its sense (may point upward). */
function describeDirection(v: Vec3): string {
  const [x, y, z] = normalize(v);
  const trend = ((toDeg(Math.atan2(y, x)) % 360) + 360) % 360;
  const inc = toDeg(Math.asin(clampUnit(z)));
  if (Math.abs(inc) < 0.05) return `horizontally toward ${fmtAzimuth(trend)}°`;
  return `${inc > 0 ? 'down' : 'up'} at ${fmtAngle(Math.abs(inc))}° toward ${fmtAzimuth(trend)}°`;
}

/** Name of a fault from its pitch and slip components. */
export function faultName(pitch: number, dipComponent: FaultSlip['dipComponent'], strikeComponent: FaultSlip['strikeComponent']): string {
  if (strikeComponent === 'none' || pitch >= 90 - PURE_SLIP_TOLERANCE_DEG) {
    return dipComponent === 'none' ? 'dip-slip fault' : `${dipComponent} (dip-slip) fault`;
  }
  if (dipComponent === 'none' || pitch <= PURE_SLIP_TOLERANCE_DEG) return `${strikeComponent} strike-slip fault`;
  const [major, minor] = pitch < 45 ? [strikeComponent, dipComponent] : [dipComponent, strikeComponent];
  if (Math.abs(pitch - 45) < 0.5) return `${strikeComponent}-${dipComponent} oblique-slip fault (equal strike- and dip-slip)`;
  return `${major}-${minor} oblique-slip fault (predominantly ${major}, minor ${minor} component)`;
}

/** Describe a fault from its plane and the hanging wall's movement vector. */
function describeSlip(fault: Plane, hwSlip: Vec3): FaultSlip {
  const u = normalize(hwSlip);
  const slickenline = vectorToLine(u);
  const rake = rakeOfLine(fault, slickenline, 1).value;
  const pitch = rake > 90 ? 180 - rake : rake;
  const along = dot(u, strikeVector(fault));
  const down = dot(u, dipVector(fault));
  const strikeComponent = Math.abs(along) < 1e-6 ? 'none' : along > 0 ? 'sinistral' : 'dextral';
  const dipComponent = Math.abs(down) < 1e-6 || isVertical(fault) ? 'none' : down > 0 ? 'normal' : 'reverse';
  return { fault, slickenline, rake, pitch, hangingWallSlip: u, dipComponent, strikeComponent, name: faultName(pitch, dipComponent, strikeComponent) };
}

/**
 * Sense of slip on a fault from its slickenline and one known sense.
 * One word fixes the whole slip vector: the slickenline gives the line, the sense picks its end.
 */
export function faultSlip(fault: Plane, slickenline: Line, sense: SlipSense): Derivation<FaultSlip> {
  const rakeD = rakeOfLine(fault, slickenline, 1, ['the slickenline', 'the fault']);
  const l = normalize(lineToVector(slickenline));
  // Remove any small out-of-plane error so the result lies exactly on the fault.
  const n = planeNormal(fault);
  const inPlane = normalize(sub(l, scale(n, dot(l, n))));
  const s = strikeVector(fault);
  const d = dipVector(fault);
  let u: Vec3;
  let why: string;
  if (sense === 'normal' || sense === 'reverse') {
    if (isVertical(fault)) throw new GeometryError('A vertical fault has no hanging wall, so "normal" or "reverse" does not say which way it moved. Give a sinistral or dextral sense instead.');
    const downDip = dot(inPlane, d);
    if (Math.abs(downDip) < 1e-6) throw new GeometryError('The slickenline is horizontal (parallel to strike), so the fault has no normal or reverse component. Give a sinistral or dextral sense instead.');
    u = (sense === 'normal') === downDip > 0 ? inPlane : negate(inPlane);
    why = sense === 'normal' ? 'Normal: the hanging wall moved down the slickenline.' : 'Reverse: the hanging wall moved up the slickenline.';
  } else {
    const along = dot(inPlane, s);
    if (Math.abs(along) < 1e-6) throw new GeometryError('The slickenline is the dip line (rake 90°), so the fault has no sinistral or dextral component. Give a normal or reverse sense instead.');
    u = (sense === 'sinistral') === along > 0 ? inPlane : negate(inPlane);
    why = `${sense === 'sinistral' ? 'Sinistral' : 'Dextral'}: standing on one block and looking across the fault, the other block moved to the ${sense === 'sinistral' ? 'left' : 'right'}. Seen from the footwall, the hanging wall moved toward ${fmtAzimuth(sense === 'sinistral' ? strikeOf(fault) : strikeOf(fault) + 180)}°.`;
  }
  const value = describeSlip(fault, u);
  const otherEnd = value.rake > 90 ? strikeOf(fault) + 180 : strikeOf(fault);
  return {
    value,
    summary: `A ${value.name}: the hanging wall moved ${describeDirection(value.hangingWallSlip)} (rake ${deg(value.rake)}).`,
    steps: [
      `The fault is ${describePlane(fault)}; the slickenline is ${describeLine(slickenline)}.`,
      rakeDescription(fault, rakeD.value, otherEnd),
      why,
      `So the hanging wall moved ${describeDirection(value.hangingWallSlip)} relative to the footwall.`,
      ...nameSteps(value),
    ],
  };
}

function rakeDescription(fault: Plane, rake: number, end: number): string {
  const pitch = rake > 90 ? 180 - rake : rake;
  return `Its rake is ${deg(rake)} from the RHR strike ${fmtAzimuth(strikeOf(fault))}°, i.e. it makes an acute angle of ${deg(pitch)} with the strike, measured from the ${fmtAzimuth(end % 360)}° end.`;
}

function nameSteps(f: FaultSlip): string[] {
  const steps: string[] = [];
  if (f.strikeComponent !== 'none') steps.push(`Strike-slip component: ${f.strikeComponent} (cos ${fmtAngle(f.pitch)}° = ${fmtAngle(Math.cos(toRad(f.pitch)), 2)} of the net slip).`);
  if (f.dipComponent !== 'none') steps.push(`Dip-slip component: ${f.dipComponent} (sin ${fmtAngle(f.pitch)}° = ${fmtAngle(Math.sin(toRad(f.pitch)), 2)} of the net slip).`);
  steps.push(
    `Name: the larger component comes first. Pitch < ${PURE_SLIP_TOLERANCE_DEG}° counts as strike-slip, pitch > ${90 - PURE_SLIP_TOLERANCE_DEG}° as dip-slip, anything between is oblique-slip. This fault is a ${f.name}.`,
  );
  return steps;
}

// ---------------------------------------------------------------------------
// Stress axes and the conjugate fault
// ---------------------------------------------------------------------------

export interface FaultStress {
  readonly slip: FaultSlip;
  /** Movement plane: contains the slip direction and the fault's pole. */
  readonly mPlane: Plane;
  readonly sigma1: Line;
  readonly sigma2: Line;
  readonly sigma3: Line;
  /** Angle between σ1 and the fault plane (half the conjugate angle). */
  readonly theta: number;
  readonly conjugate: FaultSlip;
}

/**
 * Principal stresses and the conjugate fault from one fault with known slip
 * (Anderson's theory with the Coulomb criterion): σ1 and σ3 lie in the M-plane,
 * σ2 is its pole (and lies in the fault), and σ1 makes angle θ with the fault,
 * on the side that pushes the hanging wall the way it moved.
 */
export function faultStress(fault: Plane, slickenline: Line, sense: SlipSense, theta = 30): Derivation<FaultStress> {
  if (!Number.isFinite(theta) || theta <= 0 || theta >= 45) {
    throw new GeometryError(`The angle between σ1 and the fault must be between 0° and 45° (got ${theta}).`);
  }
  const slipD = faultSlip(fault, slickenline, sense);
  const slip = slipD.value;
  const u = slip.hangingWallSlip;
  const n = hangingWallNormal(fault);
  const t = toRad(theta);
  const s1 = add(scale(negate(u), Math.cos(t)), scale(n, Math.sin(t)));
  const s3 = add(scale(u, Math.sin(t)), scale(n, Math.cos(t)));
  const s2 = cross(n, u);
  const mPlane = normalToPlane(s2);

  // Conjugate: mirror the fault's normal and slip through the σ1 axis (within the M-plane).
  const mirror = (v: Vec3) => sub(scale(s1, 2 * dot(v, s1)), v);
  let n2 = mirror(n);
  let u2 = mirror(u);
  // n2 points into the block that moves by u2. If that block is below the plane, it is the footwall.
  if (n2[2] > 0) {
    n2 = negate(n2);
    u2 = negate(u2);
  }
  const conjPlane = normalToPlane(n2);
  const conjugate = describeSlip(conjPlane, u2);
  const value: FaultStress = {
    slip,
    mPlane,
    sigma1: vectorToLine(s1),
    sigma2: vectorToLine(s2),
    sigma3: vectorToLine(s3),
    theta,
    conjugate,
  };
  const pole = vectorToLine(n);
  return {
    value,
    summary: `σ1 ${fmtLine(value.sigma1)}, σ2 ${fmtLine(value.sigma2)}, σ3 ${fmtLine(value.sigma3)}; conjugate fault ${fmtPlane(conjPlane)} (${conjugate.name}).`,
    steps: [
      `The fault is ${describePlane(fault)}, a ${slip.name}; the hanging wall moved ${describeDirection(u)}.`,
      `M-plane (movement plane): the great circle through the slickenline ${fmtLine(slip.slickenline)} and the fault's pole ${fmtLine(pole)}. It is ${describePlane(mPlane)}.`,
      `σ2 is the pole of the M-plane: ${describeLine(value.sigma2)}. It lies in the fault plane, 90° from the slickenline.`,
      `σ1 lies in the M-plane at ${deg(theta, 0)} from the fault (${deg(90 - theta, 0)} from its pole), on the side of the slickenline opposite to the hanging wall's movement, so it pushes the hanging wall the way it moved: ${describeLine(value.sigma1)}.`,
      `σ3 lies in the M-plane 90° from σ1: ${describeLine(value.sigma3)}.`,
      `The conjugate fault also contains σ2, and σ1 bisects the acute ${deg(2 * theta, 0)} angle between the two faults. So the conjugate slickenline is in the M-plane, ${deg(2 * theta, 0)} from the first slickenline on the other side of σ1: ${describeLine(conjugate.slickenline)}.`,
      `The conjugate fault is the plane through σ2 and that slickenline: ${describePlane(conjPlane)}.`,
      `On it the hanging wall moved ${describeDirection(conjugate.hangingWallSlip)} (rake ${deg(conjugate.rake)}), so it is a ${conjugate.name}.`,
      `(Assumes Anderson/Coulomb faulting with σ1 at ${deg(theta, 0)} to the faults; change the angle if your course uses another value.)`,
    ],
  };
}

// ---------------------------------------------------------------------------
// Slip components from a separation
// ---------------------------------------------------------------------------

export type SeparationKind = 'strike' | 'dip' | 'net';

export interface SlipComponents {
  /** Trace of the marker on the fault (cutoff line); absent when the net slip was given. */
  readonly trace?: Line;
  readonly traceRake?: number;
  readonly netSlip: number;
  readonly strikeSlip: number;
  readonly dipSlip: number;
  /** Vertical component of the dip slip (= vertical component of the net slip). */
  readonly throw: number;
  /** Horizontal component of the dip slip, perpendicular to strike. */
  readonly heave: number;
  /** Horizontal component of the net slip. */
  readonly horizontalSlip: number;
}

/**
 * Components of slip. `separation` is measured in the fault plane along the
 * strike ('strike') or the dip ('dip') between the two cut-offs of `marker`,
 * or is the net slip itself ('net', marker not needed).
 */
export function slipComponents(
  fault: Plane,
  slickenline: Line,
  separation: number,
  kind: SeparationKind,
  marker?: Plane,
): Derivation<SlipComponents> {
  if (!Number.isFinite(separation) || separation <= 0) throw new GeometryError('The separation must be a positive number.');
  const rake = rakeOfLine(fault, slickenline, 1, ['the slickenline', 'the fault']).value;
  const pitch = rake > 90 ? 180 - rake : rake;
  const steps: string[] = [`The fault is ${describePlane(fault)}; the slickenline has a rake of ${deg(rake)} (pitch ${deg(pitch)}).`];

  let net = separation;
  let trace: Line | undefined;
  let traceRake: number | undefined;
  if (kind !== 'net') {
    if (!marker) throw new GeometryError('Choose the displaced marker (bed, dyke, vein…) to use a separation.');
    trace = intersection(fault, marker, ['the fault', 'the marker']).value;
    traceRake = rakeOfLine(fault, trace, 1).value;
    const sepRake = kind === 'strike' ? 0 : 90;
    // Angles measured inside the fault plane, as rakes (lines, so modulo 180°).
    const angle = (a: number, b: number) => {
      const x = Math.abs(a - b) % 180;
      return Math.min(x, 180 - x);
    };
    const aSepTrace = angle(sepRake, traceRake);
    const aSlipTrace = angle(rake, traceRake);
    if (aSlipTrace < 0.5) throw new GeometryError('The slip is parallel to the trace of the marker on the fault, so the marker shows no separation and the slip cannot be found from it.');
    if (aSepTrace < 0.5) throw new GeometryError(`The marker's trace runs along the ${kind} of the fault, so no ${kind} separation can be measured.`);
    net = (separation * Math.sin(toRad(aSepTrace))) / Math.sin(toRad(aSlipTrace));
    steps.push(
      `The marker ${describePlane(marker)} meets the fault along its trace (cut-off) ${describeLine(trace)}, with a rake of ${deg(traceRake)}.`,
      `In the fault plane, the two cut-offs are parallel lines. The ${kind} separation (${m(separation)}) runs at ${deg(aSepTrace)} to them, so they are ${m(separation)} × sin ${fmtAngle(aSepTrace, 1)}° = ${m(separation * Math.sin(toRad(aSepTrace)))} apart.`,
      `The net slip runs along the slickenline, at ${deg(aSlipTrace)} to the cut-offs: net slip = ${m(separation * Math.sin(toRad(aSepTrace)))} ÷ sin ${fmtAngle(aSlipTrace, 1)}° = ${m(net)}.`,
    );
  } else {
    steps.push(`Net slip (given): ${m(net)}.`);
  }
  const p = toRad(pitch);
  const dip = toRad(fault.dip);
  const strikeSlip = net * Math.cos(p);
  const dipSlip = net * Math.sin(p);
  const value: SlipComponents = {
    trace,
    traceRake,
    netSlip: net,
    strikeSlip,
    dipSlip,
    throw: dipSlip * Math.sin(dip),
    heave: dipSlip * Math.cos(dip),
    horizontalSlip: Math.sqrt(strikeSlip ** 2 + (dipSlip * Math.cos(dip)) ** 2),
  };
  steps.push(
    `Strike-slip component = net slip × cos(pitch) = ${m(net)} × cos ${fmtAngle(pitch, 1)}° = ${m(strikeSlip)}.`,
    `Dip-slip component = net slip × sin(pitch) = ${m(net)} × sin ${fmtAngle(pitch, 1)}° = ${m(dipSlip)}.`,
    `Throw (vertical) = dip slip × sin(dip) = ${m(dipSlip)} × sin ${fmtAngle(fault.dip)}° = ${m(value.throw)}.`,
    `Heave (horizontal, across strike) = dip slip × cos(dip) = ${m(dipSlip)} × cos ${fmtAngle(fault.dip)}° = ${m(value.heave)}.`,
    `Horizontal component of the net slip = √(strike slip² + heave²) = ${m(value.horizontalSlip)}.`,
  );
  return {
    value,
    summary: `Net slip ${m(net)}: strike slip ${m(strikeSlip)}, dip slip ${m(dipSlip)}, throw ${m(value.throw)}, heave ${m(value.heave)}.`,
    steps,
  };
}
