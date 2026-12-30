export function formatSeconds(totalSeconds: number, decimals = 1): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0.0';
  return totalSeconds.toFixed(decimals);
}

export function formatMinutesSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '00:00';
  const clamped = Math.floor(totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0 ms';
  return `${Math.round(ms)} ms`;
}
