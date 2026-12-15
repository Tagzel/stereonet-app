/**
 * A plane, stored internally as dip direction / dip (the default convention).
 * dipDirection: azimuth 0–360° (clockwise from North) of the steepest downward line.
 * dip: angle 0–90° below the horizontal.
 */
export interface Plane {
  readonly dipDirection: number;
  readonly dip: number;
}

/**
 * A line (lineation, fold axis, pole, intersection…).
 * trend: azimuth 0–360° of the line's downward-plunging end projected to the horizontal.
 * plunge: angle 0–90° below the horizontal.
 */
export interface Line {
  readonly trend: number;
  readonly plunge: number;
}

/**
 * Every derived result carries a human-readable explanation so the app can
 * teach *why* an answer is what it is, not just state it.
 */
export interface Derivation<T> {
  readonly value: T;
  /** One-sentence answer, e.g. "Intersection of A and B plunges 30° toward 000°." */
  readonly summary: string;
  /** Ordered reasoning steps, written for a student. */
  readonly steps: readonly string[];
}

/** Thrown when an operation has no unique answer (e.g. intersection of parallel planes). */
export class GeometryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeometryError';
  }
}
