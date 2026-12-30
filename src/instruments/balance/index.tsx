import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Compass, Pause, Play, RotateCcw, Save } from 'lucide-react';
import {
  isMotionSupported,
  requestMotionPermission,
  type MotionPermissionState,
} from '../../shared/motion';
import { saveRecord } from '../../shared/storage';
import { formatSeconds } from '../../shared/timer';
import { computeRelativeSway, type AccelSample } from './math';

type VisionCondition = 'eyes_open' | 'eyes_closed';
type StanceLeg = 'left' | 'right';

interface Props {
  onSaved?: () => void;
}

export default function BalanceInstrument({ onSaved }: Props) {
  const [vision, setVision] = useState<VisionCondition>('eyes_open');
  const [leg, setLeg] = useState<StanceLeg>('right');
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [perm, setPerm] = useState<MotionPermissionState>(() =>
    isMotionSupported() ? 'prompt' : 'unsupported'
  );
  const [swayIndex, setSwayIndex] = useState<number | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const startRef = useRef(0);
  const samplesRef = useRef<AccelSample[]>([]);

  const enableSensors = async () => {
    const res = await requestMotionPermission();
    setPerm(res);
  };

  useEffect(() => {
    if (!running) return;
    startRef.current = performance.now() - elapsedSec * 1000;
    const id = window.setInterval(() => {
      setElapsedSec((performance.now() - startRef.current) / 1000);
    }, 50);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  useEffect(() => {
    if (!running || perm !== 'granted') return;

    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      samplesRef.current.push({ x: acc.x, y: acc.y, z: acc.z });
      if (samplesRef.current.length % 5 === 0) {
        setSwayIndex(computeRelativeSway(samplesRef.current));
      }
    };

    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      setSwayIndex(computeRelativeSway(samplesRef.current));
    };
  }, [running, perm]);

  const reset = () => {
    setRunning(false);
    setElapsedSec(0);
    samplesRef.current = [];
    setSwayIndex(null);
  };

  const handleSave = () => {
    saveRecord(
      'balance',
      `Single-leg (${leg}, ${vision === 'eyes_open' ? 'eyes open' : 'eyes closed'}): ${formatSeconds(elapsedSec, 1)} s`,
      {
        leg,
        vision,
        stanceSec: Number(elapsedSec.toFixed(2)),
        swayIndex,
      }
    );
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  return (
    <div className="inst-stack">
      <div className="segmented-tabs">
        <button
          type="button"
          className={`seg-btn ${vision === 'eyes_open' ? 'active' : ''}`}
          onClick={() => setVision('eyes_open')}
        >
          Eyes Open
        </button>
        <button
          type="button"
          className={`seg-btn ${vision === 'eyes_closed' ? 'active' : ''}`}
          onClick={() => setVision('eyes_closed')}
        >
          Eyes Closed
        </button>
      </div>

      <div className="segmented-tabs">
        {(['left', 'right'] as StanceLeg[]).map((l) => (
          <button
            key={l}
            type="button"
            className={`seg-btn ${leg === l ? 'active' : ''}`}
            onClick={() => setLeg(l)}
          >
            {l === 'left' ? 'Left Leg' : 'Right Leg'}
          </button>
        ))}
      </div>

      {perm !== 'granted' && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>
            {perm === 'unsupported'
              ? 'Motion sensors unavailable — stance timer still works, sway shows --.'
              : perm === 'denied'
                ? 'Motion permission denied — sway shows --.'
                : 'Enable motion sensors to record relative sway alongside the stance timer.'}
          </span>
        </div>
      )}

      {perm === 'prompt' && (
        <button type="button" className="btn-ghost-lg" onClick={enableSensors}>
          <Compass size={18} /> Enable Motion Sway Sensor
        </button>
      )}

      <div className="readout-card">
        <div className="readout-main">{formatSeconds(elapsedSec, 1)} s</div>
        <div className="readout-sub-row">
          <span>Relative Sway Index:</span>
          <strong className="mono-value">
            {swayIndex !== null ? `${swayIndex.toFixed(2)} m/s²` : '--'}
          </strong>
        </div>
      </div>

      <div className="action-grid-2">
        <button
          type="button"
          className="btn-primary-lg"
          onClick={() => setRunning((r) => !r)}
        >
          {running ? <Pause size={18} /> : <Play size={18} />}
          {running ? 'Stop' : 'Start Stance'}
        </button>
        <button type="button" className="btn-ghost-lg" onClick={reset}>
          <RotateCcw size={18} /> Reset
        </button>
      </div>

      <button
        type="button"
        className="btn-primary-lg"
        disabled={elapsedSec === 0}
        onClick={handleSave}
      >
        <Save size={18} /> {savedMsg ?? 'Save Balance Trial'}
      </button>
    </div>
  );
}
