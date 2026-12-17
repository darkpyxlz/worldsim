// Catastrophes, natural and divine.
import { W, H, N, LAT, idx, forDisc, forNeighbors, dist2 } from '../world/world.js';
import { B } from '../world/biomes.js';
import { setBiome } from '../world/climate.js';
import { rand, randInt, chance, pick, weightedPick } from '../core/rng.js';
import { fmtPop } from '../core/util.js';
import * as names from './names.js';

const xy = (i) => [i & (W - 1), i >> 10];

/** "near Rome (Latin Empire)", "in Gaul", "in the wilds", "at sea". */
export function placeLabel(sim, i) {
  const w = sim.world;
  const [x, y] = xy(i);
  let best = null, bd = 18 * 18;
  for (let k = 1; k < sim.cities.length; k++) {
    const c = sim.cities[k];
    if (!c) continue;
    const d = dist2(c.x, c.y, x, y);
    if (d < bd) { bd = d; best = c; }
  }
  if (best) return (bd <= 2 ? 'at ' : 'near ') + best.name;
  const civ = sim.civAt(i);
  if (civ) return 'in ' + civ.base;
  return w.water[i] ? 'at sea' : 'in the wilds';
}

/** Generic radial damage. t runs 0 (centre) to 1 (edge). Returns people killed. */
function blast(sim, x, y, r, o) {
  const w = sim.world;
  let deaths = 0;
  let rebuild = false;
  forDisc(x, y, r, (j, t) => {
    if (w.water[j]) return;
    const k = (o.kill || 0) * (1 - t * t);
    deaths += w.pop[j] * k;
    w.pop[j] *= 1 - k;
    if (o.scorch) w.scorch[j] = Math.max(w.scorch[j], o.scorch * (1 - t * 0.7));
    if (o.blight) w.blight[j] = Math.max(w.blight[j], o.blight * (1 - t * 0.6));
    if (o.pollution) w.pollution[j] = Math.min(1.5, w.pollution[j] + o.pollution * (1 - t));
    if (o.forest) w.forest[j] *= 1 - o.forest * (1 - t);
    if (o.industry) w.industry[j] *= 1 - o.industry * (1 - t);
    const c = w.cityAt[j];
    if (c) {
      if (t < (o.cityKill || 0)) { deaths += w.pop[j]; w.pop[j] = 0; sim.destroyCity(c, o.cause); }
      else if (o.cityHurt) { deaths += w.pop[j] * o.cityHurt * (1 - t); w.pop[j] *= 1 - o.cityHurt * (1 - t); }
    }
    if (o.waste && t < o.waste && w.biome[j] !== B.ICE) {
      rebuild = setBiome(w, j, B.WASTE) || rebuild;
      w.forest[j] = 0;
    }
  });
  if (rebuild) w.refreshLand(false);
  return deaths;
}

function nearOcean(w, i, r) {
  let wet = false;
  forDisc(i & (W - 1), i >> 10, r, (j) => { if (w.ocean[j]) wet = true; });
  return wet;
}

const toll = (d) => (d >= 1000 ? ` ${fmtPop(d)} dead.` : '');

/** Log a disaster. Natural ones that strike only the wilds stay out of the chronicle. */
function report(sim, text, i, deaths = 0) {
  const o = sim.world.owner[i];
  if (sim.natural && !o && deaths < 2e4) return null;
  const e = sim.event('disaster', text, i, o ? [o] : []);
  e.deaths = deaths;
  return e;
}

// ------------------------------------------------------------------ the big ones

export function nukeAt(sim, x, y) {
  const deaths = blast(sim, x, y, 4.5, {
    kill: 0.95, scorch: 1, pollution: 1.2, forest: 0.9, industry: 0.9, waste: 0.4, cityKill: 0.35,
    cause: 'obliterated by a nuclear blast',
  });
  sim.forcing -= 0.25;
  sim.fx('nuke', idx(x, y), { r: 6 });
  sim.lastToll = deaths;
  return deaths;
}

