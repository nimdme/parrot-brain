/* Noise, springs and small maths shared by the body and the drawing. */

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Smooth 1D noise in -1..1. Each seed gives an independent curve. */
export function noise(x, seed = 0) {
  const at = (i) => {
    const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return at(i) * (1 - u) + at(i + 1) * u;
}

/** A damped spring. Call it every frame with a target; it returns the value. */
export function spring(value = 0, stiffness = 90, damping = 13) {
  let v = 0;
  return (target, dt) => {
    v += ((target - value) * stiffness - v * damping) * dt;
    value += v * dt;
    return value;
  };
}
