/* The drawing: a pose in, SVG attributes out. Units are the 40x40 viewBox, with
 * the bird facing right and its feet at y = FEET.
 *
 * A pose has:
 *   pitch     nose up, degrees: about 58 sitting, about 5 flying
 *   open      wings: 0 folded, 1 spread. openFar: the far wing, if different
 *   flap,lag  wing angle at the shoulder and how far the hand trails it, radians
 *   nod,look  head tilt in degrees; facing 1 ahead to -1 back
 *   tail      degrees.  legs: 1 standing, 0 tucked in
 *   fluff,jaw feathers puffed up, 0..1; beak open, degrees
 *   hold      how far the head stays behind when the body moves
 *   yaw,roll  in the air: sine of the turn towards the viewer, and bank in radians
 *   wide      how much the drawing is narrowed for that turn
 *   foot,itch near foot from the perch (0) to the head (1), and its scratching */
export const FEET = 11;

export const SITTING = { pitch: 58, open: 0, flap: 0.3, lag: 0, nod: 0, look: 1, tail: 0, legs: 1 };

const f = (v) => Math.round(v * 10) / 10;
const mix = (a, b, t) => a + (b - a) * t;

/** A wing: arm and hand rise and fall, the hand a little late. It is a real span
 *  in depth (`out`), so a bird that turns or banks shows it. Folded, it is flat. */
function wing({ open, flap, lag, yaw = 0, roll = 0, wide = 1, pitch }, far) {
  const side = far ? -1 : 1;
  const arm = flap - roll * side; // banking lowers one wing and raises the other
  const hand = arm - lag;
  const up = 10 * Math.sin(arm);
  const tip = 14 * Math.sin(hand);
  const [armOut, tipOut] = [10 * Math.cos(arm), 14 * Math.cos(hand)];
  const reach = Math.cos(arm) * 5;
  // the span seen from the front, undoing the narrowing and the pitch around it
  const a = (pitch * Math.PI) / 180;
  // and from a little above, so a level wing is never just a line
  const across = (-yaw * side) / wide;
  const down = 0.3 * side * Math.sqrt(1 - yaw * yaw);
  const [sx, sy] = [across * Math.cos(a) - down * Math.sin(a), across * Math.sin(a) + down * Math.cos(a)];
  const p = (fx, fy, x, y, out = 0) => `${f(mix(fx, x + far * 2 + out * sx, open))} ${f(mix(fy, y - far + out * sy, open))}`;
  return (
    `M${p(7, -4, 7, -3)}Q${p(6, 4, 8 - reach * 0.3, -3 - up, armOut)} ${p(-15, 2.5, -4 - reach, -3 - up - tip, armOut + tipOut)}` +
    `Q${p(-9, -3, -6 - reach * 0.4, -2 - up * 0.7 - tip * 0.25, armOut * 0.7 + tipOut * 0.25)} ${p(-4, -5, -7, 0)}Z`
  );
}

export function rig(p) {
  const a = (-p.pitch * Math.PI) / 180;
  // where the neck ends up once the body has turned; the head hangs on it
  const x = 9 * Math.cos(a) + 3 * Math.sin(a);
  const y = 9 * Math.sin(a) - 3 * Math.cos(a);
  const look = Math.abs(p.look) < 0.25 ? 0.25 * (Math.sign(p.look) || 1) : p.look;
  // the toe of a lifted foot goes to the cheek; `nod` brings the head down to meet it
  const lift = p.foot ?? 0;
  const [toeX, toeY] = [mix(1.5, x + 1 + (p.itch ?? 0), lift), mix(11.4, y + 4.5 + (p.itch ?? 0), lift)];
  const puff = p.fluff ? ` scale(${(1 + p.fluff * 0.07).toFixed(3)} ${(1 + p.fluff * 0.24).toFixed(3)})` : '';
  return {
    body: `rotate(${f(-p.pitch)})${puff}`,
    tail: `rotate(${f(p.tail)} -9 0)`,
    near: wing(p, 0),
    far: wing({ ...p, open: p.openFar ?? p.open, flap: p.flap * 0.9 + 0.08 }, 1),
    jaw: `rotate(${f(p.jaw ?? 0)} 3.2 .6)`,
    foot: `M1.5 6L${f(mix(1.5, 7, lift))} ${f(mix(8.7, 5, lift))}L${f(toeX)} ${f(toeY)}`,
    head: `translate(${f(x + 1)} ${f(y - 1.5 - (p.hold ?? 0))}) scale(${(look * (p.wide ? Math.max(1, 0.72 / p.wide) : 1)).toFixed(2)} 1) rotate(${f(-p.nod)})${p.fluff ? ` scale(${(1 + p.fluff * 0.08).toFixed(3)})` : ''}`,
    legs: `translate(0 ${f((p.legs - 1) * 6)})`,
  };
}

/** Cocks have a red collar, hens don't. Sizes differ a little. */
const LOOKS = [
  [true, 1],
  [false, 0.94],
  [true, 0.92],
  [false, 1],
  [false, 0.95],
  [true, 1.07],
  [true, 0.98],
];

/** A new bird as an SVG element, with the parts that move. */
export function drawBird(i) {
  const [collar, size] = LOOKS[i % LOOKS.length];
  const r = rig(SITTING);
  const box = document.createElement('div');
  box.innerHTML = `<svg class="parrot" viewBox="-20 -20 40 40" aria-hidden="true" style="position:absolute;left:0;top:0;overflow:visible;pointer-events:none">
  <g transform="translate(0 ${FEET * (1 - size)}) scale(${size})"><g data-part="all">
    <g data-part="legs" transform="${r.legs}" fill="none" stroke="var(--parrot-red)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M-2 6v5.4" /><path data-part="foot" d="${r.foot}" /></g>
    <g data-part="body" transform="${r.body}">
      <path data-part="far" d="${r.far}" fill="var(--parrot-dark)" />
      <path data-part="tail" transform="${r.tail}" d="M-7-3L-27-.5Q-28 1-26 1.6L-8 4z" fill="var(--parrot-dark)" />
      <path d="M12-3C10-8 1-8-5-5C-10-3-12-1-12 1C-8 5 1 8 8 5C12 3 13 0 12-3z" fill="var(--parrot-green)" />
      <path data-part="near" d="${r.near}" fill="var(--parrot-wing)" />
    </g>
    <g data-part="head" transform="${r.head}">
      <circle r="5.6" fill="var(--parrot-green)" />
      <path d="M-4.6 3.4Q0 7.6 5 2.6" fill="none" stroke="${collar ? 'var(--parrot-red)' : 'var(--parrot-dark)'}" stroke-width="${collar ? 1.5 : 0.9}" />
      <path data-part="jaw" transform="${r.jaw}" d="M3.2 .6L7.4 1.3Q6.4 2.7 3.6 2.3z" fill="var(--parrot-dark)" />
      <path d="M3.6-3Q11.5-3 9.6 5Q7.6 2 4 2.6z" fill="var(--parrot-red)" />
      <ellipse data-part="eye" cx="2" cy="-1.4" rx="1.35" ry="1.35" fill="#101113" />
    </g>
  </g></g>
</svg>`;
  const svg = box.firstElementChild;
  const parts = Object.fromEntries([...svg.querySelectorAll('[data-part]')].map((el) => [el.dataset.part, el]));
  return { svg, parts };
}
