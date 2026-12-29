/* A bird's mind: what it senses, needs and remembers, what it can do, and the
 * network that chooses. Training and the browser use this same file, so what is
 * learned in the simulation holds on the page. Lengths are in bird lengths. */

/** Who they are, -1..1 each. Birds 0 and 1, 2 and 3, 4 and 5 are mates. */
export const TRAITS = ['bold', 'social', 'playful', 'vocal', 'lazy'];
export const CAST = [
  { name: 'the scout', traits: [1, 0, 0.3, 0.1, -0.7] },
  { name: 'the shadow', traits: [-0.8, 1, -0.3, -0.5, 0] },
  { name: 'the clown', traits: [0.5, 0.3, 1, 0.4, -0.5] },
  { name: 'the carer', traits: [-0.2, 0.8, -0.6, 0.1, 0.1] },
  { name: 'the gossip', traits: [0.2, 0.5, 0.1, 1, -0.2] },
  { name: 'the dozer', traits: [-0.3, 0.1, -0.5, -0.8, 1] },
  { name: 'the loner', traits: [0.4, -1, 0.5, -0.4, 0.2] },
];

export const ACTIONS = [
  'stay',
  'flee',
  'hop',
  'shuffle',
  'join',
  'outing',
  'chase',
  'approach',
  'preen',
  'groom',
  'feed',
  'call',
  'bob',
  'stretch',
  'hang',
  'flap',
  'scratch',
  'peek',
  'yawn',
  'sleep',
  'watch',
];
/** Where it looks. */
export const GAZE = ['about', 'visitor', 'mate', 'flock', 'down'];
/** How it holds itself, -1..1: crouched or tall, sleek or puffed, slow or quick. */
export const STYLE = ['tall', 'puff', 'tempo'];
export const MEMORY = 8;
export const MOVES = new Set(['flee', 'hop', 'join', 'outing', 'chase', 'approach']);
const LASTS = {
  stay: [0.5, 2.2],
  shuffle: [0.6, 1.1],
  preen: [1, 2.6],
  groom: [1.5, 3.2],
  feed: [1.2, 2],
  call: [0.7, 1.4],
  bob: [0.9, 1.8],
  stretch: [1.3, 1.7],
  hang: [2, 4.5],
  flap: [0.6, 1.2],
  scratch: [0.8, 1.4],
  peek: [1, 2.2],
  yawn: [1.2, 1.5],
  sleep: [3, 3.5],
  watch: [1.5, 3.5],
};

export const SENSES = [
  'visitorHere',
  'visitorNear',
  'visitorClosing',
  'visitorSpeed',
  'visitorStill',
  'pressed',
  'trust',
  'familiar',
  'scroll',
  'shake',
  'gloom',
  'back',
  'alarm',
  'hasMate',
  'mateNear',
  'mateSitting',
  'mateLeft',
  'mateAsleep',
  'company',
  'airborne',
  'called',
  'invited',
  'yawned',
  'sleepers',
  'chased',
  'daySin',
  'dayCos',
  'night',
  'tired',
  'itch',
  'bored',
  'fear',
  'excite',
  'lonely',
  'busy',
  'asleep',
  'sinceCall',
  'sincePlay',
  'hanging',
  'whim',
  'whim2',
  ...TRAITS,
  ...Array.from({ length: MEMORY }, (_, i) => `memory${i}`),
];
export const OUT = ACTIONS.length + GAZE.length + STYLE.length + MEMORY;
export const SIZES = [SENSES.length, 48, 32, OUT];
export const COUNT = SIZES.slice(1).reduce((n, out, i) => n + out * SIZES[i] + out, 0);

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const fresh = (secs, lasts) => clamp(1 - secs / lasts); // 1 just now .. 0 long ago
const PLAY = new Set(['chase', 'hang', 'flap', 'bob']);

