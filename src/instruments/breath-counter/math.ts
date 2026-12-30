export function computeBreathsPerMinute(
  breathCount: number,
  windowDurationSec: 30 | 60
): number {
  if (breathCount <= 0) return 0;
  const factor = 60 / windowDurationSec;
  return Math.round(breathCount * factor * 10) / 10;
}
