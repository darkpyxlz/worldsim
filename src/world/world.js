import { B, BIOMES, BIOME_FERT, BIOME_FOREST, baseTemp, classify } from './biomes.js';

export const W = 1024, H = 512, N = W * H;
export const LAT = new Float32Array(H);
export const COSLAT = new Float32Array(H);
for (let y = 0; y < H; y++) {
  LAT[y] = 90 - ((y + 0.5) * 180) / H;
  COSLAT[y] = Math.max(0.05, Math.cos((LAT[y] * Math.PI) / 180));
}

export const xOf = (i) => i & (W - 1);
export const yOf = (i) => i >> 10;
export const idx = (x, y) => (y << 10) | (((x % W) + W) & (W - 1));

/** Shortest squared distance between two cells on the cylinder (x wraps). */
export function dist2(x1, y1, x2, y2) {
  let dx = Math.abs(x1 - x2);
  if (dx > W / 2) dx = W - dx;
  const dy = y1 - y2;
  return dx * dx + dy * dy;
}

/** Calls fn(j) for the 4 neighbours of cell i (x wraps, y clamps). */
export function forNeighbors(i, fn) {
  const x = i & (W - 1), y = i >> 10;
  fn(x === 0 ? i + W - 1 : i - 1);
  fn(x === W - 1 ? i - W + 1 : i + 1);
  if (y > 0) fn(i - W);
  if (y < H - 1) fn(i + W);
}

/** Cells within radius r of (cx, cy). */
export function forDisc(cx, cy, r, fn) {
  const r2 = r * r, ri = Math.ceil(r);
  for (let dy = -ri; dy <= ri; dy++) {
    const y = cy + dy;
    if (y < 0 || y >= H) continue;
    for (let dx = -ri; dx <= ri; dx++) {
      const d = dx * dx + dy * dy;
      if (d > r2) continue;
      fn(idx(cx + dx, y), Math.sqrt(d) / (r || 1));
    }
  }
}

