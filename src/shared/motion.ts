export type MotionPermissionState = 'granted' | 'denied' | 'unsupported' | 'prompt';

interface DeviceMotionEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function isMotionSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('DeviceOrientationEvent' in window || 'DeviceMotionEvent' in window)
  );
}

export function needsExplicitMotionPermission(): boolean {
  if (typeof window === 'undefined') return false;
  const dme = window.DeviceMotionEvent as unknown as DeviceMotionEventWithPermission | undefined;
  const doe = window.DeviceOrientationEvent as unknown as
    | DeviceMotionEventWithPermission
    | undefined;
  return (
    typeof dme?.requestPermission === 'function' ||
    typeof doe?.requestPermission === 'function'
  );
}

export async function requestMotionPermission(): Promise<MotionPermissionState> {
  if (!isMotionSupported()) return 'unsupported';

  const dme = window.DeviceMotionEvent as unknown as DeviceMotionEventWithPermission | undefined;
  const doe = window.DeviceOrientationEvent as unknown as
    | DeviceMotionEventWithPermission
    | undefined;

  try {
    if (typeof dme?.requestPermission === 'function') {
      const res = await dme.requestPermission();
      if (res !== 'granted') return 'denied';
    }
    if (typeof doe?.requestPermission === 'function') {
      const res = await doe.requestPermission();
      if (res !== 'granted') return 'denied';
    }
    return 'granted';
  } catch {
    return 'denied';
  }
}
