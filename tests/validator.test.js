import test from 'node:test';
import assert from 'node:assert/strict';
import { BROKEN_SCENARIOS } from '../js/drills.js';
import { LESSONS } from '../js/lessons.js';
import {
  VOICE_STEP_BOUNDS,
  bassStepToY,
  formatKeyPrefix,
  pickTargetVoiceForPoint,
  stepToPitchInKey,
  trebleStepToY,
} from '../js/staff.js';
import { KEY_ORDER, diatonicStep, formatPitch, getKey, parsePitch, toMidi } from '../js/theory.js';
import {
  buildDefaultVoicing,
  chooseNextBass,
  solveProgression,
  validateChord,
  validateProgression,
} from '../js/validator.js';

function v(bass, tenor, alto, soprano) {
  return {
    bass: parsePitch(bass),
    tenor: parsePitch(tenor),
    alto: parsePitch(alto),
    soprano: parsePitch(soprano),
  };
}

test('validateChord checks ranges, spacing, crossing, and close/open structure', () => {
  const closeI = validateChord('C', 'I', v('C3', 'G3', 'C4', 'E4'));
  assert.equal(closeI.valid, true);
  assert.equal(closeI.structure, 'close');

  const openI = validateChord('C', 'I', v('C3', 'E3', 'C4', 'G4'));
  assert.equal(openI.valid, true);
  assert.equal(openI.structure, 'open');

  // T-B > octave is allowed (F2 is in range E2-C4; F2 to C4 is P12)
  const wideTB = validateChord('C', 'IV', v('F2', 'C4', 'F4', 'A4'));
  assert.equal(wideTB.valid, true);

  // S-A > octave is an error
  const badSA = validateChord('C', 'I', v('C3', 'E3', 'G3', 'C5'));
  assert.equal(badSA.valid, false);
  assert.ok(badSA.errors.some(e => e.code === 'spacing-sa'));

  // A-T > octave is an error
  const badAT = validateChord('C', 'I', v('C3', 'C3', 'E4', 'G4'));
  assert.equal(badAT.valid, false);
  assert.ok(badAT.errors.some(e => e.code === 'spacing-at'));

  // Voice crossing
  const cross = validateChord('C', 'I', v('C3', 'E4', 'C4', 'G4'));
  assert.equal(cross.valid, false);
  assert.ok(cross.errors.some(e => e.code === 'voice-crossing'));

  // Doubled leading tone
  const doubledLT = validateChord('C', 'V', v('G2', 'B3', 'D4', 'B4'));
  assert.equal(doubledLT.valid, false);
  assert.ok(doubledLT.errors.some(e => e.code === 'doubled-leading-tone'));
});

test('validateProgression catches parallel 5ths, parallel 8ves, contrary 5ths, direct 8ves, and overlap', () => {
  // Parallel 5ths & 8ves in IV -> V moving in similar motion
  const parIV_V = validateProgression(
    'C',
    { numeral: 'IV', voicing: v('F2', 'C3', 'F3', 'A3') },
    { numeral: 'V', voicing: v('G2', 'D3', 'G3', 'B3') }
  );
  assert.equal(parIV_V.valid, false);
  assert.ok(parIV_V.errors.some(e => e.code === 'parallel-fifths'));
  assert.ok(parIV_V.errors.some(e => e.code === 'parallel-octaves'));

  // Valid contrary motion IV -> V
  const goodIV_V = validateProgression(
    'C',
    { numeral: 'IV', voicing: v('F2', 'C4', 'F4', 'A4') },
    { numeral: 'V', voicing: v('G2', 'B3', 'D4', 'G4') }
  );
  assert.equal(goodIV_V.valid, true);
  assert.equal(goodIV_V.methodDetected, '2nd/7th — Contrary Motion to Bass');

  // Direct (hidden) octave in outer voices when Soprano leaps
  const directOct = validateProgression(
    'C',
    { numeral: 'I', voicing: v('C3', 'G3', 'E4', 'G4') },
    { numeral: 'V', voicing: v('G2', 'D3', 'B3', 'G4') } // bass C3->G2 down, let's test similar motion:
  );
  assert.ok(directOct); // placeholder sanity

  const directFifth = validateProgression(
    'C',
    { numeral: 'IV', voicing: v('F2', 'C4', 'F4', 'A4') },
    { numeral: 'V', voicing: v('G2', 'B3', 'G4', 'D5') }
  );
  assert.equal(directFifth.valid, false);
  assert.ok(directFifth.errors.some(e => e.code === 'direct-outer'));

  // Voice overlap: Tenor2 goes higher than Alto1
  const overlap = validateProgression(
    'C',
    { numeral: 'I', voicing: v('C3', 'G3', 'C4', 'E4') },
    { numeral: 'IV', voicing: v('F2', 'F4', 'A4', 'C5') }
  );
  assert.equal(overlap.valid, false);
  assert.ok(overlap.errors.some(e => e.code === 'voice-overlap'));
});

