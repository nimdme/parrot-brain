/* Flight physics. The pilot (`cruise`, `approach`) returns a wished-for
 * acceleration, and `fly` works out what the wings can deliver: lift grows with
 * the square of the speed, thrust and slow flight need wingbeats, and gravity and
 * drag always act. Banking, sinking in a glide and the surge of each beat follow
 * from that.
 *
 * Lengths are in bird lengths, times in seconds. x points right, y down and z
 * towards the viewer. A flyer has: position, velocity, beat (wingbeat phase), power
 * (0..1.2), roll (radians, positive when the near side is down), glide (seconds of
 * gliding left, negative while flapping), age, and flare (0 flying, 1 touching down). */

export const CRUISE = 8.2;
const G = 14;
const LIFT = 0.5; // most lift, per speed squared: 2.4 g at cruise, and a stall below about 5.3
const BEAT_LIFT = 27; // what hard flapping can add at any speed
const THRUST = 24;
const DRAG = 0.028;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const len = (x, y, z) => Math.hypot(x, y, z);

/** Takeoff: a jump from the legs, then the wings take over. */
export function launch(at, way, hard, rnd = Math.random) {
  return {
    ...at,
    vx: way * (2.6 + rnd() * 1.6) * hard,
    vy: -(4.4 + rnd() * 1.4) * hard,
    vz: (rnd() - 0.5) * 2.5,
    beat: 1.2,
    power: 1.1,
    roll: 0,
    glide: -1.1 - rnd(),
    age: 0,
    flare: 0,
  };
}

/** One step of the physics towards the wished-for acceleration. */
export function fly(f, wish, dt, rnd = Math.random) {
  const steps = Math.max(1, Math.ceil(dt * 125));
  const h = dt / steps;
  for (let n = 0; n < steps; n++) {
    const v = Math.max(0.6, len(f.vx, f.vy, f.vz));
    const [ux, uy, uz] = [f.vx / v, f.vy / v, f.vz / v];
    const drag = DRAG * v * v * (1 + f.flare * 5);
    // force needed from the wings: the wish, plus weight, plus drag
    const [rx, ry, rz] = [wish.x, wish.y - G, wish.z];
    const along = rx * ux + ry * uy + rz * uz + drag;
    let [px, py, pz] = [rx - (along - drag) * ux, ry - (along - drag) * uy, rz - (along - drag) * uz];
    const lift = len(px, py, pz) || 1e-6;
    const free = LIFT * v * v;

    // when little force is needed, it glides
    f.glide -= h;
    if (f.glide > 0 && (f.flare > 0 || v < CRUISE * 0.62 || lift > free * 1.05 || wish.y < -9)) f.glide = -0.5 - rnd() * 0.5;
    if (f.glide < -1.6 && !f.flare && v > CRUISE * 0.88 && wish.y > -4 && lift < free * 0.7) f.glide = 0.35 + rnd() * 0.6;
    else if (f.glide < 0 && f.glide > -0.02) f.glide = -0.03;
    const gliding = f.glide > 0;
    const need = gliding ? 0 : clamp(Math.max(0, along) / THRUST + Math.max(0, lift - free * 0.55) / BEAT_LIFT, 0.22, 1.2);
    f.power += (need - f.power) * (1 - Math.exp(-h * (need > f.power ? 16 : 9)));

    // most of the force comes on the downstroke
    f.beat += h * (24 + f.power * 17);
    const stroke = 1 + Math.cos(f.beat) * 0.85 * Math.min(1, f.power * 1.6);
    const most = free + BEAT_LIFT * f.power;
    const k = Math.min(1, most / lift) * (1 + (stroke - 1) * 0.42);
    const push = clamp(along, -(5 + f.flare * 26 + free * 0.25), THRUST * f.power * stroke);
    px *= k;
    py *= k;
    pz *= k;
    f.vx += (px + ux * (push - drag)) * h;
    f.vy += (py + uy * (push - drag) + G) * h;
    f.vz += (pz + uz * (push - drag)) * h;
    f.x += f.vx * h;
    f.y += f.vy * h;
    f.z += f.vz * h;
    f.age += h;

    // roll until the lift points where it is needed
    const flat = Math.hypot(f.vx, f.vz) || 1e-6;
    const side = (-f.vz * px + f.vx * pz) / flat; // to its right hand
    const bank = clamp(Math.atan2(side, Math.max(3, -py)), -1.25, 1.25) * (1 - f.flare);
    f.roll += (bank - f.roll) * (1 - Math.exp(-h * 9));
  }
}

