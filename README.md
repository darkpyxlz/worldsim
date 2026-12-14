# WorldSim

A WorldBox-style god game on a pixel map of the real Earth. Peoples settle fertile land, found cities,
research their way from the Stone Age to the Space Age, spread languages and faiths, mine resources,
pollute, and fight over borders. You watch, and meddle.

It is a game, not a forecast: the rules are simple and punchy rather than realistic.

## Worlds

| World | What you get |
| --- | --- |
| **Earth · 4000 BCE** | Real terrain with river-valley cradles (Sumer, Egypt, Harappa, Xia, Caral…) and scattered tribes. History unfolds on its own: Bronze Age around 3500 BCE, Renaissance around 1450, Information Age around 2000. |
| **Earth · 2025** | 190+ nations with real capitals and cities, about 8 billion people, alliances, rivalries and rising CO₂. |
| **Earth · empty** | Real terrain, nobody on it. |
| **Random continents / pangaea / archipelago** | Procedural planets seeded with young tribes. |
| **Blank ocean** | Paint your own continents, then seed life. |

A seed makes a world and its history repeatable until you intervene.

## Map modes

Terrain, Nations, Population, Cities & night lights, Languages, Religions, Economy (wealth per person),
Industry, Technology, Resources (bright = being extracted), Environment (forest, farmland, pollution,
scorched land), Climate (temperature) and Diplomacy (select a realm to see who loves and hates it).

## God powers

* **Peoples**: raise a tribe, found a city, incite a war (attacker, then target), force peace, forge an
  alliance, bless, curse, gift knowledge, spark a rebellion, send a prophet, start a plague.
* **Disasters**: meteor, huge asteroid, planet-killer, earthquake, volcano, tsunami, wildfire, flood,
  famine, hurricane, nuke.
* **Terrain**: drag to raise land out of the sea, sink it, or paint biomes (brush size slider).
* **Climate**: warm or cool the planet. Ice sheets melt or grow, seas rise or fall, deserts spread.

**Laws** switch every force on or off: wars, peace treaties, rebellions, expansion, colonies, new
peoples, alliances, historical names, technology, religions, languages, secularism, nukes, each kind of
disaster, plagues, the greenhouse effect and sea-level change. Sliders set war frequency, research
speed, population growth and disaster frequency. **History** charts population, realms and wars,
technology, CO₂, temperature, sea level and forest cover, and lists when each age began.

The basemap switch in the top bar flips between a **satellite** look and a **plain** black-and-white atlas.

Controls: drag to pan, wheel or pinch to zoom, Space to pause, 1–0 for map modes, Esc to cancel a power.

## Running it

```bash
npm install
npm run build        # writes dist/index.html, a single self-contained file
```

Open `dist/index.html` directly in a browser. For development, serve the repository root with any static
server (the unbundled `index.html` uses ES modules, which browsers will not load from `file://`):

```bash
python3 -m http.server 8000
```

### GitHub Pages

`.github/workflows/pages.yml` builds the game and deploys `dist/` on every push to `main`. One-time setup:
**Settings → Pages → Build and deployment → Source: GitHub Actions**. The site is then served at
`https://<owner>.github.io/<repo>/`. (Serving the repository root from a branch also works, since the
unbundled `index.html` runs straight from `src/` over https.)

Run the simulation without a browser, printing a summary every N years:

```bash
node tools/headless.mjs ancient 6000 42 500     # scenario, years, seed, every
```

## How it works

* `src/world`: the 1024×512 grid (about 39 km per cell at the equator), biomes, rivers, climate bands,
  random map generation and resources.
* `src/sim`: the simulation. Population relaxes toward what the land and the realm's era support;
  realms expand around their cities and found new ones; neighbours drift in opinion (borders, faith,
  language, alliances) and go to war along fronts; unstable realms rebel; technology is continuous and
  diffuses from more advanced neighbours, softly paced to Earth's history; languages and faiths spread
  cell by cell, branch and split; industry emits CO₂, which warms the planet, melts ice and moves coasts.
* `src/render`, `src/ui`: canvas renderer (map modes, sprites, labels, effects) and the DOM interface.

## Data

The Earth layers in `src/data` were built by `scripts/build_earth_data.py` from:

* NASA Blue Marble imagery, topography, water mask and night lights (public domain), as packaged in
  the `three-globe` npm package (MIT);
* Natural Earth country borders (public domain), via the `world-atlas` npm package (ISC);
* GeoNames cities (CC BY 4.0), via the `geonamescache` PyPI package (MIT).

Country populations are approximate (around 2014) and scaled to 2025 totals in the game.
