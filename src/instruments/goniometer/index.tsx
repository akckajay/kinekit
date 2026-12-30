import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Eye,
  FlipHorizontal,
  Pause,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import {
  requestCameraStream,
  stopCameraStream,
  type CameraFacing,
} from '../../shared/camera';
import {
  extractFirstPose,
  getImagePoseLandmarker,
  getVideoPoseLandmarker,
  isPoseConfident,
  minLandmarkVisibility,
} from '../../shared/pose';
import { saveRecord } from '../../shared/storage';
import {
  GONIOMETER_MOVEMENTS,
  angleBetweenPoints,
  computeClinicalRom,
  computeQuizError,
  smoothAngleEma,
  type BodySide,
  type GoniometerMovementId,
  type Point2D,
} from './math';

type GoniometerMode = 'auto' | 'manual' | 'quiz';

interface Props {
  onSaved?: () => void;
}

function drawGoniometerOverlay(
  ctx: CanvasRenderingContext2D,
  pA: Point2D,
  pV: Point2D,
  pC: Point2D,
  romDeg: number | null,
  scale = 1
) {
  // Angle arc at vertex
  const a1 = Math.atan2(pA.y - pV.y, pA.x - pV.x);
  const a2 = Math.atan2(pC.y - pV.y, pC.x - pV.x);
  let diff = a2 - a1;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const arcRadius = Math.max(24, 34 * scale);

  ctx.save();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.beginPath();
  ctx.moveTo(pV.x, pV.y);
  ctx.arc(pV.x, pV.y, arcRadius, a1, a1 + diff, diff < 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = Math.max(3, 4 * scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pA.x, pA.y);
  ctx.lineTo(pV.x, pV.y);
  ctx.lineTo(pC.x, pC.y);
  ctx.stroke();

  if (romDeg !== null) {
    const label = `${romDeg.toFixed(1)}°`;
    const fontSize = Math.max(14, Math.round(16 * scale));
    ctx.font = `700 ${fontSize}px ui-monospace, monospace`;
    const padX = 8 * scale;
    const w = ctx.measureText(label).width + padX * 2;
    const h = fontSize + 10 * scale;
    const bx = Math.max(8, Math.min(ctx.canvas.width - w - 8, pV.x + 14 * scale));
    const by = Math.max(8, Math.min(ctx.canvas.height - h - 8, pV.y - h - 8 * scale));

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(bx, by, w, h, 8 * scale);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + padX, by + h / 2);
  }
  ctx.restore();
}

