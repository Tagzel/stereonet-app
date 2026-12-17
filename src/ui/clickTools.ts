import {
  fmtLine,
  fmtPlane,
  GeometryError,
  line,
  plane,
  planeFromTwoLines,
  poleOf,
  poleToPlane,
  vectorToLine,
  type Line,
  type Plane,
} from '../geometry';
import { unprojectPoint, type NetPoint, type NetType } from '../projection/projection';

/**
 * What a click on the net adds.
 * - `none`: clicking does nothing (the cursor readout still works).
 * - `line`: the clicked point is a line.
 * - `pole`: the clicked point is the pole of a plane.
 * - `dip`: the clicked point is the plane's dip line (steepest point of its great circle).
 * - `twoLines`: click two points; the plane is the great circle through both.
 */
export type ClickMode = 'none' | 'line' | 'pole' | 'dip' | 'twoLines';

/** Snap step in degrees; 0 means no snapping. */
export type Snap = 0 | 1 | 5;

/** Clicks just outside the primitive (within this fraction of the radius) land on it. */
export const EDGE_TOLERANCE = 0.06;

/**
 * Net point → line under the cursor, or null when the point is well outside the net.
 * Points just outside the primitive are pulled onto it (horizontal lines).
 */
export function lineAtPoint(p: NetPoint, net: NetType): Line | null {
  const r = Math.hypot(p.x, p.y);
  if (r > 1 + EDGE_TOLERANCE) return null;
  const q = r > 1 ? { x: p.x / r, y: p.y / r } : p;
  const v = unprojectPoint(q, net);
  return v ? vectorToLine(v) : null;
}

const roundTo = (x: number, step: Snap) => (step ? Math.round(x / step) * step : x);

/** Round trend and plunge independently, so the direction is kept even when plunge snaps to 90°. */
export function snapLine(l: Line, step: Snap): Line {
  if (!step) return l;
  return line(roundTo(l.trend, step), Math.min(90, roundTo(l.plunge, step)));
}

export function snapPlane(p: Plane, step: Snap): Plane {
  if (!step) return p;
  return plane(roundTo(p.dipDirection, step), Math.min(90, roundTo(p.dip, step)));
}

/** The result of clicking at `at` in a given mode, ready to preview or add. */
export type ClickResult =
  | { kind: 'line'; line: Line; text: string }
  | { kind: 'plane'; plane: Plane; text: string }
  | { kind: 'first'; line: Line; text: string }
  | { kind: 'error'; text: string };

/**
 * Work out what a click adds.
 * `at` is the (unsnapped) line under the cursor; `first` is the first point already
 * picked in `twoLines` mode.
 */
export function resolveClick(mode: ClickMode, at: Line, snap: Snap, first: Line | null): ClickResult | null {
  switch (mode) {
    case 'none':
      return null;
    case 'line': {
      const l = snapLine(at, snap);
      return { kind: 'line', line: l, text: `line ${fmtLine(l)}` };
    }
    case 'pole': {
      const p = snapPlane(poleToPlane(at), snap);
      return { kind: 'plane', plane: p, text: `plane ${fmtPlane(p)} (pole ${fmtLine(poleOf(p))})` };
    }
    case 'dip': {
      const p = snapPlane({ dipDirection: at.trend, dip: at.plunge }, snap);
      return { kind: 'plane', plane: p, text: `plane ${fmtPlane(p)}` };
    }
    case 'twoLines': {
      const l = snapLine(at, snap);
      if (!first) return { kind: 'first', line: l, text: `first line ${fmtLine(l)}` };
      try {
        const p = planeFromTwoLines(first, l, ['the first point', 'the second point']).value;
        return { kind: 'plane', plane: p, text: `plane ${fmtPlane(p)} through ${fmtLine(first)} and ${fmtLine(l)}` };
      } catch (e) {
        if (e instanceof GeometryError) return { kind: 'error', text: 'Pick a second point away from the first one.' };
        throw e;
      }
    }
  }
}

/** One-line instructions for each mode, written for students. */
export const MODE_HINT: Record<ClickMode, string> = {
  none: 'Clicking the net adds nothing. Hover to read the orientation under the cursor.',
  line: 'Click a point to add a line (lineation, fold axis…) with that plunge and trend.',
  pole: 'Click a point to add the plane whose pole is there. The pole is 90° from the plane.',
  dip: 'Click a point to add the plane whose dip line is there: steep planes near the centre, gentle ones near the edge.',
  twoLines: 'Click two points. The plane is the great circle through both (like rotating the overlay until they share one).',
};

export const MODE_LABEL: Record<ClickMode, string> = {
  none: 'Off',
  line: 'Line',
  pole: 'Plane by pole',
  dip: 'Plane by dip',
  twoLines: 'Plane through 2 points',
};
