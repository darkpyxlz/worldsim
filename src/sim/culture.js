import { W, forDisc } from '../world/world.js';
import { rand, chance, pick, weightedPick } from '../core/rng.js';
import { hsl } from '../core/util.js';
import { FAMILIES } from '../data/earth-meta.js';
import * as names from './names.js';

export function newLanguage(sim, name, family, style, parent = 0, hue = null) {
  const id = sim.langs.length;
  const p = parent ? sim.langs[parent] : null;
  let h, s, l;
  if (p) { h = p.hue + (rand() - 0.5) * 22; s = Math.min(0.9, Math.max(0.35, p.sat + (rand() - 0.5) * 0.2)); l = Math.min(0.7, Math.max(0.32, p.lit + (rand() - 0.5) * 0.18)); }
  else {
    h = hue ?? (FAMILIES[family] ? FAMILIES[family][0] + (rand() - 0.5) * 14 : rand() * 360);
    s = 0.45 + rand() * 0.4; l = 0.38 + rand() * 0.26;
  }
  const L = { id, name, family, style, parent, founded: sim.year, hue: h, sat: s, lit: l, color: hsl(h, s, l) };
  sim.langs.push(L);
  return L;
}

export function newReligion(sim, name, color, parent = 0, zeal = 0.5, cell = -1) {
  const id = sim.religs.length;
  const R = { id, name, color: color || hsl(rand() * 360, 0.6 + rand() * 0.3, 0.45 + rand() * 0.15), parent, founded: sim.year, zeal, cell };
  sim.religs.push(R);
  sim.religZeal[id] = zeal;
  return R;
}

function uniqueLangName(sim, base) {
  let name = base;
  const taken = (n) => sim.langs.some((l) => l && l.name === n);
  if (taken(name)) name = pick(['New ', 'Middle ', 'High ', 'Low ', 'Southern ', 'Northern ']) + base;
  if (taken(name)) name = names.adjective(names.word(sim.langs.find((l) => l && l.name === base)?.style || 'latin', 2, 2));
  return name;
}

/** A realm's dialect becomes its own language, a child of the old one. */
export function branchLanguage(sim, civ) {
  const parent = sim.langs[civ.lang];
  if (!parent || sim.langs.length > 60000) return null;
  const L = newLanguage(sim, uniqueLangName(sim, civ.adj), parent.family, names.mutateStyle(parent.style), parent.id);
  const w = sim.world;
  const list = w.simList;
  const o = civ.id, old = parent.id;
  for (let k = 0; k < list.length; k++) { const i = list[k]; if (w.owner[i] === o && w.lang[i] === old) w.lang[i] = L.id; }
  civ.lang = L.id;
  civ.style = L.style;
  if (civ.cells > 150) sim.event('culture', `${L.name} splits from ${parent.name} as a language of its own.`, -1, [o]);
  return L;
}

export function foundReligion(sim, civ, cell, name) {
  const R = newReligion(sim, name || names.religionName(civ.style), null, 0, 0.35 + rand() * 0.5, cell);
  const w = sim.world;
  forDisc(cell & (W - 1), cell >> 10, 2.5, (j) => { if (!w.water[j]) w.relig[j] = R.id; });
  if (chance(0.65) || !civ.relig) civ.relig = R.id;
  const city = sim.cities[w.cityAt[cell]];
  sim.event('religion', `${R.name} is founded${city ? ' in ' + city.name : ''} (${civ.base}).`, cell, [civ.id]);
  sim.fx('holy', cell, { color: R.color });
  return R;
}

export function updateCulture(sim) {
  const w = sim.world;
  const civs = [...sim.alive()];
  if (!civs.length) return;
  // languages drift apart: long-lived realms sharing a tongue with others grow their own
  if (sim.laws.languages && sim.year % 25 === 0) {
    const speakers = new Map();
    for (const c of civs) speakers.set(c.lang, (speakers.get(c.lang) || 0) + 1);
    for (const c of civs) {
      const age = sim.year - (c.langSince ?? c.founded);
      if (age < 250 || c.cells < 40) continue;
      if ((speakers.get(c.lang) > 1 && chance(0.25)) || (age > 700 && chance(0.12))) {
        speakers.set(c.lang, speakers.get(c.lang) - 1);
        branchLanguage(sim, c);
        c.langSince = sim.year;
      }
    }
  }
  if (!sim.laws.religions) return;
  // prophets
  const eraBoost = sim.maxEra >= 2 && sim.maxEra <= 5 ? 1.6 : sim.maxEra >= 7 ? 0.25 : 0.7;
  if (chance(0.004 * eraBoost)) {
    const civ = weightedPick(civs.filter((c) => c.era >= 1 && c.cities.length), (c) => Math.sqrt(c.pop));
    if (civ) {
      const city = sim.cities[sim.largestCity(civ)];
      if (city) foundReligion(sim, civ, city.i);
    }
  }
  // state conversions: realms adopt the faith most of their people follow
  if (sim.year % 10 === 0) {
    for (const c of civs) {
      if (c.religShare < 0.35 && c.cells > 10 && chance(0.25)) {
        const counts = new Map();
        const list = w.simList;
        for (let t = 0; t < 400; t++) {
          const i = list[(rand() * list.length) | 0];
          if (w.owner[i] === c.id && w.relig[i]) counts.set(w.relig[i], (counts.get(w.relig[i]) || 0) + w.pop[i]);
        }
        let best = 0, bv = 0;
        for (const [r, v] of counts) if (v > bv) { bv = v; best = r; }
        if (best && best !== c.relig && sim.religs[best]) {
          c.relig = best;
          if (c.cells > 80) sim.event('religion', `${c.base} adopts ${sim.religs[best].name} as its faith.`, -1, [c.id]);
        }
      }
    }
  }
  // schisms in widespread faiths
  if (sim.year % 40 === 0) {
    const followers = new Map();
    for (const c of civs) if (c.relig) { if (!followers.has(c.relig)) followers.set(c.relig, []); followers.get(c.relig).push(c); }
    for (const [rid, cs] of followers) {
      if (cs.length < 4 || !chance(0.1)) continue;
      const civ = pick(cs);
      const parent = sim.religs[rid];
      if (!parent || /Secular/.test(parent.name)) continue;
      const child = newReligion(sim, names.schismName(parent.name), null, rid, Math.min(0.9, parent.zeal + 0.1));
      const list = w.simList;
      for (let k = 0; k < list.length; k++) { const i = list[k]; if (w.owner[i] === civ.id && w.relig[i] === rid) w.relig[i] = child.id; }
      civ.relig = child.id;
      sim.event('religion', `Schism! ${child.name} breaks from ${parent.name} in ${civ.base}.`, -1, [civ.id]);
    }
  }
  // secular modern societies
  if (sim.laws.secularism && sim.maxEra >= 8) {
    let sec = sim.religs.find((r) => r && r.name === 'Secular');
    const list = w.simList;
    for (let t = 0; t < 600; t++) {
      const i = list[(rand() * list.length) | 0];
      const c = sim.civs[w.owner[i]];
      if (!c || c.era < 8 || !chance(0.06 * (c.era - 7))) continue;
      if (!sec) sec = newReligion(sim, 'Secular', [170, 175, 185], 0, 0.15);
      w.relig[i] = sec.id;
    }
  }
}