const towards = (f, x, y, z, speed, gain, most) => {
  const d = len(x, y, z) || 1;
  const w = { x: ((x / d) * speed - f.vx) * gain, y: ((y / d) * speed - f.vy) * gain, z: ((z / d) * speed - f.vz) * gain };
  const a = len(w.x, w.y, w.z);
  if (a > most) {
    w.x *= most / a;
    w.y *= most / a;
    w.z *= most / a;
  }
  return w;
};

/** In the open air: to `aim`, with the others, clear of `fear`, inside the sky. */
export function cruise(f, aim, others, fear, sky, hurry = 1) {
  const v = len(f.vx, f.vy, f.vz) || 1;
  const d = len(aim.x - f.x, aim.y - f.y, aim.z - f.z) || 1;
  // the direction is a sum of influences
  let x = f.vx / v + ((aim.x - f.x) / d) * 1.1;
  let y = (f.vy / v) * 0.6 + ((aim.y - f.y) / d) * 1.1;
  let z = f.vz / v + ((aim.z - f.z) / d) * 1.1;
  for (const o of others) {
    const [ox, oy, oz] = [
      f.x + f.vx * 0.12 - o.x - o.vx * 0.12,
      f.y + f.vy * 0.12 - o.y - o.vy * 0.12,
      f.z + f.vz * 0.12 - o.z - o.vz * 0.12,
    ];
    const r = len(ox, oy, oz) || 0.1;
    if (r < 1.9) {
      const k = (((1.9 - r) / 1.9) * 3.2) / r;
      x += ox * k;
      y += oy * k;
      z += oz * k;
    } else if (r < 14) {
      const k = o.weight / r;
      x += (-ox / r) * 0.22 * k * 3 + (o.vx / CRUISE) * 0.3 * o.weight;
      y += (-oy / r) * 0.22 * k * 3 + (o.vy / CRUISE) * 0.2 * o.weight;
      z += (-oz / r) * 0.22 * k * 3 + (o.vz / CRUISE) * 0.3 * o.weight;
    }
  }
  if (fear) {
    const [ex, ey] = [f.x + f.vx * 0.25 - fear.x, f.y + f.vy * 0.25 - fear.y];
    const r = Math.hypot(ex, ey) || 0.1;
    if (r < 5) {
      const k = ((1 - r / 5) * 4) / r;
      x += ex * k;
      y += ey * k;
    }
  }
  // turn before reaching the edge
  const ahead = 0.55;
  const wall = (p, vel, lo, hi) => {
    const q = p + vel * ahead;
    return Math.max(0, lo - q) - Math.max(0, q - hi);
  };
  x += wall(f.x, f.vx, sky.left + 1.2, sky.right - 1.2) * 0.8;
  y += wall(f.y, f.vy, sky.top + 0.9, sky.low - 0.6) * 1.1;
  z += wall(f.z, f.vz, -sky.deep, sky.deep) * 0.8;
  return towards(f, x, y, z, CRUISE * hurry, 3.4, 30);
}

/** Down to a seat: fast at first, then low, then a swoop up that trades the speed
 *  for height, wings wide. Returns the wish and how far is left. */
export function approach(f, seat) {
  const [x, y, z] = [seat.x - f.x, seat.y - f.y, -f.z];
  const left = len(x, y, z);
  f.flare = clamp(1 - (left - 0.35) / 2.1, 0, 1);
  const late = Math.min(3, f.age * 0.5); // the longer it takes, the more it insists
  const under = Math.min(1.15, left * 0.26) * clamp((left - 0.7) / 1.4, 0, 1);
  const speed = clamp(Math.sqrt(2 * 7.5 * left) * 0.95, 0.9, CRUISE * 1.05);
  return { wish: towards(f, x, y + under, z * 1.4, speed, 3.6 + f.flare * 7 + late, 34 + f.flare * 14), left };
}

/** Somewhere to fly to: across the sky and back, now in front, now behind. */
export function somewhere(f, sky, rnd = Math.random) {
  const wide = sky.right - sky.left;
  const x = (f.x - sky.left) / wide;
  const to = x < 0.5 ? 0.55 + rnd() * 0.4 : 0.05 + rnd() * 0.4;
  return {
    x: sky.left + wide * to,
    y: sky.top + 1 + (sky.low - sky.top) * rnd() * 0.62,
    z: (f.z > 0 ? -1 : 1) * sky.deep * (0.35 + rnd() * 0.6),
  };
}
