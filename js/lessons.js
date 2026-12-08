/**
 * Guided Lessons View (musictheory.net-inspired interactive slide decks).
 */

import { playProgression, playVoiceLine } from './audio.js';
import { renderGrandStaff } from './staff.js';
import { getTriadOverlapData, parsePitch } from './theory.js';
import { validateProgression } from './validator.js';

function v(bass, tenor, alto, soprano) {
  return {
    bass: parsePitch(bass),
    tenor: parsePitch(tenor),
    alto: parsePitch(alto),
    soprano: parsePitch(soprano),
  };
}

export const LESSONS = [
  {
    id: 'foundations',
    num: 'Lesson 1',
    title: 'SATB Foundations & Core Intuition',
    meta: 'Ranges · Spacing · Zero-Sum Overlap · Parallels',
    slides: [
      {
        title: 'Four Voices, Ranges, and Close vs. Open Structure',
        formula: 'Soprano C4–G5 · Alto F3–D5 · Tenor C3–G4 · Bass E2–C4',
        body: 'In four-part chorale writing, Soprano and Alto share the treble staff (stems up / down), while Tenor and Bass share the bass staff. Keep adjacent upper voices (S–A and A–T) within an octave. If Soprano to Tenor is less than an octave, the chord is Close; an octave or more is Open.',
        keyId: 'C',
        chords: [
          { numeral: 'I', voicing: v('C3', 'G3', 'C4', 'E4'), structure: 'close' },
          { numeral: 'I', voicing: v('C3', 'E3', 'C4', 'G4'), structure: 'open' },
        ],
        showOverlap: false,
      },
      {
        title: 'The Zero-Sum Triad Overlap Intuition',
        formula: '3rd/6th = 2 common tones · 4th/5th = 1 common tone · 2nd/7th = 0 common tones',
        body: 'Why do Tonal Harmony Chapter 6 rules group bass intervals this way? Every triad skips every other letter of the scale. Depending on how far the root moves, two triads automatically share 3, 2, 1, or 0 notes. Common tones want to stay still; non-common tones move by step!',
        keyId: 'C',
        chords: [
          { numeral: 'I', voicing: v('C3', 'G3', 'C4', 'E4') },
          { numeral: 'IV', voicing: v('F2', 'A3', 'C4', 'F4') },
        ],
        showOverlap: true,
      },
      {
        title: 'Hear Why Parallel 5ths and 8ves Are Forbidden',
        formula: 'Contrary motion keeps 4 voices independent · Parallel 5ths/8ves fuse voices together',
        body: 'When two voices a P5 or P8 apart move in the same direction to another P5 or P8, they lose melodic independence and sound like one thickened line. Toggle between the broken parallel IV → V and the textbook contrary-motion IV → V, then press Play.',
        keyId: 'C',
        togglePair: {
          labelA: 'Broken (Parallel 5ths & 8ves ❌)',
          labelB: 'Textbook (Contrary Motion ✓)',
          chordsA: [
            { numeral: 'IV', voicing: v('F2', 'C4', 'F4', 'A4') },
            { numeral: 'V', voicing: v('G2', 'D4', 'G4', 'B4') },
          ],
          chordsB: [
            { numeral: 'IV', voicing: v('F2', 'C4', 'F4', 'A4') },
            { numeral: 'V', voicing: v('G2', 'B3', 'D4', 'G4') },
          ],
        },
      },
    ],
  },
  {
    id: 'repeated',
    num: 'Lesson 2',
    title: 'Repeated Roots (Same Bass Note)',
    meta: '3 common tones · Static or Revoice',
    slides: [
      {
        title: 'Hold Still or Revoice to Switch Close ↔ Open',
        formula: 'Bass → (or ↑/↓8ve) · Upper voices hold OR arpeggiate to new spacing',
        body: 'When the root repeats, all 3 chord tones are shared. Keeping all upper voices static is always safe, but revoicing (arpeggiating the upper three voices) is the cleanest way to switch between Close and Open position before a difficult chord change.',
        keyId: 'G',
        togglePair: {
          labelA: 'Revoice (Close → Open)',
          labelB: 'Static (All 3 Hold →)',
          chordsA: [
            { numeral: 'I', voicing: v('G2', 'D4', 'G4', 'B4') },
            { numeral: 'I', voicing: v('G2', 'B3', 'G4', 'D5') },
          ],
          chordsB: [
            { numeral: 'I', voicing: v('G2', 'D4', 'G4', 'B4') },
            { numeral: 'I', voicing: v('G3', 'D4', 'G4', 'B4') },
          ],
        },
      },
    ],
  },
  {
    id: 'fourth-fifth',
    num: 'Lesson 3',
    title: 'Roots a 4th or 5th Apart',
    meta: '1 common tone · Methods 1, 2, & 3',
    slides: [
      {
        title: 'Method 1: Hold 1 Common Tone, Step the Other Two',
        formulaUp: 'Bass ↑4th (or ↓5th): Hold 1 common tone (→), other 2 upper voices step UP (↑2nd)',
        formulaDown: 'Bass ↓4th (or ↑5th): Hold 1 common tone (→), other 2 upper voices step DOWN (↓2nd)',
        body: 'Method 1 is the smoothest and most common connection in Music Theory I. Notice the exact opposite directions: when the bass leaps UP a 4th (I → IV), the two moving upper voices step UP a 2nd; when the bass leaps DOWN a 4th (I → V), they step DOWN a 2nd.',
        keyId: 'C',
        flipDirection: {
          labelUp: 'Bass ↑4th (I → IV)',
          labelDown: 'Bass ↓4th (I → V)',
          chordsUp: [
            { numeral: 'I', voicing: v('C3', 'G3', 'C4', 'E4') },
            { numeral: 'IV', voicing: v('F3', 'A3', 'C4', 'F4') },
          ],
          chordsDown: [
            { numeral: 'I', voicing: v('C3', 'G3', 'E4', 'C5') },
            { numeral: 'V', voicing: v('G2', 'G3', 'D4', 'B4') },
          ],
        },
      },
      {
        title: 'Method 2: All 3 Upper Voices in Similar Motion',
        formulaUp: 'Bass ↑4th (or ↓5th): All 3 upper voices move DOWN (↓2nd or ↓3rd)',
        formulaDown: 'Bass ↓4th (or ↑5th): All 3 upper voices move UP (↑2nd or ↑3rd)',
        body: 'In Method 2, you abandon the common tone and move all three upper voices in contrary motion to a 4th-leap bass (i.e., if the bass goes ↑4th, all 3 upper voices go DOWN to the nearest chord tones, leaping no more than a 3rd).',
        keyId: 'F',
        flipDirection: {
          labelUp: 'Bass ↑4th (I → IV): Upper 3 ALL ↓',
          labelDown: 'Bass ↓4th (I → V): Upper 3 ALL ↑',
          chordsUp: [
            { numeral: 'I', voicing: v('F2', 'C4', 'F4', 'A4') },
            { numeral: 'IV', voicing: v('Bb2', 'Bb3', 'D4', 'F4') },
          ],
          chordsDown: [
            { numeral: 'I', voicing: v('F3', 'A3', 'C4', 'F4') },
            { numeral: 'V', voicing: v('C3', 'C4', 'E4', 'G4') },
          ],
        },
      },
      {
        title: 'Method 3 & The Inner-Voice Frustrated Leading Tone',
        formula: 'Method 3: Hold 1 common tone (→), leap 3rd → 3rd to switch Close ↔ Open',
        body: 'Method 3 keeps the common tone while the voice carrying the 3rd leaps to the new 3rd, switching Close ↔ Open. Also in V → I, an inner-voice leading tone (Alto or Tenor) may leap down a 3rd to the 5th ("frustrated leading tone") so the final tonic is complete.',
        keyId: 'C',
        togglePair: {
          labelA: 'Method 3 (Close → Open)',
          labelB: 'V → I Inner Frustrated 7̂ ↓ 5̂',
          chordsA: [
            { numeral: 'I', voicing: v('C3', 'G3', 'C4', 'E4') },
            { numeral: 'IV', voicing: v('F2', 'F3', 'C4', 'A4') },
          ],
          chordsB: [
            { numeral: 'V', voicing: v('G2', 'G3', 'B3', 'D4') },
            { numeral: 'I', voicing: v('C3', 'E3', 'G3', 'C4') },
          ],
        },
      },
    ],
  },
  {
    id: 'third-sixth',
    num: 'Lesson 4',
    title: 'Roots a 3rd or 6th Apart',
    meta: '2 common tones · Minimal motion',
    slides: [
      {
        title: 'Hold Both Common Tones, Step the Single Remaining Voice',
        formulaUp: 'Bass ↑3rd (or ↓6th): Hold 2 common tones (→), remaining 1 voice steps DOWN (↓2nd)',
        formulaDown: 'Bass ↓3rd (or ↑6th): Hold 2 common tones (→), remaining 1 voice steps UP (↑2nd)',
        body: 'Triads a 3rd or 6th apart share TWO common tones. Keep both stationary in the exact same voices. Only one voice needs to move, and it always steps by a 2nd in the opposite direction of a 3rd-leap bass.',
        keyId: 'C',
        flipDirection: {
          labelUp: 'Bass ↑3rd (I → iii): 1 voice ↓2nd',
          labelDown: 'Bass ↓3rd (I → vi): 1 voice ↑2nd',
          chordsUp: [
            { numeral: 'I', voicing: v('C3', 'G3', 'E4', 'C5') },
            { numeral: 'iii', voicing: v('E3', 'G3', 'E4', 'B4') },
          ],
          chordsDown: [
            { numeral: 'I', voicing: v('C3', 'G3', 'C4', 'E4') },
            { numeral: 'vi', voicing: v('A2', 'A3', 'C4', 'E4') },
          ],
        },
      },
    ],
  },
  {
    id: 'second-seventh',
    num: 'Lesson 5',
    title: 'Roots a 2nd/7th Apart & Deceptive V → vi/VI',
    meta: '0 common tones · Contrary motion · Doubled 3rd',
    slides: [
      {
        title: 'Standard 2nd/7th: All 3 Upper Voices Move Contrary to Bass',
        formulaUp: 'Bass ↑2nd (IV → V): ALL 3 upper voices move DOWN (↓2nd or ↓3rd)',
        formulaDown: 'Bass ↓2nd (vi → V): ALL 3 upper voices move UP (↑2nd or ↑3rd)',
        body: 'Chords a 2nd apart share ZERO common tones. Moving any upper voice in the same direction as the bass almost guarantees parallel 5ths or octaves. Therefore, move ALL THREE upper voices in strict contrary motion to the bass.',
        keyId: 'D',
        flipDirection: {
          labelUp: 'Bass ↑2nd (IV → V): Upper 3 ALL ↓',
          labelDown: 'Bass ↓2nd (vi → V): Upper 3 ALL ↑',
          chordsUp: [
            { numeral: 'IV', voicing: v('G2', 'D4', 'G4', 'B4') },
            { numeral: 'V', voicing: v('A2', 'C#4', 'E4', 'A4') },
          ],
          chordsDown: [
            { numeral: 'vi', voicing: v('B2', 'B3', 'D4', 'F#4') },
            { numeral: 'V', voicing: v('A2', 'C#4', 'E4', 'A4') },
          ],
        },
      },
      {
        title: 'The Deceptive Progression (V → vi / V → VI) & Minor A2 Trap',
        formula: '7̂ steps UP (↑m2) to 1̂ · Other 2 upper voices step DOWN (↓2nd & ↓3rd) · Double the 3rd!',
        body: 'In V → vi (major) or V → VI (minor), moving all 3 upper voices down forces the leading tone (7̂) down to 6̂—causing an unresolved leading tone AND a forbidden augmented 2nd (G♯ ↓ F) in minor! Instead, resolve 7̂ UP to 1̂ and move the other two voices down, doubling the 3rd of vi/VI.',
        keyId: 'a',
        togglePair: {
          labelA: 'Minor Trap (G♯ ↓ F Aug 2nd ❌)',
          labelB: 'Textbook Deceptive (Doubled 3rd ✓)',
          chordsA: [
            { numeral: 'V', voicing: v('E3', 'B3', 'E4', 'G#4') },
            { numeral: 'VI', voicing: v('F3', 'A3', 'C4', 'F4') },
          ],
          chordsB: [
            { numeral: 'V', voicing: v('E3', 'B3', 'E4', 'G#4') },
            { numeral: 'VI', voicing: v('F3', 'A3', 'C4', 'A4') },
          ],
        },
      },
    ],
  },
];

