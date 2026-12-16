import { describe, expect, it } from 'vitest';
import { line, plane, poleOf } from '../geometry';
import { projectLine } from '../projection/projection';
import { lineAtPoint, resolveClick, snapLine, snapPlane } from './clickTools';

const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol);

describe('lineAtPoint', () => {
  for (const net of ['equal-area', 'equal-angle'] as const) {
    it(`inverts projectLine on the ${net} net`, () => {
      const l = line(200, 30);
      const back = lineAtPoint(projectLine(l, net), net)!;
      close(back.trend, 200);
      close(back.plunge, 30);
    });
  }
  it('pulls points just outside the primitive onto it, and ignores points far outside', () => {
    const l = lineAtPoint({ x: 1.03, y: 0 }, 'equal-area')!;
    close(l.plunge, 0);
    close(l.trend, 90);
    expect(lineAtPoint({ x: 1.2, y: 0 }, 'equal-area')).toBeNull();
  });
  it('gives a vertical line at the centre', () => {
    close(lineAtPoint({ x: 0, y: 0 }, 'equal-angle')!.plunge, 90);
  });
});

describe('snapping', () => {
  it('rounds trend and plunge independently', () => {
    expect(snapLine({ trend: 123.4, plunge: 31.6 }, 1)).toEqual({ trend: 123, plunge: 32 });
    expect(snapLine({ trend: 123.4, plunge: 31.6 }, 5)).toEqual({ trend: 125, plunge: 30 });
    expect(snapLine({ trend: 359.7, plunge: 10 }, 1)).toEqual({ trend: 0, plunge: 10 });
    expect(snapPlane({ dipDirection: 44, dip: 89.8 }, 5)).toEqual({ dipDirection: 45, dip: 90 });
  });
  it('leaves values alone when snapping is off', () => {
    expect(snapLine({ trend: 123.4, plunge: 31.6 }, 0)).toEqual({ trend: 123.4, plunge: 31.6 });
  });
});

describe('resolveClick', () => {
  const at = { trend: 300.2, plunge: 49.8 };
  it('adds nothing when clicking is off', () => {
    expect(resolveClick('none', at, 1, null)).toBeNull();
  });
  it('line mode adds the clicked line', () => {
    expect(resolveClick('line', at, 1, null)).toMatchObject({ kind: 'line', line: { trend: 300, plunge: 50 } });
  });
  it('pole mode adds the plane whose pole was clicked', () => {
    const r = resolveClick('pole', at, 1, null);
    expect(r).toMatchObject({ kind: 'plane', plane: { dipDirection: 120, dip: 40 } });
    if (r?.kind === 'plane') expect(poleOf(r.plane)).toEqual({ trend: 300, plunge: 50 });
  });
  it('dip mode adds the plane whose dip line was clicked', () => {
    expect(resolveClick('dip', at, 1, null)).toMatchObject({ kind: 'plane', plane: { dipDirection: 300, dip: 50 } });
  });
  it('two-point mode takes a first point, then the plane through both', () => {
    const first = resolveClick('twoLines', { trend: 30, plunge: 0 }, 1, null);
    expect(first).toMatchObject({ kind: 'first', line: { trend: 30, plunge: 0 } });
    // 120/40 contains its strike line (030, horizontal) and its dip line (40→120).
    const r = resolveClick('twoLines', { trend: 120, plunge: 40 }, 1, line(30, 0));
    expect(r?.kind).toBe('plane');
    if (r?.kind === 'plane') {
      const want = plane(120, 40);
      close(r.plane.dipDirection, want.dipDirection, 1e-6);
      close(r.plane.dip, want.dip, 1e-6);
    }
  });
  it('two-point mode refuses a second point on top of the first', () => {
    expect(resolveClick('twoLines', { trend: 30.2, plunge: 10 }, 1, line(30, 10))).toMatchObject({ kind: 'error' });
  });
});
