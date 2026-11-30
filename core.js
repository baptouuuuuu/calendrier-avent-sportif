export const RANGES = [[1, 10, 15, 25], [11, 20, 25, 40], [21, 23, 30, 50]];
export const EXERCISES = [
  { id: 'wide-grip-push-ups', name: 'Pompes larges' },
  { id: 'push-up', name: 'Pompes classiques' },
  { id: 'diamond-push-ups', name: 'Pompes diamant' }
];

function mulberry32(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic per (seed, day) so a revealed box never changes.
export function challenge(seed, day) {
  const rnd = mulberry32((seed ^ Math.imul(day, 0x9E3779B1)) >>> 0);
  const exercise = EXERCISES[Math.floor(rnd() * EXERCISES.length)];
  if (day === 24) return { exercise, reps: 60 };
  const [, , min, max] = RANGES.find(([a, b]) => day >= a && day <= b);
  return { exercise, reps: min + Math.floor(rnd() * (max - min + 1)) };
}

export function parisDate(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: 'numeric', day: 'numeric'
  }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { year: +p.year, month: +p.month, day: +p.day };
}
