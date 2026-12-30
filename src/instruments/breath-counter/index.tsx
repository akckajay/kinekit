import { ComingSoonInstrument } from '../../shared/components/ComingSoonInstrument';

export default function BreathCounterInstrument() {
  return (
    <ComingSoonInstrument
      instrumentId="breath-counter"
      stageNumber={8}
      summary="Tap each breath for 30 or 60 seconds to calculate breaths per minute."
    />
  );
}
