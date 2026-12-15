import { describe, expect, it } from 'vitest';
import {
  angleBetweenLines,
  angleBetweenPlanes,
  angleLinePlane,
  apparentDip,
  bisectorsOfLines,
  fmtLine,
  fmtPlane,
  intersection,
  line,
  lineFromRake,
  lineToVector,
  plane,
  planeFromPole,
  planeFromStrikeQuadrant,
  planeFromStrikeRHR,
  planeFromTwoLines,
  pole,
  rakeOfLine,
  strikeOf,
  trueDipFromApparentDips,
  vectorToLine,
  type Line,
  type Plane,
} from './index';

const close = (a: number, b: number, digits = 2) => expect(a).toBeCloseTo(b, digits);

function expectLine(actual: Line, trend: number, plunge: number, digits = 2) {
  close(actual.plunge, plunge, digits);
  // Trend is meaningless for vertical lines.
  if (plunge < 89.99) {
    const d = Math.abs(((actual.trend - trend + 540) % 360) - 180);
    expect(d).toBeLessThan(10 ** -digits);
  }
}

function expectPlane(actual: Plane, dipDirection: number, dip: number, digits = 2) {
  close(actual.dip, dip, digits);
  const d = Math.abs(((actual.dipDirection - dipDirection + 540) % 360) - 180);
  expect(d).toBeLessThan(10 ** -digits);
}

describe('input conventions', () => {
  it('stores dip direction / dip directly', () => {
    expectPlane(plane(120, 30), 120, 30);
    expectPlane(plane(-30, 30), 330, 30);
  });

  it('converts right-hand-rule strike to dip direction', () => {
    expectPlane(planeFromStrikeRHR(30, 40), 120, 40);
    expectPlane(planeFromStrikeRHR(300, 10), 30, 10);
    close(strikeOf(plane(120, 40)), 30);
  });

  it('converts strike + dip quadrant (either strike end)', () => {
    expectPlane(planeFromStrikeQuadrant(30, 40, 'SE'), 120, 40);
    expectPlane(planeFromStrikeQuadrant(210, 40, 'SE'), 120, 40);
    expectPlane(planeFromStrikeQuadrant(30, 40, 'nw'), 300, 40);
    expect(() => planeFromStrikeQuadrant(45, 40, 'NE')).toThrow();
  });

  it('rejects out-of-range values', () => {
    expect(() => plane(90, 95)).toThrow();
    expect(() => line(90, -5)).toThrow();
    expect(() => plane(Number.NaN, 30)).toThrow();
  });

  it('formats planes as dip-direction/dip and lines as plunge→trend', () => {
    expect(fmtPlane(plane(5, 7))).toBe('005/07');
    expect(fmtLine(line(359.7, 30))).toBe('30→000');
  });
});

describe('vectors', () => {
  it('round-trips lines through vectors', () => {
    for (const [t, p] of [[0, 0], [45, 30], [200, 75], [359, 89], [123, 0]]) {
      expectLine(vectorToLine(lineToVector(line(t, p))), t, p);
    }
  });

  it('flips upward vectors into the lower hemisphere', () => {
    expectLine(vectorToLine([-1, 0, -1]), 0, 45); // up toward S = down toward N
  });

  it('reports horizontal lines with trend in [0, 180)', () => {
    expectLine(vectorToLine([0, -1, 0]), 90, 0);
  });
});

describe('poles', () => {
  it('gives pole of 120/30 as 60→300', () => {
    expectLine(pole(plane(120, 30)).value, 300, 60);
  });
  it('inverts back to the plane', () => {
    expectPlane(planeFromPole(line(300, 60)).value, 120, 30);
  });
  it('horizontal plane has a vertical pole', () => {
    expectLine(pole(plane(0, 0)).value, 0, 90);
  });
});

describe('intersection of two planes', () => {
  it('vertical N–S plane with E–W plane dipping 30°N → 30→000', () => {
    expectLine(intersection(plane(90, 90), plane(0, 30)).value, 0, 30);
  });

  it('symmetric planes 090/30 and 270/30 meet in a horizontal N–S line', () => {
    expectLine(intersection(plane(90, 30), plane(270, 30)).value, 0, 0);
  });

  it('result lies in both planes for arbitrary inputs', () => {
    const a = plane(37, 62);
    const b = plane(158, 24);
    const l = intersection(a, b).value;
    close(angleLinePlane(l, a).value, 0, 6);
    close(angleLinePlane(l, b).value, 0, 6);
  });

  it('throws a clear error for parallel planes', () => {
    expect(() => intersection(plane(90, 30), plane(90, 30))).toThrow(/parallel/);
  });

  it('explains itself', () => {
    const d = intersection(plane(90, 90), plane(0, 30), ['S0', 'S1']);
    expect(d.summary).toBe('Planes S0 and S1 intersect along 30→000.');
    expect(d.steps.length).toBeGreaterThan(2);
  });
});