export function renderLessonsView(container, appState) {
  let lessonIdx = appState.lessonIdx ?? 0;
  let slideIdx = appState.slideIdx ?? 0;
  let flipState = 'down'; // 'up' or 'down'
  let toggleState = 'B'; // 'A' or 'B'
  let animStep = 2;      // 0: bass only, 1: bass+common, 2: full chord
  let playingIdx = -1;

  function render() {
    appState.lessonIdx = lessonIdx;
    appState.slideIdx = slideIdx;

    const lesson = LESSONS[lessonIdx];
    const slide = lesson.slides[slideIdx];

    let chords = slide.chords;
    let formula = slide.formula;

    if (slide.flipDirection) {
      chords = flipState === 'up' ? slide.flipDirection.chordsUp : slide.flipDirection.chordsDown;
      formula = flipState === 'up' ? slide.formulaUp : slide.formulaDown;
    } else if (slide.togglePair) {
      chords = toggleState === 'A' ? slide.togglePair.chordsA : slide.togglePair.chordsB;
    }

    // Apply step-reveal if user stepped back
    let displayChords = chords;
    let bassOnlyIndices = [];
    if (animStep === 0) {
      bassOnlyIndices = [1];
    } else if (animStep === 1) {
      // Show bass + common tones only on chord 2
      const valFull = validateProgression(slide.keyId, chords[0], chords[1]);
      const partialVoicing = { bass: chords[1].voicing.bass };
      for (const voice of ['tenor', 'alto', 'soprano']) {
        if (valFull.voiceMotions[voice]?.isCommonTone) {
          partialVoicing[voice] = chords[1].voicing[voice];
        }
      }
      displayChords = [chords[0], { ...chords[1], voicing: partialVoicing }];
    }

    const validation = validateProgression(slide.keyId, chords[0], chords[1]);

    container.innerHTML = `
      <div class="lessons-layout">
        <aside class="lesson-sidebar" aria-label="Lesson Modules">
          ${LESSONS.map((l, idx) => `
            <button type="button" class="lesson-nav-item ${idx === lessonIdx ? 'active' : ''}" data-lesson="${idx}">
              <div class="lesson-num">${l.num}</div>
              <div class="lesson-name">${l.title}</div>
              <div class="lesson-meta">${l.meta}</div>
            </button>
          `).join('')}
        </aside>

        <section class="lesson-stage">
          <div class="card">
            <div class="card-title">
              <span>${lesson.num} · ${slide.title}</span>
              <div class="slide-dots">
                ${lesson.slides.map((_, i) => `
                  <button type="button" class="slide-dot ${i === slideIdx ? 'active' : ''}" data-slide="${i}" title="Slide ${i + 1}"></button>
                `).join('')}
              </div>
            </div>

            <div class="direction-banner">
              <div><strong>Motion Rule:</strong> ${formula}</div>
              ${slide.flipDirection ? `
                <div class="pill-group">
                  <button type="button" class="pill-btn ${flipState === 'up' ? 'active' : ''}" data-flip="up">${slide.flipDirection.labelUp}</button>
                  <button type="button" class="pill-btn ${flipState === 'down' ? 'active' : ''}" data-flip="down">${slide.flipDirection.labelDown}</button>
                </div>
              ` : ''}
              ${slide.togglePair ? `
                <div class="pill-group">
                  <button type="button" class="pill-btn ${toggleState === 'A' ? 'active' : ''}" data-toggle="A">${slide.togglePair.labelA}</button>
                  <button type="button" class="pill-btn ${toggleState === 'B' ? 'active' : ''}" data-toggle="B">${slide.togglePair.labelB}</button>
                </div>
              ` : ''}
            </div>

            <p style="margin: 0.85rem 0 0.5rem; color: var(--ink-muted); font-size: 0.94rem;">${slide.body}</p>

            ${slide.showOverlap ? renderOverlapHtml(slide.keyId, chords[0].numeral, chords[1].numeral) : ''}
          </div>

          <div class="staff-card">
            <div id="lesson-staff"></div>
            <div class="control-row" style="margin-top: 0.65rem; justify-content: space-between;">
              <div class="control-row">
                <button type="button" class="btn btn-primary btn-sm" id="lesson-play">▶ Play Progression</button>
                <button type="button" class="btn btn-sm" data-solo="soprano">S</button>
                <button type="button" class="btn btn-sm" data-solo="alto">A</button>
                <button type="button" class="btn btn-sm" data-solo="tenor">T</button>
                <button type="button" class="btn btn-sm" data-solo="bass">B</button>
              </div>
              <div class="control-row">
                <span style="font-size:0.78rem;color:var(--ink-muted);font-weight:700;">Reveal:</span>
                <div class="pill-group">
                  <button type="button" class="pill-btn ${animStep === 0 ? 'active' : ''}" data-step="0">1. Bass</button>
                  <button type="button" class="pill-btn ${animStep === 1 ? 'active' : ''}" data-step="1">2. Common</button>
                  <button type="button" class="pill-btn ${animStep === 2 ? 'active' : ''}" data-step="2">3. Full SATB</button>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="control-row" style="justify-content: space-between;">
              <div class="control-row">
                <button type="button" class="btn btn-sm" id="prev-slide" ${lessonIdx === 0 && slideIdx === 0 ? 'disabled' : ''}>← Previous</button>
                <button type="button" class="btn btn-sm" id="next-slide" ${lessonIdx === LESSONS.length - 1 && slideIdx === lesson.slides.length - 1 ? 'disabled' : ''}>Next →</button>
              </div>
              <button type="button" class="btn btn-sm" id="open-in-sandbox">Try This in Sandbox →</button>
            </div>
          </div>
        </section>
      </div>
    `;

    renderGrandStaff(container.querySelector('#lesson-staff'), {
      keyId: slide.keyId,
      chords: displayChords.map((c, idx) => ({
        ...c,
        structure: idx === 0 ? validation.structure1 : validation.structure2,
      })),
      activeChordIndex: playingIdx,
      bassOnlyIndices,
      validation: animStep === 2 ? validation : null,
      showArrows: animStep === 2,
      highlightPair: validation.errors.find(e => e.voices?.length === 2)?.voices ?? null,
    });

    // Event bindings
    container.querySelectorAll('[data-lesson]').forEach(btn => {
      btn.addEventListener('click', () => {
        lessonIdx = Number(btn.dataset.lesson);
        slideIdx = 0;
        animStep = 2;
        render();
      });
    });

    container.querySelectorAll('[data-slide]').forEach(btn => {
      btn.addEventListener('click', () => {
        slideIdx = Number(btn.dataset.slide);
        animStep = 2;
        render();
      });
    });

    container.querySelectorAll('[data-flip]').forEach(btn => {
      btn.addEventListener('click', () => {
        flipState = btn.dataset.flip;
        render();
      });
    });

    container.querySelectorAll('[data-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        toggleState = btn.dataset.toggle;
        render();
      });
    });

    container.querySelectorAll('[data-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        animStep = Number(btn.dataset.step);
        render();
      });
    });

    const playFn = () => {
      playProgression(chords, 68, idx => {
        playingIdx = idx;
        const staffEl = container.querySelector('#lesson-staff');
        if (!staffEl) return;
        renderGrandStaff(staffEl, {
          keyId: slide.keyId,
          chords: displayChords.map((c, cIdx) => ({
            ...c,
            structure: cIdx === 0 ? validation.structure1 : validation.structure2,
          })),
          activeChordIndex: playingIdx,
          bassOnlyIndices,
          validation: animStep === 2 ? validation : null,
          showArrows: animStep === 2,
          highlightPair: validation.errors.find(e => e.voices?.length === 2)?.voices ?? null,
        });
      });
    };

    appState.playCurrent = playFn;
    container.querySelector('#lesson-play').addEventListener('click', playFn);

    container.querySelectorAll('[data-solo]').forEach(btn => {
      btn.addEventListener('click', () => playVoiceLine(chords, btn.dataset.solo, 68));
    });

    container.querySelector('#prev-slide').addEventListener('click', () => {
      if (slideIdx > 0) slideIdx -= 1;
      else if (lessonIdx > 0) {
        lessonIdx -= 1;
        slideIdx = LESSONS[lessonIdx].slides.length - 1;
      }
      animStep = 2;
      render();
    });

    container.querySelector('#next-slide').addEventListener('click', () => {
      if (slideIdx < lesson.slides.length - 1) slideIdx += 1;
      else if (lessonIdx < LESSONS.length - 1) {
        lessonIdx += 1;
        slideIdx = 0;
      }
      animStep = 2;
      render();
    });

    container.querySelector('#open-in-sandbox').addEventListener('click', () => {
      appState.sandboxSeed = {
        keyId: slide.keyId,
        numeral1: chords[0].numeral.split(' ')[0],
        numeral2: chords[1].numeral.split(' ')[0],
        voicing1: chords[0].voicing,
        voicing2: chords[1].voicing,
      };
      appState.navigate('sandbox');
    });
  }

  render();
}

function renderOverlapHtml(keyId, n1, n2) {
  const data = getTriadOverlapData(keyId, n1, n2);
  return `
    <div style="margin-top:0.5rem;">
      <div style="font-size:0.78rem; font-weight:700; color:var(--ink-muted);">
        Zero-Sum Overlap (${n1} vs. ${n2} in ${keyId}):
        <span class="badge badge-navy">${n1} only</span>
        <span class="badge badge-teal">Both (Common Tone)</span>
        <span class="badge badge-amber">${n2} only</span>
      </div>
      <div class="overlap-strip">
        ${data.map(d => `
          <div class="overlap-cell ${d.status}">
            <div class="deg">${d.degree}̂</div>
            <div class="note">${d.label}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