export const createMind = (traits, rnd = Math.random) => ({
  traits,
  doing: 'stay',
  left: rnd() * 2,
  tired: rnd() * 0.4,
  itch: rnd() * 0.6,
  bored: rnd() * 20,
  fear: 0,
  excite: 0,
  lonely: 0,
  sinceCall: 20,
  sincePlay: 20,
  gaze: 0,
  style: [0, 0, 0],
  memory: new Float64Array(MEMORY),
  senses: new Float64Array(SENSES.length),
  last: ['', ''],
});

/** What a bird knows of its surroundings; filled in by flock.js or by the simulation.
 *  Times are seconds since the thing happened. */
export const facts = () => ({
  hour: 12,
  visitor: false,
  gap: 99,
  closing: 0,
  speed: 0,
  still: 0,
  pressed: 99,
  trust: 0,
  familiar: 0,
  scroll: 0,
  shake: 99,
  gloom: 99,
  back: 99,
  alarm: 0,
  hasMate: false,
  mateGap: 99,
  mateSitting: false,
  mateLeft: 99,
  mateAsleep: false,
  company: 0,
  airborne: 0,
  called: 99,
  invited: 99,
  yawned: 99,
  sleepers: 0,
  chased: 99,
  groomed: false,
});
export const isNight = (h) => h >= 19.5 || h < 5.5;

/** Time passes: needs grow and feelings fade. `mode` is 'sit', 'hop' or 'fly'. */
export function live(m, f, dt, mode) {
  const [bold, social, , , lazy] = m.traits;
  const sit = mode === 'sit';
  m.tired = clamp(
    m.tired + dt * (mode === 'fly' ? 0.03 + lazy * 0.01 : mode === 'hop' ? 0.01 : m.doing === 'sleep' ? -0.03 : -0.008),
  );
  m.itch = clamp(
    m.itch +
      dt * (0.018 - (sit && m.doing === 'preen' ? 0.32 : 0) - (sit && m.doing === 'scratch' ? 0.2 : 0) - (f.groomed ? 0.2 : 0)),
  );
  m.bored = sit ? m.bored + dt : 0;
  m.sinceCall += dt;
  m.sincePlay += dt;
  m.left -= dt;
  m.fear = clamp(
    m.fear +
      dt *
        (((f.closing / 7) * Math.max(0, 1 - f.gap / 7) + Math.max(0, 1 - f.gap / 3) * 2.2) *
          (1.1 - bold * 0.35) *
          (1.15 - f.trust * 0.75) -
          0.45),
  );
  const jolt = (since, much) => (since < 0.25 ? much * dt * 4 : 0);
  m.excite = clamp(
    m.excite -
      dt * 0.18 +
      jolt(f.shake, 0.5) +
      jolt(f.back, 0.7) +
      jolt(f.called, 0.15) +
      jolt(f.invited, 0.25) +
      jolt(f.chased, 0.6) +
      jolt(f.gloom, 0.4) +
      (f.gap < 9 && f.speed > 2 ? dt * 0.3 : 0) +
      (!sit ? dt * 0.12 : 0) +
      f.alarm * dt,
  );
  m.lonely = clamp(m.lonely + dt * (f.company > 0 || f.mateGap < 2.2 ? -0.12 : 0.012 * (1 + social)));
}

function sense(m, f, rnd) {
  const a = (f.hour / 24) * 2 * Math.PI;
  const v = [
    f.visitor ? 1 : 0,
    f.visitor ? Math.exp(-f.gap / 5) : 0,
    clamp(f.closing / 16),
    clamp(f.speed / 16),
    f.visitor ? clamp(f.still / 10) : 0,
    fresh(f.pressed, 1.5),
    f.trust,
    f.familiar,
    clamp(f.scroll),
    fresh(f.shake, 1.2),
    fresh(f.gloom, 4),
    fresh(f.back, 4),
    clamp(f.alarm),
    f.hasMate ? 1 : 0,
    f.hasMate ? Math.exp(-f.mateGap / 3) : 0,
    f.mateSitting ? 1 : 0,
    fresh(f.mateLeft, 2),
    f.mateAsleep ? 1 : 0,
    clamp(f.company / 3),
    f.airborne,
    fresh(f.called, 2.5),
    fresh(f.invited, 3),
    fresh(f.yawned, 4),
    f.sleepers,
    fresh(f.chased, 2),
    Math.sin(a),
    Math.cos(a),
    isNight(f.hour) ? 1 : 0,
    m.tired,
    m.itch,
    clamp(m.bored / 40),
    m.fear,
    m.excite,
    m.lonely,
    m.left > 0 ? 1 : 0,
    m.doing === 'sleep' ? 1 : 0,
    clamp(m.sinceCall / 20),
    clamp(m.sincePlay / 20),
    m.doing === 'hang' ? 1 : 0,
    rnd() * 2 - 1,
    rnd() * 2 - 1,
  ];
  m.senses.set(v);
  m.senses.set(m.traits, v.length);
  m.senses.set(m.memory, v.length + m.traits.length);
  return m.senses;
}

