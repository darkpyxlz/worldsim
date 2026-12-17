import { W, H, N, COSLAT, LAT, idx, dist2, forNeighbors, forDisc } from '../world/world.js';
import { B, BIOME_HAB, BIOME_FOREST } from '../world/biomes.js';
import { ERAS, MAX_ERA, DENS_SCALE, TECHS, RES, INDUSTRY_LEVEL, MAXC, paceTech, paceYear } from './tables.js';
import { rand, randInt, chance, pick, weightedPick } from '../core/rng.js';
import { nextCivColor, fmtYear } from '../core/util.js';
import * as names from './names.js';
import { resolveFronts, updateWars, declareWar, endWar, atWar } from './war.js';
import { updateCulture, branchLanguage, newLanguage } from './culture.js';
import { updateEnvironment } from './env.js';
import { updateDisasters } from './disasters.js';
import { HISTORICAL } from '../data/earth-meta.js';

export { MAXC };

export const DEFAULT_LAWS = {
  autoWar: true, peace: true, rebellion: true, expansion: true, colonization: true, newCivs: true,
  techProgress: true, religions: true, languages: true, plagues: true, climate: true, seaLevel: true,
  disasters: true, quakes: true, volcanoes: true, meteors: true, fires: true, floods: true, storms: true,
  historicalNames: true, nukes: true, secularism: true, alliances: true,
  warFreq: 1, techSpeed: 1, disasterRate: 1, growth: 1,
};

const RES_ERA = new Uint8Array(RES.map((r) => (r ? r.era : 99)));
const RES_DIRTY = new Float32Array(RES.map((r) => (r ? r.dirty : 0)));
const RES_VALUE = new Float32Array(RES.map((r) => (r ? r.value : 0)));
export const WEALTH_PER_PERSON = 400;

/** A fixed per-pair bias (±12) so some neighbours are natural friends and others old rivals. */
const pairBias = (a, b) => ((Math.imul(a * 7919 + b * 104729, 0x9e3779b1) >>> 24) / 255 - 0.5) * 24;

export class Sim {
  constructor(world) {
    this.world = world;
    this.year = -4000;
    this.tickNo = 1;
    this.laws = { ...DEFAULT_LAWS };
    this.civs = new Array(MAXC).fill(null);
    this.cities = [null];
    this.freeCities = [];
    this.langs = [null];
    this.religs = [null];
    this.wars = [];
    this.plagues = [];
    this.storms = [];
    this.stormSeq = 0;
    this.fires = [];
    this.floods = [];
    this.lava = [];
    this.log = [];
    this.stats = [];
    this.effects = [];
    this.co2 = 280;
    this.forcing = 0;
    this.godTemp = 0;
    this.emissions = 0;
    this.maxEra = 0;
    this.usedHistorical = new Set();
    this.listeners = [];
    this.techFirsts = new Set();
    this.eraYears = [];
    this.paceYear = null; // position on the history clock (see tables.js); set on first use
    this.paceMul = 1;

    const f32 = () => new Float32Array(MAXC), f64 = () => new Float64Array(MAXC);
    this.cK = f32(); this.cUrban = f32(); this.cExpand = f32(); this.cAssim = f32(); this.cConv = f32();
    this.cInd = f32(); this.cPollute = f32(); this.cPlague = f32(); this.cPower = f32();
    this.cRange = new Uint8Array(MAXC); this.cEra = new Uint8Array(MAXC); this.cWarFlag = new Uint8Array(MAXC);
    this.cLang = new Uint16Array(MAXC); this.cRelig = new Uint16Array(MAXC);
    this.sPop = f64(); this.sCells = f64(); this.sWealth = f64(); this.sInd = f64(); this.sLangOk = f64();
    this.sReligOk = f64(); this.sRes = f64(); this.sX = f64(); this.sY = f64(); this.sXs = f64(); this.sXc = f64();
    this.candCell = new Int32Array(MAXC); this.candScore = f32();
    this.border = new Uint16Array(MAXC * MAXC);
    this.borderTouched = [];
    this.warM = new Uint8Array(MAXC * MAXC);
    this.allyM = new Uint8Array(MAXC * MAXC);
    this.opinion = new Float32Array(MAXC * MAXC);
    this.truce = new Int32Array(MAXC * MAXC).fill(-99999);
    this.front = new Int32Array(1 << 18);
    this.frontAtt = new Uint16Array(1 << 18);
    this.nFront = 0;
    this.langPop = new Float64Array(65536);
    this.religPop = new Float64Array(65536);
    this.religZeal = new Float32Array(65536);
    this.tmp = new Int32Array(N);
    this.cityMul = new Float32Array(65536).fill(1);
  }

  // ---------------------------------------------------------------- helpers
  on(fn) { this.listeners.push(fn); }

  event(type, text, cell = -1, civs = []) {
    const e = { year: this.year, type, text, cell, civs };
    this.log.push(e);
    if (this.log.length > 600) this.log.splice(0, this.log.length - 600);
    for (const fn of this.listeners) fn(e);
    return e;
  }

  fx(kind, cell, extra = {}) {
    if (this.effects.length < 400) this.effects.push({ kind, cell, t: 0, ...extra });
  }

  *alive() {
    for (let i = 1; i < MAXC; i++) if (this.civs[i]) yield this.civs[i];
  }

  civAt(i) {
    const o = this.world.owner[i];
    return o ? this.civs[o] : null;
  }

  civName(c) {
    if (!c) return 'Wilderness';
    return (names.GOVS[c.gov] || names.GOVS.kingdom)(c.base, c.adj);
  }

