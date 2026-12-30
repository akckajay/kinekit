import { useEffect, useRef, useState } from 'react';
import { Grid3x3, RotateCcw, Save, Upload } from 'lucide-react';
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

  const stageRef = useRef<HTMLDivElement | null>(null);

  const activePhoto = photos[view];
  const landmarks = landmarksByView[view];

  const handleUpload = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPhotos((prev) => ({ ...prev, [view]: url }));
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
        <label className="btn-primary-sm file-btn">
          <Upload size={15} /> {activePhoto ? 'Replace Photo' : `Upload ${view} photo`}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => handleUpload(e.target.files?.[0])}
          />
        </label>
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
          <RotateCcw size={15} /> Reset
        </button>
      </div>

      <div
        ref={stageRef}
        className="viewport-box"
        style={{ touchAction: 'none', userSelect: 'none' }}
      >
        {activePhoto ? (
          <img
            src={activePhoto}
            alt={`${view} posture`}
            className="cam-video"
            style={{ objectFit: 'contain' }}
          />
        ) : (
          <div className="viewport-placeholder">
            <p>Upload or capture a {view}-view posture photo, then drag landmarks.</p>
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
              <g key={v} stroke="rgba(255,255,255,0.22)" strokeWidth="0.3">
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
              strokeWidth="0.6"
              strokeDasharray="2 1.5"
            />
          )}

          {view === 'front' && (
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

        {landmarks.map((lm) => (
          <div
            key={lm.id}
            onPointerDown={() => setDraggingId(lm.id)}
            style={{
              position: 'absolute',
              left: `${lm.x * 100}%`,
              top: `${lm.y * 100}%`,
              transform: 'translate(-50%, -50%)',
              width: 22,
              height: 22,
              borderRadius: '999px',
              background: 'rgba(56, 189, 248, 0.9)',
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
