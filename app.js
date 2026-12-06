import { bonusChallenge, calendarOrder, challenge, DIFFICULTY_LABELS, DIFFICULTY_LEVELS, legacyChallenge, parisDate } from './core.js';

const IMG = 'https://raw.githubusercontent.com/RepDB/exercise-dataset/f12da458a90f353a86c953f204304d5a8bd98275/images/flat/';
const KEY = 'avent-pompes-v1';
const $ = id => document.getElementById(id);

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Number.isInteger(s.seed) && s.opened) {
      if (!s.legacyOpened) {
        s.legacyOpened = Object.fromEntries(Object.entries(s.opened).map(([y, days]) => [y, [...days]]));
      }
      if (!DIFFICULTY_LEVELS.includes(s.difficulty)) s.difficulty = 'medium';
      if (!s.openedDifficulties || typeof s.openedDifficulties !== 'object') s.openedDifficulties = {};
      if (!Number.isInteger(s.orderSeed)) s.orderSeed = s.seed;
      if (!s.completion || typeof s.completion !== 'object') s.completion = {};
      if (!s.challengeVersions || typeof s.challengeVersions !== 'object') s.challengeVersions = {};
      return s;
    }
  } catch {}
  return {
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
    orderSeed: null,
    opened: {},
    legacyOpened: {},
    difficulty: 'medium',
    openedDifficulties: {},
    completion: {},
    challengeVersions: {}
  };
}
const state = load();
if (!Number.isInteger(state.orderSeed)) state.orderSeed = state.seed;
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch { return false; }
};
save();
$('difficulty').value = state.difficulty;

// Server time: Date header of our own host (same origin), then public time APIs.
async function serverNow() {
  const t0 = Date.now();
  const sources = [
    async () => {
      const r = await fetch(location.pathname + '?t=' + t0, { method: 'HEAD', cache: 'no-store' });
      const d = Date.parse(r.headers.get('date'));
      if (!d) throw 0;
      return d;
    },
    async () => {
      const r = await fetch('https://timeapi.io/api/time/current/zone?timeZone=Europe%2FParis', { cache: 'no-store' });
      const j = await r.json();
      return Date.parse(j.dateTime.slice(0, 19) + 'Z') - parisOffset(Date.now());
    },
    async () => {
      const r = await fetch('https://api.github.com/', { method: 'HEAD', cache: 'no-store' });
      const d = Date.parse(r.headers.get('date'));
      if (!d) throw 0;
      return d;
    }
  ];
  for (const s of sources) { try { return await s(); } catch {} }
  return null;
}
function parisOffset(ms) {
  const p = parisDate(ms);
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(ms));
  const h = +f.find(x => x.type === 'hour').value, m = +f.find(x => x.type === 'minute').value;
  const local = Date.UTC(p.year, p.month - 1, p.day, h, m);
  return local - Math.floor(ms / 60000) * 60000;
}

let today = 0; // 0 = nothing openable
let year = 0;
let passedDay = 0;
let testMode = false;
let testTaps = 0;
const testOpened = new Set();
const testCompletion = {};
const grid = $('grid');
let currentDay = null;

function isOpened(d) {
  return (state.opened[year] || []).includes(d) || testOpened.has(d);
}

function completionFor(d) {
  return (state.opened[year] || []).includes(d)
    ? state.completion[year]?.[d]
    : testCompletion[d];
}

function getChallenge(d) {
  const isSaved = (state.opened[year] || []).includes(d);
  const difficulty = isSaved
    ? state.openedDifficulties[year]?.[d] || 'medium'
    : state.difficulty;
  const isLegacy = (state.legacyOpened[year] || []).includes(d);
  if (isSaved && state.challengeVersions[year]?.[d] !== 2) {
    return legacyChallenge(state.seed, d, isLegacy, difficulty);
  }
  const previousSessions = (state.opened[year] || [])
    .filter(day => day < d)
    .sort((a, b) => b - a)
    .slice(0, 3)
    .map(day => {
      const oldChallenge = state.challengeVersions[year]?.[day] !== 2;
      return oldChallenge
        ? legacyChallenge(state.seed, day, (state.legacyOpened[year] || []).includes(day)).exercise.id
        : getChallenge(day).exercise.id;
    });
  return challenge(state.seed, d, false, difficulty, previousSessions);
}
function amount(c) {
  return c.exercise.seconds ? `${c.value} s` : `${c.value}`;
}
function image(c, phase) {
  return `${IMG}${c.exercise.id}-${c.exercise.seconds ? 'main' : phase}.webp`;
}

