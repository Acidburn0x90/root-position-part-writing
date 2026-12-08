# Repository Guidelines

## Architecture
- Zero-build static ES modules (`"type": "module"` in `package.json`).
- `js/theory.js`: Exact diatonic/chromatic pitch representation (`{ letter, accidental, octave }`), interval engine, 8 keys, and root-motion classification. **Never** use MIDI-only pitch math, as enharmonic spellings (e.g., `A2` vs `m3`) and grand-staff vertical coordinates depend on diatonic letter + octave.
- `js/validator.js`: *Tonal Harmony* 9th Ed. Ch. 5–6 single-chord and two-chord progression validator + deterministic textbook auto-solver (`solveProgression`).
- `js/staff.js`: Engraved SVG grand staff renderer with interactive SATB editing, directional arrows, common-tone ties, error brackets, and optional mini piano strip.
- `js/audio.js`: Pure Web Audio API chorale/electric-piano synthesizer.
- `js/lessons.js`, `js/sandbox.js`, `js/drills.js`, `js/reference.js`, `js/app.js`: Four interactive views and hash router.

## Verification
```bash
for f in js/*.js tests/*.test.js; do node --check "$f" || exit 1; done
npm test
```
