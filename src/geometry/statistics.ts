/**
 * Statistics for sets of orientations: orientation tensor (eigenvectors),
 * Fisher mean with K and α95, cluster/girdle shape (Woodcock), best-fit
 * great circle, and the π- and β-diagrams for fold axes.
 *
 * All data are axial (a line and its opposite are the same), so means are
 * taken after turning every vector toward the principal eigenvector.
 */
import { toDeg } from './angles';
import { describeLine, describePlane, fmtAngle, fmtLine, fmtPlane } from './format';
import { lineToVector, normalToPlane, planeNormal, poleOf, vectorToLine } from './orientation';
import { GeometryError, type Derivation, type Line, type Plane } from './types';
import { add, clampUnit, cross, dot, norm, normalize, scale, type Vec3 } from './vector';

const deg = (x: number, d = 1) => `${fmtAngle(x, d)}°`;

type Mat3 = [[number, number, number], [number, number, number], [number, number, number]];

export interface Eigen {
  /** Normalised eigenvalues S1 ≥ S2 ≥ S3, summing to 1. */
  readonly values: readonly [number, number, number];
  /** Matching unit eigenvectors. */
  readonly vectors: readonly [Vec3, Vec3, Vec3];
}

/** Eigen-decomposition of a symmetric 3×3 matrix (cyclic Jacobi rotations). */
export function symmetricEigen(m: Mat3): { values: number[]; vectors: Vec3[] } {
  const a = m.map((r) => [...r]) as number[][];
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2;
    if (off < 1e-24) break;
    for (let p = 0; p < 2; p++) {
      for (let q = p + 1; q < 3; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < 3; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < 3; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < 3; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[j][j] - a[i][i]);
  return {
    values: order.map((i) => a[i][i]),
    vectors: order.map((i) => normalize([v[0][i], v[1][i], v[2][i]])),
  };
}

/** Orientation tensor of a set of directions, normalised by N. */
export function orientationEigen(vs: readonly Vec3[]): Eigen {
  if (vs.length === 0) throw new GeometryError('No data.');
  const t: Mat3 = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const raw of vs) {
    const u = normalize(raw);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) t[i][j] += (u[i] * u[j]) / vs.length;
  }
  const { values, vectors } = symmetricEigen(t);
  const vals = values.map((x) => Math.max(0, x));
  const sum = vals[0] + vals[1] + vals[2];
  return {
    values: [vals[0] / sum, vals[1] / sum, vals[2] / sum],
    vectors: [vectors[0], vectors[1], vectors[2]],
  };
}

export type FabricShape = 'cluster' | 'girdle' | 'uniform' | 'intermediate';

export interface Shape {
  /** Woodcock K = ln(S1/S2) / ln(S2/S3): > 1 cluster, < 1 girdle. */
  readonly k: number;
  /** Woodcock C = ln(S1/S3): strength of the preferred orientation. */
  readonly c: number;
  readonly shape: FabricShape;
}

/** Woodcock (1977) shape and strength from normalised eigenvalues. */
export function fabricShape([s1, s2, s3]: readonly [number, number, number]): Shape {
  const tiny = 1e-6;
  const a = Math.log(Math.max(s1, tiny) / Math.max(s2, tiny));
  const b = Math.log(Math.max(s2, tiny) / Math.max(s3, tiny));
  const c = Math.log(Math.max(s1, tiny) / Math.max(s3, tiny));
  const k = b < 1e-9 ? Infinity : a / b;
  let shape: FabricShape;
  if (c < 0.5) shape = 'uniform';
  else if (k > 1.2) shape = 'cluster';
  else if (k < 0.8) shape = 'girdle';
  else shape = 'intermediate';
  return { k, c, shape };
}

export interface FisherStats {
  readonly n: number;
  readonly mean: Line;
  /** Resultant length R (0…N). */
  readonly r: number;
  /** Fisher precision parameter K = (N − 1) / (N − R); Infinity when all data agree. */
  readonly kappa: number;
  /** Radius of the 95% confidence cone, degrees (undefined for N < 3). */
  readonly alpha95?: number;
}

