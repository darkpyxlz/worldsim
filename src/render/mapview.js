// Pixel map renderer: composes the 1024x512 world into an image per map mode,
// then draws it (wrapped east-west) with markers, labels and effects on top.
import { W, H, N, LAT, COSLAT } from '../world/world.js';
import { B, BIOMES, BIOME_FOREST, baseTemp } from '../world/biomes.js';
import { polarAmp } from '../world/climate.js';
import { ERAS, RES, MAXC } from '../sim/tables.js';
import { fmtPop, fmtMoney } from '../core/util.js';

export const MODES = [
  { id: 'terrain', name: 'Terrain', icon: 'terrain', key: '1' },
  { id: 'political', name: 'Nations', icon: 'political', key: '2' },
  { id: 'population', name: 'Population', icon: 'population', key: '3' },
  { id: 'cities', name: 'Cities & lights', icon: 'lights', key: '4' },
  { id: 'language', name: 'Languages', icon: 'language', key: '5' },
  { id: 'religion', name: 'Religions', icon: 'religion', key: '6' },
  { id: 'economy', name: 'Economy', icon: 'economy', key: '7' },
  { id: 'industry', name: 'Industry', icon: 'industry', key: '8' },
  { id: 'tech', name: 'Technology', icon: 'techmode', key: '9' },
  { id: 'resources', name: 'Resources', icon: 'resources', key: '0' },
  { id: 'environment', name: 'Environment', icon: 'environment', key: '-' },
  { id: 'climate', name: 'Climate', icon: 'climate', key: '=' },
  { id: 'diplomacy', name: 'Diplomacy', icon: 'diplomacy', key: '' },
];

const pk = (r, g, b) => (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
const R = (c) => c & 255, G = (c) => (c >> 8) & 255, Bl = (c) => (c >> 16) & 255;
const mixc = (c, r, g, b, t) => pk(R(c) + (r - R(c)) * t, G(c) + (g - G(c)) * t, Bl(c) + (b - Bl(c)) * t);
const scale = (c, f) => pk(Math.min(255, R(c) * f), Math.min(255, G(c) * f), Math.min(255, Bl(c) * f));
const lum = (c) => (R(c) * 0.3 + G(c) * 0.59 + Bl(c) * 0.11);

function ramp(stops) {
  // stops: [[t, [r,g,b]], ...] -> 256-entry LUT
  const lut = new Uint32Array(256);
  for (let k = 0; k < 256; k++) {
    const t = k / 255;
    let a = stops[0], b = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s++) if (t >= stops[s][0] && t <= stops[s + 1][0]) { a = stops[s]; b = stops[s + 1]; break; }
    const u = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]);
    lut[k] = pk(a[1][0] + (b[1][0] - a[1][0]) * u, a[1][1] + (b[1][1] - a[1][1]) * u, a[1][2] + (b[1][2] - a[1][2]) * u);
  }
  lut.stops = stops;
  return lut;
}
// Muted, satellite-like land colours by biome id (see biomes.js)
const SAT = [null, [236, 240, 244], [122, 120, 100], [40, 62, 42], [46, 80, 40], [108, 120, 66], [140, 128, 90], [198, 172, 126],
  [146, 132, 82], [30, 66, 32], [54, 74, 52], [118, 110, 98], [72, 64, 58], [200, 70, 20]];

/** A small vector "at war" mark: two crossed strokes. */
function crossedSwords(ctx, x, y, r, color) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export const RAMPS = {
  heat: ramp([[0, [18, 14, 34]], [0.3, [64, 26, 96]], [0.55, [190, 48, 70]], [0.78, [250, 150, 40]], [1, [255, 250, 200]]]),
  industry: ramp([[0, [40, 34, 30]], [0.3, [120, 70, 40]], [0.6, [230, 130, 40]], [0.85, [255, 210, 80]], [1, [255, 255, 230]]]),
  wealth: ramp([[0, [150, 40, 40]], [0.35, [220, 150, 50]], [0.6, [200, 210, 70]], [0.8, [70, 190, 90]], [1, [60, 210, 230]]]),
  temp: ramp([[0, [70, 30, 140]], [0.25, [60, 110, 220]], [0.45, [200, 230, 250]], [0.6, [140, 210, 110]], [0.75, [250, 210, 70]], [0.88, [240, 110, 40]], [1, [170, 20, 30]]]),
  opinion: ramp([[0, [200, 40, 40]], [0.5, [120, 120, 125]], [1, [60, 200, 90]]]),
};

