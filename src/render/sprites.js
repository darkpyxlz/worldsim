// Hand-drawn pixel art: UI icons (10x10) and map markers. One character per pixel.
const PAL = {
  k: '#15151d', w: '#f4f1e8', g: '#a3abb5', d: '#5b6470', r: '#e0463c', R: '#8e2a26', o: '#f08c2a',
  y: '#ffd84a', Y: '#c99a1e', G: '#52b84a', e: '#2d7a34', l: '#a6e06a', b: '#3f7fe0', B: '#24489a',
  c: '#7fd8f0', p: '#9a5ad8', n: '#a8703c', N: '#6a4422', s: '#f0c8a0', m: '#e870b0',
};

export const ICONS = {
  inspect: ['..kkkk....', '.kccwck...', 'kcccccwk..', 'kcccccck..', 'kcccccck..', '.kcccck...', '..kkkkdk..', '......kdk.', '.......kdk', '........kk'],
  tribe: ['....kk....', '...kssk...', '...kssk...', '....kk....', '..kkrrkk..', '.krrrrrrk.', '.k.krrk.k.', '...krrk...', '...kNNk...', '...kk.kk..'],
  city: ['....kk....', '...krrk...', '..krrrrk..', '.krrrrrrk.', 'kkkkkkkkkk', '.kwwwwwwk.', '.kwbwwNwk.', '.kwwwwNwk.', '.kwwwwNwk.', '.kkkkkkkk.'],
  war: ['k........k', 'kgk....kgk', '.kgk..kgk.', '..kgkkgk..', '...kggk...', '...kggk...', '..kNkkNk..', '.kNk..kNk.', 'kYk....kYk', 'kk......kk'],
  peace: ['kk........', 'kNkkkkkkk.', 'kNwwwwwwk.', 'kNwwwwwwk.', 'kNwwwwwwk.', 'kNkkkkkkk.', 'kNk.......', 'kNk.......', 'kNk.......', 'kkk.......'],
  ally: ['..........', '.kk...kk..', 'krrk.krrk.', 'krwrkrrrk.', 'krrrrrrrk.', '.krrrrrk..', '..krrrk...', '...krk....', '....k.....', '..........'],
  bless: ['....y.....', '.y..y..y..', '..yYYYy...', '..YyyyY...', 'yyYywyYyy.', '..YyyyY...', '..yYYYy...', '.y..y..y..', '....y.....', '..........'],
  curse: ['..kkkk....', '.kddddkk..', 'kddddddddk', 'kddddddddk', '.kkkkkkkk.', '....ky....', '...ky.....', '..kyyyk...', '....ky....', '...ky.....'],
  tech: ['...kkkk...', '..kyyyyk..', '.kyywyyyk.', '.kyyyyyyk.', '.kyyyyyyk.', '..kyyyyk..', '...kyyk...', '...kggk...', '...kddk...', '....kk....'],
  rebel: ['kk........', 'kNkkkkk...', 'kNrrrrrk..', 'kNrrrrrrk.', 'kNrrrrrk..', 'kNkkkkk...', 'kNk.......', 'kNk.......', 'kNk.......', 'kkk.......'],
  religion: ['....y.....', '...yyy....', 'yyyywyyyy.', '..yyyyy...', '..yy.yy...', '.y.....y..', '..kkkkk...', '.kwwwwwk..', 'kwwwwwwwk.', 'kkkkkkkkk.'],
  plague: ['..kkkkk...', '.klllllk..', 'kllllllk..', 'klkklkklk.', 'klkklkklk.', 'kllllllk..', '.kllkllk..', '..klklk...', '..kkkkk...', '..........'],
  meteor: ['y.........', '.oy.......', '..ooy.....', '...orokk..', '....kNNNk.', '...kNnnNk.', '...kNnNNk.', '...kNNNk..', '....kkk...', '..........'],
  asteroid: ['o.o.......', '.oro......', 'o.rrokkk..', '...kNnnNk.', '..kNnnNNNk', '..kNnNNnNk', '..kNNNNNNk', '..kNnNNNk.', '...kkkkk..', '..........'],
  quake: ['nnnnknnnnn', 'nnnnkknnnn', 'nnnnnknnnn', 'nnnnkknnnn', 'nnnkknnnnn', 'nnnknnnnnn', 'nnnkkknnnn', 'nnnnnkknnn', 'nnnnnnknnn', 'NNNNNkkNNN'],
  volcano: ['...r.o....', '..o.ro.r..', '....kk....', '...krrk...', '..kNrrNk..', '..kNNrNk..', '.kNNNrNNk.', '.kNNNNNNk.', 'kNNNNNNNNk', 'kkkkkkkkkk'],
  tsunami: ['..........', '....kkk...', '..kkcwck..', '.kbccwck..', 'kbbckk.k..', 'kbbck.....', 'kbbbck....', 'kbbbbckkk.', 'kBbbbbbbbk', 'kkkkkkkkkk'],
  fire: ['....r.....', '...rr.....', '...ror....', '..roor.r..', '..rooorr..', '.rooyoorr.', '.royyyoor.', '.royyyyor.', '..roooor..', '...rrrr...'],
  flood: ['...k......', '..kck.....', '.kcbck..k.', '.kbbbk.kck', '..kkk.kcbk', '......kbbk', '..k....kk.', '.kck......', 'kcbbk.....', '.kkk......'],
  famine: ['....k.....', '...kYk....', '...kYk....', '..kYkYk...', '...kYk....', '..kYkYk...', '....N.....', '....N.....', '...N......', 'nnnNnnnnnn'],
  storm: ['..gggg....', '.g....g...', 'g..ggg.g..', 'g.g...g.g.', 'g.g.w.g.g.', 'g.g..g..g.', '.g.gg..g..', '..g...g...', '...ggg....', '..........'],
  nuke: ['..oooooo..', '.oyyyyyyo.', 'oyyywyyyyo', 'oyyyyyyyyo', '.oooooooo.', '....yy....', '....yy....', '...oyyo...', '..ooyyoo..', 'oooooooooo'],
  raise: ['....kk....', '...kGGk...', '..kGGGGk..', '....GG....', '....GG....', '...k..k...', '..kgk.kk..', '.kgggkgk..', 'kgggggggk.', 'kkkkkkkkkk'],
  lower: ['....rr....', '....rr....', '..krrrrk..', '...krrk...', '....kk....', '..........', 'bbbbbbbbbb', 'bcbbbbcbbb', 'bbbbbbbbbb', 'BBBBBBBBBB'],
  warm: ['....kk....', '...kwwk...', '...kwrk...', '...kwrk...', '...kwrk...', '...kwrk...', '..krrrrk..', '..krrrrk..', '...kkkk...', '..........'],
  cool: ['....c.....', '.c..c..c..', '..c.c.c...', '...ccc....', 'ccccwcccc.', '...ccc....', '..c.c.c...', '.c..c..c..', '....c.....', '..........'],
  terrain: ['..........', '....k.....', '...kwk....', '..kwgdk.k.', '..kggdkkgk', '.kgggddkgk', '.kggddddgk', 'kGGGGGGGGk', 'kGeGGeGGGk', 'kkkkkkkkkk'],
  political: ['kk........', 'kNkkkkkkk.', 'kNbbbrrrk.', 'kNbbbrrrk.', 'kNyyyGGGk.', 'kNyyyGGGk.', 'kNkkkkkkk.', 'kNk.......', 'kNk.......', 'kkk.......'],
  population: ['..........', '..kk...kk.', '.kssk.kssk', '..kk...kk.', '.kbbk.krrk', 'kbbbbkrrrr', 'kbbbbkrrrr', '.kbbk.krrk', '.kbbk.krrk', '.kkkk.kkkk'],
  lights: ['..........', '......kk..', '.kk...kyk.', '.kyk..kyk.', '.kyk.kkyk.', 'kkykkdkyk.', 'kykykdyyk.', 'kyykkdkyk.', 'kykykyyykk', 'kkkkkkkkkk'],
  language: ['.kkkkkkkk.', 'kwwwwwwwwk', 'kwkkwkkwwk', 'kwwwwwwwwk', 'kwkkkwkwwk', 'kwwwwwwwwk', '.kkwkkkkk.', '..kwk.....', '..kk......', '..........'],
  economy: ['..kkkkk...', '.kyyyyyk..', '.kYYYYYk..', '.kyyyyyk..', '.kYYYYYk..', '..kkkkk...', '...kkkkk..', '..kyyyyyk.', '..kYYYYYk.', '...kkkkk..'],
  industry: ['.k........', 'kdk.dd....', 'kdk..dd...', 'kdk.......', 'kdkk...k..', 'kddkk.kdk.', 'kddddkkddk', 'kdyydyydyk', 'kddddddddk', 'kkkkkkkkkk'],
  techmode: ['...kkkk...', '.kkggggkk.', '.kggddggk.', 'kggdkkdggk', 'kgdk..kdgk', 'kgdk..kdgk', 'kggdkkdggk', '.kggddggk.', '.kkggggkk.', '...kkkk...'],
  resources: ['..kkkkkk..', '.kccwccck.', 'kcwcccbbck', 'kkkkkkkkkk', '.kcbbcbck.', '..kcbbck..', '...kbck...', '....kk....', '..........', '..........'],
  environment: ['....kk....', '...kGGk...', '..kGGlGk..', '.kGlGGGGk.', '.kGGGGlGk.', '..kGGGGk..', '...kNNk...', '....NN....', '....NN....', '..nnnnnn..'],
  climate: ['....kk....', '...kwwk...', '...kwbk...', '...kwbk...', '...kwrk...', '...kwrk...', '..krrrrk..', '..krrrrk..', '...kkkk...', '..........'],
  night: ['...kkk....', '..kyyk....', '.kyyk.....', '.kyk......', '.kyk......', '.kyyk.....', '..kyykkk..', '...kyyyk..', '....kkk...', '..........'],
  diplomacy: ['....kk....', 'kkkkkkkkkk', '.k..kk..k.', 'kyk.kk.kyk', 'yyy.kk.yyy', '....kk....', '....kk....', '...kkkk...', '..kkkkkk..', '..........'],
  laws: ['.kkkkkkk..', 'kwwwwwwwk.', '.kwkkkwk..', '.kwwwwwk..', '.kwkkwwk..', '.kwwwwwk..', '.kwkkkwk..', 'kwwwwwwwk.', '.kkkkkkk..', '..........'],
  history: ['k.........', 'k......rr.', 'k.....r...', 'k..rrr....', 'k.r.......', 'kr...bb...', 'k...b..bb.', 'kbbb......', 'kkkkkkkkkk', '..........'],
  chronicle: ['..........', 'kkkkkkkkkk', 'kwwwwkwwwk', 'kwkkwkwkkk', 'kwwwwkwwwk', 'kwkkwkwkkk', 'kwwwwkwwwk', 'kkkkkkkkkk', '..........', '..........'],
  globe: ['...kkkk...', '.kkbGGbkk.', '.kbGGGbbk.', 'kbbGGbbGbk', 'kbbbGbbGGk', 'kbbbbbGGGk', 'kbGbbbbGbk', '.kGGbbbbk.', '.kkbbbbkk.', '...kkkk...'],
  extinction: ['r.r.r.....', '.rorr.....', 'r.ooyokkk.', '..oykNNNNk', '.rokNnnNNk', '..kNnnNNNk', '..kNNNnNNk', '..kNnNNNNk', '...kNNNNk.', '....kkkk..'],
};

