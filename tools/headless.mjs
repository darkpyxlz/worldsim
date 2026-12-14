// Run a scenario without a browser: node tools/headless.mjs ancient 3000 [seed]
import { loadScenario } from '../src/sim/scenarios.js';
import { ERAS } from '../src/sim/tables.js';
import { fmtPop, fmtYear } from '../src/core/util.js';

const [id = 'ancient', yearsArg = '500', seedArg = '42', everyArg = '250'] = process.argv.slice(2);
const years = +yearsArg, every = +everyArg;
const t0 = performance.now();
const sim = await loadScenario(id, +seedArg);
console.log(`loaded ${id} in ${(performance.now() - t0).toFixed(0)} ms, land cells ${sim.world.simList.length}`);
const counts = {};
sim.on((e) => { counts[e.type] = (counts[e.type] || 0) + 1; if (process.env.LOG) console.log(fmtYear(e.year), e.type, e.text); });

function summary() {
  const civs = [...sim.alive()].sort((a, b) => b.pop - a.pop);
  const eras = {};
  for (const c of civs) eras[c.era] = (eras[c.era] || 0) + 1;
  const top = civs.slice(0, 6).map((c) => `${sim.civName(c)} ${fmtPop(c.pop)} ${c.cells}c ${c.cities.length}ct t${c.tech.toFixed(2)} s${c.stability.toFixed(2)}`);
  console.log(`${fmtYear(sim.year)} pop ${fmtPop(sim.totalPop || 0)} civs ${civs.length} wars ${sim.wars.length} cities ${sim.cities.filter(Boolean).length} ` +
    `co2 ${sim.co2.toFixed(0)} T ${sim.world.tempAnomaly.toFixed(2)} sea ${sim.world.seaLevel.toFixed(2)} langs ${sim.langs.length - 1} religs ${sim.religs.length - 1} ` +
    `eras ${JSON.stringify(eras)} maxEra ${ERAS[sim.maxEra].name} pace ${sim.paceYear == null ? "-" : fmtYear(Math.round(sim.paceYear))} x${sim.paceMul.toFixed(2)}`);
  for (const t of top) console.log('   ', t);
}

summary();
let tTick = 0, worst = 0;
for (let y = 0; y < years; y++) {
  const a = performance.now();
  sim.tick();
  const dt = performance.now() - a;
  tTick += dt;
  worst = Math.max(worst, dt);
  if ((y + 1) % every === 0) {
    summary();
    console.log(`    avg tick ${(tTick / (y + 1)).toFixed(1)} ms, worst ${worst.toFixed(0)} ms, emissions ${sim.emissions.toExponential(2)}`);
  }
}
console.log('events', JSON.stringify(counts));
