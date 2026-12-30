import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Save, Undo2, Wind } from 'lucide-react';
import { saveRecord } from '../../shared/storage';
import { formatSeconds } from '../../shared/timer';
import { computeBreathsPerMinute } from './math';

interface Props {
  onSaved?: () => void;
}

export default function BreathCounterInstrument({ onSaved }: Props) {
  const [durationSec, setDurationSec] = useState<30 | 60>(30);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [breaths, setBreaths] = useState(0);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const startRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    startRef.current = performance.now() - elapsedSec * 1000;
    const id = window.setInterval(() => {
      const next = (performance.now() - startRef.current) / 1000;
      if (next >= durationSec) {
        setElapsedSec(durationSec);
        setRunning(false);
        setFinished(true);
      } else {
        setElapsedSec(next);
      }
    }, 50);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, durationSec]);

  const handleTapBreath = () => {
    if (finished) return;
    if (!running) setRunning(true);
    setBreaths((b) => b + 1);
  };

  const reset = (nextDuration = durationSec) => {
    setRunning(false);
    setFinished(false);
    setElapsedSec(0);
    setBreaths(0);
    setDurationSec(nextDuration);
  };

  const bpm = computeBreathsPerMinute(breaths, durationSec);
  const remaining = Math.max(0, durationSec - elapsedSec);

  const handleSave = () => {
    saveRecord('breath-counter', `Respiratory rate: ${bpm} breaths/min (${durationSec}s)`, {
      durationSec,
      taps: breaths,
      breathsPerMin: bpm,
    });
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  return (
    <div className="inst-stack">
      <div className="segmented-tabs">
        {([30, 60] as const).map((sec) => (
          <button
            key={sec}
            type="button"
            className={`seg-btn ${durationSec === sec ? 'active' : ''}`}
            onClick={() => reset(sec)}
          >
            {sec} Seconds
          </button>
        ))}
      </div>

      <div className="readout-card">
        <div className="readout-sub-row">
          <span>Remaining: {formatSeconds(remaining, 1)} s</span>
          <span>Taps: {breaths}</span>
        </div>
        <div className="readout-main">{bpm} /min</div>
        <div className="hint-strip">
          Normal adult resting range: 12–20 breaths/min (unverified)
        </div>
      </div>

      <button
        type="button"
        className={`big-tap-pad ${running ? 'state-ready' : ''}`}
        onPointerDown={handleTapBreath}
        disabled={finished}
      >
        <Wind size={30} />
        <span>{finished ? 'Count Complete' : running ? 'Tap Each Breath' : 'Tap First Breath to Start'}</span>
      </button>

      <div className="action-grid-2">
        <button
          type="button"
          className="btn-ghost-lg"
          disabled={breaths === 0}
          onClick={() => setBreaths((b) => Math.max(0, b - 1))}
        >
          <Undo2 size={18} /> Undo Tap
        </button>
        <button type="button" className="btn-ghost-lg" onClick={() => reset()}>
          <RotateCcw size={18} /> Reset
        </button>
      </div>

      <button
        type="button"
        className="btn-primary-lg"
        disabled={breaths === 0}
        onClick={handleSave}
      >
        <Save size={18} /> {savedMsg ?? 'Save Rate'}
      </button>
    </div>
  );
}