export function meteorAt(sim, x, y, size = 1) {
  const w = sim.world;
  const i = idx(x, y);
  const r = [0, 3.5, 9, 24][size];
  const where = placeLabel(sim, i);
  let deaths = 0;
  if (w.water[i]) {
    deaths += tsunamiAt(sim, x, y, 6 + size * 3, true);
  }
  deaths += blast(sim, x, y, r, {
    kill: size >= 2 ? 1 : 0.85, scorch: 1, forest: 1, industry: 1, waste: size >= 2 ? 0.5 : 0.35, cityKill: 0.55,
    cause: 'wiped out by a meteor',
  });
  if (size >= 2) deaths += blast(sim, x, y, r * 2.2, { kill: 0.35, scorch: 0.7, forest: 0.6, cityHurt: 0.5 });
  sim.forcing -= [0, 0.05, 1.5, 7][size];
  if (size >= 3) {
    // impact winter: crops fail worldwide
    const list = w.simList;
    for (let k = 0; k < list.length; k++) { const j = list[k]; w.blight[j] = Math.max(w.blight[j], 0.55 + rand() * 0.25); }
  }
  sim.fx('meteor', i, { r: r * (size >= 2 ? 2.2 : 1) });
  const label = ['', 'A meteor', 'A huge asteroid', 'A planet-killer asteroid'][size];
  report(sim, `${label} strikes ${where}!${toll(deaths)}`, i, deaths);
  return deaths;
}

export function quakeAt(sim, x, y, mag = 6 + rand() * rand() * 3.2) {
  const w = sim.world;
  const i = idx(x, y);
  const r = (mag - 5) * 3.2;
  let deaths = 0;
  forDisc(x, y, r, (j, t) => {
    if (w.water[j]) return;
    const civ = sim.civAt(j);
    const fragile = civ ? (civ.era >= 7 ? 0.35 : civ.era >= 5 ? 0.7 : 1) : 1;
    const k = 0.012 * (mag - 5) * (mag - 5) * (1 - t) * fragile;
    const c = w.cityAt[j];
    const kk = c ? k * 2.5 : k;
    deaths += w.pop[j] * kk;
    w.pop[j] *= 1 - kk;
    w.industry[j] *= 1 - k;
    if (c && t < 0.3 && mag > 8.3 && fragile >= 1 && !sim.cities[c].capital && chance(0.3)) sim.destroyCity(c, 'reduced to rubble by an earthquake');
  });
  if (mag >= 7.4 && nearOcean(w, i, 3)) deaths += tsunamiAt(sim, x, y, mag, true);
  sim.fx('quake', i, { r });
  report(sim, `A magnitude ${mag.toFixed(1)} earthquake strikes ${placeLabel(sim, i)}.${toll(deaths)}`, i, deaths);
  return deaths;
}

export function tsunamiAt(sim, x, y, power = 8, silent = false) {
  const w = sim.world;
  const i = idx(x, y);
  const r = power * 2.2;
  let deaths = 0;
  forDisc(x, y, r, (j, t) => {
    if (w.water[j] || !nearOcean(w, j, 2)) return;
    const k = 0.45 * (1 - t);
    deaths += w.pop[j] * k;
    w.pop[j] *= 1 - k;
    w.scorch[j] = Math.max(w.scorch[j], 0.35 * (1 - t));
    w.forest[j] *= 1 - 0.4 * (1 - t);
    const c = w.cityAt[j];
    if (c && t < 0.35 && w.pop[j] < 3000 && chance(0.5)) sim.destroyCity(c, 'washed away by a tsunami');
  });
  sim.fx('tsunami', i, { r });
  if (!silent) report(sim, `A tsunami crashes ashore ${placeLabel(sim, i)}.${toll(deaths)}`, i, deaths);
  return deaths;
}

