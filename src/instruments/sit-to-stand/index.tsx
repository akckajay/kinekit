import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  FlipHorizontal,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  requestCameraStream,
  stopCameraStream,
  type CameraFacing,
} from '../../shared/camera';
import {
  extractFirstPose,
  getVideoPoseLandmarker,
  isPoseConfident,
} from '../../shared/pose';
import { saveRecord } from '../../shared/storage';
import { formatSeconds } from '../../shared/timer';
import { angleBetweenPoints } from '../goniometer/math';
import { stepSitToStandRep, type SitToStandPhase } from './math';

type StsMode = '30s' | '5rep';

interface Props {
  onSaved?: () => void;
}

export default function SitToStandInstrument({ onSaved }: Props) {
  const [mode, setMode] = useState<StsMode>('30s');
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [reps, setReps] = useState(0);
  const [phase, setPhase] = useState<SitToStandPhase>('unknown');
  const [kneeDegLive, setKneeDegLive] = useState<number | null>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<CameraFacing>('environment');
  const [camError, setCamError] = useState<string | null>(null);
  const [lowConfidence, setLowConfidence] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const phaseRef = useRef<SitToStandPhase>('unknown');
  const lastTimeRef = useRef<number>(-1);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopCameraStream(stream);
    };
  }, [stream]);

  // Timer loop
  useEffect(() => {
    if (!running) return;
    startTimeRef.current = performance.now() - elapsedSec * 1000;
    const id = window.setInterval(() => {
      const nextElapsed = (performance.now() - startTimeRef.current) / 1000;
      if (mode === '30s' && nextElapsed >= 30) {
        setElapsedSec(30);
        setRunning(false);
      } else {
        setElapsedSec(nextElapsed);
      }
    }, 50);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, mode]);

  // Stop 5-rep timer automatically at 5 reps
  useEffect(() => {
    if (mode === '5rep' && running && reps >= 5) {
      setRunning(false);
    }
  }, [mode, running, reps]);

  // Camera pose detection loop with skeleton overlay
  useEffect(() => {
    if (!stream) return;
    let cancelled = false;

    const run = async () => {
      try {
        const landmarker = await getVideoPoseLandmarker();
        if (cancelled) return;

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
            if (video.currentTime !== lastTimeRef.current) {
              lastTimeRef.current = video.currentTime;
              const res = landmarker.detectForVideo(video, performance.now());
              const pose = extractFirstPose(res);
              if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);

              const leftOk = pose && isPoseConfident(pose, [23, 25, 27]);
              const rightOk = pose && isPoseConfident(pose, [24, 26, 28]);
              const idx = leftOk ? [23, 25, 27] : rightOk ? [24, 26, 28] : null;

              if (pose && idx) {
                setLowConfidence(false);
                const pHip = { x: pose[idx[0]].x * canvas.width, y: pose[idx[0]].y * canvas.height };
                const pKnee = { x: pose[idx[1]].x * canvas.width, y: pose[idx[1]].y * canvas.height };
                const pAnkle = { x: pose[idx[2]].x * canvas.width, y: pose[idx[2]].y * canvas.height };

                const kneeDeg = angleBetweenPoints(pHip, pKnee, pAnkle);
                setKneeDegLive(Math.round(kneeDeg));
                const step = stepSitToStandRep(phaseRef.current, kneeDeg);
                if (step.nextPhase !== phaseRef.current) {
                  phaseRef.current = step.nextPhase;
                  setPhase(step.nextPhase);
                }
                if (running && step.repIncrement > 0) {
                  setReps((r) => r + step.repIncrement);
                }

                if (ctx) {
                  const color =
                    step.nextPhase === 'standing'
                      ? '#34d399'
                      : step.nextPhase === 'seated'
                        ? '#fbbf24'
                        : '#38bdf8';
                  ctx.strokeStyle = color;
                  ctx.lineWidth = Math.max(4, canvas.width * 0.008);
                  ctx.lineCap = 'round';
                  ctx.beginPath();
                  ctx.moveTo(pHip.x, pHip.y);
                  ctx.lineTo(pKnee.x, pKnee.y);
                  ctx.lineTo(pAnkle.x, pAnkle.y);
                  ctx.stroke();

                  for (const pt of [pHip, pKnee, pAnkle]) {
                    ctx.fillStyle = color;
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
                    ctx.fill();
                  }
                }
              } else {
                setLowConfidence(true);
                setKneeDegLive(null);
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setCamError('Pose model unavailable. Use manual +1 / -1 buttons.');
        }
      }
    };

    run();
    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [stream, running]);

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

  const flipCamera = async () => {
    const next: CameraFacing = facing === 'environment' ? 'user' : 'environment';
    setFacing(next);
    if (stream) {
      await startCamera(next);
    }
  };

  const resetAll = () => {
    setRunning(false);
    setElapsedSec(0);
    setReps(0);
    setPhase('unknown');
    phaseRef.current = 'unknown';
  };

  const handleSave = () => {
    const summary =
      mode === '30s'
        ? `30s Sit-to-Stand: ${reps} reps`
        : `5-Rep Sit-to-Stand: ${formatSeconds(elapsedSec, 2)} s (${reps} reps)`;
    saveRecord('sit-to-stand', summary, {
      mode,
      reps,
      elapsedSec: Number(elapsedSec.toFixed(2)),
    });
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  const displayTime =
    mode === '30s'
      ? formatSeconds(Math.max(0, 30 - elapsedSec), 1)
      : formatSeconds(elapsedSec, 2);

  return (
    <div className="inst-stack">
      <div className="segmented-tabs">
        <button
          type="button"
          className={`seg-btn ${mode === '30s' ? 'active' : ''}`}
          onClick={() => {
            setMode('30s');
            resetAll();
          }}
        >
          30-Second Count
        </button>
        <button
          type="button"
          className={`seg-btn ${mode === '5rep' ? 'active' : ''}`}
          onClick={() => {
            setMode('5rep');
            resetAll();
          }}
        >
          5-Rep Time
        </button>
      </div>

      {camError && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>{camError}</span>
        </div>
      )}

      {stream && lowConfidence && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>Low pose confidence — keep hip, knee, and ankle visible, or tap +1 manually.</span>
        </div>
      )}

      {stream && (
        <div className="viewport-box" style={{ maxHeight: '38vh' }}>
          <video ref={videoRef} playsInline muted className="cam-video" />
          <canvas ref={overlayRef} className="cam-overlay" />
        </div>
      )}

      <div className="readout-card">
        <div className="readout-sub-row">
          <span>{mode === '30s' ? 'Time Left' : 'Elapsed'}</span>
          <span>
            Phase: {phase}
            {kneeDegLive !== null ? ` (${kneeDegLive}°)` : ''}
          </span>
        </div>
        <div className="readout-main">
          {reps} reps <span style={{ fontSize: '1.3rem', color: 'var(--text-muted)' }}>/ {displayTime}s</span>
        </div>
      </div>

      <div className="action-grid-2">
        <button
          type="button"
          className="btn-primary-lg"
          onClick={() => setReps((r) => r + 1)}
        >
          <Plus size={20} /> +1 Rep
        </button>
        <button
          type="button"
          className="btn-ghost-lg"
          onClick={() => setReps((r) => Math.max(0, r - 1))}
        >
          <Minus size={20} /> -1 Correction
        </button>
        <button
          type="button"
          className="btn-primary-lg"
          onClick={() => setRunning((r) => !r)}
        >
          {running ? <Pause size={18} /> : <Play size={18} />}
          {running ? 'Pause' : 'Start Test'}
        </button>
        <button type="button" className="btn-ghost-lg" onClick={resetAll}>
          <RotateCcw size={18} /> Reset
        </button>
      </div>

      <div className="action-grid-2">
        {!stream ? (
          <button type="button" className="btn-ghost-lg" onClick={() => startCamera()}>
            <Camera size={18} /> Enable Camera Count
          </button>
        ) : (
          <button
            type="button"
            className="btn-ghost-lg"
            onClick={() => {
              stopCameraStream(stream);
              setStream(null);
              setKneeDegLive(null);
            }}
          >
            <Pause size={18} /> Stop Camera
          </button>
        )}
        <button type="button" className="btn-ghost-lg" onClick={flipCamera}>
          <FlipHorizontal size={18} /> Flip Camera
        </button>
      </div>

      <button
        type="button"
        className="btn-primary-lg"
        disabled={reps === 0 && elapsedSec === 0}
        onClick={handleSave}
      >
        <Save size={18} /> {savedMsg ?? 'Save'}
      </button>
    </div>
  );
}
