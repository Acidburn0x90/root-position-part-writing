/**
 * Engraved SVG Grand Staff Renderer & Interactive SATB Editor
 * Inspired by musictheory.net's clean sheet-music presentation.
 */

import {
  diatonicStep,
  formatAccidental,
  formatPitch,
  fromDiatonicStep,
  getKey,
  getKeySignatureAccidental,
  toMidi,
} from './theory.js';

const STEP_Y = 6;
const TREBLE_F5_STEP = 38; // F5
const TREBLE_F5_Y = 54;
const BASS_A3_STEP = 26;   // A3
const BASS_A3_Y = 156;

export function trebleStepToY(step) {
  return TREBLE_F5_Y + (TREBLE_F5_STEP - step) * STEP_Y;
}

export function bassStepToY(step) {
  return BASS_A3_Y + (BASS_A3_STEP - step) * STEP_Y;
}

export function yToStep(y, staff) {
  if (staff === 'treble') {
    return Math.round(TREBLE_F5_STEP - (y - TREBLE_F5_Y) / STEP_Y);
  }
  return Math.round(BASS_A3_STEP - (y - BASS_A3_Y) / STEP_Y);
}

function voiceToStaff(voice) {
  return voice === 'soprano' || voice === 'alto' ? 'treble' : 'bass';
}

function voiceY(voice, pitch) {
  const step = diatonicStep(pitch);
  return voiceToStaff(voice) === 'treble' ? trebleStepToY(step) : bassStepToY(step);
}

function svgEl(tag, attrs = {}, textContent = null) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  }
  if (textContent !== null) el.textContent = textContent;
  return el;
}

/**
 * Draws ledger lines for a note on either treble or bass staff.
 */
function drawLedgerLines(group, x, step, staff) {
  const minLineStep = staff === 'treble' ? 30 : 18; // E4 or G2
  const maxLineStep = staff === 'treble' ? 38 : 26; // F5 or A3
  const stepToY = staff === 'treble' ? trebleStepToY : bassStepToY;

  if (step < minLineStep) {
    for (let s = minLineStep - 2; s >= step; s -= 2) {
      const y = stepToY(s);
      group.appendChild(svgEl('line', { x1: x - 11, y1: y, x2: x + 11, y2: y, class: 'staff-ledger' }));
    }
  } else if (step > maxLineStep) {
    for (let s = maxLineStep + 2; s <= step; s += 2) {
      const y = stepToY(s);
      group.appendChild(svgEl('line', { x1: x - 11, y1: y, x2: x + 11, y2: y, class: 'staff-ledger' }));
    }
  }
}

/**
 * Renders the Grand Staff into `container`.
 *
 * state = {
 *   keyId: string,
 *   chords: Array<{ numeral: string, voicing: { bass, tenor, alto, soprano }, structure?: string }>,
 *   activeChordIndex?: number,      // for playback highlight
 *   editableChordIndex?: number,    // e.g. 1 in Sandbox / Drills
 *   editableVoices?: string[],      // e.g. ['tenor','alto','soprano']
 *   activeVoice?: string,           // 'soprano'|'alto'|'tenor'|'bass'
 *   validation?: object,            // result from validateProgression
 *   showArrows?: boolean,           // default true when 2+ chords
 *   showHints?: boolean,            // directional ↑/↓/→ guide arrows on Chord 0
 *   hintDirections?: object,        // { tenor: 'up'|'down'|'same', ... }
 *   highlightPair?: string[] | null // e.g. ['bass','tenor']
 *   bassOnlyIndices?: number[],     // chord indices where only bass is shown (Identify/Part-write)
 * }
 */