export function volcanoAt(sim, x, y, vei = 4 + rand() * 3) {
  const w = sim.world;
  const i = idx(x, y);
  if (w.water[i]) return 0;
  const lavaR = vei >= 6.2 ? 2.6 : vei >= 5 ? 1.8 : 1.2;
  let rebuild = false;
  forDisc(x, y, lavaR, (j) => {
    if (w.water[j]) return;
    const c = w.cityAt[j];
    if (c) sim.destroyCity(c, 'buried by lava');
    w.owner[j] = 0; w.pop[j] = 0; w.forest[j] = 0; w.fire[j] = 0;
    rebuild = setBiome(w, j, B.LAVA) || rebuild;
    sim.lava.push(j, sim.year + 12 + randInt(25));
  });
  w.elev[i] = Math.max(w.elev[i], 0) + 250 + vei * 80;
  w.computeShade(x - 3, y - 3, x + 3, y + 3);
  if (rebuild) w.refreshLand(false);
  const deaths = blast(sim, x, y, lavaR * 2.5 + vei * 1.2, { kill: 0.18, scorch: 0.6, blight: 0.45, forest: 0.4, cityHurt: 0.3 });
  sim.forcing -= Math.max(0, vei - 4.5) * 0.45;
  sim.fx('volcano', i, { r: lavaR * 2.5 + vei });
  report(sim, `A volcano erupts ${placeLabel(sim, i)}${vei >= 6.5 ? ' — ash darkens the skies' : ''}.${toll(deaths)}`, i, vei >= 6.5 ? 1e9 : deaths);
  return deaths;
}

export function fireAt(sim, x, y, silent = false, budget = 300) {
  const w = sim.world;
  const i = idx(x, y);
  let lit = 0;
  sim.fireBudget = (sim.fireBudget || 0) + budget; // how many more cells the flames may still reach
  forDisc(x, y, 1.6, (j) => { if (!w.water[j] && w.forest[j] > 0.08 && !w.fire[j]) { w.fire[j] = 3; sim.fires.push(j); lit++; } });
  if (!lit && !w.water[i]) { w.fire[i] = 2; sim.fires.push(i); lit++; }
  if (lit && !silent) report(sim, `A wildfire breaks out ${placeLabel(sim, i)}.`, i);
  return lit;
}

export function floodAt(sim, x, y) {
  const w = sim.world;
  const i0 = idx(x, y);
  // find the biggest river nearby and flood its valley
  let best = -1, bf = 0;
  forDisc(x, y, 7, (j) => { if (!w.water[j] && w.river[j] > bf) { bf = w.river[j]; best = j; } });
  if (best < 0) return 0;
  const lim = Math.max(w.riverMin * 0.25, bf * 0.08);
  const q = [best];
  const seen = new Set(q);
  let deaths = 0;
  for (let h = 0; h < q.length && q.length < 500; h++) {
    const c = q[h];
    const [cx, cy] = xy(c);
    if (dist2(cx, cy, x, y) > 14 * 14) continue;
    forNeighbors(c, (j) => {
      if (seen.has(j) || w.water[j]) return;
      seen.add(j);
      if (w.river[j] > lim) q.push(j);
      else if (w.river[c] > lim && w.elev[j] < w.elev[c] + 150) q.push(j);
    });
  }
  for (const j of q) {
    if (!w.flood[j]) sim.floods.push(j);
    w.flood[j] = 2 + randInt(3);
    w.blight[j] = Math.max(w.blight[j], 0.35);
    deaths += w.pop[j] * 0.04;
    w.pop[j] *= 0.96;
    if (w.cityAt[j]) { deaths += w.pop[j] * 0.06; w.pop[j] *= 0.94; }
  }
  sim.fx('flood', best, { r: 6 });
  report(sim, `Great floods ${placeLabel(sim, best).replace(/^at /, 'in ')}.${toll(deaths)}`, best, deaths);
  return deaths;
}

export function famineAt(sim, x, y, r = 9) {
  const w = sim.world;
  const i = idx(x, y);
  forDisc(x, y, r, (j, t) => { if (!w.water[j]) w.blight[j] = Math.max(w.blight[j], 0.7 * (1 - t * 0.5)); });
  sim.fx('famine', i, { r });
  report(sim, `Crops fail and famine grips the land ${placeLabel(sim, i)}.`, i);
}