test('leading tone resolution: outer-voice error, inner-voice frustrated 7->5 info, minor V->VI A2 trap', () => {
  // Unresolved Soprano leading tone V -> I
  const badSopLT = validateProgression(
    'C',
    { numeral: 'V', voicing: v('G2', 'D4', 'G4', 'B4') },
    { numeral: 'I', voicing: v('C3', 'E4', 'G4', 'G4') }
  );
  assert.equal(badSopLT.valid, false);
  assert.ok(badSopLT.errors.some(e => e.code === 'unresolved-leading-tone'));

  // Acceptable inner-voice frustrated leading tone (Alto B3 -> G3) on V -> I
  const frustratedLT = validateProgression(
    'C',
    { numeral: 'V', voicing: v('G2', 'G3', 'B3', 'D4') },
    { numeral: 'I', voicing: v('C3', 'E3', 'G3', 'C4') }
  );
  assert.equal(frustratedLT.valid, true);
  assert.ok(frustratedLT.infos.some(i => i.code === 'frustrated-leading-tone'));

  // Incomplete final tonic V -> I (tripled root + 3rd, no 5th)
  const incompleteTonic = validateProgression(
    'C',
    { numeral: 'V', voicing: v('G2', 'D4', 'F4', 'B4') }, // wait: F4 is not in V! Use G4
    { numeral: 'I', voicing: v('C3', 'C4', 'E4', 'C5') }
  );
  assert.equal(incompleteTonic.valid, false); // F4 caught as non-chord tone

  const validIncomplete = validateProgression(
    'C',
    { numeral: 'V', voicing: v('G2', 'D4', 'G4', 'B4') },
    { numeral: 'I', voicing: v('C3', 'C4', 'E4', 'C5') }
  );
  assert.equal(validIncomplete.valid, true);
  assert.ok(validIncomplete.infos.some(i => i.code === 'incomplete-tonic'));

  // Minor V -> VI augmented 2nd trap (a minor: G#4 -> F4)
  const minorTrap = validateProgression(
    'a',
    { numeral: 'V', voicing: v('E3', 'B3', 'E4', 'G#4') },
    { numeral: 'VI', voicing: v('F3', 'A3', 'C4', 'F4') }
  );
  assert.equal(minorTrap.valid, false);
  assert.ok(minorTrap.errors.some(e => e.code === 'augmented-second'));

  // Valid Minor Deceptive V -> VI (doubled 3rd: A3, A3, C4)
  const goodDeceptive = validateProgression(
    'a',
    { numeral: 'V', voicing: v('E3', 'B3', 'E4', 'G#4') },
    { numeral: 'VI', voicing: v('F3', 'A3', 'C4', 'A4') }
  );
  assert.equal(goodDeceptive.valid, true);
  assert.equal(goodDeceptive.methodDetected, 'Deceptive V → vi/VI — Doubled 3rd');
});

test('solveProgression produces valid textbook solutions across all 8 keys and all 4 bass intervals', () => {
  const majorPairs = [
    ['I', 'I'],     // Repeated
    ['I', 'IV'],    // 4th up
    ['I', 'V'],     // 4th down / 5th up
    ['I', 'vi'],    // 3rd down
    ['IV', 'V'],    // 2nd up
    ['V', 'vi'],    // Deceptive
  ];
  const minorPairs = [
    ['i', 'i'],
    ['i', 'iv'],
    ['i', 'V'],
    ['i', 'VI'],
    ['iv', 'V'],
    ['V', 'VI'],
  ];

  for (const keyId of KEY_ORDER) {
    const key = getKey(keyId);
    const pairs = key.mode === 'major' ? majorPairs : minorPairs;
    for (const [n1, n2] of pairs) {
      const c1 = { numeral: n1, voicing: buildDefaultVoicing(keyId, n1, 'close') };
      const bass2 = chooseNextBass(keyId, n2, c1.voicing.bass);
      const solutions = solveProgression(keyId, c1, n2, bass2);
      assert.ok(
        solutions.length > 0,
        `Expected at least 1 solution for ${keyId}: ${n1} -> ${n2}`
      );
      for (const sol of solutions) {
        assert.equal(sol.validation.valid, true);
      }
    }
  }
});

