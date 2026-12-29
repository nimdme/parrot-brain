/* The simulated page used for training: seats, seven birds, a visitor, and events
 * such as scrolling or a change of light. No graphics. Lengths in bird lengths, times in seconds. */
import { begin, CAST, createMind, facts, isNight, live, MOVES, think } from '../src/mind.js';
import { random } from './random.js';
const DT = 0.05;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** A pointer that is away, wanders, creeps up and rests, sweeps past, or rushes. */
function visitor(rnd, wide, high) {
  const v = { here: false, x: 0, y: 0, vx: 0, vy: 0, still: 0, plan: 'away', pressed: -99 };
  let left = 1 + rnd() * 3;
  let to = { x: 0, y: 0 };
  let speed = 0;
  const pick = () => {
    let r = rnd();
    for (const [n, p] of [
      ['away', 0.16],
      ['wander', 0.2],
      ['creep', 0.34],
      ['sweep', 0.12],
      ['rush', 0.18],
    ])
      if ((r -= p) < 0) return n;
    return 'away';
  };
  const low = () => ({ x: rnd() * wide, y: high * (0.6 + rnd() * 0.4) });
  v.step = (dt, birds, t) => {
    if ((left -= dt) <= 0) {
      v.plan = pick();
      v.here = v.plan !== 'away';
      left = { away: 5 + rnd() * 5, creep: 10 + rnd() * 10, sweep: 1.6, rush: 2.2, wander: 3 + rnd() * 5 }[v.plan];
      const sitting = birds.filter((b) => b.mode === 'sit');
      const goal = sitting[Math.floor(rnd() * sitting.length)];
      const a = rnd() * Math.PI; // from below or the side
      const from = (r) => ({ x: goal.x + Math.cos(a) * r, y: goal.y + Math.sin(a) * r });
      if (v.plan === 'rush' && goal) {
        Object.assign(v, from(9 + rnd() * 5));
        to = from(0);
        speed = 16 + rnd() * 16;
      } else if (v.plan === 'creep' && goal) {
        const r = 3.2 + rnd() * 2;
        to = from(r);
        Object.assign(v, from(r + 7));
        speed = 1.5 + rnd() * 2;
      } else {
        Object.assign(v, low());
        to = low();
        speed = v.plan === 'sweep' ? 25 : 4;
      }
    }
    if (!v.here) {
      v.vx = v.vy = v.still = 0;
      return;
    }
    const d = Math.hypot(to.x - v.x, to.y - v.y);
    const go = Math.min(speed * dt, d);
    v.vx = d > 0.01 ? ((to.x - v.x) / d) * (go / dt) : 0;
    v.vy = d > 0.01 ? ((to.y - v.y) / d) * (go / dt) : 0;
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    v.still = go < 0.01 ? v.still + dt : 0;
    if (v.still > 2 && rnd() < dt * 0.12) v.pressed = t;
    if (v.plan === 'wander' && d < 0.3) to = low();
  };
  return v;
}

/** Seats like those on the page: a wide screen, or a phone with the name on two lines. */
function seats(rnd) {
  const list = [];
  const phone = rnd() < 0.35;
  const row = (r, n, x, y, gap) => {
    for (let i = 0; i < n; i++) list.push({ row: r, x: x + i * gap + rnd() * 0.3, y: y - (rnd() < 0.4 ? 0.6 : 0) });
  };
  if (phone) {
    row(0, 8, 1, 5, 1.1);
    row(1, 9, 1, 8.4, 1.1);
    row(2, 4, 1, 11.5, 0.9);
    row(3, 3, 1, 14, 1.2);
  } else {
    row(0, 10, 1, 6, 1.25);
    row(1, 10, 14, 6, 1.25);
    row(2, 4, 1, 9.6, 0.9);
    row(3, 3, 1, 12.5, 1.6);
    row(4, 5, 11, 17, 1.8);
  }
  return { list, wide: phone ? 14 : 42, high: phone ? 19 : 20 };
}

