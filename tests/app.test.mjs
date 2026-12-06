import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { challenge, legacyChallenge } from '../core.js';

class Element {
  constructor() {
    this.dataset = {};
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.classes = new Set();
    this.classList = {
      add: name => this.classes.add(name),
      remove: name => this.classes.delete(name),
      contains: name => this.classes.has(name)
    };
  }
  set innerHTML(value) { this.html = value; this.children = []; }
  get innerHTML() { return this.html; }
  appendChild(child) { this.children.push(child); }
  setAttribute(name, value) { this.attributes[name] = value; }
  setPointerCapture() {}
  closest() { return this; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  fire(type, target = this, extra = {}) {
    this.listeners[type]?.({ target, ...extra });
  }
}

let instance = 0;
async function setup(opened = [], savedState = null, date = 'Tue, 01 Dec 2026 12:00:00 GMT') {
  const elements = Object.fromEntries(
    ['grid', 'reveal', 'rCount', 'rName', 'rA', 'rB', 'difficulty', 'done', 'notDone', 'more', 'saveError', 'closeReveal', 'bonus', 'bCount', 'bName', 'bA', 'bB', 'closeBonus', 'tomorrow', 'closeTomorrow'].map(id => [id, new Element()])
  );
  elements.reveal.hidden = true;
  elements.bonus.hidden = true;
  elements.tomorrow.hidden = true;
  elements.difficulty.value = 'medium';
  const stored = new Map([['avent-pompes-v1', savedState || JSON.stringify({
    seed: 1, opened: { 2026: opened }, legacyOpened: {}
  })]]);
  const globals = {
    document: { getElementById: id => elements[id], createElement: () => new Element() },
    localStorage: {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value)
    },
    location: { pathname: '/' },
    fetch: async () => ({ headers: { get: () => date } })
  };
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  await import(`../app.js?test=${instance++}`);
  await new Promise(resolve => setImmediate(resolve));
  return {
    ...elements, stored,
    restore() {
      for (const [key, descriptor] of Object.entries(previous)) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    }
  };
}

const pointer = { isPrimary: true, button: 0, pointerId: 1, clientX: 10, clientY: 10 };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('trois clics sur 24 puis un appui long sur 1 activent le mode test', async () => {
  const { grid, reveal, done, more, stored, restore } = await setup();
  try {
    const box = day => grid.children.find(child => +child.dataset.day === day);
    const click = day => grid.fire('click', box(day));
    const longPress = async day => {
      grid.fire('pointerdown', box(day), pointer);
      await wait(650);
      grid.fire('pointerup', box(day), pointer);
      click(day);
      await wait(0);
    };

    click(1);
    assert.ok(box(1).classList.contains('open'));
    assert.match(box(1).innerHTML, /class="day-number" aria-hidden="true">1<\/span>/);
    assert.equal(reveal.hidden, false);
    reveal.fire('click');
    click(1);
    assert.equal(reveal.hidden, false);
    reveal.fire('click');

    await longPress(2);
    assert.ok(box(4).classList.contains('locked'));
    await longPress(24);
    click(24);
    click(24);
    await longPress(1);
    assert.ok(box(4).classList.contains('locked'));
    assert.equal(reveal.hidden, true);

    click(24);
    click(24);
    click(24);
    click(4);
    await longPress(1);
    assert.ok(box(4).classList.contains('locked'));

    click(24);
    click(24);
    click(24);
    grid.fire('pointerdown', box(1), pointer);
    grid.fire('pointermove', box(1), { ...pointer, clientX: 30 });
    await wait(650);
    assert.ok(box(4).classList.contains('locked'));

    grid.fire('keydown', box(1), { key: ' ', repeat: false });
    await wait(650);
    grid.fire('keyup', box(1), { key: ' ' });
    click(1);
    await wait(0);
    assert.ok(!box(4).classList.contains('locked'));
    assert.equal(reveal.hidden, true);
    click(4);
    assert.ok(box(4).classList.contains('open'));
    assert.match(box(4).innerHTML, /class="day-number" aria-hidden="true">4<\/span>/);
    assert.equal(reveal.hidden, true);
    click(4);
    assert.equal(reveal.hidden, false);
    done.fire('click');
    assert.equal(more.hidden, false);
    assert.match(box(4).innerHTML, /completion-badge done/);
    assert.deepEqual(JSON.parse(stored.get('avent-pompes-v1')).opened['2026'], [1]);
    assert.equal(JSON.parse(stored.get('avent-pompes-v1')).completion['2026'], undefined);
  } finally {
    restore();
  }
});

test('un échec de sauvegarde du choix est signalé', async () => {
  const { grid, done, saveError, restore } = await setup([1]);
  try {
    grid.fire('click', grid.children.find(child => +child.dataset.day === 1));
    globalThis.localStorage.setItem = () => { throw new Error('storage unavailable'); };
    done.fire('click');
    assert.equal(saveError.hidden, false);
  } finally {
    restore();
  }
});

