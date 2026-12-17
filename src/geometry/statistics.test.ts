import { describe, expect, it } from 'vitest';
import {
  analyzeLines,
  analyzePlanes,
  bisectingPlanes,
  fisherStats,
  fmtPlaneQuadrant,
  foldFromLimbs,
  line,
  lineToVector,
  orientationEigen,
  plane,
  projectLineOntoPlane,
  symmetricEigen,
  type Line,
  type Plane,
} from './index';

const axialDiff = (a: Line, trend: number, plunge: number) => {
  const u = lineToVector(a);
  const v = lineToVector(line(trend, plunge));
  return (Math.acos(Math.min(1, Math.abs(u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) * 180) / Math.PI;
};
const expectLine = (a: Line, trend: number, plunge: number, tolDeg = 0.05) => expect(axialDiff(a, trend, plunge)).toBeLessThan(tolDeg);
const expectPlane = (p: Plane, dipDir: number, dip: number, tolDeg = 0.05) =>
  expectLine({ trend: p.dipDirection + 180, plunge: 90 - p.dip }, dipDir + 180, 90 - dip, tolDeg);

describe('symmetricEigen', () => {
  it('sorts eigenvalues of a diagonal matrix', () => {
    const { values } = symmetricEigen([[1, 0, 0], [0, 3, 0], [0, 0, 2]]);
    expect(values.map((v) => +v.toFixed(9))).toEqual([3, 2, 1]);
  });
  it('diagonalises a full symmetric matrix', () => {
    const m: [[number, number, number], [number, number, number], [number, number, number]] = [[4, 1, 2], [1, 3, 0.5], [2, 0.5, 5]];
    const { values, vectors } = symmetricEigen(m);
    vectors.forEach((v, k) => {
      for (let i = 0; i < 3; i++) {
        const mv = m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2];
        expect(mv).toBeCloseTo(values[k] * v[i], 9);
      }
    });
    expect(values[0] + values[1] + values[2]).toBeCloseTo(12, 9);
  });
});

describe('Fisher statistics', () => {
  it('gives zero α95 and infinite K for identical lines', () => {
    const v = lineToVector(line(120, 30));
    const f = fisherStats([v, v, v]);
    expectLine(f.mean, 120, 30);
    expect(f.kappa).toBe(Infinity);
    expect(f.alpha95).toBeCloseTo(0, 6);
  });
  it('treats lines as axial (an upward copy does not cancel)', () => {
    const v = lineToVector(line(120, 30));
    const up = [-v[0], -v[1], -v[2]] as const;
    expectLine(fisherStats([v, up, v]).mean, 120, 30);
  });
  it('averages a symmetric spread back to its centre', () => {
    const ls = [line(110, 30), line(130, 30), line(120, 20), line(120, 40)];
    const a = analyzeLines(ls).value;
    expectLine(a.fisher.mean, 120, 30, 0.6);
    expect(a.fisher.alpha95!).toBeGreaterThan(5);
    expect(a.fisher.alpha95!).toBeLessThan(20);
    expect(a.shape.shape).not.toBe('girdle');
  });
  it('recognises a girdle and fits its great circle', () => {
    // Lines in the vertical N–S plane.
    const ls = [line(0, 0), line(0, 30), line(0, 60), line(180, 60), line(180, 20), line(0, 89)];
    const a = analyzeLines(ls).value;
    expect(a.shape.shape).toBe('girdle');
    expectPlane(a.bestFitPlane, 90, 90, 0.1);
  });
  it('needs three lines', () => {
    expect(() => analyzeLines([line(0, 10), line(10, 10)])).toThrow();
  });
});

describe('π-diagram', () => {
  it('finds the fold axis of a cylindrical fold', () => {
    // Fold with a horizontal N–S axis: dip directions 090 or 270.
    const planes = [plane(90, 10), plane(90, 40), plane(270, 30), plane(270, 60), plane(90, 70)];
    const a = analyzePlanes(planes).value;
    expectLine(a.piAxis, 0, 0, 0.1);
    expectLine(a.betaAxis!, 0, 0, 0.1);
    expectPlane(a.piGirdle, 0, 90, 0.1);
    expect(a.cylindricity).toBeLessThan(0.01);
  });
  it('finds a plunging fold axis', () => {
    // Planes that all contain the line 30→045.
    const axis = line(45, 30);
    const u = lineToVector(axis);
    const planes: Plane[] = [];
    for (const az of [0, 40, 80, 120, 160]) {
      // pole = any direction perpendicular to the axis
      const t = (az * Math.PI) / 180;
      const h: [number, number, number] = [Math.cos(t), Math.sin(t), 0.3];
      const n = [u[1] * h[2] - u[2] * h[1], u[2] * h[0] - u[0] * h[2], u[0] * h[1] - u[1] * h[0]];
      const len = Math.hypot(n[0], n[1], n[2]);
      const s = n[2] < 0 ? -1 : 1;
      const trend = (Math.atan2(s * n[1], s * n[0]) * 180) / Math.PI;
      const plunge = (Math.asin((s * n[2]) / len) * 180) / Math.PI;
      planes.push(plane(trend + 180, 90 - plunge));
    }
    const a = analyzePlanes(planes).value;
    expectLine(a.piAxis, 45, 30, 0.1);
  });
  it('gives a mean plane for a single set', () => {
    const a = analyzePlanes([plane(118, 40), plane(122, 40), plane(120, 38), plane(120, 42)]).value;
    expectPlane(a.meanPlane, 120, 40, 0.5);
  });
});

describe('bisecting planes and folds', () => {
  it('bisects two planes dipping opposite ways', () => {
    const b = bisectingPlanes(plane(90, 30), plane(270, 30)).value;
    expect(b.angle).toBeCloseTo(60, 6);
    expect(b.acute.dip).toBeCloseTo(0, 6);
    expectPlane(b.obtuse, 90, 90);
  });
  it('classifies a gentle upright fold', () => {
    const f = foldFromLimbs(plane(90, 20), plane(270, 20)).value;
    expectLine(f.hinge, 0, 0);
    expect(f.axialPlane.dip).toBeCloseTo(90, 6);
    expect(f.interlimbAngle).toBeCloseTo(140, 6);
    expect(f.name).toBe('gentle, upright, horizontal fold');
  });
  it('classifies a tight fold', () => {
    const f = foldFromLimbs(plane(90, 80), plane(270, 80)).value;
    expect(f.interlimbAngle).toBeCloseTo(20, 6);
    expect(f.tightness).toBe('tight');
  });
  it('refuses parallel limbs', () => {
    expect(() => foldFromLimbs(plane(90, 30), plane(90, 30))).toThrow();
  });
});

describe('projection of a line onto a plane', () => {
  it('projects a vertical line to the dip line', () => {
    const p = projectLineOntoPlane(line(0, 90), plane(90, 30)).value;
    expectLine(p.projection, 90, 30);
    expectPlane(p.perpendicularPlane, 0, 90);
    expect(p.angle).toBeCloseTo(60, 6);
  });
  it('refuses the pole', () => {
    expect(() => projectLineOntoPlane(line(270, 60), plane(90, 30))).toThrow();
  });
});

describe('strike and quadrant notation', () => {
  it('writes planes the textbook way', () => {
    expect(fmtPlaneQuadrant(plane(120, 40))).toBe('N30°E, 40°SE');
    expect(fmtPlaneQuadrant(plane(240, 65))).toBe('N30°W, 65°SW');
    expect(fmtPlaneQuadrant(plane(0, 20))).toBe('N90°E, 20°N');
    expect(fmtPlaneQuadrant(plane(90, 50))).toBe('N0°E, 50°E');
  });
});

describe('orientationEigen', () => {
  it('normalises eigenvalues to sum to 1', () => {
    const e = orientationEigen([lineToVector(line(0, 0)), lineToVector(line(90, 0)), lineToVector(line(0, 90))]);
    expect(e.values[0] + e.values[1] + e.values[2]).toBeCloseTo(1, 9);
    e.values.forEach((v) => expect(v).toBeCloseTo(1 / 3, 9));
  });
});
