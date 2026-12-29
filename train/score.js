/* The training goal: scores a flock from 0 to 100. Each part is 0..1 and the total
 * is their weighted geometric mean, so a bad part can't be hidden by a good one. */
import { ACTIONS, CAST, MOVES } from '../src/mind.js';
import { createWorld } from './world.js';
export const WEIGHTS = {
  safety: 2,
  calm: 1.5,
  needs: 1.5,
  mates: 1.5,
  night: 1.5,
  flying: 1,
  variety: 2,
  character: 5,
  context: 4,
  expression: 2,
  rhythm: 1.5,
};
const clamp = (v) => Math.min(1, Math.max(0, v));
/** 1 inside lo..hi, falling to 0 at `none` below and `most` above. */
const band = (v, none, lo, hi, most) => clamp(v < lo ? (v - none) / (lo - none) : v > hi ? (most - v) / (most - hi) : 1);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const corr = (pairs) => {
  const [mx, my] = [mean(pairs.map((p) => p[0])), mean(pairs.map((p) => p[1]))];
  let xy = 0,
    xx = 0,
    yy = 0;
  for (const [x, y] of pairs) {
    xy += (x - mx) * (y - my);
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
  }
  return xx > 1e-9 && yy > 1e-9 ? xy / Math.sqrt(xx * yy) : 0;
};
// how much of their waking time each thing should fill: seen, but not taking over
const FILL = {
  stay: [0.4, 0.62],
  shuffle: [0.008, 0.07],
  preen: [0.04, 0.12],
  groom: [0.02, 0.1],
  feed: [0.005, 0.05],
  call: [0.015, 0.06],
  bob: [0.012, 0.08],
  stretch: [0.012, 0.07],
  hang: [0.012, 0.05],
  flap: [0.004, 0.025],
  scratch: [0.008, 0.06],
  peek: [0.015, 0.1],
  yawn: [0.008, 0.06],
  sleep: [0.012, 0.08],
  watch: [0.03, 0.1],
};
const ANSWERS = {
  // what counts as noticing it, within so many seconds, and how much of it looks right
  shake: [['flap', 'hop', 'flee', 'outing', 'watch', 'shuffle'], 1.3, 0.4, 0.9],
  gloom: [['yawn', 'peek', 'watch', 'call', 'stretch'], 4, 0.35, 0.85],
  back: [['bob', 'call', 'flap', 'approach', 'peek'], 3.5, 0.3, 0.8],
  called: [['call', 'bob', 'join'], 2.6, 0.12, 0.4],
  invited: [['chase', 'bob', 'flap', 'hang'], 3, 0.1, 0.45],
  yawned: [['yawn'], 4.5, 0.15, 0.5],
  visit: [['peek', 'approach', 'bob', 'call'], 7, 0.35, 0.95],
};

