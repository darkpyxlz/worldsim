// God powers: everything the player can do to the world.
import { W, forDisc, forNeighbors } from '../world/world.js';
import { B, PAINTABLE } from '../world/biomes.js';
import { setBiome, freshBiome, borrowMoisture } from '../world/climate.js';
import { ERAS, MAXC, MAX_ERA } from './tables.js';
import { rand, chance, pick } from '../core/rng.js';
import { fmtPop } from '../core/util.js';
import { declareWar, makePeace, endWar } from './war.js';
import { foundReligion } from './culture.js';
import {
  nukeAt, meteorAt, quakeAt, tsunamiAt, volcanoAt, fireAt, floodAt, famineAt, stormAt, plagueAt, placeLabel,
} from './disasters.js';
import { shiftClimate } from './env.js';

const xy = (i) => [i & (W - 1), i >> 10];

export function spawnTribe(sim, i) {
  const w = sim.world;
  if (w.water[i] || w.biome[i] === B.ICE || w.biome[i] === B.LAVA) return 'Tribes need dry, ice-free land.';
  if (w.owner[i]) return 'That land already belongs to someone. Pick wilderness.';
  if (w.cityAt[i]) return 'Too close to another settlement.';
  let near = 0;
  for (const c of sim.alive()) {
    const cap = sim.cities[c.capital];
    if (cap && (cap.x - (i & (W - 1))) ** 2 + (cap.y - (i >> 10)) ** 2 < 900) near = Math.max(near, c.tech);
  }
  const tech = Math.max(0.2, near - 1.5, sim.globalTech() * 0.5);
  const civ = sim.spawnCiv(i, { tech, gov: tech >= 1 ? 'chiefdom' : 'tribe', radius: 2, silent: true });
  if (!civ) return 'The land refused them.';
  w.pop[i] = Math.max(w.pop[i], 1500);
  sim.event('civ', `The gods raise up a new people: the ${sim.civName(civ)}.`, i, [civ.id]);
  sim.fx('holy', i, { color: civ.color });
  return null;
}

export function foundCityAt(sim, i) {
  const w = sim.world;
  const civ = sim.civAt(i);
  if (!civ) return 'Found cities inside a realm (or spawn a tribe on wild land).';
  if (w.water[i] || w.cityAt[i]) return 'Not here.';
  if (!sim.spacingOk(i, 2)) return 'Too close to another city.';
  const c = sim.foundCity(civ.id, i);
  w.pop[i] = Math.max(w.pop[i], 1000);
  sim.event('city', `By divine decree, ${civ.base} founds ${c.name}.`, i, [civ.id]);
  sim.fx('holy', i, { color: civ.color });
  return null;
}

export function inciteWar(sim, a, b) {
  if (a === b) return 'A realm cannot war with itself (try Spark rebellion).';
  const A = sim.civs[a], Bc = sim.civs[b];
  if (!A || !Bc) return 'Pick two realms.';
  if (sim.warM[a * MAXC + b]) return `${A.base} and ${Bc.base} are already at war.`;
  sim.allyM[a * MAXC + b] = sim.allyM[b * MAXC + a] = 0;
  sim.truce[a * MAXC + b] = sim.truce[b * MAXC + a] = -99999;
  declareWar(sim, a, b, pick(['a whisper from the gods', 'divine provocation', 'a cursed omen', 'a stolen relic']));
  sim.setRelation(a, b, -90);
  return null;
}

export function peaceFor(sim, a) {
  const A = sim.civs[a];
  if (!A) return 'Pick a realm.';
  const n = sim.wars.filter((w) => w.a === a || w.b === a).length;
  if (!n) return `${A.base} is not at war.`;
  makePeace(sim, a);
  return null;
}

export function allyCivs(sim, a, b) {
  const A = sim.civs[a], Bc = sim.civs[b];
  if (!A || !Bc || a === b) return 'Pick two different realms.';
  for (const w of sim.wars.slice()) if ((w.a === a && w.b === b) || (w.a === b && w.b === a)) endWar(sim, w, null, true);
  sim.allyM[a * MAXC + b] = sim.allyM[b * MAXC + a] = 1;
  sim.setRelation(a, b, 80);
  sim.event('peace', `The gods bind ${A.base} and ${Bc.base} in alliance.`, -1, [a, b]);
  return null;
}

export function bless(sim, a, i) {
  const A = sim.civs[a];
  if (!A) return 'Bless a realm.';
  A.blessed = 60;
  A.cursed = 0;
  A.stability = Math.min(1, A.stability + 0.3);
  sim.event('civ', `${A.base} is blessed: harvests swell and armies march with confidence.`, i, [a]);
  sim.fx('holy', i, { color: [255, 230, 120] });
  return null;
}