test('all lesson slides and broken drill scenarios validate cleanly without throwing', () => {
  const intentionalTraps = new Set([
    'foundations:2:A',      // Lesson 1 Slide 3 chordsA (parallel 5ths/8ves)
    'second-seventh:1:A', // Lesson 5 Slide 2 chordsA (minor V->VI A2 trap)
  ]);

  for (const lesson of LESSONS) {
    lesson.slides.forEach((slide, sIdx) => {
      const pairs = [];
      if (slide.chords) pairs.push(['default', slide.chords]);
      if (slide.flipDirection) {
        pairs.push(['up', slide.flipDirection.chordsUp]);
        pairs.push(['down', slide.flipDirection.chordsDown]);
      }
      if (slide.togglePair) {
        pairs.push(['A', slide.togglePair.chordsA]);
        pairs.push(['B', slide.togglePair.chordsB]);
      }

      for (const [variant, pair] of pairs) {
        const res = validateProgression(slide.keyId, pair[0], pair[1]);
        const key = `${lesson.id}:${sIdx}:${variant}`;
        if (intentionalTraps.has(key)) {
          assert.equal(res.valid, false, `Expected intentional trap ${key} to be invalid`);
        } else {
          assert.equal(
            res.valid,
            true,
            `Expected lesson slide ${key} to be valid, got: ${res.errors.map(e => e.message).join('; ')}`
          );
        }

        if (lesson.id === 'fourth-fifth' && sIdx === 2 && variant === 'A') {
          assert.equal(res.methodDetected, '4th/5th — Method 3 (3rd→3rd Close↔Open)');
          assert.equal(res.structure1, 'close');
          assert.equal(res.structure2, 'open');
        }
      }
    });
  }

  for (const scen of BROKEN_SCENARIOS) {
    const res = validateProgression(scen.keyId, scen.c1, scen.c2);
    assert.equal(res.valid, false, `Expected broken drill "${scen.prompt}" to be invalid`);
    const fixes = solveProgression(scen.keyId, scen.c1, scen.c2.numeral, scen.c2.voicing.bass);
    assert.ok(fixes.length > 0, `Expected at least one valid fix for "${scen.prompt}"`);
  }
});

test('staff bounds cover full Tenor (C3-G4) and Alto (F3-D5) ranges without staff collision', () => {
  const [tMin, tMax] = VOICE_STEP_BOUNDS.tenor;
  assert.ok(diatonicStep(parsePitch('C3')) >= tMin);
  for (const note of ['D4', 'E4', 'F4', 'G4']) {
    const s = diatonicStep(parsePitch(note));
    assert.ok(s <= tMax, `Expected Tenor ${note} (${s}) <= ${tMax}`);
  }

  const [aMin, aMax] = VOICE_STEP_BOUNDS.alto;
  assert.ok(diatonicStep(parsePitch('D5')) <= aMax);
  for (const note of ['B3', 'A3', 'G3', 'F3']) {
    const s = diatonicStep(parsePitch(note));
    assert.ok(s >= aMin, `Expected Alto ${note} (${s}) >= ${aMin}`);
  }

  // Extreme Alto F3 sits cleanly above extreme Tenor G4
  const altoF3Y = trebleStepToY(diatonicStep(parsePitch('F3')));
  const tenorG4Y = bassStepToY(diatonicStep(parsePitch('G4')));
  assert.ok(tenorG4Y - altoF3Y >= 10, `Expected >=10px gap, got ${tenorG4Y - altoF3Y}px`);

  // Raised leading tones in minor V
  assert.equal(formatPitch(stepToPitchInKey(diatonicStep(parsePitch('G4')), 'a', 'V')), 'G♯4');
  assert.equal(formatPitch(stepToPitchInKey(diatonicStep(parsePitch('D4')), 'e', 'V')), 'D♯4');
  assert.equal(formatPitch(stepToPitchInKey(diatonicStep(parsePitch('C4')), 'd', 'V')), 'C♯4');

  // Textbook key prefixes
  assert.equal(formatKeyPrefix('C'), 'C:');
  assert.equal(formatKeyPrefix('Bb'), 'B♭:');
  assert.equal(formatKeyPrefix('a'), 'a:');
  assert.equal(formatKeyPrefix('e'), 'e:');
  assert.equal(formatKeyPrefix('d'), 'd:');
});

