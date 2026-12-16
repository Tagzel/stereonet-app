import {
  angleBetweenLines,
  angleBetweenPlanes,
  angleLinePlane,
  bisectorsOfLines,
  GeometryError,
  intersection,
  planeFromTwoLines,
  pole,
  rakeOfLine,
  type Derivation,
  type Line,
  type Plane,
} from '../geometry';

export type Item =
  | { id: string; label: string; color: string; visible: boolean; kind: 'plane'; plane: Plane; showPole: boolean }
  | { id: string; label: string; color: string; visible: boolean; kind: 'line'; line: Line };

/** Something derived that can be drawn on the net. */
export type Drawable = { kind: 'line'; line: Line } | { kind: 'plane'; plane: Plane };

export interface Result {
  id: string;
  title: string;
  derivation: Derivation<unknown>;
  /** Geometry to draw for this result (shown as a derived, dashed/hollow mark). */
  draw: Drawable[];
}

/** Next free label with a prefix: P1, P2… or L1, L2… */
export function nextLabel(items: Item[], prefix: string): string {
  let n = items.filter((i) => i.label.startsWith(prefix)).length + 1;
  while (items.some((i) => i.label === `${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export const PALETTE = ['#1f6feb', '#d1242f', '#1a7f37', '#8250df', '#bf8700', '#0a7c86', '#cf222e', '#6e7781'];

/** Compute every result that the current items allow (phase 5 will extend this). */
export function deriveAll(items: Item[]): Result[] {
  const results: Result[] = [];
  const add = (id: string, title: string, fn: () => [Derivation<unknown>, Drawable[]]) => {
    try {
      const [derivation, draw] = fn();
      results.push({ id, title, derivation, draw });
    } catch (e) {
      if (!(e instanceof GeometryError)) throw e;
      results.push({ id, title, derivation: { value: null, summary: e.message, steps: [] }, draw: [] });
    }
  };

  for (const it of items) {
    if (it.kind === 'plane') {
      add(`pole:${it.id}`, `Pole to ${it.label}`, () => {
        const d = pole(it.plane, it.label);
        return [d, []];
      });
    }
  }

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];
      const names: [string, string] = [a.label, b.label];
      const key = `${a.id}|${b.id}`;
      if (a.kind === 'plane' && b.kind === 'plane') {
        add(`int:${key}`, `Intersection ${a.label} ∩ ${b.label}`, () => {
          const d = intersection(a.plane, b.plane, names);
          return [d, [{ kind: 'line', line: d.value }]];
        });
        add(`ang:${key}`, `Angle ${a.label} – ${b.label}`, () => [angleBetweenPlanes(a.plane, b.plane, names), []]);
      } else if (a.kind === 'line' && b.kind === 'line') {
        add(`ang:${key}`, `Angle ${a.label} – ${b.label}`, () => [angleBetweenLines(a.line, b.line, names), []]);
        add(`pl:${key}`, `Plane containing ${a.label} and ${b.label}`, () => {
          const d = planeFromTwoLines(a.line, b.line, names);
          return [d, [{ kind: 'plane', plane: d.value }]];
        });
        add(`bis:${key}`, `Bisectors of ${a.label} and ${b.label}`, () => {
          const d = bisectorsOfLines(a.line, b.line, names);
          return [d, [{ kind: 'line', line: d.value.acute }, { kind: 'line', line: d.value.obtuse }]];
        });
      } else {
        const [l, p] = a.kind === 'line' ? [a, b] : [b, a];
        if (l.kind !== 'line' || p.kind !== 'plane') continue;
        const lp: [string, string] = [l.label, p.label];
        const angle = angleLinePlane(l.line, p.plane, lp);
        if (Math.abs(angle.value) <= 1) {
          add(`rake:${key}`, `Rake of ${l.label} in ${p.label}`, () => [rakeOfLine(p.plane, l.line, 1, lp), []]);
        } else {
          add(`ang:${key}`, `Angle ${l.label} – plane ${p.label}`, () => [angle, []]);
        }
      }
    }
  }
  return results;
}