export function curse(sim, a, i) {
  const A = sim.civs[a];
  if (!A) return 'Curse a realm.';
  A.cursed = 60;
  A.blessed = 0;
  A.stability = Math.max(-0.5, A.stability - 0.35);
  sim.event('disaster', `${A.base} is cursed: crops wither, unrest spreads.`, i, [a]);
  sim.fx('curse', i, {});
  return null;
}

export function giftTech(sim, a, i) {
  const A = sim.civs[a];
  if (!A) return 'Pick a realm.';
  if (A.tech >= MAX_ERA + 0.99) return `${A.base} already knows everything.`;
  const before = ERAS[A.era].name;
  sim.advanceTech(A, Math.min(1, MAX_ERA + 0.999 - A.tech));
  sim.event('discovery', `${A.base} receives divine knowledge${ERAS[A.era].name !== before ? ` and leaps into the ${ERAS[A.era].name}` : ''}.`, i, [a]);
  sim.fx('holy', i, { color: [140, 220, 255] });
  return null;
}

export function sparkRebellion(sim, a, i) {
  const A = sim.civs[a];
  if (!A) return 'Pick a realm.';
  if (A.cities.length < 2) return `${A.base} has too few cities to split.`;
  // the rebel city is the one nearest the click (but not the capital, unless it's all there is)
  const [x, y] = xy(i);
  let best = 0, bd = 1e9;
  for (const id of A.cities) {
    const c = sim.cities[id];
    if (!c || id === A.capital) continue;
    const dx = Math.min(Math.abs(c.x - x), W - Math.abs(c.x - x)), d = dx * dx + (c.y - y) ** 2;
    if (d < bd) { bd = d; best = id; }
  }
  const rebel = sim.rebellion(A, best);
  return rebel ? null : 'The people refused to rise.';
}

export function newFaith(sim, a, i) {
  const A = sim.civs[a];
  if (!A) return 'Found a faith inside a realm.';
  foundReligion(sim, A, i);
  const R = sim.religs[sim.religs.length - 1];
  R.zeal = Math.min(0.9, R.zeal + 0.2);
  sim.religZeal[R.id] = R.zeal;
  A.relig = R.id;
  forDisc(i & (W - 1), i >> 10, 5, (j) => { if (sim.world.owner[j] === a) sim.world.relig[j] = R.id; });
  return null;
}

export function startPlague(sim, a) {
  const A = sim.civs[a];
  if (!A) return 'Plagues need people. Pick a realm.';
  plagueAt(sim, a);
  return null;
}

// ------------------------------------------------------------------ disasters

export function disaster(sim, kind, i) {
  const [x, y] = xy(i);
  switch (kind) {
    case 'meteor': meteorAt(sim, x, y, 1); break;
    case 'asteroid': meteorAt(sim, x, y, 2); break;
    case 'extinction': meteorAt(sim, x, y, 3); break;
    case 'quake': quakeAt(sim, x, y, 7 + rand() * 2); break;
    case 'volcano':
      if (sim.world.water[i]) return 'Volcanoes need land.';
      volcanoAt(sim, x, y, 5 + rand() * 2.5);
      break;
    case 'tsunami': tsunamiAt(sim, x, y, 9); break;
    case 'fire':
      if (!fireAt(sim, x, y, false, 3000)) return 'Nothing here will burn.';
      break;
    case 'flood':
      if (!floodAt(sim, x, y)) return 'No river nearby to flood.';
      break;
    case 'famine': famineAt(sim, x, y, 9); break;
    case 'storm':
      if (!sim.world.water[i]) return 'Hurricanes are born over the sea.';
      stormAt(sim, x, y, 2 + rand() * 1.5);
      break;
    case 'nuke': {
      const d = nukeAt(sim, x, y);
      const o = sim.world.owner[i];
      sim.event('disaster', `A nuclear bomb detonates ${placeLabel(sim, i)}. ${d > 1000 ? fmtPop(d) + ' dead.' : ''}`, i, o ? [o] : []).deaths = d;
      break;
    }
    default: return 'Unknown power.';
  }
  return null;
}

// ------------------------------------------------------------------ terrain

const VEG = { [B.DESERT]: 25, [B.GRASS]: 120, [B.FOREST]: 175, [B.JUNGLE]: 235, [B.SAVANNA]: 95, [B.TUNDRA]: 70,
  [B.ICE]: 60, [B.SWAMP]: 245, [B.ALPINE]: 90, [B.SHRUB]: 60, [B.TAIGA]: 150 };

function clearCell(sim, i, why) {
  const w = sim.world;
  const c = w.cityAt[i];
  if (c) sim.destroyCity(c, why);
  w.owner[i] = 0; w.pop[i] = 0; w.industry[i] = 0; w.fire[i] = 0;
}

