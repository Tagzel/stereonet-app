/**
 * The auto-derive engine: from whatever planes and lines are in the data, work
 * out every result they allow, grouped as
 *   - item: facts about one plane or line,
 *   - pair: everything two items give together,
 *   - set:  statistics of all planes / all lines (π-diagram, means, fabric shape).
 *
 * Pure functions only, so it can be tested without React.
 */
import {
  analyzeLines,
  analyzePlanes,
  angleBetweenLines,
  angleBetweenPlanes,
  angleLinePlane,
  bisectingPlanes,
  bisectorsOfLines,
  describeLine,
  describePlane,
  dipVector,
  fmtAngle,
  fmtAzimuth,
  fmtLine,
  fmtPlane,
  fmtPlaneQuadrant,
  fmtPlaneRHR,
  foldFromLimbs,
  GeometryError,
  intersection,
  lineToVector,
  normalToPlane,
  planeFromPole,
  planeFromTwoLines,
  poleOf,
  poleToPlane,
  projectLineOntoPlane,
  rakeOfLine,
  strikeOf,
  vectorToLine,
  type Derivation,
  type Line,
  type Plane,
} from '../geometry';
import { cross, dot } from '../geometry/vector';
import type { Addable, Drawable, Item, Result, ResultGroup } from './model';

/** A line within this many degrees of a plane counts as lying in it (so it has a rake). */
export const IN_PLANE_TOLERANCE_DEG = 1;

const lineD = (line: Line, label?: string): Drawable => ({ kind: 'line', line, label });
const planeD = (plane: Plane, label?: string): Drawable => ({ kind: 'plane', plane, label });
const addLine = (name: string, line: Line): Addable => ({ name, drawable: { kind: 'line', line } });
const addPlane = (name: string, plane: Plane): Addable => ({ name, drawable: { kind: 'plane', plane } });

type Built = {
  derivation: Derivation<unknown>;
  draw?: Drawable[];
  addable?: Addable[];
  /** Draw only while the result is hovered or open (keeps the net uncluttered). */
  quiet?: boolean;
};

type PlaneItem = Extract<Item, { kind: 'plane' }>;
type LineItem = Extract<Item, { kind: 'line' }>;

export function deriveAll(items: Item[]): Result[] {
  const results: Result[] = [];
  const add = (id: string, group: ResultGroup, title: string, involves: string[], fn: () => Built) => {
    try {
      const b = fn();
      results.push({ id, group, title, involves, derivation: b.derivation, draw: b.draw ?? [], addable: b.addable, quiet: b.quiet });
    } catch (e) {
      if (!(e instanceof GeometryError)) throw e;
      results.push({ id, group, title, involves, derivation: { value: null, summary: e.message, steps: [] }, draw: [] });
    }
  };

  // ---- One item ------------------------------------------------------------
  for (const it of items) {
    if (it.kind === 'plane') add(`item:${it.id}`, 'item', `${it.label} (plane)`, [it.id], () => planeFacts(it));
    else add(`item:${it.id}`, 'item', `${it.label} (line)`, [it.id], () => lineFacts(it));
  }

  // ---- Two items -------------------------------------------------------------
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const key = `${a.id}|${b.id}`;
      const ids = [a.id, b.id];
      if (a.kind === 'plane' && b.kind === 'plane') planePair(a, b, key, ids, add);
      else if (a.kind === 'line' && b.kind === 'line') linePair(a, b, key, ids, add);
      else {
        const [l, p] = (a.kind === 'line' ? [a, b] : [b, a]) as [LineItem, PlaneItem];
        linePlanePair(l, p, key, ids, add);
      }
    }
  }

  // ---- Whole data set ----------------------------------------------------------
  const planes = items.filter((i): i is PlaneItem => i.kind === 'plane');
  const lines = items.filter((i): i is LineItem => i.kind === 'line');
  if (planes.length >= 3) {
    add('set:planes', 'set', `All ${planes.length} planes: π-diagram and mean`, planes.map((p) => p.id), () => {
      const d = analyzePlanes(planes.map((p) => p.plane));
      const v = d.value;
      const draw: Drawable[] = [planeD(v.piGirdle, 'π-girdle'), lineD(v.piAxis, 'π-axis')];
      if (v.betaAxis) draw.push(lineD(v.betaAxis, 'β'));
      const addable = [addLine('π-axis', v.piAxis), addPlane('π-girdle', v.piGirdle), addPlane('mean plane', v.meanPlane)];
      if (v.betaAxis) addable.splice(1, 0, addLine('β-axis', v.betaAxis));
      return { derivation: d, draw, addable };
    });
  }
  if (lines.length >= 3) {
    add('set:lines', 'set', `All ${lines.length} lines: mean and spread`, lines.map((l) => l.id), () => {
      const d = analyzeLines(lines.map((l) => l.line), 'lines');
      const v = d.value;
      const draw: Drawable[] = [lineD(v.fisher.mean, 'mean')];
      if (v.fisher.alpha95 !== undefined && v.fisher.alpha95 > 0.1) draw.push({ kind: 'cone', axis: v.fisher.mean, angle: v.fisher.alpha95, label: 'α95' });
      if (v.shape.shape === 'girdle') draw.push(planeD(v.bestFitPlane, 'best fit'), lineD(v.e[2], 'β'));
      return {
        derivation: d,
        draw,
        addable: [addLine('mean', v.fisher.mean), addPlane('best-fit plane', v.bestFitPlane), addLine('pole of best fit', v.e[2])],
      };
    });
  }
  return results;
}

