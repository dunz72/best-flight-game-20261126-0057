// Seeded random + 1D value noise for the valley. No dependencies.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function easeOut(t) { return 1 - (1 - t) * (1 - t); }

// Smooth 1D noise: control points every `step` metres, cosine interpolation.
export function makeNoise1D(seed, step, amp) {
  const rand = mulberry32(seed);
  const pts = new Map();
  const at = (i) => {
    if (!pts.has(i)) pts.set(i, (rand() * 2 - 1) * amp);
    return pts.get(i);
  };
  return (x) => {
    const i = Math.floor(x / step);
    const f = x / step - i;
    const s = (1 - Math.cos(f * Math.PI)) / 2;
    return lerp(at(i), at(i + 1), s);
  };
}