const STORM_NAMES = ['Ava', 'Boris', 'Celia', 'Dorian', 'Esme', 'Felix', 'Gaia', 'Hugo', 'Iris', 'Jonas', 'Kira',
  'Leon', 'Maya', 'Nestor', 'Opal', 'Pavel', 'Quinn', 'Rosa', 'Soren', 'Tara', 'Umar', 'Vera', 'Wren', 'Yuri', 'Zola'];

export function stormAt(sim, x, y, power = 1 + rand() * 2) {
  const lat = LAT[y];
  const s = {
    x, y, vx: -(1.5 + rand() * 2), vy: (lat >= 0 ? -1 : 1) * (0.4 + rand() * 0.6),
    life: 7 + randInt(6), power, name: STORM_NAMES[sim.stormSeq++ % STORM_NAMES.length],
  };
  sim.storms.push(s);
  report(sim, `Hurricane ${s.name} forms ${placeLabel(sim, idx(x, y))}.`, idx(x, y));
  return s;
}

// ------------------------------------------------------------------ plagues

const PLAGUE_KINDS = ['Plague', 'Fever', 'Pox', 'Flu', 'Sickness', 'Blight', 'Death', 'Cough'];
const PLAGUE_ADJ = ['Black', 'Red', 'Grey', 'Sweating', 'Great', 'Pale', 'Yellow', 'Spotted', 'Weeping', 'Silent'];

export function plagueAt(sim, civId, name) {
  const civ = sim.civs[civId];
  if (!civ) return null;
  for (const pl of sim.plagues) if (pl.civs.has(civId)) return pl;
  const pl = {
    name: name || (chance(0.5) ? `${pick(PLAGUE_ADJ)} ${pick(PLAGUE_KINDS)}` : `${civ.adj} ${pick(PLAGUE_KINDS)}`),
    lethality: 0.03 + rand() * 0.08, infectious: 0.25 + rand() * 0.45, duration: 3 + randInt(5),
    civs: new Map([[civId, 0]]), immune: new Map(), deaths: 0, start: sim.year,
  };
  sim.plagues.push(pl);
  const cap = sim.cities[civ.capital];
  sim.event('plague', `The ${pl.name} breaks out in ${civ.base}!`, cap ? cap.i : -1, [civId]);
  if (cap) sim.fx('plague', cap.i, { r: 8 });
  return pl;
}

function updatePlagues(sim) {
  sim.cPlague.fill(0);
  for (const pl of sim.plagues.slice()) {
    for (const [o, age] of [...pl.civs]) {
      const civ = sim.civs[o];
      if (!civ) { pl.civs.delete(o); continue; }
      if (age > pl.duration) { pl.civs.delete(o); pl.immune.set(o, sim.year); continue; }
      const curve = Math.sin((Math.PI * (age + 0.5)) / (pl.duration + 1));
      const care = civ.era >= 8 ? 0.08 : civ.era >= 7 ? 0.15 : civ.era >= 6 ? 0.45 : 1;
      const m = pl.lethality * curve * care;
      sim.cPlague[o] = Math.max(sim.cPlague[o], m);
      pl.deaths += civ.pop * m;
      pl.civs.set(o, age + 1);
      const caught = (k) => !pl.civs.has(k) && !(pl.immune.has(k) && sim.year - pl.immune.get(k) < 60) && sim.civs[k];
      for (const nb of civ.neighbors) if (caught(nb) && chance(pl.infectious * 0.45)) pl.civs.set(nb, 0);
      // trade routes carry disease across the sea
      if (civ.era >= 2 && chance(pl.infectious * (civ.era >= 6 ? 0.3 : 0.1))) {
        const k = 1 + randInt(sim.civs.length - 1);
        if (caught(k) && sim.civs[k].era >= 2) pl.civs.set(k, 0);
      }
    }
    if (pl.civs.size === 0) {
      sim.plagues.splice(sim.plagues.indexOf(pl), 1);
      if (pl.deaths > 1e4) sim.event('plague', `The ${pl.name} finally burns out, having killed ${fmtPop(pl.deaths)}.`, -1, []);
    }
  }
}

