// Entry point: map view + UI + the simulation loop.
import { MapView } from './render/mapview.js';
import { UI } from './ui/ui.js';

const view = new MapView(document.getElementById('map'));
const ui = new UI(view);
view.resize();
window.__worldsim = { ui, view };

const SIM_BUDGET = 24; // ms of simulation per frame at most
let last = performance.now();
let acc = 0;

function loop(now) {
  const dt = Math.min(100, now - last);
  last = now;
  const sim = ui.sim;
  if (sim && !ui.paused && !ui.modalOpen) {
    acc += ui.speed * dt / 1000;
    const t0 = performance.now();
    let n = 0;
    while (acc >= 1 && performance.now() - t0 < SIM_BUDGET) {
      sim.tick();
      acc -= 1;
      n++;
    }
    if (acc > 2) acc = 2; // the machine cannot keep up: run as fast as it can instead of piling up years
    if (n) { view.dirty = true; ui.ticked(n); }
  }
  view.draw(now, dt);
  ui.frame(now);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Earth at the dawn of history plays behind the world picker; closing the picker keeps it.
ui.startScenario('ancient', (Math.random() * 1e9) | 0).then(() => ui.showScenarios(true));
