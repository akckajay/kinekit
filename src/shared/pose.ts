import {
  FilesetResolver,
  PoseLandmarker,
  type PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';

export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export const POSE_CONFIDENCE_THRESHOLD = 0.55;

const WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

let videoLandmarker: PoseLandmarker | null = null;
let imageLandmarker: PoseLandmarker | null = null;
let videoLoader: Promise<PoseLandmarker> | null = null;
let imageLoader: Promise<PoseLandmarker> | null = null;

async function createLandmarker(runningMode: 'VIDEO' | 'IMAGE'): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(WASM_BASE);
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: MODEL_URL,
      delegate: 'GPU',
    },
    runningMode,
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

export async function getVideoPoseLandmarker(): Promise<PoseLandmarker> {
  if (videoLandmarker) return videoLandmarker;
  if (!videoLoader) {
    videoLoader = createLandmarker('VIDEO')
      .then((lm) => {
        videoLandmarker = lm;
        return lm;
      })
      .catch((err) => {
        videoLoader = null;
        throw err;
      });
  }
  return videoLoader;
}

export async function getImagePoseLandmarker(): Promise<PoseLandmarker> {
  if (imageLandmarker) return imageLandmarker;
  if (!imageLoader) {
    imageLoader = createLandmarker('IMAGE')
      .then((lm) => {
        imageLandmarker = lm;
        return lm;
      })
      .catch((err) => {
        imageLoader = null;
        throw err;
      });
  }
  return imageLoader;
}

export function extractFirstPose(result: PoseLandmarkerResult): PoseLandmark[] | null {
  if (!result.landmarks || result.landmarks.length === 0) return null;
  return result.landmarks[0] as PoseLandmark[];
}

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

export function minLandmarkVisibility(
  landmarks: PoseLandmark[],
  indices: number[]
): number {
  let minVis = 1;
  for (const idx of indices) {
    const lm = landmarks[idx];
    if (!lm) return 0;
    minVis = Math.min(minVis, lm.visibility ?? 1);
  }
  return minVis;
}
