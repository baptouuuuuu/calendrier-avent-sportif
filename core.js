export const RANGES = [[1, 10, 15, 25], [11, 20, 25, 40], [21, 23, 30, 50]];
export const DIFFICULTY_LEVELS = ['beginner', 'easy', 'medium', 'hard', 'extreme'];
export const DIFFICULTY_LABELS = {
  beginner: 'Débutant',
  easy: 'Facile',
  medium: 'Moyen',
  hard: 'Difficile',
  extreme: 'Extrême'
};
const DIFFICULTY_MULTIPLIERS = { beginner: 0.5, easy: 0.75, medium: 1, hard: 1.5, extreme: 2 };
export const EXERCISES = [
  { id: 'wide-grip-push-ups', name: 'Pompes larges' },
  { id: 'push-up', name: 'Pompes classiques' },
  { id: 'diamond-push-ups', name: 'Pompes diamant' },
  { id: 'bodyweight-squat', name: 'Squats classiques' },
  { id: 'cossack-squat', name: 'Squats cosaques' },
  { id: 'plank', name: 'Gainage', seconds: [30, 90] },
  { id: 'wall-sit', name: 'Chaise', seconds: [30, 60] },
  { id: 'bodyweight-calf-raise', name: 'Élévations des mollets' },
  { id: 'superman', name: 'Superman' }
];
const ORIGINAL_EXERCISES = EXERCISES.slice(0, 3);

function mulberry32(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function calendarOrder(seed) {
  const rnd = mulberry32((seed ^ 0xA341316C) >>> 0);
  const days = Array.from({ length: 24 }, (_, i) => i + 1);
  for (let i = days.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [days[i], days[j]] = [days[j], days[i]];
  }
  return days;
}

// Deterministic per (seed, day, difficulty) so a revealed box never changes.
export function challenge(seed, day, original = false, difficulty = 'medium') {
  const multiplier = DIFFICULTY_MULTIPLIERS[difficulty];
  if (multiplier === undefined) throw new RangeError(`Difficulté inconnue : ${difficulty}`);
  const rnd = mulberry32((seed ^ Math.imul(day, 0x9E3779B1)) >>> 0);
  const exercises = original ? ORIGINAL_EXERCISES : EXERCISES;
  const previous = !original && day > 1 ? challenge(seed, day - 1).exercise.id : null;
  const choices = !original && day > 1
    ? exercises.filter(({ id }) => id !== previous)
    : exercises;
  const exercise = choices[Math.floor(rnd() * choices.length)];
  if (exercise.seconds) {
    const [min, max] = exercise.seconds;
    const baseValue = min + 10 * Math.floor(rnd() * ((max - min) / 10 + 1));
    const value = Math.max(10, Math.round(baseValue * multiplier / 10) * 10);
    return { exercise, value, difficulty };
  }
  let baseValue = 60;
  if (day !== 24) {
    const [, , min, max] = RANGES.find(([a, b]) => day >= a && day <= b);
    baseValue = min + Math.floor(rnd() * (max - min + 1));
  }
  return { exercise, value: Math.max(1, Math.round(baseValue * multiplier)), difficulty };
}

export function bonusChallenge(excludedId, difficulty = 'medium', random = Math.random) {
  const multiplier = DIFFICULTY_MULTIPLIERS[difficulty];
  if (multiplier === undefined) throw new RangeError(`Difficulté inconnue : ${difficulty}`);
  const choices = EXERCISES.filter(({ id }) => id !== excludedId);
  const exercise = choices[Math.floor(random() * choices.length)];
  if (exercise.seconds) {
    const [min, max] = exercise.seconds;
    const baseValue = min + 10 * Math.floor(random() * ((max - min) / 10 + 1));
    return { exercise, value: Math.max(10, Math.round(baseValue * multiplier / 10) * 10), difficulty };
  }
  const baseValue = 25 + Math.floor(random() * 16);
  return { exercise, value: Math.max(1, Math.round(baseValue * multiplier)), difficulty };
}

export function parisDate(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: 'numeric', day: 'numeric'
  }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { year: +p.year, month: +p.month, day: +p.day };
}
