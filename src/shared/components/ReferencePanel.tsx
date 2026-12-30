import { useState } from 'react';
import { BookOpen, CheckCircle2, Edit3, RotateCcw } from 'lucide-react';
import type { InstrumentId, ReferenceValueEntry } from '../types';
import {
  loadReferenceValues,
  resetReferenceValues,
  saveReferenceValues,
} from '../storage';

interface ReferencePanelProps {
  instrumentId?: InstrumentId;
}

export function ReferencePanel({ instrumentId }: ReferencePanelProps) {
  const [allEntries, setAllEntries] = useState<ReferenceValueEntry[]>(() =>
    loadReferenceValues()
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftRange, setDraftRange] = useState('');
  const [draftSource, setDraftSource] = useState('');

  const visible = instrumentId
    ? allEntries.filter((e) => e.instrumentId === instrumentId)
    : allEntries;

  const startEdit = (entry: ReferenceValueEntry) => {
    setEditingId(entry.id);
    setDraftRange(entry.normalRange);
    setDraftSource(entry.source);
  };

  const saveEdit = (id: string) => {
    const updated = allEntries.map((e) =>
      e.id === id
        ? { ...e, normalRange: draftRange.trim() || e.normalRange, source: draftSource.trim() || e.source }
        : e
    );
    setAllEntries(updated);
    saveReferenceValues(updated);
    setEditingId(null);
  };

  const toggleVerified = (id: string) => {
    const updated: ReferenceValueEntry[] = allEntries.map((e) =>
      e.id === id
        ? { ...e, status: e.status === 'verified' ? 'unverified' : 'verified' }
        : e
    );
    setAllEntries(updated);
    saveReferenceValues(updated);
  };

  const handleReset = () => {
    const fresh = resetReferenceValues();
    setAllEntries(fresh);
    setEditingId(null);
  };

  return (
    <div className="panel-section">
      <div className="panel-header-row">
        <div className="panel-title">
          <BookOpen size={18} />
          <span>Normal / Reference Values</span>
        </div>
        <button type="button" className="btn-ghost-sm" onClick={handleReset}>
          <RotateCcw size={14} />
          <span>Reset</span>
        </button>
      </div>
      <p className="muted-note">
        Editable local reference values. Marked <strong>unverified</strong> until you check them against your course textbook.
      </p>

      <div className="ref-list">
        {visible.map((entry) => (
          <div key={entry.id} className="ref-card">
            <div className="ref-card-top">
              <strong>{entry.label}</strong>
              <button
                type="button"
                className={`badge ${entry.status === 'verified' ? 'badge-ok' : 'badge-warn'}`}
                onClick={() => toggleVerified(entry.id)}
                title="Tap to toggle verified status"
              >
                {entry.status === 'verified' ? (
                  <>
                    <CheckCircle2 size={12} />
                    <span>Verified</span>
                  </>
                ) : (
                  <span>Unverified</span>
                )}
              </button>
            </div>

            {editingId === entry.id ? (
              <div className="ref-edit-form">
                <label className="field-label">
                  <span>Normal range ({entry.unit})</span>
                  <input
                    type="text"
                    value={draftRange}
                    onChange={(e) => setDraftRange(e.target.value)}
                  />
                </label>
                <label className="field-label">
                  <span>Source</span>
                  <input
                    type="text"
                    value={draftSource}
                    onChange={(e) => setDraftSource(e.target.value)}
                  />
                </label>
                <div className="ref-edit-actions">
                  <button type="button" className="btn-primary-sm" onClick={() => saveEdit(entry.id)}>
                    Save
                  </button>
                  <button type="button" className="btn-ghost-sm" onClick={() => setEditingId(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="ref-value-line">
                  <span className="mono-value">
                    {entry.normalRange} {entry.unit}
                  </span>
                  <button
                    type="button"
                    className="btn-icon-sm"
                    onClick={() => startEdit(entry)}
                    aria-label={`Edit ${entry.label}`}
                  >
                    <Edit3 size={14} />
                  </button>
                </div>
                <div className="ref-meta">
                  <span>Source: {entry.source}</span>
                  {entry.population && <span> • {entry.population}</span>}
                </div>
                {entry.notes && <p className="ref-notes">{entry.notes}</p>}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
