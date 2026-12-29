/* Hand-written behaviour. The network first learns to copy it, and evolution
 * improves on that. */
import { ACTIONS, GAZE, OUT, SENSES } from '../src/mind.js';
const S = Object.fromEntries(SENSES.map((n, i) => [n, i]));
const A = Object.fromEntries(ACTIONS.map((n, i) => [n, i]));
const G = Object.fromEntries(GAZE.map((n, i) => [n, ACTIONS.length + i]));
const T = ACTIONS.length + GAZE.length;
const up = (v) => Math.max(0, v);
const out = new Float64Array(OUT);

export function teacher(s) {
  out.fill(0);
  const q = (n) => s[S[n]];
  const [bold, social, playful, vocal, lazy] = ['bold', 'social', 'playful', 'vocal', 'lazy'].map(q);
  // how it holds itself follows how it feels
  out[T] = Math.max(-1, Math.min(1, q('fear') * 1.5 + q('excite') * 0.7 + bold * 0.2 - q('tired') * 0.6 - q('asleep') * 0.5));
  out[T + 1] = Math.max(
    -1,
    Math.min(1, q('tired') * 0.7 + q('asleep') * 0.8 + lazy * 0.25 + q('mateNear') * 0.2 - q('fear') * 1.5 - q('excite') * 0.6),
  );
  out[T + 2] = Math.max(-1, Math.min(1, q('excite') * 1.4 + playful * 0.2 - lazy * 0.35 - q('tired') * 0.6 - q('asleep')));
  // where it looks
  const g = {
    about: 0.5,
    visitor: q('visitorHere') * (q('visitorNear') * 5 + q('visitorSpeed') * 2 + q('fear') * 4),
    mate: q('hasMate') * q('mateNear') * (0.4 + up(social)),
    flock: q('airborne') * 2 + q('called') + q('alarm') * 2,
    down: q('shake') * 3 + q('itch') * 0.3,
  };
  const gs = Object.values(g).reduce((a, b) => a + b, 0);
  for (const k in g) out[G[k]] = g[k] / gs;

  const fright =
    q('fear') * 1.25 * (1 - bold * 0.3) +
    q('alarm') * 0.7 * (1 - bold * 0.35) * (1 - q('trust') * 0.4) +
    (q('visitorClosing') > 0.55 && q('visitorNear') > 0.2 ? 1 : 0);
  if (fright > 0.8) {
    out[A.flee] = 0.97;
    out[A.watch] = 0.03;
    return out;
  }
  if (q('night')) {
    const wake = q('excite') > 0.5 ? 0.4 : 0;
    out[A.sleep] = 0.95 - wake;
    out[A.watch] = 0.02 + wake * 0.5;
    out[A.yawn] = 0.03 + wake * 0.5;
    return out;
  }
  const hour = ((Math.atan2(q('daySin'), q('dayCos')) / (2 * Math.PI)) * 24 + 24) % 24;
  const dawn = hour < 9 ? 1 : 0;
  const dusk = hour > 17.5 ? 1 : 0;
  const beside = q('mateNear') > 0.5 && q('mateSitting') && !q('mateAsleep') ? 1 : 0;
  const calm = q('visitorHere') * q('visitorStill') * (q('visitorNear') > 0.12 ? 1 : 0);
  const p = {
    stay: 3.2 + lazy * 0.8 + dusk * 1.2,
    hop: 0.1 + up(-lazy) * 0.12 + q('shake') * 0.7,
    shuffle: 0.12 + q('company') * 0.12,
    join: q('hasMate') * (beside ? 0 : 0.18 + up(social) * 0.4 + q('lonely') * 0.8) * (q('mateSitting') ? 1 : 0),
    outing: 0.06 + up(-lazy) * 0.1 + dawn * 0.08 + q('mateLeft') * (0.5 + up(social) * 0.6) + q('bored') * 0.15,
    chase: up(playful) * 0.12 + q('invited') * up(playful + 0.3) * 0.8,
    approach: calm * q('trust') * up(bold + 0.4) * 0.9 + q('back') * q('familiar') * up(bold) * 0.4,
    preen: 0.1 + q('itch') * q('itch') * 1.5,
    groom: beside * (0.08 + up(social) * 0.55),
    feed: beside * up(social) * 0.14,
    call:
      0.02 +
      up(vocal) * 0.3 +
      q('called') * (0.1 + up(vocal) * 0.8 + 0.12) +
      dawn * 0.2 -
      dusk * 0.01 +
      q('back') * up(vocal + 0.3) +
      q('gloom') * up(vocal) * 0.5,
    bob:
      up(playful) * 0.16 +
      q('invited') * up(playful + 0.4) * 0.6 +
      q('back') * (q('familiar') + q('trust')) * (0.5 + up(bold)) +
      calm * up(playful) * 0.25,
    stretch: 0.07 + dawn * 0.08,
    hang: up(playful) * 0.28 * (1 - q('sincePlay') < 0.6 ? 1 : 0.3),
    flap: 0.03 + up(playful) * 0.08 + q('shake') * 1.4,
    scratch: 0.04 + q('itch') * 0.2,
    peek: calm * (0.5 + up(bold) * 0.6) + q('gloom') * 0.5 + q('pressed') * 0.8 + q('visitorNear') * 0.3,
    yawn: 0.02 + up(lazy) * 0.12 + q('tired') * 0.15 + dusk * 0.1 + q('gloom') * 0.7 + q('yawned') * (0.35 + up(lazy) * 0.4),
    sleep: up(lazy - 0.3) * 0.25 * (q('excite') < 0.3 ? 1 : 0),
    watch: 0.08 + up(bold) * 0.12 + q('alarm') * 1.5 + q('shake') * 0.4 + q('visitorSpeed') * 0.4,
  };
  const sum = Object.values(p).reduce((a, b) => a + b, 0);
  for (const k in p) out[A[k]] = p[k] / sum;
  return out;
}
