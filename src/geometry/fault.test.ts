import { describe, expect, it } from 'vitest';
import {
  apparentDip,
  faultSlip,
  faultStress,
  fmtLine,
  fmtPlane,
  GeometryError,
  line,
  lineFromRake,
  plane,
  planeFromStrikeQuadrant,
  slipComponents,
} from '.';

const near = (a: number, b: number, tol = 0.2) => expect(Math.abs(a - b)).toBeLessThan(tol);

describe('faultSlip', () => {
  it('takes the right end of the slickenline from the sense', () => {
    const f = plane(90, 60);
    const dipLine = line(90, 60);
    expect(faultSlip(f, dipLine, 'normal').value.hangingWallSlip[2]).toBeGreaterThan(0);
    expect(faultSlip(f, dipLine, 'reverse').value.hangingWallSlip[2]).toBeLessThan(0);
    expect(faultSlip(f, dipLine, 'normal').value.name).toBe('normal (dip-slip) fault');
  });

  it('names oblique faults by the larger component first', () => {
    const f = plane(90, 60);
    // rake 30 from the 000 strike: plunges toward the north.
    const l = lineFromRake(f, 30).value;
    const s = faultSlip(f, l, 'normal').value;
    expect(s.strikeComponent).toBe('sinistral'); // HW moved down and north: to the left, seen from the footwall.
    expect(s.name).toMatch(/^sinistral-normal oblique-slip/);
    const steep = faultSlip(f, lineFromRake(f, 70).value, 'reverse').value;
    expect(steep.name).toMatch(/^reverse-dextral oblique-slip/);
  });

  it('refuses a sense the slickenline cannot have', () => {
    expect(() => faultSlip(plane(90, 60), line(0, 0), 'normal')).toThrow(GeometryError);
    expect(() => faultSlip(plane(90, 60), line(90, 60), 'dextral')).toThrow(GeometryError);
    expect(() => faultSlip(plane(90, 90), line(90, 60), 'normal')).toThrow(GeometryError);
  });
});

describe('faultStress (Anderson, θ = 30°)', () => {
  it('normal dip-slip fault: σ1 vertical, σ3 horizontal across strike', () => {
    const r = faultStress(plane(90, 60), line(90, 60), 'normal').value;
    near(r.sigma1.plunge, 90);
    near(r.sigma3.plunge, 0);
    near(r.sigma3.trend % 180, 90);
    expect(fmtLine(r.sigma2)).toBe('00→000');
    expect(fmtPlane(r.conjugate.fault)).toBe('270/60');
    expect(r.conjugate.name).toBe('normal (dip-slip) fault');
  });

  it('thrust: σ1 horizontal across strike, conjugate dips the other way', () => {
    const r = faultStress(plane(90, 30), line(90, 30), 'reverse').value;
    near(r.sigma1.plunge, 0);
    near(r.sigma1.trend % 180, 90);
    near(r.sigma3.plunge, 90);
    expect(fmtPlane(r.conjugate.fault)).toBe('270/30');
    expect(r.conjugate.dipComponent).toBe('reverse');
  });

  it('dextral N–S fault: σ1 horizontal at 030°, sinistral conjugate', () => {
    const r = faultStress(plane(90, 90), line(0, 0), 'dextral').value;
    near(r.sigma1.plunge, 0);
    near(r.sigma1.trend, 30);
    near(r.sigma2.plunge, 90);
    near(r.conjugate.fault.dip, 90);
    expect(r.conjugate.strikeComponent).toBe('sinistral');
  });

  it('rejects θ outside 0–45°', () => {
    expect(() => faultStress(plane(90, 60), line(90, 60), 'normal', 50)).toThrow(GeometryError);
  });
});

// GEOE313 HW-5 questions, used as worked examples.
describe('homework examples', () => {
  it('Q1: N30E/65SE, slickenline 30° from strike, sinistral with minor reverse', () => {
    const f = planeFromStrikeQuadrant(30, 65, 'SE');
    const slick = lineFromRake(f, 150).value;
    expect(fmtLine(slick)).toBe('27→196');
    const s = faultSlip(f, slick, 'sinistral').value;
    expect(s.dipComponent).toBe('reverse');
    expect(s.name).toMatch(/^sinistral-reverse/);
    const r = faultStress(f, slick, 'sinistral').value;
    expect(fmtPlane(r.mPlane)).toBe('246/38');
    expect(fmtLine(r.sigma1)).toBe('10→170');
    expect(fmtLine(r.sigma2)).toBe('52→066');
    expect(fmtLine(r.sigma3)).toBe('36→267');
    expect(fmtLine(r.conjugate.slickenline)).toBe('08→326');
    expect(fmtPlane(r.conjugate.fault)).toBe('050/53');
    expect(r.conjugate.name).toMatch(/^dextral strike-slip|^dextral-reverse/);

    const c = slipComponents(f, slick, 750, 'strike', planeFromStrikeQuadrant(90, 72, 'N')).value;
    expect(fmtLine(c.trace!)).toBe('52→066');
    near(c.traceRake!, 59.7, 0.1);
    near(c.netSlip, 647.6, 0.5);
    near(c.strikeSlip, 560.8, 0.5);
    near(c.dipSlip, 323.8, 0.5);
    near(c.throw, 293.4, 0.5);
    near(c.heave, 136.8, 0.5);
  });

  it('Q2: N10E/60SE normal fault, slickenlines trending 080', () => {
    const f = planeFromStrikeQuadrant(10, 60, 'SE');
    const slick = apparentDip(f, 80).value;
    const s = faultSlip(f, slick, 'normal').value;
    near(s.rake, 79.7, 0.1);
    expect(s.strikeComponent).toBe('sinistral');
    expect(s.name).toMatch(/^normal-sinistral/);
    const r = faultStress(f, slick, 'normal').value;
    expect(fmtPlane(r.mPlane)).toBe('005/81');
    expect(fmtLine(r.sigma1)).toBe('81→007');
    expect(fmtLine(r.sigma2)).toBe('09→185');
    expect(fmtLine(r.sigma3)).toBe('00→275');
    expect(fmtLine(r.conjugate.slickenline)).toBe('59→290');
    expect(fmtPlane(r.conjugate.fault)).toBe('270/61');
    expect(r.conjugate.name).toMatch(/^normal-dextral/);
  });
});

describe('slipComponents', () => {
  it('uses the given net slip directly', () => {
    const c = slipComponents(plane(90, 60), line(90, 60), 100, 'net').value;
    near(c.dipSlip, 100);
    near(c.strikeSlip, 0);
    near(c.throw, 86.6);
    near(c.heave, 50);
  });
  it('refuses slip parallel to the marker trace', () => {
    // Fault 090/60 and a bed striking N–S dipping 20° E meet along the fault's strike.
    expect(() => slipComponents(plane(90, 60), line(0, 0), 10, 'strike', plane(90, 20))).toThrow(GeometryError);
  });
});