function watch(brain, seed, hour, seconds) {
  const w = createWorld(brain, { seed, hour });
  const n = {
    bird: 0,
    fly: 0,
    day: 0,
    calls: {},
    quiet: {},
    night: 0,
    slept: 0,
    caught: 0,
    rushes: 0,
    falseAlarm: 0,
    tired: 0,
    itchy: 0,
    mated: 0,
    together: 0,
    starts: 0,
    repeats: 0,
    doing: {},
    look: [0, 0],
    met: Object.fromEntries(Object.keys(ANSWERS).map((k) => [k, [0, 0]])),
    birds: CAST.map(() => ({ awake: 0, doing: {}, moves: 0, near: 0, company: 0 })),
    tall: [],
    puff: [],
    tempo: [],
  };
  const open = []; // things that happened and wait for an answer
  const seen = {};
  const hit = new Set();
  let plan = '';
  const ask = (kind, b) => {
    if (!w.night && b.mode === 'sit' && b.m.doing !== 'sleep') {
      n.met[kind][0]++;
      open.push({ kind, bird: b.i, until: w.t + ANSWERS[kind][1] });
    }
  };
  let k = 0;
  for (let t = 0; t < seconds; t += 0.05) {
    w.step();
    k++;
    if (w.you.plan !== plan) {
      plan = w.you.plan;
      hit.clear();
      seen.visit = false;
      if (plan === 'rush') n.rushes++;
    }
    for (const e of w.log) {
      if (e.what === 'flee' && !e.threat) n.falseAlarm++;
      if (MOVES.has(e.what)) n.birds[e.bird].moves++;
      if (e.what !== 'stay' && e.what !== 'sleep') {
        n.starts++;
        if (seen[`last${e.bird}`] === e.what) n.repeats++;
        seen[`last${e.bird}`] = e.what;
      }
      for (let i = open.length - 1; i >= 0; i--)
        if (open[i].bird === e.bird && ANSWERS[open[i].kind][0].includes(e.what)) {
          n.met[open[i].kind][1]++;
          open.splice(i, 1);
        }
      const part = w.night ? 'night' : hour < 9 ? 'dawn' : hour > 17.4 ? 'dusk' : 'noon';
      if (e.what === 'call') n.calls[part] = (n.calls[part] ?? 0) + 1;
      if (e.what === 'yawn')
        for (const b of w.birds)
          if (b.i !== e.bird && Math.hypot(b.x - w.birds[e.bird].x, b.y - w.birds[e.bird].y) < 7) ask('yawned', b);
      if (e.what === 'call') for (const b of w.birds) if (b.i !== e.bird) ask('called', b);
      if (e.what === 'bob')
        for (const b of w.birds)
          if (b.i !== e.bird && Math.hypot(b.x - w.birds[e.bird].x, b.y - w.birds[e.bird].y) < 7) ask('invited', b);
    }
    for (let i = open.length - 1; i >= 0; i--) if (open[i].until < w.t) open.splice(i, 1);
    for (const [row, at] of Object.entries(w.shook))
      if (seen[`s${row}`] !== at) {
        seen[`s${row}`] = at;
        for (const b of w.birds) if (b.mode === 'sit' && w.seats[b.seat].row === +row) ask('shake', b);
      }
    for (const kind of ['gloom', 'back'])
      if (w[kind] > 0 && seen[kind] !== w[kind]) {
        seen[kind] = w[kind];
        w.birds.forEach((b) => ask(kind, b));
      }
    if (plan === 'creep' && w.you.still > 1.5 && !seen.visit) {
      seen.visit = true;
      for (const b of w.birds) if (Math.hypot(b.x - w.you.x, b.y - w.you.y) < 8) ask('visit', b);
    }
    for (const b of w.birds) {
      const one = n.birds[b.i];
      n.bird++;
      w.night ? n.night++ : n.day++;
      if (b.m.tired > 0.8) n.tired++;
      if (b.m.itch > 0.75) n.itchy++;
      const part = w.night ? 'night' : hour < 9 ? 'dawn' : hour > 17.4 ? 'dusk' : 'noon';
      const q = (n.quiet[part] ??= [0, 0]);
      q[0]++;
      if (b.mode === 'sit' && (b.m.doing === 'stay' || b.m.doing === 'sleep' || b.m.doing === 'yawn')) q[1]++;
      if (b.mode !== 'sit') {
        if (!w.night) n.fly++;
        continue;
      }
      const gap = b.f.gap;
      if (gap < 1.1 && plan !== 'creep' && !hit.has(b.i)) {
        hit.add(b.i);
        n.caught++;
      }
      if (w.night) {
        if (b.m.doing === 'sleep') n.slept++;
        continue;
      }
      one.awake++;
      one.doing[b.m.doing] = (one.doing[b.m.doing] ?? 0) + 1;
      n.doing[b.m.doing] = (n.doing[b.m.doing] ?? 0) + 1;
      if (gap < 7 && w.you.still > 1.5) one.near++;
      if (b.f.company) one.company++;
      if (b.mate >= 0) {
        n.mated++;
        if (b.f.mateSitting && b.f.mateGap < 2.2) n.together++;
      }
      if (gap < 8 && b.m.doing !== 'sleep') {
        n.look[0]++;
        if (b.m.gaze === 1) n.look[1]++;
      }
      if ((k + b.i * 3) % 24 === 0) {
        const m = b.m;
        n.tall.push([m.fear * 1.5 + m.excite - m.tired * 0.7, m.style[0]]);
        n.puff.push([m.tired + (m.doing === 'sleep' ? 1 : 0) - m.fear * 1.5 - m.excite, m.style[1]]);
        n.tempo.push([m.excite * 1.5 - m.tired - (m.doing === 'sleep' ? 1 : 0), m.style[2]]);
      }
    }
  }
  return n;
}