type Adder = (id: string, group: ResultGroup, title: string, involves: string[], fn: () => Built) => void;

// ---------------------------------------------------------------------------

function planeFacts(it: PlaneItem): Built {
  const p = it.plane;
  const pole = poleOf(p);
  const dipLine: Line = { trend: p.dipDirection, plunge: p.dip };
  return {
    derivation: {
      value: p,
      summary: `${fmtPlane(p)} = ${fmtPlaneRHR(p)} = ${fmtPlaneQuadrant(p)}; pole ${fmtLine(pole)}.`,
      steps: [
        `Dip direction / dip: ${fmtPlane(p)}, i.e. it dips ${fmtAngle(p.dip)}° toward ${fmtAzimuth(p.dipDirection)}°.`,
        `Right-hand-rule strike: dip direction − 90° = ${fmtAzimuth(strikeOf(p))}°, written ${fmtPlaneRHR(p)} (the plane dips to the right as you look along the strike).`,
        `Strike and dip quadrant (textbook style): ${fmtPlaneQuadrant(p)}.`,
        `The pole is opposite the dip direction and plunges 90° − dip: ${describeLine(pole)}.`,
        `The dip line (line of steepest descent, the true dip) is ${describeLine(dipLine)}; horizontal lines in the plane trend along the strike, ${fmtAzimuth(strikeOf(p))}°–${fmtAzimuth((strikeOf(p) + 180) % 360)}°.`,
      ],
    },
    draw: [lineD(dipLine, `dip ${it.label}`)],
    addable: [addLine(`π${it.label}`, pole), addLine(`dip ${it.label}`, dipLine)],
    quiet: true,
  };
}

function lineFacts(it: LineItem): Built {
  const d = planeFromPole(it.line, it.label);
  const vertical = normalToPlane(cross(lineToVector(it.line), [0, 0, 1]));
  const isVertical = it.line.plunge > 89.9;
  return {
    derivation: {
      value: it.line,
      summary: `${fmtLine(it.line)}; the plane perpendicular to it is ${fmtPlane(d.value)}.`,
      steps: [
        `${it.label} is ${describeLine(it.line)}.`,
        ...d.steps.slice(1).map((s) => s.replace('The plane perpendicular to it', `The plane perpendicular to ${it.label} (the plane whose pole it is)`)),
        isVertical
          ? `${it.label} is vertical, so every vertical plane contains it.`
          : `The vertical plane containing ${it.label} strikes along its trend: ${describePlane(vertical)}. In that section the line shows its true plunge.`,
      ],
    },
    draw: [planeD(d.value, `⊥${it.label}`)],
    addable: [addPlane(`⊥${it.label}`, d.value)],
    quiet: true,
  };
}

function planePair(a: PlaneItem, b: PlaneItem, key: string, ids: string[], add: Adder) {
  const names: [string, string] = [a.label, b.label];
  const iname = `${a.label}∩${b.label}`;
  add(`int:${key}`, 'pair', `Intersection ${iname}`, ids, () => {
    const d = intersection(a.plane, b.plane, names);
    const rakeA = rakeOfLine(a.plane, d.value, 1).value;
    const rakeB = rakeOfLine(b.plane, d.value, 1).value;
    const profile = poleToPlane(d.value);
    return {
      derivation: {
        ...d,
        steps: [
          ...d.steps,
          `Its rake is ${fmtAngle(rakeA, 1)}° in ${a.label} and ${fmtAngle(rakeB, 1)}° in ${b.label} (from each plane's RHR strike).`,
          `The plane through both poles is perpendicular to the intersection: ${fmtPlane(profile)}. For a fold this is the profile plane.`,
        ],
      },
      draw: [lineD(d.value, iname)],
      addable: [addLine(iname, d.value), addPlane(`profile ${iname}`, profile)],
    };
  });
  add(`ang:${key}`, 'pair', `Angle ${a.label} – ${b.label}`, ids, () => ({ derivation: angleBetweenPlanes(a.plane, b.plane, names) }));
  add(`bisp:${key}`, 'pair', `Bisecting planes of ${a.label} and ${b.label}`, ids, () => {
    const d = bisectingPlanes(a.plane, b.plane, names);
    return {
      derivation: d,
      draw: [planeD(d.value.acute, 'acute bis.'), planeD(d.value.obtuse, 'obtuse bis.')],
      addable: [addPlane(`acute bis ${a.label}/${b.label}`, d.value.acute), addPlane(`obtuse bis ${a.label}/${b.label}`, d.value.obtuse)],
      quiet: true,
    };
  });
  add(`fold:${key}`, 'pair', `Fold with limbs ${a.label} and ${b.label}`, ids, () => {
    const d = foldFromLimbs(a.plane, b.plane, names);
    return {
      derivation: d,
      draw: [lineD(d.value.hinge, 'hinge'), planeD(d.value.axialPlane, 'axial plane')],
      addable: [addLine('hinge', d.value.hinge), addPlane('axial plane', d.value.axialPlane)],
      quiet: true,
    };
  });
}

