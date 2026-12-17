import { describe, expect, it } from 'vitest';
import { line, lineFromRake, plane } from '../geometry';
import { deriveAll } from './derive';
import type { Item } from './model';

let n = 0;
const P = (label: string, dd: number, dip: number): Extract<Item, { kind: 'plane' }> => ({ id: `p${n++}`, label, color: '#000', visible: true, kind: 'plane', plane: plane(dd, dip), showPole: true });
const L = (label: string, trend: number, plunge: number): Item => ({ id: `l${n++}`, label, color: '#000', visible: true, kind: 'line', line: line(trend, plunge) });
const titles = (items: Item[]) => deriveAll(items).map((r) => r.title);

describe('deriveAll', () => {
  it('gives facts for each item', () => {
    const rs = deriveAll([P('S0', 120, 40), L('L1', 200, 30)]);
    const s0 = rs.find((r) => r.title === 'S0 (plane)')!;
    expect(s0.derivation.summary).toContain('N30°E, 40°SE');
    expect(s0.group).toBe('item');
    expect(rs.find((r) => r.title === 'L1 (line)')!.addable![0].drawable).toMatchObject({ kind: 'plane' });
  });

  it('derives everything two planes give', () => {
    const t = titles([P('A', 90, 30), P('B', 270, 50)]);
    expect(t).toEqual(expect.arrayContaining([
      'Intersection A∩B', 'Angle A – B', 'Bisecting planes of A and B', 'Fold with limbs A and B',
    ]));
  });

  it('reports parallel planes instead of failing', () => {
    const rs = deriveAll([P('A', 90, 30), P('B', 90, 30)]);
    const int = rs.find((r) => r.id.startsWith('int:'))!;
    expect(int.derivation.value).toBeNull();
    expect(int.derivation.summary).toMatch(/parallel/);
  });

  it('gives rake and M-plane for a line in a plane, projection otherwise', () => {
    const f = plane(120, 60);
    const s = lineFromRake(f, 50).value;
    const t = titles([{ ...P('F', 120, 60), plane: f }, L('S', s.trend, s.plunge), L('X', 0, 10)]);
    expect(t).toContain('Rake of S in F');
    expect(t).toContain('Projection of X onto F');
    expect(t).not.toContain('Projection of S onto F');
    const rake = deriveAll([{ ...P('F', 120, 60), plane: f }, L('S', s.trend, s.plunge)]).find((r) => r.title === 'Rake of S in F')!;
    expect(rake.derivation.value as number).toBeCloseTo(50, 3);
    expect(rake.addable!.map((a) => a.name)).toContain('M S/F');
  });

  it('adds data-set statistics once there are three of a kind', () => {
    expect(deriveAll([P('A', 90, 10), P('B', 270, 30)]).some((r) => r.group === 'set')).toBe(false);
    const rs = deriveAll([P('A', 90, 10), P('B', 270, 30), P('C', 90, 60), L('a', 0, 10), L('b', 10, 20), L('c', 5, 15)]);
    const sets = rs.filter((r) => r.group === 'set');
    expect(sets.map((r) => r.title)).toEqual(['All 3 planes: π-diagram and mean', 'All 3 lines: mean and spread']);
    expect(sets[1].draw.some((d) => d.kind === 'cone')).toBe(true);
  });

  it('records which items each result involves', () => {
    const a = P('A', 90, 30);
    const b = L('b', 0, 10);
    for (const r of deriveAll([a, b])) {
      expect(r.involves.length).toBeGreaterThan(0);
      expect(r.involves.every((id) => id === a.id || id === b.id)).toBe(true);
    }
  });
});
