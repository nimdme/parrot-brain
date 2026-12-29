/* `npm run evolve -- --minutes 30 [--fresh]`: evolution strategies. Each round
 * scores 80 slightly changed copies of the network and moves towards the better
 * ones. Only a new best is saved, to weights/evolved.json, so a run can be stopped
 * and continued at any time. */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { COUNT } from '../src/mind.js';
import { createPool } from './pool.js';
import { gauss, random } from './random.js';
import { TRAIN } from './score.js';

const arg = (n, or) => {
  const i = process.argv.indexOf(`--${n}`);
  return i < 0 ? or : Number(process.argv[i + 1]);
};
const MINUTES = arg('minutes', 30);
const PAIRS = arg('pairs', 40);
const SEEDS = arg('seeds', 9);
const LR = arg('lr', 0.02);
const SPREAD = arg('spread', 0.03);
const from =
  existsSync('weights/evolved.json') && !process.argv.includes('--fresh') ? 'weights/evolved.json' : 'weights/imitated.json';
const w = Float64Array.from(JSON.parse(readFileSync(from, 'utf8')));
const pool = createPool(arg('workers', Math.max(1, availableParallelism() - 1)));
const seed = arg('seed', Date.now() % 100000);
const rnd = random(seed);
const began = Date.now();
const minutes = () => (Date.now() - began) / 60000;
const judges = TRAIN(500000, 54); // only used to pick the best
const m = new Float64Array(COUNT);
const v = new Float64Array(COUNT);
let [best] = await pool.scores([w], judges);
console.log(`from ${from}, ${best.toFixed(1)}`);
for (let round = 1; minutes() < MINUTES; round++) {
  const cool = 1 - 0.67 * (minutes() / MINUTES);
  const e = Array.from({ length: PAIRS }, () => Float64Array.from({ length: COUNT }, () => gauss(rnd)));
  const list = e.flatMap((d) => [w.map((x, i) => x + SPREAD * cool * d[i]), w.map((x, i) => x - SPREAD * cool * d[i])]);
  const s = await pool.scores(list, TRAIN((seed * 100 + round * SEEDS) % 400000, SEEDS));
  const rank = new Float64Array(s.length);
  [...s.keys()]
    .sort((a, b) => s[a] - s[b])
    .forEach((k, i) => {
      rank[k] = i / (s.length - 1) - 0.5;
    });
  for (let i = 0; i < COUNT; i++) {
    let g = 0;
    for (let k = 0; k < PAIRS; k++) g += (rank[2 * k] - rank[2 * k + 1]) * e[k][i];
    g /= PAIRS * 2 * SPREAD * cool;
    m[i] = 0.9 * m[i] + 0.1 * g;
    v[i] = 0.99 * v[i] + 0.01 * g * g;
    w[i] += (LR * cool * (m[i] / (1 - 0.9 ** round))) / (Math.sqrt(v[i] / (1 - 0.99 ** round)) + 1e-8);
  }
  if (round % 8 === 0) {
    const [now] = await pool.scores([w], judges);
    if (now > best) {
      best = now;
      writeFileSync('weights/evolved.tmp', JSON.stringify([...w]));
      renameSync('weights/evolved.tmp', 'weights/evolved.json');
    }
    console.log(`round ${round}  ${now.toFixed(1)}  best ${best.toFixed(1)}  ${minutes().toFixed(1)} min`);
  }
}
pool.close();
