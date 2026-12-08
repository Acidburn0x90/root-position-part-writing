# Root-Position Part Writing (*Tonal Harmony*, 9th Ed.)

An interactive Music Theory I web app for learning four-part (SATB) root-position part writing based on Kostka, Payne, and Almén — *Tonal Harmony*, 9th Edition (Chapters 5–6), styled after **musictheory.net**.

**Live Site:** https://acidburn0x90.github.io/root-position-part-writing/

## Run Locally

No build step or runtime dependencies required:

```bash
python3 -m http.server 8000
# Open http://localhost:8000
```

## Run Tests

```bash
npm test
```

## Features

- **Guided Lessons:** Five step-by-step interactive lessons covering SATB foundations, the Zero-Sum Triad Overlap intuition, and all four bass-movement intervals (Repeated Root, 4th/5th Methods 1–3, 3rd/6th, and 2nd/7th including the Deceptive `V → vi` / `V → VI` exception) with directional `↑`/`↓`/`→` voice-motion controls.
- **Interactive SATB Sandbox:** Click or use arrow keys on an engraved SVG grand staff to voice 2-chord or 4-chord progressions across 8 major and minor keys (`C, G, F, D, B♭` major; `a, e, d` minor) with real-time *Tonal Harmony* rule checking and textbook auto-solutions.
- **Practice Drills:** Three modes (*Identify the Rule*, *Spot & Fix the Error*, *Part-Write It*) with streak tracking, category mastery, and directional hints.
- **Cheat Sheet & Decision Tree:** Interactive bass-interval lookup, directional summary table, top exam traps, vocal range chart, and clean print layout (`Ctrl+P`).
