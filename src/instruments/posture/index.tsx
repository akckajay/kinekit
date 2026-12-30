import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  FlipHorizontal,
  Grid3x3,
  Pause,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  requestCameraStream,
  stopCameraStream,
  type CameraFacing,
} from '../../shared/camera';
import { extractFirstPose, getImagePoseLandmarker } from '../../shared/pose';
import { saveRecord } from '../../shared/storage';
import {
  computeCvaDeg,
  defaultLandmarks,
  horizontalTiltDeg,
  verticalLeanDeg,
  type Landmark2D,
  type PostureView,
} from './math';

interface Props {
  onSaved?: () => void;
}

export default function PostureInstrument({ onSaved }: Props) {
  const [view, setView] = useState<PostureView>('front');
  const [photos, setPhotos] = useState<Record<PostureView, string | null>>({
    front: null,
    side: null,
  });
  const [aspects, setAspects] = useState<Record<PostureView, number>>({
    front: 3 / 4,
    side: 3 / 4,
  });
  const [landmarksByView, setLandmarksByView] = useState<
    Record<PostureView, Landmark2D[]>
  >({
    front: defaultLandmarks('front'),
    side: defaultLandmarks('side'),
  });
  const [showGrid, setShowGrid] = useState(true);
  const [showPlumb, setShowPlumb] = useState(true);
  const [plumbX, setPlumbX] = useState(0.5);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Live camera state for Posture capture
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<CameraFacing>('environment');
  const [camError, setCamError] = useState<string | null>(null);
  const [autoMsg, setAutoMsg] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    return () => stopCameraStream(stream);
  }, [stream]);

  const activePhoto = photos[view];
  const landmarks = landmarksByView[view];

  const startCamera = async (targetFacing = facing) => {
    setCamError(null);
    stopCameraStream(stream);
    const res = await requestCameraStream(targetFacing);
    if (res.error || !res.stream) {
      setCamError(res.error ?? 'Camera unavailable.');
      return;
    }
    setStream(res.stream);
    if (videoRef.current) {
      videoRef.current.srcObject = res.stream;
      await videoRef.current.play().catch(() => undefined);
    }
  };

  const stopCamera = () => {
    stopCameraStream(stream);
    setStream(null);
  };

  const capturePhoto = () => {
    const v = videoRef.current;
    if (!v || v.readyState < 2) return;
    const off = document.createElement('canvas');
    off.width = v.videoWidth || 640;
    off.height = v.videoHeight || 480;
    const ctx = off.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, off.width, off.height);
    const url = off.toDataURL('image/jpeg', 0.92);
    setPhotos((prev) => ({ ...prev, [view]: url }));
    setAspects((prev) => ({ ...prev, [view]: off.width / off.height }));
    setAutoMsg(null);
    stopCamera();
  };

  const handleUpload = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    stopCamera();
    setAutoMsg(null);
    setPhotos((prev) => ({ ...prev, [view]: url }));
  };

  const autoDetectLandmarks = async () => {
    const img = imgRef.current;
    if (!img || !activePhoto) return;
    setDetecting(true);
    setAutoMsg(null);
    try {
      const lm = await getImagePoseLandmarker();
      const res = lm.detect(img);
      const pose = extractFirstPose(res);
      if (!pose) {
        setAutoMsg('No person detected — drag landmarks manually.');
        return;
      }

      const clamp = (v: number) => Math.max(0.02, Math.min(0.98, v));
      if (view === 'front') {
        setLandmarksByView((prev) => ({
          ...prev,
          front: [
            { id: 'l_ear', label: 'L Ear', x: clamp(pose[7].x), y: clamp(pose[7].y) },
            { id: 'r_ear', label: 'R Ear', x: clamp(pose[8].x), y: clamp(pose[8].y) },
            { id: 'l_shoulder', label: 'L Shoulder', x: clamp(pose[11].x), y: clamp(pose[11].y) },
            { id: 'r_shoulder', label: 'R Shoulder', x: clamp(pose[12].x), y: clamp(pose[12].y) },
            { id: 'l_pelvis', label: 'L ASIS', x: clamp(pose[23].x), y: clamp(pose[23].y) },
            { id: 'r_pelvis', label: 'R ASIS', x: clamp(pose[24].x), y: clamp(pose[24].y) },
          ],
        }));
      } else {
        // Pick whichever side is more visible
        const leftVis = (pose[11].visibility ?? 0) + (pose[23].visibility ?? 0);
        const rightVis = (pose[12].visibility ?? 0) + (pose[24].visibility ?? 0);
        const useLeft = leftVis >= rightVis;
        const ear = useLeft ? pose[7] : pose[8];
        const shoulder = useLeft ? pose[11] : pose[12];
        const hip = useLeft ? pose[23] : pose[24];
        const knee = useLeft ? pose[25] : pose[26];
        const ankle = useLeft ? pose[27] : pose[28];
        const c7x = (pose[11].x + pose[12].x) / 2;
        const c7y = (pose[11].y + pose[12].y) / 2 - 0.04;

        setLandmarksByView((prev) => ({
          ...prev,
          side: [
            { id: 'ear', label: 'Ear', x: clamp(ear.x), y: clamp(ear.y) },
            { id: 'c7', label: 'C7', x: clamp(c7x), y: clamp(c7y) },
            { id: 'shoulder', label: 'Shoulder', x: clamp(shoulder.x), y: clamp(shoulder.y) },
            { id: 'hip', label: 'Hip', x: clamp(hip.x), y: clamp(hip.y) },
            { id: 'knee', label: 'Knee', x: clamp(knee.x), y: clamp(knee.y) },
            { id: 'ankle', label: 'Ankle', x: clamp(ankle.x), y: clamp(ankle.y) },
          ],
        }));
      }
      setAutoMsg('Landmarks placed — drag any dot to fine-tune.');
    } catch {
      setAutoMsg('Pose model unavailable — drag landmarks manually.');
    } finally {
      setDetecting(false);
    }
  };

  const updatePointFromEvent = (clientX: number, clientY: number) => {
    if (!draggingId || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.max(0.02, Math.min(0.98, (clientX - rect.left) / rect.width));
    const y = Math.max(0.02, Math.min(0.98, (clientY - rect.top) / rect.height));

    if (draggingId === '__plumb__') {
      setPlumbX(x);
      return;
    }

    setLandmarksByView((prev) => ({
      ...prev,
      [view]: prev[view].map((lm) => (lm.id === draggingId ? { ...lm, x, y } : lm)),
    }));
  };

  useEffect(() => {
    if (!draggingId) return;
    const onMove = (e: PointerEvent) => updatePointFromEvent(e.clientX, e.clientY);
    const onUp = () => setDraggingId(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  });

  const getLm = (id: string) => landmarks.find((l) => l.id === id);

  const frontMetrics =
    view === 'front'
      ? {
          headTilt: horizontalTiltDeg(getLm('l_ear')!, getLm('r_ear')!),
          shoulderTilt: horizontalTiltDeg(getLm('l_shoulder')!, getLm('r_shoulder')!),
          pelvicTilt: horizontalTiltDeg(getLm('l_pelvis')!, getLm('r_pelvis')!),
        }
      : null;

  const sideMetrics =
    view === 'side'
      ? {
          cva: computeCvaDeg(getLm('c7')!, getLm('ear')!),
          trunkLean: verticalLeanDeg(getLm('hip')!, getLm('shoulder')!),
        }
      : null;

  const handleSave = () => {
    if (view === 'front' && frontMetrics) {
      saveRecord(
        'posture',
        `Front posture: Head ${frontMetrics.headTilt}°, Shoulder ${frontMetrics.shoulderTilt}°, Pelvis ${frontMetrics.pelvicTilt}°`,
        { view: 'front', ...frontMetrics }
      );
    } else if (view === 'side' && sideMetrics) {
      saveRecord(
        'posture',
        `Side posture: CVA ${sideMetrics.cva}°, Trunk lean ${sideMetrics.trunkLean}°`,
        { view: 'side', ...sideMetrics }
      );
    }
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  return (
    <div className="inst-stack">
      <div className="segmented-tabs">
        <button
          type="button"
          className={`seg-btn ${view === 'front' ? 'active' : ''}`}
          onClick={() => setView('front')}
        >
          Front View
        </button>
        <button
          type="button"
          className={`seg-btn ${view === 'side' ? 'active' : ''}`}
          onClick={() => setView('side')}
        >
          Side View
        </button>
      </div>

      <div className="action-row-compact">
        {!stream ? (
          <button type="button" className="btn-primary-sm" onClick={() => startCamera()}>
            <Camera size={15} /> Live Camera
          </button>
        ) : (
          <>
            <button type="button" className="btn-primary-sm" onClick={capturePhoto}>
              <Camera size={15} /> Snap {view}
            </button>
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => {
                const next = facing === 'environment' ? 'user' : 'environment';
                setFacing(next);
                void startCamera(next);
              }}
            >
              <FlipHorizontal size={15} />
            </button>
            <button type="button" className="btn-ghost-sm" onClick={stopCamera}>
              <Pause size={15} />
            </button>
          </>
        )}

        <label className="btn-ghost-sm file-btn">
          <Upload size={15} /> Upload
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => handleUpload(e.target.files?.[0])}
          />
        </label>

        {activePhoto && !stream && (
          <button
            type="button"
            className="btn-ghost-sm"
            disabled={detecting}
            onClick={autoDetectLandmarks}
          >
            <Sparkles size={15} /> {detecting ? 'Detecting…' : 'Auto-Place'}
          </button>
        )}

        <button
          type="button"
          className={`btn-ghost-sm ${showGrid ? 'active' : ''}`}
          onClick={() => setShowGrid((g) => !g)}
        >
          <Grid3x3 size={15} /> Grid
        </button>
        <button
          type="button"
          className={`btn-ghost-sm ${showPlumb ? 'active' : ''}`}
          onClick={() => setShowPlumb((p) => !p)}
        >
          Plumb
        </button>
        <button
          type="button"
          className="btn-ghost-sm"
          onClick={() =>
            setLandmarksByView((prev) => ({
              ...prev,
              [view]: defaultLandmarks(view),
            }))
          }
        >
          <RotateCcw size={15} />
        </button>
      </div>

      {camError && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>{camError}</span>
        </div>
      )}

      {autoMsg && <div className="hint-strip">{autoMsg}</div>}

      <div
        ref={stageRef}
        className="viewport-box"
        style={{
          aspectRatio: stream ? '3 / 4' : String(aspects[view]),
          maxHeight: '62vh',
          touchAction: 'none',
          userSelect: 'none',
        }}
      >
        {stream ? (
          <video ref={videoRef} playsInline muted className="cam-video" />
        ) : activePhoto ? (
          <img
            ref={imgRef}
            src={activePhoto}
            alt={`${view} posture`}
            className="cam-video"
            style={{ objectFit: 'fill' }}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                setAspects((prev) => ({
                  ...prev,
                  [view]: img.naturalWidth / img.naturalHeight,
                }));
              }
            }}
          />
        ) : (
          <div className="viewport-placeholder">
            <p>Use Live Camera or Upload a {view}-view posture photo, then Auto-Place or drag landmarks.</p>
          </div>
        )}

        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="cam-overlay"
          style={{ pointerEvents: 'none' }}
        >
          {showGrid &&
            [10, 20, 30, 40, 50, 60, 70, 80, 90].map((v) => (
              <g key={v} stroke="rgba(255,255,255,0.25)" strokeWidth="0.35">
                <line x1={v} y1={0} x2={v} y2={100} />
                <line x1={0} y1={v} x2={100} y2={v} />
              </g>
            ))}

          {showPlumb && (
            <line
              x1={plumbX * 100}
              y1={0}
              x2={plumbX * 100}
              y2={100}
              stroke="#fbbf24"
              strokeWidth="0.65"
              strokeDasharray="2 1.5"
            />
          )}

          {!stream && view === 'front' && (
            <g stroke="#38bdf8" strokeWidth="0.7">
              <line
                x1={getLm('l_ear')!.x * 100}
                y1={getLm('l_ear')!.y * 100}
                x2={getLm('r_ear')!.x * 100}
                y2={getLm('r_ear')!.y * 100}
              />
              <line
                x1={getLm('l_shoulder')!.x * 100}
                y1={getLm('l_shoulder')!.y * 100}
                x2={getLm('r_shoulder')!.x * 100}
                y2={getLm('r_shoulder')!.y * 100}
              />
              <line
                x1={getLm('l_pelvis')!.x * 100}
                y1={getLm('l_pelvis')!.y * 100}
                x2={getLm('r_pelvis')!.x * 100}
                y2={getLm('r_pelvis')!.y * 100}
              />
            </g>
          )}

          {!stream && view === 'side' && (
            <polyline
              fill="none"
              stroke="#38bdf8"
              strokeWidth="0.7"
              points={['ear', 'c7', 'shoulder', 'hip', 'knee', 'ankle']
                .map((id) => {
                  const pt = getLm(id)!;
                  return `${pt.x * 100},${pt.y * 100}`;
                })
                .join(' ')}
            />
          )}
        </svg>

        {showPlumb && (
          <div
            onPointerDown={() => setDraggingId('__plumb__')}
            style={{
              position: 'absolute',
              left: `${plumbX * 100}%`,
              top: '6%',
              transform: 'translate(-50%, -50%)',
              padding: '2px 8px',
              borderRadius: '999px',
              background: '#fbbf24',
              color: '#0f172a',
              fontSize: '0.7rem',
              fontWeight: 800,
              cursor: 'ew-resize',
            }}
          >
            Plumb
          </div>
        )}

        {!stream &&
          landmarks.map((lm) => (
            <div
              key={lm.id}
              onPointerDown={() => setDraggingId(lm.id)}
              style={{
                position: 'absolute',
                left: `${lm.x * 100}%`,
                top: `${lm.y * 100}%`,
                transform: 'translate(-50%, -50%)',
                width: 24,
                height: 24,
                borderRadius: '999px',
                background: 'rgba(56, 189, 248, 0.92)',
                border: '2px solid #ffffff',
                cursor: 'grab',
              }}
              title={lm.label}
            />
          ))}
      </div>

      <div className="control-card">
        {view === 'front' && frontMetrics && (
          <>
            <div className="readout-sub-row">
              <span>Head Tilt</span>
              <strong className="mono-value">{frontMetrics.headTilt}°</strong>
            </div>
            <div className="readout-sub-row">
              <span>Shoulder Tilt</span>
              <strong className="mono-value">{frontMetrics.shoulderTilt}°</strong>
            </div>
            <div className="readout-sub-row">
              <span>Pelvic Tilt</span>
              <strong className="mono-value">{frontMetrics.pelvicTilt}°</strong>
            </div>
          </>
        )}
        {view === 'side' && sideMetrics && (
          <>
            <div className="readout-sub-row">
              <span>Craniovertebral Angle (CVA)</span>
              <strong className="mono-value">{sideMetrics.cva}°</strong>
            </div>
            <div className="readout-sub-row">
              <span>Trunk Vertical Lean</span>
              <strong className="mono-value">{sideMetrics.trunkLean}°</strong>
            </div>
          </>
        )}
      </div>

      <button type="button" className="btn-primary-lg" onClick={handleSave}>
        <Save size={18} /> {savedMsg ?? 'Save Posture Angles'}
      </button>
    </div>
  );
}
