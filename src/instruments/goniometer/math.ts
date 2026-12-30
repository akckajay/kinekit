export interface Point2D {
  x: number;
  y: number;
}

export type BodySide = 'left' | 'right';

export type GoniometerMovementId =
  | 'shoulder_flexion'
  | 'shoulder_extension'
  | 'shoulder_abduction'
  | 'elbow_flexion'
  | 'hip_flexion'
  | 'hip_extension'
  | 'hip_abduction'
  | 'knee_flexion'
  | 'ankle_dorsiflexion'
  | 'ankle_plantarflexion';

export interface MovementSpec {
  id: GoniometerMovementId;
  joint: string;
  label: string;
  cameraView: 'Side view' | 'Front view';
  neutralHint: string;
  /** Returns [proximal, vertex, distal] MediaPipe Pose landmark indices */
  getLandmarkIndices: (side: BodySide) => [number, number, number];
}

// MediaPipe Pose landmark indices:
// 11/12 shoulders, 13/14 elbows, 15/16 wrists, 23/24 hips, 25/26 knees, 27/28 ankles, 31/32 foot_index
export const GONIOMETER_MOVEMENTS: MovementSpec[] = [
  {
    id: 'knee_flexion',
    joint: 'Knee',
    label: 'Knee Flexion',
    cameraView: 'Side view',
    neutralHint: 'Straight knee = 0° flexion',
    getLandmarkIndices: (s) => (s === 'left' ? [23, 25, 27] : [24, 26, 28]),
  },
  {
    id: 'elbow_flexion',
    joint: 'Elbow',
    label: 'Elbow Flexion',
    cameraView: 'Side view',
    neutralHint: 'Straight elbow = 0° flexion',
    getLandmarkIndices: (s) => (s === 'left' ? [11, 13, 15] : [12, 14, 16]),
  },
  {
    id: 'shoulder_flexion',
    joint: 'Shoulder',
    label: 'Shoulder Flexion',
    cameraView: 'Side view',
    neutralHint: 'Arm at side = 0° flexion',
    getLandmarkIndices: (s) => (s === 'left' ? [23, 11, 13] : [24, 12, 14]),
  },
  {
    id: 'shoulder_extension',
    joint: 'Shoulder',
    label: 'Shoulder Extension',
    cameraView: 'Side view',
    neutralHint: 'Arm at side = 0° extension',
    getLandmarkIndices: (s) => (s === 'left' ? [23, 11, 13] : [24, 12, 14]),
  },
  {
    id: 'shoulder_abduction',
    joint: 'Shoulder',
    label: 'Shoulder Abduction',
    cameraView: 'Front view',
    neutralHint: 'Arm at side = 0° abduction',
    getLandmarkIndices: (s) => (s === 'left' ? [23, 11, 13] : [24, 12, 14]),
  },
  {
    id: 'hip_flexion',
    joint: 'Hip',
    label: 'Hip Flexion',
    cameraView: 'Side view',
    neutralHint: 'Straight aligned thigh/trunk = 0°',
    getLandmarkIndices: (s) => (s === 'left' ? [11, 23, 25] : [12, 24, 26]),
  },
  {
    id: 'hip_extension',
    joint: 'Hip',
    label: 'Hip Extension',
    cameraView: 'Side view',
    neutralHint: 'Straight aligned thigh/trunk = 0°',
    getLandmarkIndices: (s) => (s === 'left' ? [11, 23, 25] : [12, 24, 26]),
  },
  {
    id: 'hip_abduction',
    joint: 'Hip',
    label: 'Hip Abduction',
    cameraView: 'Front view',
    neutralHint: 'Neutral standing leg = 0°',
    getLandmarkIndices: (s) => (s === 'left' ? [24, 23, 25] : [23, 24, 26]),
  },
  {
    id: 'ankle_dorsiflexion',
    joint: 'Ankle',
    label: 'Ankle Dorsiflexion',
    cameraView: 'Side view',
    neutralHint: '90° shin-to-foot = 0° neutral',
    getLandmarkIndices: (s) => (s === 'left' ? [25, 27, 31] : [26, 28, 32]),
  },
  {
    id: 'ankle_plantarflexion',
    joint: 'Ankle',
    label: 'Ankle Plantarflexion',
    cameraView: 'Side view',
    neutralHint: '90° shin-to-foot = 0° neutral',
    getLandmarkIndices: (s) => (s === 'left' ? [25, 27, 31] : [26, 28, 32]),
  },
];

/**
 * Interior angle at `vertex` between segments (vertex -> a) and (vertex -> c), in [0, 180] degrees.
 */
export function angleBetweenPoints(a: Point2D, vertex: Point2D, c: Point2D): number {
  const v1x = a.x - vertex.x;
  const v1y = a.y - vertex.y;
  const v2x = c.x - vertex.x;
  const v2y = c.y - vertex.y;

  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 === 0 || mag2 === 0) return 0;

  const cosTheta = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)));
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

/**
 * Converts a raw interior angle (0..180°) between proximal-vertex-distal segments
 * into clinical ROM from anatomical neutral (0°).
 */
export function computeClinicalRom(
  movementId: GoniometerMovementId,
  interiorDeg: number
): number {
  const clamped = Math.max(0, Math.min(180, interiorDeg));

  switch (movementId) {
    // Straight limb = 180° interior -> 0° flexion
    case 'knee_flexion':
    case 'elbow_flexion':
    case 'hip_flexion':
    case 'hip_extension':
      return Math.round((180 - clamped) * 10) / 10;

    // Arm at side = ~0° interior between hip->shoulder and shoulder->elbow
    case 'shoulder_flexion':
    case 'shoulder_extension':
    case 'shoulder_abduction':
      return Math.round(clamped * 10) / 10;

    // Front view: oppositeHip -> hip -> knee is ~90° in neutral standing
    case 'hip_abduction':
      return Math.round(Math.max(0, clamped - 90) * 10) / 10;

    // Ankle: 90° shin-to-foot = 0° neutral
    case 'ankle_dorsiflexion':
      return Math.round(Math.max(0, 90 - clamped) * 10) / 10;

    case 'ankle_plantarflexion':
      return Math.round(Math.max(0, clamped - 90) * 10) / 10;
  }
}

export function computeQuizError(estimateDeg: number, actualDeg: number): number {
  return Math.round((estimateDeg - actualDeg) * 10) / 10;
}

export function smoothAngleEma(
  prev: number | null,
  next: number,
  alpha = 0.35
): number {
  if (prev === null || !Number.isFinite(prev)) return Math.round(next * 10) / 10;
  const clampedAlpha = Math.max(0.05, Math.min(1, alpha));
  return Math.round((prev * (1 - clampedAlpha) + next * clampedAlpha) * 10) / 10;
}