// Map markers
export const MARKERS = {
  hut: ['...kk...', '..kNNk..', '.kNnnNk.', 'kNnnnnNk', '.knkknk.', '.knkknk.', '.kkkkkk.', '........'],
  town: ['..k..k..', '.krkkrk.', '.kwkkwk.', 'krrrrrrk', 'kwwwwwwk', 'kwbwwbwk', 'kwwkkwwk', 'kkkkkkkk'],
  castle: ['k.k..k.k', 'kgkkkkgk', 'kggggggk', 'kgkggkgk', 'kggggggk', 'kgggkggk', 'kggkkggk', 'kkkkkkkk'],
  metro: ['....kk..', '.kk.kck.', '.kckkcck', 'kkckkcck', 'kcckycck', 'kcykccyk', 'kcckcyck', 'kkkkkkkk'],
  future: ['...kk...', '..kcck..', '.kcwwck.', 'kcwccwck', 'kcccccck', 'kcbccbck', 'kkkkkkkk', '........'],
  star: ['..y..', '.yyy.', 'yyyyy', '.yyy.', '.y.y.'],
  skull: ['.kkkkk.', 'klllllk', 'lkklkkl', 'lkklkkl', 'klllllk', '.lklkl.', '..kkk..'],
  swords: ['k.....k', '.g...g.', '..g.g..', '...g...', '..g.g..', '.Y...Y.', 'Y.....Y'],
};

