// Small fast seeded PRNG (sfc32). One global stream drives the simulation so
// a world can be replayed from its seed.
let a = 0x9e3779b9, b = 0x243f6a88, c = 0xb7e15162, d = 1;

export function seed(s) {
  a = 0x9e3779b9 ^ s; b = 0x243f6a88 ^ (s * 31); c = 0xb7e15162 ^ (s * 7919); d = 1;
  for (let i = 0; i < 16; i++) rand();
}

export function rand() {
  a |= 0; b |= 0; c |= 0; d |= 0;
  const t = (((a + b) | 0) + d) | 0;
  d = (d + 1) | 0;
  a = b ^ (b >>> 9);
  b = (c + (c << 3)) | 0;
  c = (c << 21) | (c >>> 11);
  c = (c + t) | 0;
  return (t >>> 0) / 4294967296;
}

export const randInt = (n) => (rand() * n) | 0;
export const randRange = (lo, hi) => lo + rand() * (hi - lo);
export const chance = (p) => rand() < p;
export const pick = (arr) => arr[(rand() * arr.length) | 0];
export function gauss() {
  return (rand() + rand() + rand() + rand() - 2) * 0.8660254;
}
export function weightedPick(items, weightFn) {
  let total = 0;
  for (const it of items) total += Math.max(0, weightFn(it));
  let r = rand() * total;
  for (const it of items) {
    r -= Math.max(0, weightFn(it));
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}
export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (rand() * (i + 1)) | 0;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
