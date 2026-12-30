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

  const handleVideoUpload = (file: File | undefined) => {
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setHeelStrikes([]);
    setFrameAngles(null);
    setPoseWarn(null);
    setCurrentTime(0);
    setPlaying(false);
  };

  const seekTo = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(duration || v.duration || 0, t));
    v.pause();
    setPlaying(false);
    v.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const stepFrames = (frames: number) => {
    seekTo(currentTime + frames * FRAME_STEP_SEC);
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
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
    if (!v || v.readyState < 2) return;
    v.pause();
    setPlaying(false);
    setAnalyzing(true);
    setPoseWarn(null);

    try {
      const off = document.createElement('canvas');
      off.width = v.videoWidth || 640;
      off.height = v.videoHeight || 480;
      const ctx = off.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, off.width, off.height);

      const lm = await getImagePoseLandmarker();
      const res = lm.detect(off);
      const pose = extractFirstPose(res);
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

      setFrameAngles({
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
      });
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
          <div className="viewport-box" style={{ maxHeight: '42vh' }}>
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              muted
              className="cam-video"
              style={{ objectFit: 'contain' }}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onEnded={() => setPlaying(false)}
            />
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
              <button
                key={hs.id}
                type="button"
                className="btn-ghost-sm"
                onClick={() =>
                  setHeelStrikes((prev) => prev.filter((item) => item.id !== hs.id))
                }
                title="Remove heel strike"
              >
                {hs.side === 'left' ? 'L' : 'R'} {hs.timeSec.toFixed(2)}s <Trash2 size={12} />
              </button>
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
