import { describe, expect, it } from 'vitest';
import { beatIntervalSec, bpmFromTapIntervals, clampBpm } from './math';

describe('metronome math', () => {
  it('clamps BPM to 30..220', () => {
    expect(clampBpm(10)).toBe(30);
    expect(clampBpm(300)).toBe(220);
    expect(clampBpm(112.6)).toBe(113);
  });

  it('computes beat interval in seconds', () => {
    expect(beatIntervalSec(60)).toBe(1);
    expect(beatIntervalSec(120)).toBe(0.5);
  });

  it('computes tap tempo BPM from timestamps', () => {
    expect(bpmFromTapIntervals([1000])).toBeNull();
    expect(bpmFromTapIntervals([0, 500, 1000, 1500])).toBe(120);
  });
});
