// The planet answers back: carbon, temperature, ice, deserts and the sea.
import { N, forNeighbors } from '../world/world.js';
import { B } from '../world/biomes.js';
import { cellTemp, shiftBiome, setBiome, freshBiome, borrowMoisture } from '../world/climate.js';
import { chance } from '../core/rng.js';

// ppm of CO2 added per unit of (dirty industry x people); tuned so the 2025 world adds ~2.5 ppm a year.
export const CO2_PER_EMISSION = 1.3e-9;
const SLICES = 8;

export function updateEnvironment(sim) {
  const w = sim.world;
  // carbon and temperature
  sim.co2 = Math.max(180, sim.co2 + sim.emissions * CO2_PER_EMISSION - (sim.co2 - 280) * 0.005);
  sim.forcing *= 0.85;
  if (Math.abs(sim.forcing) < 0.005) sim.forcing = 0;
  const greenhouse = sim.laws.climate ? 2.2 * Math.log2(sim.co2 / 280) : w.climRef;
  const target = greenhouse + sim.forcing + sim.godTemp;
  w.tempAnomaly += (target - w.tempAnomaly) * 0.06;

  // the sea follows the ice, slowly
  if (sim.laws.seaLevel) {
    // small wobbles don't move the sea; big warming melts ice sheets, big cooling builds them
    const a = Math.sign(w.tempAnomaly) * Math.max(0, Math.abs(w.tempAnomaly) - 0.3);
    const eq = a >= 0 ? Math.min(70, 3 * a * a + 3 * a) : Math.max(-130, 20 * a);
    const rate = Math.max(-0.3, Math.min(0.06, (eq - w.seaLevel) * 0.0015));
    w.seaLevel += rate;
    if (Math.abs(w.seaLevel - w.appliedSea) > 0.15 && sim.year % 2 === 0) moveCoasts(sim);
  }

  driftBiomes(sim);
}

/** One slice of the map per year: biomes cross climate bands, deserts creep, ruins heal. */
function driftBiomes(sim) {
  const w = sim.world;
  const d = w.tempAnomaly - w.climRef;
  const slice = sim.year & (SLICES - 1);
  const { water, biome, veg, pollution, owner } = w;
  let rebuild = false, changed = 0;
  const climate = Math.abs(d) > 0.3;
  for (let i = slice; i < N; i += SLICES) {
    if (water[i]) continue;
    const b = biome[i];
    if (pollution[i] > 0 && !owner[i]) pollution[i] = pollution[i] < 0.01 ? 0 : pollution[i] * 0.85;
    if (b === B.WASTE) {
      if (chance(0.08)) { rebuild = setBiome(w, i, freshBiome(w, i)) || rebuild; changed++; }
      continue;
    }
    if (b === B.LAVA || !climate) continue;
    const T = cellTemp(w, i);
    const nb = shiftBiome(w, i, T);
    if (nb >= 0) {
      // ice grows and retreats from its edges, not in the middle of nowhere
      if (nb === B.ICE || b === B.ICE) {
        let edge = false;
        forNeighbors(i, (j) => { if ((biome[j] === B.ICE) !== (b === B.ICE) || water[j]) edge = true; });
        if (!edge && T > -24) continue;
      }
      if (nb === B.ICE) {
        const c = w.cityAt[i];
        if (c) sim.destroyCity(c, 'buried by advancing glaciers');
        owner[i] = 0; w.pop[i] = 0;
      }
      rebuild = setBiome(w, i, nb, true) || rebuild;
      changed++;
    } else if (d > 1.5 && (b === B.GRASS || b === B.SHRUB || b === B.SAVANNA) && veg[i] < 95 && chance((d - 1.5) * 0.05)) {
      let desert = false;
      forNeighbors(i, (j) => { if (biome[j] === B.DESERT) desert = true; });
      if (desert) { setBiome(w, i, B.DESERT, true); veg[i] = Math.max(0, veg[i] - 12); changed++; }
    }
  }
  if (rebuild) w.refreshLand(false);
  if (changed > 400 && chance(0.2)) {
    sim.event('climate', d > 0
      ? `The warming world reshapes ${changed} regions: ice retreats, deserts spread.`
      : `The cooling world reshapes ${changed} regions: glaciers advance.`, -1, []);
  }
}

