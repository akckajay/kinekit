export type CameraFacing = 'environment' | 'user';

export interface CameraResult {
  stream: MediaStream | null;
  error: string | null;
}

export function isCameraSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
  );
}

export async function requestCameraStream(
  facingMode: CameraFacing = 'environment'
): Promise<CameraResult> {
  if (!isCameraSupported()) {
    return {
      stream: null,
      error:
        'Camera API is unavailable. Make sure you are using HTTPS on a supported mobile browser.',
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
    return { stream, error: null };
  } catch (err) {
    const message =
      err instanceof DOMException && err.name === 'NotAllowedError'
        ? 'Camera permission was denied. Enable camera access in browser settings and try again.'
        : err instanceof DOMException && err.name === 'NotFoundError'
          ? 'No camera was found on this device.'
          : 'Could not start camera. Check permissions and ensure no other app is using it.';
    return { stream: null, error: message };
  }
}

export function stopCameraStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}
