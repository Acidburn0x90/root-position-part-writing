/**
 * Practice Drills & Quiz Mode (Identify the Rule · Spot & Fix · Part-Write It).
 */

import { playNote, playProgression } from './audio.js';
import { VOICE_STEP_BOUNDS, renderGrandStaff } from './staff.js';
import {
  KEY_ORDER,
  classifyRootMotion,
  diatonicStep,
  formatPitch,
  getKey,
  parsePitch,
} from './theory.js';
import {
  VOICE_LABELS,
  buildDefaultVoicing,
  chooseNextBass,
  nudgeVoicePitch,
  solveProgression,
  validateProgression,
} from './validator.js';

function v(bass, tenor, alto, soprano) {
  return {
    bass: parsePitch(bass),
    tenor: parsePitch(tenor),
    alto: parsePitch(alto),
    soprano: parsePitch(soprano),
  };
}

// Curated Spot & Fix scenarios covering all classic Tonal Harmony Ch. 6 traps
export const BROKEN_SCENARIOS = [
  {
    keyId: 'C',
    category: 'second-seventh',
    prompt: 'Fix the parallel 5ths and 8ves in IV → V by moving the upper voices contrary to the bass.',
    c1: { numeral: 'IV', voicing: v('F2', 'C4', 'F4', 'A4') },
    c2: { numeral: 'V', voicing: v('G2', 'D4', 'G4', 'B4') },
  },
  {
    keyId: 'a',
    category: 'second-seventh',
    prompt: 'Minor V → VI trap! Fix the augmented 2nd (G♯4 → F4) in Soprano using the doubled-3rd deceptive rule.',
    c1: { numeral: 'V', voicing: v('E3', 'B3', 'E4', 'G#4') },
    c2: { numeral: 'VI', voicing: v('F3', 'A3', 'C4', 'F4') },
  },
  {
    keyId: 'G',
    category: 'fourth-fifth',
    prompt: 'Fix the unresolved Soprano leading tone (F♯4 → D5) in V → I.',
    c1: { numeral: 'V', voicing: v('D3', 'A3', 'D4', 'F#4') },
    c2: { numeral: 'I', voicing: v('G2', 'B3', 'G4', 'D5') },
  },
  {
    keyId: 'F',
    category: 'third-sixth',
    prompt: 'Fix the spacing > octave between Soprano and Alto in I → vi.',
    c1: { numeral: 'I', voicing: v('F2', 'C4', 'F4', 'A4') },
    c2: { numeral: 'vi', voicing: v('D3', 'A3', 'D4', 'F5') },
  },
  {
    keyId: 'D',
    category: 'fourth-fifth',
    prompt: 'Fix the voice overlap (Tenor2 moves above Alto1) in I → IV.',
    c1: { numeral: 'I', voicing: v('D3', 'A3', 'D4', 'F#4') },
    c2: { numeral: 'IV', voicing: v('G2', 'G4', 'B4', 'D5') },
  },
];

const IDENTIFY_PAIRS_MAJOR = [
  ['I', 'I', 'repeated'],
  ['I', 'IV', 'fourth-fifth'],
  ['I', 'V', 'fourth-fifth'],
  ['V', 'I', 'fourth-fifth'],
  ['I', 'vi', 'third-sixth'],
  ['I', 'iii', 'third-sixth'],
  ['IV', 'V', 'second-seventh'],
  ['vi', 'V', 'second-seventh'],
  ['V', 'vi', 'second-seventh'],
];

