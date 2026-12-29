/* `npm run who`: how each character spends its day. */
import { existsSync, readFileSync } from 'node:fs';
import { makeBrain } from '../src/mind.js';
import { score, TEST } from './score.js';
const file = process.argv[2] ?? (existsSync('weights/evolved.json') ? 'weights/evolved.json' : 'weights/imitated.json');
const r = score(makeBrain(Float64Array.from(JSON.parse(readFileSync(file, 'utf8')))), TEST);
for (const c of r.who)
  console.log(
    c.name.padEnd(11),
    Object.entries(c.r.doing)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 9)
      .map(([k, v]) => `${k} ${((100 * v) / c.r.awake).toFixed(0)}`)
      .join(', '),
    `| moves/min ${(c.r.moves / ((c.r.awake * 0.05) / 60)).toFixed(1)}`,
  );