// ------------------------------------------------------------------ ongoing events

function updateFires(sim) {
  const w = sim.world;
  const heat = 1 + Math.max(0, w.tempAnomaly) * 0.12;
  let cur = sim.fires;
  if (!cur.length) { sim.fireBudget = 0; return; }
  for (let step = 0; step < 3 && cur.length; step++) {
    const next = [];
    for (const i of cur) {
      if (!w.fire[i]) continue;
      const f = w.forest[i];
      w.pop[i] *= 0.93;
      w.scorch[i] = Math.max(w.scorch[i], 0.2);
      w.forest[i] = f * 0.25;
      const c = w.cityAt[i];
      if (c && chance(0.02)) { const civ = sim.civs[sim.cities[c].owner]; if (!civ || civ.era < 4) sim.destroyCity(c, 'burned to the ground'); }
      if (sim.fireBudget > 0) {
        forNeighbors(i, (j) => {
          if (w.fire[j] || w.water[j] || sim.fireBudget <= 0) return;
          const b = w.biome[j];
          const wet = b === B.JUNGLE || b === B.SWAMP ? 0.35 : b === B.TAIGA ? 0.8 : 1;
          if (rand() < w.forest[j] * 0.6 * wet * heat) { w.fire[j] = 3; next.push(j); sim.fireBudget--; }
        });
      }
      if (--w.fire[i] > 0) next.push(i);
    }
    cur = next;
  }
  sim.fires = cur;
}

function updateFloods(sim) {
  const w = sim.world;
  const keep = [];
  for (const i of sim.floods) {
    if (w.flood[i] > 0 && --w.flood[i] > 0) { keep.push(i); w.pop[i] *= 0.98; }
  }
  sim.floods = keep;
}

function updateLava(sim) {
  const w = sim.world;
  const L = sim.lava;
  if (!L.length) return;
  let rebuild = false;
  const keep = [];
  for (let k = 0; k < L.length; k += 2) {
    const i = L[k], until = L[k + 1];
    if (w.biome[i] !== B.LAVA) continue;
    if (sim.year >= until) rebuild = setBiome(w, i, B.WASTE) || rebuild;
    else keep.push(i, until);
  }
  sim.lava = keep;
  if (rebuild) w.refreshLand(false);
}

function updateStorms(sim) {
  const w = sim.world;
  for (const s of sim.storms.slice()) {
    s.x += s.vx; s.y += s.vy;
    s.vx += 0.35; // recurve eastward as they head poleward
    s.vy *= 1.08;
    s.life--;
    const x = Math.round(s.x) & (W - 1), y = Math.round(s.y);
    if (y < 2 || y > H - 3 || s.life <= 0) { sim.storms.splice(sim.storms.indexOf(s), 1); continue; }
    const i = idx(x, y);
    if (!w.water[i]) {
      s.life -= 2;
      if (!s.landed && w.owner[i]) { s.landed = true; report(sim, `Hurricane ${s.name} makes landfall ${placeLabel(sim, i)}.`, i); }
    }
    const r = 2.5 + s.power;
    forDisc(x, y, r, (j, t) => {
      if (w.water[j]) return;
      const k = 0.02 * s.power * (1 - t);
      w.pop[j] *= 1 - k;
      w.forest[j] *= 1 - k * 2;
      if (w.cityAt[j]) w.pop[j] *= 1 - k;
    });
  }
}

// ------------------------------------------------------------------ randomness

function tectonicCells(w) {
  if (w._tecVersion === w.terrainVersion && w._tec) return w._tec;
  const out = [];
  for (let i = 0; i < N; i += 3) {
    if (w.water[i] || w.biome[i] === B.ICE) continue;
    const e = w.elev[i];
    let hot = e > 1400;
    if (!hot && w.isCoastal(i)) {
      forDisc(i & (W - 1), i >> 10, 4, (j) => { if (w.elev[j] < -3200) hot = true; });
    }
    if (hot) out.push(i);
  }
  w._tec = out;
  w._tecVersion = w.terrainVersion;
  return out;
}

