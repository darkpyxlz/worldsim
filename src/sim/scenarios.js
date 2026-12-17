// Starting worlds: Earth at the dawn of history, Earth today, empty Earth and random planets.
import { W, H, N, COSLAT, idx, forDisc, forNeighbors } from '../world/world.js';
import { B } from '../world/biomes.js';
import { makeEarthWorld, EARTH_CODES } from '../world/earth.js';
import { generateWorld, MAP_TYPES } from '../world/mapgen.js';
import { initClimate } from '../world/climate.js';
import { Sim } from './sim.js';
import { newLanguage, newReligion } from './culture.js';
import { ERAS, DENS_SCALE, TECHS, MAXC } from './tables.js';
import { seed, rand, randInt, chance, pick, weightedPick } from '../core/rng.js';
import { hsl } from '../core/util.js';
import * as names from './names.js';
import { EARTH_CITIES } from '../data/earth-cities.js';
import { EARTH_COUNTRIES } from '../data/earth-countries.js';
import {
  FAMILIES, MODERN_LANGS, LANG_POCKETS, POCKET_LANGS, MODERN_RELIGIONS, RELIG_POCKETS, POCKET_RELIGIONS,
  ANCIENT_LANGS, ancientStyle, ANCIENT_RELIGIONS, CRADLES,
} from '../data/earth-meta.js';

export const SCENARIOS = [
  { id: 'ancient', name: 'Earth · 4000 BCE', desc: 'The real Earth at the dawn of civilisation: river-valley cradles and scattered tribes. Watch history unfold, or rewrite it.' },
  { id: 'modern', name: 'Earth · 2025', desc: 'Today: 190+ nations, 8 billion people and rising CO₂. Start wars, unleash disasters, see where the future goes.' },
  { id: 'sandbox', name: 'Earth · empty', desc: 'Real terrain, no people. Spawn civilisations wherever you like.' },
  { id: 'continents', name: 'Random continents', desc: 'A new procedural planet seeded with young tribes.' },
  { id: 'pangaea', name: 'Random pangaea', desc: 'One great supercontinent: borders everywhere, wars inevitable.' },
  { id: 'archipelago', name: 'Random archipelago', desc: 'Island chains. Seafaring decides everything.' },
  { id: 'ocean', name: 'Blank ocean', desc: 'Nothing but water. Paint your own continents, then seed life.' },
];

export const cellAt = (lat, lon) => {
  const x = Math.floor(((lon + 180) / 360) * W);
  const y = Math.max(0, Math.min(H - 1, Math.floor(((90 - lat) / 180) * H)));
  return idx(x, y);
};

/** Nearest land cell (spiral search). */
function landNear(w, i, r = 6) {
  if (!w.water[i] && w.biome[i] !== B.ICE) return i;
  let best = -1, bd = 1e9;
  forDisc(i & (W - 1), i >> 10, r, (j, t) => {
    if (!w.water[j] && w.biome[j] !== B.ICE && t < bd) { bd = t; best = j; }
  });
  return best;
}

/** Multi-source Dijkstra over the grid: land is cheap, sea and mountains are barriers. */
function growLabels(w, seeds, waterCost = 6) {
  const label = new Uint16Array(N);
  const dist = new Int32Array(N).fill(0x3fffffff);
  const buckets = [[]];
  for (const [i, l] of seeds) { if (dist[i] === 0) continue; dist[i] = 0; label[i] = l; buckets[0].push(i); }
  for (let d = 0; d < buckets.length; d++) {
    const b = buckets[d];
    if (!b) continue;
    for (let k = 0; k < b.length; k++) {
      const i = b[k];
      if (dist[i] !== d) continue;
      forNeighbors(i, (j) => {
        const c = w.water[j] ? waterCost : 1 + (w.noise[j] > 200 ? 1 : 0) + (w.elev[j] > 2200 ? 3 : 0) + (w.biome[j] === B.DESERT ? 1 : 0);
        const nd = d + c;
        if (nd < dist[j]) {
          dist[j] = nd; label[j] = label[i];
          (buckets[nd] || (buckets[nd] = [])).push(j);
        }
      });
    }
    buckets[d] = null;
  }
  return label;
}

