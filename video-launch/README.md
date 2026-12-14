# SPREE 30-Second Launch Motion Video

A deterministic 1920x1080, 30fps, 30.00-second motion design launch film for **SPREE** featuring real captures from `Screen Recording 2026-12-08 094645.mp4` and a custom beat-synced 120 BPM electronic pulse + UI sound effects track.

## Output Files
- Master MP4: `renders/SPREE-Launch-30s.mp4` (also copied to `../SPREE-Launch-30s.mp4`)
- Master Audio: `renders/track.wav` (48 kHz 16-bit stereo WAV)
- Visual Rules & Brief: `studio-rules.md`, `brief.md`

## How to Re-Render
Requires Python 3 (`numpy`, `scipy`), Node.js 22+, Google Chrome, and `ffmpeg-static`.

1. Regenerate audio & SFX (if changing beats or cues):
   ```powershell
   python audio.py
   ```
2. Fast 11-frame visual check across all 6 scenes:
   ```powershell
   node render.cjs --preview
   ```
3. Render full 900-frame 1080p MP4 with muxed audio:
   ```powershell
   node render.cjs
   ```

## What Can Be Edited
- **Copy, colors, scene boundaries, and assets:** `config.js` and `scene.html`
- **Tempo, synth energy, and SFX timing cues:** `audio.py`
- **Do not change** the `30.0` total duration in `scene.html`, `audio.py`, and `render.cjs` independently; keep all three aligned so audio hits stay frame-locked.
