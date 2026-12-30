export interface AccelSample {
  x: number;
  y: number;
  z: number;
}

/**
 * Computes relative sway index (RMS deviation of acceleration magnitude from its mean, in m/s^2).
 * Returns null if fewer than 2 samples are available.
 */
export function computeRelativeSway(samples: AccelSample[]): number | null {
  if (samples.length < 2) return null;
  const magnitudes = samples.map((s) => Math.hypot(s.x, s.y, s.z));
  const mean = magnitudes.reduce((sum, m) => sum + m, 0) / magnitudes.length;
  const variance =
    magnitudes.reduce((sum, m) => sum + (m - mean) ** 2, 0) / magnitudes.length;
  return Math.round(Math.sqrt(variance) * 100) / 100;
}
