import { describe, expect, it } from 'vitest';
import {
  angleBetweenPoints,
  computeClinicalRom,
  computeQuizError,
  smoothAngleEma,
} from './math';

describe('goniometer math', () => {
  it('computes 90 degrees for perpendicular segments', () => {
    const angle = angleBetweenPoints(
      { x: 0, y: 1 },
      { x: 0, y: 0 },
      { x: 1, y: 0 }
    );
    expect(angle).toBeCloseTo(90, 5);
  });

  it('computes 180 degrees for collinear opposite segments', () => {
    const angle = angleBetweenPoints(
      { x: 0, y: -1 },
      { x: 0, y: 0 },
      { x: 0, y: 1 }
    );
    expect(angle).toBeCloseTo(180, 5);
  });

  it('converts straight knee (180° interior) to 0° clinical flexion', () => {
    expect(computeClinicalRom('knee_flexion', 180)).toBe(0);
    expect(computeClinicalRom('knee_flexion', 60)).toBe(120);
  });

  it('converts straight elbow (180° interior) to 0° clinical flexion', () => {
    expect(computeClinicalRom('elbow_flexion', 180)).toBe(0);
    expect(computeClinicalRom('elbow_flexion', 40)).toBe(140);
  });

  it('computes ankle dorsiflexion and plantarflexion from 90° neutral', () => {
    expect(computeClinicalRom('ankle_dorsiflexion', 90)).toBe(0);
    expect(computeClinicalRom('ankle_dorsiflexion', 72)).toBe(18);
    expect(computeClinicalRom('ankle_plantarflexion', 90)).toBe(0);
    expect(computeClinicalRom('ankle_plantarflexion', 135)).toBe(45);
  });

  it('computes hip abduction from 90° neutral', () => {
    expect(computeClinicalRom('hip_abduction', 90)).toBe(0);
    expect(computeClinicalRom('hip_abduction', 130)).toBe(40);
  });

  it('computes quiz error', () => {
    expect(computeQuizError(115, 120)).toBe(-5);
    expect(computeQuizError(128, 120)).toBe(8);
  });

  it('smooths angle with exponential moving average', () => {
    expect(smoothAngleEma(null, 90)).toBe(90);
    expect(smoothAngleEma(90, 100, 0.5)).toBe(95);
  });
});
