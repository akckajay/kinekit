import { describe, expect, it } from 'vitest';
import { computeCvaDeg, horizontalTiltDeg, verticalLeanDeg } from './math';

describe('posture math', () => {
  it('computes 0° horizontal tilt for level landmarks', () => {
    expect(horizontalTiltDeg({ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 })).toBe(0);
  });

  it('computes positive/negative tilt for uneven shoulders', () => {
    const tilt = horizontalTiltDeg({ x: 0.3, y: 0.4 }, { x: 0.7, y: 0.5 });
    expect(tilt).toBeCloseTo(14.0, 1);
  });

  it('computes craniovertebral angle (CVA)', () => {
    // 45 degrees above horizontal
    expect(computeCvaDeg({ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.4 })).toBe(45);
  });

  it('computes vertical lean angle from plumb line', () => {
    expect(verticalLeanDeg({ x: 0.5, y: 0.8 }, { x: 0.5, y: 0.3 })).toBe(0);
    expect(verticalLeanDeg({ x: 0.5, y: 0.6 }, { x: 0.6, y: 0.5 })).toBe(45);
  });
});
