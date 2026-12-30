import { describe, expect, it } from 'vitest';
import { computeBreathsPerMinute } from './math';

describe('breath counter math', () => {
  it('scales 30s count by 2 and 60s count by 1', () => {
    expect(computeBreathsPerMinute(8, 30)).toBe(16);
    expect(computeBreathsPerMinute(15, 60)).toBe(15);
    expect(computeBreathsPerMinute(0, 30)).toBe(0);
  });
});