/** Flood low coasts as the sea rises, expose shelves as it falls. */
export function moveCoasts(sim) {
  const w = sim.world;
  const sea = w.seaLevel;
  const { water, ocean, elev } = w;
  const q = [];
  const rising = sea > w.appliedSea;
  let lost = 0, gained = 0;
  if (rising) {
    for (let i = 0; i < N; i++) {
      if (water[i] || elev[i] >= sea) continue;
      let wet = false;
      forNeighbors(i, (j) => { if (ocean[j]) wet = true; });
      if (wet) q.push(i);
    }
    for (let h = 0; h < q.length && h < 40000; h++) {
      const i = q[h];
      if (water[i]) continue;
      lost += drown(sim, i);
      forNeighbors(i, (j) => { if (!water[j] && elev[j] < sea) q.push(j); });
    }
  } else {
    for (let i = 0; i < N; i++) {
      if (!ocean[i] || elev[i] < sea) continue;
      let shore = false;
      forNeighbors(i, (j) => { if (!water[j]) shore = true; });
      if (shore) q.push(i);
    }
    for (let h = 0; h < q.length && h < 40000; h++) {
      const i = q[h];
      if (!water[i]) continue;
      emerge(w, i);
      gained++;
      forNeighbors(i, (j) => { if (ocean[j] && elev[j] >= sea) q.push(j); });
    }
  }
  w.appliedSea = sea;
  if (lost || gained) {
    w.refreshLand(false);
    w.computeShade();
    const lostCities = sim.drowned || [];
    sim.drowned = null;
    if (lostCities.length) {
      const list = lostCities.length <= 3 ? lostCities.join(', ') : `${lostCities.slice(0, 3).join(', ')} and ${lostCities.length - 3} more`;
      sim.event('climate', `Rising seas (+${sea.toFixed(1)} m) swallow ${lostCities.length === 1 ? 'the city of' : lostCities.length + ' cities:'} ${list}.`, -1, []);
    } else if (lost > 30 || gained > 30) {
      sim.event('climate', rising
        ? `Rising seas (+${sea.toFixed(1)} m) swallow coastal land.`
        : `Falling seas (${sea.toFixed(1)} m) lay bare new land bridges.`, -1, []);
    }
  }
  return lost + gained;
}

function drown(sim, i) {
  const w = sim.world;
  const c = w.cityAt[i];
  if (c) { (sim.drowned || (sim.drowned = [])).push(sim.cities[c].name); sim.destroyCity(c, null); }
  w.water[i] = 1; w.ocean[i] = 1; w.biome[i] = B.WATER;
  w.owner[i] = 0; w.pop[i] = 0; w.fert[i] = 0; w.forest[i] = 0; w.industry[i] = 0;
  w.lang[i] = 0; w.relig[i] = 0; w.river[i] = 0; w.fire[i] = 0;
  w.terrainVersion++;
  forNeighbors(i, (j) => { if (!w.water[j]) w.updateFertility(j); });
  return 1;
}

function emerge(w, i) {
  w.water[i] = 0; w.ocean[i] = 0;
  borrowMoisture(w, i);
  w.river[i] = 0.3;
  w.biome[i] = B.WATER; // so setBiome sees a change
  setBiome(w, i, freshBiome(w, i));
  w.forest[i] = 0;
}

/** God tool: nudge the planet's thermostat. */
export function shiftClimate(sim, deg) {
  sim.godTemp += deg;
  sim.event('climate', deg > 0 ? `The gods warm the world (${sim.godTemp > 0 ? '+' : ''}${sim.godTemp.toFixed(0)} °C).`
    : `The gods cool the world (${sim.godTemp > 0 ? '+' : ''}${sim.godTemp.toFixed(0)} °C).`, -1, []);
}

