/**
 * Engraved SVG Grand Staff Renderer & Interactive SATB Editor
 * Inspired by musictheory.net's clean sheet-music presentation.
 */

import {
  LETTERS,
  buildTriad,
  diatonicStep,
  formatAccidental,
  formatPitch,
  fromDiatonicStep,
  getKey,
  getKeySignatureAccidental,
  sameLetterAcc,
  toMidi,
} from './theory.js';

const STEP_Y = 6;
const TREBLE_F5_STEP = 38; // F5
const TREBLE_F5_Y = 54;
const BASS_A3_STEP = 26;   // A3
const BASS_A3_Y = 186;     // Widened gap so Alto F3 (138) & Tenor G4 (150) never collide
export const STAFF_DIVIDER_Y = 144;

/**
 * Picks which editable voice in a chord should respond to a pointer at `svgY`.
 * Uses the Treble/Bass divider (y = 144) first, then nearest notehead Y.
 */
export function pickTargetVoiceForPoint(svgY, editableNotesForChord) {
  if (!editableNotesForChord || editableNotesForChord.length === 0) return 'soprano';
  const targetStaff = svgY < STAFF_DIVIDER_Y ? 'treble' : 'bass';
  const staffMatches = editableNotesForChord.filter(n => voiceToStaff(n.voice) === targetStaff);
  const pool = staffMatches.length > 0 ? staffMatches : editableNotesForChord;
  let best = pool[0];
  let bestDist = Math.abs(best.y - svgY);
  for (let i = 1; i < pool.length; i++) {
    const d = Math.abs(pool[i].y - svgY);
    if (d < bestDist) {
      best = pool[i];
      bestDist = d;
    }
  }
  return best.voice;
}

export const VOICE_STEP_BOUNDS = {
  soprano: [27, 40], // B3 .. G5 (textbook C4–G5)
  alto: [23, 37],    // E3 .. E5 (textbook F3–D5)
  tenor: [20, 33],   // B2 .. A4 (textbook C3–G4)
  bass: [15, 29],    // D2 .. D4 (textbook E2–C4)
};

export function formatKeyPrefix(keyId) {
  const key = getKey(keyId);
  const tonic = key.mode === 'minor' ? key.tonic.toLowerCase() : key.tonic.toUpperCase();
  return `${tonic}${formatAccidental(key.acc)}:`;
}

export function stepToPitchInKey(step, keyId, numeral = null) {
  const key = getKey(keyId);
  const pitch = fromDiatonicStep(step, 0);
  pitch.accidental = getKeySignatureAccidental(keyId, pitch.letter);
  if (key.mode === 'minor' && numeral === 'V') {
    const tonicIdx = LETTERS.indexOf(key.tonic);
    const ltLetter = LETTERS[(tonicIdx + 6) % 7];
    if (pitch.letter === ltLetter) pitch.accidental += 1;
  }
  return pitch;
}

