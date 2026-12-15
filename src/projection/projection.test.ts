import { describe, expect, it } from 'vitest';
import { line, lineToVector, vectorToLine } from '../geometry';
import { greatCirclePoints, netGrid, projectLine, smallCirclePolylines, unprojectPoint } from './projection';

describe('projection', () => {
  it('vertical line plots at the centre on both nets', () => {
    for (const net of ['equal-area', 'equal-angle'] as const) {
      const p = projectLine(line(123, 90), net);
      expect(Math.hypot(p.x, p.y)).toBeCloseTo(0, 9);
    }
  });

  it('horizontal lines plot on the primitive circle', () => {
    for (const net of ['equal-area', 'equal-angle'] as const) {
      const p = projectLine(line(90, 0), net);
      expect(p.x).toBeCloseTo(1, 9);
      expect(p.y).toBeCloseTo(0, 9);
    }
  });

  it('north is up and east is right', () => {
    const n = projectLine(line(0, 30), 'equal-area');
    expect(n.y).toBeGreaterThan(0);
    expect(n.x).toBeCloseTo(0, 9);
    const e = projectLine(line(90, 30), 'equal-area');
    expect(e.x).toBeGreaterThan(0);
  });

  it('uses the standard radial distances for a 45° plunge', () => {
    // Equal-area: r = √2 sin(45°/2) = 0.5412; equal-angle: r = tan(45°/2) = 0.4142.
    expect(projectLine(line(0, 45), 'equal-area').y).toBeCloseTo(0.5412, 4);
    expect(projectLine(line(0, 45), 'equal-angle').y).toBeCloseTo(0.4142, 4);
  });

  it('inverts', () => {
    for (const net of ['equal-area', 'equal-angle'] as const) {
      const l = line(217, 38);
      const back = vectorToLine(unprojectPoint(projectLine(l, net), net)!);
      expect(back.trend).toBeCloseTo(217, 6);
      expect(back.plunge).toBeCloseTo(38, 6);
    }
    expect(unprojectPoint({ x: 1, y: 1 }, 'equal-area')).toBeNull();
  });

  it('great circle runs from strike end to strike end through the dip point', () => {
    const pts = greatCirclePoints({ dipDirection: 90, dip: 30 }, 'equal-area', 90);
    expect(pts[0].y).toBeCloseTo(1, 9); // strike 000 end
    expect(pts[90].y).toBeCloseTo(-1, 9); // strike 180 end
    const mid = projectLine(line(90, 30), 'equal-area');
    expect(pts[45].x).toBeCloseTo(mid.x, 9);
  });

  it('small circle points are all the same angle from the axis', () => {
    const axis = lineToVector(line(30, 40));
    for (const pl of smallCirclePolylines(axis, 25, 'equal-angle')) {
      for (const p of pl) {
        const v = unprojectPoint(p, 'equal-angle')!;
        const ang = (Math.acos(Math.abs(v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2])) * 180) / Math.PI;
        expect(ang).toBeCloseTo(25, 6);
      }
    }
  });

  it('builds a 10° grid', () => {
    const g = netGrid('equal-area');
    expect(g.greatCircles).toHaveLength(16);
    expect(g.smallCircles.length).toBeGreaterThanOrEqual(16);
  });
});
