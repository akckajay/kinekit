import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Pause,
  Play,
  Save,
  Scan,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  extractFirstPose,
  getImagePoseLandmarker,
  isPoseConfident,
} from '../../shared/pose';
import { saveRecord } from '../../shared/storage';
import {
  angleBetweenPoints,
  computeClinicalRom,
  type BodySide,
} from '../goniometer/math';
import { computeGaitTemporalMetrics, type HeelStrikeEvent } from './math';

interface Props {
  onSaved?: () => void;
}

interface FrameAngles {
  hipFlexion: number | null;
  kneeFlexion: number | null;
  ankleDorsi: number | null;
}

const FRAME_STEP_SEC = 1 / 30;

export default function GaitInstrument({ onSaved }: Props) {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoAspect, setVideoAspect] = useState<number>(16 / 9);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [side, setSide] = useState<BodySide>('right');

  const [heelStrikes, setHeelStrikes] = useState<HeelStrikeEvent[]>([]);
  const [frameAngles, setFrameAngles] = useState<FrameAngles | null>(null);
  const [poseWarn, setPoseWarn] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);

  const clearOverlay = () => {
    const c = overlayRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx?.clearRect(0, 0, c.width, c.height);
  };

  const handleVideoUpload = (file: File | undefined) => {
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setHeelStrikes([]);
    setFrameAngles(null);
    setPoseWarn(null);
    setCurrentTime(0);
    setPlaying(false);
    clearOverlay();
  };

  const seekTo = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(duration || v.duration || 0, t));
    v.pause();
    setPlaying(false);
    v.currentTime = clamped;
    setCurrentTime(clamped);
    clearOverlay();
  };

  const stepFrames = (frames: number) => {
    seekTo(currentTime + frames * FRAME_STEP_SEC);
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      clearOverlay();
      await v.play().catch(() => undefined);
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const markHeelStrike = (strikeSide: BodySide) => {
    setHeelStrikes((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timeSec: Number(currentTime.toFixed(3)),
        side: strikeSide,
      },
    ]);
  };

  const analyzeCurrentFrame = async () => {
    const v = videoRef.current;
    const overlay = overlayRef.current;
    if (!v || v.readyState < 2) return;
    v.pause();
    setPlaying(false);
    setAnalyzing(true);
    setPoseWarn(null);

    try {
      const w = v.videoWidth || 640;
      const h = v.videoHeight || 480;
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const offCtx = off.getContext('2d');
      if (!offCtx) return;
      offCtx.drawImage(v, 0, 0, w, h);

      const lm = await getImagePoseLandmarker();
      const res = lm.detect(off);
      const pose = extractFirstPose(res);
      clearOverlay();

      if (!pose) {
        setPoseWarn('No person detected in this frame.');
        setFrameAngles(null);
        return;
      }

      const hipIdx = side === 'left' ? [11, 23, 25] : [12, 24, 26];
      const kneeIdx = side === 'left' ? [23, 25, 27] : [24, 26, 28];
      const ankleIdx = side === 'left' ? [25, 27, 31] : [26, 28, 32];

      const hipOk = isPoseConfident(pose, hipIdx);
      const kneeOk = isPoseConfident(pose, kneeIdx);
      const ankleOk = isPoseConfident(pose, ankleIdx);

      if (!hipOk && !kneeOk && !ankleOk) {
        setPoseWarn('Low landmark confidence on this frame — step to a clearer frame.');
      }

      const angles: FrameAngles = {
        hipFlexion: hipOk
          ? computeClinicalRom(
              'hip_flexion',
              angleBetweenPoints(pose[hipIdx[0]], pose[hipIdx[1]], pose[hipIdx[2]])
            )
          : null,
        kneeFlexion: kneeOk
          ? computeClinicalRom(
              'knee_flexion',
              angleBetweenPoints(pose[kneeIdx[0]], pose[kneeIdx[1]], pose[kneeIdx[2]])
            )
          : null,
        ankleDorsi: ankleOk
          ? computeClinicalRom(
              'ankle_dorsiflexion',
              angleBetweenPoints(pose[ankleIdx[0]], pose[ankleIdx[1]], pose[ankleIdx[2]])
            )
          : null,
      };
      setFrameAngles(angles);

      if (overlay) {
        overlay.width = w;
        overlay.height = h;
        const ctx = overlay.getContext('2d');
        if (ctx) {
          const chain = side === 'left' ? [11, 23, 25, 27, 31] : [12, 24, 26, 28, 32];
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = Math.max(4, w * 0.006);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          chain.forEach((idx, i) => {
            const px = pose[idx].x * w;
            const py = pose[idx].y * h;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();

          chain.forEach((idx) => {
            const px = pose[idx].x * w;
            const py = pose[idx].y * h;
            ctx.fillStyle = '#22d3ee';
            ctx.beginPath();
            ctx.arc(px, py, Math.max(6, w * 0.01), 0, Math.PI * 2);
            ctx.fill();
          });
        }
      }
    } catch {
      setPoseWarn('Could not load MediaPipe Pose model.');
    } finally {
      setAnalyzing(false);
    }
  };

  const metrics = computeGaitTemporalMetrics(heelStrikes);

  const handleSave = () => {
    saveRecord(
      'gait',
      `Gait: ${metrics.cadenceStepsPerMin ?? '--'} steps/min, step ${metrics.avgStepTimeSec ?? '--'}s`,
      {
        cadenceStepsPerMin: metrics.cadenceStepsPerMin,
        avgStepTimeSec: metrics.avgStepTimeSec,
        avgStrideTimeSec: metrics.avgStrideTimeSec,
        heelStrikes: metrics.stepCount,
        frameHipDeg: frameAngles?.hipFlexion ?? null,
        frameKneeDeg: frameAngles?.kneeFlexion ?? null,
        frameAnkleDeg: frameAngles?.ankleDorsi ?? null,
      }
    );
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  return (
    <div className="inst-stack">
      <div className="action-row-compact">
        <label className="btn-primary-sm file-btn">
          <Upload size={15} /> {videoUrl ? 'Replace Video' : 'Upload Side-View Video'}
          <input
            type="file"
            accept="video/*"
            hidden
            onChange={(e) => handleVideoUpload(e.target.files?.[0])}
          />
        </label>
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

      {videoUrl ? (
        <>
          <div
            className="viewport-box"
            style={{ aspectRatio: String(videoAspect), maxHeight: '48vh' }}
          >
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              muted
              className="cam-video"
              style={{ objectFit: 'fill' }}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                setDuration(v.duration || 0);
                if (v.videoWidth && v.videoHeight) {
                  setVideoAspect(v.videoWidth / v.videoHeight);
                }
              }}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onEnded={() => setPlaying(false)}
            />
            <canvas ref={overlayRef} className="cam-overlay" style={{ pointerEvents: 'none' }} />
          </div>

          <div className="control-card">
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.01}
              value={currentTime}
              onChange={(e) => seekTo(Number(e.target.value))}
            />
            <div className="readout-sub-row">
              <span>Time: {currentTime.toFixed(2)} s</span>
              <span>Duration: {duration.toFixed(2)} s</span>
            </div>
            <div className="action-row-compact" style={{ justifyContent: 'space-between' }}>
              <button type="button" className="btn-ghost-sm" onClick={() => stepFrames(-5)}>
                -5f
              </button>
              <button type="button" className="btn-ghost-sm" onClick={() => stepFrames(-1)}>
                <ChevronLeft size={15} /> -1f
              </button>
              <button type="button" className="btn-primary-sm" onClick={togglePlay}>
                {playing ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button type="button" className="btn-ghost-sm" onClick={() => stepFrames(1)}>
                +1f <ChevronRight size={15} />
              </button>
              <button type="button" className="btn-ghost-sm" onClick={() => stepFrames(5)}>
                +5f
              </button>
            </div>
          </div>

          <div className="action-grid-2">
            <button
              type="button"
              className="btn-primary-lg"
              onClick={() => markHeelStrike('left')}
            >
              <Footprints size={18} /> Left Heel Strike
            </button>
            <button
              type="button"
              className="btn-primary-lg"
              onClick={() => markHeelStrike('right')}
            >
              <Footprints size={18} /> Right Heel Strike
            </button>
          </div>

          <button
            type="button"
            className="btn-ghost-lg"
            disabled={analyzing}
            onClick={analyzeCurrentFrame}
          >
            <Scan size={18} />
            {analyzing ? 'Analyzing Frame…' : `Measure ${side.toUpperCase()} Joint Angles (This Frame)`}
          </button>
        </>
      ) : (
        <div className="empty-box">
          Upload a side-view walking video to step frame-by-frame, tap heel strikes, and measure joint angles.
        </div>
      )}

      {poseWarn && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>{poseWarn}</span>
        </div>
      )}

      {frameAngles && (
        <div className="control-card">
          <strong>Frame Joint Angles ({side}, from neutral)</strong>
          <div className="readout-sub-row">
            <span>Hip Flexion: {frameAngles.hipFlexion !== null ? `${frameAngles.hipFlexion}°` : '--'}</span>
            <span>Knee Flexion: {frameAngles.kneeFlexion !== null ? `${frameAngles.kneeFlexion}°` : '--'}</span>
            <span>Ankle DF: {frameAngles.ankleDorsi !== null ? `${frameAngles.ankleDorsi}°` : '--'}</span>
          </div>
        </div>
      )}

      <div className="control-card">
        <strong>Temporal Metrics ({metrics.stepCount} heel strikes)</strong>
        <div className="readout-sub-row">
          <span>Cadence</span>
          <strong className="mono-value">
            {metrics.cadenceStepsPerMin !== null ? `${metrics.cadenceStepsPerMin} steps/min` : '--'}
          </strong>
        </div>
        <div className="readout-sub-row">
          <span>Avg Step Time</span>
          <strong className="mono-value">
            {metrics.avgStepTimeSec !== null ? `${metrics.avgStepTimeSec} s` : '--'}
          </strong>
        </div>
        <div className="readout-sub-row">
          <span>Avg Stride Time</span>
          <strong className="mono-value">
            {metrics.avgStrideTimeSec !== null ? `${metrics.avgStrideTimeSec} s` : '--'}
          </strong>
        </div>

        {heelStrikes.length > 0 && (
          <div className="action-row-compact">
            {heelStrikes.map((hs) => (
              <div key={hs.id} style={{ display: 'inline-flex', gap: '0.2rem' }}>
                <button
                  type="button"
                  className="btn-ghost-sm"
                  onClick={() => seekTo(hs.timeSec)}
                  title="Jump to frame"
                >
                  {hs.side === 'left' ? 'L' : 'R'} {hs.timeSec.toFixed(2)}s
                </button>
                <button
                  type="button"
                  className="btn-icon-sm"
                  onClick={() =>
                    setHeelStrikes((prev) => prev.filter((item) => item.id !== hs.id))
                  }
                  aria-label="Remove heel strike"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        className="btn-primary-lg"
        disabled={heelStrikes.length === 0 && !frameAngles}
        onClick={handleSave}
      >
        <Save size={18} /> {savedMsg ?? 'Save Gait Analysis'}
      </button>
    </div>
  );
}
