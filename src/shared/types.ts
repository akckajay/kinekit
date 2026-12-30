export type InstrumentId =
  | 'goniometer'
  | 'inclinometer'
  | 'posture'
  | 'gait'
  | 'sit-to-stand'
  | 'balance'
  | 'walk-test'
  | 'reaction'
  | 'metronome'
  | 'breath-counter';

export type InstrumentCategory =
  | 'ROM & Alignment'
  | 'Function & Gait'
  | 'Timing & Pacing';

export interface InstrumentMeta {
  id: InstrumentId;
  name: string;
  shortName: string;
  description: string;
  category: InstrumentCategory;
  requiresCamera?: boolean;
  requiresMotion?: boolean;
  requiresAudio?: boolean;
  requiresStandbySafety?: boolean;
  limits: string[];
  ready: boolean;
}

export interface HistoryRecord {
  id: string;
  instrumentId: InstrumentId;
  timestamp: string;
  summary: string;
  data: Record<string, string | number | boolean | null>;
}

export interface ReferenceValueEntry {
  id: string;
  instrumentId: InstrumentId;
  label: string;
  normalRange: string;
  unit: string;
  population?: string;
  source: string;
  status: 'unverified' | 'verified';
  notes?: string;
}

export type ThemeMode = 'dark' | 'light';
