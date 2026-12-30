import { ComingSoonInstrument } from '../../shared/components/ComingSoonInstrument';

export default function InclinometerInstrument() {
  return (
    <ComingSoonInstrument
      instrumentId="inclinometer"
      stageNumber={3}
      summary="Phone tilt in degrees using motion sensors, Set Zero, Hold, and two-position difference."
    />
  );
}
