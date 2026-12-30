export interface HeelStrikeEvent {
  id: string;
  timeSec: number;
  side: 'left' | 'right';
}

export interface GaitTemporalMetrics {
  stepCount: number;
  avgStepTimeSec: number | null;
  avgStrideTimeSec: number | null;
  cadenceStepsPerMin: number | null;
}

export function computeGaitTemporalMetrics(
  events: HeelStrikeEvent[]
): GaitTemporalMetrics {
  if (events.length < 2) {
    return {
      stepCount: events.length,
      avgStepTimeSec: null,
      avgStrideTimeSec: null,
      cadenceStepsPerMin: null,
    };
  }

  const sorted = [...events].sort((a, b) => a.timeSec - b.timeSec);
  const stepIntervals: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const dt = sorted[i].timeSec - sorted[i - 1].timeSec;
    if (dt > 0) stepIntervals.push(dt);
  }

  if (stepIntervals.length === 0) {
    return {
      stepCount: events.length,
      avgStepTimeSec: null,
      avgStrideTimeSec: null,
      cadenceStepsPerMin: null,
    };
  }

  const avgStep = stepIntervals.reduce((a, b) => a + b, 0) / stepIntervals.length;

  // Compute stride intervals from consecutive same-side heel strikes when available
  const strideIntervals: number[] = [];
  for (const side of ['left', 'right'] as const) {
    const sideEvents = sorted.filter((e) => e.side === side);
    for (let i = 1; i < sideEvents.length; i++) {
      const dt = sideEvents[i].timeSec - sideEvents[i - 1].timeSec;
      if (dt > 0) strideIntervals.push(dt);
    }
  }

  const avgStride =
    strideIntervals.length > 0
      ? strideIntervals.reduce((a, b) => a + b, 0) / strideIntervals.length
      : avgStep * 2;

  const cadence = 60 / avgStep;

  return {
    stepCount: events.length,
    avgStepTimeSec: Math.round(avgStep * 100) / 100,
    avgStrideTimeSec: Math.round(avgStride * 100) / 100,
    cadenceStepsPerMin: Math.round(cadence * 10) / 10,
  };
}