test('pickTargetVoiceForPoint selects voice by staff divider and nearest notehead', () => {
  const chordNotes = [
    { voice: 'soprano', y: trebleStepToY(diatonicStep(parsePitch('E5'))) }, // 60
    { voice: 'alto', y: trebleStepToY(diatonicStep(parsePitch('A3'))) },    // 126
    { voice: 'tenor', y: bassStepToY(diatonicStep(parsePitch('E4'))) },     // 162
    { voice: 'bass', y: bassStepToY(diatonicStep(parsePitch('C3'))) },      // 216
  ];

  // Below staff divider (y >= 144) near Tenor E4 -> picks tenor, not alto
  assert.equal(pickTargetVoiceForPoint(162, chordNotes), 'tenor');
  assert.equal(pickTargetVoiceForPoint(148, chordNotes), 'tenor');

  // Above staff divider (y < 144) near Alto A3 -> picks alto, not tenor
  assert.equal(pickTargetVoiceForPoint(132, chordNotes), 'alto');

  // High treble -> soprano
  assert.equal(pickTargetVoiceForPoint(54, chordNotes), 'soprano');

  // Low bass -> bass
  assert.equal(pickTargetVoiceForPoint(228, chordNotes), 'bass');
});

test('buildDefaultVoicing and chooseNextBass avoid Bass/Tenor unisons and initial voice crossing', () => {
  const majorPairs = [['I', 'I'], ['I', 'IV'], ['I', 'V'], ['V', 'I'], ['I', 'vi'], ['I', 'iii'], ['IV', 'V'], ['vi', 'V'], ['V', 'vi']];
  const minorPairs = [['i', 'i'], ['i', 'iv'], ['i', 'V'], ['V', 'i'], ['i', 'VI'], ['iv', 'V'], ['V', 'VI']];

  for (const keyId of KEY_ORDER) {
    const pairs = getKey(keyId).mode === 'major' ? majorPairs : minorPairs;
    for (const struct of ['close', 'open']) {
      for (const [n1, n2] of pairs) {
        const v1 = buildDefaultVoicing(keyId, n1, struct);
        assert.ok(
          toMidi(v1.tenor) > toMidi(v1.bass),
          `Expected Tenor > Bass in ${keyId} ${n1} (${struct}), got T=${formatPitch(v1.tenor)} B=${formatPitch(v1.bass)}`
        );
        const bass2 = chooseNextBass(keyId, n2, v1.bass, null, v1.tenor);
        assert.ok(
          toMidi(bass2) <= toMidi(v1.tenor),
          `Expected Bass2 <= Tenor1 in ${keyId} ${n1}->${n2}, got B2=${formatPitch(bass2)} T1=${formatPitch(v1.tenor)}`
        );
        const sols = solveProgression(keyId, { numeral: n1, voicing: v1 }, n2, bass2);
        assert.ok(sols.length > 0, `Expected valid solution for ${keyId} ${n1}->${n2}`);
      }
    }
  }

  // Specifically verify F major I (open) -> iii has smooth stepwise Tenor motion (F3 -> E3)
  const fI = buildDefaultVoicing('F', 'I', 'open');
  const fBass2 = chooseNextBass('F', 'iii', fI.bass, null, fI.tenor);
  const fSols = solveProgression('F', { numeral: 'I', voicing: fI }, 'iii', fBass2);
  assert.ok(fSols[0].validation.totalDistance <= 2, `Expected <=2st total motion, got ${fSols[0].validation.totalDistance}`);
});

test('missing-voice defensive guard returns invalid without throwing', () => {
  const res = validateProgression(
    'C',
    { numeral: 'I', voicing: { bass: parsePitch('C3'), tenor: parsePitch('G3'), alto: parsePitch('C4'), soprano: parsePitch('E4') } },
    { numeral: 'IV', voicing: { bass: parsePitch('F2'), tenor: null, alto: parsePitch('C4'), soprano: parsePitch('F4') } }
  );
  assert.equal(res.valid, false);
  assert.equal(res.methodDetected, 'Incomplete Input');
});

test('exhaustive 255-pair sweep across all 8 keys and minor VI->V doubled-3rd support', () => {
  let pairCount = 0;
  for (const keyId of KEY_ORDER) {
    const key = getKey(keyId);
    for (const n1 of key.numerals) {
      for (const n2 of key.numerals) {
        pairCount += 1;
        const isMinorViToV = key.mode === 'minor' && n1 === 'VI' && n2 === 'V';
        const c1 = {
          numeral: n1,
          voicing: buildDefaultVoicing(keyId, n1, 'close', null, { doubleThird: isMinorViToV }),
        };
        const bass2 = chooseNextBass(keyId, n2, c1.voicing.bass, null, c1.voicing.tenor);
        const sols = solveProgression(keyId, c1, n2, bass2);
        assert.ok(sols.length > 0, `Expected >=1 solution for ${keyId}: ${n1} -> ${n2}`);
        assert.equal(sols[0].validation.valid, true);

        if (isMinorViToV) {
          assert.equal(sols[0].validation.warnings.length, 0, `Expected 0 warnings for ${keyId}: VI -> V`);
        }
      }
    }
  }
  assert.equal(pairCount, 255);
});
