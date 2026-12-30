import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  History,
  Info,
  ShieldAlert,
} from 'lucide-react';
import type { InstrumentMeta } from '../types';
import { ReferencePanel } from './ReferencePanel';
import { HistoryPanel } from './HistoryPanel';

interface InstrumentShellProps {
  instrument: InstrumentMeta;
  onBack: () => void;
  historyRefreshToken?: number;
  children: ReactNode;
}

type DrawerTab = 'none' | 'limits' | 'refs' | 'history';

export function InstrumentShell({
  instrument,
  onBack,
  historyRefreshToken = 0,
  children,
}: InstrumentShellProps) {
  const [drawer, setDrawer] = useState<DrawerTab>('none');
  const [safetyConfirmed, setSafetyConfirmed] = useState(
    !instrument.requiresStandbySafety
  );

  const toggleDrawer = (tab: DrawerTab) => {
    setDrawer((prev) => (prev === tab ? 'none' : tab));
  };

  return (
    <div className="instrument-page">
      <header className="inst-header">
        <button
          type="button"
          className="btn-icon"
          onClick={onBack}
          aria-label="Back to instruments"
        >
          <ArrowLeft size={22} />
        </button>
        <div className="inst-header-title">
          <h1>{instrument.name}</h1>
          <span className="inst-subtitle">{instrument.category}</span>
        </div>
        <div className="inst-header-actions">
          <button
            type="button"
            className={`btn-icon ${drawer === 'refs' ? 'active' : ''}`}
            onClick={() => toggleDrawer('refs')}
            aria-label="Normal reference values"
            title="Normal values"
          >
            <BookOpen size={20} />
          </button>
          <button
            type="button"
            className={`btn-icon ${drawer === 'history' ? 'active' : ''}`}
            onClick={() => toggleDrawer('history')}
            aria-label="Saved history and CSV"
            title="History & CSV"
          >
            <History size={20} />
          </button>
          <button
            type="button"
            className={`btn-icon ${drawer === 'limits' ? 'active' : ''}`}
            onClick={() => toggleDrawer('limits')}
            aria-label="Instrument limits"
            title="Limits & safety"
          >
            <Info size={20} />
          </button>
        </div>
      </header>

      <div className="disclaimer-strip">
        <AlertTriangle size={14} />
        <span>For learning practice, not for clinical decisions.</span>
      </div>

      {drawer === 'limits' && (
        <div className="drawer-card">
          <h3>Instrument Limits &amp; Notes</h3>
          <ul className="limits-list">
            {instrument.limits.map((lim) => (
              <li key={lim}>{lim}</li>
            ))}
          </ul>
        </div>
      )}

      {drawer === 'refs' && (
        <div className="drawer-card">
          <ReferencePanel instrumentId={instrument.id} />
        </div>
      )}

      {drawer === 'history' && (
        <div className="drawer-card">
          <HistoryPanel
            instrumentId={instrument.id}
            refreshToken={historyRefreshToken}
          />
        </div>
      )}

      {!safetyConfirmed ? (
        <div className="safety-gate-card">
          <ShieldAlert size={36} className="safety-icon" />
          <h2>Standby Safety Check</h2>
          <p>
            Before starting <strong>{instrument.name}</strong>, make sure
            someone is standing by to assist and prevent falls, and clear the
            floor area of obstacles.
          </p>
          <button
            type="button"
            className="btn-primary-lg"
            onClick={() => setSafetyConfirmed(true)}
          >
            Someone is standing by — Continue
          </button>
        </div>
      ) : (
        <main className="inst-main">{children}</main>
      )}
    </div>
  );
}