export function createWorld(brain, { seed = 1, hour, mixed = false, onThought } = {}) {
  const rnd = random(seed);
  const place = seats(rnd);
  const start = hour ?? rnd() * 24;
  const birds = CAST.map((c, i) => ({
    i,
    mate: (i ^ 1) < CAST.length ? i ^ 1 : -1,
    mode: 'sit',
    seat: -1,
    x: 0,
    y: 0,
    air: 0,
    was: 99,
    closing: 0,
    goal: null,
    chase: -1,
    // now and then other characters, so the brain learns what a trait means
    m: createMind(mixed && rnd() < 0.5 ? c.traits.map(() => rnd() * 2 - 1) : c.traits, rnd),
    f: facts(),
    fled: -99,
    left0: -99,
    called: -99,
    bobbed: -99,
    yawned: -99,
    chased: -99,
    bad: { x: 0, y: 0, t: -99 },
  }));
  const you = visitor(rnd, place.wide, place.high);
  const w = {
    t: 0,
    birds,
    you,
    seats: place.list,
    wide: place.wide,
    high: place.high,
    trust: rnd() * 0.5,
    familiar: rnd() < 0.4 ? rnd() : 0,
    night: isNight(start),
    log: [],
    gloom: -99,
    back: -99,
    scroll: 0,
    shook: {},
  };
  const taken = (k, b) => birds.some((n) => n !== b && n.seat >= 0 && dist(place.list[n.seat], place.list[k]) < 0.62);
  const safe = (k) => !you.here || dist(place.list[k], you) > 4 - w.trust * 1.6;
  const best = (b, score) => {
    let top = -Infinity;
    let at = -1;
    place.list.forEach((s, k) => {
      if (k === b.seat || taken(k, b) || !safe(k)) return;
      const v = score(s) + rnd() * 1.5 - (w.t - b.bad.t < 25 ? 5 * Math.max(0, 1.6 - dist(s, b.bad) / 5) : 0);
      if (v > top) {
        top = v;
        at = k;
      }
    });
    return at;
  };
  const sit = (b, k) => {
    b.seat = k;
    b.x = place.list[k].x;
    b.y = place.list[k].y;
    b.mode = 'sit';
    b.chase = -1;
    begin(b.m, 'stay', rnd);
    b.m.left = 0.3;
  };
  birds.forEach((b) =>
    sit(
      b,
      best(b, () => rnd() * 20),
    ),
  );
  const wander = () => ({ x: rnd() * w.wide, y: 1 + rnd() * w.high * 0.6 });
  const off = (b, seat, air) => {
    b.seat = seat;
    b.mode = seat >= 0 && dist(b, place.list[seat]) < 1.9 ? 'hop' : 'fly';
    b.air = b.mode === 'hop' ? 0.35 : air;
    b.left0 = w.t;
    b.goal = wander();
  };
  const beside = (b) => {
    const m = birds[b.mate];
    return m?.mode === 'sit' && dist(m, b) < 1.7;
  };

  function act(b, what) {
    const mate = birds[b.mate];
    if ((what === 'groom' || what === 'feed') && !beside(b)) what = 'stay';
    let to = -1;
    if (what === 'hop') to = best(b, (s) => -dist(s, b));
    if (what === 'join' && mate) to = best(b, (s) => -2 * dist(s, mate));
    if (what === 'approach' && you.here) {
      to = best(b, (s) => -2 * dist(s, you));
      if (to >= 0 && dist(place.list[to], you) > dist(b, you) - 0.8) to = -1;
    }
    if (MOVES.has(what) && !['flee', 'outing', 'chase'].includes(what) && to < 0) what = 'stay';
    w.log.push({ t: w.t, bird: b.i, what, threat: you.here && (b.closing > 6 || dist(b, you) < 2) });
    begin(b.m, what, rnd);
    if (what === 'call') b.called = w.t;
    if (what === 'bob') b.bobbed = w.t;
    if (what === 'yawn') b.yawned = w.t;
    if (what === 'flee') {
      b.fled = w.t;
      b.m.fear = 0;
      if (you.here && dist(b, you) < 8) {
        b.bad = { x: you.x, y: you.y, t: w.t };
        w.trust = Math.max(0, w.trust - 0.12);
      }
      off(b, -1, 1.4 + rnd() * 2.2);
    } else if (what === 'outing') off(b, -1, 1.4 + rnd() * 2.2);
    else if (what === 'chase') {
      // after the nearest one that is sitting; most of them join in
      const n = birds
        .filter((q) => q !== b && q.mode === 'sit' && q.m.doing !== 'sleep')
        .sort((q, r) => dist(q, b) - dist(r, b))[0];
      off(b, -1, 1.8 + rnd() * 1.6);
      if (n) {
        b.chase = n.i;
        n.chased = w.t;
        if (rnd() < 0.55 + n.m.traits[2] * 0.35) off(n, -1, 1.8 + rnd() * 1.6);
      }
    } else if (to >= 0) off(b, to, 0);
  }

  let tick = 0;
  w.step = () => {
    tick++;
    w.t += DT;
    const h = (start + w.t / 3600) % 24;
    w.hour = h;
    w.night = isNight(h);
    w.log.length = 0;
    you.step(DT, birds, w.t);
    // scrolling, shaking, a change of light, the visitor coming back
    w.scroll = Math.max(0, w.scroll - DT * 1.5);
    if (rnd() < DT / 14) w.scroll = 1;
    if (rnd() < DT / 14) w.shook[Math.floor(rnd() * 5)] = w.t;
    if (rnd() < DT / 38) w.gloom = w.t;
    if (rnd() < DT / 40) w.back = w.t;
    let calm = false;
    for (const b of birds) {
      const f = b.f;
      const gap = you.here ? dist(b, you) : 99;
      b.closing = you.here && b.was < 90 ? Math.max(0, (b.was - gap) / DT) : 0;
      b.was = gap;
      const mate = birds[b.mate];
      f.hour = h;
      f.visitor = you.here;
      f.gap = gap;
      f.closing = b.closing;
      f.speed = Math.hypot(you.vx, you.vy);
      f.still = you.still;
      f.pressed = w.t - you.pressed;
      f.trust = w.trust;
      f.familiar = w.familiar;
      f.scroll = w.scroll;
      f.shake = b.mode === 'sit' ? w.t - (w.shook[place.list[b.seat].row] ?? -99) : 99;
      f.gloom = w.t - w.gloom;
      f.back = w.t - w.back;
      f.alarm = 0;
      f.company = 0;
      f.airborne = 0;
      f.sleepers = 0;
      f.called = 99;
      f.invited = 99;
      f.yawned = 99;
      f.chased = w.t - b.chased;
      for (const n of birds) {
        if (n === b) continue;
        const d = dist(n, b);
        if (w.t - n.fled < 1) f.alarm += Math.exp(-d / 8);
        if (n.mode === 'sit' && d < 2.2) f.company++;
        if (n.mode === 'fly') f.airborne += 1 / 6;
        if (n.m.doing === 'sleep') f.sleepers += 1 / 6;
        f.called = Math.min(f.called, w.t - n.called);
        if (d < 7) {
          f.invited = Math.min(f.invited, w.t - n.bobbed);
          f.yawned = Math.min(f.yawned, w.t - n.yawned);
        }
      }
      if (mate) {
        f.hasMate = true;
        f.mateGap = dist(mate, b);
        f.mateSitting = mate.mode === 'sit';
        f.mateLeft = w.t - mate.left0;
        f.mateAsleep = mate.m.doing === 'sleep';
        f.groomed = beside(b) && mate.m.doing === 'groom';
      }
      live(b.m, f, DT, b.mode);
      if (b.mode !== 'sit') {
        b.air -= DT;
        if (b.mode === 'fly' && b.air <= 0 && (b.seat < 0 || !safe(b.seat))) {
          b.seat = best(
            b,
            (s) =>
              -0.22 * dist(s, b) +
              (mate && mate.seat >= 0 && dist(s, place.list[mate.seat]) < 1.7 ? 2.2 * (1 + b.m.traits[1]) : 0) +
              rnd() * 3,
          );
          if (b.seat < 0) {
            b.air = 0.5;
            continue;
          }
        }
        const prey = b.chase >= 0 && birds[b.chase].mode === 'fly' ? birds[b.chase] : null;
        const to = b.mode === 'hop' || b.air <= 0 ? place.list[b.seat] : (prey ?? b.goal);
        const far = dist(b, to);
        const go = Math.min(far, (b.mode === 'hop' ? 6 : 8.4) * DT);
        if (far > 0.001) {
          b.x += ((to.x - b.x) / far) * go;
          b.y += ((to.y - b.y) / far) * go;
        }
        if (far < 0.25) {
          if (b.air <= 0 && b.seat >= 0) sit(b, b.seat);
          else b.goal = wander();
        }
        continue;
      }
      if (gap < 9 && b.closing < 3 && b.m.fear < 0.3) calm = true;
      if ((tick + b.i) % 2) continue;
      const what = think(b.m, f, brain, rnd, onThought);
      if (what) act(b, what);
    }
    if (calm) w.trust = Math.min(1, w.trust + DT * 0.03);
  };
  return w;
}