/** Fisher statistics of axial data (each line is turned toward the principal axis first). */
export function fisherStats(vs: readonly Vec3[]): FisherStats {
  const n = vs.length;
  if (n < 2) throw new GeometryError('A mean needs at least two orientations.');
  const e1 = orientationEigen(vs).vectors[0];
  let sum: Vec3 = [0, 0, 0];
  for (const raw of vs) {
    const u = normalize(raw);
    sum = add(sum, dot(u, e1) < 0 ? scale(u, -1) : u);
  }
  const r = norm(sum);
  const mean = vectorToLine(sum);
  const kappa = n - r < 1e-9 ? Infinity : (n - 1) / (n - r);
  let alpha95: number | undefined;
  if (n >= 3) {
    const x = 1 - ((n - r) / r) * (Math.pow(1 / 0.05, 1 / (n - 1)) - 1);
    alpha95 = toDeg(Math.acos(clampUnit(x)));
  }
  return { n, mean, r, kappa, alpha95 };
}

const fmtK = (k: number) => (Number.isFinite(k) ? fmtAngle(k, k < 10 ? 1 : 0) : '∞');

const shapeWords: Record<FabricShape, string> = {
  cluster: 'a cluster (points bunched around one direction)',
  girdle: 'a girdle (points spread along a great circle)',
  uniform: 'close to uniform (no clear preferred orientation)',
  intermediate: 'between a cluster and a girdle',
};

// ---------------------------------------------------------------------------
// Sets of lines
// ---------------------------------------------------------------------------

export interface LineSetAnalysis {
  readonly fisher: FisherStats;
  readonly eigen: Eigen;
  readonly e: readonly [Line, Line, Line];
  readonly shape: Shape;
  /** Best-fit great circle (pole = smallest eigenvector). */
  readonly bestFitPlane: Plane;
}

/** Mean, spread and best-fit great circle of a set of lines (or poles). */
export function analyzeLines(lines: readonly Line[], what = 'lines'): Derivation<LineSetAnalysis> {
  if (lines.length < 3) throw new GeometryError(`Statistics need at least three ${what}.`);
  const vs = lines.map(lineToVector);
  const eigen = orientationEigen(vs);
  const fisher = fisherStats(vs);
  const e = eigen.vectors.map(vectorToLine) as unknown as [Line, Line, Line];
  const shape = fabricShape(eigen.values);
  const bestFitPlane = normalToPlane(eigen.vectors[2]);
  const [s1, s2, s3] = eigen.values;
  const value: LineSetAnalysis = { fisher, eigen, e, shape, bestFitPlane };
  return {
    value,
    summary: `Mean of ${lines.length} ${what}: ${fmtLine(fisher.mean)}${fisher.alpha95 !== undefined ? ` (α95 = ${deg(fisher.alpha95)})` : ''}; the pattern is a ${shape.shape}${shape.shape === 'girdle' ? `, best-fit great circle ${fmtPlane(bestFitPlane)}` : ''}.`,
    steps: [
      `Each of the ${lines.length} ${what} is a unit vector. Lines have no sense, so each one is turned toward the main direction before adding.`,
      `Adding them gives a resultant of length R = ${fmtAngle(fisher.r, 2)} (the maximum would be N = ${lines.length}). The mean direction is the resultant's direction: ${describeLine(fisher.mean)}.`,
      `Fisher precision K = (N − 1)/(N − R) = ${fmtK(fisher.kappa)}: the bigger K, the tighter the cluster.`,
      fisher.alpha95 !== undefined
        ? `The 95% confidence cone around the mean has radius α95 = ${deg(fisher.alpha95)}: the true mean lies within it with 95% confidence (drawn as a small circle).`
        : '',
      `Orientation tensor (eigen) analysis: S1 = ${fmtAngle(s1, 3)} along ${fmtLine(e[0])}, S2 = ${fmtAngle(s2, 3)} along ${fmtLine(e[1])}, S3 = ${fmtAngle(s3, 3)} along ${fmtLine(e[2])}.`,
      `Woodcock shape K = ln(S1/S2)/ln(S2/S3) = ${fmtK(shape.k)} and strength C = ln(S1/S3) = ${fmtK(shape.c)}: the data form ${shapeWords[shape.shape]}.`,
      `The best-fit great circle is the plane perpendicular to the S3 axis: ${describePlane(bestFitPlane)}. ${shape.shape === 'girdle' ? 'It describes the data well because they form a girdle.' : 'It is only meaningful when the data form a girdle.'}`,
    ].filter(Boolean),
  };
}

