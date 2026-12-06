import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { calendarOrder, challenge, legacyChallenge } from '../core.js';

test('les cases sont mélangées dans un ordre stable et complet', () => {
  for (const seed of [0, 123, 999]) {
    const order = calendarOrder(seed);
    assert.deepEqual(order, calendarOrder(seed));
    assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: 24 }, (_, i) => i + 1));
    assert.notDeepEqual(order, Array.from({ length: 24 }, (_, i) => i + 1));
  }
});

test('les anciens défis gardent leur exercice et leur nombre', () => {
  for (const [seed, day, id, value] of [
    [123, 1, 'push-up', 21],
    [123, 12, 'push-up', 29],
    [123, 24, 'diamond-push-ups', 60],
    [999, 7, 'push-up', 18]
  ]) {
    const c = challenge(seed, day, true);
    assert.equal(c.exercise.id, id);
    assert.equal(c.value, value);
  }
});

test('les durées respectent les limites et les paliers de dix secondes', () => {
  const durations = new Map([['plank', new Set()], ['wall-sit', new Set()]]);
  const exercises = new Set();
  for (let seed = 0; seed < 1000; seed++) {
    for (const day of [1, 12, 24]) {
      const c = challenge(seed, day);
      exercises.add(c.exercise.id);
      if (durations.has(c.exercise.id)) {
        const max = c.exercise.id === 'plank' ? 90 : 60;
        assert.ok(c.value >= 30 && c.value <= max && c.value % 10 === 0);
        durations.get(c.exercise.id).add(c.value);
      } else {
        const [min, max] = day === 1 ? [15, 25] : day === 12 ? [25, 40] : [60, 60];
        assert.ok(c.value >= min && c.value <= max);
      }
      assert.deepEqual(challenge(seed, day), c);
    }
  }
  assert.equal(exercises.size, 9);
  assert.deepEqual([...durations.get('plank')].sort((a, b) => a - b), [30, 40, 50, 60, 70, 80, 90]);
  assert.deepEqual([...durations.get('wall-sit')].sort((a, b) => a - b), [30, 40, 50, 60]);
});

test('la difficulté ajuste les répétitions et les durées', () => {
  for (let seed = 0; seed < 100; seed++) {
    for (let day = 1; day <= 24; day++) {
      const medium = challenge(seed, day);
      const levels = ['beginner', 'easy', 'medium', 'hard', 'extreme']
        .map(level => challenge(seed, day, false, level));
      assert.ok(levels.every(({ exercise }) => exercise.id === medium.exercise.id));
      if (medium.exercise.seconds) {
        assert.deepEqual(levels.map(({ value }) => value), [
          0.5, 0.75, 1, 1.5, 2
        ].map(multiplier => Math.max(10, Math.round(medium.value * multiplier / 10) * 10)));
      } else {
        assert.deepEqual(levels.map(({ value }) => value), [
          0.5, 0.75, 1, 1.5, 2
        ].map(multiplier => Math.max(1, Math.round(medium.value * multiplier))));
      }
      assert.deepEqual(levels.map(({ difficulty }) => difficulty), ['beginner', 'easy', 'medium', 'hard', 'extreme']);
    }
  }
  assert.throws(() => challenge(1, 1, false, 'unknown'), RangeError);
});

test('les nouveaux calendriers gardent un tirage aléatoire sans répéter un exercice sur trois jours', () => {
  for (let seed = 0; seed < 100; seed++) {
    for (let day = 1; day <= 24; day++) {
      const { exercise } = challenge(seed, day);
      const previous = Array.from({ length: Math.min(3, day - 1) }, (_, i) => challenge(seed, day - i - 1).exercise.id);
      assert.ok(!previous.includes(exercise.id), `seed ${seed}, jour ${day}`);
    }
  }
});

test('les anciens défis gardent leur exercice et leur nombre', () => {
  for (const [seed, day, id, value] of [
    [123, 12, 'cossack-squat', 29],
    [999, 7, 'cossack-squat', 18]
  ]) {
    const c = legacyChallenge(seed, day);
    assert.equal(c.exercise.id, id);
    assert.equal(c.value, value);
  }
});

test('les élévations des mollets et Superman font partie des exercices proposés', () => {
  const exercises = new Set();
  for (let seed = 0; seed < 1000; seed++) {
    exercises.add(challenge(seed, 1).exercise.id);
  }
  assert.ok(exercises.has('bodyweight-calf-raise'));
  assert.ok(exercises.has('superman'));
});
