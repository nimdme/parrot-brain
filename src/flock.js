/* The body of the flock: fills in what each bird senses, carries out what its
 * mind chooses, flies it, and draws it. The choosing is in mind.js, the flight
 * physics in flight.js, and the animation of each action in acts.js. */
import { begin, CAST, createMind, facts, live, think } from './mind.js';
import { acts } from './acts.js';
import { approach, cruise, fly, launch, somewhere } from './flight.js';
import { clamp, noise, spring } from './motion.js';
import { drawBird, FEET, rig } from './rig.js';

const rand = (a, b) => a + Math.random() * (b - a);
const chance = (p) => Math.random() < p;

/** Three z's rise from a sleeping bird and fade. Returns a function that stops them. */
function snore(svg, dir) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const list = [0, 1, 2].map((i) => {
    const z = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    z.setAttribute('d', 'M-2.2-2.4H2.2L-2.2 2.4H2.2');
    z.setAttribute(
      'style',
      'fill:none;stroke:currentColor;stroke-width:1.3;stroke-linecap:round;stroke-linejoin:round;opacity:0',
    );
    g.append(z);
    const at = (up, size, turn) =>
      `translate(${dir * (5 + up * 0.32 + Math.sin(up * 0.35 + i) * 1.6)}px, ${-13 - up}px) rotate(${turn}deg) scale(${size})`;
    const grow = 0.75 + i * 0.2;
    return z.animate(
      [
        { transform: at(0, grow * 0.4, -10), opacity: 0 },
        { transform: at(6, grow * 0.8, 6), opacity: 0.6, offset: 0.25 },
        { transform: at(16, grow, -6), opacity: 0.5, offset: 0.65 },
        { transform: at(25, grow * 1.1, 8), opacity: 0 },
      ],
      { duration: 3000, delay: i * 950, easing: 'linear', fill: 'both' },
    );
  });
  svg.append(g);
  list[2].onfinish = () => g.remove();
  return () => {
    g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish = () => g.remove();
  };
}

/**
 * Puts a flock into `layer`, a positioned element, and returns its controls.
 * All coordinates are pixels inside the layer.
 *
 * @param {HTMLElement} layer
 * @param {object} options
 * @param {(senses: Float64Array) => Float64Array} options.brain from loadBrain()
 * @param {() => {key: string, x: number, y: number, row?: string, taste?: number}[]} options.seats
 *   where a bird can stand: the point under its feet. `key` must stay the same from
 *   frame to frame. Seats with the same `row` shake together. A higher `taste` makes
 *   a seat less popular.
 * @param {() => {left: number, top: number, right: number, bottom: number}} options.sky where they may fly
 * @param {() => number} options.size length of a bird
 * @param {() => number} [options.hour] time of day, 0..24. Default: the local clock
 * @param {number} [options.trust] trust kept from an earlier visit, 0..1
 * @param {(bird: number, senses: Float64Array, output: Float64Array) => void} [options.onThought]
 */