// ---------------------------------------------------------------------------
// Sets of planes: mean plane, π-diagram and β-diagram
// ---------------------------------------------------------------------------

export interface PlaneSetAnalysis {
  readonly poles: LineSetAnalysis;
  readonly meanPlane: Plane;
  /** Pole to the best-fit girdle through the poles (fold axis from the π-diagram). */
  readonly piAxis: Line;
  /** Best-fit great circle through the poles (the π-girdle, the fold's profile plane). */
  readonly piGirdle: Plane;
  /** Mean of the pairwise intersections (fold axis from the β-diagram), if any pair intersects well. */
  readonly betaAxis?: Line;
  readonly betaCount: number;
  /** How far the poles are from a perfect girdle: S3 as a percentage. Small = cylindrical fold. */
  readonly cylindricity: number;
}

/** Pairs of planes closer than this (degrees) are left out of the β-diagram. */
const BETA_MIN_ANGLE = 10;

export function analyzePlanes(planes: readonly Plane[]): Derivation<PlaneSetAnalysis> {
  if (planes.length < 3) throw new GeometryError('A π-diagram needs at least three planes.');
  const poles = analyzeLines(planes.map(poleOf), 'poles').value;
  const meanPlane = normalToPlane(lineToVector(poles.fisher.mean));
  const piAxis = poles.e[2];
  const piGirdle = poles.bestFitPlane;

  let betaSum: Vec3 = [0, 0, 0];
  let betaCount = 0;
  const ref = lineToVector(piAxis);
  for (let i = 0; i < planes.length; i++) {
    for (let j = i + 1; j < planes.length; j++) {
      const c = cross(planeNormal(planes[i]), planeNormal(planes[j]));
      if (toDeg(Math.asin(clampUnit(norm(c)))) < BETA_MIN_ANGLE) continue;
      const u = normalize(c);
      betaSum = add(betaSum, dot(u, ref) < 0 ? scale(u, -1) : u);
      betaCount++;
    }
  }
  const betaAxis = betaCount > 0 ? vectorToLine(betaSum) : undefined;
  const cylindricity = 100 * poles.eigen.values[2];
  const value: PlaneSetAnalysis = { poles, meanPlane, piAxis, piGirdle, betaAxis, betaCount, cylindricity };
  const cyl = cylindricity < 2 ? 'very cylindrical' : cylindricity < 6 ? 'roughly cylindrical' : 'not very cylindrical (the poles scatter off one great circle)';
  return {
    value,
    summary: `π-axis (fold axis) ${fmtLine(piAxis)}${betaAxis ? `, β-axis ${fmtLine(betaAxis)}` : ''}; mean plane ${fmtPlane(meanPlane)}.`,
    steps: [
      `Plot the poles of the ${planes.length} planes. If the planes are folded around one axis, the poles fall on a great circle (the π-girdle), and the fold axis is the pole of that girdle.`,
      `The best-fit π-girdle is the plane perpendicular to the smallest eigenvector of the poles: ${describePlane(piGirdle)}.`,
      `Its pole is the π-axis, the best estimate of the fold axis: ${describeLine(piAxis)}.`,
      `S3 = ${fmtAngle(cylindricity, 1)}% of the total: the fold is ${cyl}.`,
      betaAxis
        ? `β-diagram: the ${betaCount} pairwise intersections (pairs at least ${BETA_MIN_ANGLE}° apart) cluster around the fold axis. Their mean is the β-axis ${describeLine(betaAxis)}. It should be close to the π-axis.`
        : `β-diagram: no pair of planes is far enough apart (${BETA_MIN_ANGLE}°) to give a reliable intersection.`,
      `If the planes are one set rather than a fold, their mean is more useful: mean pole ${fmtLine(poles.fisher.mean)}, so the mean plane is ${describePlane(meanPlane)}${poles.fisher.alpha95 !== undefined ? ` (α95 = ${deg(poles.fisher.alpha95)})` : ''}.`,
    ],
  };
}
