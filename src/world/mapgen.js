// Procedural planets: noise-shaped continents, ridged mountain belts and
// Hadley-cell rainfall, classified into the same biomes as Earth.
import { World, W, H, N, LAT, forNeighbors } from './world.js';
import { B, classify, baseTemp } from './biomes.js';
import { makeCylinderFbm } from '../core/noise.js';
import { seed, rand, randInt } from '../core/rng.js';
import { initClimate } from './climate.js';
import { placeResources } from './resources.js';
import { word } from '../sim/names.js';

export const MAP_TYPES = {
  continents: { label: 'Continents', land: 0.31 },
  pangaea: { label: 'Pangaea', land: 0.3 },
  archipelago: { label: 'Archipelago', land: 0.22 },
  ocean: { label: 'Empty ocean (paint your own)', land: 0 },
};

function blobs(type) {
  const out = [];
  const add = (x, y, r) => out.push({ x, y, r });
  if (type === 'pangaea') {
    add(rand() * W, H * 0.5, 150 + rand() * 30);
    for (let k = 0; k < 3; k++) add(out[0].x + (rand() - 0.5) * 260, H * (0.3 + rand() * 0.4), 40 + rand() * 40);
  } else if (type === 'archipelago') {
    for (let k = 0; k < 34; k++) add(rand() * W, H * (0.15 + rand() * 0.7), 12 + rand() * 28);
  } else {
    const n = 5 + randInt(3);
    for (let k = 0; k < n; k++) add(rand() * W, H * (0.2 + rand() * 0.6), 50 + rand() * 75);
    for (let k = 0; k < 6; k++) add(rand() * W, H * (0.15 + rand() * 0.7), 10 + rand() * 18);
  }
  return out;
}

export function generateWorld(type = 'continents', s = (Math.random() * 1e9) | 0) {
  seed(s);
  const cfg = MAP_TYPES[type] || MAP_TYPES.continents;
  const w = new World();
  w.name = word(['latin', 'greek', 'elvish', 'norse'][randInt(4)], 2, 3);
  if (cfg.land === 0) {
    w.elev.fill(-3200);
    w.water.fill(1);
    w.finalize();
    initClimate(w);
    return w;
  }
  const fbm = makeCylinderFbm(rand), fbm2 = makeCylinderFbm(rand), fbm3 = makeCylinderFbm(rand);
  const bl = blobs(type);
  const h = new Float32Array(N);
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      let keep = 1;
      for (const b of bl) {
        const dy = y - b.y;
        if (dy > b.r * 2.5 || dy < -b.r * 2.5) continue;
        let dx = Math.abs(x - b.x);
        if (dx > W / 2) dx = W - dx;
        if (dx > b.r * 2.5) continue;
        keep *= 1 - Math.exp(-(dx * dx + dy * dy) / (b.r * b.r));
      }
      const i = (y << 10) | x;
      h[i] = (1 - keep) * 0.95 + fbm(x / W, v, 4, 6) * 0.9 - (Math.abs(LAT[y]) > 70 ? (Math.abs(LAT[y]) - 70) * 0.01 : 0);
    }
  }
  // sea level at the land-fraction percentile
  const sample = [];
  for (let i = 0; i < N; i += 7) sample.push(h[i]);
  sample.sort((a, b) => a - b);
  const thr = sample[Math.floor((1 - cfg.land) * (sample.length - 1))];
  let hmax = -1e9;
  for (let i = 0; i < N; i++) if (h[i] > hmax) hmax = h[i];
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const i = (y << 10) | x;
      const d = h[i] - thr;
      if (d > 0) {
        const ridge = 1 - Math.abs(fbm3(x / W, v, 3, 4));
        const t = d / (hmax - thr);
        w.elev[i] = 5 + Math.pow(t, 1.3) * 3600 + Math.pow(ridge, 6) * 4200 * Math.min(1, t * 5);
        w.water[i] = 0;
      } else {
        w.elev[i] = Math.max(-6000, -5 + d * 9000);
        w.water[i] = 1;
      }
    }
  }
  // distance from the sea makes interiors drier
  const cd = new Uint16Array(N).fill(65535);
  const q = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let i = 0; i < N; i++) if (w.water[i]) { cd[i] = 0; q[qt++] = i; }
  while (qh < qt) {
    const c = q[qh++];
    const d = cd[c] + 1;
    forNeighbors(c, (j) => { if (cd[j] > d) { cd[j] = d; q[qt++] = j; } });
  }
  for (let y = 0; y < H; y++) {
    const lat = Math.abs(LAT[y]);
    const hadley = 0.3 * Math.cos((lat * Math.PI) / 30);
    for (let x = 0; x < W; x++) {
      const i = (y << 10) | x;
      if (w.water[i]) { w.biome[i] = B.WATER; continue; }
      const e = w.elev[i];
      const m = Math.max(0, Math.min(1, 0.5 + hadley + fbm2(x / W, y / H, 5, 4) * 0.55 - Math.min(0.35, cd[i] * 0.009) + (cd[i] <= 2 ? 0.05 : 0)));
      w.veg[i] = Math.round(m * 255);
      w.biome[i] = classify(baseTemp(LAT[y], e), m, e);
    }
  }
  w.finalize();
  placeResources(w, false);
  initClimate(w);
  return w;
}
