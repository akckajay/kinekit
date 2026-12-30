import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Compass,
  Footprints,
  Gauge,
  Grid3x3,
  History,
  Moon,
  Ruler,
  Scale,
  Sun,
  Timer,
  Wind,
  Zap,
} from 'lucide-react';
import { INSTRUMENTS, getInstrumentById } from './instruments/registry';
import type { InstrumentId, ThemeMode } from './shared/types';
import { loadTheme, saveTheme } from './shared/storage';
import { InstrumentShell } from './shared/components/InstrumentShell';
import { HistoryPanel } from './shared/components/HistoryPanel';
import { ReferencePanel } from './shared/components/ReferencePanel';

const ICONS: Record<InstrumentId, typeof Ruler> = {
  goniometer: Ruler,
  inclinometer: Compass,
  posture: Grid3x3,
  gait: Footprints,
  'sit-to-stand': Activity,
  balance: Scale,
  'walk-test': Gauge,
  reaction: Zap,
  metronome: Timer,
  'breath-counter': Wind,
};

type HomeTab = 'tools' | 'history' | 'references';

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [activeId, setActiveId] = useState<InstrumentId | null>(null);
  const [homeTab, setHomeTab] = useState<HomeTab>('tools');
  const [historyRefreshToken, setHistoryRefreshToken] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  const activeInstrument = activeId ? getInstrumentById(activeId) : undefined;

  if (activeInstrument) {
    const ActiveComponent = activeInstrument.Component;
    return (
      <div className="app-frame">
        <InstrumentShell
          instrument={activeInstrument}
          onBack={() => setActiveId(null)}
          historyRefreshToken={historyRefreshToken}
        >
          <ActiveComponent
            onSaved={() => setHistoryRefreshToken((n) => n + 1)}
          />
        </InstrumentShell>
      </div>
    );
  }

  return (
    <div className="app-frame">
      <header className="home-header">
        <div>
          <h1 className="brand-title">KineKit</h1>
          <p className="brand-sub">Physiotherapy Practice Toolkit</p>
        </div>
        <button
          type="button"
          className="btn-icon"
          onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          title="Toggle theme"
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </header>

      <div className="disclaimer-strip">
        <AlertTriangle size={14} />
        <span>For learning practice, not for clinical decisions. On-device only.</span>
      </div>

      <main className="home-main">
        {homeTab === 'tools' && (
          <div className="instrument-grid" role="list">
            {INSTRUMENTS.map((inst) => {
              const Icon = ICONS[inst.id];
              return (
                <button
                  key={inst.id}
                  type="button"
                  role="listitem"
                  className="instrument-card"
                  onClick={() => setActiveId(inst.id)}
                >
                  <div className="card-top-row">
                    <span className="card-icon-wrap">
                      <Icon size={22} />
                    </span>
                    <span
                      className={`status-dot ${inst.ready ? 'status-ready' : 'status-soon'}`}
                    >
                      {inst.ready ? 'Ready' : 'Soon'}
                    </span>
                  </div>
                  <div className="card-title">{inst.shortName}</div>
                  <div className="card-desc">{inst.description}</div>
                </button>
              );
            })}
          </div>
        )}

        {homeTab === 'history' && <HistoryPanel refreshToken={historyRefreshToken} />}
        {homeTab === 'references' && <ReferencePanel />}
      </main>

      <nav className="bottom-nav" aria-label="Main navigation">
        <button
          type="button"
          className={`nav-btn ${homeTab === 'tools' ? 'active' : ''}`}
          onClick={() => setHomeTab('tools')}
        >
          <Grid3x3 size={20} />
          <span>Tools</span>
        </button>
        <button
          type="button"
          className={`nav-btn ${homeTab === 'references' ? 'active' : ''}`}
          onClick={() => setHomeTab('references')}
        >
          <BookOpen size={20} />
          <span>Norms</span>
        </button>
        <button
          type="button"
          className={`nav-btn ${homeTab === 'history' ? 'active' : ''}`}
          onClick={() => setHomeTab('history')}
        >
          <History size={20} />
          <span>History</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
