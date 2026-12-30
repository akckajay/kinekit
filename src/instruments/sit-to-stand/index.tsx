import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
} from 'lucide-react';
import { requestCameraStream, stopCameraStream } from '../../shared/camera';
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

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [lowConfidence, setLowConfidence] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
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

  // Camera pose detection loop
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
          if (video && video.readyState >= 2 && video.currentTime !== lastTimeRef.current) {
            lastTimeRef.current = video.currentTime;
            const res = landmarker.detectForVideo(video, performance.now());
            const pose = extractFirstPose(res);
            // Try left side [23, 25, 27] or right side [24, 26, 28]
            const leftOk = pose && isPoseConfident(pose, [23, 25, 27]);
            const rightOk = pose && isPoseConfident(pose, [24, 26, 28]);
            const idx = leftOk ? [23, 25, 27] : rightOk ? [24, 26, 28] : null;

            if (pose && idx) {
              setLowConfidence(false);
              const kneeDeg = angleBetweenPoints(pose[idx[0]], pose[idx[1]], pose[idx[2]]);
              const step = stepSitToStandRep(phaseRef.current, kneeDeg);
              if (step.nextPhase !== phaseRef.current) {
                phaseRef.current = step.nextPhase;
                setPhase(step.nextPhase);
              }
              if (running && step.repIncrement > 0) {
                setReps((r) => r + step.repIncrement);
              }
            } else {
              setLowConfidence(true);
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

  const startCamera = async () => {
    setCamError(null);
    const res = await requestCameraStream('environment');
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
        <div className="viewport-box" style={{ maxHeight: '34vh' }}>
          <video ref={videoRef} playsInline muted className="cam-video" />
        </div>
      )}

      <div className="readout-card">
        <div className="readout-sub-row">
          <span>{mode === '30s' ? 'Time Left' : 'Elapsed'}</span>
          <span>Phase: {phase}</span>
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
          <button type="button" className="btn-ghost-lg" onClick={startCamera}>
            <Camera size={18} /> Enable Camera Count
          </button>
        ) : (
          <button
            type="button"
            className="btn-ghost-lg"
            onClick={() => {
              stopCameraStream(stream);
              setStream(null);
            }}
          >
            <Pause size={18} /> Stop Camera
          </button>
        )}
        <button
          type="button"
          className="btn-primary-lg"
          disabled={reps === 0 && elapsedSec === 0}
          onClick={handleSave}
        >
          <Save size={18} /> {savedMsg ?? 'Save'}
        </button>
      </div>
    </div>
  );
}
