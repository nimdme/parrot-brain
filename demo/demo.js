import { ACTIONS, createFlock, loadBrain, weights } from '../src/index.js';
import { seatsOn } from './letters.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const word = $('word');
const store = (key, value) => {
  try {
    return value === undefined ? localStorage.getItem(key) : localStorage.setItem(key, value);
  } catch {
    return null; // storage is blocked
  }
};

document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
word.textContent = $('text').value = 'Parakeets';
const date = new Date();
$('hour').value = date.getHours() + date.getMinutes() / 60;
const hour = () => Number($('hour').value);
const showHour = () => {
  $('clock').textContent =
    `${String(Math.floor(hour())).padStart(2, '0')}:${String(Math.round((hour() % 1) * 60)).padStart(2, '0')}`;
};
showHour();

let seats = [];
const measure = () => {
  seats = seatsOn(word, stage);
};
const next = [];
const flock = createFlock(stage, {
  brain: loadBrain(weights),
  seats: () => seats,
  hour,
  size: () => Math.max(24, parseFloat(getComputedStyle(word).fontSize) * 0.27),
  sky: () => ({ left: 0, top: 0, right: stage.clientWidth, bottom: stage.clientHeight }),
  trust: Number(store('parrot-trust')) || 0,
  onThought: (bird, senses, output) => {
    next[bird] = ACTIONS.map((name, i) => [name, output[i]])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
  },
});

let pointer = null;
const place = (e) => {
  const o = stage.getBoundingClientRect();
  return { x: e.clientX - o.left, y: e.clientY - o.top };
};
stage.addEventListener('pointermove', (e) => {
  pointer = place(e);
});
stage.addEventListener('pointerdown', (e) => flock.press(place(e)));
stage.addEventListener('pointerleave', () => {
  pointer = null;
});
addEventListener('scroll', () => flock.scroll(), { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) store('parrot-trust', flock.trust.toFixed(2));
  else flock.greet();
});
$('text').addEventListener('input', () => {
  word.textContent = $('text').value;
  measure();
});
$('hour').addEventListener('input', showHour);
$('controls').addEventListener('submit', (e) => e.preventDefault());
$('light').addEventListener('click', () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  flock.dim();
});
new ResizeObserver(measure).observe(word);
document.fonts.ready.then(measure);

const rows = flock.birds.map((bird) => {
  const row = document.createElement('tr');
  row.innerHTML = `<td>${bird.name}</td><td></td><td></td><td><meter></meter></td><td><meter></meter></td><td><meter></meter></td>`;
  $('minds').append(row);
  return { cells: [...row.cells], meters: [...row.querySelectorAll('meter')] };
});
const showMinds = () => {
  flock.birds.forEach((bird, i) => {
    const { cells, meters } = rows[i];
    cells[1].textContent = bird.doing;
    cells[2].textContent = (next[i] ?? []).map(([name, p]) => `${name} ${Math.round(p * 100)}%`).join(', ');
    [bird.mind.tired, bird.mind.fear, bird.mind.excite].forEach((v, k) => {
      meters[k].value = v;
    });
  });
};

let last = 0;
let shown = 0;
function frame(ms) {
  const t = ms / 1000;
  const dt = Math.min(0.033, Math.max(0, t - last));
  last = t;
  flock.step({ t, dt, pointer });
  if (t - shown > 0.2) {
    shown = t;
    showMinds();
  }
  requestAnimationFrame(frame);
}
measure();
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  flock.step({ t: 0, dt: 0, pointer: null });
  $('play').hidden = false;
  $('play').addEventListener(
    'click',
    () => {
      $('play').hidden = true;
      requestAnimationFrame(frame);
    },
    { once: true },
  );
} else requestAnimationFrame(frame);