/** Ask the brain. Returns what to do next, or null to carry on as it is. While it
 *  is busy only fleeing can interrupt it. */
export function think(m, f, brain, rnd = Math.random, onThought) {
  const s = sense(m, f, rnd);
  const o = brain(s);
  onThought?.(s, o, m);
  let k = ACTIONS.length;
  let top = 0;
  for (let i = 1; i < GAZE.length; i++) if (o[k + i] > o[k + top]) top = i;
  m.gaze = top;
  k += GAZE.length;
  for (let i = 0; i < STYLE.length; i++) m.style[i] = o[k + i];
  k += STYLE.length;
  for (let i = 0; i < MEMORY; i++) m.memory[i] += (o[k + i] - m.memory[i]) * 0.12; // about a second to change its mind
  if (o[1] > 0.5) return 'flee';
  if (m.left > 0) return null;
  let r = rnd() * (1 - o[1]);
  for (let i = 0; i < ACTIONS.length; i++) if (i !== 1 && (r -= o[i]) < 0) return ACTIONS[i];
  return 'stay';
}

/** It does `what` from now on. */
export function begin(m, what, rnd = Math.random) {
  const [lo, hi] = LASTS[what] ?? [0.3, 0.6];
  m.last = [m.last[1], what];
  m.doing = MOVES.has(what) ? 'stay' : what;
  m.left = lo + rnd() * (hi - lo);
  if (what === 'call') m.sinceCall = 0;
  if (PLAY.has(what)) {
    m.sincePlay = 0;
    m.excite = clamp(m.excite + 0.2);
  }
}

/** The network: two tanh layers, then actions and gaze as probabilities, style and
 *  memory as -1..1. The returned array is reused, so copy it to keep it. */
export function makeBrain(w) {
  const layer = SIZES.map((n) => new Float64Array(n));
  const soft = (z, from, many) => {
    let top = -Infinity;
    let sum = 0;
    for (let i = from; i < from + many; i++) if (z[i] > top) top = z[i];
    for (let i = from; i < from + many; i++) sum += z[i] = Math.exp(z[i] - top);
    for (let i = from; i < from + many; i++) z[i] /= sum;
  };
  const brain = (input) => {
    let a = input;
    let k = 0;
    for (let l = 1; l < SIZES.length; l++) {
      const out = layer[l];
      const n = SIZES[l - 1];
      const bias = k + n * out.length;
      const last = l === SIZES.length - 1;
      for (let o = 0; o < out.length; o++) {
        let v = w[bias + o];
        for (let i = 0; i < n; i++) v += w[k + i] * a[i];
        k += n;
        out[o] = last && o < ACTIONS.length + GAZE.length ? v : Math.tanh(v);
      }
      k = bias + out.length;
      a = out;
    }
    soft(a, 0, ACTIONS.length);
    soft(a, ACTIONS.length, GAZE.length);
    return a;
  };
  brain.layers = layer;
  return brain;
}

/** Unpacks the trained weights in brain.js: 16-bit whole thousandths, as base64. */
export function loadBrain(text) {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  return makeBrain(Float64Array.from(new Int16Array(bytes.buffer), (v) => v / 1000));
}