function markKnownTech(sim) {
  let best = 0;
  for (const c of sim.alive()) best = Math.max(best, c.tech);
  for (const [t, name] of TECHS) if (t <= best) sim.techFirsts.add(name);
  sim.maxEra = Math.min(ERAS.length - 1, Math.floor(best));
  for (let e = 0; e <= sim.maxEra; e++) sim.eraYears[e] = sim.year;
}

function tribalPopulation(sim, fill = 0.7) {
  const w = sim.world;
  const K = DENS_SCALE * 0.35;
  for (const i of w.simList) w.pop[i] = w.fert[i] * COSLAT[i >> 10] * K * fill * (0.6 + rand() * 0.8);
}

function cityDistances(sim) {
  const w = sim.world;
  w.cityDist.fill(255);
  const q = [];
  for (const c of sim.cities) if (c) { w.cityDist[c.i] = 0; q.push(c.i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    const d = w.cityDist[i] + 1;
    if (d >= 255) continue;
    forNeighbors(i, (j) => {
      if (w.owner[j] && w.owner[j] === w.owner[i] && w.cityDist[j] > d) { w.cityDist[j] = d; q.push(j); }
    });
  }
}

/** Neighbouring realms get clearly different colours. */
export function recolorCivs(sim) {
  const w = sim.world;
  const adj = new Map();
  const link = (a, b) => {
    if (!adj.has(a)) adj.set(a, new Set());
    adj.get(a).add(b);
  };
  for (const i of w.simList) {
    const o = w.owner[i];
    if (!o) continue;
    const r = (i & (W - 1)) === W - 1 ? i - W + 1 : i + 1, d = i + W;
    for (const j of [r, d]) {
      if (j >= N) continue;
      const p = w.owner[j];
      if (p && p !== o) { link(o, p); link(p, o); }
    }
  }
  const palette = [];
  for (let h = 0; h < 360; h += 15) for (const [s, l] of [[0.62, 0.5], [0.55, 0.38], [0.7, 0.62]]) palette.push(hsl(h + rand() * 8, s, l));
  const civs = [...sim.alive()].sort((a, b) => b.cells - a.cells);
  const done = new Set();
  const dist = (a, b) => (a[0] - b[0]) ** 2 * 0.8 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 * 0.6;
  for (const c of civs) {
    const nb = [...(adj.get(c.id) || [])].filter((k) => done.has(k)).map((k) => sim.civs[k].color);
    let best = c.color, bv = -1;
    for (let t = 0; t < 40; t++) {
      const col = pick(palette);
      let m = 1e9;
      for (const n of nb) m = Math.min(m, dist(col, n));
      if (!nb.length) m = 1e8 + rand();
      if (m > bv) { bv = m; best = col; }
    }
    c.color = best;
    done.add(c.id);
  }
}

// ------------------------------------------------------------------ 4000 BCE

async function ancientEarth() {
  const w = await makeEarthWorld();
  const sim = new Sim(w);
  sim.year = -4000;
  // languages: every land takes the nearest ancient tongue
  const langSeeds = [];
  for (const [name, family, lat, lon] of ANCIENT_LANGS) {
    const L = newLanguage(sim, name, family, ancientStyle(name), 0);
    const i = landNear(w, cellAt(lat, lon), 8);
    if (i >= 0) langSeeds.push([i, L.id]);
  }
  const lang = growLabels(w, langSeeds, 7);
  const relSeeds = [];
  for (const [name, color, lat, lon] of ANCIENT_RELIGIONS) {
    const R = newReligion(sim, name, color, 0, 0.25 + rand() * 0.2);
    const i = landNear(w, cellAt(lat, lon), 8);
    if (i >= 0) { relSeeds.push([i, R.id]); R.cell = i; }
  }
  const relig = growLabels(w, relSeeds, 9);
  for (const i of w.simList) { w.lang[i] = lang[i]; w.relig[i] = relig[i]; }
  tribalPopulation(sim, 0.8);
  // the cradles of civilisation
  for (const [name, lat, lon, gov, color] of CRADLES) {
    const i = landNear(w, cellAt(lat, lon), 6);
    if (i < 0) continue;
    const civ = sim.spawnCiv(i, {
      name, gov, color, tech: 0.75 + rand() * 0.2, radius: 3, historical: true, silent: true,
      aggression: 0.3 + rand() * 0.4, expansionist: 1.1,
    });
    if (civ) w.pop[i] = 6000;
  }
  // scattered farming tribes in fertile lands
  scatterTribes(sim, 26, 22, 0.2, 0.55);
  markKnownTech(sim);
  sim.event('era', 'The year is 4000 BCE. Farming villages dot the river valleys of Mesopotamia, the Nile, the Indus and the Yellow River.', -1, []);
  return sim;
}

function scatterTribes(sim, count, spacing, tLo, tHi) {
  const w = sim.world;
  const list = w.simList;
  let made = 0;
  for (let t = 0; t < count * 400 && made < count; t++) {
    const i = list[randInt(list.length)];
    if (w.fert[i] < 0.75 || w.owner[i] || w.cityAt[i]) continue;
    let clear = true;
    const x = i & (W - 1), y = i >> 10;
    for (const c of sim.cities) if (c && Math.abs(c.y - y) < spacing && Math.min(Math.abs(c.x - x), W - Math.abs(c.x - x)) < spacing) clear = false;
    if (!clear) continue;
    const civ = sim.spawnCiv(i, { tech: tLo + rand() * (tHi - tLo), gov: 'tribe', radius: 1.8, silent: true });
    if (civ) made++;
  }
  return made;
}

// ------------------------------------------------------------------ 2025

const TENSIONS = [
  ['RU', 'UA', -85], ['IL', 'IR', -70], ['IN', 'PK', -65], ['KP', 'KR', -80], ['CN', 'TW', -60], ['AM', 'AZ', -60],
  ['SA', 'IR', -45], ['US', 'IR', -55], ['US', 'RU', -40], ['US', 'CN', -25], ['IL', 'LB', -55], ['IL', 'SY', -50],
  ['GR', 'TR', -20], ['ET', 'ER', -45], ['SD', 'SS', -40], ['VE', 'GY', -40], ['MA', 'DZ', -35], ['RS', 'XK', -50],
  ['CN', 'IN', -30], ['JP', 'CN', -20], ['PL', 'BY', -35], ['AF', 'PK', -40], ['CD', 'RW', -50],
];
const BLOCS = [
  'US CA GB FR DE IT ES PT NL BE LU DK NO IS PL CZ SK HU RO BG GR TR HR SI AL ME MK EE LV LT FI SE',
  'RU BY KZ KG TJ AM',
  'AU NZ',
  'SA AE KW BH QA OM',
];

async function modernEarth() {
  const w = await makeEarthWorld();
  w.tempAnomaly = 1.3;
  initClimate(w);
  const sim = new Sim(w);
  sim.year = 2025;
  sim.co2 = 425;
  const codes = EARTH_CODES;
  const info = new Map(EARTH_COUNTRIES.map((r) => [r[0], r]));
  // languages
  const langByIso = new Map(), langByName = new Map(), styleByIso = new Map();
  for (const [name, family, isos] of MODERN_LANGS) {
    const L = newLanguage(sim, name, family, FAMILIES[family] ? FAMILIES[family][1] : 'latin', 0);
    langByName.set(name, L.id);
    for (const iso of isos.split(' ')) { langByIso.set(iso, L.id); styleByIso.set(iso, L.style); }
  }
  for (const [name, family] of POCKET_LANGS) {
    if (!langByName.has(name)) langByName.set(name, newLanguage(sim, name, family, FAMILIES[family] ? FAMILIES[family][1] : 'latin', 0).id);
  }
  const religByIso = new Map(), religByName = new Map();
  for (const [name, color, isos] of MODERN_RELIGIONS) {
    const R = newReligion(sim, name, color, 0, name === 'Secular' ? 0.15 : 0.35);
    religByName.set(name, R.id);
    for (const iso of isos.split(' ')) religByIso.set(iso, R.id);
  }
  for (const [name, color] of POCKET_RELIGIONS) religByName.set(name, newReligion(sim, name, color, 0, 0.4).id);

  // nations
  const civOfCode = new Int32Array(codes.length);
  const cellsOf = new Int32Array(codes.length);
  for (const i of w.simList) cellsOf[w.country[i]]++;
  for (let c = 1; c < codes.length; c++) {
    const iso = codes[c];
    if (!cellsOf[c]) continue;
    const row = info.get(iso);
    const civ = sim.createCiv({
      name: row ? row[1] : iso, gov: 'country', iso, lang: langByIso.get(iso) || 0, relig: religByIso.get(iso) || 0,
      style: styleByIso.get(iso) || 'latin', tech: 7.5, aggression: 0.15 + rand() * 0.45, expansionist: 0.5 + rand() * 0.5,
      stability: 0.85,
    });
    if (!civ) break;
    civ.adj = names.adjective(civ.base);
    civOfCode[c] = civ.id;
  }
  for (const i of w.simList) {
    const o = civOfCode[w.country[i]];
    if (!o) continue;
    w.owner[i] = o;
    const civ = sim.civs[o];
    w.lang[i] = civ.lang;
    w.relig[i] = civ.relig;
  }
  // pockets of minority languages and faiths
  const pocket = (lat, lon, rDeg, fn) => {
    const i = cellAt(lat, lon);
    forDisc(i & (W - 1), i >> 10, rDeg * (W / 360), (j, t) => {
      if (!w.water[j] && (t < 0.75 || chance(0.5))) fn(j);
    });
  };
  for (const [name, lat, lon, r] of LANG_POCKETS) { const L = langByName.get(name); if (L) pocket(lat, lon, r, (j) => { w.lang[j] = L; }); }
  for (const [name, lat, lon, r] of RELIG_POCKETS) { const R = religByName.get(name); if (R) pocket(lat, lon, r, (j) => { w.relig[j] = R; }); }

  // technology from night lights per person
  const lit = new Float64Array(codes.length);
  for (const i of w.simList) lit[w.country[i]] += w.lights[i];
  for (let c = 1; c < codes.length; c++) {
    const civ = sim.civs[civOfCode[c]];
    if (!civ) continue;
    const row = info.get(codes[c]);
    const popM = row ? Math.max(0.05, row[2]) : 1;
    const score = Math.log10(1 + lit[c] / popM);
    civ.tech = 7.05 + Math.max(0, Math.min(1, (score - 1.3) / 1.5)) * 1.75;
    civ.era = Math.floor(civ.tech);
    for (const [t, name] of TECHS) if (t <= civ.tech) civ.lastTech = name;
  }

  // cities
  for (const [name, , , popK, iso, capital, gx, gy] of EARTH_CITIES) {
    const civ = sim.civs[civOfCode[codes.indexOf(iso)]];
    if (!civ) continue;
    let i = idx(gx, gy);
    if (w.water[i]) { i = landNear(w, i, 2); if (i < 0) continue; }
    if (w.cityAt[i] || w.biome[i] === B.ICE) continue;
    if (w.owner[i] !== civ.id) w.owner[i] = civ.id;
    const city = sim.foundCity(civ.id, i, name, !!capital);
    city.realPop = popK * 1000;
  }
  for (const civ of [...sim.alive()]) {
    if (civ.cities.length) continue;
    // a nation with no listed city: found one at its most fertile spot
    let best = -1, bf = -1;
    for (const i of w.simList) if (w.owner[i] === civ.id && w.fert[i] > bf) { bf = w.fert[i]; best = i; }
    if (best >= 0) { const c = sim.foundCity(civ.id, best, civ.base, true); c.realPop = 2e5; }
    else sim.civs[civ.id] = null;
  }
  cityDistances(sim);

  // population: start every nation at its real size, cities at their real sizes
  const ruralW = new Float64Array(MAXC), cityPop = new Float64Array(MAXC);
  for (const i of w.simList) if (w.owner[i] && !w.cityAt[i]) ruralW[w.owner[i]] += w.fert[i] * COSLAT[i >> 10];
  for (const c of sim.cities) if (c) cityPop[c.owner] += c.realPop;
  for (const civ of sim.alive()) {
    const row = info.get(civ.iso);
    const real = (row ? row[2] * 1e6 : 1e6) * 1.1; // GeoNames figures are ~2014; scale to 2025
    const s = Math.min(1, (0.85 * real) / Math.max(1, cityPop[civ.id]));
    const rural = Math.max(real * 0.15, real - cityPop[civ.id] * s);
    const era = ERAS[civ.era];
    const base = DENS_SCALE * era.dens;
    civ.kMul = Math.max(0.02, Math.min(30, rural / Math.max(1, base * ruralW[civ.id])));
    const cK = base * civ.kMul;
    const urban = era.urban * (civ.cities.length > 1 ? 1 : 0.7);
    for (const id of civ.cities) {
      const c = sim.cities[id];
      const fc = Math.max(0.05, w.fert[c.i] * COSLAT[c.y]) * cK * urban * (c.capital ? 1.6 : 1);
      sim.cityMul[id] = Math.max(0.02, Math.min(3000, (c.realPop * s - 400) / fc));
      w.pop[c.i] = c.realPop * s;
    }
  }
  sim.prepareCivParams();
  for (const i of w.simList) {
    const o = w.owner[i];
    if (w.cityAt[i]) continue;
    w.pop[i] = w.fert[i] * COSLAT[i >> 10] * (o ? sim.cK[o] : DENS_SCALE * 0.35) * (0.9 + rand() * 0.1);
  }
  // industry where the lights are
  for (const i of w.simList) {
    const o = w.owner[i];
    if (!o) continue;
    const civ = sim.civs[o];
    w.industry[i] = Math.min(1, (w.lights[i] / 255) * 1.3) * Math.max(0.3, (civ.tech - 6.5) / 2);
  }
  // alliances and old grudges
  for (const bloc of BLOCS) {
    const ids = bloc.split(' ').map((iso) => civOfCode[codes.indexOf(iso)]).filter((o) => o && sim.civs[o]);
    for (const a of ids) for (const b of ids) if (a !== b) { sim.allyM[a * MAXC + b] = 1; sim.setRelation(a, b, 60); }
  }
  for (const [a, b, v] of TENSIONS) {
    const A = civOfCode[codes.indexOf(a)], Bc = civOfCode[codes.indexOf(b)];
    if (A && Bc) sim.setRelation(A, Bc, v);
  }
  sim.cellPass();
  for (const civ of sim.alive()) { civ.pop = sim.sPop[civ.id]; civ.cells = sim.sCells[civ.id]; }
  recolorCivs(sim);
  markKnownTech(sim);
  sim.event('era', 'The year is 2025. Eight billion people, ~190 nations, and the CO₂ curve is still climbing.', -1, []);
  return sim;
}

// ------------------------------------------------------------------ others

async function emptyEarth() {
  const w = await makeEarthWorld();
  const sim = new Sim(w);
  sim.year = 1;
  tribalPopulation(sim, 0.5);
  return sim;
}

function randomWorld(type, s) {
  const w = generateWorld(type, s);
  const sim = new Sim(w);
  sim.year = 1;
  if (!w.simList.length) return sim;
  tribalPopulation(sim, 0.6);
  const n = type === 'archipelago' ? 14 : 12 + randInt(6);
  scatterTribes(sim, n, 30, 0.2, 0.6);
  // a few old faiths among the first peoples
  const civs = [...sim.alive()];
  for (let k = 0; k < 3 && civs.length; k++) {
    const civ = pick(civs);
    const R = newReligion(sim, names.religionName(civ.style), null, 0, 0.3 + rand() * 0.3, sim.cities[civ.capital].i);
    civ.relig = R.id;
    const cap = sim.cities[civ.capital];
    forDisc(cap.x, cap.y, 6, (j) => { if (!w.water[j]) w.relig[j] = R.id; });
  }
  markKnownTech(sim);
  sim.event('era', `A new world, ${w.name}, stirs with life.`, -1, []);
  return sim;
}

export async function loadScenario(id, s = (Math.random() * 1e9) | 0) {
  seed(s);
  let sim;
  if (id === 'ancient') sim = await ancientEarth();
  else if (id === 'modern') sim = await modernEarth();
  else if (id === 'sandbox') sim = await emptyEarth();
  else sim = randomWorld(MAP_TYPES[id] ? id : 'continents', s);
  sim.scenario = id;
  sim.seed = s;
  // Earth's own eras follow the calendar; other worlds start their history clock from their leaders
  if (id === 'ancient' || id === 'modern') sim.paceYear = sim.year;
  return sim;
}

