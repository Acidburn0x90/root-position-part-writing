/**
 * Tonal Harmony (9th Ed., Chapters 5–6) SATB Root-Position Validator & Auto-Solver.
 */

import {
  buildTriad,
  classifyRootMotion,
  diatonicStep,
  formatPitch,
  formatPitchClass,
  fromDiatonicStep,
  genericInterval,
  getKey,
  getKeySignatureAccidental,
  getLeadingTone,
  intervalInfo,
  sameLetterAcc,
  samePitch,
  signedSemitones,
  signedSteps,
  toMidi,
} from './theory.js';

export const VOICES = ['bass', 'tenor', 'alto', 'soprano'];
export const UPPER_VOICES = ['tenor', 'alto', 'soprano'];

export const VOICE_LABELS = {
  bass: 'Bass',
  tenor: 'Tenor',
  alto: 'Alto',
  soprano: 'Soprano',
};

export const VOICE_RANGES = {
  soprano: { min: 60, max: 79, minLabel: 'C4', maxLabel: 'G5' },
  alto:    { min: 53, max: 74, minLabel: 'F3', maxLabel: 'D5' },
  tenor:   { min: 48, max: 67, minLabel: 'C3', maxLabel: 'G4' },
  bass:    { min: 40, max: 60, minLabel: 'E2', maxLabel: 'C4' },
};

function makeDiag(severity, code, message, voices = []) {
  return { severity, code, message, voices };
}

/**
 * Validates a single SATB root-position chord against Tonal Harmony Ch. 5–6 rules.
 */
