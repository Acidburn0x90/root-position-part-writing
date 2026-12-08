/**
 * Application Shell: Hash Router, Theme & Audio Toggles, Global Keyboard Shortcuts.
 */

import { isMuted, setMuted, stopAudio } from './audio.js';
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

// Audio mute toggle
const muteToggle = document.getElementById('mute-toggle');
function updateMuteButton() {
  const m = isMuted();
  muteToggle.setAttribute('aria-pressed', String(m));
  muteToggle.querySelector('.btn-icon').textContent = m ? '🔇' : '🔊';
  muteToggle.querySelector('.btn-label').textContent = m ? 'Muted' : 'Sound On';
}

muteToggle.addEventListener('click', () => {
  setMuted(!isMuted());
  updateMuteButton();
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
    updateMuteButton();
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
