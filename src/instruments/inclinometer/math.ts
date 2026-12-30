export type InclinometerAxis = 'edge' | 'flat';

/**
 * Computes relative tilt from a zero offset, rounded to 0.1 deg.
 */
export function computeRelativeTilt(rawDeg: number, zeroOffsetDeg: number): number {
  return Math.round((rawDeg - zeroOffsetDeg) * 10) / 10;
}

/**
 * Computes absolute difference between two captured inclinometer positions.
 */
export function computeTwoPositionDiff(posA: number, posB: number): number {
  return Math.round(Math.abs(posB - posA) * 10) / 10;
}

/**
 * Extracts tilt in degrees from DeviceOrientationEvent beta/gamma values.
 * - 'edge': portrait edge-on tilt using beta (-180..180)
 * - 'flat': roll/lateral tilt using gamma (-90..90)
 */
export function extractOrientationTilt(
  beta: number | null,
  gamma: number | null,
  axis: InclinometerAxis
): number | null {
  if (axis === 'edge') {
    if (beta === null || !Number.isFinite(beta)) return null;
    return Math.round(beta * 10) / 10;
  }
  if (gamma === null || !Number.isFinite(gamma)) return null;
  return Math.round(gamma * 10) / 10;
}
