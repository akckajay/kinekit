import { describe, expect, it } from 'vitest';
import { classifySitToStandPhase, stepSitToStandRep } from './math';

describe('sit-to-stand state machine', () => {
  it('detects seated and standing with hysteresis', () => {
    expect(classifySitToStandPhase(105, 'unknown')).toBe('seated');
    expect(classifySitToStandPhase(135, 'seated')).toBe('seated');
    expect(classifySitToStandPhase(165, 'seated')).toBe('standing');
    expect(classifySitToStandPhase(140, 'standing')).toBe('standing');
  });

  it('increments rep only on seated -> standing transition', () => {
    let phase: 'seated' | 'standing' | 'unknown' = 'seated';
    const r1 = stepSitToStandRep(phase, 165);
    expect(r1.repIncrement).toBe(1);
    phase = r1.nextPhase;

    const r2 = stepSitToStandRep(phase, 170);
    expect(r2.repIncrement).toBe(0);

    const r3 = stepSitToStandRep(phase, 100);
    expect(r3.repIncrement).toBe(0);
    phase = r3.nextPhase;

    const r4 = stepSitToStandRep(phase, 160);
    expect(r4.repIncrement).toBe(1);
  });
});
