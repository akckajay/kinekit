import { describe, expect, it } from 'vitest';
import { computeTotalDistanceM, computeWalkSpeedMs } from './math';

describe('walk test math', () => {
  it('computes 6MWT distance from laps, course length, and partial meters', () => {
    expect(computeTotalDistanceM(15, 30, 12.5)).toBe(462.5);
  });

  it('computes walk speed in m/s', () => {
    expect(computeWalkSpeedMs(10, 8)).toBe(1.25);
    expect(computeWalkSpeedMs(450, 360)).toBe(1.25);
    expect(computeWalkSpeedMs(10, 0)).toBeNull();
  });
});
