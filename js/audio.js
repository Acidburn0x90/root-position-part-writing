/**
 * Pure Web Audio API chorale / electric-piano synthesizer.
 */

import { toMidi } from './theory.js';

let audioCtx = null;
let muted = false;
let activeStopper = null;

function ensureContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setMuted(val) {
  muted = Boolean(val);
  if (muted && activeStopper) {
    activeStopper();
  }
}

export function isMuted() {
  return muted;
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function triggerNote(ctx, master, midi, startTime, durationSec, gainScale = 0.16) {
  const freq = midiToFreq(midi);
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, startTime);

  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq, startTime);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1750, startTime);

  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  g1.gain.value = 0.7;
  g2.gain.value = 0.3;

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gainScale, startTime + 0.025);
  env.gain.exponentialRampToValueAtTime(gainScale * 0.65, startTime + Math.max(0.08, durationSec * 0.6));
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc1.connect(g1);
  osc2.connect(g2);
  g1.connect(filter);
  g2.connect(filter);
  filter.connect(env);
  env.connect(master);

  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(startTime + durationSec + 0.04);
  osc2.stop(startTime + durationSec + 0.04);
}

export function playNote(pitch, durationSec = 0.35) {
  if (muted || !pitch) return;
  const ctx = ensureContext();
  if (!ctx) return;

  const master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);

  triggerNote(ctx, master, toMidi(pitch), ctx.currentTime + 0.01, durationSec, 0.22);
}

export function playChord(voicing, durationSec = 1.1) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;

  const master = ctx.createGain();
  master.gain.value = 0.75;
  master.connect(ctx.destination);

  const now = ctx.currentTime + 0.02;
  const voices = ['bass', 'tenor', 'alto', 'soprano'];
  for (const v of voices) {
    const p = voicing[v];
    if (!p) continue;
    triggerNote(ctx, master, toMidi(p), now, durationSec, v === 'bass' ? 0.2 : 0.14);
  }
}

export function playProgression(chords, tempoBpm = 72, onChordIndex = null) {
  if (activeStopper) activeStopper();
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;

  const beatSec = 60 / tempoBpm;
  const chordDur = beatSec * 1.6;
  const stepSec = chordDur + 0.08;
  const now = ctx.currentTime + 0.03;

  const master = ctx.createGain();
  master.gain.value = 0.75;
  master.connect(ctx.destination);

  const timers = [];
  chords.forEach((ch, idx) => {
    const t = now + idx * stepSec;
    const voicing = ch.voicing ?? ch;
    for (const v of ['bass', 'tenor', 'alto', 'soprano']) {
      if (voicing[v]) {
        triggerNote(ctx, master, toMidi(voicing[v]), t, chordDur, v === 'bass' ? 0.2 : 0.14);
      }
    }
    if (onChordIndex) {
      timers.push(setTimeout(() => onChordIndex(idx), idx * stepSec * 1000));
    }
  });

  if (onChordIndex) {
    timers.push(setTimeout(() => onChordIndex(-1), chords.length * stepSec * 1000));
  }

  activeStopper = () => {
    timers.forEach(clearTimeout);
    try { master.disconnect(); } catch {}
    if (onChordIndex) onChordIndex(-1);
    activeStopper = null;
  };
}

export function playVoiceLine(chords, voiceName, tempoBpm = 72, onChordIndex = null) {
  if (activeStopper) activeStopper();
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;

  const beatSec = 60 / tempoBpm;
  const noteDur = beatSec * 1.4;
  const stepSec = noteDur + 0.06;
  const now = ctx.currentTime + 0.03;

  const master = ctx.createGain();
  master.gain.value = 0.85;
  master.connect(ctx.destination);

  const timers = [];
  chords.forEach((ch, idx) => {
    const voicing = ch.voicing ?? ch;
    const p = voicing[voiceName];
    if (p) {
      triggerNote(ctx, master, toMidi(p), now + idx * stepSec, noteDur, 0.24);
    }
    if (onChordIndex) {
      timers.push(setTimeout(() => onChordIndex(idx), idx * stepSec * 1000));
    }
  });

  if (onChordIndex) {
    timers.push(setTimeout(() => onChordIndex(-1), chords.length * stepSec * 1000));
  }

  activeStopper = () => {
    timers.forEach(clearTimeout);
    try { master.disconnect(); } catch {}
    if (onChordIndex) onChordIndex(-1);
    activeStopper = null;
  };
}