const IDENTIFY_PAIRS_MINOR = [
  ['i', 'i', 'repeated'],
  ['i', 'iv', 'fourth-fifth'],
  ['i', 'V', 'fourth-fifth'],
  ['V', 'i', 'fourth-fifth'],
  ['i', 'VI', 'third-sixth'],
  ['iv', 'V', 'second-seventh'],
  ['V', 'VI', 'second-seventh'],
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function renderDrillsView(container, appState) {
  let drillMode = 'mixed'; // 'mixed' | 'identify' | 'fix' | 'write'
  let keyFilter = 'all';   // 'all' | 'major' | 'minor'
  let streak = 0;
  let totalAttempted = 0;
  let totalCorrect = 0;
  const mastery = {
    repeated: { ok: 0, total: 0 },
    'fourth-fifth': { ok: 0, total: 0 },
    'third-sixth': { ok: 0, total: 0 },
    'second-seventh': { ok: 0, total: 0 },
  };

  let currentQ = null;
  let activeVoice = 'soprano';
  let showHint = false;
  let feedback = null; // { ok: boolean, message: string, validation?: object }
  let selectedChoice = null;

  function allowedKeys() {
    if (keyFilter === 'major') return KEY_ORDER.filter(k => getKey(k).mode === 'major');
    if (keyFilter === 'minor') return KEY_ORDER.filter(k => getKey(k).mode === 'minor');
    return KEY_ORDER;
  }

  function nextQuestion() {
    const type = drillMode === 'mixed' ? pickRandom(['identify', 'fix', 'write']) : drillMode;
    showHint = false;
    feedback = null;
    selectedChoice = null;
    activeVoice = 'soprano';

    if (type === 'identify') {
      const keyId = pickRandom(allowedKeys());
      const key = getKey(keyId);
      const [n1, n2, cat] = pickRandom(key.mode === 'major' ? IDENTIFY_PAIRS_MAJOR : IDENTIFY_PAIRS_MINOR);
      const c1 = { numeral: n1, voicing: buildDefaultVoicing(keyId, n1, 'close') };
      const preferDir = n1 === 'I' && n2 === 'iii' ? 'up' : n1 === 'vi' && n2 === 'V' ? 'down' : null;
      const bass2 = chooseNextBass(keyId, n2, c1.voicing.bass, preferDir);
      const motion = classifyRootMotion(keyId, n1, n2, c1.voicing.bass, bass2);

      // Build 4 distinct directional rule choices
      const correctText = motion.shortRule;
      const distractors = [
        'Bass ↑2nd / ↓7th · 0 common tones · All 3 upper voices ↓',
        'Bass ↓2nd / ↑7th · 0 common tones · All 3 upper voices ↑',
        'Bass ↑4th / ↓5th · 1 common tone → + 2 step ↑ (or all 3 ↓)',
        'Bass ↓4th / ↑5th · 1 common tone → + 2 step ↓ (or all 3 ↑)',
        'Bass ↓3rd / ↑6th · Hold 2 common tones → + 1 steps ↑2nd',
        'Bass ↑3rd / ↓6th · Hold 2 common tones → + 1 steps ↓2nd',
        'Deceptive V → vi/VI · 7̂ ↑m2 1̂, other 2 voices ↓ (double 3rd!)',
        '3 common tones · Static or Revoice (Close ↔ Open)',
      ].filter(t => t !== correctText);

      const choices = [correctText, ...distractors.sort(() => Math.random() - 0.5).slice(0, 3)]
        .sort(() => Math.random() - 0.5);

      currentQ = {
        type: 'identify',
        keyId,
        category: cat,
        c1,
        c2: { numeral: n2, voicing: { ...buildDefaultVoicing(keyId, n2, 'close'), bass: bass2 } },
        motion,
        choices,
        correctChoice: correctText,
      };
    } else if (type === 'fix') {
      const pool = BROKEN_SCENARIOS.filter(s => {
        const mode = getKey(s.keyId).mode;
        return keyFilter === 'all' || mode === keyFilter;
      });
      const scen = structuredClone(pickRandom(pool.length ? pool : BROKEN_SCENARIOS));
      currentQ = {
        type: 'fix',
        keyId: scen.keyId,
        category: scen.category,
        prompt: scen.prompt,
        c1: scen.c1,
        c2: scen.c2,
      };
    } else {
      const keyId = pickRandom(allowedKeys());
      const key = getKey(keyId);
      const [n1, n2, cat] = pickRandom(key.mode === 'major' ? IDENTIFY_PAIRS_MAJOR : IDENTIFY_PAIRS_MINOR);
      const c1 = { numeral: n1, voicing: buildDefaultVoicing(keyId, n1, Math.random() < 0.5 ? 'close' : 'open') };
      const bass2 = chooseNextBass(keyId, n2, c1.voicing.bass);
      // Start Chord 2 upper voices equal to Chord 1 so user moves them into place
      const c2 = {
        numeral: n2,
        voicing: {
          bass: bass2,
          tenor: { ...c1.voicing.tenor },
          alto: { ...c1.voicing.alto },
          soprano: { ...c1.voicing.soprano },
        },
      };
      currentQ = {
        type: 'write',
        keyId,
        category: cat,
        c1,
        c2,
      };
    }
  }

  function recordOutcome(ok) {
    totalAttempted += 1;
    mastery[currentQ.category].total += 1;
    if (ok) {
      streak += 1;
      totalCorrect += 1;
      mastery[currentQ.category].ok += 1;
    } else {
      streak = 0;
    }
  }

  function render() {
    if (!currentQ) nextQuestion();
    const key = getKey(currentQ.keyId);
    const accPct = totalAttempted ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

    const hintDirs = (() => {
      if (!showHint) return null;
      const sols = solveProgression(currentQ.keyId, currentQ.c1, currentQ.c2.numeral, currentQ.c2.voicing.bass);
      if (sols.length === 0) return null;
      const vm = sols[0].validation.voiceMotions;
      return { soprano: vm.soprano.direction, alto: vm.alto.direction, tenor: vm.tenor.direction };
    })();

    container.innerHTML = `
      <div class="drill-stats">
        <div class="stat-box">
          <div class="stat-label">Current Streak</div>
          <div class="stat-value">🔥 ${streak}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Session Accuracy</div>
          <div class="stat-value">${accPct}% <span style="font-size:0.8rem;color:var(--ink-muted);">(${totalCorrect}/${totalAttempted})</span></div>
        </div>
        <div class="stat-box">
          <div class="stat-label">4th / 5th Mastery</div>
          <div class="stat-value">${mastery['fourth-fifth'].ok}/${mastery['fourth-fifth'].total}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">2nd / Deceptive</div>
          <div class="stat-value">${mastery['second-seventh'].ok}/${mastery['second-seventh'].total}</div>
        </div>
      </div>

      <div class="card" style="margin-bottom: 1rem;">
        <div class="control-row" style="justify-content: space-between;">
          <div class="control-row">
            <div class="field">
              <label>Drill Type</label>
              <div class="pill-group">
                <button type="button" class="pill-btn ${drillMode === 'mixed' ? 'active' : ''}" data-dmode="mixed">Mixed</button>
                <button type="button" class="pill-btn ${drillMode === 'identify' ? 'active' : ''}" data-dmode="identify">Identify Rule</button>
                <button type="button" class="pill-btn ${drillMode === 'fix' ? 'active' : ''}" data-dmode="fix">Spot & Fix</button>
                <button type="button" class="pill-btn ${drillMode === 'write' ? 'active' : ''}" data-dmode="write">Part-Write It</button>
              </div>
            </div>
            <div class="field">
              <label>Keys</label>
              <div class="pill-group">
                <button type="button" class="pill-btn ${keyFilter === 'all' ? 'active' : ''}" data-kfilter="all">All 8</button>
                <button type="button" class="pill-btn ${keyFilter === 'major' ? 'active' : ''}" data-kfilter="major">Major</button>
                <button type="button" class="pill-btn ${keyFilter === 'minor' ? 'active' : ''}" data-kfilter="minor">Minor</button>
              </div>
            </div>
          </div>

          <div class="control-row">
            <button type="button" class="btn btn-sm ${showHint ? 'btn-primary' : ''}" id="drill-hint">💡 Directional Hint</button>
            <button type="button" class="btn btn-sm" id="drill-next">New Question →</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">
          <span>
            ${currentQ.type === 'identify' ? 'Identify the Voice-Leading Rule' : currentQ.type === 'fix' ? 'Spot & Fix the Error' : 'Part-Write Chord 2 (SATB)'}
            · <span class="badge badge-navy">${key.name}: ${currentQ.c1.numeral} → ${currentQ.c2.numeral}</span>
          </span>
        </div>

        <p style="margin:0 0 0.75rem; color:var(--ink-muted); font-size:0.92rem;">
          ${currentQ.type === 'identify'
            ? `Look at the bass movement from ${currentQ.c1.numeral} to ${currentQ.c2.numeral}. Which Tonal Harmony Ch. 6 rule applies?`
            : currentQ.type === 'fix'
            ? currentQ.prompt
            : `Drag any notehead on Chord 2 up or down (voices start held from Chord 1), click the staff, or use ▲/▼. Any valid Tonal Harmony Ch. 6 solution is accepted!`}
        </p>

        ${currentQ.type !== 'identify' ? `
          <div class="voice-pills" style="margin-bottom: 0.65rem;">
            ${['soprano', 'alto', 'tenor'].map((v, i) => `
              <div class="voice-chip ${activeVoice === v ? 'active' : ''}">
                <button type="button" class="voice-chip-main" data-voice="${v}">
                  ${['4', '3', '2'][i]} · ${VOICE_LABELS[v]} (${formatPitch(currentQ.c2.voicing[v])})
                </button>
                <button type="button" class="voice-chip-step" data-step-voice="${v}" data-delta="-1" title="Move ${VOICE_LABELS[v]} down">▼</button>
                <button type="button" class="voice-chip-step" data-step-voice="${v}" data-delta="1" title="Move ${VOICE_LABELS[v]} up">▲</button>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="staff-card" style="box-shadow:none;">
          <div id="drill-staff"></div>
        </div>

        ${currentQ.type === 'identify' ? `
          <div class="choice-grid">
            ${currentQ.choices.map((ch, idx) => {
              let cls = 'choice-btn';
              if (selectedChoice !== null) {
                if (ch === currentQ.correctChoice) cls += ' correct';
                else if (ch === selectedChoice) cls += ' wrong';
              }
              return `<button type="button" class="${cls}" data-choice="${idx}" ${selectedChoice !== null ? 'disabled' : ''}>${ch}</button>`;
            }).join('')}
          </div>
        ` : `
          <div class="control-row" style="margin-top: 0.8rem; justify-content: space-between;">
            <div class="control-row">
              <button type="button" class="btn btn-primary" id="drill-check">Check Voicing</button>
              <button type="button" class="btn btn-sm" id="drill-play">▶ Hear Voicing</button>
            </div>
            <button type="button" class="btn btn-sm" id="drill-show-sol">Show Textbook Solution</button>
          </div>
        `}

        ${feedback ? `
          <div class="diagnostic-item ${feedback.ok ? 'ok' : 'error'}" style="margin-top: 0.85rem; cursor:default;">
            <strong>${feedback.ok ? '✓ Correct!' : '✗ Needs Adjustment:'}</strong> ${feedback.message}
          </div>
        ` : ''}
      </div>
    `;

    const staffEl = container.querySelector('#drill-staff');
    const isInteractive = currentQ.type !== 'identify';
    const showVal = currentQ.type === 'fix' || feedback !== null;
    const val = showVal ? validateProgression(currentQ.keyId, currentQ.c1, currentQ.c2) : null;

    renderGrandStaff(
      staffEl,
      {
        keyId: currentQ.keyId,
        chords: [currentQ.c1, currentQ.c2],
        editableChordIndex: isInteractive ? 1 : undefined,
        editableVoices: ['tenor', 'alto', 'soprano'],
        activeVoice,
        bassOnlyIndices: currentQ.type === 'identify' ? [0, 1] : [],
        validation: val,
        showArrows: currentQ.type !== 'identify' && showVal,
        showHints: showHint,
        hintDirections: hintDirs,
        highlightPair: val?.errors?.find(e => e.voices?.length === 2)?.voices ?? null,
      },
      isInteractive
        ? {
            onPreviewNote: pitch => playNote(pitch, 0.25),
            onSelectVoice: (_chordIdx, voice) => {
              activeVoice = voice;
              render();
            },
            onPlaceNote: (chordIdx, voice, pitch) => {
              activeVoice = voice;
              currentQ.c2.voicing[voice] = pitch;
              feedback = null;
              playNote(pitch);
              render();
            },
          }
        : {}
    );

    // Event bindings
    container.querySelectorAll('[data-dmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        drillMode = btn.dataset.dmode;
        nextQuestion();
        render();
      });
    });

    container.querySelectorAll('[data-kfilter]').forEach(btn => {
      btn.addEventListener('click', () => {
        keyFilter = btn.dataset.kfilter;
        nextQuestion();
        render();
      });
    });

    container.querySelector('#drill-hint').addEventListener('click', () => {
      showHint = !showHint;
      render();
    });

    container.querySelector('#drill-next').addEventListener('click', () => {
      nextQuestion();
      render();
    });

    function nudgeDrillVoice(voice, delta) {
      const currentPitch = currentQ.c2.voicing[voice];
      const nextStep = diatonicStep(currentPitch) + delta;
      const [minStep, maxStep] = VOICE_STEP_BOUNDS[voice];
      if (nextStep < minStep || nextStep > maxStep) return;
      const useRaised = key.mode === 'minor' && currentQ.c2.numeral === 'V';
      const nextPitch = nudgeVoicePitch(currentPitch, delta, currentQ.keyId, useRaised);
      currentQ.c2.voicing[voice] = nextPitch;
      activeVoice = voice;
      feedback = null;
      playNote(nextPitch);
      render();
    }

    container.querySelectorAll('[data-voice]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeVoice = btn.dataset.voice;
        playNote(currentQ.c2.voicing[activeVoice]);
        render();
      });
    });

    container.querySelectorAll('[data-step-voice]').forEach(btn => {
      btn.addEventListener('click', () => {
        nudgeDrillVoice(btn.dataset.stepVoice, Number(btn.dataset.delta));
      });
    });

    if (currentQ.type === 'identify') {
      container.querySelectorAll('[data-choice]').forEach(btn => {
        btn.addEventListener('click', () => {
          const picked = currentQ.choices[Number(btn.dataset.choice)];
          selectedChoice = picked;
          const ok = picked === currentQ.correctChoice;
          recordOutcome(ok);
          feedback = {
            ok,
            message: currentQ.motion.directionalRule,
          };
          render();
        });
      });
    } else {
      container.querySelector('#drill-check').addEventListener('click', () => {
        const res = validateProgression(currentQ.keyId, currentQ.c1, currentQ.c2);
        recordOutcome(res.valid);
        feedback = res.valid
          ? { ok: true, message: `Valid! (${res.methodDetected}).` }
          : { ok: false, message: res.errors.map(e => e.message).join(' ') };
        render();
      });

      const playFn = () => playProgression([currentQ.c1, currentQ.c2], 70);
      appState.playCurrent = playFn;
      container.querySelector('#drill-play').addEventListener('click', playFn);

      container.querySelector('#drill-show-sol').addEventListener('click', () => {
        const sols = solveProgression(currentQ.keyId, currentQ.c1, currentQ.c2.numeral, currentQ.c2.voicing.bass);
        if (sols.length > 0) {
          currentQ.c2.voicing = structuredClone(sols[0].voicing);
          feedback = { ok: true, message: `Textbook solution loaded: ${sols[0].method}.` };
          render();
        }
      });

      appState.onVoiceKey = keyNum => {
        const map = { 2: 'tenor', 3: 'alto', 4: 'soprano' };
        if (map[keyNum]) {
          activeVoice = map[keyNum];
          render();
        }
      };
      appState.onNudge = delta => {
        nudgeDrillVoice(activeVoice, delta);
      };
    }
  }

  render();
}
