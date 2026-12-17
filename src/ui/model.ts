import type { Derivation, Line, Plane } from '../geometry';

export type Item =
  | { id: string; label: string; color: string; visible: boolean; kind: 'plane'; plane: Plane; showPole: boolean }
  | { id: string; label: string; color: string; visible: boolean; kind: 'line'; line: Line };

/** Geometry that can also become a data item. */
export type Geom = { kind: 'line'; line: Line } | { kind: 'plane'; plane: Plane };

/** Something derived that can be drawn on the net. `active` draws it highlighted. */
export type Drawable = (Geom | { kind: 'cone'; axis: Line; angle: number }) & { label?: string; active?: boolean };

/** A derived result that the user can add to the data with one click. */
export interface Addable {
  /** Suggested label for the new item, e.g. "M" or "π S0". */
  name: string;
  drawable: Geom;
}

/** item: one plane or line · pair: two items together · set: statistics of all planes or lines. */
export type ResultGroup = 'item' | 'pair' | 'set';

export interface Result {
  id: string;
  group: ResultGroup;
  title: string;
  /** Ids of the data items this result comes from. */
  involves: string[];
  derivation: Derivation<unknown>;
  /** Geometry to draw for this result (shown as a derived, dashed/hollow mark). */
  draw: Drawable[];
  /** Results that can be added to the data (defaults to the lines and planes in `draw`). */
  addable?: Addable[];
  /** Drawn only while the result is hovered or open. */
  quiet?: boolean;
}

/** Next free label with a prefix: P1, P2… or L1, L2… */
export function nextLabel(items: Item[], prefix: string): string {
  let n = items.filter((i) => i.label.startsWith(prefix)).length + 1;
  while (items.some((i) => i.label === `${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export const PALETTE = ['#1f6feb', '#d1242f', '#1a7f37', '#8250df', '#bf8700', '#0a7c86', '#cf222e', '#6e7781'];

export { deriveAll } from './derive';

/** Default "add to data" entries for a result: whatever it draws, named after the result. */
export function addableOf(r: Result): Addable[] {
  return r.addable ?? r.draw.flatMap((d) => (d.kind === 'cone' ? [] : [{ name: d.label ?? r.title, drawable: d }]));
}

/** A label not used yet: "M", then "M2", "M3"… */
export function uniqueLabel(name: string, items: Item[]): string {
  const used = new Set(items.map((i) => i.label));
  if (!used.has(name)) return name;
  for (let k = 2; ; k++) if (!used.has(`${name}${k}`)) return `${name}${k}`;
}
