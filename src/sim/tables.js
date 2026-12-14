// Game balance tables: eras, technologies and resources.

export const MAXC = 512; // most civilisations alive at once

// dens: people a fertile cell supports (x DENS_SCALE); urban: city-cell multiplier;
// mil: military multiplier; range: how far territory reaches from a city (cells);
// naval: overseas reach (cells); wealth: output per person; pollute: industry dirtiness;
// rate: research speed; mobility: war front sub-steps per year.
export const ERAS = [
  { name: 'Stone Age', dens: 0.7, urban: 4, mil: 1.0, range: 4, naval: 0, wealth: 1, pollute: 0, rate: 0.0004, mobility: 1, color: [150, 120, 90] },
  { name: 'Bronze Age', dens: 1.0, urban: 5, mil: 1.6, range: 5, naval: 4, wealth: 1.3, pollute: 0, rate: 0.0006, mobility: 1, color: [205, 127, 50] },
  { name: 'Iron Age', dens: 1.4, urban: 6, mil: 2.4, range: 6, naval: 8, wealth: 1.6, pollute: 0, rate: 0.00185, mobility: 2, color: [120, 120, 135] },
  { name: 'Classical Age', dens: 2.2, urban: 7, mil: 3.4, range: 7, naval: 14, wealth: 2.0, pollute: 0, rate: 0.0009, mobility: 2, color: [230, 210, 150] },
  { name: 'Medieval Age', dens: 3.2, urban: 7, mil: 4.6, range: 8, naval: 18, wealth: 2.4, pollute: 0.02, rate: 0.0009, mobility: 2, color: [140, 90, 160] },
  { name: 'Renaissance', dens: 4.8, urban: 8, mil: 7, range: 9, naval: 600, wealth: 3.5, pollute: 0.05, rate: 0.0026, mobility: 3, color: [60, 140, 200] },
  { name: 'Industrial Age', dens: 10, urban: 12, mil: 14, range: 10, naval: 600, wealth: 9, pollute: 0.75, rate: 0.0065, mobility: 4, color: [90, 90, 90] },
  { name: 'Modern Age', dens: 22, urban: 18, mil: 30, range: 11, naval: 600, wealth: 25, pollute: 1.2, rate: 0.011, mobility: 6, color: [200, 60, 60] },
  { name: 'Information Age', dens: 25, urban: 20, mil: 55, range: 12, naval: 600, wealth: 55, pollute: 0.6, rate: 0.008, mobility: 8, color: [40, 200, 220] },
  { name: 'Space Age', dens: 26, urban: 22, mil: 90, range: 14, naval: 600, wealth: 100, pollute: 0.1, rate: 0.004, mobility: 10, color: [230, 230, 255] },
];
export const MAX_ERA = ERAS.length - 1;

// The usual pace of history as [year, tech of the leading realms]. Research is nudged softly
// toward it, so a world reaches the Industrial Age around 1760 rather than in 900 or 2400.
const PACE = [[-8000, 0.2], [-4000, 0.9], [-3200, 1], [-1100, 2], [-500, 3], [500, 4], [1450, 5],
  [1760, 6], [1900, 7], [1985, 8], [2080, 9], [2600, MAX_ERA + 0.999]];
export function paceTech(year) {
  if (year <= PACE[0][0]) return PACE[0][1];
  for (let k = 1; k < PACE.length; k++) {
    const [y1, t1] = PACE[k], [y0, t0] = PACE[k - 1];
    if (year <= y1) return t0 + (t1 - t0) * (year - y0) / (y1 - y0);
  }
  return PACE[PACE.length - 1][1];
}
export function paceYear(tech) {
  if (tech <= PACE[0][1]) return PACE[0][0];
  for (let k = 1; k < PACE.length; k++) {
    const [y1, t1] = PACE[k], [y0, t0] = PACE[k - 1];
    if (tech <= t1) return y0 + (y1 - y0) * (tech - t0) / (t1 - t0);
  }
  return PACE[PACE.length - 1][0];
}
export const DENS_SCALE = 2000;

// Technologies are flavour milestones along the continuous tech value.
export const TECHS = [
  [0.15, 'Agriculture'], [0.45, 'Pottery'], [0.8, 'Writing'], [1.0, 'Bronze Working'], [1.4, 'The Wheel'],
  [1.8, 'Alphabet'], [2.0, 'Iron Working'], [2.4, 'Mathematics'], [2.75, 'Philosophy'], [3.0, 'Currency'],
  [3.3, 'Engineering'], [3.6, 'Roads'], [4.0, 'Feudalism'], [4.3, 'Paper'], [4.6, 'Compass'],
  [5.0, 'Printing Press'], [5.3, 'Gunpowder'], [5.6, 'Navigation'], [6.0, 'Steam Engine'], [6.3, 'Railways'],
  [6.6, 'Electricity'], [7.0, 'Combustion Engine'], [7.3, 'Flight'], [7.6, 'Nuclear Fission'], [8.0, 'Computers'],
  [8.4, 'Internet'], [8.8, 'Genetics'], [9.0, 'Spaceflight'], [9.4, 'Fusion Power'], [9.8, 'Artificial Minds'],
];

// Resources: era unlocks extraction; value adds wealth; dirty adds pollution.
export const RES = [
  null,
  { id: 1, name: 'Copper', era: 1, value: 1.0, dirty: 0.1, color: [214, 120, 60] },
  { id: 2, name: 'Iron', era: 2, value: 1.2, dirty: 0.2, color: [150, 150, 165] },
  { id: 3, name: 'Gold', era: 1, value: 2.0, dirty: 0.1, color: [250, 210, 60] },
  { id: 4, name: 'Gems', era: 3, value: 2.0, dirty: 0.05, color: [120, 230, 250] },
  { id: 5, name: 'Horses', era: 1, value: 0.8, dirty: 0, color: [170, 110, 70] },
  { id: 6, name: 'Spices', era: 3, value: 1.5, dirty: 0, color: [230, 90, 40] },
  { id: 7, name: 'Coal', era: 6, value: 1.5, dirty: 1.0, color: [40, 40, 45] },
  { id: 8, name: 'Oil', era: 7, value: 3.0, dirty: 1.2, color: [20, 20, 20] },
  { id: 9, name: 'Uranium', era: 8, value: 2.5, dirty: 0.3, color: [120, 240, 80] },
  { id: 10, name: 'Rare metals', era: 8, value: 3.0, dirty: 0.4, color: [200, 120, 230] },
];

export const INDUSTRY_LEVEL = [0, 0, 0, 0, 0.02, 0.06, 0.35, 0.6, 0.7, 0.75];