export function validateChord(keyId, numeral, voicing, options = {}) {
  const triad = buildTriad(keyId, numeral);
  const lt = getLeadingTone(keyId);
  const errors = [];
  const warnings = [];
  const infos = [];

  // 1. Vocal ranges
  for (const v of VOICES) {
    const p = voicing[v];
    if (!p) {
      errors.push(makeDiag('error', 'missing-voice', `${VOICE_LABELS[v]} is missing.`, [v]));
      continue;
    }
    const midi = toMidi(p);
    const range = VOICE_RANGES[v];
    if (midi < range.min || midi > range.max) {
      errors.push(
        makeDiag(
          'error',
          'range',
          `${VOICE_LABELS[v]} (${formatPitch(p)}) is outside textbook range (${range.minLabel}–${range.maxLabel}).`,
          [v]
        )
      );
    }
  }

  if (errors.some(e => e.code === 'missing-voice')) {
    return { valid: false, errors, warnings, infos, structure: 'unknown', triad };
  }

  // 2. Root in bass & chord membership
  if (!sameLetterAcc(voicing.bass, triad.root)) {
    errors.push(
      makeDiag(
        'error',
        'bass-not-root',
        `Root-position ${numeral} requires ${formatPitchClass(triad.root)} in the Bass (found ${formatPitchClass(voicing.bass)}).`,
        ['bass']
      )
    );
  }

  for (const v of VOICES) {
    const p = voicing[v];
    if (!triad.members.some(m => sameLetterAcc(p, m))) {
      errors.push(
        makeDiag(
          'error',
          'non-chord-tone',
          `${VOICE_LABELS[v]} (${formatPitch(p)}) is not a member of ${numeral} (${triad.members.map(formatPitchClass).join('–')}).`,
          [v]
        )
      );
    }
  }

  // 3. Voice crossing (B <= T <= A <= S)
  const pairs = [
    ['bass', 'tenor'],
    ['tenor', 'alto'],
    ['alto', 'soprano'],
  ];
  for (const [low, high] of pairs) {
    if (toMidi(voicing[low]) > toMidi(voicing[high])) {
      errors.push(
        makeDiag(
          'error',
          'voice-crossing',
          `Voice crossing: ${VOICE_LABELS[low]} (${formatPitch(voicing[low])}) is higher than ${VOICE_LABELS[high]} (${formatPitch(voicing[high])}).`,
          [low, high]
        )
      );
    }
  }

  // 4. Upper-voice spacing (S-A <= 8ve, A-T <= 8ve; T-B unrestricted)
  if (toMidi(voicing.soprano) - toMidi(voicing.alto) > 12) {
    errors.push(
      makeDiag(
        'error',
        'spacing-sa',
        `Spacing > octave between Soprano (${formatPitch(voicing.soprano)}) and Alto (${formatPitch(voicing.alto)}).`,
        ['alto', 'soprano']
      )
    );
  }
  if (toMidi(voicing.alto) - toMidi(voicing.tenor) > 12) {
    errors.push(
      makeDiag(
        'error',
        'spacing-at',
        `Spacing > octave between Alto (${formatPitch(voicing.alto)}) and Tenor (${formatPitch(voicing.tenor)}).`,
        ['tenor', 'alto']
      )
    );
  }

  // 5. Close vs Open structure
  const sToT = toMidi(voicing.soprano) - toMidi(voicing.tenor);
  const structure = sToT < 12 ? 'close' : 'open';

  // 6. Completeness & doubling
  const counts = { root: 0, third: 0, fifth: 0 };
  let ltCount = 0;
  for (const v of VOICES) {
    const p = voicing[v];
    if (sameLetterAcc(p, triad.root)) counts.root += 1;
    else if (sameLetterAcc(p, triad.third)) counts.third += 1;
    else if (sameLetterAcc(p, triad.fifth)) counts.fifth += 1;
    if (sameLetterAcc(p, lt)) ltCount += 1;
  }

  if (ltCount > 1) {
    errors.push(
      makeDiag(
        'error',
        'doubled-leading-tone',
        `Never double the leading tone (${formatPitchClass(lt)}).`,
        VOICES.filter(v => sameLetterAcc(voicing[v], lt))
      )
    );
  }

  const isIncompleteTonic =
    options.allowIncompleteTonic &&
    triad.isTonic &&
    counts.root === 3 &&
    counts.third === 1 &&
    counts.fifth === 0;

  if (counts.third === 0) {
    errors.push(
      makeDiag(
        'error',
        'missing-third',
        `Chord ${numeral} is missing its 3rd (${formatPitchClass(triad.third)}).`,
        UPPER_VOICES
      )
    );
  } else if (counts.fifth === 0 && !isIncompleteTonic) {
    errors.push(
      makeDiag(
        'error',
        'incomplete-chord',
        `Chord ${numeral} is missing its 5th (${formatPitchClass(triad.fifth)}). Only a final tonic (I/i) may omit the 5th.`,
        UPPER_VOICES
      )
    );
  } else if (isIncompleteTonic) {
    infos.push(
      makeDiag(
        'info',
        'incomplete-tonic',
        `Incomplete final tonic (${numeral}): tripled root + 3rd (omitting 5th) is valid in Tonal Harmony.`
      )
    );
  }

  if (options.isDeceptiveTarget || options.allowDoubledThird) {
    if (options.isDeceptiveTarget && counts.third !== 2) {
      warnings.push(
        makeDiag(
          'warning',
          'deceptive-doubling',
          `Deceptive ${numeral} normally doubles its 3rd (${formatPitchClass(triad.third)}) to avoid parallels and augmented 2nds.`,
          UPPER_VOICES
        )
      );
    }
  } else if (counts.root < 2 && counts.third >= 2) {
    warnings.push(
      makeDiag(
        'warning',
        'doubled-third',
        `Root-position ${numeral} normally doubles the root (${formatPitchClass(triad.root)}) rather than the 3rd.`
      )
    );
  } else if (counts.root < 2 && counts.fifth >= 2) {
    warnings.push(
      makeDiag(
        'warning',
        'doubled-fifth',
        `Root-position ${numeral} normally doubles the root (${formatPitchClass(triad.root)}) rather than the 5th.`
      )
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    infos,
    structure,
    triad,
    counts,
  };
}

/**
 * Validates a two-chord root-position progression (chord1 -> chord2).
 */
export function validateProgression(keyId, chord1, chord2, options = {}) {
  const motion = classifyRootMotion(
    keyId,
    chord1.numeral,
    chord2.numeral,
    chord1.voicing.bass,
    chord2.voicing.bass
  );

  const allowIncompleteTonic =
    options.allowIncompleteTonic ??
    (chord1.numeral === 'V' && (chord2.numeral === 'I' || chord2.numeral === 'i'));
  const isMinorSubmediantToDom =
    getKey(keyId).mode === 'minor' && chord1.numeral === 'VI' && chord2.numeral === 'V';

  const c1Res = validateChord(keyId, chord1.numeral, chord1.voicing, {
    allowDoubledThird: isMinorSubmediantToDom,
  });
  const c2Res = validateChord(keyId, chord2.numeral, chord2.voicing, {
    allowIncompleteTonic,
    isDeceptiveTarget: motion.isDeceptive,
  });

  const errors = [];
  const warnings = [];
  const infos = [];

  for (const d of c1Res.errors) errors.push({ ...d, chord: 1, message: `Chord 1: ${d.message}` });
  for (const d of c2Res.errors) errors.push({ ...d, chord: 2, message: `Chord 2: ${d.message}` });
  for (const d of c1Res.warnings) warnings.push({ ...d, chord: 1, message: `Chord 1: ${d.message}` });
  for (const d of c2Res.warnings) warnings.push({ ...d, chord: 2, message: `Chord 2: ${d.message}` });
  for (const d of c2Res.infos) infos.push({ ...d, chord: 2 });

  if (
    c1Res.errors.some(e => e.code === 'missing-voice') ||
    c2Res.errors.some(e => e.code === 'missing-voice')
  ) {
    return {
      valid: false,
      errors,
      warnings,
      infos,
      motion,
      methodDetected: 'Incomplete Input',
      voiceMotions: {},
      totalDistance: 0,
      structure1: c1Res.structure,
      structure2: c2Res.structure,
    };
  }

  // Per-voice motion analysis
  const voiceMotions = {};
  let totalDistance = 0;

  for (const v of VOICES) {
    const p1 = chord1.voicing[v];
    const p2 = chord2.voicing[v];
    const info = intervalInfo(p1, p2);
    const isCommonTone = samePitch(p1, p2);
    if (v !== 'bass') totalDistance += info.semitones;

    const bassDir = intervalInfo(chord1.voicing.bass, chord2.voicing.bass).direction;
    let relationToBass = 'oblique';
    if (v === 'bass') relationToBass = 'bass';
    else if (info.direction === 'same' && bassDir === 'same') relationToBass = 'static';
    else if (info.direction === 'same' || bassDir === 'same') relationToBass = 'oblique';
    else if (info.direction === bassDir) relationToBass = 'similar';
    else relationToBass = 'contrary';

    voiceMotions[v] = {
      voice: v,
      from: p1,
      to: p2,
      direction: info.direction,
      generic: info.generic,
      semitones: info.semitones,
      quality: info.quality,
      label: info.label,
      genericLabel: info.genericLabel,
      relationToBass,
      isCommonTone,
    };

    // Melodic rules
    if (info.isAugmentedSecond) {
      const extra =
        motion.isDeceptive && getKey(keyId).mode === 'minor'
          ? ' (Minor V → VI trap: resolve ♯7̂ UP to 1̂ instead of stepping down to 6̂!)'
          : '';
      errors.push(
        makeDiag(
          'error',
          'augmented-second',
          `Forbidden augmented 2nd in ${VOICE_LABELS[v]} (${formatPitch(p1)} → ${formatPitch(p2)}).${extra}`,
          [v]
        )
      );
    } else if (info.isTritone && v !== 'bass') {
      warnings.push(
        makeDiag(
          'warning',
          'melodic-tritone',
          `Melodic tritone (${info.quality}) in ${VOICE_LABELS[v]} (${formatPitch(p1)} → ${formatPitch(p2)}).`,
          [v]
        )
      );
    }

    if (v !== 'bass' && info.semitones > 12) {
      errors.push(
        makeDiag(
          'error',
          'leap-over-octave',
          `${VOICE_LABELS[v]} leaps more than an octave (${formatPitch(p1)} → ${formatPitch(p2)}).`,
          [v]
        )
      );
    }
  }

  // Pairwise harmonic motion checks (all 6 voice pairs)
  const allPairs = [
    ['bass', 'tenor'],
    ['bass', 'alto'],
    ['bass', 'soprano'],
    ['tenor', 'alto'],
    ['tenor', 'soprano'],
    ['alto', 'soprano'],
  ];

  for (const [v1, v2] of allPairs) {
    const a1 = chord1.voicing[v1];
    const b1 = chord1.voicing[v2];
    const a2 = chord2.voicing[v1];
    const b2 = chord2.voicing[v2];

    const h1 = intervalInfo(a1, b1);
    const h2 = intervalInfo(a2, b2);
    const dir1 = voiceMotions[v1].direction;
    const dir2 = voiceMotions[v2].direction;

    if (dir1 !== 'same' && dir2 !== 'same') {
      if (dir1 === dir2) {
        if (h1.isPerfectFifth && h2.isPerfectFifth) {
          errors.push(
            makeDiag(
              'error',
              'parallel-fifths',
              `Parallel 5ths between ${VOICE_LABELS[v1]} and ${VOICE_LABELS[v2]} (${formatPitch(a1)}/${formatPitch(b1)} → ${formatPitch(a2)}/${formatPitch(b2)}).`,
              [v1, v2]
            )
          );
        } else if (h1.isPerfectOctaveOrUnison && h2.isPerfectOctaveOrUnison) {
          errors.push(
            makeDiag(
              'error',
              'parallel-octaves',
              `Parallel octaves/unisons between ${VOICE_LABELS[v1]} and ${VOICE_LABELS[v2]} (${formatPitch(a1)}/${formatPitch(b1)} → ${formatPitch(a2)}/${formatPitch(b2)}).`,
              [v1, v2]
            )
          );
        } else if (v1 === 'bass' && v2 === 'soprano') {
          if ((h2.isPerfectFifth || h2.isPerfectOctaveOrUnison) && genericInterval(b1, b2) > 2) {
            errors.push(
              makeDiag(
                'error',
                'direct-outer',
                `Direct (hidden) ${h2.isPerfectFifth ? '5th' : '8ve'} between Bass and Soprano: outer voices move in similar motion while Soprano leaps.`,
                ['bass', 'soprano']
              )
            );
          } else if (h1.isDiminishedFifth && h2.isPerfectFifth) {
            warnings.push(
              makeDiag(
                'warning',
                'unequal-fifths',
                `Unequal 5ths (d5 → P5) between Bass and Soprano.`,
                ['bass', 'soprano']
              )
            );
          }
        }
      } else {
        // Contrary motion into same perfect interval
        if (h1.isPerfectFifth && h2.isPerfectFifth) {
          errors.push(
            makeDiag(
              'error',
              'contrary-fifths',
              `Contrary 5ths between ${VOICE_LABELS[v1]} and ${VOICE_LABELS[v2]} (two consecutive P5s in opposite motion are forbidden).`,
              [v1, v2]
            )
          );
        } else if (h1.isPerfectOctaveOrUnison && h2.isPerfectOctaveOrUnison) {
          errors.push(
            makeDiag(
              'error',
              'contrary-octaves',
              `Contrary octaves between ${VOICE_LABELS[v1]} and ${VOICE_LABELS[v2]} (forbidden).`,
              [v1, v2]
            )
          );
        }
      }
    }
  }

  // Voice overlap across chords
  const overlapChecks = [
    ['bass', 'tenor'],
    ['tenor', 'alto'],
    ['alto', 'soprano'],
  ];
  for (const [low, high] of overlapChecks) {
    if (toMidi(chord2.voicing[low]) > toMidi(chord1.voicing[high])) {
      errors.push(
        makeDiag(
          'error',
          'voice-overlap',
          `Voice overlap: ${VOICE_LABELS[low]}2 (${formatPitch(chord2.voicing[low])}) moves higher than ${VOICE_LABELS[high]}1 (${formatPitch(chord1.voicing[high])}).`,
          [low, high]
        )
      );
    }
    if (toMidi(chord2.voicing[high]) < toMidi(chord1.voicing[low])) {
      errors.push(
        makeDiag(
          'error',
          'voice-overlap',
          `Voice overlap: ${VOICE_LABELS[high]}2 (${formatPitch(chord2.voicing[high])}) drops lower than ${VOICE_LABELS[low]}1 (${formatPitch(chord1.voicing[low])}).`,
          [low, high]
        )
      );
    }
  }

  // Leading-tone resolution on V -> I / i / vi / VI
  if (chord1.numeral === 'V' && (chord2.numeral === 'I' || chord2.numeral === 'i' || motion.isDeceptive)) {
    const lt = getLeadingTone(keyId);
    const key = getKey(keyId);
    const tonic = key.tonic;

    for (const v of UPPER_VOICES) {
      const p1 = chord1.voicing[v];
      const p2 = chord2.voicing[v];
      if (!sameLetterAcc(p1, lt)) continue;

      const sSteps = signedSteps(p1, p2);
      const sSemi = signedSemitones(p1, p2);
      const resolvedUp = sSteps === 1 && sSemi === 1 && p2.letter === tonic;

      if (!resolvedUp) {
        if (v === 'soprano') {
          errors.push(
            makeDiag(
              'error',
              'unresolved-leading-tone',
              `Leading tone (${formatPitch(p1)}) in the outer Soprano voice must resolve UP by half step (↑m2) to ${tonic}.`,
              ['soprano']
            )
          );
        } else if (chord2.numeral === 'I' || chord2.numeral === 'i') {
          // Inner-voice frustrated leading tone (7̂ -> 5̂) is valid in Tonal Harmony
          const triad2 = buildTriad(keyId, chord2.numeral);
          const isFrustratedToFifth = sameLetterAcc(p2, triad2.fifth) && sSemi < 0 && Math.abs(sSemi) <= 4;
          if (isFrustratedToFifth) {
            infos.push(
              makeDiag(
                'info',
                'frustrated-leading-tone',
                `Inner-voice ${VOICE_LABELS[v]} uses a "frustrated" leading tone (${formatPitch(p1)} → ${formatPitch(p2)}) to achieve a complete tonic triad.`,
                [v]
              )
            );
          } else {
            errors.push(
              makeDiag(
                'error',
                'unresolved-leading-tone',
                `Leading tone (${formatPitch(p1)}) in ${VOICE_LABELS[v]} must resolve UP to ${tonic} (or step/leap down to the 5th in an inner voice for a complete tonic).`,
                [v]
              )
            );
          }
        } else if (motion.isDeceptive) {
          if (key.mode === 'minor') {
            errors.push(
              makeDiag(
                'error',
                'unresolved-leading-tone',
                `In minor deceptive V → VI, the raised leading tone (${formatPitch(p1)}) must resolve UP (↑m2) to ${tonic}.`,
                [v]
              )
            );
          } else if (sSteps === -1 && sSemi === -2) {
            infos.push(
              makeDiag(
                'info',
                'inner-lt-deceptive',
                `Inner-voice leading tone stepped down in major V → vi; standard textbook deceptive voicing resolves 7̂ ↑m2 to 1̂ and doubles the 3rd.`,
                [v]
              )
            );
          } else {
            errors.push(
              makeDiag(
                'error',
                'unresolved-leading-tone',
                `Leading tone (${formatPitch(p1)}) in ${VOICE_LABELS[v]} should resolve UP (↑m2) to ${tonic}.`,
                [v]
              )
            );
          }
        }
      }
    }
  }

  // Classify which Tonal Harmony Ch. 6 method was used
  const methodDetected = detectMethod(keyId, chord1, chord2, motion, voiceMotions, c1Res.structure, c2Res.structure);

  // Add directional coaching tip when errors occur
  if (errors.length > 0 && warnings.length === 0 && !errors.some(e => e.code === 'bass-not-root')) {
    infos.push(makeDiag('info', 'directional-guide', motion.directionalRule));
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    infos,
    motion,
    methodDetected,
    voiceMotions,
    totalDistance,
    structure1: c1Res.structure,
    structure2: c2Res.structure,
  };
}

function detectMethod(keyId, chord1, chord2, motion, vm, s1, s2) {
  const heldCount = UPPER_VOICES.filter(v => vm[v].isCommonTone).length;
  const dirs = UPPER_VOICES.map(v => vm[v].direction);
  const triad1 = buildTriad(keyId, chord1.numeral);
  const triad2 = buildTriad(keyId, chord2.numeral);

  if (motion.category === 'repeated') {
    return heldCount === 3 ? 'Repeated Root — Static' : 'Repeated Root — Revoiced';
  }
  if (motion.category === 'fourth-fifth') {
    if (heldCount === 1) {
      const thirdLeap = UPPER_VOICES.some(
        v =>
          !vm[v].isCommonTone &&
          sameLetterAcc(vm[v].from, triad1.third) &&
          sameLetterAcc(vm[v].to, triad2.third) &&
          vm[v].generic >= 3
      );
      if (thirdLeap && s1 !== s2) {
        return '4th/5th — Method 3 (3rd→3rd Close↔Open)';
      }
      return '4th/5th — Method 1 (Common Tone + Step)';
    }
    if (dirs.every(d => d !== 'same' && d === dirs[0])) {
      return '4th/5th — Method 2 (All 3 Similar Motion)';
    }
    return '4th/5th — Alternative Voicing';
  }
  if (motion.category === 'third-sixth') {
    return heldCount === 2 ? '3rd/6th — Hold 2 Common Tones + Step' : '3rd/6th — Alternative Voicing';
  }
  if (motion.isDeceptive) {
    const thirdCount = VOICES.filter(v => chord2.voicing[v] && sameLetterAcc(chord2.voicing[v], triad2.third)).length;
    return thirdCount === 2 ? 'Deceptive V → vi/VI — Doubled 3rd' : 'Deceptive V → vi/VI — Non-Standard Doubling';
  }
  if (dirs.every(d => d !== 'same' && d !== vm.bass.direction)) {
    return '2nd/7th — Contrary Motion to Bass';
  }
  return '2nd/7th — Voice Leading';
}

/**
 * Generates a clean, valid, in-range starting SATB voicing for any key and Roman numeral.
 */
export function buildDefaultVoicing(keyId, numeral, structure = 'close', bassOctavePref = null, options = {}) {
  const triad = buildTriad(keyId, numeral);
  const key = getKey(keyId);

  // Pick a comfortable low-mid bass pitch inside E2..D3 (MIDI 40–50) so Bass stays cleanly below Tenor
  let bass = null;
  const candidateOctaves = bassOctavePref ? [bassOctavePref, 2, 3] : [2, 3];
  for (const oct of candidateOctaves) {
    const p = { ...triad.root, octave: oct };
    const m = toMidi(p);
    if (m >= 40 && m <= 50) {
      bass = p;
      break;
    }
  }
  if (!bass) {
    for (const oct of [2, 3, 4]) {
      const p = { ...triad.root, octave: oct };
      const m = toMidi(p);
      if (m >= VOICE_RANGES.bass.min && m <= VOICE_RANGES.bass.max) {
        bass = p;
        break;
      }
    }
  }

  // Enumerate all valid upper-voice combinations and pick the most balanced
  const allowDoubledThird = Boolean(options.doubleThird);
  const candidates = enumerateUpperVoicings(triad, bass);
  const matching = candidates.filter(v => {
    const res = validateChord(keyId, numeral, v, { allowDoubledThird });
    return res.valid && res.warnings.length === 0 && res.structure === structure && (!allowDoubledThird || res.counts.third === 2);
  });

  const pool = matching.length > 0
    ? matching
    : candidates.filter(v => {
        const res = validateChord(keyId, numeral, v, { allowDoubledThird });
        return res.valid && res.warnings.length === 0;
      });

  if (pool.length === 0) {
    throw new Error(`No default voicing found for ${key.name} ${numeral}`);
  }

  // Prefer no adjacent unisons (especially B-T >= 5 semitones) and mid-range soprano (~G4–C5)
  const scoreVoicing = v => {
    const tb = toMidi(v.tenor) - toMidi(v.bass);
    const at = toMidi(v.alto) - toMidi(v.tenor);
    const sa = toMidi(v.soprano) - toMidi(v.alto);
    let penalty = Math.abs(toMidi(v.soprano) - 70);
    if (tb === 0) penalty += 1000;
    else if (tb < 5) penalty += 150;
    if (at === 0) penalty += 300;
    if (sa === 0) penalty += 300;
    return penalty;
  };
  pool.sort((a, b) => scoreVoicing(a) - scoreVoicing(b));
  return pool[0];
}

function enumerateUpperVoicings(triad, bass) {
  const voicePitchPool = {};
  for (const v of UPPER_VOICES) {
    const list = [];
    const range = VOICE_RANGES[v];
    for (let oct = 2; oct <= 6; oct++) {
      for (const m of triad.members) {
        const p = { ...m, octave: oct };
        const midi = toMidi(p);
        if (midi >= range.min && midi <= range.max) list.push(p);
      }
    }
    voicePitchPool[v] = list;
  }

  const bassMidi = toMidi(bass);
  const results = [];
  for (const t of voicePitchPool.tenor) {
    const tm = toMidi(t);
    if (tm < bassMidi) continue;
    for (const a of voicePitchPool.alto) {
      const am = toMidi(a);
      if (am < tm || am - tm > 12) continue;
      for (const s of voicePitchPool.soprano) {
        const sm = toMidi(s);
        if (sm < am || sm - am > 12) continue;
        results.push({ bass, tenor: t, alto: a, soprano: s });
      }
    }
  }
  return results;
}

/**
 * Picks a natural root-position bass note for numeral2 following bass1,
 * avoiding rising above tenor1 when no direction is forced.
 */
export function chooseNextBass(keyId, numeral2, bass1, preferDirection = null, tenor1 = null) {
  const triad2 = buildTriad(keyId, numeral2);
  const options = [];
  for (let oct = 2; oct <= 4; oct++) {
    const p = { ...triad2.root, octave: oct };
    const m = toMidi(p);
    if (m >= VOICE_RANGES.bass.min && m <= VOICE_RANGES.bass.max) {
      options.push(p);
    }
  }
  if (!bass1) return options[0];
  const tenorMidi = tenor1 ? toMidi(tenor1) : null;
  const scoreBass = p => {
    const d = Math.abs(toMidi(p) - toMidi(bass1));
    let pen = d;
    if (preferDirection === 'up') {
      if (toMidi(p) < toMidi(bass1)) pen += 100;
    } else if (preferDirection === 'down') {
      if (toMidi(p) > toMidi(bass1)) pen += 100;
    } else if (tenorMidi !== null) {
      if (toMidi(p) > tenorMidi) pen += 200;
      else if (toMidi(p) === tenorMidi) pen += 40;
    }
    return pen;
  };
  options.sort((a, b) => scoreBass(a) - scoreBass(b));
  return options[0];
}

/**
 * Deterministic textbook auto-solver: returns valid Tonal Harmony Ch. 6 solutions
 * grouped by methodDetected, sorted by textbook preference & smoothness.
 */
export function solveProgression(keyId, chord1, numeral2, bass2 = null) {
  const nextBass = bass2 ?? chooseNextBass(keyId, numeral2, chord1.voicing.bass);
  const triad2 = buildTriad(keyId, numeral2);
  const candidates = enumerateUpperVoicings(triad2, nextBass);

  const byMethod = new Map();
  for (const cand of candidates) {
    const res = validateProgression(
      keyId,
      chord1,
      { numeral: numeral2, voicing: cand },
      { allowIncompleteTonic: false }
    );
    if (!res.valid) continue;

    // Score: prefer 0 warnings, then smallest upper-voice distance
    const penalty = res.warnings.length * 50 + res.totalDistance;
    const existing = byMethod.get(res.methodDetected);
    if (!existing || penalty < existing.penalty) {
      byMethod.set(res.methodDetected, {
        voicing: cand,
        validation: res,
        method: res.methodDetected,
        penalty,
      });
    }
  }

  // Fallback allowing incomplete tonic on V -> I/i if needed
  if (byMethod.size === 0 && chord1.numeral === 'V' && (numeral2 === 'I' || numeral2 === 'i')) {
    for (const cand of candidates) {
      const res = validateProgression(
        keyId,
        chord1,
        { numeral: numeral2, voicing: cand },
        { allowIncompleteTonic: true }
      );
      if (!res.valid) continue;
      const penalty = res.warnings.length * 50 + res.totalDistance;
      const existing = byMethod.get(res.methodDetected);
      if (!existing || penalty < existing.penalty) {
        byMethod.set(res.methodDetected, {
          voicing: cand,
          validation: res,
          method: res.methodDetected,
          penalty,
        });
      }
    }
  }

  const methodPriority = [
    'Repeated Root — Static',
    'Repeated Root — Revoiced',
    '4th/5th — Method 1 (Common Tone + Step)',
    '4th/5th — Method 2 (All 3 Similar Motion)',
    '4th/5th — Method 3 (3rd→3rd Close↔Open)',
    '3rd/6th — Hold 2 Common Tones + Step',
    'Deceptive V → vi/VI — Doubled 3rd',
    '2nd/7th — Contrary Motion to Bass',
  ];

  return Array.from(byMethod.values()).sort((a, b) => {
    const ia = methodPriority.indexOf(a.method);
    const ib = methodPriority.indexOf(b.method);
    if (ia !== -1 && ib !== -1 && ia !== ib) return ia - ib;
    if (ia !== -1 && ib === -1) return -1;
    if (ib !== -1 && ia === -1) return 1;
    return a.penalty - b.penalty;
  });
}

/**
 * Helper to nudge a pitch by diatonic steps in keyId (with optional chromatic shift).
 */
export function nudgeVoicePitch(pitch, deltaSteps, keyId, useRaisedLeadingTone = false) {
  const step = diatonicStep(pitch) + deltaSteps;
  const next = fromDiatonicStep(step, getKeySignatureAccidental(keyId, fromDiatonicStep(step, 0).letter));
  if (useRaisedLeadingTone) {
    const lt = getLeadingTone(keyId);
    if (next.letter === lt.letter) {
      next.accidental = lt.accidental;
    }
  }
  return next;
}
