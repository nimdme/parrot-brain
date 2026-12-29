/* Finds where a bird can stand on text in any font: draws each character once on
 * a canvas and looks for the flat parts along its top. */

const cache = new Map();

/** Places on a character: `x` across its width and `up` above the baseline, in ems. */
function perches(char, font, em) {
  const key = `${font}|${char}`;
  if (cache.has(key)) return cache.get(key);
  const size = 100;
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const big = font.replace(`${em}px`, `${size}px`);
  pen.font = big;
  const width = Math.max(1, Math.ceil(pen.measureText(char).width));
  canvas.width = width;
  canvas.height = size * 2;
  pen.font = big;
  pen.fillText(char, 0, size * 1.4);
  const { data } = pen.getImageData(0, 0, width, size * 2);
  const tops = Array.from({ length: width }, (_, x) => {
    for (let y = 0; y < size * 2; y++) if (data[(y * width + x) * 4 + 3] > 128) return y;
    return Infinity;
  });
  const highest = Math.min(...tops);
  const list = [];
  let from = -1;
  for (let x = 0; x <= width; x++) {
    const level = tops[x] <= highest + 4;
    if (level && from < 0) from = x;
    if (!level && from >= 0) {
      if (x - from >= 5) list.push({ x: (from + x) / 2 / width, up: (size * 1.4 - highest) / size });
      from = -1;
    }
  }
  cache.set(key, list);
  return list;
}

/** All places to stand on the text of `el`, in pixels relative to `layer`. */
export function seatsOn(el, layer) {
  const text = el.firstChild;
  if (!text) return [];
  const css = getComputedStyle(el);
  const em = parseFloat(css.fontSize);
  const font = `${css.fontWeight} ${em}px ${css.fontFamily}`;
  const pen = document.createElement('canvas').getContext('2d');
  pen.font = font;
  const m = pen.measureText('x');
  const ascent = m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
  const o = layer.getBoundingClientRect();
  const range = document.createRange();
  const seats = [];
  let at = 0;
  for (const char of text.data) {
    range.setStart(text, at);
    range.setEnd(text, (at += char.length));
    const r = range.getBoundingClientRect();
    if (!char.trim() || !r.width) continue;
    const baseline = r.top + r.height * ascent;
    perches(char, font, em).forEach((p, k) =>
      seats.push({
        key: `${at}.${k}`,
        row: String(Math.round(r.top)),
        x: r.left - o.left + r.width * p.x,
        y: baseline - p.up * em - o.top,
      }),
    );
  }
  return seats;
}