function render() {
  grid.innerHTML = '';
  for (const d of calendarOrder(state.orderSeed)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'box c' + (d % 4);
    const isOpen = isOpened(d);
    const isToday = d === today;
    if (isOpen) {
      const c = getChallenge(d);
      const completion = completionFor(d);
      const status = completion === 'done' ? 'Fait' : completion === 'notDone' ? 'Pas fait' : '';
      b.classList.add('open');
      b.innerHTML = `<span class="day-number" aria-hidden="true">${d}</span><small class="difficulty-tag difficulty-${c.difficulty}">${DIFFICULTY_LABELS[c.difficulty]}</small>${status ? `<small class="completion-badge ${completion}" aria-hidden="true">${completion === 'done' ? '✓' : '✕'}</small>` : ''}<img src="${image(c, 'peak')}" alt=""><b>${amount(c)}</b>`;
      b.setAttribute('aria-label', `Jour ${d} : ${c.exercise.name}, ${c.value} ${c.exercise.seconds ? 'secondes' : 'répétitions'}, difficulté ${DIFFICULTY_LABELS[c.difficulty]}${status ? `, ${status}` : ''}`);
      b.title = 'Cliquer pour voir l’exercice';
    } else {
      b.innerHTML = `<span>${d}</span>`;
      if (isToday) b.classList.add('today');
      else if (!testMode) {
        b.classList.add('locked');
        if (d <= passedDay) b.classList.add('missed');
      }
      b.setAttribute('aria-label', `Jour ${d}${!testMode && d <= passedDay ? ', non ouvert à temps' : ''}`);
    }
    b.dataset.day = d;
    grid.appendChild(b);
  }
}

function show(d) {
  const c = getChallenge(d);
  currentDay = d;
  $('rCount').textContent = amount(c);
  $('rName').textContent = c.exercise.name;
  $('rA').src = image(c, 'start');
  $('rB').src = image(c, 'peak');
  $('saveError').hidden = true;
  updateCompletion();
  $('reveal').hidden = false;
}

function updateCompletion() {
  const completion = completionFor(currentDay);
  $('done').setAttribute('aria-pressed', String(completion === 'done'));
  $('notDone').setAttribute('aria-pressed', String(completion === 'notDone'));
  $('more').hidden = completion !== 'done';
}

function setCompletion(completion) {
  if (currentDay === null) return;
  if ((state.opened[year] || []).includes(currentDay)) {
    (state.completion[year] || (state.completion[year] = {}))[currentDay] = completion;
    $('saveError').hidden = save();
  } else {
    testCompletion[currentDay] = completion;
    $('saveError').hidden = true;
  }
  updateCompletion();
  render();
}

const BURST_CLICKS = 5;
const BURST_GAP_MS = 700;
let burst = { day: 0, count: 0, time: 0 };
let lastExerciseId = null;

function registerClick(d) {
  const now = Date.now();
  burst = burst.day === d && now - burst.time <= BURST_GAP_MS
    ? { day: d, count: burst.count + 1, time: now }
    : { day: d, count: 1, time: now };
  if (burst.count < BURST_CLICKS) return false;
  burst = { day: 0, count: 0, time: 0 };
  return true;
}

function showBonus() {
  const opened = state.opened[year] || [];
  const previous = lastExerciseId || (opened.length ? getChallenge(opened[opened.length - 1]).exercise.id : null);
  const c = bonusChallenge(previous, state.difficulty);
  lastExerciseId = c.exercise.id;
  $('bCount').textContent = amount(c);
  $('bName').textContent = c.exercise.name;
  $('bA').src = image(c, 'start');
  $('bB').src = image(c, 'peak');
  $('reveal').hidden = true;
  $('tomorrow').hidden = true;
  $('bonus').hidden = false;
}

function shuffleBoxes() {
  state.orderSeed = crypto.getRandomValues(new Uint32Array(1))[0];
  save();
  render();
}

// Three strong acceleration spikes within one second count as a shake.
let shakeSpikes = [];
let lastShake = 0;
function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a) return;
  const now = Date.now();
  const delta = Math.abs(a.x || 0) + Math.abs(a.y || 0) + Math.abs(a.z || 0) - 9.8;
  if (Math.abs(delta) < 18) return;
  if (shakeSpikes.length && now - shakeSpikes[shakeSpikes.length - 1] < 120) return;
  shakeSpikes = shakeSpikes.filter(t => now - t < 1000).concat(now);
  if (shakeSpikes.length >= 3 && now - lastShake > 2000) {
    shakeSpikes = [];
    lastShake = now;
    shuffleBoxes();
  }
}
if (typeof globalThis.addEventListener === 'function' &&
    typeof globalThis.DeviceMotionEvent === 'function' &&
    typeof globalThis.DeviceMotionEvent.requestPermission !== 'function') {
  globalThis.addEventListener('devicemotion', onMotion);
}

