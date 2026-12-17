import { forNeighbors } from '../world/world.js';
import { BIOME_DEF } from '../world/biomes.js';
import { ERAS, MAXC } from './tables.js';
import { rand, randInt, chance } from '../core/rng.js';
import { nukeAt } from './disasters.js';

export const atWar = (sim, a, b) => sim.warM[a * MAXC + b] === 1;

const capCell = (sim, civ) => {
  const c = civ && sim.cities[civ.capital];
  return c ? c.i : -1;
};

export function declareWar(sim, a, b, reason = 'conquest', silent = false, depth = 0) {
  const A = sim.civs[a], B = sim.civs[b];
  if (a === b || !A || !B || sim.warM[a * MAXC + b]) return null;
  sim.warM[a * MAXC + b] = sim.warM[b * MAXC + a] = 1;
  sim.allyM[a * MAXC + b] = sim.allyM[b * MAXC + a] = 0;
  const war = {
    a, b, start: sim.year, cellsA: Math.max(1, A.cells), cellsB: Math.max(1, B.cells), exA: 0, exB: 0, reason,
  };
  sim.wars.push(war);
  A.wars++;
  B.wars++;
  sim.setRelation(a, b, Math.min(sim.relation(a, b), -55));
  if (!silent) sim.event('war', `${A.base} declares war on ${B.base} (${reason}).`, capCell(sim, B), [a, b]);
  sim.fx('war', capCell(sim, B), { color: A.color });
  if (depth === 0) {
    for (let k = 1; k < MAXC; k++) {
      if (!sim.civs[k] || k === a || k === b) continue;
      if (sim.allyM[b * MAXC + k] && !sim.warM[k * MAXC + a] && chance(0.7)) declareWar(sim, k, a, `defending ${B.base}`, false, 1);
      else if (sim.allyM[a * MAXC + k] && !sim.warM[k * MAXC + b] && chance(0.35)) declareWar(sim, k, b, `supporting ${A.base}`, false, 1);
    }
  }
  return war;
}

export function endWar(sim, war, text, silent = false) {
  const at = sim.wars.indexOf(war);
  if (at < 0) return;
  sim.wars.splice(at, 1);
  const { a, b } = war;
  sim.warM[a * MAXC + b] = sim.warM[b * MAXC + a] = 0;
  const A = sim.civs[a], B = sim.civs[b];
  if (A) A.wars = Math.max(0, A.wars - 1);
  if (B) B.wars = Math.max(0, B.wars - 1);
  sim.truce[a * MAXC + b] = sim.truce[b * MAXC + a] = sim.year + 20 + randInt(25);
  if (!silent && A && B) sim.event('peace', text || `${A.base} and ${B.base} make peace.`, -1, [a, b]);
}

export function makePeace(sim, civId) {
  for (const war of sim.wars.slice()) if (war.a === civId || war.b === civId) endWar(sim, war);
}

/** Swallow the remains of a beaten realm. */
export function annex(sim, A, B, verb = 'annexes') {
  const w = sim.world;
  const list = w.simList;
  for (let k = 0; k < list.length; k++) if (w.owner[list[k]] === B.id) w.owner[list[k]] = A.id;
  const name = sim.civName(B);
  const cap = capCell(sim, B);
  for (const cid of B.cities.slice()) {
    const c = sim.cities[cid];
    if (!c) continue;
    B.cities = B.cities.filter((k) => k !== cid);
    c.owner = A.id;
    c.capital = false;
    A.cities.push(cid);
  }
  sim.event('conquest', `${A.base} ${verb} ${name}.`, cap, [A.id, B.id]);
  sim.killCiv(B, `fell to ${sim.civName(A)}`);
}

