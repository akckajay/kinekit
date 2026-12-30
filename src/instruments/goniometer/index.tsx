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
} from '../../shared/pose';
import { saveRecord } from '../../shared/storage';
import {
  GONIOMETER_MOVEMENTS,
  angleBetweenPoints,
  computeClinicalRom,
  computeQuizError,
  type BodySide,
  type GoniometerMovementId,
  type Point2D,
} from './math';

type GoniometerMode = 'auto' | 'manual' | 'quiz';

interface Props {
  onSaved?: () => void;
}

export default function GoniometerInstrument({ onSaved }: Props) {
  const [mode, setMode] = useState<GoniometerMode>('auto');
  const [movementId, setMovementId] = useState<GoniometerMovementId>('knee_flexion');
  const [side, setSide] = useState<BodySide>('right');
  const [facing, setFacing] = useState<CameraFacing>('environment');

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [poseStatus, setPoseStatus] = useState<string>('Idle');
  const [lowConfidence, setLowConfidence] = useState(false);

  const [liveAngle, setLiveAngle] = useState<number | null>(null);
  const [minAngle, setMinAngle] = useState<number | null>(null);
  const [maxAngle, setMaxAngle] = useState<number | null>(null);

  // Manual 3-point & frozen/uploaded image state
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [points, setPoints] = useState<Point2D[]>([]);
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

  const spec =
    GONIOMETER_MOVEMENTS.find((m) => m.id === movementId) ?? GONIOMETER_MOVEMENTS[0];

  // Clean up camera on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopCameraStream(stream);
    };
  }, [stream]);

  const startCamera = async (targetFacing = facing) => {
    setCamError(null);
    stopCameraStream(stream);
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
        setPoseStatus('Running');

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
              if (landmarks && isPoseConfident(landmarks, indices)) {
                setLowConfidence(false);
                const [iA, iV, iC] = indices;
                const pA = { x: landmarks[iA].x * canvas.width, y: landmarks[iA].y * canvas.height };
                const pV = { x: landmarks[iV].x * canvas.width, y: landmarks[iV].y * canvas.height };
                const pC = { x: landmarks[iC].x * canvas.width, y: landmarks[iC].y * canvas.height };

                const interior = angleBetweenPoints(pA, pV, pC);
                const rom = computeClinicalRom(movementId, interior);
                setLiveAngle(rom);
                setMinAngle((prev) => (prev === null ? rom : Math.min(prev, rom)));
                setMaxAngle((prev) => (prev === null ? rom : Math.max(prev, rom)));

                if (ctx) {
                  ctx.strokeStyle = '#38bdf8';
                  ctx.lineWidth = 4;
                  ctx.beginPath();
                  ctx.moveTo(pA.x, pA.y);
                  ctx.lineTo(pV.x, pV.y);
                  ctx.lineTo(pC.x, pC.y);
                  ctx.stroke();

                  for (const pt of [pA, pV, pC]) {
                    ctx.fillStyle = pt === pV ? '#22d3ee' : '#f8fafc';
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, pt === pV ? 8 : 6, 0, Math.PI * 2);
                    ctx.fill();
                  }
                }
              } else {
                setLowConfidence(true);
                setLiveAngle(null);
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
  }, [stream, mode, movementId, side, spec]);

  // Freeze current video frame into imageUrl for Manual 3-Point or Quiz
  const freezeFrame = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const off = document.createElement('canvas');
    off.width = video.videoWidth || 640;
    off.height = video.videoHeight || 480;
    const ctx = off.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, off.width, off.height);
    const dataUrl = off.toDataURL('image/jpeg', 0.9);
    setImageUrl(dataUrl);
    setPoints([]);
    setManualAngle(null);
    setQuizRevealed(false);
    setQuizActual(null);
    stopCamera();

    if (mode === 'quiz') {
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

  // Render frozen/uploaded photo + 3-point overlay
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

      if (points.length >= 2) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = Math.max(3, canvas.width * 0.006);
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        ctx.lineTo(points[1].x, points[1].y);
        if (points[2]) ctx.lineTo(points[2].x, points[2].y);
        ctx.stroke();
      }

      const labels = ['P', 'V', 'D'];
      points.forEach((pt, idx) => {
        const r = Math.max(8, canvas.width * 0.015);
        ctx.fillStyle = idx === 1 ? '#22d3ee' : '#f8fafc';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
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
  }, [imageUrl, points, mode]);

  const handleCanvasTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = photoCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;

    setPoints((prev) => {
      const next = prev.length >= 3 ? [{ x, y }] : [...prev, { x, y }];
      if (next.length === 3) {
        const interior = angleBetweenPoints(next[0], next[1], next[2]);
        const rom = computeClinicalRom(movementId, interior);
        setManualAngle(rom);
        if (mode === 'quiz') {
          setQuizActual(rom);
        }
      } else {
        setManualAngle(null);
      }
      return next;
    });
  };

  const handleSave = (angleToSave: number | null, extra?: Record<string, number | string>) => {
    if (angleToSave === null) return;
    saveRecord(
      'goniometer',
      `${spec.label} (${side}): ${angleToSave}°`,
      {
        movement: spec.label,
        side,
        mode,
        angleDeg: angleToSave,
        minDeg: minAngle,
        maxDeg: maxAngle,
        ...extra,
      }
    );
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
              <span>Status: {poseStatus}</span>
              <span>Max: {maxAngle !== null ? `${maxAngle.toFixed(1)}°` : '--'}</span>
            </div>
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
            <button
              type="button"
              className="btn-ghost-lg"
              onClick={() => {
                setMinAngle(null);
                setMaxAngle(null);
              }}
            >
              <RotateCcw size={18} /> Reset Min/Max
            </button>
            <button
              type="button"
              className="btn-primary-lg"
              disabled={liveAngle === null}
              onClick={() => handleSave(liveAngle)}
            >
              <Save size={18} /> {savedMsg ?? 'Capture'}
            </button>
          </div>
        </>
      )}

      {(mode === 'manual' || mode === 'quiz') && (
        <>
          <div className="action-row-compact">
            {stream ? (
              <button type="button" className="btn-primary-sm" onClick={freezeFrame}>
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
                onClick={handleCanvasTap}
              />
            </div>
          ) : (
            <div className="empty-box">
              Open the camera and freeze a frame, or upload a photo, then tap 3 points: Proximal → Vertex → Distal.
            </div>
          )}

          {mode === 'manual' && (
            <div className="readout-card">
              <div className="readout-main">
                {manualAngle !== null ? `${manualAngle.toFixed(1)}°` : `${points.length}/3 pts`}
              </div>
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