  relation(a, b) { return this.opinion[a * MAXC + b]; }
  setRelation(a, b, v) {
    v = Math.max(-100, Math.min(100, v));
    this.opinion[a * MAXC + b] = v; this.opinion[b * MAXC + a] = v;
  }
  allied(a, b) { return this.allyM[a * MAXC + b] === 1; }

  // ---------------------------------------------------------------- creation
  createCiv(opts) {
    let id = 0;
    for (let k = 1; k < MAXC; k++) if (!this.civs[k]) { id = k; break; }
    if (!id) return null;
    const lang = opts.lang || 0;
    const style = opts.style || (lang && this.langs[lang] ? this.langs[lang].style : pick(names.STYLE_NAMES));
    const base = opts.name || names.realmName(style);
    const civ = {
      id, base, adj: opts.adj || names.adjective(base), gov: opts.gov || 'chiefdom',
      color: opts.color || nextCivColor(), style, lang, relig: opts.relig || 0,
      tech: opts.tech ?? 0.2, era: 0, capital: 0, cities: [], founded: this.year,
      stability: opts.stability ?? 0.8, aggression: opts.aggression ?? 0.2 + rand() * 0.8,
      expansionist: opts.expansionist ?? 0.6 + rand() * 0.8, scholar: 0.8 + rand() * 0.4,
      kMul: opts.kMul || 1, blessed: 0, cursed: 0, iso: opts.iso || null, historical: !!opts.historical,
      pop: 0, cells: 0, wealth: 0, power: 0, industry: 0, res: 0, langShare: 1, religShare: 1,
      neighbors: [], wars: 0, history: [], label: null, peakCells: 0, techMul: 1,
    };
    civ.era = Math.min(MAX_ERA, Math.floor(civ.tech));
    this.civs[id] = civ;
    for (let k = 1; k < MAXC; k++) {
      this.opinion[id * MAXC + k] = this.opinion[k * MAXC + id] = 0;
      this.warM[id * MAXC + k] = this.warM[k * MAXC + id] = 0;
      this.allyM[id * MAXC + k] = this.allyM[k * MAXC + id] = 0;
      this.truce[id * MAXC + k] = this.truce[k * MAXC + id] = -99999;
    }
    for (const [t, name] of TECHS) if (t <= civ.tech) civ.lastTech = name;
    return civ;
  }

  /** Found a new civilisation with a capital at cell i. */
  spawnCiv(i, opts = {}) {
    const w = this.world;
    if (w.water[i] || w.cityAt[i]) return null;
    const lang = opts.lang || w.lang[i] || this.ensureLanguage(i);
    const relig = opts.relig || w.relig[i] || 0;
    const civ = this.createCiv({ ...opts, lang, relig });
    if (!civ) return null;
    const city = this.foundCity(civ.id, i, opts.cityName, true);
    const r = opts.radius ?? 2.2;
    forDisc(i & (W - 1), i >> 10, r, (j) => {
      if (!w.water[j] && (w.owner[j] === 0 || opts.seize) && w.biome[j] !== B.ICE) {
        this.setOwner(j, civ.id);
        w.cityDist[j] = 1;
        if (!w.lang[j]) w.lang[j] = lang;
      }
    });
    w.pop[i] = Math.max(w.pop[i], 2000);
    if (!opts.silent) this.event('civ', `${this.civName(civ)} rises at ${city.name}.`, i, [civ.id]);
    return civ;
  }

  ensureLanguage(i) {
    const style = pick(names.STYLE_NAMES);
    const l = newLanguage(this, names.adjective(names.realmName(style)), 'Isolate', style, 0);
    this.world.lang[i] = l.id;
    return l.id;
  }

  setOwner(i, o) {
    this.world.owner[i] = o;
  }

  foundCity(civId, i, name, capital = false) {
    const w = this.world;
    const civ = this.civs[civId];
    const style = civ ? civ.style : 'latin';
    const id = this.freeCities.length ? this.freeCities.pop() : this.cities.length;
    this.cityMul[id] = 1;
    const city = {
      id, name: name || names.placeName(style), i, x: i & (W - 1), y: i >> 10, owner: civId,
      founded: this.year, pop: w.pop[i], capital: false, port: false, lastSiege: -999,
    };
    this.cities[id] = city;
    w.cityAt[i] = id;
    w.cityDist[i] = 0;
    this.setOwner(i, civId);
    city.port = false;
    forNeighbors(i, (j) => { if (w.water[j] && w.ocean[j]) city.port = true; });
    if (civ) {
      civ.cities.push(id);
      if (capital || !civ.capital) this.setCapital(civ, id);
      this.updateCityDist(civId, i, ERAS[civ.era].range + 2);
    }
    return city;
  }

  setCapital(civ, cityId) {
    if (civ.capital && this.cities[civ.capital]) this.cities[civ.capital].capital = false;
    civ.capital = cityId;
    if (cityId) this.cities[cityId].capital = true;
  }

  destroyCity(id, reason) {
    const c = this.cities[id];
    if (!c) return;
    const w = this.world;
    w.cityAt[c.i] = 0;
    const civ = this.civs[c.owner];
    if (civ) {
      civ.cities = civ.cities.filter((k) => k !== id);
      if (civ.capital === id) this.setCapital(civ, this.largestCity(civ));
    }
    if (reason) this.event('disaster', `${c.name} was ${reason}.`, c.i, civ ? [civ.id] : []).minor = true;
    this.cities[id] = null;
    this.freeCities.push(id);
    if (civ && civ.cities.length === 0) this.killCiv(civ, 'lost its last city');
  }

  largestCity(civ) {
    let best = 0, bp = -1;
    for (const id of civ.cities) {
      const c = this.cities[id];
      if (c && this.world.pop[c.i] > bp) { bp = this.world.pop[c.i]; best = id; }
    }
    return best;
  }