function midiToPitchInKey(midi, keyId, numeral = null) {
  for (let step = 15; step <= 40; step++) {
    const p = stepToPitchInKey(step, keyId, numeral);
    if (toMidi(p) === midi) return p;
  }
  const key = getKey(keyId);
  const sharpNames = [
    ['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0],
    ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0],
  ];
  const flatNames = [
    ['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0],
    ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0],
  ];
  const [letter, acc] = (key.sigType === 'flat' ? flatNames : sharpNames)[((midi % 12) + 12) % 12];
  return { letter, accidental: acc, octave: Math.floor(midi / 12) - 1 };
}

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
  const height = 314;

  const isAnyEditable = state.editableChordIndex !== undefined || (state.editableChordIndices?.length > 0);
  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: `staff-svg${isAnyEditable ? ' interactive' : ''}`,
    role: 'img',
    'aria-label': `Grand staff in ${key.name}`,
  });

  // 1. Piano brace + barlines + 5 treble & 5 bass lines
  const bracePath = `M ${leftPad - 4} 54 C ${leftPad - 15} 95, ${leftPad - 4} 131, ${leftPad - 15} 144 C ${leftPad - 4} 157, ${leftPad - 4} 193, ${leftPad - 4} 234`;
  svg.appendChild(
    svgEl('path', {
      d: bracePath,
      fill: 'none',
      stroke: 'var(--ink)',
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    })
  );

  svg.appendChild(svgEl('line', { x1: leftPad, y1: 54, x2: leftPad, y2: 234, class: 'staff-barline' }));

  const endX = width - 22;
  for (let i = 0; i < 5; i++) {
    const ty = 54 + i * 12;
    const by = 186 + i * 12;
    svg.appendChild(svgEl('line', { x1: leftPad, y1: ty, x2: endX, y2: ty, class: 'staff-line' }));
    svg.appendChild(svgEl('line', { x1: leftPad, y1: by, x2: endX, y2: by, class: 'staff-line' }));
  }

  // Closing double barline
  svg.appendChild(svgEl('line', { x1: endX - 5, y1: 54, x2: endX - 5, y2: 234, class: 'staff-line' }));
  svg.appendChild(svgEl('line', { x1: endX, y1: 54, x2: endX, y2: 234, class: 'staff-barline', 'stroke-width': 2.6 }));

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
        y: 226,
        class: 'staff-clef',
        'font-family': 'STIX Two Text, Georgia, serif',
        'font-size': '48',
      },
      '𝄢'
    )
  );

  // 3. Key Badge (top-left) & Key Signature
  const isMinor = key.mode === 'minor';
  const badgeText = `Key: ${key.name}`;
  const badgeW = Math.max(92, badgeText.length * 7.2 + 18);
  svg.appendChild(
    svgEl('rect', {
      x: leftPad,
      y: 2,
      width: badgeW,
      height: 18,
      rx: 9,
      fill: isMinor ? 'var(--amber-soft)' : 'var(--navy-soft)',
      stroke: isMinor ? 'var(--amber)' : 'var(--navy)',
      'stroke-width': 1,
    })
  );
  svg.appendChild(
    svgEl(
      'text',
      {
        x: leftPad + badgeW / 2,
        y: 14.5,
        fill: isMinor ? 'var(--amber)' : 'var(--navy)',
        'font-size': '10.5',
        'font-weight': '700',
        'text-anchor': 'middle',
      },
      badgeText
    )
  );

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

  // Textbook Roman-numeral key prefix (e.g., "a:" or "C:")
  if (chords.length > 0) {
    svg.appendChild(
      svgEl(
        'text',
        {
          x: firstChordX - 48,
          y: 270,
          class: 'staff-roman',
          'text-anchor': 'end',
          fill: isMinor ? 'var(--amber)' : 'var(--ink-muted)',
        },
        formatKeyPrefix(state.keyId)
      )
    );
  }

  // 4. Voice-Leading Arrows & Common-Tone Ties (drawn underneath noteheads)
  const [valIdx1, valIdx2] = state.validationPairIndices ?? [0, 1];
  const showArrows = state.showArrows ?? chords.length >= 2;
  if (showArrows && chords.length >= 2 && state.validation && chords[valIdx1] && chords[valIdx2]) {
    const val = state.validation;
    const x1 = chordXs[valIdx1];
    const x2 = chordXs[valIdx2];
    const arrowLayer = svgEl('g', { class: 'arrow-layer' });

    for (const v of ['soprano', 'alto', 'tenor', 'bass']) {
      const vm = val.voiceMotions?.[v];
      if (!vm || !chords[valIdx1].voicing[v] || !chords[valIdx2].voicing[v]) continue;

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
      const by = 290;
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
  const editableNotes = [];

  chords.forEach((chord, idx) => {
    const cx = chordXs[idx];
    const chordGroup = svgEl('g', { class: 'chord-group' });
    const isBassOnly = state.bassOnlyIndices?.includes(idx);
    const isPlaying = state.activeChordIndex === idx;

    const isEditableChord =
      state.editableChordIndex === idx || (state.editableChordIndices?.includes(idx) ?? false);

    if (isEditableChord && !isBassOnly) {
      chordGroup.appendChild(
        svgEl('rect', {
          x: cx - 36,
          y: 34,
          width: 72,
          height: 218,
          rx: 8,
          class: 'editable-lane',
        })
      );
    }

    if (isPlaying) {
      chordGroup.appendChild(
        svgEl('rect', {
          x: cx - 32,
          y: 36,
          width: 64,
          height: 216,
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

    const drawnAccYs = [];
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
        const collidesAcc = drawnAccYs.some(ay => Math.abs(ay - ny) < 14);
        const accX = collidesAcc ? cx - 31 : cx - 19;
        drawnAccYs.push(ny);
        chordGroup.appendChild(
          svgEl('text', { x: accX, y: ny + 6, class: 'staff-accidental' }, sym)
        );
        activeAlterations.set(altKey, p.accidental);
      }

      // Notehead styling
      const isEditable = isEditableChord && (state.editableVoices?.includes(v) ?? true);
      const isActiveVoice = state.editableChordIndex === idx && isEditable && state.activeVoice === v;
      const isHighlightedErr = state.highlightPair?.includes(v) && idx === valIdx2;
      const isCommon = state.validation?.voiceMotions?.[v]?.isCommonTone;

      let headClass = 'staff-notehead';
      if (isActiveVoice) headClass += ' active-voice';
      else if (isHighlightedErr) headClass += ' error-note';
      else if (isCommon && idx === valIdx2) headClass += ' common-tone';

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

      if (isEditable && callbacks.onPlaceNote) {
        editableNotes.push({ chordIdx: idx, voice: v, x: nx, y: ny, pitch: p });
      }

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

      // Directional hint arrows beside Chord 0 (or valIdx1)
      if (idx === valIdx1 && state.showHints && state.hintDirections?.[v]) {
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
      svgEl('text', { x: cx, y: 270, class: 'staff-roman' }, chord.numeral)
    );

    svg.appendChild(chordGroup);
  });

  // 6. Highlighted error bracket on target chord (if user clicked an issue or parallel error exists)
  if (state.highlightPair?.length === 2 && chords[valIdx2]) {
    const [v1, v2] = state.highlightPair;
    const p1 = chords[valIdx2].voicing[v1];
    const p2 = chords[valIdx2].voicing[v2];
    if (p1 && p2) {
      const bx = chordXs[valIdx2] + 24;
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

  // 7. Direct Hover-on-Notehead + Dragging + Smart Empty-Space Click Placement
  if (isAnyEditable && callbacks.onPlaceNote) {
    const editableChordList = state.editableChordIndices?.length
      ? state.editableChordIndices
      : [state.editableChordIndex];

    const hoverGroup = svgEl('g', { class: 'staff-hover', style: 'display:none', 'pointer-events': 'none' });
    const ghostGroup = svgEl('g', { class: 'staff-ghost', style: 'display:none', 'pointer-events': 'none' });
    svg.appendChild(hoverGroup);
    svg.appendChild(ghostGroup);

    const clientToSvg = evt => {
      const rect = svg.getBoundingClientRect();
      return {
        svgX: ((evt.clientX - rect.left) * width) / rect.width,
        svgY: ((evt.clientY - rect.top) * height) / rect.height,
      };
    };

    const findNearestEditableNote = (svgX, svgY) => {
      let best = null;
      let bestDist = 22; // 22px hit radius around notehead
      for (const n of editableNotes) {
        const d = Math.hypot(n.x - svgX, n.y - svgY);
        if (d < bestDist) {
          best = n;
          bestDist = d;
        }
      }
      return best;
    };

    const findEditableChordAtX = svgX => {
      let bestIdx = null;
      let bestDx = 75;
      for (const cIdx of editableChordList) {
        const dx = Math.abs(chordXs[cIdx] - svgX);
        if (dx < bestDx) {
          bestIdx = cIdx;
          bestDx = dx;
        }
      }
      return bestIdx;
    };

    const drawHoverHalo = note => {
      hoverGroup.innerHTML = '';
      hoverGroup.style.display = '';
      hoverGroup.appendChild(
        svgEl('circle', {
          cx: note.x,
          cy: note.y,
          r: 11,
          class: 'hover-halo',
        })
      );
      hoverGroup.appendChild(
        svgEl(
          'text',
          { x: note.x, y: note.y - 14, fill: 'var(--navy)', 'font-size': '9', 'text-anchor': 'middle' },
          '▲'
        )
      );
      hoverGroup.appendChild(
        svgEl(
          'text',
          { x: note.x, y: note.y + 21, fill: 'var(--navy)', 'font-size': '9', 'text-anchor': 'middle' },
          '▼'
        )
      );
      const vName = note.voice[0].toUpperCase() + note.voice.slice(1);
      const pillText = `${vName} · ${formatPitch(note.pitch)}`;
      const pillW = Math.max(76, pillText.length * 6.5 + 14);
      hoverGroup.appendChild(
        svgEl('rect', {
          x: note.x + 14,
          y: note.y - 10,
          width: pillW,
          height: 20,
          rx: 5,
          fill: 'var(--surface)',
          stroke: 'var(--navy)',
          'stroke-width': 1.2,
        })
      );
      hoverGroup.appendChild(
        svgEl(
          'text',
          {
            x: note.x + 14 + pillW / 2,
            y: note.y + 4,
            fill: 'var(--navy)',
            'font-size': '11',
            'font-weight': '700',
            'text-anchor': 'middle',
          },
          pillText
        )
      );
    };

    const drawPreview = (x, step, voice, chordIdx, isDragging) => {
      const targetStaff = voiceToStaff(voice);
      const [minStep, maxStep] = VOICE_STEP_BOUNDS[voice];
      const clampedStep = Math.max(minStep, Math.min(maxStep, step));
      const numeral = chords[chordIdx]?.numeral;
      const pitch = stepToPitchInKey(clampedStep, state.keyId, numeral);
      const snappedY = targetStaff === 'treble' ? trebleStepToY(clampedStep) : bassStepToY(clampedStep);

      ghostGroup.innerHTML = '';
      ghostGroup.style.display = '';
      ghostGroup.style.opacity = isDragging ? '0.96' : '0.52';

      drawLedgerLines(ghostGroup, x, clampedStep, targetStaff);

      const sigAcc = getKeySignatureAccidental(state.keyId, pitch.letter);
      if (pitch.accidental !== sigAcc) {
        const sym = pitch.accidental === 0 ? '♮' : formatAccidental(pitch.accidental);
        ghostGroup.appendChild(svgEl('text', { x: x - 19, y: snappedY + 6, class: 'staff-accidental' }, sym));
      }

      const stemUp = voice === 'soprano' || voice === 'tenor';
      const stemX = stemUp ? x + 5.8 : x - 5.8;
      const stemY2 = stemUp ? snappedY - 32 : snappedY + 32;
      ghostGroup.appendChild(svgEl('line', { x1: stemX, y1: snappedY, x2: stemX, y2: stemY2, stroke: 'var(--navy)', 'stroke-width': 1.6 }));

      ghostGroup.appendChild(
        svgEl('ellipse', {
          cx: x,
          cy: snappedY,
          rx: 6.4,
          ry: 4.5,
          fill: 'var(--surface)',
          stroke: 'var(--navy)',
          'stroke-width': 2.2,
          transform: `rotate(-18 ${x} ${snappedY})`,
        })
      );

      const vName = voice[0].toUpperCase() + voice.slice(1);
      let label = `${vName} · ${formatPitch(pitch)}`;
      if (state.showChordToneCue && numeral) {
        try {
          const triad = buildTriad(state.keyId, numeral);
          if (triad.members.some(m => sameLetterAcc(pitch, m))) label += ' ✓';
        } catch {}
      }
      ghostGroup.appendChild(
        svgEl(
          'text',
          {
            x: x + 15,
            y: snappedY + 4,
            fill: 'var(--navy)',
            'font-size': '11.5',
            'font-weight': '700',
          },
          label
        )
      );

      return { pitch, clampedStep };
    };

    let dragState = null;

    svg.addEventListener('pointerdown', evt => {
      const { svgX, svgY } = clientToSvg(evt);
      const hit = findNearestEditableNote(svgX, svgY);
      if (!hit) return;
      evt.preventDefault();
      const origStep = diatonicStep(hit.pitch);
      dragState = {
        cIdx: hit.chordIdx,
        voice: hit.voice,
        x: hit.x,
        origStep,
        lastStep: origStep,
        lastPitch: hit.pitch,
        moved: false,
      };
      hoverGroup.style.display = 'none';
      svg.classList.add('dragging');
      svg.style.cursor = 'grabbing';
      if (svg.setPointerCapture) svg.setPointerCapture(evt.pointerId);
      drawPreview(hit.x, origStep, hit.voice, hit.chordIdx, true);
    });

    svg.addEventListener('pointermove', evt => {
      const { svgX, svgY } = clientToSvg(evt);

      if (dragState) {
        const rawStep = yToStep(svgY, voiceToStaff(dragState.voice));
        const { pitch, clampedStep } = drawPreview(dragState.x, rawStep, dragState.voice, dragState.cIdx, true);
        if (clampedStep !== dragState.lastStep) {
          dragState.moved = true;
          dragState.lastStep = clampedStep;
          dragState.lastPitch = pitch;
          callbacks.onPreviewNote?.(pitch);
        }
        return;
      }

      const hoveredNote = findNearestEditableNote(svgX, svgY);
      if (hoveredNote) {
        ghostGroup.style.display = 'none';
        svg.style.cursor = 'grab';
        drawHoverHalo(hoveredNote);
        callbacks.onHoverVoice?.(hoveredNote.chordIdx, hoveredNote.voice);
        return;
      }

      hoverGroup.style.display = 'none';
      const chordIdx = findEditableChordAtX(svgX);
      if (chordIdx === null) {
        ghostGroup.style.display = 'none';
        svg.style.cursor = 'default';
        return;
      }

      const notesInChord = editableNotes.filter(n => n.chordIdx === chordIdx);
      const targetVoice = pickTargetVoiceForPoint(svgY, notesInChord);
      svg.style.cursor = 'pointer';
      callbacks.onHoverVoice?.(chordIdx, targetVoice);
      const rawStep = yToStep(svgY, voiceToStaff(targetVoice));
      drawPreview(chordXs[chordIdx], rawStep, targetVoice, chordIdx, false);
    });

    const finishDrag = evt => {
      if (!dragState) return;
      const d = dragState;
      dragState = null;
      svg.classList.remove('dragging');
      svg.style.cursor = 'grab';
      ghostGroup.style.display = 'none';
      if (svg.hasPointerCapture?.(evt.pointerId)) {
        svg.releasePointerCapture(evt.pointerId);
      }
      if (d.moved && d.lastPitch) {
        callbacks.onPlaceNote(d.cIdx, d.voice, d.lastPitch);
      } else {
        callbacks.onSelectVoice?.(d.cIdx, d.voice);
        if (d.lastPitch) callbacks.onPreviewNote?.(d.lastPitch);
      }
    };

    svg.addEventListener('pointerup', finishDrag);
    svg.addEventListener('pointercancel', finishDrag);

    svg.addEventListener('mouseleave', () => {
      if (!dragState) {
        hoverGroup.style.display = 'none';
        ghostGroup.style.display = 'none';
        svg.style.cursor = 'default';
      }
    });

    svg.addEventListener('click', evt => {
      const { svgX, svgY } = clientToSvg(evt);
      if (findNearestEditableNote(svgX, svgY)) return;
      const chordIdx = findEditableChordAtX(svgX);
      if (chordIdx === null) return;
      const notesInChord = editableNotes.filter(n => n.chordIdx === chordIdx);
      const targetVoice = pickTargetVoiceForPoint(svgY, notesInChord);
      const rawStep = yToStep(svgY, voiceToStaff(targetVoice));
      const { pitch } = drawPreview(chordXs[chordIdx], rawStep, targetVoice, chordIdx, false);
      callbacks.onPlaceNote(chordIdx, targetVoice, pitch);
    });
  }

  container.appendChild(svg);
}

/**
 * Renders a compact C2..G5 mini piano keyboard highlighting the given voicing.
 */
export function renderMiniPiano(container, voicing, options = {}) {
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
    const rect = svgEl('rect', {
      x: w.x + 1,
      y: 1,
      width: 17,
      height: 58,
      rx: 2,
      class: options.onKeyClick ? 'piano-key' : null,
      fill: active ? 'var(--navy-soft)' : '#ffffff',
      stroke: active ? 'var(--navy)' : '#b8b4aa',
      'stroke-width': active ? 1.8 : 1,
    });
    if (options.onKeyClick && options.keyId) {
      rect.addEventListener('click', () => options.onKeyClick(midiToPitchInKey(w.midi, options.keyId, options.numeral)));
    }
    svg.appendChild(rect);
    if (active) {
      svg.appendChild(svgEl('circle', { cx: w.x + 9.5, cy: 48, r: 3.5, fill: 'var(--navy)', 'pointer-events': 'none' }));
    }
  }

  for (const b of blackNotes) {
    const active = activeMidis.has(b.midi);
    const rect = svgEl('rect', {
      x: b.x,
      y: 1,
      width: 11,
      height: 36,
      rx: 1.5,
      class: options.onKeyClick ? 'piano-key' : null,
      fill: active ? 'var(--teal)' : '#23262e',
      stroke: active ? 'var(--navy)' : '#14161b',
      'stroke-width': 1,
    });
    if (options.onKeyClick && options.keyId) {
      rect.addEventListener('click', () => options.onKeyClick(midiToPitchInKey(b.midi, options.keyId, options.numeral)));
    }
    svg.appendChild(rect);
  }

  container.appendChild(svg);
}
