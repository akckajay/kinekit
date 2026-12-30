export interface Landmark2D {
  id: string;
  label: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export type PostureView = 'front' | 'side';

export function defaultLandmarks(view: PostureView): Landmark2D[] {
  if (view === 'front') {
    return [
      { id: 'l_ear', label: 'L Ear', x: 0.42, y: 0.16 },
      { id: 'r_ear', label: 'R Ear', x: 0.58, y: 0.16 },
      { id: 'l_shoulder', label: 'L Shoulder', x: 0.34, y: 0.28 },
      { id: 'r_shoulder', label: 'R Shoulder', x: 0.66, y: 0.28 },
      { id: 'l_pelvis', label: 'L ASIS', x: 0.4, y: 0.52 },
      { id: 'r_pelvis', label: 'R ASIS', x: 0.6, y: 0.52 },
    ];
  }
  return [
    { id: 'ear', label: 'Ear', x: 0.53, y: 0.16 },
    { id: 'c7', label: 'C7', x: 0.48, y: 0.24 },
    { id: 'shoulder', label: 'Shoulder', x: 0.5, y: 0.3 },
    { id: 'hip', label: 'Hip', x: 0.5, y: 0.52 },
    { id: 'knee', label: 'Knee', x: 0.51, y: 0.72 },
    { id: 'ankle', label: 'Ankle', x: 0.5, y: 0.9 },
  ];
}

/**
 * Signed tilt angle from horizontal in degrees (-90..90).
 * Orders left-to-right so 0° = level horizontal.
 */
export function horizontalTiltDeg(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const left = a.x <= b.x ? a : b;
  const right = a.x <= b.x ? b : a;
  const dx = right.x - left.x;
  const dy = right.y - left.y;
  if (dx === 0 && dy === 0) return 0;
  return Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 10) / 10;
}

/**
 * Craniovertebral angle (CVA): angle above horizontal from C7 to Ear (tragus).
 */
export function computeCvaDeg(
  c7: { x: number; y: number },
  ear: { x: number; y: number }
): number {
  const dx = Math.abs(ear.x - c7.x);
  const dy = c7.y - ear.y; // positive when ear is above C7 (smaller y)
  if (dx === 0 && dy === 0) return 90;
  return Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 10) / 10;
}

/**
 * Angle from vertical plumb line between lower and upper point (0° = vertical).
 */
export function verticalLeanDeg(
  lower: { x: number; y: number },
  upper: { x: number; y: number }
): number {
  const dx = Math.abs(upper.x - lower.x);
  const dy = Math.abs(lower.y - upper.y);
  if (dx === 0 && dy === 0) return 0;
  return Math.round(((Math.atan2(dx, dy) * 180) / Math.PI) * 10) / 10;
}
