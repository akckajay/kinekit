import type { HistoryRecord, InstrumentId, ReferenceValueEntry, ThemeMode } from './types';
import defaultReferenceValues from '../data/referenceValues.json';

const HISTORY_KEY = 'kinekit_history_v1';
const THEME_KEY = 'kinekit_theme_v1';
const REF_VALUES_KEY = 'kinekit_reference_values_v1';

export function loadHistory(instrumentId?: InstrumentId): HistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryRecord[];
    if (!Array.isArray(parsed)) return [];
    const filtered = instrumentId
      ? parsed.filter((r) => r.instrumentId === instrumentId)
      : parsed;
    return filtered.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch {
    return [];
  }
}

export function saveRecord(
  instrumentId: InstrumentId,
  summary: string,
  data: Record<string, string | number | boolean | null>
): HistoryRecord {
  const all = loadHistory();
  const record: HistoryRecord = {
    id:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    instrumentId,
    timestamp: new Date().toISOString(),
    summary,
    data,
  };
  const updated = [record, ...all];
  localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  return record;
}

export function deleteRecord(id: string): void {
  const all = loadHistory();
  const updated = all.filter((r) => r.id !== id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
}

export function clearHistory(instrumentId?: InstrumentId): void {
  if (!instrumentId) {
    localStorage.removeItem(HISTORY_KEY);
    return;
  }
  const all = loadHistory();
  const updated = all.filter((r) => r.instrumentId !== instrumentId);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
}

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function loadReferenceValues(instrumentId?: InstrumentId): ReferenceValueEntry[] {
  let entries: ReferenceValueEntry[] = defaultReferenceValues as ReferenceValueEntry[];
  try {
    const raw = localStorage.getItem(REF_VALUES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ReferenceValueEntry[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        entries = parsed;
      }
    }
  } catch {
    // fallback to bundled JSON
  }
  return instrumentId ? entries.filter((e) => e.instrumentId === instrumentId) : entries;
}

export function saveReferenceValues(entries: ReferenceValueEntry[]): void {
  localStorage.setItem(REF_VALUES_KEY, JSON.stringify(entries));
}

export function resetReferenceValues(): ReferenceValueEntry[] {
  localStorage.removeItem(REF_VALUES_KEY);
  return defaultReferenceValues as ReferenceValueEntry[];
}
