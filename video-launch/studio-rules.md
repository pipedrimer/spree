# SPREE Motion Studio Rules

1. **Motion Personality:** Kinetic-Sharp. Confident, crisp, zero bounce, zero floaty drift.
2. **Beat Grid:** 120 BPM (1 beat = 0.50s, 1 bar = 2.00s). Every major scene cut, tap, and lockup lands directly on a beat or half-beat.
3. **Palette:**
   - Primary Dark Ground: `#09090B` (Obsidian)
   - Surface Dark: `#131317`
   - Primary Accent: `#B8FF57` (Electric Lime, restrained to primary CTA, focal anchors, and SPREE brand marks)
   - Mid-Video Contrast Stage: `#F4F6F9` (Crisp Studio White) with `#09090B` ink (contrast ratio > 18:1)
   - Secondary Ink: `#A1A1AA` on dark, `#52525B` on light (all WCAG AA compliant)
4. **Typography:** `Unbounded` (Display / Brand / Kinetic Verbs) and `Onest` (Body / UI Callouts / Metrics), tabular numerals on all currency values.
5. **Easing Curves:**
   - Entrances: `easeOutExpo` / `cubic-bezier(0.16, 1, 0.3, 1)` (fast arrival, crisp settle)
   - Exits: `easeInCubic` / `cubic-bezier(0.7, 0, 0.84, 0)` (clean acceleration off screen)
   - Camera / 3D Shifts: `easeInOutQuart`
   - Never use linear easing for spatial arrivals or UI state transitions.
6. **Three Motion Layers:**
   - Hero (1 focal subject moving per beat)
   - Support (secondary captions/callouts offset by 80-150ms)
   - Texture (subtle architectural grid or low-contrast kinetic matrix, < 10% opacity)
7. **Hold Discipline:** Every readable title or real-UI proof frame holds cleanly for at least 0.45s so viewers absorb information effortlessly.
8. **Avoid List:** No purple/blue gradients, no glowing neon blobs, no generic emoji icons, no em dashes, no unverified metrics, no cluttered overlays hiding the real SPREE UI.
9. **Audio Balance:** Minimalist 120 BPM electronic pulse kept under the transient ceiling so tactile UI clicks, whooshes, deposit chimes, and the 1-tap Pay impact read cleanly on laptop and phone speakers.
10. **Editable Source:** All scene boundaries, copy, colors, and audio cues live in `config.js` and `audio.py`.
