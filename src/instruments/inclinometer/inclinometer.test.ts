import { describe, expect, it } from 'vitest';
import {
  computeRelativeTilt,
  computeTwoPositionDiff,
  extractOrientationTilt,
} from './math';

describe('inclinometer math', () => {
  it('computes relative tilt from zero offset', () => {
    expect(computeRelativeTilt(92.4, 90.0)).toBe(2.4);
    expect(computeRelativeTilt(45.0, 90.0)).toBe(-45.0);
  });

  it('computes two-position difference', () => {
    expect(computeTwoPositionDiff(-12.5, 48.2)).toBe(60.7);
    expect(computeTwoPositionDiff(30, 10)).toBe(20);
  });

  it('extracts beta or gamma and returns null when missing', () => {
    expect(extractOrientationTilt(88.34, 5, 'edge')).toBe(88.3);
    expect(extractOrientationTilt(88.34, -14.26, 'flat')).toBe(-14.3);
    expect(extractOrientationTilt(null, 5, 'edge')).toBeNull();
  });
});