export function renderGrandStaff(container, state, callbacks = {}) {
  container.innerHTML = '';

  const key = getKey(state.keyId);
  const chords = state.chords ?? [];
  const sigCount = key.sigCount;
  const sigWidth = sigCount * 13 + (sigCount > 0 ? 10 : 0);

  const leftPad = 24;
  const clefX = leftPad + 16;
  const sigStartX = clefX + 34;
  const firstChordX = sigStartX + sigWidth + 62;
  const chordSpacing = chords.length <= 2 ? 210 : 152;
  const width = Math.max(540, firstChordX + Math.max(1, chords.length - 1) * chordSpacing + 95);
  const height = 278;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: `staff-svg${state.editableChordIndex !== undefined ? ' interactive' : ''}`,
    role: 'img',
    'aria-label': `Grand staff in ${key.name}`,
  });

  // 1. Piano brace + barlines + 5 treble & 5 bass lines
  const bracePath = `M ${leftPad - 4} 54 C ${leftPad - 15} 90, ${leftPad - 4} 118, ${leftPad - 15} 129 C ${leftPad - 4} 140, ${leftPad - 15} 168, ${leftPad - 4} 204`;
  svg.appendChild(
    svgEl('path', {
      d: bracePath,
      fill: 'none',
      stroke: 'var(--ink)',
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    })
  );

  svg.appendChild(svgEl('line', { x1: leftPad, y1: 54, x2: leftPad, y2: 204, class: 'staff-barline' }));

  const endX = width - 22;
  for (let i = 0; i < 5; i++) {
    const ty = 54 + i * 12;
    const by = 156 + i * 12;
    svg.appendChild(svgEl('line', { x1: leftPad, y1: ty, x2: endX, y2: ty, class: 'staff-line' }));
    svg.appendChild(svgEl('line', { x1: leftPad, y1: by, x2: endX, y2: by, class: 'staff-line' }));
  }

  // Closing double barline
  svg.appendChild(svgEl('line', { x1: endX - 5, y1: 54, x2: endX - 5, y2: 204, class: 'staff-line' }));
  svg.appendChild(svgEl('line', { x1: endX, y1: 54, x2: endX, y2: 204, class: 'staff-barline', 'stroke-width': 2.6 }));

  // 2. Vector Treble & Bass Clefs
  svg.appendChild(
    svgEl(
      'text',
      {
        x: clefX - 4,
        y: 102,
        class: 'staff-clef',
        'font-family': 'STIX Two Text, Georgia, serif',
        'font-size': '62',
      },
      '𝄞'
    )
  );
  svg.appendChild(
    svgEl(
      'text',
      {
        x: clefX - 2,
        y: 196,
        class: 'staff-clef',
        'font-family': 'STIX Two Text, Georgia, serif',
        'font-size': '48',
      },
      '𝄢'
    )
  );

  // 3. Key Signature
  const sharpTrebleSteps = [38, 35]; // F5, C5
  const sharpBassSteps = [24, 21];   // F3, C3
  const flatTrebleSteps = [34, 37];  // B4, E5
  const flatBassSteps = [20, 23];    // B2, E3

  for (let i = 0; i < sigCount; i++) {
    const sx = sigStartX + i * 13;
    const symbol = key.sigType === 'sharp' ? '♯' : '♭';
    const tStep = key.sigType === 'sharp' ? sharpTrebleSteps[i] : flatTrebleSteps[i];
    const bStep = key.sigType === 'sharp' ? sharpBassSteps[i] : flatBassSteps[i];
    svg.appendChild(svgEl('text', { x: sx, y: trebleStepToY(tStep) + 6, class: 'staff-accidental' }, symbol));
    svg.appendChild(svgEl('text', { x: sx, y: bassStepToY(bStep) + 6, class: 'staff-accidental' }, symbol));
  }

  // Compute chord X positions
  const chordXs = chords.map((_, idx) => firstChordX + idx * chordSpacing);

  // 4. Voice-Leading Arrows & Common-Tone Ties (drawn underneath noteheads)
  const showArrows = state.showArrows ?? chords.length >= 2;
  if (showArrows && chords.length >= 2 && state.validation) {
    const val = state.validation;
    const x1 = chordXs[0];
    const x2 = chordXs[1];
    const arrowLayer = svgEl('g', { class: 'arrow-layer' });

    for (const v of ['soprano', 'alto', 'tenor', 'bass']) {
      const vm = val.voiceMotions?.[v];
      if (!vm || !chords[0].voicing[v] || !chords[1].voicing[v]) continue;

      const y1 = voiceY(v, vm.from);
      const y2 = voiceY(v, vm.to);

      let color = 'var(--amber)';
      if (vm.isCommonTone) color = 'var(--teal)';
      else if (vm.generic <= 2) color = 'var(--green)';

      const hasVoiceError = val.errors.some(e => e.voices?.includes(v) && (e.code.includes('parallel') || e.code.includes('contrary') || e.code.includes('augmented') || e.code.includes('direct') || e.code.includes('unresolved')));
      if (hasVoiceError) color = 'var(--crimson)';

      const startX = x1 + 17;
      const endArrowX = x2 - 19;

      arrowLayer.appendChild(
        svgEl('line', {
          x1: startX,
          y1,
          x2: endArrowX,
          y2,
          stroke: color,
          'stroke-width': vm.isCommonTone ? 2 : 2.1,
          'stroke-dasharray': vm.isCommonTone ? '5 4' : null,
          opacity: 0.85,
        })
      );

      // Arrowhead if not common tone
      if (!vm.isCommonTone) {
        const angle = Math.atan2(y2 - y1, endArrowX - startX);
        const ax1 = endArrowX - 7 * Math.cos(angle - 0.45);
        const ay1 = y2 - 7 * Math.sin(angle - 0.45);
        const ax2 = endArrowX - 7 * Math.cos(angle + 0.45);
        const ay2 = y2 - 7 * Math.sin(angle + 0.45);
        arrowLayer.appendChild(
          svgEl('polygon', {
            points: `${endArrowX},${y2} ${ax1},${ay1} ${ax2},${ay2}`,
            fill: color,
          })
        );
      }

      // Pill label near midpoint
      const midX = (startX + endArrowX) / 2 + (v === 'alto' || v === 'tenor' ? 14 : -14);
      const midY = (y1 + y2) / 2;
      const pillText = vm.isCommonTone ? '→' : vm.genericLabel;
      arrowLayer.appendChild(
        svgEl('rect', {
          x: midX - 18,
          y: midY - 9,
          width: 36,
          height: 16,
          rx: 5,
          fill: 'var(--surface)',
          stroke: color,
          'stroke-width': 1.1,
        })
      );
      arrowLayer.appendChild(
        svgEl(
          'text',
          {
            x: midX,
            y: midY + 3,
            fill: color,
            'font-size': '10.5',
            'font-weight': '700',
            'text-anchor': 'middle',
            'font-family': 'var(--font-sans)',
          },
          pillText
        )
      );
    }

    // Bass-interval callout pill at bottom between Chord 1 and 2
    if (val.motion) {
      const bx = (x1 + x2) / 2;
      const by = 248;
      arrowLayer.appendChild(
        svgEl('rect', {
          x: bx - 68,
          y: by - 12,
          width: 136,
          height: 20,
          rx: 10,
          fill: 'var(--navy-soft)',
          stroke: 'var(--navy)',
          'stroke-width': 1,
        })
      );
      arrowLayer.appendChild(
        svgEl(
          'text',
          {
            x: bx,
            y: by + 2,
            fill: 'var(--navy)',
            'font-size': '11',
            'font-weight': '700',
            'text-anchor': 'middle',
          },
          `${val.motion.bassIntervalLabel} · ${val.motion.commonToneCount} common`
        )
      );
    }

    svg.appendChild(arrowLayer);
  }

  // 5. Render Chords
  const activeAlterations = new Map(); // key: `${letter}${octave}`, value: accidental

  chords.forEach((chord, idx) => {
    const cx = chordXs[idx];
    const chordGroup = svgEl('g', { class: 'chord-group' });
    const isBassOnly = state.bassOnlyIndices?.includes(idx);
    const isPlaying = state.activeChordIndex === idx;

    if (isPlaying) {
      chordGroup.appendChild(
        svgEl('rect', {
          x: cx - 32,
          y: 36,
          width: 64,
          height: 186,
          rx: 8,
          fill: 'var(--navy-soft)',
          opacity: 0.65,
        })
      );
    }

    // Close/Open badge above chord
    if (chord.structure && !isBassOnly) {
      chordGroup.appendChild(
        svgEl(
          'text',
          { x: cx, y: 26, class: 'staff-sublabel' },
          chord.structure.toUpperCase()
        )
      );
    }

    const voicesToDraw = isBassOnly ? ['bass'] : ['bass', 'tenor', 'alto', 'soprano'];
    const voicing = chord.voicing;

    // Collision offsets for 2nds / unisons on each staff
    const offsets = { bass: 0, tenor: 0, alto: 0, soprano: 0 };
    if (!isBassOnly && voicing.soprano && voicing.alto) {
      if (Math.abs(diatonicStep(voicing.soprano) - diatonicStep(voicing.alto)) <= 1) {
        offsets.alto = 12;
      }
    }
    if (!isBassOnly && voicing.tenor && voicing.bass) {
      if (Math.abs(diatonicStep(voicing.tenor) - diatonicStep(voicing.bass)) <= 1) {
        offsets.bass = 12;
      }
    }

    for (const v of voicesToDraw) {
      const p = voicing[v];
      if (!p) continue;
      const staff = voiceToStaff(v);
      const step = diatonicStep(p);
      const nx = cx + offsets[v];
      const ny = staff === 'treble' ? trebleStepToY(step) : bassStepToY(step);

      drawLedgerLines(chordGroup, nx, step, staff);

      // Accidental check against key signature + active measure alterations
      const altKey = `${p.letter}${p.octave}`;
      const sigAcc = getKeySignatureAccidental(state.keyId, p.letter);
      const prevAcc = activeAlterations.has(altKey) ? activeAlterations.get(altKey) : sigAcc;
      if (p.accidental !== prevAcc) {
        const sym = p.accidental === 0 ? '♮' : formatAccidental(p.accidental);
        chordGroup.appendChild(
          svgEl('text', { x: cx - 19, y: ny + 6, class: 'staff-accidental' }, sym)
        );
        activeAlterations.set(altKey, p.accidental);
      }

      // Notehead styling
      const isEditable = state.editableChordIndex === idx && (state.editableVoices?.includes(v) ?? true);
      const isActiveVoice = isEditable && state.activeVoice === v;
      const isHighlightedErr = state.highlightPair?.includes(v) && idx === 1;
      const isCommon = state.validation?.voiceMotions?.[v]?.isCommonTone;

      let headClass = 'staff-notehead';
      if (isActiveVoice) headClass += ' active-voice';
      else if (isHighlightedErr) headClass += ' error-note';
      else if (isCommon && idx === 1) headClass += ' common-tone';

      // Stem direction: S↑, A↓, T↑, B↓
      const stemUp = v === 'soprano' || v === 'tenor';
      const stemX = stemUp ? nx + 5.8 : nx - 5.8;
      const stemY2 = stemUp ? ny - 32 : ny + 32;
      chordGroup.appendChild(svgEl('line', { x1: stemX, y1: ny, x2: stemX, y2: stemY2, class: 'staff-stem' }));

      chordGroup.appendChild(
        svgEl('ellipse', {
          cx: nx,
          cy: ny,
          rx: 6.4,
          ry: 4.5,
          transform: `rotate(-18 ${nx} ${ny})`,
          class: headClass,
          'data-chord': idx,
          'data-voice': v,
        })
      );

      // Voice tag on Chord 0 or editable chord
      if (idx === 0 || isActiveVoice) {
        const labelX = stemUp ? nx - 14 : nx + 14;
        chordGroup.appendChild(
          svgEl(
            'text',
            {
              x: labelX,
              y: ny + 3,
              'font-size': '9.5',
              'font-weight': '700',
              fill: isActiveVoice ? 'var(--navy)' : 'var(--ink-dim)',
              'text-anchor': 'middle',
            },
            v[0].toUpperCase()
          )
        );
      }

      // Directional hint arrows beside Chord 0
      if (idx === 0 && state.showHints && state.hintDirections?.[v]) {
        const dir = state.hintDirections[v];
        const arrowChar = dir === 'up' ? '↑' : dir === 'down' ? '↓' : '→';
        const hintColor = dir === 'same' ? 'var(--teal)' : 'var(--navy)';
        chordGroup.appendChild(
          svgEl(
            'text',
            {
              x: cx + 22,
              y: ny + 4,
              fill: hintColor,
              'font-size': '14',
              'font-weight': '800',
            },
            arrowChar
          )
        );
      }
    }

    // Roman numeral underneath
    chordGroup.appendChild(
      svgEl('text', { x: cx, y: 236, class: 'staff-roman' }, chord.numeral)
    );

    svg.appendChild(chordGroup);
  });

  // 6. Highlighted error bracket on Chord 2 (if user clicked an issue or parallel error exists)
  if (state.highlightPair?.length === 2 && chords[1]) {
    const [v1, v2] = state.highlightPair;
    const p1 = chords[1].voicing[v1];
    const p2 = chords[1].voicing[v2];
    if (p1 && p2) {
      const bx = chordXs[1] + 24;
      const y1 = voiceY(v1, p1);
      const y2 = voiceY(v2, p2);
      svg.appendChild(
        svgEl('path', {
          d: `M ${bx - 6} ${y1} L ${bx} ${y1} L ${bx} ${y2} L ${bx - 6} ${y2}`,
          fill: 'none',
          stroke: 'var(--crimson)',
          'stroke-width': 2.2,
        })
      );
    }
  }

  // 7. Interactive Ghost Notehead & Click Placement
  if (state.editableChordIndex !== undefined && callbacks.onPlaceNote) {
    const editIdx = state.editableChordIndex;
    const editX = chordXs[editIdx];
    const activeVoice = state.activeVoice ?? 'soprano';
    const targetStaff = voiceToStaff(activeVoice);

    const ghostGroup = svgEl('g', { class: 'staff-ghost', style: 'display:none' });
    const ghostHead = svgEl('ellipse', {
      cx: editX,
      cy: 0,
      rx: 6.4,
      ry: 4.5,
      fill: 'var(--navy)',
      transform: `rotate(-18 ${editX} 0)`,
    });
    const ghostLabel = svgEl('text', {
      x: editX + 16,
      y: 0,
      fill: 'var(--navy)',
      'font-size': '11',
      'font-weight': '700',
    });
    ghostGroup.appendChild(ghostHead);
    ghostGroup.appendChild(ghostLabel);
    svg.appendChild(ghostGroup);

    const pointerToPitch = evt => {
      const rect = svg.getBoundingClientRect();
      const scaleY = height / rect.height;
      const svgY = (evt.clientY - rect.top) * scaleY;
      const step = yToStep(svgY, targetStaff);
      const clampedStep = targetStaff === 'treble'
        ? Math.max(28, Math.min(41, step)) // C4 .. B5
        : Math.max(16, Math.min(28, step)); // E2 .. C4
      const pitch = fromDiatonicStep(clampedStep, 0);
      pitch.accidental = getKeySignatureAccidental(state.keyId, pitch.letter);
      // Use raised leading tone if Chord 2 is V in minor
      const targetNumeral = chords[editIdx]?.numeral;
      if (key.mode === 'minor' && targetNumeral === 'V') {
        const tonicIdx = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].indexOf(key.tonic);
        const ltLetter = ['C', 'D', 'E', 'F', 'G', 'A', 'B'][(tonicIdx + 6) % 7];
        if (pitch.letter === ltLetter) pitch.accidental += 1;
      }
      const snappedY = targetStaff === 'treble' ? trebleStepToY(clampedStep) : bassStepToY(clampedStep);
      return { pitch, snappedY };
    };

    svg.addEventListener('mousemove', evt => {
      const { pitch, snappedY } = pointerToPitch(evt);
      ghostGroup.style.display = '';
      ghostHead.setAttribute('cy', String(snappedY));
      ghostHead.setAttribute('transform', `rotate(-18 ${editX} ${snappedY})`);
      ghostLabel.setAttribute('y', String(snappedY + 4));
      ghostLabel.textContent = `${activeVoice[0].toUpperCase()}: ${formatPitch(pitch)}`;
    });

    svg.addEventListener('mouseleave', () => {
      ghostGroup.style.display = 'none';
    });

    svg.addEventListener('click', evt => {
      const { pitch } = pointerToPitch(evt);
      callbacks.onPlaceNote(editIdx, activeVoice, pitch);
    });
  }

  container.appendChild(svg);
}