export class World {
  constructor() {
    // terrain
    this.elev = new Float32Array(N);
    this.water = new Uint8Array(N);
    this.ocean = new Uint8Array(N);
    this.biome = new Uint8Array(N);
    this.veg = new Uint8Array(N);
    this.lights = new Uint8Array(N);
    this.country = new Uint8Array(N);
    this.shade = new Float32Array(N);
    this.river = new Float32Array(N);
    this.fert = new Float32Array(N);
    this.forest = new Float32Array(N);
    this.resource = new Uint8Array(N);
    this.noise = new Uint8Array(N);
    // civilisation layers
    this.owner = new Uint16Array(N);
    this.pop = new Float32Array(N);
    this.lang = new Uint16Array(N);
    this.relig = new Uint16Array(N);
    this.industry = new Float32Array(N);
    this.pollution = new Float32Array(N);
    this.cityAt = new Uint16Array(N);
    this.cityDist = new Uint8Array(N);
    this.scorch = new Float32Array(N);
    this.fire = new Uint8Array(N);
    this.flood = new Uint8Array(N);
    this.blight = new Float32Array(N);
    this.stamp = new Uint32Array(N);
    this.simList = new Int32Array(0);
    this.riverMin = 60;
    this.tempAnomaly = 0;
    this.climRef = 0;
    this.climBase = new Float32Array(N);
    this.seaLevel = 0;
    this.appliedSea = 0;
    this.terrainVersion = 1;
    this.name = 'World';
    this.isEarth = false;
    for (let i = 0; i < N; i++) this.noise[i] = (Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d) >>> 24) & 255;
  }

  clearCivLayers() {
    for (const a of [this.owner, this.pop, this.lang, this.relig, this.industry, this.pollution,
      this.cityAt, this.cityDist, this.scorch, this.fire, this.flood, this.blight, this.stamp]) a.fill(0);
  }

  temp(i) {
    return baseTemp(LAT[i >> 10], this.elev[i]) + this.tempAnomaly * (1 + Math.abs(LAT[i >> 10]) / 45);
  }

  isCoastal(i) {
    let c = false;
    forNeighbors(i, (j) => { if (this.water[j]) c = true; });
    return c;
  }

  /** Rebuild the list of cells the simulation walks every tick. */
  refreshLand(withOcean = true) {
    let n = 0;
    const tmp = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      if (!this.water[i] && this.biome[i] !== B.ICE && this.biome[i] !== B.LAVA) tmp[n++] = i;
    }
    this.simList = tmp.slice(0, n);
    if (withOcean) this.markOcean();
    this.terrainVersion++;
  }

  /** Flag water connected to the largest water body (lakes don't flood coasts). */
  markOcean() {
    const { water, ocean } = this;
    ocean.fill(0);
    let seedCell = -1;
    for (let i = 0; i < N; i++) if (water[i] && this.elev[i] < -1500) { seedCell = i; break; }
    if (seedCell < 0) for (let i = 0; i < N; i++) if (water[i]) { seedCell = i; break; }
    if (seedCell < 0) return;
    const stack = [seedCell];
    ocean[seedCell] = 1;
    while (stack.length) {
      const i = stack.pop();
      forNeighbors(i, (j) => {
        if (water[j] && !ocean[j]) { ocean[j] = 1; stack.push(j); }
      });
    }
  }

  computeShade(x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1) {
    const { elev, shade, water } = this;
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) {
      for (let xx = x0; xx <= x1; xx++) {
        const i = idx(xx, y);
        if (water[i]) { shade[i] = 1; continue; }
        const e = Math.max(0, elev[i]);
        const w = Math.max(0, elev[idx(xx - 1, y)]);
        const n = y > 0 ? Math.max(0, elev[i - W]) : e;
        const s = (e - w) * 0.6 + (e - n) * 0.8;
        shade[i] = Math.min(1.35, Math.max(0.62, 1 + s / 1400));
      }
    }
  }

  /** Priority-flood flow routing; river[i] = upstream catchment weighted by moisture. */
  computeRivers() {
    const { elev, water, river, veg } = this;
    const heapI = new Int32Array(N), heapK = new Float32Array(N);
    let size = 0;
    const push = (i, k) => {
      let p = size++;
      while (p > 0) {
        const q = (p - 1) >> 1;
        if (heapK[q] <= k) break;
        heapI[p] = heapI[q]; heapK[p] = heapK[q]; p = q;
      }
      heapI[p] = i; heapK[p] = k;
    };
    const pop = () => {
      const top = heapI[0], last = heapI[--size], lk = heapK[size];
      let p = 0;
      for (;;) {
        let c = 2 * p + 1;
        if (c >= size) break;
        if (c + 1 < size && heapK[c + 1] < heapK[c]) c++;
        if (heapK[c] >= lk) break;
        heapI[p] = heapI[c]; heapK[p] = heapK[c]; p = c;
      }
      heapI[p] = last; heapK[p] = lk;
      return top;
    };
    const recv = new Int32Array(N).fill(-1);
    const seen = new Uint8Array(N);
    const fill = new Float32Array(N);
    const order = new Int32Array(N);
    let nOrder = 0;
    for (let i = 0; i < N; i++) {
      if (!water[i]) continue;
      seen[i] = 1;
      let coast = false;
      forNeighbors(i, (j) => { if (!water[j]) coast = true; });
      if (coast) { fill[i] = 0; push(i, 0); }
    }
    while (size > 0) {
      const c = pop();
      const fc = fill[c];
      const x = c & (W - 1), y = c >> 10;
      const nb = [x === 0 ? c + W - 1 : c - 1, x === W - 1 ? c - W + 1 : c + 1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1];
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0 || seen[j]) continue;
        seen[j] = 1;
        recv[j] = c;
        const f = Math.max(elev[j], fc + 0.01);
        fill[j] = f;
        order[nOrder++] = j;
        push(j, f);
      }
    }
    for (let i = 0; i < N; i++) river[i] = water[i] ? 0 : 0.15 + (veg[i] / 255) * 0.85;
    for (let k = nOrder - 1; k >= 0; k--) {
      const j = order[k], r = recv[j];
      if (r >= 0 && !water[r]) river[r] += river[j];
    }
    this.recv = recv;
  }

  computeFertility() {
    for (let i = 0; i < N; i++) this.updateFertility(i);
  }

  updateFertility(i) {
    if (this.water[i]) { this.fert[i] = 0; return; }
    const b = this.biome[i];
    let f = BIOME_FERT[b];
    const r = this.river[i];
    if (r > this.riverMin * 0.5) {
      const bonus = Math.min(1.3, Math.log(r / (this.riverMin * 0.5)) * 0.32);
      f += bonus * (b === B.DESERT || b === B.SHRUB || b === B.SAVANNA ? 1.6 : 1);
    }
    const e = this.elev[i];
    if (e > 1500) f *= Math.max(0.25, 1 - (e - 1500) / 3500);
    if (this.isCoastal(i)) f += 0.12;
    this.fert[i] = Math.max(0, f);
  }

  initForest() {
    for (let i = 0; i < N; i++) {
      this.forest[i] = this.water[i] ? 0 : BIOME_FOREST[this.biome[i]] * (0.75 + (this.noise[i] / 255) * 0.25);
    }
  }

  /** Re-derive biome from climate for a land cell (used by painting + climate drift). */
  reclassify(i) {
    if (this.water[i]) return;
    this.biome[i] = classify(this.temp(i), this.veg[i] / 255, this.elev[i]);
  }

  /** Everything derived from raw terrain; call after generating or loading a map. */
  finalize() {
    this.computeShade();
    this.computeRivers();
    this.computeFertility();
    this.initForest();
    this.refreshLand();
  }

  biomeName(i) {
    if (this.water[i]) return this.ocean[i] ? (this.elev[i] < -1000 ? 'Deep ocean' : 'Sea') : 'Lake';
    const b = BIOMES[this.biome[i]].name;
    if (this.elev[i] > 2500 && this.biome[i] !== B.ICE) return b === 'Highlands' ? 'Mountains' : b + ' (mountain)';
    return b;
  }
}
