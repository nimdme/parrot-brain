/* `npm run export [-- folder]`: packs weights/evolved.json into src/brain.js. With
 * a folder, also writes parakeet-mind.mjs and parakeet-brain.ts there, for a site
 * that has its own body code. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { COUNT, loadBrain, makeBrain } from '../src/mind.js';
import { score, TEST } from './score.js';

const w = JSON.parse(readFileSync('weights/evolved.json', 'utf8'));
const most = Math.max(...w.map(Math.abs));
if (w.length !== COUNT || !(most < 32)) throw new Error(`can't pack ${w.length} weights up to ${most}`);
const text = Buffer.from(Int16Array.from(w, (v) => Math.round(v * 1000)).buffer).toString('base64');
const file = `/* Trained weights, written by \`npm run export\`. Don't edit. */\nexport default '${text}';\n`;
writeFileSync('src/brain.js', file);
const folder = process.argv[2];
if (folder) {
  writeFileSync(join(folder, 'parakeet-brain.ts'), file);
  writeFileSync(join(folder, 'parakeet-mind.mjs'), readFileSync('src/mind.js'));
}
const points = (brain) => score(brain, TEST).total.toFixed(1);
console.log(`score ${points(makeBrain(Float64Array.from(w)))}, packed ${points(loadBrain(text))}, ${text.length} bytes`);