test('le choix fait ou pas fait est modifiable, visible et conservé par jour et par année', async () => {
  let app = await setup([1, 2]);
  let saved;
  try {
    const box = day => app.grid.children.find(child => +child.dataset.day === day);
    app.grid.fire('click', box(1));
    assert.doesNotMatch(box(1).innerHTML, /completion-badge/);
    assert.equal(app.more.hidden, true);
    assert.equal(app.done.attributes['aria-pressed'], 'false');
    assert.equal(app.notDone.attributes['aria-pressed'], 'false');

    app.done.fire('click');
    assert.equal(app.reveal.hidden, false);
    assert.equal(app.more.hidden, false);
    assert.equal(app.done.attributes['aria-pressed'], 'true');
    assert.match(box(1).innerHTML, /completion-badge done/);
    assert.match(box(1).attributes['aria-label'], /Fait/);
    assert.doesNotMatch(box(2).innerHTML, /completion-badge/);
    saved = app.stored.get('avent-pompes-v1');
  } finally {
    app.restore();
  }

  app = await setup([], saved);
  try {
    const box = day => app.grid.children.find(child => +child.dataset.day === day);
    app.grid.fire('click', box(1));
    assert.equal(app.more.hidden, false);
    assert.match(box(1).innerHTML, /completion-badge done/);
    app.notDone.fire('click');
    assert.equal(app.more.hidden, true);
    assert.equal(app.notDone.attributes['aria-pressed'], 'true');
    assert.equal(app.done.attributes['aria-pressed'], 'false');
    assert.match(box(1).innerHTML, /completion-badge notDone/);
    assert.match(box(1).attributes['aria-label'], /Pas fait/);
    app.reveal.fire('click', app.rName);
    assert.equal(app.reveal.hidden, false);
    app.closeReveal.fire('click');
    assert.equal(app.reveal.hidden, true);
    saved = app.stored.get('avent-pompes-v1');
    assert.equal(JSON.parse(saved).completion['2026']['1'], 'notDone');
  } finally {
    app.restore();
  }

  app = await setup([], saved, 'Wed, 01 Dec 2027 12:00:00 GMT');
  try {
    const box = () => app.grid.children.find(child => +child.dataset.day === 1);
    app.grid.fire('click', box());
    assert.doesNotMatch(box().innerHTML, /completion-badge/);
    assert.equal(app.more.hidden, true);
  } finally {
    app.restore();
  }
});

test('la séquence fonctionne aussi avec la case 24 déjà ouverte et un appui long au pointeur', async () => {
  const { grid, reveal, stored, restore } = await setup([1, 24]);
  try {
    const box = day => grid.children.find(child => +child.dataset.day === day);
    for (let i = 0; i < 3; i++) {
      grid.fire('click', box(24));
      assert.equal(reveal.hidden, false);
      reveal.fire('click');
    }
    grid.fire('pointerdown', box(1), pointer);
    await wait(650);
    grid.fire('pointerup', box(1), pointer);
    grid.fire('click', box(1));
    await wait(0);
    assert.equal(reveal.hidden, true);
    assert.ok(!box(4).classList.contains('locked'));
    grid.fire('click', box(4));
    assert.ok(box(4).classList.contains('open'));
    assert.deepEqual(JSON.parse(stored.get('avent-pompes-v1')).opened['2026'], [1, 24]);
  } finally {
    restore();
  }
});

test('le niveau choisi s’applique aux cases suivantes et ne modifie pas une case ouverte', async () => {
  const { grid, difficulty, rCount, stored, restore } = await setup();
  try {
    const box = day => grid.children.find(child => +child.dataset.day === day);
    difficulty.value = 'extreme';
    difficulty.fire('change', difficulty, { target: difficulty });
    grid.fire('click', box(1));

    const first = challenge(1, 1, false, 'extreme');
    assert.equal(rCount.textContent, first.exercise.seconds ? `${first.value} s` : `${first.value}`);
    const saved = JSON.parse(stored.get('avent-pompes-v1'));
    assert.equal(saved.difficulty, 'extreme');
    assert.equal(saved.openedDifficulties['2026']['1'], 'extreme');
    assert.match(box(1).innerHTML, /class="difficulty-tag difficulty-extreme">Extrême<\/small>/);

    difficulty.value = 'beginner';
    difficulty.fire('change', difficulty, { target: difficulty });
    grid.fire('click', box(1));
    assert.equal(rCount.textContent, first.exercise.seconds ? `${first.value} s` : `${first.value}`);
    assert.equal(JSON.parse(stored.get('avent-pompes-v1')).difficulty, 'beginner');
  } finally {
    restore();
  }
});

test('un nouveau défi évite les exercices des trois dernières séances ouvertes', async () => {
  const { grid, rName, stored, restore } = await setup([1, 3, 4], null, 'Sat, 05 Dec 2026 12:00:00 GMT');
  try {
    const box = day => grid.children.find(child => +child.dataset.day === day);
    const previous = [1, 3, 4].map(day => legacyChallenge(1, day).exercise.name);
    grid.fire('click', box(5));
    assert.ok(!previous.includes(rName.textContent));
    assert.equal(JSON.parse(stored.get('avent-pompes-v1')).challengeVersions['2026']['5'], 2);
  } finally {
    restore();
  }
});