let press = null;
let suppressClick = false;

function cancelPress() {
  if (press) clearTimeout(press.timer);
  press = null;
}

function finishPress() {
  const activated = press?.activated;
  cancelPress();
  setTimeout(() => {
    suppressClick = false;
    if (activated) render();
  }, 0);
}

function startPress(b, details) {
  cancelPress();
  suppressClick = false;
  const d = +b.dataset.day;
  if (testMode || (d !== 1 && d !== 24)) return;
  press = { ...details, timer: setTimeout(() => {
    suppressClick = true;
    if (d === 1 && testTaps === 3) {
      testMode = true;
      press.activated = true;
    }
    testTaps = 0;
  }, 600) };
}

grid.addEventListener('pointerdown', e => {
  const b = e.target.closest('.box');
  if (!b || !e.isPrimary || e.button !== 0) return;
  startPress(b, { pointerId: e.pointerId, x: e.clientX, y: e.clientY });
  if (press) b.setPointerCapture(e.pointerId);
});
grid.addEventListener('pointermove', e => {
  if (press?.pointerId === e.pointerId && !suppressClick && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress();
});
grid.addEventListener('pointerup', e => {
  if (press?.pointerId === e.pointerId) finishPress();
});
grid.addEventListener('pointercancel', e => {
  if (press?.pointerId === e.pointerId) finishPress();
});
grid.addEventListener('contextmenu', e => {
  const b = e.target.closest('.box');
  if (b && (isOpened(+b.dataset.day) || +b.dataset.day === 1 || +b.dataset.day === 24)) e.preventDefault();
});
grid.addEventListener('keydown', e => {
  const b = e.target.closest('.box');
  if (b && e.key === ' ' && !e.repeat) startPress(b, { keyboard: true });
});
grid.addEventListener('keyup', e => {
  if (e.key === ' ' && press?.keyboard) finishPress();
});
grid.addEventListener('focusout', () => {
  if (press?.keyboard) finishPress();
});

grid.addEventListener('click', e => {
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  const b = e.target.closest('.box');
  if (!b) return;
  const d = +b.dataset.day;
  if (registerClick(d)) {
    showBonus();
    return;
  }
  if (!testMode) testTaps = d === 24 ? Math.min(testTaps + 1, 3) : 0;
  if (isOpened(d)) {
    show(d);
    return;
  }
  if (!testMode && today > 0 && d === today + 1) {
    $('tomorrow').hidden = false;
    return;
  }
  if (!testMode && d !== today) {
    b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
    return;
  }
  if (testMode) {
    testOpened.add(d);
  } else {
    (state.opened[year] || (state.opened[year] = [])).push(d);
    (state.openedDifficulties[year] || (state.openedDifficulties[year] = {}))[d] = state.difficulty;
    (state.challengeVersions[year] || (state.challengeVersions[year] = {}))[d] = 2;
    save();
  }
  render();
  if (!testMode) show(d);
});
$('done').addEventListener('click', () => setCompletion('done'));
$('notDone').addEventListener('click', () => setCompletion('notDone'));
$('closeReveal').addEventListener('click', () => { $('reveal').hidden = true; });
$('reveal').addEventListener('click', e => {
  if (e.target === $('reveal')) $('reveal').hidden = true;
  if (burst.day && !e.target.closest?.('button,a') && registerClick(burst.day)) showBonus();
});
for (const [overlay, close] of [['bonus', 'closeBonus'], ['tomorrow', 'closeTomorrow']]) {
  $(close).addEventListener('click', () => { $(overlay).hidden = true; });
  $(overlay).addEventListener('click', e => {
    if (e.target === $(overlay)) $(overlay).hidden = true;
  });
}
$('difficulty').addEventListener('change', e => {
  if (!DIFFICULTY_LEVELS.includes(e.target.value)) return;
  state.difficulty = e.target.value;
  save();
});

(async () => {
  render();
  const now = await serverNow();
  if (now == null) return;
  const p = parisDate(now);
  year = p.year;
  today = p.month === 12 && p.day <= 24 ? p.day : 0;
  passedDay = p.month === 12 ? Math.min(p.day - 1, 24) : 0;
  render();
})();
