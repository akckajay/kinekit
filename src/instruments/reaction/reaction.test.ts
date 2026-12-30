import { describe, expect, it } from 'vitest';
import { computeMedian, randomDelayMs } from './math';

describe('reaction timer math', () => {
  it('computes median for odd and even trial counts', () => {
    expect(computeMedian([])).toBeNull();
    expect(computeMedian([240, 190, 310])).toBe(240);
    expect(computeMedian([200, 220, 260, 300])).toBe(240);
  });

  it('generates delay within bounds', () => {
    for (let i = 0; i < 20; i++) {
      const d = randomDelayMs(1500, 4000);
      expect(d).toBeGreaterThanOrEqual(1500);
      expect(d).toBeLessThanOrEqual(4000);
    }
  });
});
