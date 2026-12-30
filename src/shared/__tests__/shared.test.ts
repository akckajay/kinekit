import { describe, expect, it } from 'vitest';
import { recordsToCsv } from '../csv';
import { formatDurationMs, formatMinutesSeconds, formatSeconds } from '../timer';
import type { HistoryRecord } from '../types';

describe('timer helpers', () => {
  it('formats seconds with decimals', () => {
    expect(formatSeconds(12.345, 1)).toBe('12.3');
    expect(formatSeconds(-1, 1)).toBe('0.0');
  });

  it('formats mm:ss', () => {
    expect(formatMinutesSeconds(0)).toBe('00:00');
    expect(formatMinutesSeconds(75)).toBe('01:15');
    expect(formatMinutesSeconds(360)).toBe('06:00');
  });

  it('formats milliseconds', () => {
    expect(formatDurationMs(234.6)).toBe('235 ms');
    expect(formatDurationMs(-5)).toBe('0 ms');
  });
});

describe('recordsToCsv', () => {
  it('escapes commas and quotes and includes dynamic data columns', () => {
    const records: HistoryRecord[] = [
      {
        id: '1',
        instrumentId: 'goniometer',
        timestamp: '2026-12-30T10:00:00.000Z',
        summary: 'Knee flexion, right',
        data: { joint: 'knee', angleDeg: 132, note: 'Said "good"' },
      },
    ];
    const csv = recordsToCsv(records);
    expect(csv).toContain('id,instrumentId,timestamp,summary,angleDeg,joint,note');
    expect(csv).toContain('"Knee flexion, right"');
    expect(csv).toContain('"Said ""good"""');
  });

  it('returns header row for empty records', () => {
    expect(recordsToCsv([])).toBe('id,instrumentId,timestamp,summary\n');
  });
});
