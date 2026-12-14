// Mineral and luxury deposits, clustered by terrain, plus a few famous Earth fields.
import { W, H, forDisc } from './world.js';
import { B } from './biomes.js';
import { rand, randInt, chance } from '../core/rng.js';

// resource id -> [deposits per 10k land cells, terrain test]
const RULES = {
  1: [9, (w, i) => w.elev[i] > 300 && w.elev[i] < 3000], // copper: hills
  2: [10, (w, i) => w.elev[i] > 80 && w.biome[i] !== B.JUNGLE], // iron
  3: [5, (w, i) => w.elev[i] > 500], // gold: mountains
  4: [4, (w, i) => w.elev[i] > 200 && [B.DESERT, B.SAVANNA, B.SHRUB, B.JUNGLE].includes(w.biome[i])], // gems
  5: [10, (w, i) => [B.GRASS, B.SAVANNA, B.SHRUB].includes(w.biome[i]) && w.elev[i] < 2000], // horses: steppe
  6: [9, (w, i) => [B.JUNGLE, B.SAVANNA].includes(w.biome[i]) || (w.biome[i] === B.FOREST && Math.abs(90 - (i >> 10) * 180 / H) < 25)], // spices
  7: [10, (w, i) => [B.FOREST, B.TAIGA, B.GRASS].includes(w.biome[i]) && w.elev[i] < 1500], // coal
  8: [9, (w, i) => [B.DESERT, B.TUNDRA, B.SWAMP, B.SHRUB].includes(w.biome[i]) && w.elev[i] < 900], // oil
  9: [3, (w, i) => [B.DESERT, B.SHRUB, B.TUNDRA, B.TAIGA].includes(w.biome[i])], // uranium
  10: [3, (w, i) => w.elev[i] > 400], // rare metals
};

// Well-known Earth deposits: [resource, lat, lon]
const EARTH_FIELDS = [
  [8, 26, 50], [8, 28, 47], [8, 61, 73], [8, 31, -101], [8, 8, -64], [8, 5, 6], [8, 28, 18], [8, 70, -150],
  [8, 57, -112], [8, 47, 53], [8, 32, 47], [8, 30, 31.5], [8, 40, 50], [8, 23, 54], [8, 64, 54],
  [7, 38, -81], [7, 51.5, 7], [7, 54, -1.5], [7, 37.5, 112], [7, 50, 19], [7, 48, 38], [7, -23, 148],
  [7, 23.7, 86], [7, 54, 87], [7, 44, -105.5], [7, -26, 29], [7, 47, 117],
  [3, -26, 28], [3, 39, -121], [3, 64, -139], [3, -30.7, 121.5], [3, 6, -2], [3, -19, -43], [3, -13.5, -71],
  [2, -22, 118], [2, -20, -44], [2, 67.8, 20.2], [2, 47.5, -92.5], [2, 49, 6], [2, 47.9, 33.4], [2, 52, 52],
  [1, -22, -68.9], [1, 33, -110.8], [1, -12, 27.5], [1, 35, 33], [1, 57, 60], [1, -9, -77],
  [9, 45, 68], [9, 58, -105], [9, 18, 7.5], [9, -30, 137], [9, -22.5, 15],
  [4, -28.7, 24.8], [4, -21.5, 25.5], [4, 66, 112], [4, 22, 96], [4, 6.7, 80.8], [4, 5.5, -74],
  [6, 10, 76.5], [6, -3, 128], [6, 7.5, 80.5], [6, -6, 39.3], [6, -7.5, 110], [6, 12, -61.7],
  [5, 47, 103], [5, 47, 40], [5, 24, 45], [5, 37.5, -5], [5, 40, -100], [5, -35, -62],
  [10, 41.8, 110], [10, 35.5, -115.5], [10, -10.7, 25.5], [10, -20.1, -67.5], [10, -23.5, -68.2],
];

function deposit(w, cx, cy, res, r) {
  forDisc(cx, cy, r, (j, t) => {
    if (!w.water[j] && w.biome[j] !== B.ICE && (t < 0.5 || chance(0.55))) w.resource[j] = res;
  });
}

export function placeResources(w, earth = false) {
  w.resource.fill(0);
  const list = w.simList;
  if (!list.length) return;
  const per = list.length / 10000;
  for (const [res, [rate, test]] of Object.entries(RULES)) {
    const want = Math.round(rate * per);
    let made = 0;
    for (let t = 0; t < want * 30 && made < want; t++) {
      const i = list[randInt(list.length)];
      if (!test(w, i)) continue;
      deposit(w, i & (W - 1), i >> 10, +res, 0.8 + rand() * 1.4);
      made++;
    }
  }
  if (earth) {
    for (const [res, lat, lon] of EARTH_FIELDS) {
      const x = Math.round(((lon + 180) / 360) * W), y = Math.round(((90 - lat) / 180) * H);
      deposit(w, x, y, res, 1.6 + rand());
    }
  }
}

