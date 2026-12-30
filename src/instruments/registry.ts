import type { ComponentType } from 'react';
import type { InstrumentMeta } from '../shared/types';
import GoniometerInstrument from './goniometer';
import InclinometerInstrument from './inclinometer';
import PostureInstrument from './posture';
import GaitInstrument from './gait';
import SitToStandInstrument from './sit-to-stand';
import BalanceInstrument from './balance';
import WalkTestInstrument from './walk-test';
import ReactionInstrument from './reaction';
import MetronomeInstrument from './metronome';
import BreathCounterInstrument from './breath-counter';

export interface InstrumentRegistryEntry extends InstrumentMeta {
  Component: ComponentType<{ onSaved?: () => void }>;
}

export const INSTRUMENTS: InstrumentRegistryEntry[] = [
  {
    id: 'goniometer',
    name: 'Goniometer',
    shortName: 'Goniometer',
    description: 'Single-plane joint ROM (auto pose + 3-point photo + quiz).',
    category: 'ROM & Alignment',
    requiresCamera: true,
    limits: [
      'Measures only single-plane movements visible from one camera angle (no axial rotations).',
      'Clothing, poor lighting, or occluded joints reduce pose accuracy.',
      'Low-confidence landmarks pause the live reading rather than guessing.',
    ],
    ready: false,
    Component: GoniometerInstrument,
  },
  {
    id: 'inclinometer',
    name: 'Inclinometer',
    shortName: 'Inclinometer',
    description: 'Phone tilt in degrees, Set Zero, Hold, and difference.',
    category: 'ROM & Alignment',
    requiresMotion: true,
    limits: [
      'Depends on device accelerometer/gyroscope calibration.',
      'Requires HTTPS and motion permission on iOS Safari.',
      'Hold phone steady against the segment; magnetic interference does not affect gravity-based tilt.',
    ],
    ready: false,
    Component: InclinometerInstrument,
  },
  {
    id: 'posture',
    name: 'Posture Grid',
    shortName: 'Posture Grid',
    description: 'Front & side photos with plumb line, grid, and tilt angles.',
    category: 'ROM & Alignment',
    requiresCamera: true,
    limits: [
      'Camera tilt or perspective distortion affects apparent vertical alignment.',
      '2D photo analysis cannot measure transverse plane rotation.',
    ],
    ready: false,
    Component: PostureInstrument,
  },
  {
    id: 'sit-to-stand',
    name: 'Sit-to-Stand',
    shortName: 'Sit-to-Stand',
    description: '30-sec rep count & 5-rep time with camera + manual correction.',
    category: 'Function & Gait',
    requiresCamera: true,
    requiresStandbySafety: true,
    limits: [
      'Requires side/oblique view showing hip and knee extension.',
      'Use manual +1 / -1 buttons if camera misses or double-counts a rep.',
      'Have someone stand by to prevent falls.',
    ],
    ready: false,
    Component: SitToStandInstrument,
  },
  {
    id: 'reaction',
    name: 'Reaction Timer',
    shortName: 'Reaction',
    description: 'Visual & audio trials, random delay, median, false starts.',
    category: 'Timing & Pacing',
    requiresAudio: true,
    limits: [
      'Touchscreen and browser event loops add ~30–60 ms compared to lab hardware.',
      'Use the same device when comparing across sessions.',
    ],
    ready: false,
    Component: ReactionInstrument,
  },
  {
    id: 'metronome',
    name: 'Metronome',
    shortName: 'Metronome',
    description: 'Adjustable BPM with accurate Web Audio scheduling.',
    category: 'Timing & Pacing',
    requiresAudio: true,
    limits: [
      'Silent mode switch on iPhone may mute Web Audio output.',
      'Bluetooth speakers introduce audio latency.',
    ],
    ready: false,
    Component: MetronomeInstrument,
  },
  {
    id: 'breath-counter',
    name: 'Breath Counter',
    shortName: 'Breaths',
    description: 'Tap each breath for 30s or 60s to calculate breaths/min.',
    category: 'Timing & Pacing',
    limits: [
      '30-second count multiplies by 2; 60-second count is more reliable for irregular breathing.',
      'Manual tap timing depends on observer attention.',
    ],
    ready: false,
    Component: BreathCounterInstrument,
  },
  {
    id: 'balance',
    name: 'Balance',
    shortName: 'Balance',
    description: 'Single-leg stance timer & relative sway, eyes open/closed.',
    category: 'Function & Gait',
    requiresMotion: true,
    requiresStandbySafety: true,
    limits: [
      'Relative sway index depends on where and how firmly the phone is held.',
      'Not comparable to force-plate center-of-pressure measurements.',
      'Have someone stand by, especially with eyes closed.',
    ],
    ready: false,
    Component: BalanceInstrument,
  },
  {
    id: 'walk-test',
    name: 'Walk Test',
    shortName: 'Walk Test',
    description: '6-minute & 10-metre tests with course length, laps, and speed.',
    category: 'Function & Gait',
    requiresStandbySafety: true,
    limits: [
      'Distance accuracy depends on accurate course measurement and timely lap taps.',
      'Clear hallway and have someone stand by.',
    ],
    ready: false,
    Component: WalkTestInstrument,
  },
  {
    id: 'gait',
    name: 'Gait Analyser',
    shortName: 'Gait',
    description: 'Side-view video stepping, heel-strike taps, cadence & ROM.',
    category: 'Function & Gait',
    requiresCamera: true,
    limits: [
      '2D side-view video only; camera panning or oblique angles distort joint angles.',
      'Frame stepping resolution depends on video frame rate (typically 30 fps).',
    ],
    ready: false,
    Component: GaitInstrument,
  },
];

export function getInstrumentById(id: string): InstrumentRegistryEntry | undefined {
  return INSTRUMENTS.find((item) => item.id === id);
}