export default function GoniometerInstrument({ onSaved }: Props) {
  const [mode, setMode] = useState<GoniometerMode>('auto');
  const [movementId, setMovementId] = useState<GoniometerMovementId>('knee_flexion');
  const [side, setSide] = useState<BodySide>('right');
  const [facing, setFacing] = useState<CameraFacing>('environment');
  const [smoothingOn, setSmoothingOn] = useState(true);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [poseStatus, setPoseStatus] = useState<string>('Idle');
  const [confidencePct, setConfidencePct] = useState<number | null>(null);
  const [lowConfidence, setLowConfidence] = useState(false);

  const [liveAngle, setLiveAngle] = useState<number | null>(null);
  const [minAngle, setMinAngle] = useState<number | null>(null);
  const [maxAngle, setMaxAngle] = useState<number | null>(null);

  // Manual 3-point & frozen/uploaded image state
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [points, setPoints] = useState<Point2D[]>([]);
  const [draggingPtIdx, setDraggingPtIdx] = useState<number | null>(null);
  const [manualAngle, setManualAngle] = useState<number | null>(null);

  // Quiz state
  const [quizActual, setQuizActual] = useState<number | null>(null);
  const [quizEstimate, setQuizEstimate] = useState('');
  const [quizRevealed, setQuizRevealed] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const smoothedRef = useRef<number | null>(null);

  const spec =
    GONIOMETER_MOVEMENTS.find((m) => m.id === movementId) ?? GONIOMETER_MOVEMENTS[0];

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopCameraStream(stream);
    };
  }, [stream]);

  const startCamera = async (targetFacing = facing) => {
    setCamError(null);
    stopCameraStream(stream);
    smoothedRef.current = null;
    setPoseStatus('Requesting camera…');
    const res = await requestCameraStream(targetFacing);
    if (res.error || !res.stream) {
      setCamError(res.error ?? 'Unable to access camera.');
      setPoseStatus('Error');
      return;
    }
    setStream(res.stream);
    if (videoRef.current) {
      videoRef.current.srcObject = res.stream;
      await videoRef.current.play().catch(() => undefined);
    }
    setPoseStatus('Loading Pose model…');
  };

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    stopCameraStream(stream);
    setStream(null);
    setLiveAngle(null);
    setConfidencePct(null);
    smoothedRef.current = null;
    setPoseStatus('Idle');
  };

  const flipCamera = async () => {
    const next: CameraFacing = facing === 'environment' ? 'user' : 'environment';
    setFacing(next);
    if (stream) {
      await startCamera(next);
    }
  };

  // Live Pose detection loop in Auto mode
  useEffect(() => {
    if (!stream || mode !== 'auto') {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    let cancelled = false;

    const runLoop = async () => {
      try {
        const landmarker = await getVideoPoseLandmarker();
        if (cancelled) return;
        setPoseStatus('Tracking');

        const tick = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = overlayRef.current;
          if (video && canvas && video.readyState >= 2) {
            if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
              canvas.width = video.videoWidth || 640;
              canvas.height = video.videoHeight || 480;
            }
            const ctx = canvas.getContext('2d');
            if (video.currentTime !== lastVideoTimeRef.current) {
              lastVideoTimeRef.current = video.currentTime;
              const result = landmarker.detectForVideo(video, performance.now());
              const landmarks = extractFirstPose(result);
              if (ctx) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
              }
              const indices = spec.getLandmarkIndices(side);
              const vis = landmarks ? minLandmarkVisibility(landmarks, indices) : 0;
              setConfidencePct(landmarks ? Math.round(vis * 100) : 0);

              if (landmarks && isPoseConfident(landmarks, indices)) {
                setLowConfidence(false);
                const [iA, iV, iC] = indices;
                const pA = { x: landmarks[iA].x * canvas.width, y: landmarks[iA].y * canvas.height };
                const pV = { x: landmarks[iV].x * canvas.width, y: landmarks[iV].y * canvas.height };
                const pC = { x: landmarks[iC].x * canvas.width, y: landmarks[iC].y * canvas.height };

                const interior = angleBetweenPoints(pA, pV, pC);
                const rawRom = computeClinicalRom(movementId, interior);
                const rom = smoothingOn
                  ? smoothAngleEma(smoothedRef.current, rawRom, 0.35)
                  : rawRom;
                smoothedRef.current = rom;

                setLiveAngle(rom);
                setMinAngle((prev) => (prev === null ? rom : Math.min(prev, rom)));
                setMaxAngle((prev) => (prev === null ? rom : Math.max(prev, rom)));

                if (ctx) {
                  drawGoniometerOverlay(ctx, pA, pV, pC, rom, canvas.width / 480);
                  for (const pt of [pA, pV, pC]) {
                    ctx.fillStyle = pt === pV ? '#22d3ee' : '#f8fafc';
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, pt === pV ? 9 : 7, 0, Math.PI * 2);
                    ctx.fill();
                  }
                }
              } else {
                setLowConfidence(true);
                setLiveAngle(null);
                smoothedRef.current = null;
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setPoseStatus('Model load failed');
          setCamError('Could not load MediaPipe Pose model. Check network connection on first use.');
        }
      }
    };

    runLoop();

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [stream, mode, movementId, side, spec, smoothingOn]);

  const freezeFrame = async (switchToManual = false) => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const off = document.createElement('canvas');
    off.width = video.videoWidth || 640;
    off.height = video.videoHeight || 480;
    const ctx = off.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, off.width, off.height);
    const dataUrl = off.toDataURL('image/jpeg', 0.92);
    setImageUrl(dataUrl);
    setPoints([]);
    setManualAngle(null);
    setQuizRevealed(false);
    setQuizActual(null);
    stopCamera();
    if (switchToManual) setMode('manual');
    if (mode === 'quiz' && !switchToManual) {
      await detectPoseOnImage(off);
    }
  };

  const detectPoseOnImage = async (source: HTMLCanvasElement | HTMLImageElement) => {
    try {
      setPoseStatus('Analyzing frame…');
      const lm = await getImagePoseLandmarker();
      const res = lm.detect(source);
      const pose = extractFirstPose(res);
      const indices = spec.getLandmarkIndices(side);
      if (pose && isPoseConfident(pose, indices)) {
        const [iA, iV, iC] = indices;
        const interior = angleBetweenPoints(pose[iA], pose[iV], pose[iC]);
        setQuizActual(computeClinicalRom(movementId, interior));
        setLowConfidence(false);
        setPoseStatus('Ready for estimate');
      } else {
        setLowConfidence(true);
        setQuizActual(null);
        setPoseStatus('Low confidence — use 3-point tap');
      }
    } catch {
      setPoseStatus('Pose unavailable — use 3-point tap');
    }
  };

  const handlePhotoUpload = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setPoints([]);
    setManualAngle(null);
    setQuizRevealed(false);
    setQuizActual(null);
    stopCamera();
  };

  // Render frozen/uploaded photo + draggable 3-point overlay
  useEffect(() => {
    if (!imageUrl || !photoCanvasRef.current) return;
    const canvas = photoCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = async () => {
      canvas.width = img.naturalWidth || 640;
      canvas.height = img.naturalHeight || 480;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const scale = canvas.width / 480;
      if (points.length === 3) {
        const romToShow = mode === 'quiz' && !quizRevealed ? null : manualAngle;
        drawGoniometerOverlay(ctx, points[0], points[1], points[2], romToShow, scale);
      } else if (points.length === 2) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = Math.max(3, 4 * scale);
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        ctx.lineTo(points[1].x, points[1].y);
        ctx.stroke();
      }

      const labels = ['P', 'V', 'D'];
      points.forEach((pt, idx) => {
        const r = Math.max(10, 12 * scale);
        ctx.fillStyle = idx === 1 ? '#22d3ee' : '#f8fafc';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2 * scale;
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = `bold ${Math.round(r * 1.1)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labels[idx], pt.x, pt.y);
      });

      if (mode === 'quiz' && quizActual === null && points.length === 0) {
        await detectPoseOnImage(img);
      }
    };
    img.src = imageUrl;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl, points, mode, manualAngle, quizRevealed]);

  const canvasCoords = (clientX: number, clientY: number): Point2D | null => {
    const canvas = photoCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(canvas.width, ((clientX - rect.left) / rect.width) * canvas.width)),
      y: Math.max(0, Math.min(canvas.height, ((clientY - rect.top) / rect.height) * canvas.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = canvasCoords(e.clientX, e.clientY);
    const canvas = photoCanvasRef.current;
    if (!pt || !canvas) return;

    // Check if user grabbed an existing point (hit radius ~28px in display space)
    const hitRadius = (28 / canvas.getBoundingClientRect().width) * canvas.width;
    const hitIdx = points.findIndex(
      (p) => Math.hypot(p.x - pt.x, p.y - pt.y) <= hitRadius
    );
    if (hitIdx !== -1) {
      setDraggingPtIdx(hitIdx);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    setPoints((prev) => {
      const next = prev.length >= 3 ? [pt] : [...prev, pt];
      if (next.length === 3) {
        const rom = computeClinicalRom(
          movementId,
          angleBetweenPoints(next[0], next[1], next[2])
        );
        setManualAngle(rom);
        if (mode === 'quiz') setQuizActual(rom);
      } else {
        setManualAngle(null);
      }
      return next;
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingPtIdx === null) return;
    const pt = canvasCoords(e.clientX, e.clientY);
    if (!pt) return;
    setPoints((prev) => {
      const next = prev.map((p, i) => (i === draggingPtIdx ? pt : p));
      if (next.length === 3) {
        const rom = computeClinicalRom(
          movementId,
          angleBetweenPoints(next[0], next[1], next[2])
        );
        setManualAngle(rom);
        if (mode === 'quiz') setQuizActual(rom);
      }
      return next;
    });
  };

  const handlePointerUp = () => {
    setDraggingPtIdx(null);
  };

  const handleSave = (angleToSave: number | null, extra?: Record<string, number | string>) => {
    if (angleToSave === null) return;
    saveRecord('goniometer', `${spec.label} (${side}): ${angleToSave}°`, {
      movement: spec.label,
      side,
      mode,
      angleDeg: angleToSave,
      minDeg: minAngle,
      maxDeg: maxAngle,
      ...extra,
    });
    setSavedMsg(`Saved ${angleToSave}°`);
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  const quizNum = Number(quizEstimate);
  const quizDiff =
    quizRevealed && quizActual !== null && Number.isFinite(quizNum)
      ? computeQuizError(quizNum, quizActual)
      : null;

  return (
    <div className="inst-stack">
      <div className="segmented-tabs" role="tablist">
        {(['auto', 'manual', 'quiz'] as GoniometerMode[]).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={`seg-btn ${mode === m ? 'active' : ''}`}
            onClick={() => {
              setMode(m);
              setQuizRevealed(false);
            }}
          >
            {m === 'auto' ? 'Auto Live' : m === 'manual' ? '3-Point' : 'Quiz'}
          </button>
        ))}
      </div>

      <div className="control-card">
        <div className="control-row">
          <label className="field-label flex-1">
            <span>Joint &amp; Movement</span>
            <select
              value={movementId}
              onChange={(e) => {
                setMovementId(e.target.value as GoniometerMovementId);
                setMinAngle(null);
                setMaxAngle(null);
                smoothedRef.current = null;
              }}
            >
              {GONIOMETER_MOVEMENTS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <div className="field-label">
            <span>Side</span>
            <div className="side-toggle">
              {(['left', 'right'] as BodySide[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`pill-btn ${side === s ? 'active' : ''}`}
                  onClick={() => setSide(s)}
                >
                  {s === 'left' ? 'L' : 'R'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="hint-strip">
          <strong>{spec.cameraView}</strong> • {spec.neutralHint}
        </div>
      </div>

      {camError && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>{camError}</span>
        </div>
      )}

      {lowConfidence && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>
            Low landmark confidence — keep the joint clearly visible in {spec.cameraView.toLowerCase()}.
          </span>
        </div>
      )}

      {mode === 'auto' && (
        <>
          <div className="viewport-box">
            <video ref={videoRef} playsInline muted className="cam-video" />
            <canvas ref={overlayRef} className="cam-overlay" />
            {!stream && (
              <div className="viewport-placeholder">
                <Camera size={32} />
                <p>Tap Start Camera to measure live ROM</p>
              </div>
            )}
          </div>

          <div className="readout-card">
            <div className="readout-main">
              {liveAngle !== null ? `${liveAngle.toFixed(1)}°` : '--'}
            </div>
            <div className="readout-sub-row">
              <span>Min: {minAngle !== null ? `${minAngle.toFixed(1)}°` : '--'}</span>
              <span>
                {poseStatus}
                {confidencePct !== null ? ` (${confidencePct}%)` : ''}
              </span>
              <span>Max: {maxAngle !== null ? `${maxAngle.toFixed(1)}°` : '--'}</span>
            </div>
          </div>

          <div className="action-row-compact">
            <button
              type="button"
              className={`btn-ghost-sm ${smoothingOn ? 'active' : ''}`}
              onClick={() => setSmoothingOn((s) => !s)}
            >
              Smooth: {smoothingOn ? 'On' : 'Off'}
            </button>
            {stream && (
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => freezeFrame(true)}
              >
                <Camera size={14} /> Freeze → 3-Pt
              </button>
            )}
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => {
                setMinAngle(null);
                setMaxAngle(null);
              }}
            >
              <RotateCcw size={14} /> Reset Min/Max
            </button>
          </div>

          <div className="action-grid-2">
            {!stream ? (
              <button type="button" className="btn-primary-lg" onClick={() => startCamera()}>
                <Camera size={18} /> Start Camera
              </button>
            ) : (
              <button type="button" className="btn-ghost-lg" onClick={stopCamera}>
                <Pause size={18} /> Stop
              </button>
            )}
            <button type="button" className="btn-ghost-lg" onClick={flipCamera}>
              <FlipHorizontal size={18} /> Flip
            </button>
          </div>

          <button
            type="button"
            className="btn-primary-lg"
            disabled={liveAngle === null}
            onClick={() => handleSave(liveAngle)}
          >
            <Save size={18} /> {savedMsg ?? 'Capture Reading'}
          </button>
        </>
      )}

      {(mode === 'manual' || mode === 'quiz') && (
        <>
          <div className="action-row-compact">
            {stream ? (
              <button type="button" className="btn-primary-sm" onClick={() => freezeFrame(false)}>
                <Camera size={15} /> Freeze Frame
              </button>
            ) : (
              <button type="button" className="btn-ghost-sm" onClick={() => startCamera()}>
                <Camera size={15} /> Open Camera
              </button>
            )}
            <label className="btn-ghost-sm file-btn">
              <Upload size={15} /> Upload Photo
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
              />
            </label>
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={() => {
                setPoints([]);
                setManualAngle(null);
              }}
            >
              <RotateCcw size={15} /> Clear Pts
            </button>
          </div>

          {stream ? (
            <div className="viewport-box">
              <video ref={videoRef} playsInline muted className="cam-video" />
            </div>
          ) : imageUrl ? (
            <div className="viewport-box">
              <canvas
                ref={photoCanvasRef}
                className="photo-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              />
            </div>
          ) : (
            <div className="empty-box">
              Open the camera and freeze a frame, or upload a photo, then tap or drag 3 points: Proximal → Vertex → Distal.
            </div>
          )}

          {mode === 'manual' && (
            <div className="readout-card">
              <div className="readout-main">
                {manualAngle !== null ? `${manualAngle.toFixed(1)}°` : `${points.length}/3 pts`}
              </div>
              <div className="hint-strip">Drag any placed point (P, V, D) to fine-tune.</div>
              <button
                type="button"
                className="btn-primary-lg"
                disabled={manualAngle === null}
                onClick={() => handleSave(manualAngle)}
              >
                <Save size={18} /> {savedMsg ?? 'Save 3-Point Angle'}
              </button>
            </div>
          )}

          {mode === 'quiz' && (
            <div className="control-card">
              <label className="field-label">
                <span>Your visual estimate (degrees)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="e.g. 115"
                  value={quizEstimate}
                  onChange={(e) => setQuizEstimate(e.target.value)}
                />
              </label>

              {!quizRevealed ? (
                <button
                  type="button"
                  className="btn-primary-lg"
                  disabled={quizActual === null || quizEstimate.trim() === ''}
                  onClick={() => setQuizRevealed(true)}
                >
                  <Eye size={18} /> Reveal &amp; Check
                </button>
              ) : (
                <div className="quiz-result">
                  <div className="readout-main">{quizActual?.toFixed(1)}°</div>
                  <p className="muted-note">
                    Your estimate: {quizNum}° • Error:{' '}
                    <strong>
                      {quizDiff !== null ? `${quizDiff > 0 ? '+' : ''}${quizDiff}°` : '--'}
                    </strong>
                  </p>
                  <button
                    type="button"
                    className="btn-primary-lg"
                    onClick={() =>
                      handleSave(quizActual, {
                        estimateDeg: quizNum,
                        errorDeg: quizDiff ?? 0,
                      })
                    }
                  >
                    <Check size={18} /> {savedMsg ?? 'Save Quiz Attempt'}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
