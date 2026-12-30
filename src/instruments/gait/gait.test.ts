import { describe, expect, it } from 'vitest';
import { computeGaitTemporalMetrics } from './math';

describe('gait temporal metrics', () => {
  it('returns null metrics when fewer than 2 heel strikes', () => {
    const m = computeGaitTemporalMetrics([{ id: '1', timeSec: 1.0, side: 'left' }]);
    expect(m.avgStepTimeSec).toBeNull();
    expect(m.cadenceStepsPerMin).toBeNull();
  });

  it('computes step time, stride time, and cadence for 120 steps/min', () => {
    const m = computeGaitTemporalMetrics([
      { id: '1', timeSec: 0.0, side: 'left' },
      { id: '2', timeSec: 0.5, side: 'right' },
      { id: '3', timeSec: 1.0, side: 'left' },
      { id: '4', timeSec: 1.5, side: 'right' },
    ]);
    expect(m.avgStepTimeSec).toBe(0.5);
    expect(m.avgStrideTimeSec).toBe(1.0);
    expect(m.cadenceStepsPerMin).toBe(120);
  });
});
