import assert from 'node:assert/strict';
import { test } from 'node:test';
import { approach, cruise, fly, launch, somewhere } from '../src/flight.js';
import { random } from '../train/random.js';

const DT = 1 / 60;
const skies = {
  wide: { left: -1, right: 38, top: -3, low: 13, deep: 4 },
  phone: { left: -1, right: 18, top: -3, low: 20, deep: 4 },
};

for (const [name, sky] of Object.entries(skies)) {
  test(`500 flights on a ${name} screen stay inside, and all land gently`, () => {
    const rnd = random(7);
    for (let run = 0; run < 500; run++) {
      const f = launch(
        { x: sky.left + 3 + rnd() * (sky.right - sky.left - 6), y: 3 + rnd() * 6, z: 0 },
        rnd() < 0.5 ? 1 : -1,
        1,
        rnd,
      );
      let aim = somewhere(f, sky, rnd);
      for (let t = 0; t < 2 + rnd() * 2; t += DT) {
        if (Math.hypot(aim.x - f.x, aim.y - f.y, aim.z - f.z) < 2.5) aim = somewhere(f, sky, rnd);
        fly(f, cruise(f, aim, [], null, sky), DT, rnd);
        assert.ok(f.x > sky.left && f.x < sky.right && f.y > sky.top && f.y < sky.low, 'left the sky');
      }
      const seat = { x: sky.left + 2 + rnd() * (sky.right - sky.left - 4), y: 2 + rnd() * 7 };
      f.age = 0;
      let left = Infinity;
      for (let t = 0; t < 8 && left > 0.28; t += DT) {
        const a = approach(f, seat);
        left = a.left;
        if (left > 0.28) fly(f, a.wish, DT, rnd);
      }
      assert.ok(left <= 0.28, 'did not land within 8 seconds');
      assert.ok(Math.hypot(f.vx, f.vy, f.vz) < 4, 'landed too fast');
    }
  });
}
