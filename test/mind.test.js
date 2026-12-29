import assert from 'node:assert/strict';
import { test } from 'node:test';
import weights from '../src/brain.js';
import { acts } from '../src/acts.js';
import { ACTIONS, createMind, facts, GAZE, loadBrain, MOVES, OUT, SENSES, think } from '../src/mind.js';
import { score, TEST } from '../train/score.js';
import { teacher } from '../train/teacher.js';

const brain = loadBrain(weights);

test('the output is two sets of probabilities, then values in -1..1', () => {
  const out = brain(new Float64Array(SENSES.length));
  const sum = (from, many) => out.slice(from, from + many).reduce((a, b) => a + b, 0);
  assert.equal(out.length, OUT);
  assert.ok(Math.abs(sum(0, ACTIONS.length) - 1) < 1e-9);
  assert.ok(Math.abs(sum(ACTIONS.length, GAZE.length) - 1) < 1e-9);
  assert.ok(out.slice(ACTIONS.length + GAZE.length).every((v) => Math.abs(v) <= 1));
});

test('a bird flees from a fast pointer and sleeps at night', () => {
  const awake = createMind([0, 0, 0, 0, 0]);
  awake.fear = 0.8;
  const rush = { ...facts(), visitor: true, gap: 1.5, closing: 20, speed: 20 };
  assert.equal(think(awake, rush, brain), 'flee');
  const night = { ...facts(), hour: 1 };
  let asleep = 0;
  for (let i = 0; i < 200; i++) {
    const m = createMind([0, 0, 0, 0, 0]);
    m.left = 0;
    if (think(m, night, brain) === 'sleep') asleep++;
  }
  assert.ok(asleep > 150, `slept ${asleep} times of 200`);
});

test('every action that is not a movement has an animation', () => {
  for (const name of ACTIONS) if (!MOVES.has(name) && name !== 'stay') assert.equal(typeof acts[name], 'function', name);
});

test('the trained network beats the hand-written teacher', () => {
  const [trained, written] = [score(brain, TEST).total, score(teacher, TEST).total];
  assert.ok(trained > written + 5, `${trained.toFixed(1)} against ${written.toFixed(1)}`);
});