test('cinq clics rapides ouvrent un exercice bonus différent du dernier, selon la difficulté', async () => {
  const { grid, difficulty, bonus, bName, bCount, reveal, restore } = await setup([1]);
  try {
    const box = day => grid.children.find(child => +child.dataset.day === day);
    difficulty.value = 'beginner';
    difficulty.fire('change', difficulty, { target: difficulty });
    const last = challenge(1, 1).exercise;
    for (let i = 0; i < 4; i++) grid.fire('click', box(10));
    assert.equal(bonus.hidden, true);
    grid.fire('click', box(10));
    assert.equal(bonus.hidden, false);
    assert.equal(reveal.hidden, true);
    assert.notEqual(bName.textContent, last.name);
    assert.ok(+bCount.textContent.replace(' s', '') <= 45);
  } finally {
    restore();
  }
});

test('la case du lendemain ouvre une fenêtre au lieu de se révéler', async () => {
  const { grid, tomorrow, closeTomorrow, stored, restore } = await setup([], null, 'Tue, 01 Dec 2026 12:00:00 GMT');
  try {
    const box = day => grid.children.find(child => +child.dataset.day === day);
    grid.fire('click', box(2));
    assert.equal(tomorrow.hidden, false);
    assert.ok(!box(2).classList.contains('open'));
    assert.deepEqual(JSON.parse(stored.get('avent-pompes-v1')).opened['2026'] ?? [], []);
    closeTomorrow.fire('click');
    assert.equal(tomorrow.hidden, true);
  } finally {
    restore();
  }
});

test('seules les cases passées non ouvertes sont assombries', async () => {
  const { grid, reveal, restore } = await setup([1], null, 'Thu, 03 Dec 2026 12:00:00 GMT');
  try {
    const box = day => grid.children.find(child => +child.dataset.day === day);
    assert.ok(box(1).classList.contains('open'));
    assert.ok(!box(1).classList.contains('missed'));
    assert.ok(box(2).classList.contains('missed'));
    assert.match(box(2).attributes['aria-label'], /non ouvert à temps/);
    assert.ok(box(3).classList.contains('today'));
    assert.ok(!box(3).classList.contains('missed'));
    assert.ok(box(4).classList.contains('locked'));
    assert.ok(!box(4).classList.contains('missed'));
    grid.fire('click', box(2));
    assert.ok(!box(2).classList.contains('open'));
    assert.equal(reveal.hidden, true);
  } finally {
    restore();
  }
});

test('les cases non ouvertes restent assombries après le 24 décembre mais pas avant décembre', async () => {
  for (const [date, missed] of [
    ['Fri, 25 Dec 2026 12:00:00 GMT', true],
    ['Mon, 30 Nov 2026 12:00:00 GMT', false]
  ]) {
    const { grid, restore } = await setup([], null, date);
    try {
      assert.equal(grid.children.find(child => +child.dataset.day === 24).classList.contains('missed'), missed);
    } finally {
      restore();
    }
  }
});

test('secouer le téléphone mélange les cases sans changer les défis ouverts', async () => {
  const listeners = {};
  globalThis.DeviceMotionEvent = class {};
  globalThis.addEventListener = (type, fn) => { listeners[type] = fn; };
  const { grid, stored, restore } = await setup([1]);
  try {
    const order = () => grid.children.map(child => child.dataset.day).join();
    const html = grid.children.find(child => +child.dataset.day === 1).innerHTML;
    const before = order();
    for (let i = 0; i < 3; i++) {
      listeners.devicemotion({ accelerationIncludingGravity: { x: 25, y: 10, z: 5 } });
      await wait(130);
    }
    assert.notEqual(order(), before);
    assert.equal(grid.children.find(child => +child.dataset.day === 1).innerHTML, html);
    assert.equal(JSON.parse(stored.get('avent-pompes-v1')).seed, 1);
  } finally {
    delete globalThis.DeviceMotionEvent;
    delete globalThis.addEventListener;
    restore();
  }
});

test("aucune autorisation de mouvement n'est demandée sur iPhone", async () => {
  let requests = 0;
  const listeners = {};
  globalThis.DeviceMotionEvent = class {
    static requestPermission() { requests++; return Promise.resolve('granted'); }
  };
  globalThis.addEventListener = (type, fn) => { listeners[type] = fn; };
  const { grid, restore } = await setup();
  try {
    grid.fire('click', grid.children.find(child => +child.dataset.day === 1));
    assert.equal(requests, 0);
    assert.equal(listeners.devicemotion, undefined);
  } finally {
    delete globalThis.DeviceMotionEvent;
    delete globalThis.addEventListener;
    restore();
  }
});