/** Paint one cell. Returns true if land/sea/ice changed (sim list must be rebuilt). */
function paintCell(sim, i, brush) {
  const w = sim.world;
  if (brush.biome === B.WATER) {
    if (w.water[i]) { w.elev[i] = Math.min(w.elev[i], -60); return false; }
    clearCell(sim, i, 'swallowed by the sea');
    w.water[i] = 1; w.biome[i] = B.WATER; w.elev[i] = Math.min(-60, w.elev[i] - 200); w.fert[i] = 0; w.forest[i] = 0;
    w.lang[i] = 0; w.relig[i] = 0;
    let oc = false;
    forNeighbors(i, (j) => { if (w.ocean[j]) oc = true; });
    w.ocean[i] = oc ? 1 : 0;
    w.terrainVersion++;
    return true;
  }
  let rebuild = false;
  if (w.water[i]) {
    w.water[i] = 0; w.ocean[i] = 0;
    w.elev[i] = Math.max(brush.elev, 5);
    borrowMoisture(w, i);
    w.river[i] = 0.3;
    w.biome[i] = B.WATER;
    rebuild = true;
  }
  if (brush.biome === B.ALPINE) w.elev[i] = Math.max(w.elev[i], 2600 + (w.noise[i] / 255) * 1400);
  else if (w.elev[i] > 2500 && brush.biome !== B.ICE) w.elev[i] = 600 + (w.noise[i] / 255) * 300;
  if (VEG[brush.biome] != null) w.veg[i] = VEG[brush.biome];
  if (brush.biome === B.ICE || brush.biome === B.LAVA) clearCell(sim, i, 'buried in ice');
  rebuild = setBiome(w, i, brush.biome) || rebuild;
  w.forest[i] = 0.3 * (w.forest[i] || 0) + 0.7 * ([0, 0, 0.04, 0.85, 0.9, 0.08, 0.2, 0, 0.18, 1, 0.5, 0.05, 0, 0][brush.biome] || 0);
  return rebuild;
}

function sculptCell(sim, i, delta) {
  const w = sim.world;
  const wasWater = w.water[i];
  w.elev[i] = Math.max(-6000, Math.min(8000, w.elev[i] + delta));
  let rebuild = false;
  if (wasWater && w.elev[i] > w.seaLevel) {
    w.water[i] = 0; w.ocean[i] = 0;
    borrowMoisture(w, i);
    w.river[i] = 0.3;
    w.biome[i] = B.WATER;
    setBiome(w, i, freshBiome(w, i));
    w.forest[i] = 0;
    rebuild = true;
  } else if (!wasWater && w.elev[i] <= w.seaLevel) {
    clearCell(sim, i, 'swallowed by the sea');
    w.water[i] = 1; w.biome[i] = B.WATER; w.fert[i] = 0; w.forest[i] = 0; w.lang[i] = 0; w.relig[i] = 0;
    let oc = false;
    forNeighbors(i, (j) => { if (w.ocean[j]) oc = true; });
    w.ocean[i] = oc ? 1 : 0;
    w.terrainVersion++;
    rebuild = true;
  } else if (!wasWater) {
    if (w.elev[i] > 3000 && w.biome[i] !== B.ICE && w.biome[i] !== B.ALPINE) rebuild = setBiome(w, i, B.ALPINE) || rebuild;
    else if (w.elev[i] < 2200 && w.biome[i] === B.ALPINE) rebuild = setBiome(w, i, freshBiome(w, i)) || rebuild;
    else w.terrainVersion++;
  } else w.terrainVersion++;
  return rebuild;
}

/** Apply a terrain brush at (x, y). kind: 'raise' | 'lower' | a PAINTABLE index. */
export function brushAt(sim, kind, x, y, r) {
  const w = sim.world;
  let rebuild = false;
  const sea = w.seaLevel;
  forDisc(x, y, r, (j, t) => {
    const s = 1 - t * 0.7, e = w.elev[j];
    // seabeds rise toward the surface fast (an island in ~3 strokes); land sinks toward the sea just as fast
    if (kind === 'raise') rebuild = sculptCell(sim, j, w.water[j] ? (sea - e) * 0.9 * s + 120 * s : 160 * s) || rebuild;
    else if (kind === 'lower') rebuild = sculptCell(sim, j, w.water[j] ? -160 * s : (sea - e) * 0.5 * s - 50 * s) || rebuild;
    else if (t < 0.95 || chance(0.5)) rebuild = paintCell(sim, j, PAINTABLE[kind]) || rebuild;
  });
  forDisc(x, y, r + 1, (j) => { if (!w.water[j]) w.updateFertility(j); });
  w.computeShade(x - r - 2, y - r - 2, x + r + 2, y + r + 2);
  if (rebuild) w.refreshLand(false);
}

/** After a stroke: rivers, fertility, coastlines. */
export function finishTerrain(sim) {
  const w = sim.world;
  w.computeRivers();
  w.computeFertility();
  w.refreshLand(true);
}

export function warm(sim) { shiftClimate(sim, 1); }
export function cool(sim) { shiftClimate(sim, -1); }
export function resetClimate(sim) {
  sim.godTemp = 0;
  sim.event('climate', 'The gods stop meddling with the weather.', -1, []);
}


