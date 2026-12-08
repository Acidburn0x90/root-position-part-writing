/**
 * Pure Web Audio API chorale / electric-piano synthesizer with shared limiter.
 */

import { toMidi } from './theory.js';

let audioCtx = null;
let sharedMaster = null;
let muted = false;
let volume = 0.75;
let activeStopper = null;

function effectiveGain() {
  return muted || volume <= 0 ? 0 : Math.pow(volume, 1.6);
}

function applyMasterGain() {
  if (sharedMaster && audioCtx) {
    sharedMaster.gain.setTargetAtTime(effectiveGain(), audioCtx.currentTime, 0.015);
  }
}

function ensureContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.12;

    sharedMaster = audioCtx.createGain();
    sharedMaster.gain.value = effectiveGain();
    sharedMaster.connect(compressor);
    compressor.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function stopAudio() {
  if (activeStopper) {
    activeStopper();
  }
}

export function setMuted(val) {
  muted = Boolean(val);
  applyMasterGain();
  if (muted) stopAudio();
}

export function isMuted() {
  return muted;
}

export function getVolume() {
  return volume;
}

export function setVolume(val) {
  const num = Number(val);
  volume = Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : volume;
  if (volume > 0 && muted) muted = false;
  applyMasterGain();
  return volume;
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function triggerNote(ctx, dest, midi, startTime, durationSec, gainScale = 0.16) {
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
  env.connect(dest);

  osc1.onended = () => {
    try { env.disconnect(); } catch {}
  };

  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(startTime + durationSec + 0.04);
  osc2.stop(startTime + durationSec + 0.04);
}

export function playNote(pitch, durationSec = 0.35) {
  if (muted || !pitch) return;
  const ctx = ensureContext();
  if (!ctx || !sharedMaster) return;

  triggerNote(ctx, sharedMaster, toMidi(pitch), ctx.currentTime + 0.01, durationSec, 0.22);
}

export function playChord(voicing, durationSec = 1.1) {
  if (muted || !voicing) return;
  const ctx = ensureContext();
  if (!ctx || !sharedMaster) return;

  const now = ctx.currentTime + 0.02;
  for (const v of ['bass', 'tenor', 'alto', 'soprano']) {
    const p = voicing[v];
    if (!p) continue;
    triggerNote(ctx, sharedMaster, toMidi(p), now, durationSec, v === 'bass' ? 0.2 : 0.14);
  }
}

export function playProgression(chords, tempoBpm = 72, onChordIndex = null) {
  stopAudio();
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx || !sharedMaster) return;

  const beatSec = 60 / tempoBpm;
  const chordDur = beatSec * 1.6;
  const stepSec = chordDur + 0.08;
  const now = ctx.currentTime + 0.03;

  const seqGain = ctx.createGain();
  seqGain.gain.value = 0.9;
  seqGain.connect(sharedMaster);

  const timers = [];
  chords.forEach((ch, idx) => {
    const t = now + idx * stepSec;
    const voicing = ch.voicing ?? ch;
    for (const v of ['bass', 'tenor', 'alto', 'soprano']) {
      if (voicing[v]) {
        triggerNote(ctx, seqGain, toMidi(voicing[v]), t, chordDur, v === 'bass' ? 0.2 : 0.14);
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
    try { seqGain.disconnect(); } catch {}
    if (onChordIndex) onChordIndex(-1);
    activeStopper = null;
  };
}

export function playVoiceLine(chords, voiceName, tempoBpm = 72, onChordIndex = null) {
  stopAudio();
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx || !sharedMaster) return;

  const beatSec = 60 / tempoBpm;
  const noteDur = beatSec * 1.4;
  const stepSec = noteDur + 0.06;
  const now = ctx.currentTime + 0.03;

  const seqGain = ctx.createGain();
  seqGain.gain.value = 1.0;
  seqGain.connect(sharedMaster);

  const timers = [];
  chords.forEach((ch, idx) => {
    const voicing = ch.voicing ?? ch;
    const p = voicing[voiceName];
    if (p) {
      triggerNote(ctx, seqGain, toMidi(p), now + idx * stepSec, noteDur, 0.24);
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
    try { seqGain.disconnect(); } catch {}
    if (onChordIndex) onChordIndex(-1);
    activeStopper = null;
  };
}
