// Decodes the packed Earth layers (see scripts/build_earth_data.py) into a World.
import { EARTH_W, EARTH_H, EARTH_COUNTRY_CODES, EARTH_LAYERS } from '../data/earth-grid.js';
import { World, N } from './world.js';
import { B } from './biomes.js';
import { initClimate } from './climate.js';
import { placeResources } from './resources.js';

let cache = null;

async function inflate(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const a = new Uint8Array(await new Response(stream).arrayBuffer());
  for (let y = 0; y < EARTH_H; y++) {
    const o = y * EARTH_W;
    for (let x = 1; x < EARTH_W; x++) a[o + x] = (a[o + x] + a[o + x - 1]) & 255;
  }
  return a;
}

export async function loadEarthLayers() {
  if (!cache) {
    const out = {};
    for (const k of Object.keys(EARTH_LAYERS)) out[k] = await inflate(EARTH_LAYERS[k]);
    cache = out;
  }
  return cache;
}

export const EARTH_CODES = EARTH_COUNTRY_CODES;

export async function makeEarthWorld() {
  const L = await loadEarthLayers();
  const w = new World();
  w.name = 'Earth';
  w.isEarth = true;
  for (let i = 0; i < N; i++) {
    const b = L.elev[i];
    if (b >= 64) {
      const t = (b - 64) / 191;
      w.elev[i] = t * t * 7000;
      w.water[i] = 0;
      w.biome[i] = L.biome[i];
    } else {
      const t = (63 - b) / 63;
      w.elev[i] = -(5 + t * t * 6000);
      w.water[i] = 1;
      w.biome[i] = B.WATER;
    }
  }
  w.veg.set(L.veg);
  w.lights.set(L.lights);
  w.country.set(L.country);
  w.finalize();
  placeResources(w, true);
  initClimate(w);
  return w;
}
