/* The network learns to copy the hand-written teacher, by ordinary gradient
 * descent (Adam). Half a minute. Writes weights/imitated.json. */
import { writeFileSync } from 'node:fs';
import { ACTIONS, COUNT, GAZE, makeBrain, OUT, SIZES } from '../src/mind.js';
import { gauss, random } from './random.js';
import { score, TRAIN } from './score.js';
import { teacher } from './teacher.js';
import { createWorld } from './world.js';

const X = [];
const Y = [];
const rnd = random(5);
for (let i = 0; i < 300; i++) {
  const w = createWorld(teacher, {
    seed: 1000 + i,
    hour: (i * 24) / 300,
    mixed: true,
    onThought: (s, p) => {
      if (p[1] > 0.5 || rnd() < 0.2) {
        X.push(Float32Array.from(s));
        Y.push(Float32Array.from(p));
      }
    },
  });
  for (let k = 0; k < 1200; k++) w.step();
}
console.log(X.length, 'examples');

const w = new Float64Array(COUNT);
let k = 0;
for (let l = 1; l < SIZES.length; l++) {
  for (let i = 0; i < SIZES[l] * SIZES[l - 1]; i++) w[k++] = gauss(rnd) * Math.sqrt(1 / SIZES[l - 1]);
  k += SIZES[l];
}
const brain = makeBrain(w);
const m = new Float64Array(COUNT);
const v = new Float64Array(COUNT);
const g = new Float64Array(COUNT);
const chosen = ACTIONS.length + GAZE.length;
const BATCH = 128;
const PASSES = 8;
let step = 0;
for (let e = 0; e < PASSES; e++) {
  let off = 0;
  let n = 0;
  for (let q = 0; q + BATCH < X.length; q += BATCH) {
    g.fill(0);
    for (let b = 0; b < BATCH; b++) {
      const j = Math.floor(rnd() * X.length);
      const p = brain(X[j]);
      const y = Y[j];
      // softmax with cross-entropy: predicted minus wanted. tanh with squares: that times the slope
      let d = Float64Array.from(p, (a, i) => (i < chosen ? a - y[i] : (a - y[i]) * (1 - a * a) * 0.5));
      for (let i = 0; i < OUT; i++) off += Math.abs(p[i] - y[i]);
      n++;
      let end = COUNT;
      for (let l = SIZES.length - 1; l > 0; l--) {
        const a = l > 1 ? brain.layers[l - 1] : X[j];
        const from = SIZES[l - 1];
        const bias = end - SIZES[l];
        const start = bias - SIZES[l] * from;
        const back = new Float64Array(from);
        for (let o = 0; o < SIZES[l]; o++) {
          g[bias + o] += d[o];
          const r = start + o * from;
          for (let i = 0; i < from; i++) {
            g[r + i] += d[o] * a[i];
            back[i] += w[r + i] * d[o];
          }
        }
        if (l > 1) for (let i = 0; i < from; i++) back[i] *= 1 - a[i] * a[i];
        d = back;
        end = start;
      }
    }
    step++;
    const lr = 0.003 * (1 - step / ((X.length / BATCH) * PASSES + 1));
    for (let i = 0; i < COUNT; i++) {
      const G = g[i] / BATCH;
      m[i] = 0.9 * m[i] + 0.1 * G;
      v[i] = 0.999 * v[i] + 0.001 * G * G;
      w[i] -= (lr * (m[i] / (1 - 0.9 ** step))) / (Math.sqrt(v[i] / (1 - 0.999 ** step)) + 1e-8);
    }
  }
  console.log(`pass ${e + 1}: off by ${(off / n).toFixed(3)} per thought`);
}
writeFileSync('weights/imitated.json', JSON.stringify([...w]));
console.log('score', score(makeBrain(w), TRAIN(500000, 36)).total.toFixed(1));
