import { strict as assert } from 'node:assert';
import { test } from 'node:test';

test('ouverture des exercices au clic et activation du mode test par appui long', async () => {
  class Element {
    constructor() {
      this.dataset = {};
      this.children = [];
      this.listeners = {};
      this.classes = new Set();
      this.classList = {
        add: name => this.classes.add(name),
        remove: name => this.classes.delete(name),
        contains: name => this.classes.has(name)
      };
    }
    set innerHTML(value) { this.children = []; }
    appendChild(child) { this.children.push(child); }
    setAttribute() {}
    setPointerCapture() {}
    closest() { return this; }
    addEventListener(type, fn) { this.listeners[type] = fn; }
    fire(type, target = this, extra = {}) {
      this.listeners[type]?.({ target, ...extra });
    }
  }

  const elements = Object.fromEntries(
    ['grid', 'reveal', 'rCount', 'rName', 'rA', 'rB'].map(id => [id, new Element()])
  );
  elements.reveal.hidden = true;
  const stored = new Map();
  const globals = {
    document: { getElementById: id => elements[id], createElement: () => new Element() },
    localStorage: {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value)
    },
    location: { pathname: '/' },
    fetch: async () => ({ headers: { get: () => 'Tue, 01 Dec 2026 12:00:00 GMT' } })
  };
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  try {
    await import('../app.js');
    await new Promise(resolve => setImmediate(resolve));
    const { grid, reveal } = elements;
    const box = day => grid.children.find(child => +child.dataset.day === day);
    const click = day => grid.fire('click', box(day));

    click(1);
    assert.ok(box(1).classList.contains('open'));
    assert.equal(reveal.hidden, false);
    reveal.fire('click');
    click(1);
    assert.equal(reveal.hidden, false);
    reveal.fire('click');

    click(4);
    assert.ok(box(4).classList.contains('locked'));

    const pointer = { isPrimary: true, button: 0, pointerId: 1, clientX: 10, clientY: 10 };
    grid.fire('pointerdown', box(3), pointer);
    grid.fire('pointermove', box(3), { ...pointer, clientX: 30 });
    await new Promise(resolve => setTimeout(resolve, 650));
    assert.ok(box(4).classList.contains('locked'));
    grid.fire('pointerup', box(3), pointer);

    grid.fire('pointerdown', box(2), pointer);
    await new Promise(resolve => setTimeout(resolve, 650));
    assert.equal(reveal.hidden, true);
    grid.fire('pointerup', box(2), pointer);
    click(2);
    assert.ok(!box(4).classList.contains('locked'));
    click(4);
    assert.ok(box(4).classList.contains('open'));
    assert.equal(reveal.hidden, true);
    click(4);
    assert.equal(reveal.hidden, false);
    assert.deepEqual(JSON.parse(stored.get('avent-pompes-v1')).opened['2026'], [1]);
  } finally {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