describe('angles', () => {
  it('dihedral angles of 090/30 and 270/30 are 60° and 120°', () => {
    const { acute, obtuse } = angleBetweenPlanes(plane(90, 30), plane(270, 30)).value;
    close(acute, 60);
    close(obtuse, 120);
  });

  it('horizontal and vertical planes are 90° apart', () => {
    close(angleBetweenPlanes(plane(0, 0), plane(45, 90)).value.acute, 90);
  });

  it('angle between lines uses the acute angle by default', () => {
    close(angleBetweenLines(line(0, 30), line(180, 30)).value.acute, 60);
    close(angleBetweenLines(line(0, 0), line(90, 0)).value.acute, 90);
    close(angleBetweenLines(line(10, 20), line(10, 20)).value.acute, 0);
  });

  it('angle between a line and a plane', () => {
    close(angleLinePlane(line(0, 90), plane(0, 0)).value, 90);
    close(angleLinePlane(line(90, 30), plane(90, 30)).value, 0);
  });
});

describe('rake', () => {
  const p = plane(90, 30); // strike 000

  it('rake 0 is the strike direction and rake 90 is the dip line', () => {
    expectLine(lineFromRake(p, 0).value, 0, 0);
    expectLine(lineFromRake(p, 90).value, 90, 30);
  });

  it('rake 30 on 090/30 gives 14.48→026.57 (sin plunge = sin rake · sin dip)', () => {
    expectLine(lineFromRake(p, 30).value, 26.565, 14.478);
  });

  it('rake > 90 swings toward the opposite strike end', () => {
    expectLine(lineFromRake(p, 150).value, 153.435, 14.478);
  });

  it('round-trips through rakeOfLine', () => {
    const q = plane(213, 57);
    for (const r of [0, 15, 45, 90, 120, 170]) {
      close(rakeOfLine(q, lineFromRake(q, r).value).value, r, 6);
    }
  });

  it('rejects a line that is not in the plane', () => {
    expect(() => rakeOfLine(p, line(270, 40))).toThrow(/out of plane/);
  });
});

describe('apparent and true dip', () => {
  it('090/30 seen in a 045° section dips 22.2° (tan α = tan δ cos β)', () => {
    expectLine(apparentDip(plane(90, 30), 45).value, 45, 22.208);
  });

  it('40° dip seen 50° off the dip direction is 28.34°', () => {
    expectLine(apparentDip(plane(0, 40), 50).value, 50, 28.343);
  });

  it('section along strike shows zero dip; section along dip shows true dip', () => {
    close(apparentDip(plane(90, 30), 0).value.plunge, 0);
    expectLine(apparentDip(plane(90, 30), 90).value, 90, 30);
  });

  it('section pointing up-dip reports the downhill direction', () => {
    expectLine(apparentDip(plane(90, 30), 225).value, 45, 22.208);
  });

  it('recovers the true dip from two apparent dips', () => {
    expectPlane(trueDipFromApparentDips(line(0, 0), line(45, 22.208)).value, 90, 30, 2);
  });

  it('round-trips for an arbitrary plane', () => {
    const p = plane(143, 52);
    const a = apparentDip(p, 100).value;
    const b = apparentDip(p, 190).value;
    expectPlane(trueDipFromApparentDips(a, b).value, 143, 52, 6);
  });

  it('plane from two lines rejects parallel lines', () => {
    expect(() => planeFromTwoLines(line(10, 20), line(10, 20))).toThrow(/parallel/);
  });
});

describe('bisectors', () => {
  it('lines 30→000 and 30→180 have a horizontal N–S acute bisector', () => {
    const { acute, obtuse } = bisectorsOfLines(line(0, 30), line(180, 30)).value;
    expectLine(acute, 0, 0);
    expectLine(obtuse, 0, 90);
  });

  it('bisectors are equidistant from both lines', () => {
    const a = line(20, 10);
    const b = line(110, 50);
    const { acute } = bisectorsOfLines(a, b).value;
    close(angleBetweenLines(acute, a).value.acute, angleBetweenLines(acute, b).value.acute, 6);
  });
});
