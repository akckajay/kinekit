import { useState } from 'react';
import { Download, History, Trash2 } from 'lucide-react';
import type { HistoryRecord, InstrumentId } from '../types';
import { clearHistory, deleteRecord, loadHistory } from '../storage';
import { downloadCsv, recordsToCsv } from '../csv';

interface HistoryPanelProps {
  instrumentId?: InstrumentId;
  refreshToken?: number;
}

export function HistoryPanel({ instrumentId, refreshToken = 0 }: HistoryPanelProps) {
  const [records, setRecords] = useState<HistoryRecord[]>(() =>
    loadHistory(instrumentId)
  );
  const [lastToken, setLastToken] = useState(refreshToken);

  if (refreshToken !== lastToken) {
    setLastToken(refreshToken);
    setRecords(loadHistory(instrumentId));
  }

  const handleExport = () => {
    const csv = recordsToCsv(records);
    const prefix = instrumentId ?? 'kinekit-all';
    const date = new Date().toISOString().slice(0, 10);
    downloadCsv(`${prefix}-${date}.csv`, csv);
  };

  const handleDelete = (id: string) => {
    deleteRecord(id);
    setRecords(loadHistory(instrumentId));
  };

  const handleClear = () => {
    clearHistory(instrumentId);
    setRecords([]);
  };

  return (
    <div className="panel-section">
      <div className="panel-header-row">
        <div className="panel-title">
          <History size={18} />
          <span>Local History ({records.length})</span>
        </div>
        <div className="panel-actions">
          <button
            type="button"
            className="btn-primary-sm"
            onClick={handleExport}
            disabled={records.length === 0}
          >
            <Download size={14} />
            <span>CSV</span>
          </button>
          {records.length > 0 && (
            <button type="button" className="btn-ghost-sm" onClick={handleClear}>
              <Trash2 size={14} />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <p className="muted-note">
        Stored only on this device. Never enter or store patient names.
      </p>

      {records.length === 0 ? (
        <div className="empty-box">No saved practice measurements yet.</div>
      ) : (
        <div className="history-list">
          {records.map((rec) => (
            <div key={rec.id} className="history-card">
              <div className="history-top">
                <strong>{rec.summary}</strong>
                <button
                  type="button"
                  className="btn-icon-sm"
                  onClick={() => handleDelete(rec.id)}
                  aria-label="Delete record"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="history-meta">
                {!instrumentId && <span className="pill-tag">{rec.instrumentId}</span>}
                <span>{new Date(rec.timestamp).toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
