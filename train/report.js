/* `npm run score`: the full score of random choices, the teacher and the trained network. */
import { existsSync, readFileSync } from 'node:fs';
import { ACTIONS, makeBrain, OUT } from '../src/mind.js';
import { score, TEST } from './score.js';
import { teacher } from './teacher.js';
const f = (o) =>
  Object.entries(o)
    .map(([k, v]) => `${k} ${v.toFixed(2)}`)
    .join('  ');
const even = new Float64Array(OUT).fill(1 / ACTIONS.length);
const list = { random: () => even, teacher };
for (const n of ['imitated', 'evolved'])
  if (existsSync(`weights/${n}.json`)) list[n] = makeBrain(Float64Array.from(JSON.parse(readFileSync(`weights/${n}.json`))));
for (const [name, brain] of Object.entries(list)) {
  const r = score(brain, TEST);
  console.log(`\n${name}: ${r.total.toFixed(1)}\n  ${f(r.parts)}`);
  if (name !== 'random')
    console.log(
      `  traits ${r.traits.map((v) => v.toFixed(2)).join(' ')}  day ${r.day.toFixed(2)}  apart ${r.apart.toFixed(2)}\n  answers ${f(r.answers)}\n  time ${f(r.fill)}`,
    );
}