export class MapView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.layer = document.createElement('canvas');
    this.layer.width = W; this.layer.height = H;
    this.lctx = this.layer.getContext('2d');
    this.img = this.lctx.createImageData(W, H);
    this.pix = new Uint32Array(this.img.data.buffer);
    this.terrain = new Uint32Array(N);
    this.tv = -1; this.tTick = -99; this.tSea = 0;
    this.mode = 'political';
    this.basemap = 'satellite'; // 'satellite' | 'plain'
    this.cam = { x: W / 2, y: H / 2, zoom: 2 };
    this.vw = 1; this.vh = 1; this.dpr = 1;
    this.dirty = true;
    this.selected = 0;
    this.pick = null; // first civ of a two-step tool
    this.brush = null; // {x, y, r}
    this.hoverCell = -1;
    this.anim = [];
    this.shake = 0;
    this.showLabels = true;
    this.civRGB = new Uint32Array(MAXC);
    this.sim = null;
  }

  setSim(sim) {
    this.sim = sim;
    this.tv = -1;
    this.selected = 0;
    this.pick = null;
    this.anim = [];
    this.dirty = true;
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.vw = Math.max(1, r.width); this.vh = Math.max(1, r.height);
    this.canvas.width = Math.round(this.vw * this.dpr);
    this.canvas.height = Math.round(this.vh * this.dpr);
    this.clampCam();
  }

  minZoom() { return Math.max(0.6, this.vh / H); }
  clampCam() {
    const c = this.cam;
    c.zoom = Math.max(this.minZoom(), Math.min(14, c.zoom));
    c.x = ((c.x % W) + W) % W;
    const half = this.vh / 2 / c.zoom;
    c.y = H * c.zoom <= this.vh ? H / 2 : Math.max(half, Math.min(H - half, c.y));
  }
  zoomAt(sx, sy, f) {
    const before = this.screenToWorld(sx, sy);
    this.cam.zoom *= f;
    this.clampCam();
    const after = this.screenToWorld(sx, sy);
    this.cam.x += before.x - after.x;
    this.cam.y += before.y - after.y;
    this.clampCam();
  }
  screenToWorld(sx, sy) {
    const c = this.cam;
    return { x: c.x + (sx - this.vw / 2) / c.zoom, y: c.y + (sy - this.vh / 2) / c.zoom };
  }
  screenToCell(sx, sy) {
    const p = this.screenToWorld(sx, sy);
    const y = Math.floor(p.y);
    if (y < 0 || y >= H) return -1;
    const x = ((Math.floor(p.x) % W) + W) % W;
    return (y << 10) | x;
  }
  worldToScreen(x, y) {
    const c = this.cam;
    let dx = x - c.x;
    dx = ((dx % W) + W * 1.5) % W - W / 2;
    return { x: this.vw / 2 + dx * c.zoom, y: this.vh / 2 + (y - c.y) * c.zoom };
  }
  centerOn(i, zoom) {
    this.cam.x = (i & (W - 1)) + 0.5;
    this.cam.y = (i >> 10) + 0.5;
    if (zoom) this.cam.zoom = Math.max(this.cam.zoom, zoom);
    this.clampCam();
  }

  // ---------------------------------------------------------------- terrain
  buildTerrain() {
    if (this.basemap === 'plain') return this.buildPlain();
    const w = this.sim.world;
    const { water, elev, biome, forest, river, shade, noise, ocean } = w;
    const sea = w.seaLevel;
    const T = this.terrain;
    const rmin = w.riverMin;
    const BC = BIOMES.map((b, k) => SAT[k] || b.color);
    for (let i = 0; i < N; i++) {
      const x = i & (W - 1), y = i >> 10;
      const nz = (noise[i] - 128) / 128;
      let r, g, b;
      if (water[i]) {
        const depth = Math.max(0, sea - elev[i]);
        const t = Math.sqrt(Math.min(1, depth / 4500));
        if (ocean[i]) { r = 30 - 22 * t; g = 74 - 56 * t; b = 112 - 62 * t; } else { r = 30; g = 70; b = 100; }
        // shallow water next to land is lighter
        const l = x === 0 ? i + W - 1 : i - 1, rr = x === W - 1 ? i - W + 1 : i + 1, u = y > 0 ? i - W : i, d = y < H - 1 ? i + W : i;
        if (!water[l] || !water[rr] || !water[u] || !water[d]) { r += 14; g += 22; b += 18; }
      } else {
        const bi = biome[i];
        const c = BC[bi];
        r = c[0]; g = c[1]; b = c[2];
        const fMax = BIOME_FOREST[bi];
        if (fMax > 0.3 && forest[i] < fMax * 0.55) {
          // cleared forest becomes farmland
          const t = 1 - forest[i] / (fMax * 0.55);
          r += (138 - r) * t * 0.55; g += (128 - g) * t * 0.55; b += (84 - b) * t * 0.55;
        } else if (fMax < 0.3 && forest[i] > 0.4) {
          r *= 0.8; g *= 0.92; b *= 0.8;
        }
        const e = elev[i];
        if (bi !== B.ICE && bi !== B.LAVA) {
          if (e > 1600) { const t = Math.min(1, (e - 1600) / 1800) * 0.65; r += (112 - r) * t; g += (102 - g) * t; b += (90 - b) * t; }
          if (e > 3800 || (e > 2800 && Math.abs(LAT[y]) > 40)) { r = 236; g = 238; b = 242; }
        }
        const s = shade[i];
        r *= s; g *= s; b *= s;
        if (river[i] > rmin) {
          const t = Math.min(0.85, 0.35 + Math.log(river[i] / rmin) * 0.18);
          r += (34 - r) * t * 0.7; g += (78 - g) * t * 0.7; b += (112 - b) * t * 0.7;
        }
        r += nz * 2; g += nz * 2; b += nz * 2;
      }
      T[i] = pk(Math.max(0, Math.min(255, r)), Math.max(0, Math.min(255, g)), Math.max(0, Math.min(255, b)));
    }
    this.tv = w.terrainVersion;
    this.tTick = this.sim.tickNo;
    this.tSea = sea;
  }

  /** Plain atlas basemap: white land, pale grey sea, dark coastline, grey relief and rivers. */
  buildPlain() {
    const w = this.sim.world;
    const { water, elev, biome, river, shade } = w;
    const T = this.terrain;
    const rmin = w.riverMin;
    for (let i = 0; i < N; i++) {
      const x = i & (W - 1), y = i >> 10;
      const l = x === 0 ? i + W - 1 : i - 1, rr = x === W - 1 ? i - W + 1 : i + 1, u = y > 0 ? i - W : i, d = y < H - 1 ? i + W : i;
      if (water[i]) {
        const coast = !water[l] || !water[rr] || !water[u] || !water[d];
        T[i] = coast ? pk(196, 202, 210) : pk(222, 226, 231);
        continue;
      }
      const coast = water[l] || water[rr] || water[u] || water[d];
      if (coast) { T[i] = pk(70, 74, 80); continue; }
      let v = 252 - Math.max(0, Math.min(1, (elev[i] - 1200) / 3500)) * 26;
      v *= 0.9 + 0.1 * Math.min(1.1, shade[i]);
      if (biome[i] === B.ICE) v = 255;
      if (river[i] > rmin * 2.5) v = Math.min(v, 205);
      T[i] = pk(v, v, Math.min(255, v + 2));
    }
    this.tv = w.terrainVersion;
    this.tTick = this.sim.tickNo;
    this.tSea = w.seaLevel;
  }

  // ---------------------------------------------------------------- composition
  composite(now = 0) {
    const sim = this.sim;
    if (!sim) return;
    const w = sim.world;
    if (this.tv !== w.terrainVersion || sim.tickNo - this.tTick > 12 || Math.abs(w.seaLevel - this.tSea) > 0.5) this.buildTerrain();
    const { owner } = w;
    const civRGB = this.civRGB;
    for (let o = 0; o < MAXC; o++) {
      const c = sim.civs[o];
      civRGB[o] = c ? pk(c.color[0], c.color[1], c.color[2]) : 0;
    }
    const P = this.pix, T = this.terrain;
    const mode = this.mode;
    const sel = this.selected && sim.civs[this.selected] ? this.selected : 0;
    const fn = this['m_' + mode] || this.m_political;
    fn.call(this, sim, w, P, T, sel);
    // live hazards on top of every mode
    const fire = w.fire, flood = w.flood;
    if (sim.fires.length) for (const i of sim.fires) if (fire[i]) P[i] = (i * 7 + (now >> 6)) % 3 ? pk(255, 120 + (i % 5) * 20, 30) : pk(255, 220, 90);
    if (sim.floods.length) for (const i of sim.floods) if (flood[i]) P[i] = mixc(P[i], 70, 140, 230, 0.6);
    if (sim.lava.length) for (let k = 0; k < sim.lava.length; k += 2) { const i = sim.lava[k]; P[i] = (i + (now >> 7)) % 4 ? pk(230, 70, 20) : pk(255, 170, 40); }
    this.lctx.putImageData(this.img, 0, 0);
    this.dirty = false;
  }

  /** Shared loop for "colour by realm" modes. colorOf(o) -> packed colour or 0 for terrain. */
  realmLoop(sim, w, P, T, sel, colorOf, strength = 0.62, dimWild = 0.75) {
    const { owner, water, stamp } = w;
    const tick = sim.tickNo;
    const warFlag = sim.cWarFlag, plague = sim.cPlague;
    const cache = new Uint32Array(MAXC);
    for (let o = 1; o < MAXC; o++) cache[o] = sim.civs[o] ? colorOf(o) : 0;
    for (let i = 0; i < N; i++) {
      const o = owner[i];
      const t = T[i];
      if (!o || water[i]) { P[i] = water[i] ? t : scale(t, this.basemap === 'plain' ? 0.97 : dimWild); continue; }
      const c = cache[o];
      const x = i & (W - 1), y = i >> 10;
      const l = owner[x === 0 ? i + W - 1 : i - 1], r = owner[x === W - 1 ? i - W + 1 : i + 1];
      const u = y > 0 ? owner[i - W] : o, d = y < H - 1 ? owner[i + W] : o;
      const edge = l !== o || r !== o || u !== o || d !== o;
      let v;
      if (edge) v = o === sel ? (this.basemap === 'plain' ? pk(0, 0, 0) : pk(255, 255, 255)) : scale(c, 0.55);
      else {
        v = mixc(t, R(c), G(c), Bl(c), strength);
        if (o === sel) v = scale(v, 1.25);
      }
      if (warFlag[o] && tick - stamp[i] <= 1) v = mixc(v, 255, 240, 200, 0.55);
      if (plague[o] > 0) v = mixc(v, 120, 200, 60, 0.28);
      P[i] = v;
    }
  }

  m_terrain(sim, w, P, T) {
    const { owner, water } = w;
    for (let i = 0; i < N; i++) {
      const o = owner[i];
      if (o && !water[i]) {
        const x = i & (W - 1), y = i >> 10;
        const r = owner[x === W - 1 ? i - W + 1 : i + 1], d = y < H - 1 ? owner[i + W] : o;
        if (r !== o || d !== o) { P[i] = scale(T[i], 0.55); continue; }
      }
      P[i] = T[i];
    }
  }

  m_political(sim, w, P, T, sel) {
    this.realmLoop(sim, w, P, T, sel, (o) => this.civRGB[o]);
  }

  m_tech(sim, w, P, T, sel) {
    this.realmLoop(sim, w, P, T, sel, (o) => {
      const c = sim.civs[o];
      const e = ERAS[c.era].color;
      const f = 0.8 + (c.tech - c.era) * 0.4;
      return pk(e[0] * f, e[1] * f, e[2] * f);
    }, 0.75, 0.5);
  }

  m_economy(sim, w, P, T, sel) {
    this.realmLoop(sim, w, P, T, sel, (o) => {
      const c = sim.civs[o];
      const pc = c.wealth / Math.max(1, c.pop);
      const t = Math.max(0, Math.min(1, (Math.log10(Math.max(1, pc)) - 2.4) / 2.9));
      return RAMPS.wealth[(t * 255) | 0];
    }, 0.78, 0.45);
  }

  m_diplomacy(sim, w, P, T, sel) {
    this.realmLoop(sim, w, P, T, sel, (o) => {
      if (!sel) {
        const c = sim.civs[o];
        return c.wars ? pk(220, 60, 50) : pk(130, 130, 140);
      }
      if (o === sel) return pk(250, 250, 250);
      if (sim.warM[sel * MAXC + o]) return pk(230, 40, 40);
      if (sim.allyM[sel * MAXC + o]) return pk(60, 130, 250);
      const v = sim.opinion[sel * MAXC + o];
      return RAMPS.opinion[Math.max(0, Math.min(255, ((v + 100) / 200) * 255)) | 0];
    }, 0.75, 0.5);
  }

  categorical(sim, w, P, T, arr, table) {
    const { owner, water } = w;
    const n = table.length;
    const col = new Uint32Array(n);
    for (let k = 1; k < n; k++) { const e = table[k]; col[k] = e ? pk(e.color[0], e.color[1], e.color[2]) : 0; }
    for (let i = 0; i < N; i++) {
      if (water[i]) { P[i] = scale(T[i], 0.8); continue; }
      const v = arr[i];
      const t = T[i];
      if (!v || !col[v]) { P[i] = scale(t, 0.45); continue; }
      const c = col[v];
      const x = i & (W - 1), y = i >> 10;
      const r = x === W - 1 ? i - W + 1 : i + 1, d = y < H - 1 ? i + W : i;
      let p = mixc(t, R(c), G(c), Bl(c), 0.72);
      if (arr[r] !== v || arr[d] !== v) p = scale(c, 0.6);
      else {
        const o = owner[i];
        if (o && (owner[r] !== o || owner[d] !== o)) p = scale(p, 0.7);
      }
      P[i] = p;
    }
  }
  m_language(sim, w, P, T) { this.categorical(sim, w, P, T, w.lang, sim.langs); }
  m_religion(sim, w, P, T) { this.categorical(sim, w, P, T, w.relig, sim.religs); }

  m_population(sim, w, P, T) {
    const { pop, water, owner } = w;
    const lut = RAMPS.heat;
    for (let i = 0; i < N; i++) {
      if (water[i]) { P[i] = scale(T[i], 0.35); continue; }
      const d = pop[i] / COSLAT[i >> 10];
      if (d < 1) { P[i] = scale(T[i], 0.3); continue; }
      const t = Math.max(0, Math.min(1, (Math.log10(d) - 1) / 6));
      let c = lut[(t * 255) | 0];
      const o = owner[i];
      if (o) {
        const x = i & (W - 1), y = i >> 10;
        const r = owner[x === W - 1 ? i - W + 1 : i + 1], dn = y < H - 1 ? owner[i + W] : o;
        if (r !== o || dn !== o) c = mixc(c, 0, 0, 0, 0.35);
      }
      P[i] = c;
    }
  }

  m_cities(sim, w, P, T) {
    const { pop, water, industry, owner, cityAt } = w;
    const eraOf = sim.cEra;
    for (let i = 0; i < N; i++) {
      const t = T[i];
      if (water[i]) { P[i] = pk(R(t) * 0.12, G(t) * 0.14, Bl(t) * 0.22); continue; }
      const o = owner[i];
      const eraF = o ? 0.25 + eraOf[o] * 0.12 : 0.15;
      const L = Math.log10(1 + pop[i] * (0.2 + industry[i] * 2) * eraF) / 6.5;
      const base = lum(t) * 0.12;
      const v = Math.min(1, L);
      P[i] = pk(base + v * v * 255, base + v * v * 200, base * 1.2 + v * v * v * 120);
      if (cityAt[i]) P[i] = pk(255, 240, 190);
    }
  }

  m_industry(sim, w, P, T) {
    const { industry, water, owner } = w;
    const lut = RAMPS.industry;
    for (let i = 0; i < N; i++) {
      if (water[i]) { P[i] = scale(T[i], 0.4); continue; }
      const v = industry[i];
      if (v < 0.01) { P[i] = scale(T[i], 0.38); continue; }
      let c = lut[Math.min(255, (Math.sqrt(v) * 255) | 0)];
      const o = owner[i];
      if (o) {
        const x = i & (W - 1), y = i >> 10;
        const r = owner[x === W - 1 ? i - W + 1 : i + 1], dn = y < H - 1 ? owner[i + W] : o;
        if (r !== o || dn !== o) c = scale(c, 0.6);
      }
      P[i] = c;
    }
  }

  m_resources(sim, w, P, T) {
    const { resource, water, owner } = w;
    const cols = RES.map((r) => (r ? pk(r.color[0], r.color[1], r.color[2]) : 0));
    for (let i = 0; i < N; i++) {
      const t = T[i];
      const g = lum(t) * 0.55;
      if (water[i]) { P[i] = pk(g * 0.5, g * 0.6, g * 0.9); continue; }
      const res = resource[i];
      if (!res) {
        const o = owner[i];
        if (o) {
          const x = i & (W - 1), y = i >> 10;
          const r = owner[x === W - 1 ? i - W + 1 : i + 1], dn = y < H - 1 ? owner[i + W] : o;
          if (r !== o || dn !== o) { P[i] = pk(g * 0.5, g * 0.5, g * 0.5); continue; }
        }
        P[i] = pk(g, g, g);
        continue;
      }
      const o = owner[i];
      const used = o && sim.cEra[o] >= RES[res].era;
      P[i] = used ? cols[res] : mixc(cols[res], g, g, g, 0.55);
    }
  }

  m_environment(sim, w, P, T) {
    const { water, forest, pollution, scorch, biome, pop } = w;
    for (let i = 0; i < N; i++) {
      const t = T[i];
      if (water[i]) { P[i] = scale(t, 0.75); continue; }
      const b = biome[i];
      const l = lum(t);
      let c = pk(l * 0.42, l * 0.42, l * 0.44);
      if (b === B.ICE) c = pk(235, 240, 248);
      else if (b === B.WASTE) c = pk(70, 64, 60);
      else {
        const f = forest[i], fMax = BIOME_FOREST[b];
        if (f > 0.05) c = mixc(c, 30, 130, 50, Math.min(1, f * 1.1));
        if (fMax > 0.3 && f < fMax * 0.6 && pop[i] > 20) c = mixc(c, 214, 182, 96, Math.min(0.8, (fMax * 0.6 - f) * 1.4));
        if (b === B.DESERT) c = mixc(c, 120, 108, 84, 0.5);
      }
      const p = pollution[i];
      if (p > 0.02) c = mixc(c, 150, 40, 170, Math.min(0.85, p * 0.9));
      if (scorch[i] > 0.05) c = mixc(c, 20, 16, 14, Math.min(0.8, scorch[i]));
      P[i] = c;
    }
  }

  m_climate(sim, w, P, T) {
    const { water, climBase, biome } = w;
    const lut = RAMPS.temp;
    const d = w.tempAnomaly - w.climRef;
    const A = w.tempAnomaly;
    for (let i = 0; i < N; i++) {
      const y = i >> 10;
      const amp = polarAmp(y);
      const temp = water[i] ? baseTemp(LAT[y], 0) + A * amp : climBase[i] + d * amp;
      const t = Math.max(0, Math.min(1, (temp + 40) / 75));
      let c = lut[(t * 255) | 0];
      if (water[i]) c = scale(c, 0.62);
      else if (biome[i] === B.ICE) c = mixc(c, 255, 255, 255, 0.5);
      c = mixc(c, R(T[i]), G(T[i]), Bl(T[i]), 0.22);
      P[i] = c;
    }
  }

  // ---------------------------------------------------------------- legend
  legend() {
    const sim = this.sim;
    if (!sim) return null;
    const top = (arr, pops, n = 8) => {
      const out = [];
      for (let k = 1; k < arr.length; k++) if (arr[k] && pops[k] > 0) out.push([k, pops[k]]);
      out.sort((a, b) => b[1] - a[1]);
      return out.slice(0, n).map(([k, p]) => ({ color: arr[k].color, label: `${arr[k].name} · ${fmtPop(p)}` }));
    };
    switch (this.mode) {
      case 'terrain': {
        const items = [B.GRASS, B.FOREST, B.JUNGLE, B.SAVANNA, B.SHRUB, B.DESERT, B.TAIGA, B.TUNDRA, B.ALPINE, B.ICE]
          .map((b) => ({ color: BIOMES[b].color, label: BIOMES[b].name }));
        items.push({ color: [170, 168, 88], label: 'Farmland (cleared)' });
        return { title: 'Terrain', items };
      }
      case 'political': {
        const civs = [...sim.alive()].sort((a, b) => b.pop - a.pop).slice(0, 8);
        return { title: 'Largest realms', items: civs.map((c) => ({ color: c.color, label: `${sim.civName(c)} · ${fmtPop(c.pop)}`, civ: c.id })) };
      }
      case 'language': return { title: 'Most spoken languages', items: top(sim.langs, sim.langPop) };
      case 'religion': return { title: 'Largest faiths', items: top(sim.religs, sim.religPop) };
      case 'population': return { title: 'People per cell', ramp: RAMPS.heat, labels: ['10', '1K', '100K', '10M'] };
      case 'cities': return { title: 'Cities & night lights', items: [{ color: [255, 240, 190], label: 'City' }, { color: [200, 160, 60], label: 'Lit, industrial land' }] };
      case 'economy': return { title: 'Wealth per person', ramp: RAMPS.wealth, labels: [fmtMoney(250), fmtMoney(5000), fmtMoney(1e5)] };
      case 'industry': return { title: 'Industrial concentration', ramp: RAMPS.industry, labels: ['none', 'some', 'heavy'] };
      case 'tech': return { title: 'Era', items: ERAS.map((e, k) => ({ color: e.color, label: e.name, dim: k > sim.maxEra })) };
      case 'resources': return { title: 'Resources (bright = being extracted)', items: RES.filter(Boolean).map((r) => ({ color: r.color, label: `${r.name} · ${ERAS[r.era].name}` })) };
      case 'environment': return { title: 'Human footprint', items: [{ color: [30, 130, 50], label: 'Forest' }, { color: [214, 182, 96], label: 'Farmland' }, { color: [150, 40, 170], label: 'Pollution' }, { color: [40, 34, 30], label: 'Scorched / ruined' }, { color: [235, 240, 248], label: 'Ice' }] };
      case 'climate': return { title: `Temperature · ${sim.world.tempAnomaly >= 0 ? '+' : ''}${sim.world.tempAnomaly.toFixed(1)} °C vs pre-industrial`, ramp: RAMPS.temp, labels: ['-40 °C', '0', '+35 °C'] };
      case 'diplomacy': return this.selected && sim.civs[this.selected]
        ? { title: `Relations of ${sim.civs[this.selected].base}`, items: [{ color: [230, 40, 40], label: 'At war' }, { color: [60, 130, 250], label: 'Allied' }, { color: [60, 200, 90], label: 'Friendly' }, { color: [200, 40, 40], label: 'Hostile' }] }
        : { title: 'Diplomacy', items: [{ color: [220, 60, 50], label: 'At war' }, { color: [130, 130, 140], label: 'At peace' }], note: 'Select a realm to see its relations.' };
    }
    return null;
  }

  // ---------------------------------------------------------------- drawing
  addAnim(e) { this.anim.push({ ...e, t: 0 }); }

  draw(now, dt) {
    const sim = this.sim;
    const ctx = this.ctx;
    const { vw, vh, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = this.basemap === 'plain' ? '#dee2e7' : '#06121f';
    ctx.fillRect(0, 0, vw, vh);
    if (!sim) return;
    if (this.dirty) this.composite(now);
    const z = this.cam.zoom;
    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 0.02); }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const left = vw / 2 - this.cam.x * z;
    const top = vh / 2 - this.cam.y * z;
    const span = W * z;
    let k0 = Math.floor(-left / span);
    for (let k = k0; left + k * span < vw; k++) ctx.drawImage(this.layer, left + k * span, top, span, H * z);
    this.drawStorms(ctx, now);
    this.drawCities(ctx);
    if (this.showLabels) this.drawLabels(ctx);
    this.drawAnims(ctx, now, dt);
    this.drawCursor(ctx);
    ctx.restore();
  }

  visible(x, y, pad = 40) {
    const p = this.worldToScreen(x, y);
    return p.x > -pad && p.x < this.vw + pad && p.y > -pad && p.y < this.vh + pad ? p : null;
  }

  drawCities(ctx) {
    const sim = this.sim, w = sim.world;
    const z = this.cam.zoom;
    const plain = this.basemap === 'plain';
    const names = z >= 5;
    const night = this.mode === 'cities';
    const fs = Math.round(Math.min(13, 9 + z * 0.25));
    ctx.font = `500 ${fs}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let biggest = 0;
    for (const c of sim.cities) if (c && w.pop[c.i] > biggest) biggest = w.pop[c.i];
    const labelMin = z >= 10 ? 0 : z >= 7 ? biggest * 0.03 : biggest * 0.12;
    const ink = plain ? '#14171c' : '#ffffff', halo = plain ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.75)';
    for (const c of sim.cities) {
      if (!c) continue;
      const pop = w.pop[c.i];
      if (z < 2.2 && !c.capital && pop < biggest * 0.08) continue;
      const p = this.visible(c.x + 0.5, c.y + 0.5);
      if (!p) continue;
      // dot size grows with population and zoom
      const r = Math.max(1.2, Math.min(5.5, (0.6 + Math.log10(1 + pop) * 0.42) * Math.min(1.6, 0.45 + z * 0.12)));
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = night ? '#ffe9b0' : ink;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = halo;
      ctx.stroke();
      if (c.capital) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 2.5, 0, Math.PI * 2);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = night ? '#ffe9b0' : ink;
        ctx.stroke();
      }
      if (sim.cPlague[c.owner] > 0 && c.capital && z >= 2.2) {
        ctx.beginPath(); ctx.arc(p.x + r + 5, p.y - r - 3, 3, 0, Math.PI * 2); ctx.fillStyle = '#5c940d'; ctx.fill();
      }
      if (names && pop >= labelMin) {
        const tx = p.x + r + (c.capital ? 5 : 3);
        ctx.font = `${c.capital ? 600 : 500} ${fs}px Inter, system-ui, sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = halo;
        ctx.strokeText(c.name, tx, p.y);
        ctx.fillStyle = ink;
        ctx.fillText(c.name, tx, p.y);
      }
    }
  }

  drawLabels(ctx) {
    const sim = this.sim;
    const z = this.cam.zoom;
    if (['cities', 'climate', 'terrain'].includes(this.mode) && z < 3) return;
    const civs = [...sim.alive()].filter((c) => c.cells > 0 && c.cx != null).sort((a, b) => b.cells - a.cells);
    const boxes = [];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const c of civs) {
      const size = Math.sqrt(c.cells) * z * 0.26;
      if (size < 8) continue;
      const fs = Math.round(Math.max(10, Math.min(26, size)));
      const p = this.visible(c.cx + 0.5, c.cy + 0.5, 100);
      if (!p) continue;
      const name = fs < 14 ? c.base : sim.civName(c);
      ctx.font = `bold ${fs}px Inter, system-ui, sans-serif`;
      const tw = ctx.measureText(name).width;
      const box = [p.x - tw / 2 - 4, p.y - fs / 2 - 2, p.x + tw / 2 + 4, p.y + fs / 2 + 2];
      if (boxes.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
      boxes.push(box);
      const plain = this.basemap === 'plain';
      ctx.lineWidth = Math.max(3, fs / 4);
      ctx.strokeStyle = plain ? 'rgba(255,255,255,0.92)' : 'rgba(0,0,0,0.7)';
      ctx.strokeText(name, p.x, p.y);
      const col = c.color;
      ctx.fillStyle = plain ? `rgb(${col[0] * 0.45 | 0},${col[1] * 0.45 | 0},${col[2] * 0.45 | 0})`
        : `rgb(${Math.min(255, col[0] + 110)},${Math.min(255, col[1] + 110)},${Math.min(255, col[2] + 110)})`;
      if (c.id === this.selected) ctx.fillStyle = plain ? '#000' : '#fff';
      ctx.fillText(name, p.x, p.y);
      if (c.wars && fs >= 12) crossedSwords(ctx, p.x + tw / 2 + 11, p.y, 6, '#c92a2a');
    }
  }

  drawStorms(ctx, now) {
    const z = this.cam.zoom;
    for (const s of this.sim.storms) {
      const p = this.visible(s.x, s.y, 80);
      if (!p) continue;
      const r = (2.5 + s.power) * z * 1.3;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-now / 300);
      ctx.strokeStyle = 'rgba(240,245,255,0.85)';
      ctx.lineWidth = Math.max(2, z * 0.6);
      for (let a = 0; a < 3; a++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.35 + a * 0.3), a * 2.1, a * 2.1 + 3.6);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();
    }
  }

  drawCursor(ctx) {
    if (!this.brush) return;
    const p = this.worldToScreen(this.brush.x + 0.5, this.brush.y + 0.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(4, this.brush.r * this.cam.zoom), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawAnims(ctx, now, dt) {
    const sim = this.sim;
    // pull new effects from the simulation
    if (sim.effects.length) {
      for (const e of sim.effects) this.anim.push({ ...e, t: 0 });
      sim.effects.length = 0;
    }
    if (this.anim.length > 220) this.anim.splice(0, this.anim.length - 220);
    const z = this.cam.zoom;
    const keep = [];
    for (const a of this.anim) {
      a.t += dt;
      const dur = DUR[a.kind] || 1200;
      if (a.t > dur) continue;
      keep.push(a);
      if (a.cell < 0) continue;
      const p = this.visible((a.cell & (W - 1)) + 0.5, (a.cell >> 10) + 0.5, 200);
      if (!p) continue;
      const u = a.t / dur;
      const r = (a.r || 4) * z;
      ctx.save();
      switch (a.kind) {
        case 'nuke': {
          if (u < 0.12) { ctx.fillStyle = `rgba(255,255,255,${1 - u / 0.12})`; ctx.fillRect(-20, -20, this.vw + 40, this.vh + 40); }
          ring(ctx, p, r * 1.6 * Math.min(1, u * 2.5), `rgba(255,240,200,${1 - u})`, 3);
          const fb = r * (0.3 + u * 0.5);
          const g = ctx.createRadialGradient(p.x, p.y - u * r * 0.6, 0, p.x, p.y - u * r * 0.6, fb);
          g.addColorStop(0, `rgba(255,250,200,${1 - u})`); g.addColorStop(0.5, `rgba(255,140,40,${0.9 - u * 0.9})`); g.addColorStop(1, 'rgba(120,40,20,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y - u * r * 0.6, fb, 0, 7); ctx.fill();
          if (u < 0.05) this.shake = 14;
          break;
        }
        case 'meteor': {
          if (u < 0.3) {
            const k = u / 0.3;
            const sx = p.x + (1 - k) * 260, sy = p.y - (1 - k) * 320;
            ctx.strokeStyle = 'rgba(255,200,80,0.9)'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(sx + 40, sy - 50); ctx.lineTo(sx, sy); ctx.stroke();
            ctx.fillStyle = '#fff6c0'; ctx.fillRect(sx - 3, sy - 3, 6, 6);
          } else {
            const k = (u - 0.3) / 0.7;
            if (k < 0.08) this.shake = 10;
            ring(ctx, p, r * (0.3 + k), `rgba(255,170,60,${1 - k})`, 4);
            ring(ctx, p, r * (0.1 + k * 1.6), `rgba(160,120,90,${0.7 - k * 0.7})`, 2);
          }
          break;
        }
        case 'quake':
          for (let q = 0; q < 3; q++) ring(ctx, p, r * ((u * 1.5 + q * 0.33) % 1), `rgba(200,150,90,${(1 - u) * 0.9})`, 2);
          if (u < 0.5) this.shake = Math.max(this.shake, 5);
          break;
        case 'tsunami':
          for (let q = 0; q < 3; q++) ring(ctx, p, r * Math.min(1, u * 1.2 + q * 0.12), `rgba(120,200,255,${(1 - u) * (1 - q * 0.25)})`, 3);
          break;
        case 'volcano': {
          for (let q = 0; q < 14; q++) {
            const ang = -Math.PI / 2 + ((q * 37) % 100 - 50) / 60;
            const d = (u * 1.4 + q * 0.07) % 1;
            const px = p.x + Math.cos(ang) * d * r * 0.8, py = p.y + Math.sin(ang) * d * r * 0.8 + d * d * r * 0.5;
            ctx.fillStyle = q % 3 ? `rgba(255,${90 + q * 10},30,${1 - d})` : `rgba(90,80,80,${0.8 - d * 0.6})`;
            const s = q % 3 ? 3 : 6;
            ctx.fillRect(px - s / 2, py - s / 2, s, s);
          }
          break;
        }
        case 'flood': ring(ctx, p, r * u, `rgba(90,160,255,${1 - u})`, 3); break;
        case 'famine': ring(ctx, p, r * u, `rgba(200,160,70,${1 - u})`, 3); break;
        case 'plague': ring(ctx, p, r * (0.4 + 0.6 * Math.sin(u * Math.PI)), `rgba(130,220,70,${1 - u})`, 3); break;
        case 'war': {
          const k = 1 + Math.sin(Math.min(1, u * 4) * Math.PI) * 0.6;
          ctx.globalAlpha = 1 - Math.max(0, u - 0.7) / 0.3;
          crossedSwords(ctx, p.x, p.y - 14 * k, 9 * k, '#c92a2a');
          break;
        }
        case 'battle':
          ctx.fillStyle = `rgba(255,${200 - u * 150},80,${1 - u})`;
          ctx.fillRect(p.x - 2 - u * 4, p.y - 2 - u * 4, 4 + u * 8, 4 + u * 8);
          break;
        case 'capture': case 'colony': case 'rebellion': {
          const c = a.color || [255, 255, 255];
          ring(ctx, p, Math.max(6, z * 3) * (0.3 + u), `rgba(${c[0]},${c[1]},${c[2]},${1 - u})`, 3);
          break;
        }
        case 'holy': {
          const c = a.color || [255, 230, 120];
          ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${1 - u})`;
          ctx.lineWidth = 2;
          for (let q = 0; q < 10; q++) {
            const ang = q * 0.628 + u;
            const r0 = 6 + u * 20, r1 = 14 + u * 40;
            ctx.beginPath(); ctx.moveTo(p.x + Math.cos(ang) * r0, p.y + Math.sin(ang) * r0); ctx.lineTo(p.x + Math.cos(ang) * r1, p.y + Math.sin(ang) * r1); ctx.stroke();
          }
          break;
        }
        case 'curse':
          ring(ctx, p, 10 + u * 40, `rgba(120,40,160,${1 - u})`, 4);
          ring(ctx, p, 4 + u * 25, `rgba(40,10,60,${1 - u})`, 3);
          break;
      }
      ctx.restore();
    }
    this.anim = keep;
  }
}

const DUR = { nuke: 2600, meteor: 2400, quake: 1800, tsunami: 2600, volcano: 3200, flood: 1500, famine: 1500, plague: 2200,
  war: 2000, battle: 600, capture: 1200, colony: 1500, rebellion: 1500, holy: 1800, curse: 1800, era: 100 };

function ring(ctx, p, r, color, width) {
  if (r <= 0) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
}