function linePair(a: LineItem, b: LineItem, key: string, ids: string[], add: Adder) {
  const names: [string, string] = [a.label, b.label];
  add(`ang:${key}`, 'pair', `Angle ${a.label} – ${b.label}`, ids, () => ({ derivation: angleBetweenLines(a.line, b.line, names) }));
  add(`pl:${key}`, 'pair', `Plane containing ${a.label} and ${b.label}`, ids, () => {
    const d = planeFromTwoLines(a.line, b.line, names);
    const pole = poleOf(d.value);
    const rA = rakeOfLine(d.value, a.line, 1).value;
    const rB = rakeOfLine(d.value, b.line, 1).value;
    return {
      derivation: {
        ...d,
        steps: [
          ...d.steps,
          `In that plane, ${a.label} has a rake of ${fmtAngle(rA, 1)}° and ${b.label} a rake of ${fmtAngle(rB, 1)}°.`,
          `If ${a.label} and ${b.label} are two apparent dips of one bed, this plane is the bed: true dip ${fmtAngle(d.value.dip, 1)}° toward ${fmtAzimuth(d.value.dipDirection)}°.`,
          `Its pole, ${fmtLine(pole)}, is perpendicular to both lines.`,
        ],
      },
      draw: [planeD(d.value, `${a.label}+${b.label}`)],
      addable: [addPlane(`${a.label}+${b.label}`, d.value), addLine(`π(${a.label}+${b.label})`, pole)],
    };
  });
  add(`bis:${key}`, 'pair', `Bisectors of ${a.label} and ${b.label}`, ids, () => {
    const d = bisectorsOfLines(a.line, b.line, names);
    return {
      derivation: d,
      draw: [lineD(d.value.acute, 'acute bis.'), lineD(d.value.obtuse, 'obtuse bis.')],
      addable: [addLine(`acute ${a.label}/${b.label}`, d.value.acute), addLine(`obtuse ${a.label}/${b.label}`, d.value.obtuse)],
      quiet: true,
    };
  });
}

function linePlanePair(l: LineItem, p: PlaneItem, key: string, ids: string[], add: Adder) {
  const lp: [string, string] = [l.label, p.label];
  const angle = angleLinePlane(l.line, p.plane, lp);
  if (Math.abs(angle.value) <= IN_PLANE_TOLERANCE_DEG) {
    add(`rake:${key}`, 'pair', `Rake of ${l.label} in ${p.label}`, ids, () => {
      const d = rakeOfLine(p.plane, l.line, IN_PLANE_TOLERANCE_DEG, lp);
      const v = lineToVector(l.line);
      const pitch = d.value > 90 ? 180 - d.value : d.value;
      const mPlane = normalToPlane(cross(v, lineToVector(poleOf(p.plane))));
      const sigma2 = vectorToLine(cross(lineToVector(poleOf(p.plane)), v));
      const downDip = dot(v, dipVector(p.plane));
      return {
        derivation: {
          ...d,
          steps: [
            ...d.steps,
            `Pitch (acute angle from the strike) = ${fmtAngle(pitch, 1)}°${downDip > 1e-6 ? `, plunging down the ${fmtAzimuth(p.plane.dipDirection)}° dip side` : ''}.`,
            `If ${l.label} is a slickenline on fault ${p.label}: the movement plane (M-plane) contains ${l.label} and the pole of ${p.label}: ${describePlane(mPlane)}. Its pole, ${fmtLine(sigma2)}, lies in the fault 90° from ${l.label} (σ2 in Anderson's theory). Use the Fault tool with a sense of slip for σ1, σ3 and the fault name.`,
          ],
        },
        draw: [planeD(mPlane, `M (${l.label}/${p.label})`)],
        addable: [addPlane(`M ${l.label}/${p.label}`, mPlane), addLine(`⊥${l.label} in ${p.label}`, sigma2)],
        quiet: true,
      };
    });
  } else {
    add(`ang:${key}`, 'pair', `Angle ${l.label} – plane ${p.label}`, ids, () => ({ derivation: angle }));
    add(`proj:${key}`, 'pair', `Projection of ${l.label} onto ${p.label}`, ids, () => {
      const d = projectLineOntoPlane(l.line, p.plane, lp);
      return {
        derivation: d,
        draw: [lineD(d.value.projection, `${l.label}→${p.label}`), planeD(d.value.perpendicularPlane)],
        addable: [addLine(`${l.label}→${p.label}`, d.value.projection), addPlane(`${l.label}⊥${p.label}`, d.value.perpendicularPlane)],
        quiet: true,
      };
    });
  }
}
