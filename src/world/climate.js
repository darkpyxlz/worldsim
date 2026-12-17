// Biome climate bands. Each land cell remembers the temperature its biome implies
// (climBase); global warming or cooling shifts that and pushes cells across bands.
import { B, baseTemp, classify } from './biomes.js';
import { LAT, N, forNeighbors } from './world.js';

// Temperature range (°C) each biome tolerates; leaving it converts the cell.
export const RANGE = [];
for (let b = 0; b < 14; b++) RANGE[b] = [-99, 99];
RANGE[B.ICE] = [-99, -12];
RANGE[B.TUNDRA] = [-14, 3];
RANGE[B.TAIGA] = [-8, 5];
RANGE[B.FOREST] = [0, 21];
RANGE[B.GRASS] = [0, 19];
RANGE[B.SHRUB] = [1, 30];
RANGE[B.DESERT] = [-6, 99];
RANGE[B.SAVANNA] = [14, 32];
RANGE[B.JUNGLE] = [16, 34];
RANGE[B.SWAMP] = [2, 34];
RANGE[B.ALPINE] = [-16, 99];

/** Poles warm (and cool) faster than the tropics. */
export const polarAmp = (y) => 1 + Math.abs(LAT[y]) / 45;

/** Model temperature of a cell before any anomaly. */
export const modelTemp = (w, i) => baseTemp(LAT[i >> 10], w.elev[i]);

/** Temperature a cell's current biome implies, kept a jittered margin inside its band. */
export function impliedTemp(w, i) {
  const [lo, hi] = RANGE[w.biome[i]];
  const t0 = modelTemp(w, i);
  const m = 2.5 + (w.noise[i] / 255) * 3;
  let t = t0;
  if (lo > -90) t = Math.max(t, lo + m);
  if (hi < 90) t = Math.min(t, hi - m);
  return t;
}

export function initClimate(w) {
  if (!w.climBase) w.climBase = new Float32Array(N);
  for (let i = 0; i < N; i++) w.climBase[i] = w.water[i] ? 0 : impliedTemp(w, i);
  w.climRef = w.tempAnomaly;
}

/** Current temperature of a land cell under the present anomaly. */
export function cellTemp(w, i) {
  return w.climBase[i] + (w.tempAnomaly - w.climRef) * polarAmp(i >> 10);
}

/** Biome a cell drifts to once its temperature leaves its band, or -1. */
export function shiftBiome(w, i, T) {
  const b = w.biome[i];
  const [lo, hi] = RANGE[b];
  if (T >= lo && T <= hi) return -1;
  const m = w.veg[i] / 255;
  if (T < lo) {
    switch (b) {
      case B.TUNDRA: case B.ALPINE: return B.ICE;
      case B.TAIGA: return B.TUNDRA;
      case B.FOREST: return T < -6 ? B.TUNDRA : B.TAIGA;
      case B.GRASS: case B.SHRUB: case B.SWAMP: case B.DESERT: return m > 0.45 && T > -6 ? B.TAIGA : B.TUNDRA;
      case B.SAVANNA: return m > 0.5 ? B.FOREST : B.GRASS;
      case B.JUNGLE: return B.FOREST;
      default: return -1;
    }
  }
  switch (b) {
    case B.ICE: return w.elev[i] > 1800 ? B.ALPINE : B.TUNDRA;
    case B.TUNDRA: return m > 0.45 ? B.TAIGA : B.GRASS;
    case B.TAIGA: return B.FOREST;
    case B.FOREST: return m > 0.6 ? B.JUNGLE : B.SAVANNA;
    case B.GRASS: return B.SAVANNA;
    case B.SHRUB: case B.SAVANNA: return B.DESERT;
    case B.JUNGLE: return B.SAVANNA;
    case B.SWAMP: return B.JUNGLE;
    default: return -1;
  }
}

/** Fresh biome for land that has just appeared (emerging shelf, cooled lava). */
export function freshBiome(w, i) {
  const t = modelTemp(w, i) + w.tempAnomaly * polarAmp(i >> 10);
  return classify(t, w.veg[i] / 255, Math.max(0, w.elev[i]));
}

/** Change a land cell's biome and everything derived from it. Returns true if the sim list must be rebuilt. */
export function setBiome(w, i, b, keepClimate = false) {
  const old = w.biome[i];
  if (old === b) return false;
  w.biome[i] = b;
  // painted or freshly made terrain starts comfortably inside its band at today's temperature
  if (!keepClimate && w.climBase) w.climBase[i] = impliedTemp(w, i) - (w.tempAnomaly - w.climRef) * polarAmp(i >> 10);
  w.updateFertility(i);
  w.terrainVersion++;
  const solid = (x) => x === B.ICE || x === B.LAVA || x === B.WATER;
  return solid(old) !== solid(b);
}

/** Neighbour moisture for a new land cell. */
export function borrowMoisture(w, i) {
  let s = 0, n = 0;
  forNeighbors(i, (j) => { if (!w.water[j]) { s += w.veg[j]; n++; } });
  // land raised from open sea gets the moisture of its latitude band: wet tropics, dry horse latitudes
  const lat = Math.abs(LAT[i >> 10]);
  w.veg[i] = n ? s / n : (0.55 + 0.25 * Math.cos((lat * Math.PI) / 30)) * 255 + (w.noise[i] / 255 - 0.5) * 30;
}
