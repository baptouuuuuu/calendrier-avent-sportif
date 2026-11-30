import { challenge, parisDate } from './core.js';

const IMG = 'https://raw.githubusercontent.com/RepDB/exercise-dataset/f12da458a90f353a86c953f204304d5a8bd98275/images/flat/';
const KEY = 'avent-pompes-v1';
const $ = id => document.getElementById(id);

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Number.isInteger(s.seed) && s.opened) return s;
  } catch {}
  return { seed: crypto.getRandomValues(new Uint32Array(1))[0], opened: {} };
}
const state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
save();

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
const grid = $('grid');

function render() {
  const opened = state.opened[year] || [];
  grid.innerHTML = '';
  for (let d = 1; d <= 24; d++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'box c' + (d % 4);
    const isOpen = opened.includes(d);
    const isToday = d === today;
    if (isOpen) {
      const c = challenge(state.seed, d);
      b.classList.add('open');
      b.innerHTML = `<img src="${IMG}${c.exercise.id}-peak.webp" alt=""><b>${c.reps}</b>`;
    } else {
      b.innerHTML = `<span>${d}</span>`;
      if (isToday) b.classList.add('today');
      else b.classList.add('locked');
    }
    b.setAttribute('aria-label', isOpen ? `Jour ${d} : ${challenge(state.seed, d).reps}` : `Jour ${d}`);
    b.dataset.day = d;
    grid.appendChild(b);
  }
}

function show(d) {
  const c = challenge(state.seed, d);
  $('rCount').textContent = c.reps;
  $('rName').textContent = c.exercise.name;
  $('rA').src = `${IMG}${c.exercise.id}-start.webp`;
  $('rB').src = `${IMG}${c.exercise.id}-peak.webp`;
  $('reveal').hidden = false;
}

grid.addEventListener('click', e => {
  const b = e.target.closest('.box');
  if (!b) return;
  const d = +b.dataset.day;
  const opened = state.opened[year] || (state.opened[year] = []);
  if (opened.includes(d)) return show(d);
  if (d !== today) {
    b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
    return;
  }
  opened.push(d);
  save();
  render();
  show(d);
});
$('reveal').addEventListener('click', () => { $('reveal').hidden = true; });

(async () => {
  render();
  const now = await serverNow();
  if (now == null) return;
  const p = parisDate(now);
  year = p.year;
  today = p.month === 12 && p.day <= 24 ? p.day : 0;
  render();
})();
