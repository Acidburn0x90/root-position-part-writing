/**
 * Quick-Reference Cheat Sheet & Interactive Decision Tree (Tonal Harmony, 9th Ed. Ch. 5–6).
 */

import { playProgression } from './audio.js';
import { renderGrandStaff } from './staff.js';
import {
  KEY_ORDER,
  classifyRootMotion,
  getKey,
  getTriadOverlapData,
} from './theory.js';
import {
  VOICE_RANGES,
  buildDefaultVoicing,
  chooseNextBass,
  solveProgression,
} from './validator.js';

export function renderReferenceView(container, appState) {
  let keyId = 'C';
  let n1 = 'I';
  let n2 = 'IV';
  let bassDir = 'up';
  let playingIdx = -1;

  function render() {
    const key = getKey(keyId);
    const isMinorViToV = key.mode === 'minor' && n1 === 'VI' && n2 === 'V';
    const c1 = { numeral: n1, voicing: buildDefaultVoicing(keyId, n1, 'close', null, { doubleThird: isMinorViToV }) };
    const bass2 = chooseNextBass(keyId, n2, c1.voicing.bass, bassDir, c1.voicing.tenor);
    const sols = solveProgression(keyId, c1, n2, bass2);
    const c2 = { numeral: n2, voicing: sols[0]?.voicing ?? buildDefaultVoicing(keyId, n2, 'close') };
    const motion = classifyRootMotion(keyId, n1, n2, c1.voicing.bass, c2.voicing.bass);
    const overlap = getTriadOverlapData(keyId, n1, n2);

    container.innerHTML = `
      <div class="card" style="margin-bottom: 1rem;">
        <div class="card-title">
          <span>Interactive Bass-Movement Decision Tree</span>
          <button type="button" class="btn btn-sm no-print" id="ref-print">🖨 Print Cheat Sheet</button>
        </div>

        <div class="control-row no-print" style="margin-bottom: 0.75rem;">
          <div class="field">
            <label for="ref-key">Key</label>
            <select id="ref-key">
              ${KEY_ORDER.map(k => `<option value="${k}" ${k === keyId ? 'selected' : ''}>${getKey(k).name}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="ref-n1">Chord 1</label>
            <select id="ref-n1">
              ${key.numerals.map(n => `<option value="${n}" ${n === n1 ? 'selected' : ''}>${n}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="ref-n2">Chord 2</label>
            <select id="ref-n2">
              ${key.numerals.map(n => `<option value="${n}" ${n === n2 ? 'selected' : ''}>${n}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Bass Direction</label>
            <div class="pill-group">
              <button type="button" class="pill-btn ${bassDir === 'up' ? 'active' : ''}" data-bdir="up">↑ Up</button>
              <button type="button" class="pill-btn ${bassDir === 'down' ? 'active' : ''}" data-bdir="down">↓ Down</button>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="ref-play" style="align-self:flex-end;">▶ Play Example</button>
        </div>

        <div class="direction-banner">
          <div>
            <strong>${n1} → ${n2} (${motion.bassIntervalLabel}):</strong> ${motion.directionalRule}
          </div>
        </div>

        <div class="overlap-strip">
          ${overlap.map(d => `
            <div class="overlap-cell ${d.status}">
              <div class="deg">${d.degree}̂</div>
              <div class="note">${d.label}</div>
            </div>
          `).join('')}
        </div>

        <div class="tree-grid">
          <div class="tree-node ${motion.category === 'repeated' ? 'active' : ''}">
            <strong>1. Repeated Root</strong><br>
            <span class="badge badge-teal">3 common tones</span>
            <p style="margin:0.4rem 0 0; font-size:0.82rem; color:var(--ink-muted);">
              Keep upper 3 static (→), or revoice/arpeggiate to switch Close ↔ Open.
            </p>
          </div>
          <div class="tree-node ${motion.category === 'fourth-fifth' ? 'active' : ''}">
            <strong>2. 4th or 5th Apart</strong><br>
            <span class="badge badge-teal">1 common tone</span>
            <p style="margin:0.4rem 0 0; font-size:0.82rem; color:var(--ink-muted);">
              <strong>↑4th / ↓5th:</strong> Hold 1, 2 step ↑ (or all 3 ↓).<br>
              <strong>↓4th / ↑5th:</strong> Hold 1, 2 step ↓ (or all 3 ↑).
            </p>
          </div>
          <div class="tree-node ${motion.category === 'third-sixth' ? 'active' : ''}">
            <strong>3. 3rd or 6th Apart</strong><br>
            <span class="badge badge-teal">2 common tones</span>
            <p style="margin:0.4rem 0 0; font-size:0.82rem; color:var(--ink-muted);">
              <strong>↓3rd / ↑6th:</strong> Hold 2, 1 steps ↑2nd.<br>
              <strong>↑3rd / ↓6th:</strong> Hold 2, 1 steps ↓2nd.
            </p>
          </div>
          <div class="tree-node ${motion.category === 'second-seventh' ? 'active' : ''}">
            <strong>4. 2nd or 7th Apart</strong><br>
            <span class="badge badge-amber">0 common tones</span>
            <p style="margin:0.4rem 0 0; font-size:0.82rem; color:var(--ink-muted);">
              <strong>↑2nd:</strong> All 3 ↓ · <strong>↓2nd:</strong> All 3 ↑.<br>
              <strong>Deceptive V → vi/VI:</strong> 7̂ ↑m2 1̂, other 2 ↓ (double 3rd!).
            </p>
          </div>
        </div>

        <div class="staff-card" style="margin-top: 0.85rem; box-shadow:none;">
          <div id="ref-staff"></div>
        </div>
      </div>

      <div class="card" style="margin-bottom: 1rem;">
        <div class="card-title"><span>Directional Voice-Leading Summary Table</span></div>
        <table class="ref-table">
          <thead>
            <tr>
              <th>Bass Movement</th>
              <th>Common Tones</th>
              <th>Exact Upper-Voice Motion (S, A, T)</th>
              <th>Example</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Repeated Root</strong> (→ or ↑/↓8ve)</td>
              <td>3</td>
              <td>Hold all 3 (→), or arpeggiate/revoice to switch Close ↔ Open.</td>
              <td>I → I</td>
            </tr>
            <tr>
              <td><strong>Bass ↑4th or ↓5th</strong></td>
              <td>1</td>
              <td><strong>M1:</strong> Hold 1 (→), other 2 step <strong>↑2nd</strong>.<br><strong>M2:</strong> All 3 move <strong>↓</strong> (↓2nd/↓3rd).<br><strong>M3:</strong> Hold 1, 3rd leaps to 3rd (Close ↔ Open).</td>
              <td>I → IV, V → I</td>
            </tr>
            <tr>
              <td><strong>Bass ↓4th or ↑5th</strong></td>
              <td>1</td>
              <td><strong>M1:</strong> Hold 1 (→), other 2 step <strong>↓2nd</strong>.<br><strong>M2:</strong> All 3 move <strong>↑</strong> (↑2nd/↑3rd).<br><strong>M3:</strong> Hold 1, 3rd leaps to 3rd (Close ↔ Open).</td>
              <td>I → V, IV → I</td>
            </tr>
            <tr>
              <td><strong>Bass ↓3rd or ↑6th</strong></td>
              <td>2</td>
              <td>Hold BOTH common tones (→, →); remaining 1 voice steps <strong>↑2nd</strong>.</td>
              <td>I → vi, i → VI</td>
            </tr>
            <tr>
              <td><strong>Bass ↑3rd or ↓6th</strong></td>
              <td>2</td>
              <td>Hold BOTH common tones (→, →); remaining 1 voice steps <strong>↓2nd</strong>.</td>
              <td>I → iii, IV → vi</td>
            </tr>
            <tr>
              <td><strong>Bass ↑2nd</strong> (standard)</td>
              <td>0</td>
              <td>All 3 upper voices move <strong>↓</strong> (↓2nd or ↓3rd), contrary to bass.</td>
              <td>IV → V, ii → iii</td>
            </tr>
            <tr>
              <td><strong>Bass ↓2nd</strong> (standard)</td>
              <td>0</td>
              <td>All 3 upper voices move <strong>↑</strong> (↑2nd or ↑3rd), contrary to bass.</td>
              <td>vi → V, V → IV</td>
            </tr>
            <tr>
              <td><strong>Bass ↑2nd — Deceptive</strong></td>
              <td>0</td>
              <td>7̂ steps <strong>↑m2</strong> to 1̂; other 2 move <strong>↓</strong> (↓2nd & ↓3rd). <strong>Double the 3rd</strong> of vi/VI.</td>
              <td>V → vi, V → VI</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="trap-grid">
        <div class="card">
          <div class="card-title"><span>Top 3 Exam Traps</span></div>
          <ul style="margin:0; padding-left:1.15rem; font-size:0.86rem; color:var(--ink-muted);">
            <li><strong>IV → V Parallels:</strong> 0 common tones—if any voice moves up with the bass, parallel 5ths/8ves happen immediately.</li>
            <li><strong>Minor V → VI Augmented 2nd:</strong> Never drop ♯7̂ down to 6̂ (e.g., G♯ → F). Resolve ♯7̂ ↑m2 to 1̂ and double the 3rd!</li>
            <li><strong>Spacing &gt; Octave:</strong> Keep S–A ≤ 8ve and A–T ≤ 8ve at all times (only T–B may exceed an octave).</li>
          </ul>
        </div>
        <div class="card">
          <div class="card-title"><span>SATB Ranges & Global Checklist</span></div>
          <ul style="margin:0; padding-left:1.15rem; font-size:0.86rem; color:var(--ink-muted);">
            ${Object.entries(VOICE_RANGES).map(([v, r]) => `
              <li><strong style="text-transform:capitalize;">${v}:</strong> ${r.minLabel} – ${r.maxLabel}</li>
            `).join('')}
            <li style="margin-top:0.35rem;">No voice crossing or overlap · Never double 7̂ · No parallel or contrary P5/P8 · No direct outer 5th/8ve on Soprano leap.</li>
          </ul>
        </div>
      </div>
    `;

    const renderRefStaff = () => {
      const el = container.querySelector('#ref-staff');
      if (!el) return;
      renderGrandStaff(el, {
        keyId,
        chords: [c1, c2],
        activeChordIndex: playingIdx,
        validation: sols[0]?.validation ?? null,
        showArrows: true,
      });
    };

    renderRefStaff();

    container.querySelector('#ref-key').addEventListener('change', e => {
      keyId = e.target.value;
      const nk = getKey(keyId);
      n1 = nk.numerals[0];
      n2 = nk.numerals[Math.min(3, nk.numerals.length - 1)];
      render();
    });
    container.querySelector('#ref-n1').addEventListener('change', e => {
      n1 = e.target.value;
      render();
    });
    container.querySelector('#ref-n2').addEventListener('change', e => {
      n2 = e.target.value;
      render();
    });
    container.querySelectorAll('[data-bdir]').forEach(btn => {
      btn.addEventListener('click', () => {
        bassDir = btn.dataset.bdir;
        render();
      });
    });

    const playFn = () => {
      playProgression([c1, c2], 70, idx => {
        playingIdx = idx;
        renderRefStaff();
      });
    };
    appState.playCurrent = playFn;
    container.querySelector('#ref-play').addEventListener('click', playFn);
    container.querySelector('#ref-print').addEventListener('click', () => window.print());
  }

  render();
}
