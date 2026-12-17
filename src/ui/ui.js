// DOM user interface: top bar, map modes, god tools, inspector, chronicle and dialogs.
import { MODES } from '../render/mapview.js';
import { swatchURL } from '../render/sprites.js';
import { ERAS, RES, MAXC } from '../sim/tables.js';
import { BIOMES, PAINTABLE } from '../world/biomes.js';
import { W, COSLAT } from '../world/world.js';
import { cellTemp } from '../world/climate.js';
import { fmtPop, fmtMoney, fmtYear, escapeHtml as esc } from '../core/util.js';
import * as P from '../sim/powers.js';
import { SCENARIOS, loadScenario } from '../sim/scenarios.js';
import { lineChart } from './charts.js';

const $ = (id) => document.getElementById(id);
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

const TABS = [
  { id: 'civ', name: 'Peoples' },
  { id: 'disaster', name: 'Disasters' },
  { id: 'terrain', name: 'Terrain' },
  { id: 'climate', name: 'Climate' },
];

const TOOLS = [
  { id: 'inspect', tab: 'civ', icon: 'inspect', name: 'Inspect', hint: 'Click a realm, a city or any land to inspect it.' },
  { id: 'tribe', tab: 'civ', icon: 'tribe', name: 'New tribe', hint: 'Click wild land to raise a new people.' },
  { id: 'city', tab: 'civ', icon: 'city', name: 'Found city', hint: 'Click inside a realm to found a city there.' },
  { id: 'war', tab: 'civ', icon: 'war', name: 'Incite war', hint: 'Click the realm that should start a war…', two: true, danger: true },
  { id: 'peace', tab: 'civ', icon: 'peace', name: 'Peace', hint: 'Click a realm to end all of its wars.' },
  { id: 'ally', tab: 'civ', icon: 'ally', name: 'Alliance', hint: 'Click the first of two realms to ally…', two: true },
  { id: 'bless', tab: 'civ', icon: 'bless', name: 'Bless', hint: 'Click a realm to bless it: growth, stability and strength.' },
  { id: 'curse', tab: 'civ', icon: 'curse', name: 'Curse', hint: 'Click a realm to curse it.', danger: true },
  { id: 'tech', tab: 'civ', icon: 'tech', name: 'Knowledge', hint: 'Click a realm to gift it a leap in technology.' },
  { id: 'rebel', tab: 'civ', icon: 'rebel', name: 'Rebellion', hint: 'Click near a city: it and its region break away.', danger: true },
  { id: 'faith', tab: 'civ', icon: 'religion', name: 'Prophet', hint: 'Click a realm to found a new religion there.' },
  { id: 'plague', tab: 'civ', icon: 'plague', name: 'Plague', hint: 'Click a realm to start an epidemic.', danger: true },
  { id: 'meteor', tab: 'disaster', icon: 'meteor', name: 'Meteor', hint: 'Click to drop a meteor.', danger: true },
  { id: 'asteroid', tab: 'disaster', icon: 'asteroid', name: 'Asteroid', hint: 'Click to drop a huge asteroid (impact winter).', danger: true },
  { id: 'extinction', tab: 'disaster', icon: 'extinction', name: 'Extinction', hint: 'Click for a planet-killer impact. Crops fail worldwide.', danger: true },
  { id: 'quake', tab: 'disaster', icon: 'quake', name: 'Earthquake', hint: 'Click to shake the ground (near the sea it raises a tsunami).', danger: true },
  { id: 'volcano', tab: 'disaster', icon: 'volcano', name: 'Volcano', hint: 'Click land to raise an erupting volcano.', danger: true },
  { id: 'tsunami', tab: 'disaster', icon: 'tsunami', name: 'Tsunami', hint: 'Click a coast to send in a tsunami.', danger: true },
  { id: 'fire', tab: 'disaster', icon: 'fire', name: 'Wildfire', hint: 'Click a forest to set it alight.', danger: true },
  { id: 'flood', tab: 'disaster', icon: 'flood', name: 'Flood', hint: 'Click near a river to flood its valley.', danger: true },
  { id: 'famine', tab: 'disaster', icon: 'famine', name: 'Famine', hint: 'Click to make the harvests fail.', danger: true },
  { id: 'storm', tab: 'disaster', icon: 'storm', name: 'Hurricane', hint: 'Click the sea to spin up a hurricane.', danger: true },
  { id: 'nuke', tab: 'disaster', icon: 'nuke', name: 'Nuke', hint: 'Click to detonate a nuclear bomb.', danger: true },
  { id: 'raise', tab: 'terrain', icon: 'raise', name: 'Raise land', hint: 'Drag to raise land and mountains (seas become land).', brush: 'raise' },
  { id: 'lower', tab: 'terrain', icon: 'lower', name: 'Lower land', hint: 'Drag to lower land (below sea level it floods).', brush: 'lower' },
  ...PAINTABLE.map((p, k) => ({ id: 'paint' + k, tab: 'terrain', swatch: BIOMES[p.biome].color, name: p.label, hint: `Drag to paint ${p.label.toLowerCase()}.`, brush: k })),
];
const BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

const LAW_GROUPS = [
  ['Civilisation', [
    ['autoWar', 'Wars break out', 'Rivals declare war on their own'], ['peace', 'Peace treaties', 'Exhausted enemies make peace'],
    ['rebellion', 'Rebellions & civil wars', 'Unstable realms break apart'], ['expansion', 'Expansion & new cities', 'Realms settle wild land'],
    ['colonization', 'Overseas colonies', 'Seafaring realms settle distant coasts'], ['newCivs', 'New peoples emerge', 'Tribes rise in empty fertile land'],
    ['alliances', 'Alliances', 'Friends join each other’s wars'], ['historicalNames', 'Historical names', 'On Earth, realms on historic heartlands take names like Rome, Han or Mali'],
  ]],
  ['Progress & culture', [
    ['techProgress', 'Technology advances'], ['religions', 'Religions are founded & split'], ['languages', 'Languages branch apart'],
    ['secularism', 'Secularism in modern ages'], ['nukes', 'Nuclear weapons', 'Losing nuclear powers may launch'],
  ]],
  ['Nature', [
    ['disasters', 'Natural disasters', 'Master switch for random disasters'], ['quakes', 'Earthquakes & tsunamis'], ['volcanoes', 'Volcanoes'],
    ['meteors', 'Meteors'], ['fires', 'Wildfires'], ['floods', 'River floods'], ['storms', 'Hurricanes'], ['plagues', 'Plagues'],
  ]],
  ['Planet', [
    ['climate', 'Greenhouse effect', 'CO₂ from industry warms the planet'], ['seaLevel', 'Sea level changes', 'Ice melts and coasts flood (or seas fall in ice ages)'],
  ]],
];
const SLIDERS = [['warFreq', 'War frequency', 0, 3], ['techSpeed', 'Research speed', 0, 4], ['growth', 'Population growth', 0.3, 2], ['disasterRate', 'Disaster frequency', 0, 4]];
const SPEEDS = [[1, '1×'], [5, '5×'], [20, '20×'], [60, '60×']];
const FILTERS = { all: null, war: ['war', 'peace', 'conquest', 'collapse'], nature: ['disaster', 'plague', 'climate'], culture: ['religion', 'culture', 'civ', 'city'], progress: ['discovery', 'era'] };
const TOAST_TYPES = new Set(['war', 'disaster', 'era', 'collapse', 'plague', 'discovery', 'climate']);

