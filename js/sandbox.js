/**
 * Interactive SATB Grand Staff Sandbox & Real-Time Tonal Harmony Ch. 6 Rule Checker.
 */

import { playChord, playNote, playProgression, playVoiceLine } from './audio.js';
import { VOICE_STEP_BOUNDS, renderGrandStaff, renderMiniPiano } from './staff.js';
import {
  KEY_ORDER,
  classifyRootMotion,
  diatonicStep,
  formatPitch,
  getKey,
} from './theory.js';
import {
  VOICE_LABELS,
  buildDefaultVoicing,
  chooseNextBass,
  nudgeVoicePitch,
  solveProgression,
  validateProgression,
} from './validator.js';

const PRESETS_MAJOR = [
  { label: 'I – IV – V – I', numerals: ['I', 'IV', 'V', 'I'] },
  { label: 'I – vi – IV – V', numerals: ['I', 'vi', 'IV', 'V'] },
  { label: 'I – ii – V – I', numerals: ['I', 'ii', 'V', 'I'] },
  { label: 'I – V – vi – IV', numerals: ['I', 'V', 'vi', 'IV'] },
];

const PRESETS_MINOR = [
  { label: 'i – iv – V – i', numerals: ['i', 'iv', 'V', 'i'] },
  { label: 'i – iv – V – VI', numerals: ['i', 'iv', 'V', 'VI'] },
  { label: 'i – VI – III – V', numerals: ['i', 'VI', 'III', 'V'] },
];

