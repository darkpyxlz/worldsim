// Biome ids are shared with scripts/build_earth_data.py.
export const B = {
  WATER: 0, ICE: 1, TUNDRA: 2, TAIGA: 3, FOREST: 4, GRASS: 5, SHRUB: 6, DESERT: 7,
  SAVANNA: 8, JUNGLE: 9, SWAMP: 10, ALPINE: 11, WASTE: 12, LAVA: 13,
};

// fert: food potential, forest: natural tree cover, hab: how readily people settle,
// def: defensive multiplier in war.
export const BIOMES = [
  { id: 0, name: 'Ocean', color: [40, 96, 168], fert: 0, forest: 0, hab: 0, def: 1 },
  { id: 1, name: 'Ice sheet', color: [234, 242, 248], fert: 0, forest: 0, hab: 0.02, def: 1.4 },
  { id: 2, name: 'Tundra', color: [150, 162, 134], fert: 0.12, forest: 0.04, hab: 0.3, def: 1.1 },
  { id: 3, name: 'Taiga', color: [50, 100, 76], fert: 0.3, forest: 0.85, hab: 0.6, def: 1.3 },
  { id: 4, name: 'Forest', color: [56, 132, 54], fert: 0.85, forest: 0.9, hab: 1, def: 1.25 },
  { id: 5, name: 'Grassland', color: [124, 184, 70], fert: 1.0, forest: 0.08, hab: 1, def: 0.9 },
  { id: 6, name: 'Shrubland', color: [168, 168, 92], fert: 0.55, forest: 0.2, hab: 0.9, def: 1 },
  { id: 7, name: 'Desert', color: [230, 207, 140], fert: 0.04, forest: 0, hab: 0.25, def: 1.05 },
  { id: 8, name: 'Savanna', color: [198, 186, 98], fert: 0.75, forest: 0.18, hab: 1, def: 0.9 },
  { id: 9, name: 'Jungle', color: [28, 106, 44], fert: 0.55, forest: 1, hab: 0.7, def: 1.5 },
  { id: 10, name: 'Swamp', color: [76, 114, 88], fert: 0.45, forest: 0.5, hab: 0.5, def: 1.4 },
  { id: 11, name: 'Highlands', color: [140, 132, 122], fert: 0.15, forest: 0.05, hab: 0.35, def: 1.8 },
  { id: 12, name: 'Wasteland', color: [86, 76, 68], fert: 0.02, forest: 0, hab: 0.1, def: 1 },
  { id: 13, name: 'Lava', color: [232, 92, 30], fert: 0, forest: 0, hab: 0, def: 1 },
];

export const BIOME_FERT = new Float32Array(BIOMES.map((b) => b.fert));
export const BIOME_FOREST = new Float32Array(BIOMES.map((b) => b.forest));
export const BIOME_HAB = new Float32Array(BIOMES.map((b) => b.hab));
export const BIOME_DEF = new Float32Array(BIOMES.map((b) => b.def));

/** Classify a land cell from annual temperature (°C) and moisture (0..1). */
export function classify(T, m, elev) {
  if (T < -14) return B.ICE;
  if (elev > 3000 || (T < -3 && elev > 1800)) return B.ALPINE;
  if (T < -6) return B.TUNDRA;
  if (T < 2) return m > 0.45 ? B.TAIGA : B.TUNDRA;
  if (T < 16.5) {
    if (m < 0.16) return B.DESERT;
    if (m < 0.45) return T > 12 ? B.SHRUB : B.GRASS;
    if (m > 0.85 && elev < 40) return B.SWAMP;
    return m < 0.55 ? B.GRASS : B.FOREST;
  }
  if (m < 0.14) return B.DESERT;
  if (m < 0.3) return B.SHRUB;
  if (m < 0.62) return B.SAVANNA;
  if (m > 0.9 && elev < 30) return B.SWAMP;
  return T > 20 ? B.JUNGLE : B.FOREST;
}

/** Annual mean temperature model used for random maps and climate drift. */
export const baseTemp = (lat, elev) => 28 - 0.0083 * lat * lat - 0.0065 * Math.max(0, elev);

// Brush palette for terrain painting.
export const PAINTABLE = [
  { biome: B.WATER, label: 'Ocean', elev: -60 },
  { biome: B.GRASS, label: 'Grass', elev: 60 },
  { biome: B.FOREST, label: 'Forest', elev: 120 },
  { biome: B.JUNGLE, label: 'Jungle', elev: 80 },
  { biome: B.SAVANNA, label: 'Savanna', elev: 300 },
  { biome: B.DESERT, label: 'Desert', elev: 300 },
  { biome: B.TUNDRA, label: 'Tundra', elev: 150 },
  { biome: B.ICE, label: 'Ice', elev: 400 },
  { biome: B.SWAMP, label: 'Swamp', elev: 10 },
  { biome: B.ALPINE, label: 'Mountain', elev: 3200 },
];
