# KineKit

A mobile-first, installable PWA toolkit of **10 physiotherapy practice instruments** for students.

> **For learning practice, not for clinical decisions.** All camera, video, and motion sensor data stay on your device. No backend, no login, and no patient names.

## Instruments
1. **Goniometer** — Single-plane ROM (shoulder, elbow, hip, knee, ankle) from neutral; live MediaPipe Pose mode, manual 3-point photo mode, min/max/capture, and estimate-then-reveal quiz.
2. **Inclinometer** — Phone tilt in degrees (edge-on or flat), Set Zero, Hold, and two-position difference.
3. **Posture Grid** — Front & side photo upload/capture, toggleable grid & draggable plumb line, draggable landmarks, head/shoulder/pelvic tilt & CVA.
4. **Gait Analyser** — Side-view video upload, frame stepping, heel-strike taps, cadence, step & stride time, and per-frame Pose joint angles.
5. **Sit-to-Stand** — 30-second chair stand & 5-rep time with camera pose counting and manual `+1`/`-1` correction.
6. **Balance** — Single-leg stance timer and relative sway index from motion sensors (eyes open/closed).
7. **Walk Test** — 6-Minute Walk Test & 10-Metre Walk Test with editable course length, lap counter, distance, and speed.
8. **Reaction Timer** — Visual & Web Audio stimulus, random delay, multi-trial median, and false-start detection.
9. **Metronome** — Adjustable BPM (30–220) with Web Audio look-ahead scheduling and tap tempo.
10. **Breath Counter** — 30s or 60s breath tap counter with live breaths/min.

## Safety & Reference Values
- Normal/reference values for every test live in `src/data/referenceValues.json` with a `source` field and `"unverified"` status until checked.
- Balance, Walk Test, and Sit-to-Stand require confirming someone is standing by before starting.
- Low-confidence pose landmarks or missing sensors show a clear warning and `--` instead of a made-up reading.

## Development & Deployment

```bash
npm install
npm test
npm run build
```

Configured with `base: '/kinekit/'` in `vite.config.ts` and `.github/workflows/deploy.yml` for GitHub Pages (`https://<username>.github.io/kinekit/`).
