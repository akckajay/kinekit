import { useEffect, useRef, useState } from 'react';
import { Flag, Pause, Play, RotateCcw, Save } from 'lucide-react';
import { saveRecord } from '../../shared/storage';
import { formatMinutesSeconds, formatSeconds } from '../../shared/timer';
import { computeTotalDistanceM, computeWalkSpeedMs } from './math';

type WalkMode = '6mwt' | '10mwt';

interface Props {
  onSaved?: () => void;
}

export default function WalkTestInstrument({ onSaved }: Props) {
  const [mode, setMode] = useState<WalkMode>('6mwt');
  const [courseLengthM, setCourseLengthM] = useState('30');
  const [partialM, setPartialM] = useState('0');
  const [laps, setLaps] = useState(0);
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const startRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    startRef.current = performance.now() - elapsedSec * 1000;
    const id = window.setInterval(() => {
      const next = (performance.now() - startRef.current) / 1000;
      if (mode === '6mwt' && next >= 360) {
        setElapsedSec(360);
        setRunning(false);
      } else {
        setElapsedSec(next);
      }
    }, 50);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, mode]);

  const parsedCourse = Math.max(1, Number(courseLengthM) || (mode === '10mwt' ? 10 : 30));
  const parsedPartial = Math.max(0, Number(partialM) || 0);

  const distanceM =
    mode === '6mwt'
      ? computeTotalDistanceM(laps, parsedCourse, parsedPartial)
      : parsedCourse;

  const speedMs = computeWalkSpeedMs(distanceM, elapsedSec);

  const reset = (nextMode = mode) => {
    setRunning(false);
    setElapsedSec(0);
    setLaps(0);
    setPartialM('0');
    setMode(nextMode);
    setCourseLengthM(nextMode === '10mwt' ? '10' : '30');
  };

  const handleSave = () => {
    const summary =
      mode === '6mwt'
        ? `6MWT: ${distanceM} m (${speedMs ?? '--'} m/s)`
        : `10MWT: ${formatSeconds(elapsedSec, 2)} s (${speedMs ?? '--'} m/s)`;
    saveRecord('walk-test', summary, {
      mode,
      courseLengthM: parsedCourse,
      laps: mode === '6mwt' ? laps : 1,
      distanceM,
      elapsedSec: Number(elapsedSec.toFixed(2)),
      speedMs,
    });
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  return (
    <div className="inst-stack">
      <div className="segmented-tabs">
        <button
          type="button"
          className={`seg-btn ${mode === '6mwt' ? 'active' : ''}`}
          onClick={() => reset('6mwt')}
        >
          6-Minute Walk
        </button>
        <button
          type="button"
          className={`seg-btn ${mode === '10mwt' ? 'active' : ''}`}
          onClick={() => reset('10mwt')}
        >
          10-Metre Walk
        </button>
      </div>

      <div className="control-card">
        <div className="control-row">
          <label className="field-label flex-1">
            <span>Course length (m)</span>
            <input
              type="number"
              inputMode="decimal"
              value={courseLengthM}
              onChange={(e) => setCourseLengthM(e.target.value)}
            />
          </label>
          {mode === '6mwt' && (
            <label className="field-label flex-1">
              <span>Final partial (m)</span>
              <input
                type="number"
                inputMode="decimal"
                value={partialM}
                onChange={(e) => setPartialM(e.target.value)}
              />
            </label>
          )}
        </div>
      </div>

      <div className="readout-card">
        <div className="readout-sub-row">
          <span>
            {mode === '6mwt'
              ? `Remaining: ${formatMinutesSeconds(Math.max(0, 360 - elapsedSec))}`
              : `Distance: ${distanceM} m`}
          </span>
          <span>Speed: {speedMs !== null ? `${speedMs.toFixed(2)} m/s` : '--'}</span>
        </div>
        <div className="readout-main">
          {mode === '6mwt' ? `${distanceM} m` : `${formatSeconds(elapsedSec, 2)} s`}
        </div>
        {mode === '6mwt' && (
          <div className="hint-strip">Laps completed: {laps}</div>
        )}
      </div>

      {mode === '6mwt' && (
        <button
          type="button"
          className="btn-primary-lg"
          onClick={() => setLaps((l) => l + 1)}
        >
          <Flag size={18} /> +1 Lap ({parsedCourse} m)
        </button>
      )}

      <div className="action-grid-2">
        <button
          type="button"
          className="btn-primary-lg"
          onClick={() => setRunning((r) => !r)}
        >
          {running ? <Pause size={18} /> : <Play size={18} />}
          {running ? 'Stop' : 'Start'}
        </button>
        <button type="button" className="btn-ghost-lg" onClick={() => reset()}>
          <RotateCcw size={18} /> Reset
        </button>
      </div>

      <button
        type="button"
        className="btn-primary-lg"
        disabled={elapsedSec === 0 && laps === 0}
        onClick={handleSave}
      >
        <Save size={18} /> {savedMsg ?? 'Save Walk Test'}
      </button>
    </div>
  );
}
