/* The animation of each action. `k` runs from 0 to 1 through the action, `t` is
 * the bird's own clock, `take` (0..1) picks a version, `way` is 1 or -1. The
 * values are targets: springs in flock.js smooth them.
 *
 * An act sets: pose (see rig.js), far (the far wing, if different), bob, lean
 * (whole body, degrees around the feet, 180 is upside down), fluff, jaw, lid,
 * pupil, foot (near foot to the head, 0..1) and side (steps, in bird lengths). */

import { clamp, noise } from './motion.js';

/** 0 at both ends, 1 in between, so nothing starts or stops abruptly. */
const hold = (k, edge = 0.2) => {
  const v = clamp(Math.min(k, 1 - k) / edge, 0, 1);
  return v * v * (3 - 2 * v);
};
const beats = (t, i) => clamp(noise(t * 1.3, i) + 0.7, 0, 1); // work, pause, work

export const acts = {
  preen(a, { i, t, k, take }) {
    const h = hold(k, 0.15);
    if (take < 0.45) {
      a.pose.look = -1;
      a.pose.nod = -52 + Math.sin(t * 17 + i) * 9 * beats(t, i);
      a.pose.open = 0.08;
    } // the back
    else if (take < 0.75) {
      a.pose.nod = -62 * h + Math.sin(t * 15) * 8 * beats(t, i);
      a.pose.pitch = 66;
    } // the breast
    else {
      a.pose.look = -1;
      a.pose.nod = -34 + Math.sin(t * 6) * 16;
      a.pose.open = 0.32 * h;
      a.pose.flap = -0.35;
      a.far = 0;
    } // draws a wing feather through the beak
    a.fluff = 0.5;
    a.lid = 0.7;
  },
  groom(a, { i, t }) {
    a.pose.nod = 6 + Math.sin(t * 13 + i) * 8 * beats(t, i);
    a.pose.pitch = 50;
    a.fluff = 0.3;
    a.jaw = Math.max(0, Math.sin(t * 13)) * 7;
  },
  feed(a, { t, k }) {
    // pumps its head, then beak to beak
    const give = k > 0.35;
    a.pose.nod = give ? 4 + Math.sin(t * 19) * 7 : 20 * Math.sin(k * 45);
    a.pose.pitch = give ? 44 : 60;
    a.lean = give ? 7 : 0;
    a.jaw = give ? 13 : 0;
  },
  call(a, { t, k, excite }) {
    const chirp = Math.max(0, Math.sin(t * 15)) * hold(k, 0.08);
    a.jaw = chirp * 28;
    a.pose.pitch = 64;
    a.pose.nod = 16 + chirp * 8;
    a.pose.tail = chirp * 9;
    a.pose.open = chirp * 0.12 * (0.4 + excite);
    a.bob = -chirp * 0.6;
    a.pupil = 1 - chirp * 0.35;
  },
  bob(a, { t, k }) {
    // down, up, and a sway
    const h = hold(k);
    const beat = Math.sin(t * 9.5);
    a.pose.pitch = 58 - beat * 13 * h;
    a.pose.nod = beat * 24 * h;
    a.pose.legs = 1 - Math.max(0, beat) * 0.34 * h;
    a.bob = Math.max(0, beat) * 2.1 * h;
    a.lean = Math.sin(t * 4.75) * 9 * h;
    a.pose.tail = -beat * 10 * h;
    a.pupil = 0.72 + beat * 0.28;
    a.fluff = 0.15;
  },
  stretch(a, { k, take }) {
    const h = Math.sin(k * Math.PI);
    if (take < 0.6) {
      a.pose.pitch = 58 - 32 * h;
      a.pose.open = 0.88 * h;
      a.pose.flap = -0.75;
      a.pose.tail = -18 * h;
      a.far = 0;
      a.pose.legs = 1 + 0.1 * h;
    } // one wing down and back
    else {
      a.pose.pitch = 58 - 38 * h;
      a.pose.open = 0.55 * h;
      a.pose.flap = 1.25;
      a.pose.lag = -0.25;
      a.pose.nod = -8 * h;
      a.pose.tail = 12 * h;
    } // both shoulders up
    a.lid = 1 - 0.55 * h;
  },
  hang(a, { t, k, way, excite, take, i }) {
    // upside down under its perch, six ways
    const h = hold(k, 0.13);
    const kind = Math.floor(take * 6);
    const moving = h > 0.02 && h < 0.97; // wings out for balance on the way down and up
    a.lean = way * 178 * h;
    a.pose.pitch = 58 + 14 * h;
    a.pose.open = moving ? 0.7 * Math.min(1, h * 3) : 0.1 * h;
    a.pose.flap = moving ? Math.sin(t * 26) * 0.8 : 0.3;
    a.pupil = 0.8;
    if (kind === 0) {
      // a swing that dies away
      const swing = Math.sin(t * 3.6) * 30 * (1 - k) * h;
      a.lean += way * swing;
      a.pose.tail = -swing * 0.5;
      a.pose.nod = swing * 0.6;
    } else if (kind === 1) {
      // by one foot
      a.lean -= way * 16 * h;
      a.foot = 0.55 * h;
      a.pose.nod = noise(t * 0.8, i) * 30 * h;
      a.pose.tail = noise(t * 0.6, i + 4) * 14;
    } else if (kind === 2) {
      // wings spread
      const show = clamp((h - 0.9) * 10, 0, 1);
      a.pose.open = Math.max(a.pose.open, show * 0.95);
      if (show) a.pose.flap = 0.75 + Math.sin(t * 4.5) * 0.4;
      a.pose.pitch -= 42 * show; // so that they are seen from the side
      a.pose.nod = Math.sin(t * 8) * 9 * show;
      a.pupil = 0.65 + Math.sin(t * 9) * 0.2;
    } else if (kind === 3) {
      // still, looking around
      a.pose.look = Math.sin(t * 0.9 + i) > 0 ? 1 : -1;
      a.pose.nod = Math.round(noise(t * 0.9, i + 2) * 2) * 15 * h;
      a.pupil = 1.2;
      a.fluff = 0.2;
    } else if (kind === 4) {
      // a full turn, with a pause at the bottom
      const g = clamp((k - 0.1) / 0.75, 0, 1);
      const turn =
        g < 0.3
          ? 0.5 * Math.sin(((g / 0.3) * Math.PI) / 2)
          : g < 0.62
            ? 0.5
            : 1 - 0.5 * Math.cos((((g - 0.62) / 0.38) * Math.PI) / 2);
      a.lean = way * 360 * turn;
      a.pose.open = 0.85 * Math.sin(g * Math.PI) * (g > 0.34 && g < 0.6 ? 0.25 : 1);
      a.pose.flap = Math.sin(t * 25) * 0.9;
    } else {
      // halfway first, then all the way
      const drop = clamp((k - 0.5) / 0.12, 0, 1);
      a.lean = way * (88 + 90 * drop * drop * (3 - 2 * drop)) * h;
      a.pose.open = drop < 1 ? 0.35 * h + 0.1 * Math.sin(t * 20) * h : 0.12;
      a.pose.nod = drop < 1 ? 22 * Math.sin(t * 2.4) * h : noise(t, i) * 20 * h;
      a.pose.tail = -12 * h * (1 - drop);
    }
    if (excite > 0.6) a.pose.tail += Math.sin(t * 9) * 6;
  },
  flap(a, { t, k }) {
    // beats its wings without letting go
    const h = hold(k, 0.18);
    a.pose.pitch = 58 - 26 * h;
    a.pose.open = h;
    a.pose.flap = 0.5 + Math.sin(t * 27) * 1.05 * h;
    a.pose.lag = Math.cos(t * 27) * 0.7 * h;
    a.pose.tail = -14 * h;
    a.bob = -h * 1.6 + Math.sin(t * 27) * 0.7 * h;
  },
  scratch(a, { t, k }) {
    const h = hold(k, 0.2);
    a.foot = h;
    a.pose.nod = -38 * h + Math.sin(t * 34) * 5 * h;
    a.pose.pitch = 58 - 8 * h;
    a.lean = -6 * h;
    a.pose.open = 0.1 * h;
    a.fluff = 0.45;
    a.lid = 1 - 0.75 * h;
  },
  peek(a, { t, k, i }) {
    // leans out, cocks its head one way, then the other
    const h = hold(k, 0.15);
    const side = Math.sin(t * 2.6 + i) > 0 ? 1 : -1;
    a.pose.pitch = 58 - 24 * h;
    a.pose.nod += side * 26 * h;
    a.lean = 7 * h;
    a.pupil = 1.2;
  },
  yawn(a, { k }) {
    const h = Math.sin(clamp(k * 1.15, 0, 1) * Math.PI) ** 1.5;
    a.jaw = 30 * h;
    a.pose.nod = 26 * h;
    a.pose.pitch = 58 + 7 * h;
    a.lid = 1 - 0.88 * h;
    a.fluff = 0.25 + 0.3 * h;
    if (k > 0.85) a.pose.nod = Math.sin(k * 90) * 10; // a small shake at the end
  },
  shuffle(a, { t, k, way }) {
    // steps along the letter, rocking
    a.side = way * 0.26 * Math.sin(k * Math.PI);
    a.lean = Math.sin(t * 15) * 6 * hold(k);
    a.bob = -Math.abs(Math.sin(t * 15)) * 1.1;
    a.pose.pitch = 52;
    a.pose.nod = 6;
  },
  watch(a, { t, i }) {
    // tall and still, with quick small turns of the head
    a.pose.pitch = 71;
    a.pose.nod += Math.round(noise(t * 1.4, i + 5) * 1.6) * 9;
    a.pupil = 1.15;
  },
  sleep(a, { t, i }) {
    // head turned back and sunk into the shoulders, one foot tucked away
    a.pose.look = -1;
    a.pose.nod = -24;
    a.pose.pitch = 50 + Math.sin(t * 1.3 + i) * 0.8;
    a.fluff = 0.75;
    a.lid = 0.14;
    a.pose.legs = 0.72;
    a.bob = 1.4;
  },
};
