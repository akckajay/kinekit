import { describe, expect, it } from 'vitest';
import { computeRelativeSway } from './math';

describe('balance sway math', () => {
  it('returns null for fewer than 2 samples', () => {
    expect(computeRelativeSway([])).toBeNull();
    expect(computeRelativeSway([{ x: 0, y: 0, z: 9.81 }])).toBeNull();
  });

  it('returns 0 for completely steady samples', () => {
    const steady = Array.from({ length: 10 }, () => ({ x: 0, y: 0, z: 9.81 }));
    expect(computeRelativeSway(steady)).toBe(0);
  });

  it('returns positive sway for oscillating samples', () => {
    const moving = [
      { x: 0, y: 0, z: 9.5 },
      { x: 0, y: 0, z: 10.5 },
      { x: 0, y: 0, z: 9.5 },
      { x: 0, y: 0, z: 10.5 },
    ];
    expect(computeRelativeSway(moving)).toBe(0.5);
  });
});