function randomLand(w, test, tries = 60) {
  const list = w.simList;
  for (let t = 0; t < tries; t++) {
    const i = list[randInt(list.length)];
    if (test(i)) return i;
  }
  return -1;
}

export function randomDisaster(sim, kind) {
  const w = sim.world;
  if (!w.simList.length) return;
  const at = (i) => xy(i);
  switch (kind) {
    case 'quake': {
      const tec = tectonicCells(w);
      if (tec.length) quakeAt(sim, ...at(tec[randInt(tec.length)]));
      break;
    }
    case 'volcano': {
      const tec = tectonicCells(w);
      const i = tec.length ? tec[randInt(tec.length)] : -1;
      if (i >= 0) volcanoAt(sim, ...at(i), 3.8 + rand() * rand() * 3.4);
      break;
    }
    case 'meteor': {
      const i = randInt(N);
      meteorAt(sim, ...at(i), chance(0.04) ? 2 : 1);
      break;
    }
    case 'fire': {
      const i = randomLand(w, (j) => w.forest[j] > 0.35 && w.biome[j] !== B.JUNGLE && w.biome[j] !== B.SWAMP);
      if (i >= 0) fireAt(sim, ...at(i), !w.owner[i] && chance(0.7));
      break;
    }
    case 'flood': {
      const i = randomLand(w, (j) => w.river[j] > w.riverMin * 4 && w.pop[j] > 50);
      if (i >= 0) floodAt(sim, ...at(i));
      break;
    }
    case 'famine': {
      const i = randomLand(w, (j) => w.owner[j] && w.pop[j] > 200);
      if (i >= 0) famineAt(sim, ...at(i));
      break;
    }
    case 'storm': {
      for (let t = 0; t < 50; t++) {
        const y = randInt(H);
        const lat = Math.abs(LAT[y]);
        if (lat < 8 || lat > 26) continue;
        const x = randInt(W);
        const i = idx(x, y);
        if (w.ocean[i] && w.elev[i] < -1000) { stormAt(sim, x, y); break; }
      }
      break;
    }
    case 'plague': {
      const civs = [...sim.alive()].filter((c) => c.cities.length > 1);
      const civ = weightedPick(civs, (c) => Math.sqrt(c.pop) * (c.era >= 1 && c.era <= 5 ? 1.5 : 0.5));
      if (civ) plagueAt(sim, civ.id);
      break;
    }
  }
}

export function updateDisasters(sim) {
  const L = sim.laws, w = sim.world;
  const rate = L.disasterRate;
  const heat = Math.max(0, w.tempAnomaly);
  if (L.disasters && rate > 0) {
    sim.natural = true;
    if (L.quakes && chance(0.02 * rate)) randomDisaster(sim, 'quake');
    if (L.volcanoes && chance(0.008 * rate)) randomDisaster(sim, 'volcano');
    if (L.meteors && chance(0.0015 * rate)) randomDisaster(sim, 'meteor');
    if (L.fires && chance((0.06 + heat * 0.04) * rate)) randomDisaster(sim, 'fire');
    if (L.floods && chance(0.025 * rate)) randomDisaster(sim, 'flood');
    if (L.storms && chance((0.04 + heat * 0.03) * rate)) randomDisaster(sim, 'storm');
    if (chance((0.008 + (w.tempAnomaly < -0.8 ? 0.03 : 0)) * rate)) randomDisaster(sim, 'famine');
    sim.natural = false;
  }
  if (L.plagues && chance(0.007 * Math.max(0.2, rate) * (sim.maxEra >= 7 ? 0.4 : 1))) randomDisaster(sim, 'plague');
  if (sim.fires.length) updateFires(sim);
  if (sim.floods.length) updateFloods(sim);
  if (sim.lava.length) updateLava(sim);
  if (sim.storms.length) updateStorms(sim);
  updatePlagues(sim);
}

export function newPlagueName(style) {
  return `${names.word(style, 1, 2)} ${pick(PLAGUE_KINDS)}`;
}
