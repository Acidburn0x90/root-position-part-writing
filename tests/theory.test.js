import test from 'node:test';
import assert from 'node:assert/strict';
import { getVolume, setVolume } from '../js/audio.js';
import {
  KEY_ORDER,
  buildTriad,
  classifyRootMotion,
  formatPitchClass,
  getTriadOverlapData,
  intervalInfo,
  parsePitch,
  toMidi,
} from '../js/theory.js';

test('exact enharmonic interval distinction (A2 vs m3, A4 vs d5)', () => {
  const f4 = parsePitch('F4');
  const gSharp4 = parsePitch('G#4');
  const aFlat4 = parsePitch('Ab4');

  const a2 = intervalInfo(f4, gSharp4);
  assert.equal(a2.generic, 2);
  assert.equal(a2.semitones, 3);
  assert.equal(a2.quality, 'A2');
  assert.equal(a2.isAugmentedSecond, true);

  const m3 = intervalInfo(f4, aFlat4);
  assert.equal(m3.generic, 3);
  assert.equal(m3.semitones, 3);
  assert.equal(m3.quality, 'm3');
  assert.equal(m3.isAugmentedSecond, false);

  const fToB = intervalInfo(parsePitch('F4'), parsePitch('B4'));
  assert.equal(fToB.quality, 'A4');
  assert.equal(fToB.isTritone, true);

  const bToF = intervalInfo(parsePitch('B3'), parsePitch('F4'));
  assert.equal(bToF.quality, 'd5');
  assert.equal(bToF.isTritone, true);
  assert.equal(bToF.isDiminishedFifth, true);
});

test('all 8 keys build accurate triads including raised leading tone on minor V', () => {
  assert.equal(KEY_ORDER.length, 8);

  const cV = buildTriad('C', 'V');
  assert.deepEqual(cV.members.map(formatPitchClass), ['G', 'B', 'D']);

  const bbIV = buildTriad('Bb', 'IV');
  assert.deepEqual(bbIV.members.map(formatPitchClass), ['E♭', 'G', 'B♭']);

  // Minor keys raise 7th on V, keep natural 7th on III
  const aV = buildTriad('a', 'V');
  assert.deepEqual(aV.members.map(formatPitchClass), ['E', 'G♯', 'B']);

  const aIII = buildTriad('a', 'III');
  assert.deepEqual(aIII.members.map(formatPitchClass), ['C', 'E', 'G']);

  const eV = buildTriad('e', 'V');
  assert.deepEqual(eV.members.map(formatPitchClass), ['B', 'D♯', 'F♯']);

  const dV = buildTriad('d', 'V');
  assert.deepEqual(dV.members.map(formatPitchClass), ['A', 'C♯', 'E']);
});

test('triad overlap counts follow 3 / 1 / 2 / 0 rule', () => {
  const same = getTriadOverlapData('C', 'I', 'I').filter(d => d.status === 'both');
  assert.equal(same.length, 3);

  const fourth = getTriadOverlapData('C', 'I', 'IV').filter(d => d.status === 'both');
  assert.equal(fourth.length, 1);

  const third = getTriadOverlapData('C', 'I', 'vi').filter(d => d.status === 'both');
  assert.equal(third.length, 2);

  const second = getTriadOverlapData('C', 'IV', 'V').filter(d => d.status === 'both');
  assert.equal(second.length, 0);
});

test('directional root-motion classification specifies exact upper-voice direction', () => {
  // Bass up 2nd -> upper voices down
  const up2 = classifyRootMotion('C', 'IV', 'V', parsePitch('F2'), parsePitch('G2'));
  assert.equal(up2.category, 'second-seventh');
  assert.equal(up2.bassDirection, 'up');
  assert.match(up2.shortRule, /All 3 upper voices ↓/);

  // Bass down 2nd -> upper voices up
  const down2 = classifyRootMotion('C', 'vi', 'V', parsePitch('A2'), parsePitch('G2'));
  assert.equal(down2.category, 'second-seventh');
  assert.equal(down2.bassDirection, 'down');
  assert.match(down2.shortRule, /All 3 upper voices ↑/);

  // Bass down 3rd -> hold 2, remaining steps up
  const down3 = classifyRootMotion('C', 'I', 'vi', parsePitch('C3'), parsePitch('A2'));
  assert.equal(down3.category, 'third-sixth');
  assert.equal(down3.commonToneCount, 2);
  assert.match(down3.shortRule, /steps ↑2nd/);

  // Bass up 3rd -> hold 2, remaining steps down
  const up3 = classifyRootMotion('C', 'I', 'iii', parsePitch('C3'), parsePitch('E3'));
  assert.equal(up3.category, 'third-sixth');
  assert.match(up3.shortRule, /steps ↓2nd/);

  // Deceptive minor V -> VI
  const decMinor = classifyRootMotion('a', 'V', 'VI', parsePitch('E3'), parsePitch('F3'));
  assert.equal(decMinor.isDeceptive, true);
  assert.match(decMinor.shortRule, /double 3rd/);

  // MIDI sanity
  assert.equal(toMidi(parsePitch('C4')), 60);
});

test('compound and altered octave intervals classify accurately', () => {
  const p8 = intervalInfo(parsePitch('C3'), parsePitch('C4'));
  assert.equal(p8.quality, 'P8');
  assert.equal(p8.isPerfectOctaveOrUnison, true);

  const p15 = intervalInfo(parsePitch('C3'), parsePitch('C5'));
  assert.equal(p15.quality, 'P15');
  assert.equal(p15.isPerfectOctaveOrUnison, true);

  const d8 = intervalInfo(parsePitch('C4'), parsePitch('Cb5'));
  assert.equal(d8.quality, 'd8');
  assert.equal(d8.isPerfectOctaveOrUnison, false);

  const a15 = intervalInfo(parsePitch('C3'), parsePitch('C#5'));
  assert.equal(a15.quality, 'A15');
  assert.equal(a15.isPerfectOctaveOrUnison, false);

  const p12 = intervalInfo(parsePitch('F2'), parsePitch('C4'));
  assert.equal(p12.isPerfectFifth, true);
  assert.equal(p12.isPerfectOctaveOrUnison, false);
});

test('audio volume dial clamps cleanly between 0 and 1 without DOM', () => {
  assert.equal(setVolume(-0.5), 0);
  assert.equal(getVolume(), 0);
  assert.equal(setVolume(1.5), 1);
  assert.equal(getVolume(), 1);
  assert.equal(setVolume(0.6), 0.6);
  assert.equal(getVolume(), 0.6);
});
