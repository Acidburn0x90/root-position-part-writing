/**
 * Application Shell: Hash Router, Theme & Audio Toggles, Global Keyboard Shortcuts.
 */

import { getVolume, isMuted, setMuted, setVolume, stopAudio } from './audio.js';
import { renderDrillsView } from './drills.js';
import { renderLessonsView } from './lessons.js';
import { renderReferenceView } from './reference.js';
import { renderSandboxView } from './sandbox.js';

const VIEWS = {
  lessons: renderLessonsView,
  sandbox: renderSandboxView,
  drills: renderDrillsView,
  reference: renderReferenceView,
};

const appState = {
  currentView: 'lessons',
  playCurrent: null,
  onVoiceKey: null,
  onNudge: null,
  onNextQuestion: null,
  navigate(viewName) {
    if (!VIEWS[viewName]) return;
    window.location.hash = `#${viewName}`;
  },
};

function getViewFromHash() {
  const hash = window.location.hash.replace('#', '').trim();
  return VIEWS[hash] ? hash : 'lessons';
}

function mountView() {
  stopAudio();
  const view = getViewFromHash();
  appState.currentView = view;
  appState.playCurrent = null;
  appState.onVoiceKey = null;
  appState.onNudge = null;
  appState.onNextQuestion = null;

  document.querySelectorAll('#main-nav .nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  const container = document.getElementById('app-view');
  try {
    VIEWS[view](container, appState);
  } catch (err) {
    console.error(`Failed to render view "${view}":`, err);
    container.innerHTML = `
      <div class="card">
        <div class="card-title"><span>Unable to load view</span></div>
        <p style="margin:0; color:var(--crimson); font-size:0.9rem;">${err?.message ?? String(err)}</p>
      </div>
    `;
  }
}

function getSavedTheme() {
  try {
    return localStorage.getItem('rp-theme') || 'light';
  } catch {
    return 'light';
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem('rp-theme', theme);
  } catch {}
}

// Theme initialization & toggle
const themeToggle = document.getElementById('theme-toggle');
const savedTheme = getSavedTheme();
document.documentElement.setAttribute('data-theme', savedTheme);
updateThemeButton(savedTheme);

function updateThemeButton(theme) {
  const isDark = theme === 'dark';
  themeToggle.setAttribute('aria-pressed', String(isDark));
  themeToggle.querySelector('.btn-icon').textContent = isDark ? '☀' : '☾';
  themeToggle.querySelector('.btn-label').textContent = isDark ? 'Light' : 'Dark';
}

themeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  saveTheme(next);
  updateThemeButton(next);
});

// Audio mute toggle & rotary volume dial
const muteToggle = document.getElementById('mute-toggle');
const volumeDial = document.getElementById('volume-dial');
const volumeArc = document.getElementById('volume-arc');
const volumePointer = document.getElementById('volume-pointer');
const volumeReadout = document.getElementById('volume-readout');

function getSavedVolume() {
  try {
    const raw = localStorage.getItem('rp-volume');
    if (raw === null) return 0.75;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : 0.75;
  } catch {
    return 0.75;
  }
}

function saveVolume(val) {
  try {
    localStorage.setItem('rp-volume', String(val));
  } catch {}
}

function renderAudioControls() {
  const m = isMuted();
  const vol = getVolume();
  const pct = Math.round(vol * 100);
  const displayPct = m ? 0 : pct;

  muteToggle.setAttribute('aria-pressed', String(m));
  muteToggle.querySelector('.btn-icon').textContent =
    m || pct === 0 ? '🔇' : pct < 50 ? '🔉' : '🔊';

  const angle = -135 + (displayPct / 100) * 270;
  volumePointer.setAttribute('transform', `rotate(${angle} 16 16)`);
  volumeArc.setAttribute('stroke-dasharray', '100');
  volumeArc.setAttribute('stroke-dashoffset', String(100 - displayPct));
  volumeDial.setAttribute('aria-valuenow', String(pct));
  volumeReadout.textContent = m ? 'Mute' : `${pct}%`;
}

setVolume(getSavedVolume());
renderAudioControls();

function updateVolume(nextVal) {
  const clamped = setVolume(nextVal);
  saveVolume(clamped);
  renderAudioControls();
}

muteToggle.addEventListener('click', () => {
  setMuted(!isMuted());
  renderAudioControls();
});

let dialDrag = null;
volumeDial.addEventListener('pointerdown', evt => {
  evt.preventDefault();
  volumeDial.focus();
  dialDrag = { startY: evt.clientY, startVol: getVolume() };
  volumeDial.setPointerCapture?.(evt.pointerId);
});

volumeDial.addEventListener('pointermove', evt => {
  if (!dialDrag) return;
  const deltaY = dialDrag.startY - evt.clientY;
  updateVolume(dialDrag.startVol + deltaY / 120);
});

const endDialDrag = evt => {
  if (!dialDrag) return;
  dialDrag = null;
  if (volumeDial.hasPointerCapture?.(evt.pointerId)) {
    volumeDial.releasePointerCapture(evt.pointerId);
  }
};
volumeDial.addEventListener('pointerup', endDialDrag);
volumeDial.addEventListener('pointercancel', endDialDrag);

volumeDial.addEventListener('wheel', evt => {
  evt.preventDefault();
  const step = evt.deltaY < 0 ? 0.05 : -0.05;
  updateVolume(getVolume() + step);
}, { passive: false });

volumeDial.addEventListener('dblclick', () => updateVolume(0.75));

volumeDial.addEventListener('keydown', evt => {
  if (evt.key === 'ArrowUp' || evt.key === 'ArrowRight') {
    evt.preventDefault();
    updateVolume(getVolume() + 0.05);
  } else if (evt.key === 'ArrowDown' || evt.key === 'ArrowLeft') {
    evt.preventDefault();
    updateVolume(getVolume() - 0.05);
  } else if (evt.key === 'Home') {
    evt.preventDefault();
    updateVolume(0);
  } else if (evt.key === 'End') {
    evt.preventDefault();
    updateVolume(1);
  }
});

// Nav clicks
document.querySelectorAll('#main-nav .nav-btn').forEach(btn => {
  btn.addEventListener('click', () => appState.navigate(btn.dataset.view));
});

// Global keyboard shortcuts
window.addEventListener('keydown', evt => {
  const tag = evt.target?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

  if (evt.code === 'Space' && appState.playCurrent) {
    evt.preventDefault();
    appState.playCurrent();
  } else if (evt.key === 'm' || evt.key === 'M') {
    setMuted(!isMuted());
    renderAudioControls();
  } else if (['1', '2', '3', '4'].includes(evt.key) && appState.onVoiceKey) {
    appState.onVoiceKey(Number(evt.key));
  } else if (evt.key === 'ArrowUp' && appState.onNudge) {
    evt.preventDefault();
    appState.onNudge(1);
  } else if (evt.key === 'ArrowDown' && appState.onNudge) {
    evt.preventDefault();
    appState.onNudge(-1);
  } else if (evt.key === 'Enter' && appState.onNextQuestion) {
    evt.preventDefault();
    appState.onNextQuestion();
  }
});

window.addEventListener('hashchange', mountView);
mountView();
