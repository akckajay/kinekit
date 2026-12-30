export function computeTotalDistanceM(
  laps: number,
  courseLengthM: number,
  partialM = 0
): number {
  const safeLaps = Math.max(0, laps);
  const safeCourse = Math.max(0, courseLengthM);
  const safePartial = Math.max(0, partialM);
  return Math.round((safeLaps * safeCourse + safePartial) * 100) / 100;
}

export function computeWalkSpeedMs(distanceM: number, elapsedSec: number): number | null {
  if (elapsedSec <= 0 || distanceM < 0) return null;
  return Math.round((distanceM / elapsedSec) * 100) / 100;
}