/**
 * Renders a compact C2..G5 mini piano keyboard highlighting the given voicing.
 */
export function renderMiniPiano(container, voicing) {
  container.innerHTML = '';
  const activeMidis = new Set(
    Object.values(voicing ?? {})
      .filter(Boolean)
      .map(toMidi)
  );

  // White keys from C2 (36) to G5 (79) -> 26 white keys
  const whiteNotes = [];
  const blackNotes = [];
  const whiteOffsets = [0, 2, 4, 5, 7, 9, 11];
  const blackOffsets = [
    { semi: 1, pos: 0.68 },
    { semi: 3, pos: 1.72 },
    { semi: 6, pos: 3.68 },
    { semi: 8, pos: 4.7 },
    { semi: 10, pos: 5.72 },
  ];

  let wIdx = 0;
  for (let oct = 2; oct <= 5; oct++) {
    const baseMidi = (oct + 1) * 12;
    for (let i = 0; i < 7; i++) {
      if (oct === 5 && i > 4) break; // stop at G5
      const midi = baseMidi + whiteOffsets[i];
      whiteNotes.push({ midi, x: wIdx * 18 });
      wIdx += 1;
    }
    if (oct < 5) {
      for (const b of blackOffsets) {
        const octStartIdx = (oct - 2) * 7;
        blackNotes.push({ midi: baseMidi + b.semi, x: (octStartIdx + b.pos) * 18 });
      }
    } else {
      // C#5, D#5, F#5
      for (const b of blackOffsets.slice(0, 3)) {
        const octStartIdx = (oct - 2) * 7;
        blackNotes.push({ midi: baseMidi + b.semi, x: (octStartIdx + b.pos) * 18 });
      }
    }
  }

  const width = wIdx * 18 + 2;
  const svg = svgEl('svg', { viewBox: `0 0 ${width} 62`, class: 'piano-svg' });

  for (const w of whiteNotes) {
    const active = activeMidis.has(w.midi);
    svg.appendChild(
      svgEl('rect', {
        x: w.x + 1,
        y: 1,
        width: 17,
        height: 58,
        rx: 2,
        fill: active ? 'var(--navy-soft)' : '#ffffff',
        stroke: active ? 'var(--navy)' : '#b8b4aa',
        'stroke-width': active ? 1.8 : 1,
      })
    );
    if (active) {
      svg.appendChild(svgEl('circle', { cx: w.x + 9.5, cy: 48, r: 3.5, fill: 'var(--navy)' }));
    }
  }

  for (const b of blackNotes) {
    const active = activeMidis.has(b.midi);
    svg.appendChild(
      svgEl('rect', {
        x: b.x,
        y: 1,
        width: 11,
        height: 36,
        rx: 1.5,
        fill: active ? 'var(--teal)' : '#23262e',
        stroke: active ? 'var(--navy)' : '#14161b',
        'stroke-width': 1,
      })
    );
  }

  container.appendChild(svg);
}
