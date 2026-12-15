export const DEG = Math.PI / 180;
export const toRad = (deg: number): number => deg * DEG;
export const toDeg = (rad: number): number => rad / DEG;

/** Wrap any azimuth into [0, 360). */
export function normAzimuth(deg: number): number {
  const a = ((deg % 360) + 360) % 360;
  // Avoid returning 360 because of rounding (e.g. -1e-15 → 360).
  return a >= 360 - 1e-9 ? 0 : a;
}

/** Signed smallest difference a − b in degrees, in (−180, 180]. */
export function azimuthDiff(a: number, b: number): number {
  const d = normAzimuth(a - b);
  return d > 180 ? d - 360 : d;
}