export function renderSandboxView(container, appState) {
  let keyId = 'C';
  let mode = '2chord'; // '2chord' | '4chord'
  let numeral1 = 'I';
  let numeral2 = 'IV';
  let structure1 = 'close';
  let bassDirPref = null;
  let activeChordIdx = 1; // 1 in 2-chord mode, or 1..3 in 4-chord mode
  let activeVoice = 'soprano';
  let showHints = false;
  let showPiano = false;
  let highlightPair = null;
  let playingIdx = -1;
  let solutionIdx = 0;

  let chords = [];

  function initTwoChord(seed = null) {
    if (seed) {
      keyId = seed.keyId;
      numeral1 = seed.numeral1;
      numeral2 = seed.numeral2;
      chords = [
        { numeral: numeral1, voicing: structuredClone(seed.voicing1) },
        { numeral: numeral2, voicing: structuredClone(seed.voicing2) },
      ];
    } else {
      const c1 = { numeral: numeral1, voicing: buildDefaultVoicing(keyId, numeral1, structure1) };
      const bass2 = chooseNextBass(keyId, numeral2, c1.voicing.bass, bassDirPref);
      const sols = solveProgression(keyId, c1, numeral2, bass2);
      const c2Voicing = sols[0]?.voicing ?? buildDefaultVoicing(keyId, numeral2, structure1);
      chords = [c1, { numeral: numeral2, voicing: { ...c2Voicing, bass: bass2 } }];
    }
    activeChordIdx = 1;
    solutionIdx = 0;
    highlightPair = null;
  }

  function initFourChord(numerals) {
    const first = { numeral: numerals[0], voicing: buildDefaultVoicing(keyId, numerals[0], structure1) };
    const list = [first];
    for (let i = 1; i < numerals.length; i++) {
      const prev = list[i - 1];
      const bassNext = chooseNextBass(keyId, numerals[i], prev.voicing.bass);
      const sols = solveProgression(keyId, prev, numerals[i], bassNext);
      const nextVoicing = sols[0]?.voicing ?? buildDefaultVoicing(keyId, numerals[i], 'close');
      list.push({ numeral: numerals[i], voicing: { ...nextVoicing, bass: bassNext } });
    }
    chords = list;
    activeChordIdx = 1;
    solutionIdx = 0;
    highlightPair = null;
  }

  if (appState.sandboxSeed) {
    initTwoChord(appState.sandboxSeed);
    appState.sandboxSeed = null;
  } else {
    initTwoChord();
  }

  function computeHintDirections(prevChord, nextChord) {
    const m = classifyRootMotion(
      keyId,
      prevChord.numeral,
      nextChord.numeral,
      prevChord.voicing.bass,
      nextChord.voicing.bass
    );
    const sols = solveProgression(keyId, prevChord, nextChord.numeral, nextChord.voicing.bass);
    if (sols.length > 0) {
      const vm = sols[0].validation.voiceMotions;
      return {
        soprano: vm.soprano.direction,
        alto: vm.alto.direction,
        tenor: vm.tenor.direction,
        bass: vm.bass.direction,
      };
    }
    const fallbackDir = m.effectiveUp ? 'down' : 'up';
    return { soprano: fallbackDir, alto: fallbackDir, tenor: fallbackDir };
  }

  function render() {
    const key = getKey(keyId);
    const prevIdx = Math.max(0, activeChordIdx - 1);
    const c1 = chords[prevIdx];
    const c2 = chords[activeChordIdx];
    const val = validateProgression(keyId, c1, c2);
    const solutions = solveProgression(keyId, c1, c2.numeral, c2.voicing.bass);
    const presets = key.mode === 'major' ? PRESETS_MAJOR : PRESETS_MINOR;

    container.innerHTML = `
      <div class="card" style="margin-bottom: 1rem;">
        <div class="control-row" style="justify-content: space-between;">
          <div class="control-row">
            <div class="field">
              <label for="sb-key">Key</label>
              <select id="sb-key">
                ${KEY_ORDER.map(k => `<option value="${k}" ${k === keyId ? 'selected' : ''}>${getKey(k).name}</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label>Mode</label>
              <div class="pill-group">
                <button type="button" class="pill-btn ${mode === '2chord' ? 'active' : ''}" data-mode="2chord">2-Chord</button>
                <button type="button" class="pill-btn ${mode === '4chord' ? 'active' : ''}" data-mode="4chord">4-Chord Preset</button>
              </div>
            </div>

            ${mode === '2chord' ? `
              <div class="field">
                <label for="sb-n1">Chord 1</label>
                <select id="sb-n1">
                  ${key.numerals.map(n => `<option value="${n}" ${n === numeral1 ? 'selected' : ''}>${n}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="sb-n2">Chord 2</label>
                <select id="sb-n2">
                  ${key.numerals.map(n => `<option value="${n}" ${n === numeral2 ? 'selected' : ''}>${n}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>Chord 1 Spacing</label>
                <div class="pill-group">
                  <button type="button" class="pill-btn ${structure1 === 'close' ? 'active' : ''}" data-struct="close">Close</button>
                  <button type="button" class="pill-btn ${structure1 === 'open' ? 'active' : ''}" data-struct="open">Open</button>
                </div>
              </div>
            ` : `
              <div class="field">
                <label for="sb-preset">Progression</label>
                <select id="sb-preset">
                  ${presets.map((p, idx) => `<option value="${idx}">${p.label}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>Editing Chord</label>
                <div class="pill-group">
                  ${chords.slice(1).map((ch, idx) => `
                    <button type="button" class="pill-btn ${activeChordIdx === idx + 1 ? 'active' : ''}" data-edit-chord="${idx + 1}">#${idx + 2} (${ch.numeral})</button>
                  `).join('')}
                </div>
              </div>
            `}
          </div>

          <div class="control-row">
            <button type="button" class="btn btn-sm" id="sb-flip-bass" title="Flip Bass Octave">Flip Bass ↑/↓</button>
            <button type="button" class="btn btn-sm ${showHints ? 'btn-primary' : ''}" id="sb-hints">Motion Hints</button>
            <button type="button" class="btn btn-sm ${showPiano ? 'btn-primary' : ''}" id="sb-piano">Piano</button>
          </div>
        </div>
      </div>

      <div class="sandbox-grid">
        <div>
          <div class="staff-card">
            <div class="control-row" style="justify-content: space-between; margin-bottom: 0.45rem;">
              <div class="voice-pills" role="group" aria-label="Select or nudge voice">
                ${['soprano', 'alto', 'tenor', 'bass'].map((v, i) => `
                  <div class="voice-chip ${activeVoice === v ? 'active' : ''}">
                    <button type="button" class="voice-chip-main" data-voice="${v}">
                      ${['4', '3', '2', '1'][i]} · ${VOICE_LABELS[v]} (${formatPitch(c2.voicing[v])})
                    </button>
                    <button type="button" class="voice-chip-step" data-step-voice="${v}" data-delta="-1" title="Move ${VOICE_LABELS[v]} down">▼</button>
                    <button type="button" class="voice-chip-step" data-delta="1" data-step-voice="${v}" title="Move ${VOICE_LABELS[v]} up">▲</button>
                  </div>
                `).join('')}
              </div>
              <span class="badge ${val.valid ? 'badge-green' : 'badge-crimson'}">
                ${val.valid ? '✓ Valid Textbook Voicing' : `${val.errors.length} Rule Issue(s)`}
              </span>
            </div>

            <div id="sb-staff"></div>
            <div id="sb-piano-wrap" class="mini-piano" style="${showPiano ? '' : 'display:none'}"></div>

            <div class="control-row" style="margin-top: 0.7rem; justify-content: space-between;">
              <div class="control-row">
                <button type="button" class="btn btn-primary btn-sm" id="sb-play-all">▶ Play Progression</button>
                <button type="button" class="btn btn-sm" id="sb-play-c2">Play Chord #${activeChordIdx + 1}</button>
                <button type="button" class="btn btn-sm" data-solo="soprano">S</button>
                <button type="button" class="btn btn-sm" data-solo="alto">A</button>
                <button type="button" class="btn btn-sm" data-solo="tenor">T</button>
                <button type="button" class="btn btn-sm" data-solo="bass">B</button>
              </div>
              <div class="control-row">
                <button type="button" class="btn btn-sm" id="sb-reset-chord" title="Reset upper voices to match previous chord">Reset Chord</button>
                <button type="button" class="btn btn-sm" id="sb-solve" ${solutions.length === 0 ? 'disabled' : ''}>
                  Auto-Solve (${solutions.length ? `${(solutionIdx % solutions.length) + 1}/${solutions.length}` : '0'})
                </button>
              </div>
            </div>
          </div>

          <div class="card" style="margin-top: 1rem;">
            <div class="card-title">
              <span>Voice-Motion Matrix (Chord #${prevIdx + 1} → #${activeChordIdx + 1})</span>
              <span class="badge badge-navy">${val.methodDetected} · Distance: ${val.totalDistance} st</span>
            </div>
            <p style="margin:0 0 0.65rem; font-size:0.86rem; color:var(--ink-muted);">${val.motion.directionalRule}</p>
            <table class="motion-matrix">
              <thead>
                <tr><th>Voice</th><th>From</th><th>To</th><th>Interval</th><th>vs. Bass</th></tr>
              </thead>
              <tbody>
                ${['soprano', 'alto', 'tenor', 'bass'].map(v => {
                  const vm = val.voiceMotions[v];
                  const cls = vm.isCommonTone ? 'badge-teal' : vm.generic <= 2 ? 'badge-green' : 'badge-amber';
                  return `
                    <tr>
                      <td><strong>${VOICE_LABELS[v]}</strong></td>
                      <td>${formatPitch(vm.from)}</td>
                      <td>${formatPitch(vm.to)}</td>
                      <td><span class="badge ${cls}">${vm.label}</span></td>
                      <td style="text-transform:capitalize; color:var(--ink-muted);">${vm.relationToBass}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <aside class="card">
          <div class="card-title">
            <span>Tonal Harmony Ch. 6 Checker</span>
            <span class="badge badge-navy">${val.structure1} → ${val.structure2}</span>
          </div>
          <p style="margin:0 0 0.65rem; font-size:0.82rem; color:var(--ink-muted);">
            Drag any notehead up or down on the staff, click a staff line/space, use the ▲/▼ buttons, or click keys on the Piano.
          </p>
          <ul class="diagnostic-list">
            ${val.errors.length === 0 && val.warnings.length === 0 ? `
              <li class="diagnostic-item ok">
                <strong>All checks passed!</strong><br>
                Method: ${val.methodDetected}.
              </li>
            ` : ''}
            ${val.errors.map((d, idx) => `
              <li class="diagnostic-item error" data-diag-type="error" data-diag-idx="${idx}">
                <strong>Error:</strong> ${d.message}
              </li>
            `).join('')}
            ${val.warnings.map((d, idx) => `
              <li class="diagnostic-item warning" data-diag-type="warning" data-diag-idx="${idx}">
                <strong>Note:</strong> ${d.message}
              </li>
            `).join('')}
            ${val.infos.map(d => `
              <li class="diagnostic-item info">
                <strong>Rule Guide:</strong> ${d.message}
              </li>
            `).join('')}
          </ul>
        </aside>
      </div>
    `;

    const staffEl = container.querySelector('#sb-staff');
    renderGrandStaff(
      staffEl,
      {
        keyId,
        chords: chords.map((ch, idx) => ({
          ...ch,
          structure: idx === prevIdx ? val.structure1 : idx === activeChordIdx ? val.structure2 : null,
        })),
        activeChordIndex: playingIdx,
        editableChordIndex: activeChordIdx,
        editableChordIndices: mode === '4chord' ? [1, 2, 3] : [1],
        editableVoices: ['bass', 'tenor', 'alto', 'soprano'],
        activeVoice,
        validation: activeChordIdx === 1 ? val : null,
        showArrows: chords.length === 2,
        showChordToneCue: true,
        showHints,
        hintDirections: showHints ? computeHintDirections(c1, c2) : null,
        highlightPair,
      },
      {
        onPreviewNote: pitch => playNote(pitch, 0.25),
        onSelectVoice: (chordIdx, voice) => {
          activeChordIdx = chordIdx;
          activeVoice = voice;
          render();
        },
        onPlaceNote: (chordIdx, voice, pitch) => {
          activeChordIdx = chordIdx;
          activeVoice = voice;
          chords[chordIdx].voicing[voice] = pitch;
          highlightPair = null;
          playNote(pitch);
          render();
        },
      }
    );

    if (showPiano) {
      renderMiniPiano(container.querySelector('#sb-piano-wrap'), c2.voicing, {
        keyId,
        numeral: c2.numeral,
        onKeyClick: pitch => {
          chords[activeChordIdx].voicing[activeVoice] = pitch;
          highlightPair = null;
          playNote(pitch);
          render();
        },
      });
    }

    // Bind controls
    container.querySelector('#sb-key').addEventListener('change', e => {
      keyId = e.target.value;
      const newKey = getKey(keyId);
      numeral1 = newKey.numerals[0];
      numeral2 = newKey.numerals[Math.min(3, newKey.numerals.length - 1)];
      if (mode === '2chord') initTwoChord();
      else initFourChord((newKey.mode === 'major' ? PRESETS_MAJOR : PRESETS_MINOR)[0].numerals);
      render();
    });

    container.querySelectorAll('[data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        if (mode === '2chord') initTwoChord();
        else initFourChord((key.mode === 'major' ? PRESETS_MAJOR : PRESETS_MINOR)[0].numerals);
        render();
      });
    });

    if (mode === '2chord') {
      container.querySelector('#sb-n1').addEventListener('change', e => {
        numeral1 = e.target.value;
        initTwoChord();
        render();
      });
      container.querySelector('#sb-n2').addEventListener('change', e => {
        numeral2 = e.target.value;
        initTwoChord();
        render();
      });
      container.querySelectorAll('[data-struct]').forEach(btn => {
        btn.addEventListener('click', () => {
          structure1 = btn.dataset.struct;
          initTwoChord();
          render();
        });
      });
    } else {
      container.querySelector('#sb-preset').addEventListener('change', e => {
        initFourChord(presets[Number(e.target.value)].numerals);
        render();
      });
      container.querySelectorAll('[data-edit-chord]').forEach(btn => {
        btn.addEventListener('click', () => {
          activeChordIdx = Number(btn.dataset.editChord);
          render();
        });
      });
    }

    container.querySelector('#sb-flip-bass').addEventListener('click', () => {
      bassDirPref = bassDirPref === 'up' ? 'down' : 'up';
      const newBass = chooseNextBass(keyId, c2.numeral, c1.voicing.bass, bassDirPref);
      chords[activeChordIdx].voicing.bass = newBass;
      render();
    });

    container.querySelector('#sb-hints').addEventListener('click', () => {
      showHints = !showHints;
      render();
    });

    container.querySelector('#sb-piano').addEventListener('click', () => {
      showPiano = !showPiano;
      render();
    });

    function nudgeVoice(voice, delta) {
      const currentPitch = chords[activeChordIdx].voicing[voice];
      const nextStep = diatonicStep(currentPitch) + delta;
      const [minStep, maxStep] = VOICE_STEP_BOUNDS[voice];
      if (nextStep < minStep || nextStep > maxStep) return;
      const useRaised = key.mode === 'minor' && c2.numeral === 'V';
      const nextPitch = nudgeVoicePitch(currentPitch, delta, keyId, useRaised);
      chords[activeChordIdx].voicing[voice] = nextPitch;
      activeVoice = voice;
      highlightPair = null;
      playNote(nextPitch);
      render();
    }

    container.querySelectorAll('[data-voice]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeVoice = btn.dataset.voice;
        playNote(chords[activeChordIdx].voicing[activeVoice]);
        render();
      });
    });

    container.querySelectorAll('[data-step-voice]').forEach(btn => {
      btn.addEventListener('click', () => {
        nudgeVoice(btn.dataset.stepVoice, Number(btn.dataset.delta));
      });
    });

    container.querySelector('#sb-reset-chord').addEventListener('click', () => {
      chords[activeChordIdx].voicing = {
        ...chords[activeChordIdx].voicing,
        tenor: { ...c1.voicing.tenor },
        alto: { ...c1.voicing.alto },
        soprano: { ...c1.voicing.soprano },
      };
      highlightPair = null;
      render();
    });

    container.querySelector('#sb-solve').addEventListener('click', () => {
      if (solutions.length === 0) return;
      const sol = solutions[solutionIdx % solutions.length];
      chords[activeChordIdx].voicing = structuredClone(sol.voicing);
      solutionIdx += 1;
      highlightPair = null;
      render();
    });

    const playAll = () => {
      playProgression(chords, 72, idx => {
        playingIdx = idx;
        renderGrandStaff(staffEl, {
          keyId,
          chords,
          activeChordIndex: playingIdx,
          editableChordIndex: activeChordIdx,
          editableVoices: ['bass', 'tenor', 'alto', 'soprano'],
          activeVoice,
          validation: activeChordIdx === 1 ? val : null,
          showArrows: chords.length === 2,
          showHints,
          highlightPair,
        });
      });
    };
    appState.playCurrent = playAll;
    container.querySelector('#sb-play-all').addEventListener('click', playAll);
    container.querySelector('#sb-play-c2').addEventListener('click', () => playChord(c2.voicing));
    container.querySelectorAll('[data-solo]').forEach(btn => {
      btn.addEventListener('click', () => playVoiceLine(chords, btn.dataset.solo, 72));
    });

    container.querySelectorAll('[data-diag-type="error"]').forEach(item => {
      item.addEventListener('click', () => {
        const err = val.errors[Number(item.dataset.diagIdx)];
        highlightPair = err?.voices?.length === 2 ? err.voices : null;
        render();
      });
    });

    // Global keyboard hooks for Sandbox
    appState.onVoiceKey = keyNum => {
      const map = { 1: 'bass', 2: 'tenor', 3: 'alto', 4: 'soprano' };
      if (map[keyNum]) {
        activeVoice = map[keyNum];
        render();
      }
    };
    appState.onNudge = delta => {
      nudgeVoice(activeVoice, delta);
    };
  }

  render();
}
