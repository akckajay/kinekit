import { Hammer } from 'lucide-react';
import type { InstrumentId } from '../types';
import { ReferencePanel } from './ReferencePanel';

interface ComingSoonProps {
  instrumentId: InstrumentId;
  stageNumber: number;
  summary: string;
}

export function ComingSoonInstrument({
  instrumentId,
  stageNumber,
  summary,
}: ComingSoonProps) {
  return (
    <div className="coming-soon-wrap">
      <div className="coming-soon-card">
        <Hammer size={28} />
        <h2>Scheduled for Stage {stageNumber}</h2>
        <p>{summary}</p>
      </div>
      <ReferencePanel instrumentId={instrumentId} />
    </div>
  );
}
