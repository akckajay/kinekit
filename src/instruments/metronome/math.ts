export const MIN_BPM = 30;
export const MAX_BPM = 220;

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 100;
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)));
}

export function beatIntervalSec(bpm: number): number {
  return 60 / clampBpm(bpm);
}

export function bpmFromTapIntervals(timestampsMs: number[]): number | null {
  if (timestampsMs.length < 2) return null;
  const recent = timestampsMs.slice(-5);
  let total = 0;
  for (let i = 1; i < recent.length; i++) {
    total += recent[i] - recent[i - 1];
  }
  const avgMs = total / (recent.length - 1);
  if (avgMs <= 0) return null;
  return clampBpm(60000 / avgMs);
}