export function updateWars(sim) {
  for (const war of sim.wars.slice()) {
    const A = sim.civs[war.a], B = sim.civs[war.b];
    if (!A || !B) { endWar(sim, war, null, true); continue; }
    const lostA = Math.max(0, 1 - A.cells / war.cellsA), lostB = Math.max(0, 1 - B.cells / war.cellsB);
    war.exA += 0.012 + lostA * 0.05;
    war.exB += 0.012 + lostB * 0.05;
    const years = sim.year - war.start;
    if (years > 2 && B.cells < war.cellsB * 0.25 && B.cities.length <= 2 && chance(0.15)) { endWar(sim, war, null, true); annex(sim, A, B); continue; }
    if (years > 2 && A.cells < war.cellsA * 0.25 && A.cities.length <= 2 && chance(0.15)) { endWar(sim, war, null, true); annex(sim, B, A); continue; }
    // desperate nuclear powers
    if (sim.laws.nukes) {
      for (const [me, them, lost] of [[A, B, lostA], [B, A, lostB]]) {
        if (me.era >= 8 && lost > 0.3 && chance(0.01)) {
          const targets = them.cities.map((k) => sim.cities[k]).filter(Boolean);
          if (targets.length) {
            const t = targets[randInt(targets.length)];
            sim.event('disaster', `${me.base} launches a nuclear strike on ${t.name}!`, t.i, [me.id, them.id]);
            nukeAt(sim, t.x, t.y);
          }
        }
      }
    }
    if (!sim.laws.peace) continue;
    const p = 0.004 + Math.max(war.exA, war.exB) * 0.03 + (years > 25 ? 0.02 : 0);
    if (chance(p)) {
      const winner = lostB > lostA + 0.05 ? A : lostA > lostB + 0.05 ? B : null;
      endWar(sim, war, winner
        ? `${winner.base} wins the war against ${(winner === A ? B : A).base}.`
        : `${A.base} and ${B.base} sign a white peace.`);
    }
  }
}

/**
 * Border cells between enemies flip toward the stronger side. Faster eras get
 * more sub-steps per year, so modern wars sweep across continents.
 */
export function resolveFronts(sim) {
  const w = sim.world;
  const { owner, stamp, cityAt, pop, scorch, biome, elev, river } = w;
  let cur = sim.front, curAtt = sim.frontAtt, n = sim.nFront;
  if (!sim.front2) { sim.front2 = new Int32Array(cur.length); sim.frontAtt2 = new Uint16Array(cur.length); }
  let nxt = sim.front2, nxtAtt = sim.frontAtt2;
  const cap = cur.length - 8;
  const tick = sim.tickNo;
  const share = new Float32Array(MAXC);
  for (let o = 1; o < MAXC; o++) { const c = sim.civs[o]; share[o] = c ? sim.cPower[o] / Math.max(1, c.wars) : 0; }
  const rmin = w.riverMin;
  for (let s = 0; s < 10 && n > 0; s++) {
    let m = 0;
    for (let k = 0; k < n; k++) {
      const j = cur[k], att = curAtt[k];
      const def = owner[j];
      if (def === att || def === 0 || stamp[j] === tick || !sim.warM[att * MAXC + def]) continue;
      if (s >= ERAS[sim.cEra[att]].mobility) continue;
      const pa = share[att], pd = share[def];
      const ratio = (2 * pa) / (pa + pd + 1e-9);
      let d = BIOME_DEF[biome[j]] * (elev[j] > 1500 ? 1.5 : 1) * (river[j] > rmin ? 1.2 : 1);
      const ci = cityAt[j];
      if (ci) d *= sim.cities[ci] && sim.cities[ci].capital ? 6 : 3.5;
      const p = (0.13 * ratio * ratio) / d;
      if (rand() < p) {
        owner[j] = att;
        stamp[j] = tick;
        pop[j] *= 0.9;
        if (scorch[j] < 0.3) scorch[j] = 0.3;
        if (ci && sim.cities[ci]) sim.captureCity(sim.cities[ci], att);
        if (rand() < 0.03) sim.fx('battle', j);
        forNeighbors(j, (q) => {
          const oq = owner[q];
          if (oq && oq !== att && m < cap && sim.warM[att * MAXC + oq]) { nxt[m] = q; nxtAtt[m++] = att; }
        });
      } else if (m < cap) {
        nxt[m] = j; nxtAtt[m++] = att;
      }
    }
    const t1 = cur, t2 = curAtt;
    cur = nxt; curAtt = nxtAtt; nxt = t1; nxtAtt = t2;
    n = m;
  }
  sim.nFront = 0;
}
