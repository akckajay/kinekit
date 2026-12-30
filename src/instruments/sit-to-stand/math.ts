export type SitToStandPhase = 'seated' | 'standing' | 'unknown';

/**
 * Classifies posture phase from knee interior angle (degrees, 180 = straight).
 * Uses hysteresis so noise around 135° does not double-count.
 */
export function classifySitToStandPhase(
  kneeInteriorDeg: number,
  currentPhase: SitToStandPhase
): SitToStandPhase {
  if (kneeInteriorDeg >= 155) return 'standing';
  if (kneeInteriorDeg <= 120) return 'seated';
  return currentPhase;
}

/**
 * Updates rep count on transition from 'seated' -> 'standing'.
 */
export function stepSitToStandRep(
  prevPhase: SitToStandPhase,
  kneeInteriorDeg: number
): { nextPhase: SitToStandPhase; repIncrement: number } {
  const nextPhase = classifySitToStandPhase(kneeInteriorDeg, prevPhase);
  const repIncrement = prevPhase === 'seated' && nextPhase === 'standing' ? 1 : 0;
  return { nextPhase, repIncrement };
}
