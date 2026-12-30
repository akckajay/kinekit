import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { ensureAudioUnlocked, playTone } from '../../shared/audio';
import { saveRecord } from '../../shared/storage';
import { computeMedian, randomDelayMs } from './math';

type StimulusMode = 'visual' | 'audio' | 'both';
type TrialState = 'idle' | 'waiting' | 'ready' | 'false_start' | 'result';

interface Props {
  onSaved?: () => void;
}

const TOTAL_TRIALS = 5;

export default function ReactionInstrument({ onSaved }: Props) {
  const [stimulus, setStimulus] = useState<StimulusMode>('visual');
  const [state, setState] = useState<TrialState>('idle');
  const [trials, setTrials] = useState<number[]>([]);
  const [falseStarts, setFalseStarts] = useState(0);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const timeoutRef = useRef<number | null>(null);
  const goTimeRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const startTrial = async () => {
    if (stimulus !== 'visual') {
      await ensureAudioUnlocked();
    }
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    setState('waiting');
    const delay = randomDelayMs(1500, 4000);
    timeoutRef.current = window.setTimeout(() => {
      goTimeRef.current = performance.now();
      setState('ready');
      if (stimulus === 'audio' || stimulus === 'both') {
        playTone(880, 0.12, 0.45);
      }
    }, delay);
  };

  const handlePadTap = () => {
    if (state === 'idle' || state === 'result' || state === 'false_start') {
      if (trials.length >= TOTAL_TRIALS) return;
      void startTrial();
      return;
    }

    if (state === 'waiting') {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      setFalseStarts((f) => f + 1);
      setState('false_start');
      return;
    }

    if (state === 'ready') {
      const rt = Math.round(performance.now() - goTimeRef.current);
      setLastMs(rt);
      setTrials((prev) => [...prev, rt]);
      setState('result');
    }
  };

  const resetSession = () => {
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    setTrials([]);
    setFalseStarts(0);
    setLastMs(null);
    setState('idle');
  };

  const median = computeMedian(trials);

  const handleSave = () => {
    if (median === null) return;
    saveRecord('reaction', `Reaction (${stimulus}): median ${median} ms`, {
      stimulus,
      trialsCount: trials.length,
      medianMs: median,
      falseStarts,
      trials: trials.join(';'),
    });
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  const padClass =
    state === 'ready'
      ? 'state-ready'
      : state === 'waiting'
        ? 'state-wait'
        : state === 'false_start'
          ? 'state-false'
          : '';

  const padLabel =
    trials.length >= TOTAL_TRIALS
      ? `Done! Median: ${median} ms`
      : state === 'idle'
        ? 'Tap to Start Trial 1'
        : state === 'waiting'
          ? stimulus === 'audio'
            ? 'Wait for Beep…'
            : 'Wait for Green…'
          : state === 'ready'
            ? 'TAP NOW!'
            : state === 'false_start'
              ? 'Too Early! Tap to Retry'
              : `${lastMs} ms — Tap for Next`;

  return (
    <div className="inst-stack">
      <div className="segmented-tabs">
        {(['visual', 'audio', 'both'] as StimulusMode[]).map((m) => (
          <button
            key={m}
            type="button"
            className={`seg-btn ${stimulus === m ? 'active' : ''}`}
            onClick={() => {
              setStimulus(m);
              resetSession();
            }}
          >
            {m === 'visual' ? 'Visual' : m === 'audio' ? 'Sound' : 'Both'}
          </button>
        ))}
      </div>

      <button
        type="button"
        className={`big-tap-pad ${padClass}`}
        onPointerDown={handlePadTap}
      >
        <span>{padLabel}</span>
        <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>
          Trial {Math.min(trials.length + 1, TOTAL_TRIALS)} of {TOTAL_TRIALS} • False starts: {falseStarts}
        </span>
      </button>

      <div className="readout-card">
        <div className="readout-main">{median !== null ? `${median} ms` : '--'}</div>
        <div className="readout-sub-row">
          <span>Median ({trials.length}/{TOTAL_TRIALS})</span>
          <span>
            {trials.length > 0 ? trials.map((t) => `${t}`).join(' · ') : 'No trials yet'}
          </span>
        </div>
      </div>

      <div className="action-grid-2">
        <button type="button" className="btn-ghost-lg" onClick={resetSession}>
          <RotateCcw size={18} /> Reset
        </button>
        <button
          type="button"
          className="btn-primary-lg"
          disabled={median === null}
          onClick={handleSave}
        >
          <Save size={18} /> {savedMsg ?? 'Save Session'}
        </button>
      </div>
    </div>
  );
}