export class UI {
  constructor(view) {
    this.view = view;
    this.sim = null;
    this.tool = 'inspect';
    this.tab = 'civ';
    this.brushR = 3;
    this.pickA = 0;
    this.speed = 5;
    this.paused = false;
    this.filter = 'all';
    this.selCell = -1;
    this.lastTop = 0; this.lastIns = 0; this.lastLegend = 0;
    this.toastQ = []; this.lastToast = 0;
    this.yps = 0; this.ypsAcc = 0; this.ypsT = performance.now();
    this.buildStatic();
    this.bindMap();
    this.bindKeys();
    window.addEventListener('resize', () => this.view.resize());
  }

  // ------------------------------------------------------------------ setup
  buildStatic() {
    const top = $('topbar');
    top.innerHTML = `
      <div class="brand"><div><div class="title">WorldSim</div><div class="world" id="worldname"></div></div></div>
      <div class="clock"><div class="year" id="year">—</div><div class="era" id="era">—</div></div>
      <div class="speed" id="speed">
        <button class="btn" data-speed="0" title="Pause (Space)">❚❚</button>
        ${SPEEDS.map(([v, l]) => `<button class="btn" data-speed="${v}" title="${v} years per second">${l}</button>`).join('')}
      </div>
      <div class="stats" id="stats"></div>
      <div class="menu">
        <button class="btn" id="btnBase" title="Switch between satellite and plain basemap"></button>
        <button class="btn" id="btnLaws" title="Laws of the world">Laws</button>
        <button class="btn" id="btnHistory" title="History & charts">History</button>
        <button class="btn" id="btnChron" title="Chronicle"><span class="lbl-long">Chronicle</span><span class="lbl-short">Log</span></button>
        <button class="btn" id="btnNew" title="New world"><span class="lbl-long">New world</span><span class="lbl-short">New</span></button>
        <button class="btn" id="btnHelp" title="How to play">?</button>
      </div>`;
    $('speed').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const v = +b.dataset.speed;
      if (v === 0) this.paused = !this.paused;
      else if (window.innerWidth <= 720 && !this.paused && v === this.speed) {
        // phones show a single speed button that cycles
        const k = SPEEDS.findIndex(([s]) => s === v);
        this.speed = SPEEDS[(k + 1) % SPEEDS.length][0];
      } else { this.speed = v; this.paused = false; }
      this.renderSpeed();
    });
    $('btnBase').onclick = () => this.setBasemap(this.view.basemap === 'plain' ? 'satellite' : 'plain');
    let base = 'satellite';
    try { base = localStorage.getItem('worldsim.basemap') || base; } catch (e) { /* storage unavailable */ }
    this.setBasemap(base);
    $('btnLaws').onclick = () => this.showLaws();
    $('btnHistory').onclick = () => this.showHistory();
    $('btnChron').onclick = () => this.toggleChronicle();
    $('btnNew').onclick = () => this.showScenarios(true);
    $('btnHelp').onclick = () => this.showHelp();

    const modes = $('modes');
    modes.innerHTML = MODES.map((m) => `<button class="mode" data-mode="${m.id}" title="${m.name}${m.key ? ` (key ${m.key})` : ''}"><span class="tip">${m.name}</span></button>`).join('');
    modes.addEventListener('click', (e) => {
      const b = e.target.closest('.mode');
      if (b) this.setMode(b.dataset.mode);
    });

    const dock = $('dock');
    dock.innerHTML = `<div class="tabs" id="tabs">${TABS.map((t) => `<button class="tab" data-tab="${t.id}">${t.name}</button>`).join('')}
      <div class="spacer"></div><div class="brushctl" id="brushctl">Brush <input type="range" id="brush" min="1" max="12" value="${this.brushR}"><span id="brushv">${this.brushR}</span></div></div>
      <div class="tools" id="tools"></div>`;
    $('tabs').addEventListener('click', (e) => {
      const b = e.target.closest('.tab');
      if (b) { this.tab = b.dataset.tab; this.renderTools(); }
    });
    $('brush').oninput = (e) => { this.brushR = +e.target.value; $('brushv').textContent = this.brushR; };
    $('tools').addEventListener('click', (e) => {
      const b = e.target.closest('.tool');
      if (!b) return;
      const id = b.dataset.tool;
      if (id === 'warm' || id === 'cool' || id === 'resetclimate') {
        if (this.sim) this.act(() => (id === 'warm' ? P.warm : id === 'cool' ? P.cool : P.resetClimate)(this.sim));
        return;
      }
      this.setTool(this.tool === id && id !== 'inspect' ? 'inspect' : id);
    });

    const chron = $('chronicle');
    chron.innerHTML = `<header><h3>Chronicle</h3><button class="x" id="chronX" title="Hide">×</button></header>
      <div class="filters" id="filters">${Object.keys(FILTERS).map((f) => `<button data-f="${f}" class="${f === 'all' ? 'on' : ''}">${f}</button>`).join('')}</div>
      <div id="events"></div>`;
    $('chronX').onclick = () => this.toggleChronicle(false);
    $('filters').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      this.filter = b.dataset.f;
      for (const x of $('filters').children) x.classList.toggle('on', x === b);
      this.rebuildEvents();
    });
    $('events').addEventListener('click', (e) => {
      const row = e.target.closest('.ev');
      if (!row) return;
      const cell = +row.dataset.cell, civ = +row.dataset.civ;
      if (cell >= 0) this.view.centerOn(cell, 4);
      if (civ && this.sim.civs[civ]) this.select(civ, cell);
    });
    if (window.innerWidth <= 720) { $('side').classList.add('chron-hidden'); $('legend').classList.add('min'); }
    $('legend').addEventListener('click', (e) => {
      const r = e.target.closest('.row.click');
      if (r) { const c = this.sim.civs[+r.dataset.civ]; if (c) { this.select(c.id); const cap = this.sim.cities[c.capital]; if (cap) this.view.centerOn(cap.i); } return; }
      if (e.target.closest('h4')) $('legend').classList.toggle('min');
    });
    $('inspector').addEventListener('click', (e) => this.onInspectorClick(e));
    this.renderTools();
    this.renderSpeed();
  }

  setBasemap(b) {
    this.view.basemap = b === 'plain' ? 'plain' : 'satellite';
    this.view.tv = -1;
    this.view.dirty = true;
    $('btnBase').innerHTML = `<span class="lbl-long">${this.view.basemap === 'plain' ? 'Plain map' : 'Satellite'}</span><span class="lbl-short">Map</span>`;
    try { localStorage.setItem('worldsim.basemap', this.view.basemap); } catch (e) { /* storage unavailable */ }
  }

  setMode(id) {
    this.view.mode = id;
    this.view.dirty = true;
    for (const b of $('modes').children) b.classList.toggle('on', b.dataset.mode === id);
    this.renderLegend();
  }

  setTool(id) {
    this.tool = id;
    this.pickA = 0;
    const t = BY_ID[id];
    if (t && t.tab !== this.tab) { this.tab = t.tab; }
    this.renderTools();
    this.hint(id === 'inspect' ? '' : t ? t.hint : '');
    this.view.brush = null;
    $('map').classList.toggle('grab', id === 'inspect');
  }

  renderTools() {
    for (const b of $('tabs').querySelectorAll('.tab')) b.classList.toggle('on', b.dataset.tab === this.tab);
    $('brushctl').style.visibility = this.tab === 'terrain' ? 'visible' : 'hidden';
    let html = '';
    if (this.tab === 'climate') {
      html = [
        ['warm', 'warm', 'Warm +1 °C'], ['cool', 'cool', 'Cool −1 °C'], ['resetclimate', 'globe', 'Stop meddling'],
      ].map(([id, icon, name]) => `<button class="tool" data-tool="${id}" title="${name}"><span class="lb">${name}</span></button>`).join('') +
        `<div style="padding:6px 10px;font-size:12px;color:var(--muted);max-width:420px">Warming melts ice sheets, raises the seas and spreads deserts; cooling brings glaciers and land bridges. Watch it in the <b>Climate</b> and <b>Terrain</b> map modes.</div>`;
    } else {
      html = TOOLS.filter((t) => t.tab === this.tab).map((t) => {
        const img = t.swatch ? `<img class="icon sw" src="${swatchURL(t.swatch, t.id)}" alt="">` : '';
        return `<button class="tool ${t.danger ? 'danger' : ''} ${this.tool === t.id ? 'on' : ''}" data-tool="${t.id}" title="${t.hint}">${img}<span class="lb">${t.name}</span></button>`;
      }).join('');
    }
    $('tools').innerHTML = html;
  }

  renderSpeed() {
    for (const b of $('speed').children) {
      const v = +b.dataset.speed;
      b.classList.toggle('on', v === 0 ? this.paused : !this.paused && v === this.speed);
      b.classList.toggle('cur', v === this.speed);
    }
  }

  hint(text) {
    const h = $('hint');
    h.textContent = text;
    h.classList.toggle('hidden', !text);
  }

  toggleChronicle(force) {
    const side = $('side');
    const chron = $('chronicle');
    if (window.innerWidth <= 720) {
      const hidden = force === undefined ? !side.classList.contains('chron-hidden') : !force;
      side.classList.toggle('chron-hidden', hidden);
      chron.classList.remove('hidden');
      if (!hidden) $('inspector').classList.add('hidden');
    } else {
      chron.classList.toggle('hidden', force === undefined ? !chron.classList.contains('hidden') : !force);
    }
  }

  // ------------------------------------------------------------------ world lifecycle
  async startScenario(id, seed) {
    $('loading').classList.remove('hidden');
    this.closeModal();
    await new Promise((r) => setTimeout(r, 30));
    try {
      const sim = await loadScenario(id, seed);
      this.setSim(sim);
    } catch (err) {
      console.error(err);
      this.toast('Could not build that world: ' + err.message, 'err');
    }
    $('loading').classList.add('hidden');
  }

  setSim(sim) {
    this.sim = sim;
    this.view.setSim(sim);
    this.view.resize();
    // frame the interesting part of the world
    const v = this.view;
    v.cam.zoom = Math.max(v.minZoom(), Math.min(4, v.vw / W * 1.05));
    if (sim.scenario === 'ancient') { v.cam.x = 640; v.cam.y = 170; v.cam.zoom = Math.max(v.minZoom(), v.vw / 520); }
    else { v.cam.x = W / 2; v.cam.y = 256; }
    v.clampCam();
    this.select(0);
    $('events').innerHTML = '';
    for (const e of sim.log) this.addEvent(e, false);
    sim.on((e) => this.addEvent(e, true));
    $('worldname').textContent = SCENARIOS.find((s) => s.id === sim.scenario)?.name || sim.world.name;
    this.setMode(sim.scenario === 'ocean' ? 'terrain' : 'political');
    this.setTool(sim.scenario === 'ocean' ? 'raise' : 'inspect');
    if (sim.scenario === 'ocean') this.hint('Drag on the ocean to raise land, then paint biomes and spawn tribes.');
    this.paused = false;
    this.renderSpeed();
    this.updateTop(true);
  }

  // ------------------------------------------------------------------ per frame
  ticked(n) {
    this.ypsAcc += n;
  }

  frame(now) {
    if (!this.sim) return;
    // holding the brush still keeps building (or digging) in place
    if (this.stroking && now - this.lastStampT > 110) { this.lastStamp = null; this.paint(this.stroking.sx, this.stroking.sy); }
    if (now - this.ypsT > 1000) { this.yps = this.ypsAcc * 1000 / (now - this.ypsT); this.ypsAcc = 0; this.ypsT = now; }
    if (now - this.lastTop > 250) { this.updateTop(); this.lastTop = now; }
    if (now - this.lastIns > 600 && !$('inspector').classList.contains('hidden') && !this.paused) { this.renderInspector(); this.lastIns = now; }
    if (now - this.lastLegend > 1500) { this.renderLegend(); this.lastLegend = now; }
    if (this.toastQ.length && now - this.lastToast > 900) { this.showToast(this.toastQ.shift()); this.lastToast = now; }
  }

  updateTop() {
    const sim = this.sim;
    $('year').textContent = fmtYear(sim.year);
    const era = ERAS[sim.maxEra];
    const e = $('era');
    e.textContent = era.name;
    e.style.color = '';
    let civs = 0;
    for (let k = 1; k < MAXC; k++) if (sim.civs[k]) civs++;
    const T = sim.world.tempAnomaly;
    $('stats').innerHTML = `
      <div class="chip"><b>${fmtPop(sim.totalPop || 0)}</b><span>people</span></div>
      <div class="chip"><b>${civs}</b><span>realms</span></div>
      <div class="chip ${sim.wars.length ? 'warn' : ''}"><b>${sim.wars.length}</b><span>wars</span></div>
      <div class="chip opt"><b>${Math.round(sim.co2)}</b><span>CO₂ ppm</span></div>
      <div class="chip opt ${T > 1.5 ? 'warn' : ''}"><b>${T >= 0 ? '+' : ''}${T.toFixed(1)}°</b><span>temp</span></div>
      <div class="chip opt"><b>${sim.world.seaLevel >= 0 ? '+' : ''}${sim.world.seaLevel.toFixed(1)}m</b><span>sea</span></div>
      <div class="chip opt"><b>${this.paused ? '—' : Math.round(this.yps)}</b><span>yrs / sec</span></div>`;
  }

  // ------------------------------------------------------------------ events
  addEvent(e, live) {
    if (live && e.type === 'era' && /world enters/.test(e.text)) this.banner(ERAS[this.sim.maxEra].name, fmtYear(e.year));
    if (live && this.acting) this.acting.push(e);
    else if (live && TOAST_TYPES.has(e.type) && this.notable(e) && this.toastQ.length < 3) this.toastQ.push(e);
    const f = FILTERS[this.filter];
    if (f && !f.includes(e.type)) return;
    const list = $('events');
    const row = document.createElement('div');
    row.className = 'ev ' + e.type;
    row.dataset.cell = e.cell;
    row.dataset.civ = e.civs[0] || 0;
    row.innerHTML = `<span class="y">${fmtYear(e.year)}</span><span>${esc(e.text)}</span>`;
    list.prepend(row);
    while (list.childElementCount > 250) list.lastChild.remove();
  }

  /** Is an event worth a pop-up? Only when it touches a great realm or is a world-shaking moment. */
  notable(e) {
    const sim = this.sim;
    const world = sim.totalPop || 1;
    if (e.type === 'era' || e.minor) return false; // the banner covers world eras; realm eras and lost towns are routine
    if (/first to master|warming|cooling|seas (rise|fall)|ice age/i.test(e.text)) return true;
    if ((e.deaths || 0) > Math.max(1e5, world * 0.002)) return true;
    return e.civs.some((id) => { const c = sim.civs[id]; return c && c.pop > world * 0.04; });
  }

  /** Run a god power; toast what it did (or why it could not). */
  act(fn) {
    this.acting = [];
    let err;
    try { err = fn(); } finally {
      const evs = this.acting;
      this.acting = null;
      if (err) this.toast(err, 'err');
      else if (evs.length) this.showToast(evs[evs.length - 1]);
    }
    this.view.dirty = true;
  }

  rebuildEvents() {
    $('events').innerHTML = '';
    for (const e of this.sim.log) this.addEvent(e, false);
  }

  showToast(e) {
    const el = document.createElement('div');
    el.className = 'toast ' + (e.type || '');
    el.textContent = e.text;
    $('toasts').appendChild(el);
    while ($('toasts').childElementCount > 3) $('toasts').firstChild.remove();
    setTimeout(() => el.remove(), 4500);
  }

  toast(text, type = 'err') {
    this.showToast({ text, type });
  }

  banner(title, sub) {
    const b = $('banner');
    b.innerHTML = `${esc(title)}<small>${esc(sub)}</small>`;
    b.classList.add('show');
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => b.classList.remove('show'), 2600);
  }

  // ------------------------------------------------------------------ map interaction
  bindMap() {
    const cv = $('map');
    const pts = new Map();
    let drag = null, pinch = null, stroke = false;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
        drag = null;
        return;
      }
      drag = { x: e.offsetX, y: e.offsetY, sx: e.offsetX, sy: e.offsetY, moved: false, pan: e.button === 1 || e.button === 2 };
      const t = BY_ID[this.tool];
      if (t && t.brush !== undefined && !drag.pan && this.sim) {
        stroke = true;
        this.stroking = { sx: e.offsetX, sy: e.offsetY };
        this.lastStamp = null;
        this.paint(e.offsetX, e.offsetY);
      }
    });
    cv.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (p) { p.x = e.offsetX; p.y = e.offsetY; }
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        this.view.zoomAt(cx, cy, d / Math.max(1, pinch.d));
        this.view.cam.x -= (cx - pinch.cx) / this.view.cam.zoom;
        this.view.cam.y -= (cy - pinch.cy) / this.view.cam.zoom;
        this.view.clampCam();
        pinch = { d, cx, cy };
        return;
      }
      this.hover(e.offsetX, e.offsetY, e.pointerType);
      if (!drag) return;
      const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
      if (Math.abs(e.offsetX - drag.sx) + Math.abs(e.offsetY - drag.sy) > 6) drag.moved = true;
      if (stroke && !drag.pan) {
        this.stroking = { sx: e.offsetX, sy: e.offsetY };
        this.paint(e.offsetX, e.offsetY);
      } else if (drag.moved) {
        this.view.cam.x -= dx / this.view.cam.zoom;
        this.view.cam.y -= dy / this.view.cam.zoom;
        this.view.clampCam();
      }
      drag.x = e.offsetX; drag.y = e.offsetY;
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (stroke) {
        stroke = false;
        this.stroking = null;
        if (this.sim) { P.finishTerrain(this.sim); this.view.dirty = true; }
      } else if (drag && !drag.moved && !drag.pan && e.type === 'pointerup') {
        const cell = this.view.screenToCell(e.offsetX, e.offsetY);
        if (cell >= 0) this.applyTool(cell, e.offsetX, e.offsetY);
      }
      drag = null;
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => { $('tip').classList.add('hidden'); this.view.brush = null; });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.view.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
  }

  bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'Escape') { if (!$('modal').classList.contains('hidden') && this.sim) this.closeModal(); else this.setTool('inspect'); return; }
      if (!this.sim || !$('modal').classList.contains('hidden')) return;
      if (e.key === ' ') { e.preventDefault(); this.paused = !this.paused; this.renderSpeed(); return; }
      const m = MODES.find((x) => x.key && x.key === e.key);
      if (m) return this.setMode(m.id);
      const v = this.view;
      if (e.key === '+' || e.key === ']') v.zoomAt(v.vw / 2, v.vh / 2, 1.25);
      if (e.key === '_' || e.key === '[') v.zoomAt(v.vw / 2, v.vh / 2, 0.8);
      const step = 40 / v.cam.zoom;
      if (e.key === 'ArrowLeft') v.cam.x -= step;
      if (e.key === 'ArrowRight') v.cam.x += step;
      if (e.key === 'ArrowUp') v.cam.y -= step;
      if (e.key === 'ArrowDown') v.cam.y += step;
      v.clampCam();
    });
  }

  /** Brush along the pointer's path, stamping every half brush-width so fast strokes leave no gaps. */
  paint(sx, sy) {
    const cell = this.view.screenToCell(sx, sy);
    if (cell < 0 || !this.sim) return;
    const x = cell & (W - 1), y = cell >> 10;
    const last = this.lastStamp;
    if (!last) { this.stamp(x, y); return; }
    let dx = x - last.x;
    if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W;
    const dy = y - last.y;
    const step = Math.max(1, this.brushR * 0.5);
    const d = Math.hypot(dx, dy);
    if (d < step) return;
    const n = Math.min(16, Math.ceil(d / step));
    for (let k = 1; k <= n; k++) this.stamp(Math.round(last.x + (dx * k) / n), Math.round(last.y + (dy * k) / n));
  }

  stamp(x, y) {
    x = ((x % W) + W) % W;
    P.brushAt(this.sim, BY_ID[this.tool].brush, x, y, this.brushR);
    this.lastStamp = { x, y };
    this.lastStampT = performance.now();
    this.view.dirty = true;
  }

  hover(sx, sy, ptype) {
    const sim = this.sim;
    if (!sim) return;
    const cell = this.view.screenToCell(sx, sy);
    const t = BY_ID[this.tool];
    const brushy = t && (t.brush !== undefined || t.tab === 'disaster');
    if (cell >= 0 && brushy) {
      const r = t.brush !== undefined ? this.brushR : { meteor: 3.5, asteroid: 9, extinction: 24, quake: 8, volcano: 6, tsunami: 18, nuke: 4.5, famine: 9, flood: 6, fire: 2, storm: 5 }[t.id] || 3;
      this.view.brush = { x: cell & (W - 1), y: cell >> 10, r };
    } else this.view.brush = null;
    const tip = $('tip');
    if (cell < 0 || ptype === 'touch') { tip.classList.add('hidden'); return; }
    const w = sim.world;
    const civ = sim.civAt(cell);
    const city = sim.cities[w.cityAt[cell]];
    const lang = sim.langs[w.lang[cell]], rel = sim.religs[w.relig[cell]];
    let html = city ? `<b>${esc(city.name)}</b>${city.capital ? ' ★' : ''} <span class="m">${fmtPop(w.pop[cell])}</span><br>` : '';
    html += civ ? `<b style="color:${rgb(civ.color.map((v) => Math.min(255, v + 70)))}">${esc(sim.civName(civ))}</b><br>` : '';
    html += `<span class="m">${w.biomeName(cell)}${w.water[cell] ? '' : ` · ${fmtPop(w.pop[cell])} people`}</span>`;
    if (!w.water[cell] && (lang || rel)) html += `<br><span class="m">${lang ? esc(lang.name) : ''}${lang && rel ? ' · ' : ''}${rel ? esc(rel.name) : ''}</span>`;
    if (w.resource[cell]) html += `<br><span class="m">${RES[w.resource[cell]].name}</span>`;
    tip.innerHTML = html;
    tip.classList.remove('hidden');
    const bw = this.view.vw;
    tip.style.left = Math.min(sx + 14, bw - 270) + 'px';
    tip.style.top = (sy + 16) + 'px';
  }

  applyTool(cell) {
    this.act(() => this.runTool(cell));
    if (!$('inspector').classList.contains('hidden')) this.renderInspector();
  }

  runTool(cell) {
    const sim = this.sim;
    if (!sim) return;
    const w = sim.world;
    const o = w.owner[cell];
    const t = BY_ID[this.tool];
    let err = null;
    const needCiv = (fn) => (o ? fn() : 'Click inside a realm.');
    switch (this.tool) {
      case 'inspect': this.select(o, cell); return null;
      case 'tribe': err = P.spawnTribe(sim, cell); break;
      case 'city': err = P.foundCityAt(sim, cell); break;
      case 'war': case 'ally': {
        if (!o) { err = 'Click inside a realm.'; break; }
        if (!this.pickA || !sim.civs[this.pickA]) {
          this.pickA = o;
          this.view.selected = o;
          this.view.dirty = true;
          this.hint(this.tool === 'war' ? `Now click the realm ${sim.civs[o].base} should attack. (Esc to cancel)` : `Now click a realm to ally with ${sim.civs[o].base}.`);
          return null;
        }
        err = this.tool === 'war' ? P.inciteWar(sim, this.pickA, o) : P.allyCivs(sim, this.pickA, o);
        this.pickA = 0;
        this.hint(t.hint);
        break;
      }
      case 'peace': err = needCiv(() => P.peaceFor(sim, o)); break;
      case 'bless': err = needCiv(() => P.bless(sim, o, cell)); break;
      case 'curse': err = needCiv(() => P.curse(sim, o, cell)); break;
      case 'tech': err = needCiv(() => P.giftTech(sim, o, cell)); break;
      case 'rebel': err = needCiv(() => P.sparkRebellion(sim, o, cell)); break;
      case 'faith': err = needCiv(() => P.newFaith(sim, o, cell)); break;
      case 'plague': err = needCiv(() => P.startPlague(sim, o)); break;
      default:
        if (t && t.tab === 'disaster') err = P.disaster(sim, this.tool, cell);
    }
    return err;
  }

  // ------------------------------------------------------------------ inspector
  select(civId, cell = -1) {
    this.view.selected = civId || 0;
    this.selCell = cell;
    this.view.dirty = true;
    const ins = $('inspector');
    if (!civId && cell < 0) { ins.classList.add('hidden'); return; }
    ins.classList.remove('hidden');
    if (window.innerWidth <= 720) $('side').classList.add('chron-hidden');
    this.renderInspector();
    if (this.view.mode === 'diplomacy') this.renderLegend();
  }

  renderInspector() {
    const sim = this.sim, w = sim.world;
    const ins = $('inspector');
    const civ = sim.civs[this.view.selected];
    const cell = this.selCell;
    if (!civ) {
      if (cell < 0) { ins.classList.add('hidden'); return; }
      ins.innerHTML = this.cellHTML(cell);
      return;
    }
    const cap = sim.cities[civ.capital];
    const city = cell >= 0 && w.cityAt[cell] && sim.cities[w.cityAt[cell]] && sim.cities[w.cityAt[cell]].owner === civ.id ? sim.cities[w.cityAt[cell]] : null;
    const era = ERAS[civ.era];
    const area = civ.cells * 1530 * (COSLAT[Math.round(civ.cy || 128)] || 0.7);
    const lang = sim.langs[civ.lang], rel = sim.religs[civ.relig];
    const stab = Math.max(0, civ.stability);
    const stabCol = stab > 0.6 ? '#2b8a3e' : stab > 0.3 ? '#e67700' : '#c92a2a';
    const wars = sim.wars.filter((x) => x.a === civ.id || x.b === civ.id);
    const allies = [];
    for (let k = 1; k < MAXC; k++) if (sim.allyM[civ.id * MAXC + k] && sim.civs[k]) allies.push(sim.civs[k]);
    const nbs = civ.neighbors.map((k) => sim.civs[k]).filter(Boolean)
      .sort((a, b) => sim.opinion[civ.id * MAXC + a.id] - sim.opinion[civ.id * MAXC + b.id]).slice(0, 6);
    const pill = (c, extra = '') => `<span class="pill" data-civ="${c.id}"><i style="background:${rgb(c.color)}"></i>${esc(c.base)}${extra}</span>`;
    let html = `<div class="ins-head"><div class="flag" style="background:${rgb(civ.color)}"></div>
      <div class="nm"><b>${esc(sim.civName(civ))}</b><span>${civ.historical ? 'Historic · ' : ''}since ${fmtYear(civ.founded)}${cap ? ` · capital ${esc(cap.name)}` : ''}</span></div>
      <button class="x" data-act="close" title="Close">×</button></div>`;
    if (city) {
      html += `<div class="sect" style="margin-top:0"><h5>City</h5><b class="pix">${esc(city.name)}</b>${city.capital ? ' ★ capital' : ''}${city.port ? ' · port' : ''} · ${fmtPop(w.pop[city.i])} people · founded ${fmtYear(city.founded)}</div>`;
    }
    html += `<div class="kv">
      <div><span>Population</span><b>${fmtPop(civ.pop)}</b></div>
      <div><span>Area</span><b>${fmtPop(area)} km²</b></div>
      <div><span>Cities</span><b>${civ.cities.length}</b></div>
      <div><span>Era</span><b style="color:${rgb(era.color.map((v) => Math.max(v, 110)))}">${era.name}</b></div>
      <div><span>Economy</span><b>${fmtMoney(civ.wealth)}</b></div>
      <div><span>Per person</span><b>${fmtMoney(civ.wealth / Math.max(1, civ.pop))}</b></div>
      <div><span>Industry</span><b>${Math.round(civ.industry * 100)}%</b></div>
      <div><span>Military</span><b>${fmtPop(civ.power)}</b></div>
    </div>
    <div class="sect"><h5>Stability ${Math.round(stab * 100)}%${civ.blessed > 0 ? ' · blessed' : ''}${civ.cursed > 0 ? ' · cursed' : ''}${sim.cPlague[civ.id] > 0 ? ' · plague!' : ''}</h5><div class="bar"><i style="width:${stab * 100}%;background:${stabCol}"></i></div></div>
    <div class="sect"><h5>Knowledge</h5>Tech ${civ.tech.toFixed(2)} · latest: ${esc(civ.lastTech || '—')}</div>
    <div class="sect"><h5>Culture</h5>${lang ? `<b>${esc(lang.name)}</b> (${esc(lang.family)}) spoken by ${Math.round(civ.langShare * 100)}%` : 'No common tongue'}<br>
      ${rel ? `<b>${esc(rel.name)}</b> followed by ${Math.round(civ.religShare * 100)}%` : 'No state faith'}</div>`;
    if (wars.length) html += `<div class="sect"><h5>At war with</h5>${wars.map((x) => { const e = sim.civs[x.a === civ.id ? x.b : x.a]; return e ? pill(e, ` · ${sim.year - x.start}y`) : ''; }).join('')}</div>`;
    if (allies.length) html += `<div class="sect"><h5>Allies</h5>${allies.slice(0, 10).map((c) => pill(c)).join('')}</div>`;
    if (nbs.length) html += `<div class="sect"><h5>Neighbours</h5>${nbs.map((c) => pill(c, ` ${Math.round(sim.opinion[civ.id * MAXC + c.id])}`)).join('')}</div>`;
    html += `<canvas class="spark" id="spark"></canvas>
    <div class="actions">
      <button class="btn" data-act="follow">Go to</button>
      <button class="btn" data-act="war">Incite war…</button>
      <button class="btn" data-act="peace">Peace</button>
      <button class="btn" data-act="bless">Bless</button>
      <button class="btn" data-act="curse">Curse</button>
      <button class="btn" data-act="tech">Knowledge</button>
      <button class="btn" data-act="rebel">Rebellion</button>
      <button class="btn" data-act="plague">Plague</button>
    </div>`;
    ins.innerHTML = html;
    const pts = civ.history.map(([y, p]) => [y, p]);
    if (pts.length > 1) lineChart($('spark'), [{ label: 'Population', color: rgb(civ.color.map((v) => v * 0.8)), points: pts }], { fmt: fmtPop, min: 0 });
    else $('spark').remove();
  }

  cellHTML(cell) {
    const sim = this.sim, w = sim.world;
    const lang = sim.langs[w.lang[cell]], rel = sim.religs[w.relig[cell]];
    const res = w.resource[cell] ? RES[w.resource[cell]] : null;
    const water = w.water[cell];
    const T = water ? null : cellTemp(w, cell);
    return `<div class="ins-head"><div class="flag" style="background:${rgb(water ? [40, 96, 168] : BIOMES[w.biome[cell]].color)}"></div>
      <div class="nm"><b>${w.biomeName(cell)}</b><span>${water ? 'Water' : 'Wilderness'} · ${(90 - (cell >> 10) * 180 / 512).toFixed(0)}°, ${((cell & (W - 1)) * 360 / W - 180).toFixed(0)}°</span></div>
      <button class="x" data-act="close">×</button></div>
      <div class="kv">
        <div><span>Elevation</span><b>${Math.round(w.elev[cell] - (water ? w.seaLevel : 0))} m</b></div>
        ${water ? '' : `<div><span>Temperature</span><b>${T.toFixed(0)} °C</b></div>
        <div><span>Fertility</span><b>${Math.round(w.fert[cell] * 100)}%</b></div>
        <div><span>Forest</span><b>${Math.round(w.forest[cell] * 100)}%</b></div>
        <div><span>People</span><b>${fmtPop(w.pop[cell])}</b></div>
        <div><span>River</span><b>${w.river[cell] > w.riverMin ? 'yes' : '—'}</b></div>`}
      </div>
      ${res ? `<div class="sect"><h5>Resource</h5>${res.name} (usable from the ${ERAS[res.era].name})</div>` : ''}
      ${!water && (lang || rel) ? `<div class="sect"><h5>Culture</h5>${lang ? esc(lang.name) : '—'} · ${rel ? esc(rel.name) : '—'}</div>` : ''}
      <div class="actions">${water ? '' : '<button class="btn" data-act="tribe">Raise a tribe here</button>'}</div>`;
  }

  onInspectorClick(e) {
    const sim = this.sim;
    const pill = e.target.closest('.pill');
    if (pill) { this.select(+pill.dataset.civ); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const civ = sim.civs[this.view.selected];
    const act = b.dataset.act;
    const cap = civ && sim.cities[civ.capital];
    const cell = cap ? cap.i : this.selCell;
    if (['close', 'follow', 'war'].includes(act)) {
      if (act === 'close') this.select(0);
      else if (act === 'follow') { if (cap) this.view.centerOn(cap.i, 3); }
      else {
        this.setTool('war');
        this.pickA = civ.id;
        this.hint(`Now click the realm ${civ.base} should attack. (Esc to cancel)`);
      }
      return;
    }
    this.act(() => this.inspectorAction(act, civ, cell));
    this.renderInspector();
  }

  inspectorAction(act, civ, cell) {
    const sim = this.sim;
    let err = null;
    switch (act) {
      case 'peace': err = P.peaceFor(sim, civ.id); break;
      case 'bless': err = P.bless(sim, civ.id, cell); break;
      case 'curse': err = P.curse(sim, civ.id, cell); break;
      case 'tech': err = P.giftTech(sim, civ.id, cell); break;
      case 'rebel': err = P.sparkRebellion(sim, civ.id, this.selCell >= 0 && sim.world.owner[this.selCell] === civ.id ? this.selCell : cell); break;
      case 'plague': err = P.startPlague(sim, civ.id); break;
      case 'tribe': err = P.spawnTribe(sim, this.selCell); break;
    }
    return err;
  }

  // ------------------------------------------------------------------ legend
  renderLegend() {
    const L = this.view.legend();
    const el = $('legend');
    if (!L) { el.innerHTML = ''; return; }
    let body = '';
    if (L.items) {
      body += L.items.map((it) => `<div class="row ${it.civ ? 'click' : ''}" ${it.civ ? `data-civ="${it.civ}"` : ''} style="${it.dim ? 'opacity:.45' : ''}"><span class="sw" style="background:${rgb(it.color)}"></span>${esc(it.label)}</div>`).join('');
    }
    if (L.ramp) {
      const stops = L.ramp.stops.map(([t, c]) => `${rgb(c)} ${Math.round(t * 100)}%`).join(',');
      body += `<div class="rampbar" style="background:linear-gradient(90deg,${stops})"></div><div class="ramplabels">${L.labels.map((l) => `<span>${esc(l)}</span>`).join('')}</div>`;
    }
    if (L.note) body += `<div class="note">${esc(L.note)}</div>`;
    el.innerHTML = `<h4>${esc(L.title)}</h4><div class="body">${body}</div>`;
  }

  // ------------------------------------------------------------------ dialogs
  openModal(html, onClose) {
    const m = $('modal');
    m.innerHTML = `<div class="dialog">${html}</div>`;
    m.classList.remove('hidden');
    this.modalOpen = true;
    this.onModalClose = onClose;
    m.onclick = (e) => {
      if (e.target === m && this.sim) this.closeModal();
      const x = e.target.closest('[data-close]');
      if (x) this.closeModal();
    };
    return m;
  }

  closeModal() {
    $('modal').classList.add('hidden');
    $('modal').innerHTML = '';
    this.modalOpen = false;
    if (this.onModalClose) { const f = this.onModalClose; this.onModalClose = null; f(); }
  }

  showScenarios(cancellable) {
    const m = this.openModal(`
      <div class="head"><div><h2>WorldSim</h2><p>A god game on a pixel Earth. Pick a world, then watch peoples grow, trade, pray and fight across the ages — and meddle as much as you like.</p></div>
      ${cancellable ? '<button class="x" data-close title="Close">×</button>' : ''}</div>
      <div class="cards">${SCENARIOS.map((s, k) => `<button class="card ${k < 2 ? 'feature' : ''}" data-scn="${s.id}"><b>${esc(s.name)}</b><span>${esc(s.desc)}</span></button>`).join('')}</div>
      <div class="seedrow">Seed <input id="seed" placeholder="random" inputmode="numeric"> <span>Same seed + same world = same starting map and history (until you intervene).</span></div>`);
    m.querySelectorAll('[data-scn]').forEach((b) => {
      b.onclick = () => {
        const v = $('seed').value.trim();
        const seed = v ? (parseInt(v, 10) || [...v].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) : (Math.random() * 1e9) | 0;
        this.startScenario(b.dataset.scn, seed);
      };
    });
  }

  showLaws() {
    const L = this.sim.laws;
    const sw = (k, label, sub) => `<div class="law"><label>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</label><button class="switch ${L[k] ? 'on' : ''}" data-law="${k}" aria-pressed="${!!L[k]}"></button></div>`;
    const html = `<div class="head"><div><h2>Laws of the world</h2><p>Switch any force of history or nature on or off. Changes apply immediately.</p></div><button class="x" data-close>×</button></div>
      ${LAW_GROUPS.map(([g, laws]) => `<h3>${g}</h3><div class="laws">${laws.map(([k, l, s]) => sw(k, l, s)).join('')}</div>`).join('')}
      <h3>Rates</h3><div class="laws">${SLIDERS.map(([k, l, lo, hi]) => `<div class="law"><label>${l} <small id="v_${k}">${L[k].toFixed(1)}×</small></label><input type="range" min="${lo}" max="${hi}" step="0.1" value="${L[k]}" data-slider="${k}"></div>`).join('')}</div>`;
    const m = this.openModal(html);
    m.querySelectorAll('[data-law]').forEach((b) => {
      b.onclick = () => { const k = b.dataset.law; L[k] = !L[k]; b.classList.toggle('on', L[k]); b.setAttribute('aria-pressed', L[k]); };
    });
    m.querySelectorAll('[data-slider]').forEach((r) => {
      r.oninput = () => { const k = r.dataset.slider; L[k] = +r.value; $('v_' + k).textContent = L[k].toFixed(1) + '×'; };
    });
  }

  showHistory() {
    const sim = this.sim;
    const S = sim.stats;
    const html = `<div class="head"><div><h2>History of ${esc(sim.world.isEarth ? 'Earth' : sim.world.name)}</h2><p>Recorded every five years since ${fmtYear(S.length ? S[0].year : sim.year)}.</p></div><button class="x" data-close>×</button></div>
      <h3>Ages</h3><div class="timeline">${ERAS.map((e, k) => sim.eraYears[k] != null ? `<div style="border-color:${rgb(e.color)}">${e.name} · ${fmtYear(sim.eraYears[k])}</div>` : '').join('') || '<div>Still in the Stone Age</div>'}</div>
      <h3>Charts</h3>
      <div class="charts">
        <div class="chart"><h4>World population</h4><canvas id="c_pop"></canvas></div>
        <div class="chart"><h4>Realms & wars</h4><canvas id="c_civs"></canvas></div>
        <div class="chart"><h4>Technology</h4><canvas id="c_tech"></canvas></div>
        <div class="chart"><h4>CO₂ (ppm)</h4><canvas id="c_co2"></canvas></div>
        <div class="chart"><h4>Temperature vs pre-industrial (°C)</h4><canvas id="c_temp"></canvas></div>
        <div class="chart"><h4>Sea level (m)</h4><canvas id="c_sea"></canvas></div>
        <div class="chart"><h4>Forest cover</h4><canvas id="c_forest"></canvas></div>
        <div class="chart"><h4>Largest realms today</h4><canvas id="c_top"></canvas></div>
      </div>`;
    this.openModal(html);
    const s = (f) => S.map((r) => [r.year, f(r)]);
    lineChart($('c_pop'), [{ label: 'People', color: '#1c64d8', points: s((r) => r.pop) }], { log: true, fmt: fmtPop });
    lineChart($('c_civs'), [{ label: 'Realms', color: '#1098ad', points: s((r) => r.civs) }, { label: 'Wars', color: '#c92a2a', points: s((r) => r.wars) }], { legend: true, min: 0, fmt: (v) => Math.round(v) });
    lineChart($('c_tech'), [{ label: 'Leader', color: '#1c64d8', points: s((r) => r.maxTech) }, { label: 'Average', color: '#2b8a3e', points: s((r) => r.tech) }],
      { legend: true, span: 1, ticks: ERAS.map((e, k) => k), fmt: (v) => ERAS[Math.min(9, Math.round(v))].name.replace(' Age', '') });
    lineChart($('c_co2'), [{ label: 'CO₂', color: '#495057', points: s((r) => r.co2) }], { span: 40, fmt: (v) => Math.round(v) });
    lineChart($('c_temp'), [{ label: '°C', color: '#e8590c', points: s((r) => r.temp) }], { span: 1, fmt: (v) => (v > 0 ? '+' : '') + v.toFixed(1) });
    lineChart($('c_sea'), [{ label: 'm', color: '#1971c2', points: s((r) => r.sea) }], { span: 1, fmt: (v) => (v > 0 ? '+' : '') + v.toFixed(1) });
    const f0 = S.length ? S[0].forest || 1 : 1;
    lineChart($('c_forest'), [{ label: 'forest', color: '#2b8a3e', points: s((r) => (r.forest || 0) / f0 * 100) }], { fmt: (v) => Math.round(v) + '%', min: 0 });
    const top = [...sim.alive()].sort((a, b) => b.pop - a.pop).slice(0, 6);
    lineChart($('c_top'), top.map((c) => ({ label: c.base, color: rgb(c.color.map((v) => v * 0.85)), points: c.history.map(([y, p]) => [y, p]) })), { legend: true, fmt: fmtPop, min: 0 });
  }

  showHelp() {
    this.openModal(`<div class="head"><div><h2>How to play</h2></div><button class="x" data-close>×</button></div>
      <p>You are a god watching a world. Peoples settle fertile land, found cities, research their way from the Stone Age to the Space Age, spread languages and faiths, trade resources, pollute, and fight over borders. Nothing is scripted: history is whatever happens.</p>
      <h3>Watch</h3><p>Use the map modes on the left: <b>Nations</b>, <b>Population</b>, <b>Cities & lights</b>, <b>Languages</b>, <b>Religions</b>, <b>Economy</b>, <b>Industry</b>, <b>Technology</b>, <b>Resources</b>, <b>Environment</b>, <b>Climate</b> and <b>Diplomacy</b>. Click a realm to inspect it; click chronicle entries to jump to them. <b>History</b> shows charts and the ages.</p>
      <h3>Meddle</h3><p>Pick a power in the bottom dock and click the map. <b>Peoples</b>: raise tribes, found cities, incite wars (click the attacker, then the target), make peace or alliances, bless, curse, gift knowledge, spark rebellions, send prophets and plagues. <b>Disasters</b>: meteors to planet-killers, earthquakes, volcanoes, tsunamis, fires, floods, famine, hurricanes and nukes. <b>Terrain</b>: drag to raise or sink land and paint biomes. <b>Climate</b>: warm or cool the planet.</p>
      <h3>Rules</h3><p>Open <b>Laws</b> to switch wars, rebellions, plagues, disasters, the greenhouse effect, sea-level change and more on or off, and to set how often they happen.</p>
      <h3>Controls</h3><p>Drag to pan (right-drag while painting), wheel or pinch to zoom. <span class="kbd">Space</span> pause · <span class="kbd">1</span>–<span class="kbd">0</span> map modes · <span class="kbd">Esc</span> cancel a power · arrows pan · <span class="kbd">[</span> <span class="kbd">]</span> zoom.</p>
      <p style="font-size:12px">Earth data: NASA Blue Marble, topography and night lights (public domain), Natural Earth borders (public domain), GeoNames cities (CC BY 4.0). The simulation is a game, not a forecast.</p>`);
  }
}
