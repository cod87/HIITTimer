(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = 'hiit-settings-v1';
  const PRESETS_KEY = 'hiit-presets-v1';
  const DEFAULTS = { work: 40, rest: 20, sets: 3, rounds: 2, roundRest: 60, prep: 5, labels: [], wake: true, sound: true };
  const LIMITS = { work: [1, 3600], rest: [0, 3600], sets: [1, 50], rounds: [1, 50], roundRest: [0, 3600], prep: [0, 60] };

  let cfg = Object.assign({}, DEFAULTS, safeLoad());

  function safeLoad() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); }
    catch { $('presetStatus').textContent = 'Changes could not be saved on this device.'; }
  }
  const clamp = (k, v) => Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], Math.round(Number(v)) || LIMITS[k][0]));

  /* ---------- Setup UI ---------- */
  document.querySelectorAll('.stepper').forEach((el) => {
    const k = el.dataset.for, step = Number(el.dataset.step);
    el.innerHTML = `<button type="button" aria-label="Decrease">−</button>
      <input id="${k}" type="number" inputmode="numeric" min="${LIMITS[k][0]}" max="${LIMITS[k][1]}">
      <button type="button" aria-label="Increase">+</button>`;
    const input = el.querySelector('input');
    input.value = cfg[k] = clamp(k, cfg[k]);
    const set = (v) => { cfg[k] = clamp(k, v); input.value = cfg[k]; onChange(); };
    el.children[0].onclick = () => set(cfg[k] - step);
    el.children[2].onclick = () => set(cfg[k] + step);
    input.onchange = () => set(input.value);
  });

  function renderLabels() {
    const list = $('labelList');
    list.innerHTML = '';
    for (let i = 0; i < cfg.sets; i++) {
      const row = document.createElement('div');
      row.className = 'lrow';
      const n = document.createElement('span');
      n.textContent = i + 1;
      const inp = document.createElement('input');
      inp.type = 'text'; inp.maxLength = 30; inp.placeholder = `Work ${i + 1}`;
      inp.value = cfg.labels[i] || '';
      inp.setAttribute('aria-label', `Label for work period ${i + 1}`);
      inp.oninput = () => { cfg.labels[i] = inp.value; save(); };
      row.append(n, inp);
      list.append(row);
    }
  }

  $('applyAll').onclick = () => {
    const v = $('bulkLabel').value;
    cfg.labels = Array.from({ length: cfg.sets }, () => v);
    save(); renderLabels();
  };

  $('wake').checked = cfg.wake;
  $('sound').checked = cfg.sound;
  $('wake').onchange = () => { cfg.wake = $('wake').checked; save(); if (!cfg.wake) releaseWake(); else if (running) requestWake(); };
  $('sound').onchange = () => { cfg.sound = $('sound').checked; save(); };

  const fmt = (s) => s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);

  function build() {
    const out = [];
    if (cfg.prep > 0) out.push({ type: 'prep', dur: cfg.prep, label: 'Get ready' });
    for (let r = 1; r <= cfg.rounds; r++) {
      for (let s = 1; s <= cfg.sets; s++) {
        out.push({ type: 'work', dur: cfg.work, round: r, set: s, label: (cfg.labels[s - 1] || '').trim() });
        const lastSet = s === cfg.sets, lastRound = r === cfg.rounds;
        if (lastSet && lastRound) break;
        if (lastSet) { if (cfg.roundRest > 0) out.push({ type: 'roundrest', dur: cfg.roundRest, round: r }); }
        else if (cfg.rest > 0) out.push({ type: 'rest', dur: cfg.rest, round: r, set: s });
      }
    }
    return out;
  }

  function onChange() {
    cfg.labels.length = cfg.sets;
    save(); renderLabels();
    const total = build().filter((p) => p.type !== 'prep').reduce((a, p) => a + p.dur, 0);
    $('summary').textContent = `${cfg.rounds} round${cfg.rounds > 1 ? 's' : ''} × ${cfg.sets} work periods · total ${Math.floor(total / 60)}m ${String(total % 60).padStart(2, '0')}s`;
  }
  cfg.labels = Array.from({ length: cfg.sets }, (_, i) => (cfg.labels || [])[i] || '');
  onChange();

  /* ---------- Saved timers ---------- */
  function readPresets() {
    try {
      const saved = JSON.parse(localStorage.getItem(PRESETS_KEY) || '[]');
      if (!Array.isArray(saved)) throw new Error('Invalid saved timers');
      return saved.filter((preset) => preset && typeof preset.name === 'string' && preset.settings && typeof preset.settings === 'object');
    } catch {
      $('presetStatus').textContent = 'Saved timers could not be read on this device.';
      return null;
    }
  }
  function renderPresets(selectedName) {
    const presets = readPresets();
    const list = $('presetList');
    list.replaceChildren();
    if (!presets) {
      $('savePreset').disabled = $('loadPreset').disabled = $('deletePreset').disabled = true;
      return;
    }
    const placeholder = document.createElement('option');
    placeholder.value = ''; placeholder.textContent = presets.length ? 'Select a saved timer' : 'No saved timers yet';
    list.append(placeholder);
    presets.forEach(({ name }) => {
      const option = document.createElement('option');
      option.value = name; option.textContent = name; list.append(option);
    });
    list.value = selectedName || '';
    $('loadPreset').disabled = $('deletePreset').disabled = !list.value;
  }
  function writePresets(presets, selectedName, message) {
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
      renderPresets(selectedName);
      $('presetStatus').textContent = message;
    } catch {
      $('presetStatus').textContent = 'Saved timers could not be updated on this device.';
    }
  }
  $('presetList').onchange = () => {
    $('loadPreset').disabled = $('deletePreset').disabled = !$('presetList').value;
  };
  $('savePreset').onclick = () => {
    const name = $('presetName').value.trim();
    if (!name) { $('presetStatus').textContent = 'Enter a name for your timer.'; $('presetName').focus(); return; }
    const presets = readPresets();
    if (!presets) return;
    const existing = presets.findIndex((preset) => preset.name.toLowerCase() === name.toLowerCase());
    if (existing !== -1 && !confirm(`Replace the saved timer "${presets[existing].name}"?`)) return;
    const preset = { name, settings: { ...cfg, labels: [...cfg.labels] } };
    if (existing === -1) presets.push(preset); else presets[existing] = preset;
    writePresets(presets, name, `Saved "${name}" on this device.`);
  };
  $('loadPreset').onclick = () => {
    const presets = readPresets();
    if (!presets) return;
    const preset = presets.find(({ name }) => name === $('presetList').value);
    if (!preset) return;
    const settings = preset.settings;
    Object.keys(LIMITS).forEach((key) => { cfg[key] = clamp(key, settings[key] ?? DEFAULTS[key]); $(key).value = cfg[key]; });
    cfg.labels = Array.from({ length: cfg.sets }, (_, i) =>
      Array.isArray(settings.labels) && typeof settings.labels[i] === 'string' ? settings.labels[i].slice(0, 30) : '');
    cfg.wake = typeof settings.wake === 'boolean' ? settings.wake : DEFAULTS.wake;
    cfg.sound = typeof settings.sound === 'boolean' ? settings.sound : DEFAULTS.sound;
    $('wake').checked = cfg.wake; $('sound').checked = cfg.sound;
    $('presetName').value = preset.name;
    onChange();
    $('presetStatus').textContent = `Loaded "${preset.name}".`;
  };
  $('deletePreset').onclick = () => {
    const name = $('presetList').value;
    const presets = readPresets();
    if (!presets || !name || !confirm(`Delete the saved timer "${name}"?`)) return;
    writePresets(presets.filter((preset) => preset.name !== name), '', `Deleted "${name}".`);
  };
  renderPresets();

  /* ---------- Audio ---------- */
  let ac;
  function unlockAudio() {
    if (!cfg.sound) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error('Web Audio is not supported');
      if (!ac || ac.state === 'closed') ac = new AudioContext();
      // Start a silent buffer in the user gesture to unlock audio on iOS.
      const source = ac.createBufferSource();
      source.buffer = ac.createBuffer(1, 1, ac.sampleRate);
      source.connect(ac.destination); source.start();
      if (ac.state !== 'running') ac.resume().catch(audioError);
      $('audioStatus').textContent = $('timerAudioStatus').textContent = '';
    } catch (error) { audioError(error); }
  }
  function audioError(error) {
    console.error('Unable to play timer sounds:', error);
    $('audioStatus').textContent = $('timerAudioStatus').textContent = 'Sound could not start. Check your device sound settings and try again.';
  }
  function tone(freq, t0, dur, vol = 0.5, type = 'sine') {
    const a = ac, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  // Bell: inharmonic partials with long decay
  function bell(base, t0, dur = 1.6, vol = 0.45) {
    [[1, 1], [2.76, .5], [5.4, .25], [8.93, .12]].forEach(([m, v]) => tone(base * m, t0, dur / m ** 0.3, vol * v));
  }
  function play(kind) {
    if (!cfg.sound || !ac) return;
    const t = ac.currentTime;
    if (kind === 'work') { // high, triple strike: go!
      bell(1046, t); bell(1046, t + 0.22); bell(1568, t + 0.44, 2);
    } else if (kind === 'rest') { // low, soft descending two-note
      bell(523, t, 2); bell(392, t + 0.5, 2.4);
    } else if (kind === 'roundrest') {
      bell(523, t, 2); bell(392, t + 0.5, 2); bell(294, t + 1, 2.6);
    } else if (kind === 'done') {
      [523, 659, 784, 1046].forEach((f, i) => bell(f, t + i * 0.2, 2));
    } else if (kind === 'tick') {
      tone(880, t, 0.12, 0.3, 'square');
    }
  }

  /* ---------- Wake lock ---------- */
  let wakeLock = null;
  async function requestWake() {
    if (!cfg.wake || !('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch { /* denied or unsupported */ }
  }
  function releaseWake() { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && running && !wakeLock) requestWake();
    if (document.visibilityState === 'visible' && running && !paused) {
      cancelAnimationFrame(raf);
      tick();
    }
  });

  /* ---------- Timer ---------- */
  let plan = [], idx = 0, running = false, paused = false, endAt = 0, remainingMs = 0, raf = 0, lastShown = -1;
  const NAMES = { prep: 'GET READY', work: 'WORK', rest: 'REST', roundrest: 'ROUND REST', done: 'DONE!' };

  function startWorkout() {
    plan = build();
    unlockAudio();
    $('setup').hidden = true; $('timer').hidden = false;
    running = true; paused = false;
    requestWake();
    enter(0);
  }

  function enter(i, silent) {
    idx = i;
    const p = plan[i];
    if (!p) return finish();
    remainingMs = p.dur * 1000;
    endAt = performance.now() + remainingMs;
    lastShown = -1;
    document.body.dataset.phase = p.type;
    $('phaseName').textContent = NAMES[p.type];
    const lab = p.type === 'work' ? (p.label || `Work ${p.set}`) : p.type === 'roundrest' ? `Round ${p.round} complete` : '';
    $('label').textContent = lab;
    $('progress').textContent = p.type === 'prep' ? '' : `Round ${p.round}/${cfg.rounds} · Set ${p.set || cfg.sets}/${cfg.sets}`;
    if (p.type === 'roundrest') $('progress').textContent = `Round ${p.round}/${cfg.rounds}`;
    const n = plan[i + 1];
    $('next').textContent = n ? 'Next: ' + (n.type === 'work' ? (n.label || `Work ${n.set}`) : NAMES[n.type].toLowerCase()) + ` (${fmt(n.dur)})` : 'Last one!';
    if (!silent && p.type !== 'prep') play(p.type);
    cancelAnimationFrame(raf);
    if (!paused) raf = requestAnimationFrame(tick);
    draw();
  }

  function draw() {
    const secs = Math.max(0, Math.ceil(remainingMs / 1000));
    if (secs !== lastShown) {
      lastShown = secs;
      $('clock').textContent = fmt(secs);
      $('clock').style.setProperty('--clock-chars', fmt(secs).length);
      document.title = `${fmt(secs)} · ${NAMES[plan[idx].type]}`;
      if (!paused && secs > 0 && secs <= 3) play('tick');
    }
  }

  function tick() {
    remainingMs = endAt - performance.now();
    if (remainingMs <= 0) { enter(idx + 1); return; }
    draw();
    if (!document.hidden) raf = requestAnimationFrame(tick);
  }
  // rAF stops in background tabs; keep time advancing and phases flipping
  setInterval(() => { if (running && !paused && document.hidden) tick(); }, 500);

  function finish() {
    cancelAnimationFrame(raf);
    running = false;
    document.body.dataset.phase = 'done';
    $('phaseName').textContent = NAMES.done;
    $('label').textContent = 'Workout complete';
    $('clock').textContent = '✓';
    $('clock').style.setProperty('--clock-chars', 1);
    $('progress').textContent = ''; $('next').textContent = '';
    $('pause').hidden = $('prev').hidden = $('skip').hidden = true;
    $('stop').setAttribute('aria-label', 'Close'); $('stop').title = 'Close';
    play('done');
    releaseWake();
  }

  function stop() {
    cancelAnimationFrame(raf);
    running = false; paused = false;
    releaseWake();
    document.body.dataset.phase = 'setup';
    document.title = 'HIIT Timer';
    $('timer').hidden = true; $('setup').hidden = false;
    $('pause').hidden = $('prev').hidden = $('skip').hidden = false;
    setPauseButton(false);
    $('stop').setAttribute('aria-label', 'Stop'); $('stop').title = 'Stop';
  }

  $('start').onclick = startWorkout;
  $('stop').onclick = stop;
  $('skip').onclick = () => { if (running) enter(idx + 1); };
  $('prev').onclick = () => {
    if (!running) return;
    // restart current phase, or go back one if near its start
    const elapsed = plan[idx].dur * 1000 - remainingMs;
    enter(elapsed > 2000 || idx === 0 ? idx : idx - 1, true);
  };
  $('pause').onclick = () => {
    if (!running) return;
    paused = !paused;
    setPauseButton(paused);
    if (paused) { cancelAnimationFrame(raf); remainingMs = endAt - performance.now(); }
    else { unlockAudio(); endAt = performance.now() + remainingMs; raf = requestAnimationFrame(tick); requestWake(); }
  };
  function setPauseButton(isPaused) {
    const text = isPaused ? 'Resume' : 'Pause';
    $('pause').setAttribute('aria-label', text); $('pause').title = text;
    $('pause').querySelector('.pause-icon').hidden = isPaused;
    $('pause').querySelector('.play-icon').hidden = !isPaused;
  }

  document.addEventListener('keydown', (e) => {
    if (!running || e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { e.preventDefault(); $('pause').click(); }
    else if (e.code === 'ArrowRight') $('skip').click();
    else if (e.code === 'ArrowLeft') $('prev').click();
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
