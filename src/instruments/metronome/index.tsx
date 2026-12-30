import { useEffect, useRef, useState } from 'react';
import { Minus, Pause, Play, Plus, Save } from 'lucide-react';
import { ensureAudioUnlocked, playTone } from '../../shared/audio';
import { saveRecord } from '../../shared/storage';
import { beatIntervalSec, bpmFromTapIntervals, clampBpm } from './math';

interface Props {
  onSaved?: () => void;
}

const PRESETS = [60, 80, 100, 110, 120];

export default function MetronomeInstrument({ onSaved }: Props) {
  const [bpm, setBpm] = useState(100);
  const [playing, setPlaying] = useState(false);
  const [beatIndex, setBeatIndex] = useState(0);
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const nextNoteTimeRef = useRef(0);
  const currentBeatRef = useRef(0);
  const tapTimesRef = useRef<number[]>([]);
  const bpmRef = useRef(bpm);
  const beatsPerBarRef = useRef(beatsPerBar);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  useEffect(() => {
    beatsPerBarRef.current = beatsPerBar;
  }, [beatsPerBar]);

  // Web Audio look-ahead scheduler (25ms lookahead interval, 100ms schedule window)
  useEffect(() => {
    if (!playing) return;
    let cancelled = false;
    let timerId: number | undefined;

    const startScheduler = async () => {
      const ctx = await ensureAudioUnlocked();
      if (!ctx || cancelled) return;

      nextNoteTimeRef.current = ctx.currentTime + 0.05;
      currentBeatRef.current = 0;

      timerId = window.setInterval(() => {
        const scheduleAhead = 0.12;
        while (nextNoteTimeRef.current < ctx.currentTime + scheduleAhead) {
          const isAccent =
            beatsPerBarRef.current > 1 && currentBeatRef.current % beatsPerBarRef.current === 0;
          playTone(isAccent ? 1046 : 784, 0.045, isAccent ? 0.5 : 0.3, nextNoteTimeRef.current);

          const beatToShow = currentBeatRef.current % beatsPerBarRef.current;
          const delayMs = Math.max(0, (nextNoteTimeRef.current - ctx.currentTime) * 1000);
          window.setTimeout(() => {
            if (!cancelled) setBeatIndex(beatToShow);
          }, delayMs);

          nextNoteTimeRef.current += beatIntervalSec(bpmRef.current);
          currentBeatRef.current += 1;
        }
      }, 25);
    };

    void startScheduler();

    return () => {
      cancelled = true;
      if (timerId) window.clearInterval(timerId);
    };
  }, [playing]);

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    const updated = [...recent, now];
    tapTimesRef.current = updated;
    const detected = bpmFromTapIntervals(updated);
    if (detected !== null) setBpm(detected);
  };

  const handleSave = () => {
    saveRecord('metronome', `Metronome: ${bpm} bpm`, {
      bpm,
      beatsPerBar,
    });
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  return (
    <div className="inst-stack">
      <div className="readout-card">
        <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '0.25rem' }}>
          {Array.from({ length: beatsPerBar }).map((_, idx) => (
            <span
              key={idx}
              className={`pulse-dot ${playing && beatIndex === idx ? 'lit' : ''}`}
            />
          ))}
        </div>
        <div className="readout-main">{bpm} BPM</div>
        <div className="readout-sub-row">
          <span>Interval: {(beatIntervalSec(bpm) * 1000).toFixed(0)} ms</span>
          <span>Accent: {beatsPerBar === 1 ? 'Off' : `1/${beatsPerBar}`}</span>
        </div>
      </div>

      <div className="control-card">
        <input
          type="range"
          min={30}
          max={220}
          value={bpm}
          onChange={(e) => setBpm(clampBpm(Number(e.target.value)))}
          aria-label="Beats per minute"
        />
        <div className="action-grid-2">
          <button
            type="button"
            className="btn-ghost-lg"
            onClick={() => setBpm((b) => clampBpm(b - 1))}
          >
            <Minus size={18} /> 1 BPM
          </button>
          <button
            type="button"
            className="btn-ghost-lg"
            onClick={() => setBpm((b) => clampBpm(b + 1))}
          >
            <Plus size={18} /> 1 BPM
          </button>
        </div>

        <div className="action-row-compact">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              className={`pill-btn ${bpm === p ? 'active' : ''}`}
              onClick={() => setBpm(p)}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            className="btn-ghost-sm"
            onClick={() => setBeatsPerBar((b) => (b === 4 ? 2 : b === 2 ? 1 : 4))}
          >
            Bar: {beatsPerBar}
          </button>
        </div>
      </div>

      <div className="action-grid-2">
        <button
          type="button"
          className="btn-primary-lg"
          onClick={() => setPlaying((p) => !p)}
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
          {playing ? 'Stop' : 'Start'}
        </button>
        <button type="button" className="btn-ghost-lg" onClick={handleTapTempo}>
          Tap Tempo
        </button>
      </div>

      <button type="button" className="btn-primary-lg" onClick={handleSave}>
        <Save size={18} /> {savedMsg ?? 'Save Cadence'}
      </button>
    </div>
  );
}
