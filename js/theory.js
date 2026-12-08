/**
 * Exact diatonic/chromatic pitch, interval, key, and root-motion engine
 * grounded in Tonal Harmony (9th Ed., Chapters 5–6).
 */

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const SEMITONES = [0, 2, 4, 5, 7, 9, 11];

export function createPitch(letter, accidental = 0, octave = 4) {
  const upper = letter.toUpperCase();
  if (!LETTERS.includes(upper)) {
    throw new Error(`Invalid pitch letter: ${letter}`);
  }
  return { letter: upper, accidental, octave };
}

export function parsePitch(str) {
  const m = /^([A-Ga-g])([#♯b♭♮]?)(\d)$/.exec(str.trim());
  if (!m) throw new Error(`Invalid pitch string: ${str}`);
  const accMap = { '': 0, '♮': 0, '#': 1, '♯': 1, 'b': -1, '♭': -1 };
  return createPitch(m[1], accMap[m[2]], Number(m[3]));
}

export function diatonicStep(p) {
  return p.octave * 7 + LETTERS.indexOf(p.letter);
}

export function fromDiatonicStep(step, accidental = 0) {
  const octave = Math.floor(step / 7);
  const idx = ((step % 7) + 7) % 7;
  return { letter: LETTERS[idx], accidental, octave };
}

export function toMidi(p) {
  return (p.octave + 1) * 12 + SEMITONES[LETTERS.indexOf(p.letter)] + p.accidental;
}

export function formatAccidental(acc) {
  if (acc === 1) return '♯';
  if (acc === -1) return '♭';
  if (acc === 2) return '𝄪';
  if (acc === -2) return '𝄫';
  return '';
}

export function formatPitch(p) {
  return `${p.letter}${formatAccidental(p.accidental)}${p.octave}`;
}

export function formatPitchClass(p) {
  return `${p.letter}${formatAccidental(p.accidental)}`;
}

export function sameLetterAcc(a, b) {
  return a.letter === b.letter && a.accidental === b.accidental;
}

export function samePitch(a, b) {
  return sameLetterAcc(a, b) && a.octave === b.octave;
}

export function samePitchClass(a, b) {
  return ((toMidi(a) % 12) + 12) % 12 === ((toMidi(b) % 12) + 12) % 12;
}

export function comparePitch(a, b) {
  const midiDiff = toMidi(a) - toMidi(b);
  if (midiDiff !== 0) return midiDiff;
  return diatonicStep(a) - diatonicStep(b);
}

export function signedSteps(a, b) {
  return diatonicStep(b) - diatonicStep(a);
}

export function signedSemitones(a, b) {
  return toMidi(b) - toMidi(a);
}

export function genericInterval(a, b) {
  return Math.abs(diatonicStep(b) - diatonicStep(a)) + 1;
}

export function semitoneDiff(a, b) {
  return Math.abs(toMidi(b) - toMidi(a));
}

const QUALITY_TABLE = {
  1: { 0: 'P1', 1: 'A1' },
  2: { 0: 'd2', 1: 'm2', 2: 'M2', 3: 'A2' },
  3: { 2: 'd3', 3: 'm3', 4: 'M3', 5: 'A3' },
  4: { 4: 'd4', 5: 'P4', 6: 'A4' },
  5: { 6: 'd5', 7: 'P5', 8: 'A5' },
  6: { 7: 'd6', 8: 'm6', 9: 'M6', 10: 'A6' },
  7: { 9: 'd7', 10: 'm7', 11: 'M7', 12: 'A7' },
};

export function intervalInfo(a, b) {
  const sSteps = signedSteps(a, b);
  const sSemi = signedSemitones(a, b);
  const direction = sSteps > 0 ? 'up' : sSteps < 0 ? 'down' : (sSemi > 0 ? 'up' : sSemi < 0 ? 'down' : 'same');
  const generic = Math.abs(sSteps) + 1;
  const semitones = Math.abs(sSemi);

  const simpleGeneric = generic === 1 ? 1 : ((generic - 2) % 7) + 2;
  const octaves = Math.floor((generic - 1) / 7);
  const simpleSemitones = generic === 1 ? semitones : semitones - octaves * 12;

  let quality;
  const isPerfectOctaveOrUnison = (generic - 1) % 7 === 0 && semitones % 12 === 0;
  if (isPerfectOctaveOrUnison) {
    quality = `P${generic}`;
  } else if ((generic - 1) % 7 === 0) {
    // Compound or simple augmented/diminished unison/octave (e.g., d8=11st, A8=13st, A15=25st)
    const diff = semitones - octaves * 12;
    if (diff === 1) quality = `A${generic}`;
    else if (diff === -1) quality = `d${generic}`;
    else quality = `${generic} (${semitones}st)`;
  } else {
    quality = QUALITY_TABLE[simpleGeneric]?.[simpleSemitones] ?? `${generic} (${semitones}st)`;
  }

  const arrow = direction === 'up' ? '↑' : direction === 'down' ? '↓' : '→';
  return {
    direction,
    generic,
    simpleGeneric,
    semitones,
    simpleSemitones,
    quality,
    isPerfectFifth: simpleGeneric === 5 && simpleSemitones === 7,
    isDiminishedFifth: simpleGeneric === 5 && simpleSemitones === 6,
    isPerfectOctaveOrUnison,
    isAugmentedSecond: generic === 2 && semitones === 3,
    isTritone: (simpleGeneric === 4 && simpleSemitones === 6) || (simpleGeneric === 5 && simpleSemitones === 6),
    label: direction === 'same' ? '→ hold' : `${arrow}${quality}`,
    genericLabel: direction === 'same' ? '→ same' : `${arrow}${generic === 1 ? 'unison' : ordinal(generic)}`,
  };
}

function ordinal(n) {
  if (n === 8) return '8ve';
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const last = n % 10;
  if (last === 2) return `${n}nd`;
  if (last === 3) return `${n}rd`;
  return `${n}th`;
}

/**
 * 8 common Music Theory I keys: C, G, F, D, Bb major; a, e, d minor.
 */
export const KEYS = {
  C:  { id: 'C',  name: 'C major',  mode: 'major', tonic: 'C', acc: 0,  sigType: 'none',  sigCount: 0, sigAccidentals: {}, numerals: ['I', 'ii', 'iii', 'IV', 'V', 'vi'] },
  G:  { id: 'G',  name: 'G major',  mode: 'major', tonic: 'G', acc: 0,  sigType: 'sharp', sigCount: 1, sigAccidentals: { F: 1 }, numerals: ['I', 'ii', 'iii', 'IV', 'V', 'vi'] },
  F:  { id: 'F',  name: 'F major',  mode: 'major', tonic: 'F', acc: 0,  sigType: 'flat',  sigCount: 1, sigAccidentals: { B: -1 }, numerals: ['I', 'ii', 'iii', 'IV', 'V', 'vi'] },
  D:  { id: 'D',  name: 'D major',  mode: 'major', tonic: 'D', acc: 0,  sigType: 'sharp', sigCount: 2, sigAccidentals: { F: 1, C: 1 }, numerals: ['I', 'ii', 'iii', 'IV', 'V', 'vi'] },
  Bb: { id: 'Bb', name: 'B♭ major', mode: 'major', tonic: 'B', acc: -1, sigType: 'flat',  sigCount: 2, sigAccidentals: { B: -1, E: -1 }, numerals: ['I', 'ii', 'iii', 'IV', 'V', 'vi'] },
  a:  { id: 'a',  name: 'a minor',  mode: 'minor', tonic: 'A', acc: 0,  sigType: 'none',  sigCount: 0, sigAccidentals: {}, numerals: ['i', 'III', 'iv', 'V', 'VI'] },
  e:  { id: 'e',  name: 'e minor',  mode: 'minor', tonic: 'E', acc: 0,  sigType: 'sharp', sigCount: 1, sigAccidentals: { F: 1 }, numerals: ['i', 'III', 'iv', 'V', 'VI'] },
  d:  { id: 'd',  name: 'd minor',  mode: 'minor', tonic: 'D', acc: 0,  sigType: 'flat',  sigCount: 1, sigAccidentals: { B: -1 }, numerals: ['i', 'III', 'iv', 'V', 'VI'] },
};

export const KEY_ORDER = ['C', 'G', 'F', 'D', 'Bb', 'a', 'e', 'd'];

export function getKey(keyId) {
  const key = KEYS[keyId];
  if (!key) throw new Error(`Unsupported key: ${keyId}`);
  return key;
}

export function getKeySignatureAccidental(keyId, letter) {
  const key = getKey(keyId);
  return key.sigAccidentals[letter.toUpperCase()] ?? 0;
}

export function getScale(keyId) {
  const key = getKey(keyId);
  const tonicIdx = LETTERS.indexOf(key.tonic);
  const scale = [];
  for (let deg = 0; deg < 7; deg++) {
    const letter = LETTERS[(tonicIdx + deg) % 7];
    const accidental = getKeySignatureAccidental(keyId, letter);
    scale.push({ degree: deg + 1, letter, accidental });
  }
  return scale;
}

export function getLeadingTone(keyId) {
  const key = getKey(keyId);
  const scale = getScale(keyId);
  const deg7 = scale[6];
  if (key.mode === 'minor') {
    return { letter: deg7.letter, accidental: deg7.accidental + 1 };
  }
  return { letter: deg7.letter, accidental: deg7.accidental };
}

export function stepPitch(p, deltaSteps, keyId) {
  const next = fromDiatonicStep(diatonicStep(p) + deltaSteps, 0);
  next.accidental = getKeySignatureAccidental(keyId, next.letter);
  return next;
}

const NUMERAL_DEGREE = {
  I: 1, i: 1,
  ii: 2,
  iii: 3, III: 3,
  IV: 4, iv: 4,
  V: 5,
  vi: 6, VI: 6,
};

export function buildTriad(keyId, numeral) {
  const key = getKey(keyId);
  const deg = NUMERAL_DEGREE[numeral];
  if (!deg) throw new Error(`Unsupported numeral ${numeral} in ${keyId}`);

  const scale = getScale(keyId);
  const root = { ...scale[deg - 1] };
  const third = { ...scale[(deg - 1 + 2) % 7] };
  const fifth = { ...scale[(deg - 1 + 4) % 7] };

  // In minor keys, V uses the harmonic-minor raised 7th (leading tone)
  if (key.mode === 'minor' && numeral === 'V') {
    third.accidental += 1;
  }

  return {
    keyId,
    numeral,
    scaleDegree: deg,
    root,
    third,
    fifth,
    members: [root, third, fifth],
    isDominant: numeral === 'V',
    isTonic: numeral === 'I' || numeral === 'i',
    isDeceptiveTarget: numeral === 'vi' || numeral === 'VI',
  };
}

/**
 * Classifies root movement between two root-position chords with exact directional rules.
 */
export function classifyRootMotion(keyId, numeral1, numeral2, bass1 = null, bass2 = null) {
  const t1 = buildTriad(keyId, numeral1);
  const t2 = buildTriad(keyId, numeral2);
  const commonTones = t1.members.filter(m1 => t2.members.some(m2 => sameLetterAcc(m1, m2)));

  let degDiff = ((t2.scaleDegree - t1.scaleDegree) % 7 + 7) % 7;
  let bassDirection = 'same';
  let bassIntervalLabel = '→ repeated';

  if (bass1 && bass2) {
    const info = intervalInfo(bass1, bass2);
    bassDirection = info.direction;
    if (info.direction === 'same') {
      bassIntervalLabel = '→ repeated';
    } else if (info.isPerfectOctaveOrUnison) {
      bassIntervalLabel = `${info.direction === 'up' ? '↑' : '↓'}8ve`;
    } else {
      bassIntervalLabel = `${info.direction === 'up' ? '↑' : '↓'}${ordinal(info.simpleGeneric)}`;
    }
  } else {
    if (degDiff === 0) {
      bassDirection = 'same';
      bassIntervalLabel = '→ repeated';
    } else if (degDiff === 3) {
      bassDirection = 'up';
      bassIntervalLabel = '↑4th (or ↓5th)';
    } else if (degDiff === 4) {
      bassDirection = 'down';
      bassIntervalLabel = '↓4th (or ↑5th)';
    } else if (degDiff === 2) {
      bassDirection = 'up';
      bassIntervalLabel = '↑3rd (or ↓6th)';
    } else if (degDiff === 5) {
      bassDirection = 'down';
      bassIntervalLabel = '↓3rd (or ↑6th)';
    } else if (degDiff === 1) {
      bassDirection = 'up';
      bassIntervalLabel = '↑2nd';
    } else if (degDiff === 6) {
      bassDirection = 'down';
      bassIntervalLabel = '↓2nd';
    }
  }

  let category;
  if (degDiff === 0) category = 'repeated';
  else if (degDiff === 3 || degDiff === 4) category = 'fourth-fifth';
  else if (degDiff === 2 || degDiff === 5) category = 'third-sixth';
  else category = 'second-seventh';

  const isDeceptive = numeral1 === 'V' && (numeral2 === 'vi' || numeral2 === 'VI');

  // Effective simple step direction from bass1->bass2 when available
  let effectiveUp = degDiff <= 3;
  if (bass1 && bass2) {
    const info = intervalInfo(bass1, bass2);
    if (info.direction === 'up') {
      effectiveUp = info.simpleGeneric <= 4; // ↑2nd, ↑3rd, ↑4th behave opposite to ↑5th, ↑6th, ↑7th
      if (info.simpleGeneric >= 5) effectiveUp = false; // ↑5th == ↓4th, ↑6th == ↓3rd, ↑7th == ↓2nd
    } else if (info.direction === 'down') {
      effectiveUp = info.simpleGeneric >= 5; // ↓5th == ↑4th, ↓6th == ↑3rd, ↓7th == ↑2nd
    }
  }

  let directionalRule = '';
  let shortRule = '';

  if (category === 'repeated') {
    shortRule = '3 common tones · Static or Revoice (Close ↔ Open)';
    directionalRule = 'Repeated root: keep all 3 upper voices stationary (→), or revoice/arpeggiate them to switch between Close and Open structure while maintaining spacing and root doubling.';
  } else if (category === 'fourth-fifth') {
    if (effectiveUp) {
      shortRule = 'Bass ↑4th / ↓5th · 1 common tone → + 2 step ↑ (or all 3 ↓)';
      directionalRule = 'Bass moves ↑4th (or ↓5th): Method 1 — hold 1 common tone (→) and step the other 2 upper voices UP (↑2nd). Method 2 — move all 3 upper voices DOWN (↓2nd or ↓3rd) to the nearest chord tones. Method 3 — hold 1, leap 3rd→3rd to switch Close↔Open, step remaining voice.';
    } else {
      shortRule = 'Bass ↓4th / ↑5th · 1 common tone → + 2 step ↓ (or all 3 ↑)';
      directionalRule = 'Bass moves ↓4th (or ↑5th): Method 1 — hold 1 common tone (→) and step the other 2 upper voices DOWN (↓2nd). Method 2 — move all 3 upper voices UP (↑2nd or ↑3rd) to the nearest chord tones. Method 3 — hold 1, leap 3rd→3rd to switch Close↔Open, step remaining voice.';
    }
  } else if (category === 'third-sixth') {
    if (effectiveUp) {
      shortRule = 'Bass ↑3rd / ↓6th · Hold 2 common tones → + 1 steps ↓2nd';
      directionalRule = 'Bass moves ↑3rd (or ↓6th): hold BOTH common tones (→, →) in the same voices, and step the 1 remaining upper voice DOWN (↓2nd).';
    } else {
      shortRule = 'Bass ↓3rd / ↑6th · Hold 2 common tones → + 1 steps ↑2nd';
      directionalRule = 'Bass moves ↓3rd (or ↑6th): hold BOTH common tones (→, →) in the same voices, and step the 1 remaining upper voice UP (↑2nd).';
    }
  } else if (isDeceptive) {
    shortRule = 'Deceptive V → vi/VI · 7̂ ↑m2 1̂, other 2 voices ↓ (double 3rd!)';
    directionalRule = 'Deceptive progression (V → vi or V → VI): resolve the leading tone UP (↑m2) to 1̂, move the other two upper voices DOWN (↓2nd and ↓3rd), and double the 3rd of vi/VI to avoid parallel 5ths/8ves and augmented 2nds.';
  } else if (effectiveUp) {
    shortRule = 'Bass ↑2nd / ↓7th · 0 common tones · All 3 upper voices ↓';
    directionalRule = 'Bass steps ↑2nd (or leaps ↓7th): 0 common tones. Move ALL THREE upper voices DOWN (↓2nd or ↓3rd) in contrary motion to the bass.';
  } else {
    shortRule = 'Bass ↓2nd / ↑7th · 0 common tones · All 3 upper voices ↑';
    directionalRule = 'Bass steps ↓2nd (or leaps ↑7th): 0 common tones. Move ALL THREE upper voices UP (↑2nd or ↑3rd) in contrary motion to the bass.';
  }

  return {
    category,
    commonTones,
    commonToneCount: commonTones.length,
    bassDirection,
    bassIntervalLabel,
    isDeceptive,
    effectiveUp,
    shortRule,
    directionalRule,
  };
}

/**
 * Returns the 7 scale degrees of keyId tagged by membership in chord 1, chord 2, or both.
 */
export function getTriadOverlapData(keyId, numeral1, numeral2) {
  const scale = getScale(keyId);
  const t1 = buildTriad(keyId, numeral1);
  const t2 = buildTriad(keyId, numeral2);
  return scale.map(deg => {
    const in1 = t1.members.some(m => m.letter === deg.letter);
    const in2 = t2.members.some(m => m.letter === deg.letter);
    const acc1 = t1.members.find(m => m.letter === deg.letter)?.accidental ?? deg.accidental;
    const acc2 = t2.members.find(m => m.letter === deg.letter)?.accidental ?? deg.accidental;
    const displayAcc = in2 ? acc2 : acc1;
    const status = in1 && in2 ? 'both' : in1 ? 'c1' : in2 ? 'c2' : 'none';
    return {
      degree: deg.degree,
      letter: deg.letter,
      accidental: displayAcc,
      label: `${deg.letter}${formatAccidental(displayAcc)}`,
      status,
    };
  });
}