function draw(rows, scale = 1) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w * scale; c.height = h * scale;
  const g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === '.' || !PAL[ch]) continue;
      g.fillStyle = PAL[ch];
      g.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return c;
}

const iconCache = new Map();
/** Data URL of an icon, drawn at 3x so CSS can scale it crisply. */
export function iconURL(name) {
  if (!iconCache.has(name)) iconCache.set(name, draw(ICONS[name] || ICONS.inspect, 3).toDataURL());
  return iconCache.get(name);
}

/** A biome swatch icon for terrain painting. */
export function swatchURL(color, key) {
  const id = 'sw:' + key;
  if (!iconCache.has(id)) {
    const c = document.createElement('canvas');
    c.width = c.height = 30;
    const g = c.getContext('2d');
    g.fillStyle = PAL.k; g.fillRect(0, 0, 30, 30);
    g.fillStyle = `rgb(${color[0]},${color[1]},${color[2]})`; g.fillRect(3, 3, 24, 24);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(3, 3, 24, 3); g.fillRect(3, 3, 3, 24);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(3, 24, 24, 3); g.fillRect(24, 3, 3, 24);
    iconCache.set(id, c.toDataURL());
  }
  return iconCache.get(id);
}

let markerCanvases = null;
export function markers() {
  if (!markerCanvases) {
    markerCanvases = {};
    for (const [k, rows] of Object.entries(MARKERS)) markerCanvases[k] = draw(rows, 1);
  }
  return markerCanvases;
}
