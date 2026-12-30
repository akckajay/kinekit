import { useEffect, useState } from 'react';
import { AlertTriangle, Compass, Lock, RotateCcw, Save, Unlock } from 'lucide-react';
import {
  isMotionSupported,
  requestMotionPermission,
  type MotionPermissionState,
} from '../../shared/motion';
import { saveRecord } from '../../shared/storage';
import {
  computeRelativeTilt,
  computeTwoPositionDiff,
  extractOrientationTilt,
  type InclinometerAxis,
} from './math';

interface Props {
  onSaved?: () => void;
}

export default function InclinometerInstrument({ onSaved }: Props) {
  const [axis, setAxis] = useState<InclinometerAxis>('edge');
  const [perm, setPerm] = useState<MotionPermissionState>(() =>
    isMotionSupported() ? 'prompt' : 'unsupported'
  );
  const [rawTilt, setRawTilt] = useState<number | null>(null);
  const [zeroOffset, setZeroOffset] = useState(0);
  const [heldValue, setHeldValue] = useState<number | null>(null);
  const [posA, setPosA] = useState<number | null>(null);
  const [posB, setPosB] = useState<number | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const enableSensors = async () => {
    const res = await requestMotionPermission();
    setPerm(res);
  };

  useEffect(() => {
    if (perm !== 'granted') return;
    let received = false;

    const handler = (e: DeviceOrientationEvent) => {
      const val = extractOrientationTilt(e.beta, e.gamma, axis);
      if (val !== null) {
        received = true;
        setRawTilt(val);
      }
    };

    window.addEventListener('deviceorientation', handler);

    const timeout = window.setTimeout(() => {
      if (!received) {
        setRawTilt(null);
      }
    }, 1500);

    return () => {
      window.removeEventListener('deviceorientation', handler);
      window.clearTimeout(timeout);
    };
  }, [perm, axis]);

  const liveRelative =
    rawTilt !== null ? computeRelativeTilt(rawTilt, zeroOffset) : null;
  const displayed = heldValue !== null ? heldValue : liveRelative;
  const twoPosDiff =
    posA !== null && posB !== null ? computeTwoPositionDiff(posA, posB) : null;

  const handleSetZero = () => {
    if (rawTilt === null) return;
    setZeroOffset(rawTilt);
    setHeldValue(null);
  };

  const toggleHold = () => {
    if (heldValue !== null) {
      setHeldValue(null);
    } else if (liveRelative !== null) {
      setHeldValue(liveRelative);
    }
  };

  const handleSave = () => {
    if (displayed === null && twoPosDiff === null) return;
    const summary =
      twoPosDiff !== null
        ? `Inclinometer diff: ${twoPosDiff.toFixed(1)}°`
        : `Inclinometer: ${displayed?.toFixed(1)}°`;
    saveRecord('inclinometer', summary, {
      axis,
      angleDeg: displayed,
      posA,
      posB,
      differenceDeg: twoPosDiff,
    });
    setSavedMsg('Saved');
    setTimeout(() => setSavedMsg(null), 2000);
    onSaved?.();
  };

  return (
    <div className="inst-stack">
      <div className="segmented-tabs">
        <button
          type="button"
          className={`seg-btn ${axis === 'edge' ? 'active' : ''}`}
          onClick={() => {
            setAxis('edge');
            setZeroOffset(0);
            setHeldValue(null);
          }}
        >
          Edge-On (Pitch)
        </button>
        <button
          type="button"
          className={`seg-btn ${axis === 'flat' ? 'active' : ''}`}
          onClick={() => {
            setAxis('flat');
            setZeroOffset(0);
            setHeldValue(null);
          }}
        >
          Flat (Roll)
        </button>
      </div>

      {perm === 'unsupported' && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>Motion sensors are unavailable on this device/browser.</span>
        </div>
      )}

      {perm === 'denied' && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>Motion permission was denied. Enable Motion &amp; Orientation Access in settings.</span>
        </div>
      )}

      {perm === 'granted' && rawTilt === null && (
        <div className="warn-banner">
          <AlertTriangle size={16} />
          <span>Waiting for orientation sensor data… (desktop browsers without sensors show --).</span>
        </div>
      )}

      <div className="readout-card">
        <div className="readout-main">
          {displayed !== null ? `${displayed.toFixed(1)}°` : '--'}
        </div>
        <div className="readout-sub-row">
          <span>Zero: {zeroOffset.toFixed(1)}°</span>
          <span>{heldValue !== null ? 'HELD' : 'LIVE'}</span>
        </div>
      </div>

      {perm === 'prompt' && (
        <button type="button" className="btn-primary-lg" onClick={enableSensors}>
          <Compass size={18} /> Enable Motion Sensors
        </button>
      )}

      <div className="action-grid-2">
        <button
          type="button"
          className="btn-primary-lg"
          disabled={rawTilt === null}
          onClick={handleSetZero}
        >
          <RotateCcw size={18} /> Set Zero
        </button>
        <button
          type="button"
          className="btn-ghost-lg"
          disabled={liveRelative === null && heldValue === null}
          onClick={toggleHold}
        >
          {heldValue !== null ? <Unlock size={18} /> : <Lock size={18} />}
          {heldValue !== null ? 'Resume' : 'Hold'}
        </button>
      </div>

      <div className="control-card">
        <strong>Two-Position Difference</strong>
        <div className="action-grid-2">
          <button
            type="button"
            className="btn-ghost-lg"
            disabled={displayed === null}
            onClick={() => setPosA(displayed)}
          >
            Set Pos A ({posA !== null ? `${posA.toFixed(1)}°` : '--'})
          </button>
          <button
            type="button"
            className="btn-ghost-lg"
            disabled={displayed === null}
            onClick={() => setPosB(displayed)}
          >
            Set Pos B ({posB !== null ? `${posB.toFixed(1)}°` : '--'})
          </button>
        </div>
        <div className="readout-sub-row">
          <span>Difference |B − A|:</span>
          <strong className="mono-value">
            {twoPosDiff !== null ? `${twoPosDiff.toFixed(1)}°` : '--'}
          </strong>
        </div>
      </div>

      <button
        type="button"
        className="btn-primary-lg"
        disabled={displayed === null && twoPosDiff === null}
        onClick={handleSave}
      >
        <Save size={18} /> {savedMsg ?? 'Save Reading'}
      </button>
    </div>
  );
}