  updateCityDist(civId, start, maxD) {
    const w = this.world;
    const { owner, cityDist } = w;
    cityDist[start] = 0;
    const q = [start];
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      const d = cityDist[c] + 1;
      if (d > maxD) continue;
      forNeighbors(c, (j) => {
        if (owner[j] === civId && cityDist[j] > d) { cityDist[j] = d; q.push(j); }
      });
    }
  }

  /** Transfer a city (and therefore whatever still answers to it) to a new owner. */
  captureCity(city, newOwner, how = 'captured') {
    const old = this.civs[city.owner];
    const civ = this.civs[newOwner];
    if (!civ || city.owner === newOwner) return;
    if (old) {
      old.cities = old.cities.filter((k) => k !== city.id);
      if (old.capital === city.id) {
        this.setCapital(old, this.largestCity(old));
        old.stability -= 0.2;
        this.event('conquest', `${civ.base} ${how} the ${old.adj} capital ${city.name}!`, city.i, [civ.id, old.id]);
      } else if (this.world.pop[city.i] > 5e4 || chance(0.15)) {
        this.event('conquest', `${civ.base} ${how} ${city.name} from ${old.base}.`, city.i, [civ.id, old.id]);
      }
    }
    city.owner = newOwner;
    city.capital = false;
    civ.cities.push(city.id);
    this.setOwner(city.i, newOwner);
    this.world.pop[city.i] *= 0.85;
    this.updateCityDist(newOwner, city.i, ERAS[civ.era].range + 2);
    this.fx('capture', city.i, { color: civ.color });
    if (old && old.cities.length === 0) this.killCiv(old, `was conquered by ${this.civName(civ)}`);
  }

  killCiv(civ, why) {
    if (!this.civs[civ.id]) return;
    const w = this.world;
    const id = civ.id;
    for (const war of this.wars.slice()) if (war.a === id || war.b === id) endWar(this, war, null, true);
    for (const cid of civ.cities) { const c = this.cities[cid]; if (c && c.owner === id) { w.cityAt[c.i] = 0; this.cities[cid] = null; this.freeCities.push(cid); } }
    const list = w.simList;
    for (let k = 0; k < list.length; k++) if (w.owner[list[k]] === id) w.owner[list[k]] = 0;
    for (let k = 1; k < MAXC; k++) { this.allyM[id * MAXC + k] = this.allyM[k * MAXC + id] = 0; }
    this.civs[id] = null;
    this.event('collapse', `${this.civName(civ)} ${why} (${fmtYear(civ.founded)} – ${fmtYear(this.year)}).`, -1, [id]);
  }

  // ---------------------------------------------------------------- tick
  tick() {
    this.tickNo++;
    this.year++;
    this.prepareCivParams();
    this.cellPass();
    if (this.nFront) resolveFronts(this);
    this.cityPass();
    this.civPass();
    updateWars(this);
    updateCulture(this);
    updateEnvironment(this);
    updateDisasters(this);
    if (this.laws.historicalNames && this.world.isEarth && this.year % 5 === 0) this.historicalCheck();
    if (this.laws.newCivs && this.tickNo % 2 === 0) this.emergentSpawn();
    if (this.year % 5 === 0) this.recordStats();
  }

  prepareCivParams() {
    const growth = this.laws.growth;
    for (let o = 1; o < MAXC; o++) {
      const c = this.civs[o];
      if (!c) { this.cK[o] = 0; continue; }
      const era = ERAS[c.era];
      const bless = c.blessed > 0 ? 1.25 : 1, curse = c.cursed > 0 ? 0.75 : 1;
      this.cK[o] = DENS_SCALE * era.dens * c.kMul * bless * curse * growth;
      this.cUrban[o] = era.urban * (c.cities.length > 1 ? 1 : 0.7);
      this.cExpand[o] = (0.08 + c.era * 0.015) * c.expansionist * (c.wars ? 0.5 : 1);
      this.cRange[o] = era.range;
      this.cAssim[o] = 0.0012 + c.era * 0.0009;
      this.cConv[o] = 0.0015 + (c.era >= 7 ? 0 : 0.002);
      this.cEra[o] = c.era;
      this.cInd[o] = INDUSTRY_LEVEL[c.era];
      this.cPollute[o] = era.pollute;
      this.cLang[o] = c.lang;
      this.cRelig[o] = c.relig;
      this.cWarFlag[o] = c.wars > 0 ? 1 : 0;
      this.candScore[o] = 0;
      this.candCell[o] = -1;
    }
  }

  cellPass() {
    const w = this.world;
    const { owner, pop, fert, lang, relig, industry, pollution, forest, biome, cityAt, cityDist,
      scorch, blight, stamp, resource, water, noise } = w;
    const { cityMul, cities } = this;
    const { cK, cUrban, cExpand, cRange, cLang, cRelig, cAssim, cConv, cEra, cInd, cPollute, cPlague,
      cWarFlag, sPop, sCells, sWealth, sInd, sLangOk, sReligOk, sRes, sX, sY, sXs, sXc, border, warM,
      candCell, candScore, front, frontAtt, langPop, religPop, religZeal } = this;
    for (let o = 0; o < MAXC; o++) {
      sPop[o] = sCells[o] = sWealth[o] = sInd[o] = sLangOk[o] = sReligOk[o] = sRes[o] = 0;
      sX[o] = sY[o] = sXs[o] = sXc[o] = 0;
    }
    for (const t of this.borderTouched) border[t] = 0;
    const touched = this.borderTouched;
    touched.length = 0;
    langPop.fill(0, 0, this.langs.length);
    religPop.fill(0, 0, this.religs.length);
    let nFront = 0;
    const frontCap = front.length - 8;
    const tick = this.tickNo;
    const expandOn = this.laws.expansion;
    const tribalK = DENS_SCALE * 0.35 * this.laws.growth;
    let emissions = 0, totalPop = 0, forestSum = 0;
    const list = w.simList;
    const n = list.length;
    const TWO_PI_W = (Math.PI * 2) / W;
    for (let k = 0; k < n; k++) {
      const i = list[k];
      const o = owner[i];
      const x = i & 1023, y = i >> 10;
      const cos = COSLAT[y];
      // --- population
      let K = fert[i] * cos * (o ? cK[o] : tribalK);
      const sc = scorch[i];
      if (sc > 0) { K *= 1 - sc; scorch[i] = sc > 0.005 ? sc * 0.97 : 0; }
      const bl = blight[i];
      if (bl > 0) { K *= 1 - bl; blight[i] = bl > 0.005 ? bl * 0.985 : 0; }
      const pol = pollution[i];
      if (pol > 0.3) K *= 1.15 - pol * 0.5;
      const ci = cityAt[i];
      if (ci) K = K * (o ? cUrban[o] : 2) * cityMul[ci] * (cities[ci] && cities[ci].capital ? 1.6 : 1) + 400;
      let p = pop[i];
      p += (K - p) * (p < K ? 0.035 : 0.09);
      if (o && cPlague[o] > 0) p *= 1 - cPlague[o];
      if (p < 0) p = 0;
      pop[i] = p;
      totalPop += p;
      langPop[lang[i]] += p;
      religPop[relig[i]] += p;

      const left = x === 0 ? i + 1023 : i - 1;
      const right = x === 1023 ? i - 1023 : i + 1;
      const up = y > 0 ? i - 1024 : i;
      const down = y < 511 ? i + 1024 : i;

      if (o) {
        const oL = owner[left], oR = owner[right], oU = owner[up], oD = owner[down];
        const era = cEra[o];
        const ind = industry[i];
        sPop[o] += p;
        sCells[o]++;
        sWealth[o] += p * (1 + ind * 3);
        sInd[o] += ind;
        sY[o] += y;
        const ang = x * TWO_PI_W;
        sXc[o] += Math.cos(ang);
        sXs[o] += Math.sin(ang);
        if (oR !== o && oR !== 0) {
          let key = o * MAXC + oR;
          if (border[key]++ === 0) touched.push(key);
          key = oR * MAXC + o;
          if (border[key]++ === 0) touched.push(key);
        }
        if (oD !== o && oD !== 0) {
          let key = o * MAXC + oD;
          if (border[key]++ === 0) touched.push(key);
          key = oD * MAXC + o;
          if (border[key]++ === 0) touched.push(key);
        }
        if (cWarFlag[o] && nFront < frontCap) {
          const row = o * MAXC;
          if (oL !== o && oL && warM[row + oL]) { front[nFront] = left; frontAtt[nFront++] = o; }
          if (oR !== o && oR && warM[row + oR]) { front[nFront] = right; frontAtt[nFront++] = o; }
          if (oU !== o && oU && warM[row + oU]) { front[nFront] = up; frontAtt[nFront++] = o; }
          if (oD !== o && oD && warM[row + oD]) { front[nFront] = down; frontAtt[nFront++] = o; }
        }
        // grow into wilderness
        const cd = cityDist[i];
        if (expandOn && stamp[i] !== tick && (oL === 0 || oR === 0 || oU === 0 || oD === 0) && cd < cRange[o] &&
          rand() < cExpand[o]) {
          const r = (rand() * 4) | 0;
          const j = r === 0 ? left : r === 1 ? right : r === 2 ? up : down;
          if (owner[j] === 0 && !water[j] && rand() < BIOME_HAB[biome[j]] * (0.4 + fert[j])) {
            owner[j] = o;
            cityDist[j] = cd + 1;
            stamp[j] = tick;
            if (lang[j] === 0) lang[j] = cLang[o];
          }
        }
        // frontier spot for a new city
        if (cd >= cRange[o] - 2 && !ci) {
          const s = fert[i] * (0.3 + rand());
          if (s > candScore[o]) { candScore[o] = s; candCell[o] = i; }
        }
        // culture follows the state, slowly
        if (p > 10) {
          if (lang[i] !== cLang[o] && rand() < cAssim[o]) lang[i] = cLang[o];
          if (relig[i] !== cRelig[o] && cRelig[o] && rand() < cConv[o]) relig[i] = cRelig[o];
          if (lang[i] === cLang[o]) sLangOk[o] += p;
          if (relig[i] === cRelig[o]) sReligOk[o] += p;
        }
        // industry, pollution, resources
        if (era >= 4) {
          let target = cInd[o] * Math.min(1, p / (cos * DENS_SCALE * 40 + 1));
          if (resource[i] >= 7 && era >= 6) target += 0.25;
          if (ci) target += cInd[o] * 0.5;
          const ni = ind + (Math.min(1, target) - ind) * 0.02;
          industry[i] = ni;
          const dirt = ni * cPollute[o];
          if (dirt > 0.001 || pol > 0.001) {
            pollution[i] = Math.min(1.5, pol + dirt * 0.03 - pol * 0.04);
            emissions += dirt * p;
          }
        }
        const res = resource[i];
        if (res && era >= RES_ERA[res]) {
          sRes[o] += RES_VALUE[res];
          if (RES_DIRTY[res] > 0.5 && era >= 6) pollution[i] = Math.min(1.5, pollution[i] + 0.004 * RES_DIRTY[res]);
        }
      } else if (p > 1) {
        // wilderness: languages and faiths drift between neighbouring bands
        if (rand() < 0.015) {
          const r = (rand() * 4) | 0;
          const j = r === 0 ? left : r === 1 ? right : r === 2 ? up : down;
          if (lang[j] && pop[j] > p) lang[i] = lang[j];
          if (relig[j] && rand() < religZeal[relig[j]]) relig[i] = relig[j];
        }
      }
      // faiths spread to neighbours (missionaries, trade)
      if (o && p > 10 && rand() < 0.01) {
        const r = (rand() * 4) | 0;
        const j = r === 0 ? left : r === 1 ? right : r === 2 ? up : down;
        const rj = relig[j];
        if (rj && rj !== relig[i] && rand() < religZeal[rj] * 0.5) relig[i] = rj;
      }
      // forests are cleared for farms (by settled realms, not wandering tribes) and regrow when people leave
      const fMax = BIOME_FOREST[biome[i]] * (0.75 + noise[i] * (0.25 / 255));
      if (fMax > 0) {
        const use = o ? p / (fert[i] * cos * DENS_SCALE * 3 + 200) : 0;
        const target = fMax * (use > 0.95 ? 0.05 : 1 - use);
        const f = forest[i];
        forest[i] = f + (target - f) * (target < f ? 0.015 : 0.004);
        forestSum += forest[i];
      }
    }
    this.nFront = nFront;
    this.emissions = emissions;
    this.totalPop = totalPop;
    this.forestSum = forestSum;
  }

  cityPass() {
    const w = this.world;
    for (let id = 1; id < this.cities.length; id++) {
      const c = this.cities[id];
      if (!c) continue;
      c.pop = w.pop[c.i];
      const o = w.owner[c.i];
      if (o !== c.owner) {
        if (o) this.captureCity(c, o);
        else this.destroyCity(id, 'abandoned');
        continue;
      }
      if (w.water[c.i]) { this.destroyCity(id, 'swallowed by the sea'); continue; }
      if (c.pop < 30 && !c.capital && this.year - c.founded > 50 && chance(0.02)) { this.destroyCity(id, 'abandoned'); continue; }
      // old cities slowly become great ones
      if ((this.year + id) % 25 === 0 && this.cityMul[id] < 2) this.cityMul[id] += 0.03;
    }
  }

  civPass() {
    const w = this.world;
    const neighborsOf = new Map();
    for (const key of this.borderTouched) {
      const a = (key / MAXC) | 0, b = key % MAXC;
      if (!neighborsOf.has(a)) neighborsOf.set(a, []);
      neighborsOf.get(a).push(b);
    }
    let maxEra = 0;
    this.updatePace();
    for (let o = 1; o < MAXC; o++) {
      const civ = this.civs[o];
      if (!civ) continue;
      if (civ.cities.length === 0) { this.killCiv(civ, 'faded away'); continue; }
      const era = ERAS[civ.era];
      civ.pop = this.sPop[o];
      civ.cells = this.sCells[o];
      civ.peakCells = Math.max(civ.peakCells, civ.cells);
      civ.industry = civ.cells ? this.sInd[o] / civ.cells : 0;
      civ.res = this.sRes[o];
      civ.wealth = (this.sWealth[o] + civ.res * 2e4) * era.wealth * WEALTH_PER_PERSON;
      civ.langShare = civ.pop ? this.sLangOk[o] / civ.pop : 1;
      civ.religShare = civ.pop ? this.sReligOk[o] / civ.pop : 1;
      civ.neighbors = neighborsOf.get(o) || [];
      if (civ.cells) {
        civ.cx = Math.atan2(this.sXs[o], this.sXc[o]) / (Math.PI * 2) * W;
        if (civ.cx < 0) civ.cx += W;
        civ.cy = this.sY[o] / civ.cells;
      }
      civ.power = Math.pow(civ.pop + 1, 0.62) * era.mil * (0.35 + civ.stability) * (1 + Math.min(0.5, civ.res * 0.01)) *
        (civ.blessed > 0 ? 1.5 : 1) * (1 + civ.aggression * 0.25);
      this.cPower[o] = civ.power;
      if (civ.blessed > 0) civ.blessed--;
      if (civ.cursed > 0) civ.cursed--;

      // research, plus diffusion from more advanced neighbours
      if (this.laws.techProgress) {
        let rate = era.rate * (0.6 + 0.2 * Math.log10(1 + civ.pop / 1e5)) * (0.55 + 0.7 * Math.max(0, civ.stability)) *
          civ.scholar * civ.techMul * this.laws.techSpeed * this.paceMul;
        let best = civ.tech;
        for (const nb of civ.neighbors) { const c2 = this.civs[nb]; if (c2 && c2.tech > best) best = c2.tech; }
        rate += (best - civ.tech) * 0.025 * this.laws.techSpeed;
        if (civ.cursed > 0) rate *= 0.3;
        this.advanceTech(civ, rate);
      }
      maxEra = Math.max(maxEra, civ.era);

      // stability
      const cap = [350, 800, 1500, 2600, 3400, 5000, 8000, 16000, 30000, 50000][civ.era];
      const cityCap = [4, 7, 10, 14, 18, 26, 70, 220, 300, 400][civ.era];
      const sizePen = Math.max(0, civ.cells / cap - 1) * 0.22 + Math.max(0, civ.cities.length / cityCap - 1) * 0.12;
      const divPen = (1 - civ.langShare) * (civ.era >= 7 ? 0.45 : 0.3) + (1 - civ.religShare) * (civ.era >= 7 ? 0.08 : 0.22);
      let warPen = 0;
      for (const war of this.wars) if (war.a === o) warPen += war.exA * 0.25; else if (war.b === o) warPen += war.exB * 0.25;
      const plague = this.cPlague[o] > 0 ? 0.15 : 0;
      const age = this.year - civ.founded;
      const target = 0.9 - sizePen - divPen - Math.min(0.5, warPen) - plague + (civ.blessed > 0 ? 0.3 : 0) -
        (civ.cursed > 0 ? 0.4 : 0) - (civ.era < 6 ? Math.min(0.15, age / 4000) : 0);
      civ.stability += (target - civ.stability) * 0.06 + (rand() - 0.5) * 0.04;
      civ.stability = Math.max(-0.5, Math.min(1, civ.stability));

      this.updateGovernment(civ);
      this.diplomacy(civ);
      this.expansion(civ);
      if (this.laws.rebellion && civ.stability < 0.3 && civ.cities.length >= 3 && chance((0.3 - civ.stability) * 0.06)) {
        this.rebellion(civ);
      }
    }
    if (maxEra > this.maxEra) {
      for (let e = this.maxEra + 1; e <= maxEra; e++) this.eraYears[e] = this.year;
      this.maxEra = maxEra;
      this.event('era', `The world enters the ${ERAS[maxEra].name}.`, -1, []);
      this.fx('era', -1, { era: maxEra });
    }
  }

  /** History clock: research runs faster while the leading realms lag the usual pace, slower when ahead. */
  updatePace() {
    let t1 = 0, t2 = 0, t3 = 0;
    for (let o = 1; o < MAXC; o++) {
      const c = this.civs[o];
      if (!c) continue;
      const t = c.tech;
      if (t > t1) { t3 = t2; t2 = t1; t1 = t; } else if (t > t2) { t3 = t2; t2 = t; } else if (t > t3) t3 = t;
    }
    const lead = (t1 + t2 + t3) / 3;
    if (!lead || !this.laws.techProgress) return;
    if (this.paceYear == null) this.paceYear = Math.max(-4500, paceYear(lead)); // new worlds skip the long Stone Age
    this.paceYear += this.laws.techSpeed;
    this.paceMul = Math.min(4, Math.max(0.25, 2 ** ((paceTech(this.paceYear) - lead) * 1.5)));
  }

  advanceTech(civ, amount) {
    const before = civ.tech;
    civ.tech = Math.min(MAX_ERA + 0.999, civ.tech + amount);
    for (const [t, name] of TECHS) {
      if (before < t && civ.tech >= t) {
        civ.lastTech = name;
        if (!this.techFirsts.has(name)) {
          this.techFirsts.add(name);
          const cap = this.cities[civ.capital];
          this.event('discovery', `${civ.base} is the first to master ${name}.`, cap ? cap.i : -1, [civ.id]);
        }
      }
    }
    const era = Math.min(MAX_ERA, Math.floor(civ.tech));
    if (era !== civ.era) {
      civ.era = era;
      if (civ.cities.length > 2 && civ.pop > (this.totalPop || 0) * 0.015 && chance(0.5)) {
        const cap = this.cities[civ.capital];
        this.event('era', `${civ.base} enters the ${ERAS[era].name}.`, cap ? cap.i : -1, [civ.id]);
      }
    }
  }

  updateGovernment(civ) {
    if (civ.gov === 'country' || (this.tickNo + civ.id) % 10 !== 0) return;
    const n = civ.cities.length, era = civ.era;
    let gov = civ.gov;
    const nomad = civ.style === 'turkic';
    if (era === 0) gov = n <= 2 ? 'tribe' : 'chiefdom';
    else if (era <= 5) {
      if (n <= 1) gov = 'citystate';
      else if (n >= 14 || civ.cells > 3000) gov = nomad ? 'khanate' : 'empire';
      else if (gov !== 'republic' || chance(0.1)) gov = era >= 3 && chance(0.04) ? 'republic' : nomad && era <= 4 ? 'khanate' : 'kingdom';
    } else {
      if (civ.cells > 9000 && chance(0.3)) gov = pick(['federation', 'union', 'empire']);
      else if (gov === 'empire' && civ.stability < 0.5 && chance(0.2)) gov = 'republic';
      else if (!['republic', 'federation', 'union', 'kingdom', 'empire'].includes(gov)) gov = chance(0.7) ? 'republic' : 'kingdom';
    }
    if (gov !== civ.gov) {
      const old = this.civName(civ);
      civ.gov = gov;
      if (civ.cities.length > 3 && chance(0.5)) this.event('civ', `${old} becomes the ${this.civName(civ)}.`, -1, [civ.id]);
    }
  }

  diplomacy(civ) {
    const o = civ.id;
    for (const nb of civ.neighbors) {
      if (nb < o) continue; // each pair once
      const other = this.civs[nb];
      if (!other) continue;
      const key = o * MAXC + nb;
      // long borders breed friction; shared faith and kin soften it; every pair has its own history
      let target = -14 - Math.min(30, this.border[key] / 12) + pairBias(o, nb);
      if (civ.relig && civ.relig === other.relig) target += 15;
      else target -= civ.era >= 7 ? 3 : 10;
      const la = this.langs[civ.lang], lb = this.langs[other.lang];
      if (la && lb && la.family === lb.family) target += 8;
      if (civ.lang === other.lang) target += 6;
      if (this.allyM[key]) target += 35;
      if (this.warM[key]) target -= 60;
      if (civ.era >= 8 && other.era >= 8) target += 12;
      const v = this.opinion[key];
      this.setRelation(o, nb, v + (target - v) * 0.04 + (rand() - 0.5) * 3);
    }
    // war
    if (this.laws.autoWar && civ.stability > 0.2 && civ.wars === 0 && civ.neighbors.length &&
      chance(0.025 * civ.aggression * this.laws.warFreq * (civ.era >= 8 ? 0.6 : 1))) {
      let worst = null, wv = civ.era >= 7 ? -18 : -25; // modern rivals need less provocation
      for (const nb of civ.neighbors) {
        const v = this.opinion[o * MAXC + nb];
        if (v < wv && !this.allyM[o * MAXC + nb] && this.truce[o * MAXC + nb] < this.year) { wv = v; worst = nb; }
      }
      if (worst) {
        const enemy = this.civs[worst];
        const mine = this.coalitionPower(o), theirs = this.coalitionPower(worst);
        if (mine > theirs * (0.9 + rand() * 0.6)) declareWar(this, o, worst, pick(['border dispute', 'conquest', 'old grudge', 'holy war', 'succession claim', 'trade rivalry']));
        else if (enemy && chance(0.05)) this.setRelation(o, worst, wv - 5);
      }
    }
    // alliances
    if (this.laws.alliances && this.tickNo % 7 === o % 7) {
      for (const nb of civ.neighbors) {
        const key = o * MAXC + nb;
        const v = this.opinion[key];
        if (!this.allyM[key] && v > 55 && chance(0.05)) {
          this.allyM[key] = this.allyM[nb * MAXC + o] = 1;
          if (civ.cells > 200 || chance(0.3)) this.event('peace', `${civ.base} and ${this.civs[nb].base} form an alliance.`, -1, [o, nb]);
        } else if (this.allyM[key] && v < 5) {
          this.allyM[key] = this.allyM[nb * MAXC + o] = 0;
          this.event('war', `The ${civ.adj}–${this.civs[nb].adj} alliance collapses.`, -1, [o, nb]);
        }
      }
    }
  }

  coalitionPower(o) {
    let p = this.cPower[o];
    for (let k = 1; k < MAXC; k++) if (this.allyM[o * MAXC + k] && this.civs[k]) p += this.cPower[k] * 0.5;
    return p;
  }

  expansion(civ) {
    const w = this.world;
    const o = civ.id;
    if (!this.laws.expansion) return;
    // new city on the frontier
    const cand = this.candCell[o];
    const pFound = 0.06 * civ.expansionist * (civ.cities.length < 3 ? 2 : 1) * (civ.wars ? 0.4 : 1);
    if (cand >= 0 && chance(pFound) && w.owner[cand] === o && this.spacingOk(cand, 3)) {
      const c = this.foundCity(o, cand);
      if ((civ.cities.length <= 3 && chance(0.2)) || chance(0.025)) this.event('city', `${civ.base} founds ${c.name}.`, cand, [o]);
    }
    // overseas colonies
    const naval = ERAS[civ.era].naval;
    if (this.laws.colonization && naval > 0 && chance(0.012 * civ.expansionist * (civ.era >= 5 ? 1.5 : 0.6))) {
      const ports = civ.cities.map((k) => this.cities[k]).filter((c) => c && c.port);
      if (ports.length) {
        const from = pick(ports);
        for (let t = 0; t < 25; t++) {
          let j;
          if (naval > 100) j = w.simList[randInt(w.simList.length)];
          else j = idx(from.x + randInt(naval * 2 + 1) - naval, Math.max(0, Math.min(H - 1, from.y + randInt(naval * 2 + 1) - naval)));
          if (w.water[j] || w.owner[j] || w.fert[j] < 0.35 || w.biome[j] === B.ICE || !w.isCoastal(j)) continue;
          if (!this.spacingOk(j, 4)) continue;
          const c = this.foundCity(o, j);
          forDisc(c.x, c.y, 1.6, (k) => { if (!w.water[k] && !w.owner[k]) { w.owner[k] = o; w.cityDist[k] = 1; if (!w.lang[k]) w.lang[k] = civ.lang; } });
          w.pop[j] = Math.max(w.pop[j], 800);
          this.event('city', `${civ.base} establishes the colony of ${c.name}.`, j, [o]);
          this.fx('colony', j, { color: civ.color });
          break;
        }
      }
    }
  }

  spacingOk(i, r) {
    const w = this.world;
    let ok = true;
    forDisc(i & (W - 1), i >> 10, r, (j) => { if (w.cityAt[j]) ok = false; });
    return ok && !w.water[i];
  }

  /** Split off the part of a realm nearest to a disaffected city. */
  rebellion(civ, forcedCity = 0) {
    const w = this.world;
    const capital = this.cities[civ.capital];
    if (!capital) return null;
    const cities = civ.cities.map((k) => this.cities[k]).filter(Boolean);
    let seed = forcedCity ? this.cities[forcedCity] : null;
    if (!seed) {
      seed = weightedPick(cities.filter((c) => c.id !== civ.capital), (c) =>
        Math.sqrt(dist2(c.x, c.y, capital.x, capital.y)) * (w.lang[c.i] !== civ.lang ? 3 : 1) + 1);
    }
    if (!seed || seed.id === civ.capital) return null;
    const rebels = new Set(cities.filter((c) => c.id !== civ.capital &&
      dist2(c.x, c.y, seed.x, seed.y) < dist2(c.x, c.y, capital.x, capital.y)).map((c) => c.id));
    rebels.add(seed.id);
    if (rebels.size >= cities.length) rebels.delete(civ.capital);
    // nearest-city labelling across the realm
    const label = this.tmp;
    const q = [];
    for (const c of cities) { label[c.i] = c.id; q.push(c.i); }
    const o = civ.id;
    const seen = new Set(q);
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      forNeighbors(c, (j) => {
        if (w.owner[j] === o && !seen.has(j)) { seen.add(j); label[j] = label[c]; q.push(j); }
      });
    }
    const lang = w.lang[seed.i] || civ.lang;
    const relig = w.relig[seed.i] || civ.relig;
    const style = this.langs[lang] ? this.langs[lang].style : civ.style;
    const usePlace = chance(0.4);
    const rebel = this.createCiv({
      lang, relig, style, tech: civ.tech, gov: civ.era >= 6 ? 'republic' : chance(0.5) ? 'kingdom' : 'citystate',
      name: usePlace ? seed.name : undefined, stability: 0.7, aggression: 0.5 + rand() * 0.5,
    });
    if (!rebel) return null;
    for (const j of seen) if (rebels.has(label[j])) w.owner[j] = rebel.id;
    for (const cid of rebels) {
      const c = this.cities[cid];
      civ.cities = civ.cities.filter((k) => k !== cid);
      c.owner = rebel.id;
      rebel.cities.push(cid);
    }
    this.setCapital(rebel, seed.id);
    civ.stability = Math.min(1, civ.stability + 0.25);
    rebel.era = civ.era;
    const verb = civ.era >= 7 ? 'declares independence from' : pick(['rebels against', 'breaks away from', 'secedes from']);
    this.event('collapse', `${this.civName(rebel)} ${verb} ${this.civName(civ)}!`, seed.i, [rebel.id, o]);
    this.fx('rebellion', seed.i, { color: rebel.color });
    this.setRelation(rebel.id, o, -60);
    if (chance(civ.era >= 7 ? 0.35 : 0.6)) declareWar(this, o, rebel.id, 'civil war', true);
    else this.truce[o * MAXC + rebel.id] = this.truce[rebel.id * MAXC + o] = this.year + 15;
    return rebel;
  }

  emergentSpawn() {
    const w = this.world;
    const list = w.simList;
    let alive = 0;
    for (let k = 1; k < MAXC; k++) if (this.civs[k]) alive++;
    if (alive > MAXC - 40 || !list.length) return null;
    for (let t = 0; t < 6; t++) {
      const i = list[randInt(list.length)];
      if (w.owner[i] || w.fert[i] < 0.55 || w.pop[i] < 150) continue;
      if (!chance(0.08)) continue;
      let clear = true, bestTech = 0;
      forDisc(i & (W - 1), i >> 10, 6, (j) => { if (w.owner[j]) clear = false; });
      if (!clear) continue;
      for (const c of this.alive()) {
        const cap = this.cities[c.capital];
        if (cap && dist2(cap.x, cap.y, i & (W - 1), i >> 10) < 3600) bestTech = Math.max(bestTech, c.tech);
      }
      const civ = this.spawnCiv(i, { tech: Math.max(0.15, bestTech - 1.2, this.globalTech() * 0.55), gov: 'tribe', radius: 1.5, silent: alive > 60 });
      return civ;
    }
    return null;
  }

  globalTech() {
    let s = 0, n = 0;
    for (const c of this.alive()) { s += c.tech * c.pop; n += c.pop; }
    return n ? s / n : 0;
  }

  historicalCheck() {
    const w = this.world;
    for (let k = 0; k < HISTORICAL.length; k++) {
      const [year, name, lat, lon, gov, histAdj] = HISTORICAL[k];
      const adj = histAdj || names.adjective(name);
      if (this.usedHistorical.has(k) || year > this.year) continue;
      if (this.year - year > 150) { this.usedHistorical.add(k); continue; }
      const x = Math.round(((lon + 180) / 360) * W) & (W - 1), y = Math.round(((90 - lat) / 180) * H);
      const i = idx(x, y);
      this.usedHistorical.add(k);
      const civ = this.civAt(i);
      if (civ) {
        const cap = this.cities[civ.capital];
        if (cap && dist2(cap.x, cap.y, x, y) < 220 && civ.base !== name) {
          const old = this.civName(civ);
          civ.base = name; civ.adj = adj; civ.gov = gov; civ.historical = true;
          civ.stability = Math.min(1, civ.stability + 0.2);
          this.event('civ', `${old} is reborn as the ${this.civName(civ)}.`, cap.i, [civ.id]);
        } else if (civ.base !== name && civ.cities.length >= 3) {
          const nearest = civ.cities.map((cid) => this.cities[cid]).filter(Boolean)
            .sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y))[0];
          if (nearest && nearest.id !== civ.capital && dist2(nearest.x, nearest.y, x, y) < 100) {
            const rebel = this.rebellion(civ, nearest.id);
            if (rebel) { rebel.base = name; rebel.adj = adj; rebel.gov = gov; rebel.historical = true; }
          }
        }
      } else if (!w.water[i] && w.biome[i] !== B.ICE) {
        let t = 0.3;
        for (const c of this.alive()) t = Math.max(t, c.tech - 0.6);
        this.spawnCiv(i, { name, adj, gov, tech: Math.min(t, this.globalTech() + 0.5), historical: true, radius: 2.5 });
      }
    }
  }

  recordStats() {
    let civs = 0, maxTech = 0;
    for (const c of this.alive()) {
      civs++;
      maxTech = Math.max(maxTech, c.tech);
      if (this.year % 10 === 0) { c.history.push([this.year, c.pop, c.cells]); if (c.history.length > 400) c.history.shift(); }
    }
    const forestTotal = this.forestSum || 0;
    this.stats.push({
      year: this.year, pop: this.totalPop || 0, civs, wars: this.wars.length, tech: this.globalTech(), maxTech,
      co2: this.co2, temp: this.world.tempAnomaly, sea: this.world.seaLevel, forest: forestTotal,
    });
    if (this.stats.length > 3000) this.stats.splice(0, 2);
  }
}