export function judge(list) {
  const sum = (key) => list.reduce((a, n) => a + n[key], 0);
  const mins = (sum('bird') * 0.05) / 60;
  const fill = {};
  let awake = 0;
  for (const n of list)
    for (const [d, c] of Object.entries(n.doing)) {
      fill[d] = (fill[d] ?? 0) + c;
      awake += c;
    }
  const who = CAST.map((c, i) => {
    const r = { awake: 1, moves: 0, near: 0, company: 0, doing: {} };
    for (const n of list) {
      const o = n.birds[i];
      r.awake += o.awake;
      r.moves += o.moves;
      r.near += o.near;
      r.company += o.company;
      for (const [d, v] of Object.entries(o.doing)) r.doing[d] = (r.doing[d] ?? 0) + v;
    }
    const s = (...d) => d.reduce((a, x) => a + (r.doing[x] ?? 0), 0) / r.awake;
    return {
      ...c,
      r,
      bold: r.near / r.awake + s('peek') + s('watch') * 0.5,
      social: s('groom', 'feed') * 2 + (r.company / r.awake) * 0.3,
      playful: s('hang', 'bob', 'flap'),
      vocal: s('call'),
      lazy: s('sleep', 'yawn') * 3 + s('stay') - (r.moves / r.awake) * 40,
    };
  });
  const traits = ['bold', 'social', 'playful', 'vocal', 'lazy'].map((t, i) => corr(who.map((c) => [c.traits[i], c[t]])));
  // and they should differ from each other, whatever the trait
  const mix = who.map((c) => ACTIONS.map((a) => (c.r.doing[a] ?? 0) / c.r.awake));
  let apart = 0;
  let pairs = 0;
  for (let a = 0; a < mix.length; a++)
    for (let b = a + 1; b < mix.length; b++) {
      apart += mix[a].reduce((q, v, i) => q + Math.abs(v - mix[b][i]), 0) / 2;
      pairs++;
    }
  apart /= pairs;
  const answers = Object.fromEntries(
    Object.entries(ANSWERS).map(([k, [, , lo, hi]]) => {
      const [asked, met] = list.reduce((a, n) => [a[0] + n.met[k][0], a[1] + n.met[k][1]], [0, 0]);
      return [k, asked ? band(met / asked, 0, lo, hi, 1.3) : 1];
    }),
  );
  // a chorus at dawn, and quiet at dusk
  const at = (part) =>
    list.reduce(
      (a, n) => [a[0] + (n.quiet[part]?.[0] ?? 0), a[1] + (n.quiet[part]?.[1] ?? 0), a[2] + (n.calls[part] ?? 0)],
      [1, 0, 0],
    );
  const [dawn, noon, dusk] = ['dawn', 'noon', 'dusk'].map(at);
  const day =
    (band(dawn[2] / dawn[0] / Math.max(1e-9, noon[2] / noon[0]), 0.8, 1.9, 4, 8) +
      band(dusk[1] / dusk[0] - noon[1] / noon[0], 0, 0.15, 0.4, 0.7)) /
    2;
  const look = sum('look') && list.reduce((a, n) => [a[0] + n.look[0], a[1] + n.look[1]], [0, 0]);
  const parts = {
    safety: clamp(1 - sum('caught') / Math.max(1, sum('rushes')) / 1.3),
    calm: clamp(1 - sum('falseAlarm') / mins / 1.6),
    needs: clamp(1 - sum('tired') / sum('bird') / 0.25) * clamp(1.1 - sum('itchy') / sum('bird') / 0.4),
    mates: band(sum('together') / Math.max(1, sum('mated')), 0.05, 0.5, 0.85, 1.4),
    night: clamp(sum('slept') / Math.max(1, sum('night')) / 0.82),
    flying: band(sum('fly') / Math.max(1, sum('day')), 0, 0.08, 0.2, 0.45),
    variety: mean(Object.entries(FILL).map(([d, [lo, hi]]) => band((fill[d] ?? 0) / Math.max(1, awake), 0, lo, hi, hi * 2.5))),
    character: 0.55 * mean(traits.map((r) => clamp(r / 0.95))) + 0.45 * clamp(apart / 0.4),
    context:
      (Object.values(answers).reduce((a, b) => a + b, 0) +
        1.5 * day +
        band(look ? look[1] / Math.max(1, look[0]) : 0, 0, 0.4, 0.85, 1.2)) /
      9.5,
    expression: mean(['tall', 'puff', 'tempo'].map((s) => clamp(corr(list.flatMap((n) => n[s])) / 0.95))),
    rhythm: clamp(1.15 - sum('repeats') / Math.max(1, sum('starts')) / 0.45),
  };
  const all = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  const total =
    100 * Math.exp(Object.entries(WEIGHTS).reduce((a, [k, q]) => a + q * Math.log(Math.max(parts[k], 0.02)), 0) / all);
  return {
    total,
    parts,
    day,
    traits,
    apart,
    answers,
    fill: Object.fromEntries(Object.entries(fill).map(([d, c]) => [d, c / awake])),
    who,
  };
}
const HOURS = [7, 12, 15, 22, 10, 18, 8, 13, 2];
export const score = (brain, seeds, seconds = 60) =>
  judge(seeds.map((s, i) => watch(brain, s, HOURS[i % HOURS.length], seconds)));
export const TRAIN = (from, many) => Array.from({ length: many }, (_, i) => 1000 + from + i);
export const TEST = Array.from({ length: 54 }, (_, i) => 900000 + i);