export function createFlock(layer, options) {
  const { brain, onThought } = options;
  const hourNow = options.hour ?? (() => new Date().getHours() + new Date().getMinutes() / 60);
  let trust = clamp(options.trust ?? 0, 0, 1);
  const familiar = trust;

  const flock = CAST.map((character, i, all) => {
    const { svg, parts } = drawBird(i);
    const dir = i % 2 ? -1 : 1;
    layer.append(svg);
    return {
      svg,
      i,
      parts,
      mate: (i ^ 1) < all.length ? i ^ 1 : -1,
      mind: createMind(character.traits),
      facts: facts(),
      mode: 'new', // new, sit, hop, crouch, fly or land
      seat: '',
      aside: 0,
      air: 2,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      wing: null, // the state of flight.js while in the air
      aim: null,
      turn: 0,
      dx: 0,
      dy: 0,
      dir,
      was: 999,
      closing: 0,
      timer: 0,
      since: 0,
      thinks: i * 0.014, // time of the next thought
      clock: i * 9, // the bird's own time, faster when it is lively
      take: Math.random(), // version, direction and duration of the current action
      way: 1,
      length: 1,
      tilt: 0,
      fled: -99, // when things last happened
      off: -99,
      called: -99,
      bobbed: -99,
      yawned: -99,
      chased: -99,
      prey: -1,
      glance: 0,
      look: 1,
      nod: 0,
      blink: rand(1, 5),
      bed: rand(-0.12, 0.12), // hours early or late to sleep
      from: { x: 0, y: 0, k: 0, time: 0.3 }, // the current hop
      bad: { x: 0, y: 0, until: 0 }, // where it was last frightened
      s: {
        face: spring(dir, 150, 19),
        pitch: spring(58, 110, 13),
        open: spring(0, 230, 25),
        far: spring(0, 230, 25),
        depth: spring(0, 90, 19),
        roll: spring(0, 160, 24),
        look: spring(1, 420, 34),
        nod: spring(0, 300, 25),
        tail: spring(0, 90, 7),
        legs: spring(1, 160, 22),
        side: spring(0, 40, 11),
        eye: spring(1, 500, 40),
        lean: spring(0, 60, 9),
        pivot: spring(FEET, 120, 20),
        foot: spring(0, 200, 24),
        pupil: spring(1, 260, 26),
        fluff: spring(0, 45, 11),
        jaw: spring(0, 400, 30),
      },
    };
  });
  let now = 0;
  let still = 0; // how long the pointer has rested
  let last = null;
  let speed = 0; // of the pointer, in bird lengths a second
  let scroll = 0;
  let gloom = -99; // when the light last changed
  let pressed = -99;
  let back = familiar > 0.15 ? 0 : -99; // when the visitor returned
  let snores = rand(2, 5); // seconds until the next one, from a single bird at a time
  let snorer = null;
  const knock = {}; // when each row of seats was last shaken
  let tap = null;

  /** Moves everything on by `dt` seconds. `pointer` is a point in the layer, or null. */
  function step({ t, dt, pointer }) {
    now = t;
    const hour = hourNow();
    const dusk = hour >= 17.5 || hour < 5.5; // they sit closer together
    const size = options.size();
    const u = size / 40;
    const eye = pointer;
    const area = options.sky();
    const sky = {
      left: area.left / size,
      right: area.right / size,
      top: area.top / size,
      low: area.bottom / size,
      deep: clamp((area.right - area.left) / size / 8, 2.2, 4),
    };

    const seats = options.seats().map((s) => ({ taste: 0, ...s, y: s.y - FEET * u }));
    const find = (key) => seats.find((s) => s.key === key);
    const rowOf = (key) => find(key)?.row ?? 'all';

    speed +=
      ((eye && last ? Math.hypot(eye.x - last.x, eye.y - last.y) / size / Math.max(dt, 0.008) : 0) - speed) *
      Math.min(1, dt * 12);
    still = eye && last && Math.hypot(eye.x - last.x, eye.y - last.y) < 2 ? still + dt : 0;
    last = eye;
    scroll = Math.max(0, scroll - dt * 1.5);
    if (tap) {
      // a tap startles the whole row
      const at = tap;
      const hit = flock
        .filter((b) => b.mode === 'sit')
        .sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0];
      if (hit && Math.hypot(hit.x - at.x, hit.y - at.y) < size * 4) knock[rowOf(hit.seat)] = t;
      pressed = t;
      tap = null;
    }

    const free = (s, b) =>
      flock.every((n) => {
        if (n === b || n.mode === 'fly' || n.mode === 'new') return true;
        const taken = find(n.seat);
        return !taken || Math.hypot(taken.x - s.x, taken.y - s.y) > size * 0.62;
      });
    const safe = (s, room = 4) => !eye || Math.hypot(s.x - eye.x, s.y - eye.y) > size * (room - trust * 1.6);
    const mateOf = (b) => flock[b.mate];
    /** The best free seat for this bird. `to`: a place it wants to be near. */
    const choose = (b, reach = Infinity, to) => {
      let best = null;
      let score = -Infinity;
      const mate = mateOf(b);
      const nest = mate && find(mate.seat);
      for (const s of seats) {
        const far = Math.hypot(s.x - b.x, s.y - b.y) / size;
        if (s.key === b.seat || far > reach || !safe(s) || !free(s, b)) continue;
        const company = flock.filter((n) => n !== b && n.mode === 'sit' && Math.hypot(n.x - s.x, n.y - s.y) < size * 2.2).length;
        let v = -far * 0.22 - s.taste + Math.min(company, 2) * (dusk ? 2.4 : 0.7) + Math.random() * 3;
        if (nest && Math.hypot(nest.x - s.x, nest.y - s.y) < size * 1.7) v += 2.2;
        if (t < b.bad.until) v -= 5 * clamp(1.6 - Math.hypot(s.x - b.bad.x, s.y - b.bad.y) / (size * 5), 0, 1);
        if (to) v -= (Math.hypot(s.x - to.x, s.y - to.y) / size) * 0.9;
        if (v > score) {
          score = v;
          best = s;
        }
      }
      return best;
    };
    const go = (b, to, scared = false, air = rand(1.4, 3.6)) => {
      if (to && !scared && Math.hypot(to.x - b.x, to.y - b.y) < size * 1.9) {
        b.from = { x: b.x, y: b.y, k: 0, time: 0.2 + Math.hypot(to.x - b.x, to.y - b.y) / (size * 14) };
        b.dir = Math.sign(to.x - b.x) || b.dir;
        b.mode = 'hop';
      } else {
        b.mode = 'crouch';
        b.timer = scared ? 0.05 : 0.15;
        b.air = air;
      }
      b.off = t;
      b.prey = -1;
      b.seat = to?.key ?? '';
    };
    const bolt = (b) => {
      begin(b.mind, 'flee');
      b.fled = t;
      b.mind.fear = 0;
      if (eye && Math.hypot(b.x - eye.x, b.y - eye.y) < size * 8) {
        trust = Math.max(0, trust - 0.12);
        b.bad = { x: eye.x, y: eye.y, until: t + 25 };
      }
      go(b, null, true);
    };
    const settle = (b, s) => {
      b.mode = 'sit';
      b.seat = s.key;
      b.dx = b.x - s.x;
      b.dy = b.y - s.y;
      if (b.wing) {
        // touchdown: knees bend, the body rocks forward, the tail dips
        const thud = clamp(Math.hypot(b.vx, b.vy) / size / 3, 0.3, 1.2);
        b.s.legs(-2.2 * thud, 0.03);
        b.s.pitch(-60 * thud, 0.03);
        b.s.tail(-190 * thud, 0.02);
        b.s.lean(b.dir * 90 * thud, 0.02);
        b.wing = null;
      }
      b.prey = -1;
      begin(b.mind, 'stay');
      b.mind.left = 0.3;
      b.glance = t + 0.25;
      b.look = 1;
      b.nod = 0;
    };
    const beside = (b) => {
      const mate = mateOf(b);
      return mate?.mode === 'sit' && Math.abs(mate.x - b.x) < size * 1.7 && Math.abs(mate.y - b.y) < size * 0.6 ? mate : null;
    };

    /** What it knows right now, in the mind's own units: bird lengths and seconds. */
    const notice = (b, gap) => {
      const f = b.facts;
      const mate = mateOf(b);
      Object.assign(f, {
        hour: (hour + b.bed + 24) % 24,
        visitor: !!eye,
        gap: gap / size,
        closing: b.closing,
        speed,
        still: eye ? still : 0,
        pressed: t - pressed,
        trust,
        familiar,
        scroll,
        shake: t - (knock[rowOf(b.seat)] ?? -99),
        gloom: t - gloom,
        back: t - back,
        alarm: 0,
        company: 0,
        airborne: 0,
        sleepers: 0,
        called: 99,
        invited: 99,
        yawned: 99,
        chased: t - b.chased,
      });
      for (const n of flock) {
        if (n === b) continue;
        const d = Math.hypot(n.x - b.x, n.y - b.y) / size;
        const since = t - n.fled - d / 24; // alarm spreads at 24 bird lengths a second
        if (since > 0 && since < 1) f.alarm += Math.exp(-d / 8);
        if (n.mode === 'sit' && d < 2.2) f.company++;
        if (n.mode === 'fly' || n.mode === 'land') f.airborne += 1 / 6;
        if (n.mind.doing === 'sleep') f.sleepers += 1 / 6;
        f.called = Math.min(f.called, t - n.called);
        if (d < 7) {
          f.invited = Math.min(f.invited, t - n.bobbed);
          f.yawned = Math.min(f.yawned, t - n.yawned);
        }
      }
      if (mate)
        Object.assign(f, {
          hasMate: true,
          mateGap: Math.hypot(mate.x - b.x, mate.y - b.y) / size,
          mateSitting: mate.mode === 'sit',
          mateLeft: t - mate.off,
          mateAsleep: mate.mind.doing === 'sleep',
          groomed: beside(b)?.mind.doing === 'groom',
        });
      return f;
    };

    /** The body carries out what the mind wants, if the place allows it. */
    const carryOut = (b, wish) => {
      let what = wish;
      let to = null;
      const mate = mateOf(b);
      if (what === 'flee') return bolt(b);
      if ((what === 'groom' || what === 'feed') && !beside(b)) what = 'stay';
      if (what === 'hop') to = choose(b, 1.9) ?? choose(b, 5);
      if (what === 'join' && mate) to = choose(b, Infinity, mate);
      if (what === 'approach' && eye) {
        to = choose(b, Infinity, eye);
        if (to && Math.hypot(to.x - eye.x, to.y - eye.y) > Math.hypot(b.x - eye.x, b.y - eye.y) - size * 0.8) to = null;
      }
      if (['hop', 'join', 'approach'].includes(what) && !to) what = 'stay';
      begin(b.mind, what);
      b.length = Math.max(b.mind.left, 0.1);
      b.take = (b.take + rand(0.2, 0.8)) % 1; // never the same version twice running
      b.way =
        what === 'shuffle' && mate && Math.abs(mate.x - b.x) < size * 4 && Math.abs(mate.x - b.x) > size
          ? Math.sign(mate.x - b.x)
          : chance(0.5)
            ? 1
            : -1;
      if (what === 'call') b.called = t;
      if (what === 'bob') b.bobbed = t;
      if (what === 'yawn') b.yawned = t;
      if ((what === 'groom' || what === 'feed') && mate) {
        b.dir = Math.sign(mate.x - b.x) || 1;
        if (what === 'feed') mate.dir = -b.dir;
      }
      if (what === 'outing') go(b, null, false, rand(1.4, 3.6));
      else if (what === 'chase') {
        const n = flock
          .filter((q) => q !== b && q.mode === 'sit' && q.mind.doing !== 'sleep')
          .sort((q, r) => Math.hypot(q.x - b.x, q.y - b.y) - Math.hypot(r.x - b.x, r.y - b.y))[0];
        go(b, null, false, rand(2.2, 4));
        if (n) {
          n.chased = t;
          if (chance(0.55 + n.mind.traits[2] * 0.35)) {
            go(n, null, true, rand(2.4, 4));
            b.prey = n.i;
          } // most of them join in
        }
      } else if (to) go(b, to);
    };

    const sleeping = flock.filter((b) => b.mode === 'sit' && b.mind.doing === 'sleep');
    if (snorer && (snorer.left -= dt) < 0) snorer = null;
    if (snorer && !sleeping.includes(snorer.b)) {
      snorer.stop();
      snorer = null;
    } // woken
    if (sleeping.length && (snores -= dt) < 0) {
      snores = rand(14, 28);
      const b = sleeping[Math.floor(Math.random() * sleeping.length)];
      snorer = { b, stop: snore(b.svg, b.dir), left: 5 };
    }
    const air = flock.filter((b) => b.mode === 'fly' || b.mode === 'land');
    for (const b of flock) {
      if (b.mode === 'new') {
        // start spread over the seats, in order
        const open = seats.filter((q) => free(q, b));
        const s = open[Math.floor(((b.i + 0.5) / flock.length) * open.length)];
        if (!s) continue;
        b.x = s.x;
        b.y = s.y;
        settle(b, s);
      }
      b.since += dt;
      const gap = eye ? Math.hypot(eye.x - b.x, eye.y - b.y) : 999;
      const rush = eye && b.was < 900 && dt ? Math.max(0, (b.was - gap) / size / Math.max(dt, 0.008)) : 0;
      b.closing += (rush - b.closing) * Math.min(1, dt * 22);
      live(b.mind, notice(b, gap), dt, b.mode === 'sit' ? 'sit' : b.mode === 'hop' ? 'hop' : 'fly');
      b.was = gap;
      const pose = { pitch: 58, open: 0, flap: 0.3, lag: 0, nod: 0, look: 1, tail: 0, legs: 1 };
      const act = { pose, far: null, bob: 0, lean: 0, fluff: 0, jaw: 0, lid: 1, pupil: 1, foot: 0, side: 0 };
      const [tall, puffed, tempo] = b.mind.style;
      b.clock += dt * (1 + tempo * 0.28);
      let flare = 0;
      let shut = 0; // wings half folded on the way up

      if (b.mode === 'sit') {
        const s = find(b.seat);
        if (!s)
          bolt(b); // the letter went away
        else {
          const g = gap / size;
          if (g < 9 && eye && b.closing < 3 && b.mind.fear < 0.3) trust = Math.min(1, trust + (dt * 0.03) / 4);
          if (g < 0.6)
            bolt(b); // touched
          else if (t > b.thinks) {
            b.thinks = t + 0.1;
            const wish = think(
              b.mind,
              b.facts,
              brain,
              Math.random,
              onThought && ((senses, output) => onThought(b.i, senses, output)),
            );
            if (wish) carryOut(b, wish);
          }

          // keep the landing spot and ease onto the seat; edge away from trouble
          b.dx *= Math.exp(-dt * 11);
          b.dy *= Math.exp(-dt * 13);
          if (b.mode === 'sit') {
            const shy = eye && b.mind.fear > 0.12 ? Math.sign(b.x - eye.x) * Math.min(b.mind.fear, 0.5) * 0.5 : 0;
            b.x = s.x + b.dx + b.s.side((shy + b.aside) * size, dt);
            b.y = s.y + b.dy;
          }

          const doing = b.mind.doing;
          const asleep = doing === 'sleep';
          const near = beside(b);
          // ---- where it looks: the mind says at what, this finds it
          const gaze = b.mind.gaze;
          const friend = flock.find((n) => n !== b && n.mind.doing === 'call') ?? air.find((n) => n !== b);
          const at = gaze === 1 ? eye : gaze === 2 ? (mateOf(b) ?? null) : gaze === 3 ? (friend ?? null) : null;
          if (at) {
            b.look = Math.sign(at.x - b.x) * b.dir || 1;
            b.nod = clamp((Math.atan2(b.y - at.y, Math.abs(at.x - b.x) + size) * 180) / Math.PI, -34, 34);
            if (b.look < 0 && !asleep && doing !== 'groom' && doing !== 'feed' && chance(dt * 1.1)) b.dir *= -1; // turns to face it
          } else if (t > b.glance) {
            b.glance = t + rand(0.35, 2.4) * (1 - tempo * 0.45);
            b.look = chance(0.3) ? -1 : 1;
            b.nod = gaze === 4 ? -30 : rand(-14, 16);
            if (chance(0.07) && doing === 'stay') b.dir *= -1;
          }
          pose.look = doing === 'groom' || doing === 'feed' ? 1 : b.look;
          pose.nod = b.nod;
          acts[doing]?.(act, {
            i: b.i,
            k: clamp(1 - b.mind.left / b.length, 0, 1),
            t: b.clock,
            take: b.take,
            excite: b.mind.excite,
            way: b.way,
          });
          if (near && doing === 'stay' && near.mind.doing === 'groom') {
            pose.nod = -20;
            pose.look = 1;
            act.fluff = 0.6;
            act.lid = 0.3;
          } // being groomed
          if (near && doing === 'stay' && near.mind.doing === 'feed') {
            pose.nod = 14;
            pose.look = 1;
            act.jaw = 15;
            pose.open = 0.12;
            pose.flap = Math.sin(t * 40) * 0.3;
          } // begs, wings trembling

          // mates sidle up to each other, half the way each, until beak meets feathers
          const close = near && [doing, near.mind.doing].some((d) => d === 'groom' || d === 'feed');
          if (close) {
            const seat = find(near.seat);
            const apart = seat ? (seat.x - s.x) / size : 0;
            act.side =
              Math.sign(apart) *
              clamp((Math.abs(apart) - (doing === 'feed' || near.mind.doing === 'feed' ? 0.62 : 0.52)) / 2, 0, 0.45);
          }

          // ---- how it holds itself: tall or low, sleek or puffed up
          if (!asleep && doing !== 'hang') {
            pose.pitch += tall * 8;
            pose.legs = clamp(pose.legs + Math.min(0, tall) * 0.3, 0.5, 1.1);
            act.bob += Math.max(0, -tall) * 1.4;
          }
          act.fluff = clamp(act.fluff + puffed * 0.5, 0, 1);
          act.pupil *= 1 - b.mind.excite * 0.25 * (0.5 + 0.5 * Math.sin(t * 11));

          const breath = asleep ? 1.3 : 2.6;
          pose.pitch += Math.sin(t * breath + b.i * 2) * (asleep ? 1.8 : 1.1);
          pose.tail += asleep ? 0 : noise(t * 0.9, b.i + 20) * 5;
          b.aside = act.side;
          if (t > b.blink) {
            act.lid = 0.12;
            if (t > b.blink + 0.09) b.blink = t + rand(1.5, 6);
          }
        }
      }
      if (b.mode === 'hop') {
        const s = find(b.seat);
        const h = b.from;
        h.k = Math.min(1, h.k + dt / h.time);
        if (!s) bolt(b);
        else {
          // a push, a small arc, a wing-flick at the top
          const k = h.k * h.k * (3 - 2 * h.k);
          const high = size * 0.3 + Math.max(0, h.y - s.y) * 0.25;
          b.x = h.x + (s.x - h.x) * k;
          b.y = h.y + (s.y - h.y) * k - 4 * h.k * (1 - h.k) * high;
          pose.pitch = 40 + h.k * 16;
          pose.open = 0.45 * Math.sin(h.k * Math.PI);
          pose.flap = Math.sin(h.k * Math.PI * 2) * 0.7;
          pose.legs = 0.55 + Math.abs(h.k - 0.5) * 0.9;
          if (h.k === 1) {
            settle(b, s);
            b.s.tail(-90, 0.02);
          }
        }
      } else if (b.mode === 'crouch') {
        b.timer -= dt;
        pose.pitch = 30;
        pose.open = 0.25;
        act.bob = 2.5;
        if (b.timer <= 0) {
          const s = find(b.seat);
          const away = s ? Math.sign(s.x - b.x) : eye && gap < size * 8 ? Math.sign(b.x - eye.x) : chance(0.5) ? -1 : 1;
          const near = s ? clamp(Math.hypot(s.x - b.x, s.y - b.y) / (size * 6), 0.5, 1) : 1;
          b.wing = launch({ x: b.x / size, y: b.y / size, z: 0 }, away || 1, t - b.fled < 0.5 ? 1.35 : near);
          b.mode = s ? 'land' : 'fly';
          b.aim = null;
          b.timer = b.air;
          b.since = 0;
        }
      } else if (b.mode === 'fly' || b.mode === 'land') {
        const f = (b.wing ??= launch({ x: b.x / size, y: b.y / size, z: 0 }, b.dir, 0.4));
        const s = b.mode === 'land' ? find(b.seat) : null;
        if (b.mode === 'land' && (!s || !safe(s, 3.2) || !free(s, b))) {
          b.mode = 'fly'; // the seat is no longer free: go round again
          b.seat = '';
          b.timer = rand(0.5, 1.3);
          b.aim = null;
        }
        let wish;
        if (b.mode === 'land' && s) {
          const a = approach(f, { x: s.x / size, y: s.y / size });
          wish = a.wish;
          if (a.left < 0.28 || b.since > 9) {
            settle(b, s);
          }
        } else {
          b.timer -= dt;
          f.flare = 0;
          const others = air.filter((n) => n !== b && n.wing).map((n) => ({ ...n.wing, weight: n.i === b.mate ? 2 : 1 }));
          const prey = b.prey >= 0 ? flock[b.prey].wing : null;
          const hunted = air.some((n) => n.prey === b.i);
          // follow whoever left first, a little to one side; one being chased dodges
          const lead = hunted
            ? undefined
            : air
                .filter((n) => n !== b && n.mode === 'fly' && n.aim && n.since > b.since + 0.2)
                .sort((n, m) => Number(m.i === b.mate) - Number(n.i === b.mate) || m.since - n.since)[0];
          if (!b.aim || t > b.turn || Math.hypot(b.aim.x - f.x, b.aim.y - f.y, b.aim.z - f.z) < 2.5) {
            b.aim = somewhere(f, sky);
            b.turn = t + (hunted ? rand(0.5, 0.9) : 3);
          }
          const aim = prey
            ? { x: prey.x - prey.vx * 0.1, y: prey.y - prey.vy * 0.1, z: prey.z }
            : lead?.aim
              ? { x: lead.aim.x + noise(b.i, 3) * 2, y: lead.aim.y + noise(b.i, 5) * 1.4, z: lead.aim.z + noise(b.i, 9) * 1.5 }
              : b.aim;
          wish = cruise(
            f,
            aim,
            prey || hunted ? [] : others,
            eye && { x: eye.x / size, y: eye.y / size },
            sky,
            prey ? 1.3 : hunted || t - b.fled < 0.9 ? 1.22 : 1,
          );
          if (b.timer <= 0) {
            const to = choose(b);
            if (to) {
              b.seat = to.key;
              b.mode = 'land';
              b.since = 0;
              f.age = 0;
            } else b.timer = 0.5;
          }
        }
        if (b.mode !== 'sit') {
          // it may just have landed
          fly(f, wish, dt);
          [b.x, b.y, b.vx, b.vy] = [f.x * size, f.y * size, f.vx * size, f.vy * size];
          flare = f.flare;
          const speed = Math.hypot(f.vx, f.vy, f.vz) || 1;
          const flat = Math.hypot(f.vx, f.vz);
          // where it points: along its flight, nose higher the slower it goes, nearly upright to brake
          const slow = clamp(1 - speed / 7, 0, 1);
          pose.pitch = clamp(((Math.atan2(-f.vy, flat + 1.5) * 180) / Math.PI) * 0.8 + 3 + slow * 20 + flare * 34, -38, 66);
          // down hard, up quicker with the wing half closed
          const gliding = f.glide > 0;
          const ph = f.beat;
          const rise = Math.max(0, -Math.cos(ph)); // the wing goes up
          shut = rise * 0.34 * Math.min(f.power * 1.4, 1);
          pose.open = 1;
          const swing = clamp(0.5 * Math.min(1, f.power * 6) + f.power * 0.75, 0, 1.2);
          pose.flap = 0.24 - Math.sin(ph) * swing + (gliding ? 0.08 + noise(t * 3, b.i) * 0.06 : 0);
          pose.lag = -Math.cos(ph) * swing * (rise ? 0.95 : 0.6);
          pose.tail = -flare * 30 + clamp(-f.vy, -4, 4) * 1.6;
          pose.legs = clamp((flare - 0.25) * 1.5, 0, 1) * 1.08;
          act.bob = -Math.cos(ph + 0.5) * f.power * 1.1;
          if (Math.abs(f.vx) > 0.8) b.dir = Math.sign(f.vx);
        }
      }

      // ---- the pose, eased, onto the drawing
      const s = b.s;
      const flying = b.mode === 'fly' || b.mode === 'land';
      const w = flying ? b.wing : null;
      const heading = w ? w.vx / Math.max(0.5, Math.hypot(w.vx, w.vz)) : b.dir;
      const face = clamp(s.face(heading, dt), -1, 1);
      const yaw = w ? Math.sign(w.vz) * Math.sqrt(1 - face * face) : 0;
      const roll = s.roll(w?.roll ?? 0, dt);
      const deep = s.depth(w?.z ?? 0, dt);
      const least = flying ? 0.42 : 0.28; // never narrower than a bird seen from the front
      const wide = Math.abs(face) < least ? least * (Math.sign(face) || 1) : face;
      const spread = clamp(s.open(pose.open, dt), 0, 1) * (1 - shut);
      const r = rig({
        pitch: s.pitch(pose.pitch, dt),
        open: spread,
        openFar: clamp(s.far(act.far ?? pose.open, dt), 0, 1) * (1 - shut),
        flap: pose.flap,
        lag: pose.lag,
        nod: s.nod(flying ? 0 : pose.nod, dt),
        look: clamp(s.look(flying ? 1 : pose.look, dt), -1, 1),
        tail: clamp(s.tail(pose.tail, dt), -40, 40),
        legs: clamp(s.legs(pose.legs, dt), 0, 1),
        fluff: clamp(s.fluff(flying ? 0 : act.fluff, dt), 0, 1),
        jaw: clamp(s.jaw(act.jaw, dt), 0, 30),
        foot: clamp(s.foot(act.foot, dt), 0, 1),
        itch: act.foot > 0.5 ? Math.sin(b.clock * 34) * 1.3 : 0,
        ...(w && { yaw, roll, wide: Math.abs(wide) }),
        hold: flying ? act.bob * 0.75 : 0, // the body heaves, the head stays level
      });
      // the same angle, the short way round: after a somersault it doesn't unwind
      const tilt = act.lean * (flying ? 1 : b.dir);
      b.tilt = tilt + 360 * Math.round((b.tilt - tilt) / 360);
      const pivot = s.pivot(flying ? 0 : FEET, dt).toFixed(1);
      b.parts.all.setAttribute(
        'transform',
        `translate(0 ${act.bob.toFixed(2)}) rotate(${s.lean(b.tilt, dt).toFixed(1)} 0 ${pivot}) scale(${wide.toFixed(3)} 1)`,
      );
      for (const k of ['legs', 'body', 'tail', 'head', 'jaw']) b.parts[k].setAttribute('transform', r[k]);
      const pupil = clamp(s.pupil(act.pupil, dt), 0.5, 1.3);
      b.parts.eye.setAttribute('ry', (1.35 * pupil * clamp(s.eye(act.lid, dt), 0.12, 1)).toFixed(2));
      b.parts.eye.setAttribute('rx', (1.35 * pupil).toFixed(2));
      b.parts.foot.setAttribute('d', r.foot);
      b.parts.near.setAttribute('d', r.near);
      b.parts.far.setAttribute('d', r.far);
      b.svg.style.width = b.svg.style.height = `${size}px`;
      b.svg.style.transform = `translate(${(b.x - size / 2).toFixed(2)}px, ${(b.y - size / 2).toFixed(2)}px) scale(${(1 + deep * 0.055).toFixed(3)})`;
      b.svg.style.zIndex = flying && deep < -0.5 ? '-1' : flying || b.mind.doing === 'hang' ? '2' : ''; // behind or in front of the letters
      b.svg.dataset.mode = b.mode;
      b.svg.dataset.doing = b.mode === 'sit' ? b.mind.doing : '';
    }
  }

  return {
    step,
    /** For display: name, traits, needs and current action of each bird. */
    get birds() {
      return flock.map((b) => ({
        name: CAST[b.i].name,
        mode: b.mode,
        doing: b.mode === 'sit' ? b.mind.doing : b.mode,
        mind: b.mind,
        svg: b.svg,
      }));
    },
    get trust() {
      return trust;
    },
    /** The visitor pressed at this point of the layer. */
    press(at) {
      tap = at;
    },
    /** The visitor came back to the page. */
    greet() {
      back = now;
    },
    /** The light changed. */
    dim() {
      gloom = now;
    },
    /** The page scrolled. */
    scroll() {
      scroll = 1;
    },
    remove() {
      flock.forEach((b) => b.svg.remove());
    },
  };
}
