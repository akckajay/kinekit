export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface PoseDetectionResult {
  landmarks: PoseLandmark[];
  minVisibility: number;
}

export const POSE_CONFIDENCE_THRESHOLD = 0.55;

export function isPoseConfident(
  landmarks: PoseLandmark[],
  indices: number[],
  threshold = POSE_CONFIDENCE_THRESHOLD
): boolean {
  return indices.every((idx) => {
    const lm = landmarks[idx];
    return lm !== undefined && (lm.visibility ?? 1) >= threshold;
  });
}
