#!/usr/bin/env python3
"""Build the Earth grid used by WorldSim.

Sources (all freely licensed, fetched from the npm / PyPI registries):
  * three-globe (npm, MIT)          example/img/*  -- NASA Blue Marble, topology,
                                                      water mask, night lights
  * world-atlas (npm, ISC)          countries-50m.json -- Natural Earth borders
  * geonamescache (PyPI, MIT)       data/*.json  -- GeoNames cities (CC BY 4.0)

Usage:
  npm pack three-globe world-atlas && tar xzf ...      (see README)
  pip download geonamescache --no-deps && unzip ...
  python3 scripts/build_earth_data.py --three-globe <dir> --world-atlas <dir> \
      --geonames <dir> [--preview <dir>]

Outputs src/data/earth-grid.js, earth-cities.js and earth-countries.js.
"""
import argparse, base64, json, math, os, zlib
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

W, H = 1024, 512

# Biome ids -- must match src/world/biomes.js
WATER, ICE, TUNDRA, TAIGA, TEMPERATE_FOREST, GRASSLAND, SHRUBLAND, DESERT, SAVANNA, \
    TROPICAL_FOREST, WETLAND, ALPINE = range(12)

# Dependencies are folded into their sovereign state for the simulation.
SOVEREIGN = {
    'GL': 'DK', 'FO': 'DK', 'PR': 'US', 'GU': 'US', 'VI': 'US', 'AS': 'US', 'MP': 'US', 'UM': 'US',
    'NC': 'FR', 'PF': 'FR', 'WF': 'FR', 'PM': 'FR', 'BL': 'FR', 'MF': 'FR', 'TF': 'FR', 'GF': 'FR',
    'RE': 'FR', 'GP': 'FR', 'MQ': 'FR', 'YT': 'FR', 'FK': 'GB', 'GS': 'GB', 'SH': 'GB', 'BM': 'GB',
    'KY': 'GB', 'VG': 'GB', 'TC': 'GB', 'MS': 'GB', 'AI': 'GB', 'IO': 'GB', 'PN': 'GB', 'GI': 'GB',
    'GG': 'GB', 'JE': 'GB', 'IM': 'GB', 'AW': 'NL', 'CW': 'NL', 'SX': 'NL', 'BQ': 'NL', 'HK': 'CN',
    'MO': 'CN', 'NF': 'AU', 'HM': 'AU', 'CX': 'AU', 'CC': 'AU', 'CK': 'NZ', 'NU': 'NZ', 'TK': 'NZ',
    'AX': 'FI', 'SJ': 'NO', 'BV': 'NO', 'EH': 'MA', 'VA': 'IT', 'SM': 'IT', 'MC': 'FR', 'LI': 'CH',
    'AD': 'ES',
}
NONAME_IDS = {'Somaliland': 'SO', 'Kosovo': 'XK', 'N. Cyprus': 'CY', 'Indian Ocean Ter.': 'AU',
              'Siachen Glacier': 'IN'}

# Approximate 2025 metropolitan populations for the largest urban areas (GeoNames
# stores city-proper figures, which badly understate places like Tokyo or Jakarta).
METRO = {
    ('Tokyo', 'JP'): 37.0, ('Delhi', 'IN'): 33.8, ('Shanghai', 'CN'): 29.9, ('Dhaka', 'BD'): 23.9,
    ('São Paulo', 'BR'): 22.8, ('Cairo', 'EG'): 22.6, ('Mexico City', 'MX'): 22.5,
    ('Beijing', 'CN'): 21.8, ('Mumbai', 'IN'): 21.7, ('Osaka', 'JP'): 19.0, ('Chongqing', 'CN'): 17.3,
    ('Karachi', 'PK'): 17.6, ('Kinshasa', 'CD'): 17.0, ('Lagos', 'NG'): 16.5, ('Istanbul', 'TR'): 15.9,
    ('Buenos Aires', 'AR'): 15.6, ('Kolkata', 'IN'): 15.5, ('Manila', 'PH'): 14.9,
    ('Guangzhou', 'CN'): 14.4, ('Tianjin', 'CN'): 14.0, ('Lahore', 'PK'): 14.0,
    ('Bengaluru', 'IN'): 13.6, ('Rio de Janeiro', 'BR'): 13.7, ('Shenzhen', 'CN'): 13.1,
    ('Moscow', 'RU'): 12.7, ('Chennai', 'IN'): 12.0, ('Bogotá', 'CO'): 11.5, ('Jakarta', 'ID'): 33.0,
    ('Lima', 'PE'): 11.2, ('Paris', 'FR'): 11.2, ('Bangkok', 'TH'): 11.1, ('Hyderabad', 'IN'): 10.8,
    ('Seoul', 'KR'): 25.0, ('Nagoya', 'JP'): 9.6, ('London', 'GB'): 14.0, ('Chengdu', 'CN'): 9.5,
    ('Tehran', 'IR'): 9.5, ('Ho Chi Minh City', 'VN'): 9.3, ('Luanda', 'AO'): 9.0,
    ('New York City', 'US'): 19.5, ('Los Angeles', 'US'): 12.5, ('Chicago', 'US'): 8.9,
    ('Wuhan', 'CN'): 8.6, ('Ahmedabad', 'IN'): 8.5, ('Kuala Lumpur', 'MY'): 8.4, ('Riyadh', 'SA'): 7.7,
    ('Baghdad', 'IQ'): 7.5, ('Santiago', 'CL'): 6.9, ('Surat', 'IN'): 7.8, ('Madrid', 'ES'): 6.7,
    ('Pune', 'IN'): 7.2, ('Houston', 'US'): 7.3, ('Dallas', 'US'): 7.6, ('Toronto', 'CA'): 6.4,
    ('Dar es Salaam', 'TZ'): 7.4, ('Miami', 'US'): 6.2, ('Belo Horizonte', 'BR'): 6.2,
    ('Singapore', 'SG'): 6.0, ('Philadelphia', 'US'): 6.2, ('Atlanta', 'US'): 6.2,
    ('Barcelona', 'ES'): 5.7, ('Khartoum', 'SD'): 6.3, ('Saint Petersburg', 'RU'): 5.6,
    ('Washington', 'US'): 6.3, ('Sydney', 'AU'): 5.3, ('Melbourne', 'AU'): 5.2,
    ('Johannesburg', 'ZA'): 6.2, ('Berlin', 'DE'): 4.6, ('Rome', 'IT'): 4.3, ('Milan', 'IT'): 4.3,
    ('Nairobi', 'KE'): 5.3, ('Addis Ababa', 'ET'): 5.7, ('Abidjan', 'CI'): 5.9, ('Yangon', 'MM'): 5.6,
    ('Alexandria', 'EG'): 5.6, ('Ankara', 'TR'): 5.3, ('Hanoi', 'VN'): 5.3, ('Taipei', 'TW'): 7.0,
    ('Hong Kong', 'HK'): 7.5, ('Busan', 'KR'): 3.4, ('Jeddah', 'SA'): 4.9, ('Casablanca', 'MA'): 4.3,
    ('Kabul', 'AF'): 4.8, ('Algiers', 'DZ'): 3.0, ('Accra', 'GH'): 2.7, ('Kano', 'NG'): 4.4,
    ('Ibadan', 'NG'): 3.8, ('Dakar', 'SN'): 3.4, ('Caracas', 'VE'): 2.9, ('Guadalajara', 'MX'): 5.4,
    ('Monterrey', 'MX'): 5.3, ('Montreal', 'CA'): 4.3, ('Boston', 'US'): 4.9, ('San Francisco', 'US'): 6.5,
    ('Phoenix', 'US'): 5.0, ('Seattle', 'US'): 4.1, ('Detroit', 'US'): 4.3, ('Kyiv', 'UA'): 3.0,
    ('Warsaw', 'PL'): 3.3, ('Vienna', 'AT'): 2.0, ('Athens', 'GR'): 3.6, ('Lisbon', 'PT'): 3.0,
    ('Brussels', 'BE'): 2.1, ('Amsterdam', 'NL'): 2.5, ('Stockholm', 'SE'): 2.4, ('Manchester', 'GB'): 2.8,
    ('Hamburg', 'DE'): 3.3, ('Munich', 'DE'): 2.9, ('Naples', 'IT'): 3.0, ('Recife', 'BR'): 4.2,
    ('Fortaleza', 'BR'): 4.2, ('Salvador', 'BR'): 3.9, ('Brasília', 'BR'): 4.9, ('Medellín', 'CO'): 4.1,
    ('Quito', 'EC'): 2.0, ('Guayaquil', 'EC'): 3.1, ('Havana', 'CU'): 2.1, ('Pyongyang', 'KP'): 3.2,
    ('Tashkent', 'UZ'): 2.6, ('Almaty', 'KZ'): 2.2, ('Baku', 'AZ'): 2.4, ('Damascus', 'SY'): 2.6,
    ('Amman', 'JO'): 2.3, ('Beirut', 'LB'): 2.4, ('Tel Aviv', 'IL'): 4.4, ('Dubai', 'AE'): 3.6,
    ('Doha', 'QA'): 1.8, ('Kuwait City', 'KW'): 3.3, ('Muscat', 'OM'): 1.7, ('Sanaa', 'YE'): 3.3,
    ('Colombo', 'LK'): 2.4, ('Kathmandu', 'NP'): 1.6, ('Islamabad', 'PK'): 1.3, ('Rawalpindi', 'PK'): 2.4,
    ('Faisalabad', 'PK'): 3.7, ('Chittagong', 'BD'): 5.4, ('Phnom Penh', 'KH'): 2.3,
    ('Auckland', 'NZ'): 1.7, ('Perth', 'AU'): 2.2, ('Brisbane', 'AU'): 2.6, ('Cape Town', 'ZA'): 4.9,
    ('Durban', 'ZA'): 3.3, ('Harare', 'ZW'): 1.6, ('Lusaka', 'ZM'): 3.2, ('Kampala', 'UG'): 3.9,
    ('Antananarivo', 'MG'): 4.0, ('Douala', 'CM'): 4.1, ('Yaoundé', 'CM'): 4.5, ('Bamako', 'ML'): 3.0,
    ('Ouagadougou', 'BF'): 3.2, ('Niamey', 'NE'): 1.5, ('Conakry', 'GN'): 2.2, ('Mogadishu', 'SO'): 2.8,
}


def resize(arr, size=(W, H)):
    """Area-average an image array to the grid size."""
    if arr.ndim == 2:
        return np.asarray(Image.fromarray(arr.astype(np.float32), mode='F').resize(size, Image.BOX))
    return np.stack([resize(arr[..., k], size) for k in range(arr.shape[2])], axis=-1)


def bfs_distance(mask_src, passable, limit=64):
    """Grid distance (4-neighbour, x wraps) from cells in mask_src through passable cells."""
    dist = np.full(W * H, 255, dtype=np.int32)
    q = deque()
    src = np.flatnonzero(mask_src.ravel())
    dist[src] = 0
    q.extend(src.tolist())
    pas = passable.ravel()
    while q:
        i = q.popleft()
        d = dist[i]
        if d >= limit:
            continue
        y, x = divmod(i, W)
        for j in ((y * W + (x - 1) % W), (y * W + (x + 1) % W),
                  (i - W if y > 0 else -1), (i + W if y < H - 1 else -1)):
            if j >= 0 and pas[j] and dist[j] > d + 1:
                dist[j] = d + 1
                q.append(j)
    return dist.reshape(H, W)


def encode_layer(a):
    """Row-delta filter + zlib, base64 -- decoded by src/world/earthdata.js."""
    a = a.astype(np.uint8)
    d = a.copy()
    d[:, 1:] = (a[:, 1:].astype(np.int16) - a[:, :-1].astype(np.int16)) & 255
    return base64.b64encode(zlib.compress(d.tobytes(), 9)).decode('ascii')


def encode_elevation(elev, water):
    """1-byte elevation: 0..63 water depth (quadratic), 64..255 land height (quadratic)."""
    out = np.zeros(elev.shape, np.uint8)
    depth = np.clip(-elev, 5, 6005)
    wb = 63 - np.round(np.sqrt((depth - 5) / 6000.0) * 63)
    lb = 64 + np.round(np.sqrt(np.clip(elev, 0, 7000) / 7000.0) * 191)
    out[water] = wb[water]
    out[~water] = np.clip(lb[~water], 65, 255)
    return out


def decode_elevation(b):
    b = b.astype(np.float64)
    land = b >= 64
    e = np.where(land, ((b - 64) / 191.0) ** 2 * 7000.0, -(5 + ((63 - b) / 63.0) ** 2 * 6000.0))
    return e


def load_topojson_countries(path):
    t = json.load(open(path))
    sx, sy = t['transform']['scale']
    tx, ty = t['transform']['translate']
    arcs = []
    for arc in t['arcs']:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)

    def ring(ids):
        pts = []
        for i in ids:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            pts.extend(a[1:] if pts else a)
        return pts

    out = []
    for g in t['objects']['countries']['geometries']:
        polys = [g['arcs']] if g['type'] == 'Polygon' else (g['arcs'] if g['type'] == 'MultiPolygon' else [])
        rings = [[ring(r) for r in poly] for poly in polys]
        out.append((g.get('id'), g['properties']['name'], rings))
    return out


def ring_area(pts):
    a = 0.0
    for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]):
        a += x1 * y2 - x2 * y1
    return abs(a) / 2


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--three-globe', required=True, help='extracted three-globe package dir')
    ap.add_argument('--world-atlas', required=True, help='extracted world-atlas package dir')
    ap.add_argument('--geonames', required=True, help='geonamescache/data dir')
    ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '..', 'src', 'data'))
    ap.add_argument('--preview', default=None, help='write PNG previews to this dir')
    args = ap.parse_args()
    img = os.path.join(args.three_globe, 'example', 'img')

    print('loading imagery')
    water_f = resize(np.asarray(Image.open(os.path.join(img, 'earth-water.png')))[..., 0].astype(np.float32)) / 255
    topo = resize(np.asarray(Image.open(os.path.join(img, 'earth-topology.png'))).astype(np.float32))
    bm = resize(np.asarray(Image.open(os.path.join(img, 'earth-blue-marble.jpg'))).astype(np.float32))
    day = resize(np.asarray(Image.open(os.path.join(img, 'earth-day.jpg'))).astype(np.float32))
    night_r = resize(np.asarray(Image.open(os.path.join(img, 'earth-night.jpg')))[..., 0].astype(np.float32))

    water = water_f > 0.5
    land = ~water
    lat = (90 - (np.arange(H) + 0.5) * 180.0 / H)[:, None] * np.ones((1, W))

    # ---- elevation ---------------------------------------------------------
    elev = topo * 24.0  # topology png is ~linear, ~24 m per grey level
    dcoast = bfs_distance(water, land, limit=8)
    low = 1.5 + 1.8 * np.minimum(dcoast, 5)
    elev = np.where(land & (elev < low), np.maximum(elev, low), elev)
    # bathymetry from Blue Marble ocean shading: bright shelves, dark abyss
    b = bm[..., 2]
    depth = np.where(b >= 110, 20 + (128 - np.minimum(b, 128)) / 18 * 100,
                     np.where(b >= 60, 120 + (110 - b) / 50 * 1880, 2000 + (60 - b) / 60 * 3500))
    dsea = bfs_distance(land, water, limit=6)
    depth = np.where(dsea <= 1, np.minimum(depth, 60), depth)
    elev = np.where(water, -np.clip(depth, 10, 6000), elev)
    elev_b = encode_elevation(elev, water)
    elev = decode_elevation(elev_b)  # work with exactly what the client will see

    # ---- climate & biomes ---------------------------------------------------
    T = 28 - 0.0083 * lat ** 2 - 0.0065 * np.maximum(elev, 0)
    R, G, B = day[..., 0], day[..., 1], day[..., 2]
    Lday = (R + G + B) / 3
    green = G - (R + B) / 2
    m_day = np.clip((green + 2) / 38.0, 0, 1)
    Rb, Gb, Bb = bm[..., 0], bm[..., 1], bm[..., 2]
    Lbm = (Rb + Gb + Bb) / 3
    red_bm = Rb / (Gb + 1)
    m_bm = np.clip(1 - (Lbm - 30) / 120 - (red_bm - 1.0) * 0.6, 0, 1)
    snowy_bm = (Lbm > 170) & (np.abs(Rb - Bb) < 25)
    w = np.where((np.abs(lat) < 48) & ~snowy_bm, 0.55, 0.0)
    m = np.clip(w * m_bm + (1 - w) * m_day, 0, 1)

    biome = np.full((H, W), WATER, np.uint8)
    icy = ((Lday > 168) & (B - R > 5) & (T < 1)) | (T < -20)
    plateau = (elev > 2800) & (np.abs(lat) < 50)
    icy &= ~(plateau & (Lday < 215))
    alpine = ~icy & ((elev > 3000) | ((T < -3) & (elev > 1800)))

    cls = np.full((H, W), GRASSLAND, np.uint8)
    gR = G - R                                   # summer canopy signal
    dense = (gR >= 31) & (Lday < 112)            # closed forest
    wooded = (gR >= 22) & (Lday < 125)           # open woodland / mixed
    polar = T < -12
    cold = (T >= -12) & (T < 2)
    temperate = (T >= 2) & (T < 16.5)
    warm = T >= 16.5
    alat = np.abs(lat)
    cls[polar] = TUNDRA
    cls[cold & (m > 0.5)] = TAIGA
    cls[cold & (m <= 0.5)] = TUNDRA
    cls[temperate & wooded] = TEMPERATE_FOREST
    cls[temperate & ~wooded & (T > 12) & (m < 0.55)] = SHRUBLAND
    cls[temperate & ~wooded & ~((T > 12) & (m < 0.55))] = GRASSLAND
    cls[temperate & (m < 0.16)] = DESERT
    cls[warm & (m >= 0.3) & dense & (T >= 20)] = TROPICAL_FOREST
    cls[warm & (m >= 0.3) & dense & (T < 20)] = TEMPERATE_FOREST
    cls[warm & (m >= 0.3) & ~dense & (alat < 23)] = SAVANNA
    cls[warm & (m >= 0.3) & ~dense & (alat >= 23) & wooded] = TEMPERATE_FOREST
    cls[warm & (m >= 0.3) & ~dense & (alat >= 23) & ~wooded] = GRASSLAND
    cls[warm & (m >= 0.14) & (m < 0.3)] = SHRUBLAND
    cls[warm & (m < 0.14)] = DESERT
    cls[alpine] = ALPINE
    cls[icy] = ICE
    biome[land] = cls[land]

    veg = np.clip(m * 255, 0, 255)
    veg[water] = 0
    lights = np.clip((night_r - 13) / 70.0, 0, 1) * 255
    lights[water] = 0

    # ---- countries ----------------------------------------------------------
    print('rasterizing borders')
    gn_countries = json.load(open(os.path.join(args.geonames, 'countries.json')))
    by_num = {v['isonumeric']: k for k, v in gn_countries.items()}
    feats = load_topojson_countries(os.path.join(args.world_atlas, 'countries-50m.json'))
    codes = ['']
    code_index = {}
    S = 4
    big = Image.new('L', (W * S, H * S), 0)
    draw = ImageDraw.Draw(big)
    shapes = []
    for fid, name, polys in feats:
        iso = NONAME_IDS.get(name) if fid is None else by_num.get(int(fid))
        if iso is None or iso == 'AQ':
            continue
        iso = SOVEREIGN.get(iso, iso)
        if iso not in code_index:
            code_index[iso] = len(codes)
            codes.append(iso)
        area = sum(ring_area(p[0]) for p in polys if p)
        shapes.append((area, code_index[iso], polys))
    assert len(codes) < 256
    for area, ci, polys in sorted(shapes, key=lambda s: -s[0]):
        for poly in polys:
            outer = [((lo + 180) / 360 * W * S, (90 - la) / 180 * H * S) for lo, la in poly[0]]
            if len(outer) >= 3:
                draw.polygon(outer, fill=ci)
            for hole in poly[1:]:
                pts = [((lo + 180) / 360 * W * S, (90 - la) / 180 * H * S) for lo, la in hole]
                if len(pts) >= 3:
                    draw.polygon(pts, fill=0)
    big = np.asarray(big)
    blocks = big.reshape(H, S, W, S).transpose(0, 2, 1, 3).reshape(H, W, S * S)
    best = np.zeros((H, W), np.uint8)
    best_n = np.zeros((H, W), np.int16)
    for ci in range(1, len(codes)):
        n = (blocks == ci).sum(axis=2)
        upd = n > best_n
        best[upd] = ci
        best_n[upd] = n[upd]
    country = np.where(land, best, 0).astype(np.uint8)
    # land cells without a country take the nearest one (up to 4 cells away)
    flat = country.ravel().copy()
    q = deque(np.flatnonzero(flat).tolist())
    dist = np.where(flat > 0, 0, 99)
    landf = land.ravel()
    while q:
        i = q.popleft()
        if dist[i] >= 4:
            continue
        y, x = divmod(i, W)
        for j in ((y * W + (x - 1) % W), (y * W + (x + 1) % W),
                  (i - W if y > 0 else -1), (i + W if y < H - 1 else -1)):
            if j >= 0 and landf[j] and flat[j] == 0 and dist[j] > dist[i] + 1:
                flat[j] = flat[i]
                dist[j] = dist[i] + 1
                q.append(j)
    country = flat.reshape(H, W)
    present = set(np.unique(country).tolist())

    # ---- cities --------------------------------------------------------------
    print('selecting cities')
    cities = json.load(open(os.path.join(args.geonames, 'cities5000.json')))
    cities = list(cities.values())

    def cell_of(la, lo):
        y = min(H - 1, max(0, int((90 - la) / 180 * H)))
        x = int((lo + 180) / 360 * W) % W
        return x, y

    metro_best = {}
    for c in cities:
        c['iso'] = SOVEREIGN.get(c['countrycode'], c['countrycode'])
        c['pop'] = c['population']
        c['x'], c['y'] = cell_of(c['latitude'], c['longitude'])
        c['cap'] = 0
        for key in ((c['name'], c['countrycode']),) + tuple(
                (a, c['countrycode']) for a in c.get('alternatenames', []) if (a, c['countrycode']) in METRO):
            if key in METRO and (key not in metro_best or metro_best[key]['population'] < c['population']):
                metro_best[key] = c
    for key, c in metro_best.items():
        c['pop'] = max(c['pop'], METRO[key] * 1e6)
    print('metro names not found:', [k for k in METRO if k not in metro_best])
    # national capitals
    by_cc = {}
    for c in cities:
        by_cc.setdefault(c['countrycode'], []).append(c)
    capitals = {}
    for iso, info in gn_countries.items():
        if SOVEREIGN.get(iso, iso) != iso:
            continue
        cand = by_cc.get(iso, [])
        capname = info.get('capital') or ''
        match = [c for c in cand if c['name'] == capname or capname in c.get('alternatenames', [])]
        if not match and cand:
            match = sorted(cand, key=lambda c: -c['pop'])[:1]
        if match:
            m0 = max(match, key=lambda c: c['pop'])
            m0['cap'] = 1
            capitals[iso] = m0
    # tiny states that vanished at this resolution get their capital's cell
    for iso in [cc for cc in codes[1:] if code_index[cc] not in present]:
        cap = capitals.get(iso)
        if cap is None:
            continue
        x, y = cap['x'], cap['y']
        if water[y, x]:
            water[y, x] = False
            land[y, x] = True
            elev[y, x] = 6.0
            elev_b[y, x] = encode_elevation(np.array([[6.0]]), np.array([[False]]))[0, 0]
            t = T[y, x]
            biome[y, x] = TROPICAL_FOREST if t > 21 else SHRUBLAND if t > 14 else TEMPERATE_FOREST
            veg[y, x] = 160
        country[y, x] = code_index[iso]
        print('forced onto grid:', iso, cap['name'])
    present = set(np.unique(country).tolist())
    # greedy spacing-based selection, biggest first
    chosen = []
    taken = {}

    def near(x, y, r):
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if (dx * dx + dy * dy) <= r * r and (((x + dx) % W, y + dy) in taken):
                    return True
        return False

    order = sorted(cities, key=lambda c: (-c['cap'], -c['pop']))
    for c in order:
        if c['iso'] not in code_index:
            continue
        x, y = c['x'], c['y']
        if not land[y, x]:
            # snap to an adjacent land cell (coastal cities often sit on a water cell)
            best_j = None
            for r in (1, 2):
                for dy in range(-r, r + 1):
                    for dx in range(-r, r + 1):
                        yy, xx = y + dy, (x + dx) % W
                        if 0 <= yy < H and land[yy, xx] and best_j is None:
                            best_j = (xx, yy)
            if best_j is None:
                continue
            x, y = best_j
        p = c['pop']
        r = 1 if c['cap'] else (1 if p >= 2e6 else 2 if p >= 3e5 else 3 if p >= 5e4 else 5)
        if (x, y) in taken or (not c['cap'] and near(x, y, r)):
            continue
        taken[(x, y)] = c
        c['gx'], c['gy'] = x, y
        chosen.append(c)
    chosen.sort(key=lambda c: -c['pop'])
    print('cities chosen', len(chosen))

    # ---- write ---------------------------------------------------------------
    os.makedirs(args.out, exist_ok=True)
    with open(os.path.join(args.out, 'earth-grid.js'), 'w') as f:
        f.write('// Generated by scripts/build_earth_data.py -- do not edit.\n')
        f.write('// NASA Blue Marble / topology / night lights (public domain, via three-globe),\n')
        f.write('// Natural Earth borders (public domain, via world-atlas).\n')
        f.write(f'export const EARTH_W = {W};\nexport const EARTH_H = {H};\n')
        f.write('export const EARTH_COUNTRY_CODES = ' + json.dumps(codes) + ';\n')
        f.write('export const EARTH_LAYERS = {\n')
        for name, arr in (('elev', elev_b), ('biome', biome), ('veg', veg), ('lights', lights),
                          ('country', country)):
            f.write(f'  {name}: "{encode_layer(np.round(arr))}",\n')
        f.write('};\n')
    rows = []
    for c in chosen:
        rows.append([c['name'], round(c['latitude'], 3), round(c['longitude'], 3),
                     int(round(c['pop'] / 1000)), c['iso'], c['cap'], c['gx'], c['gy']])
    with open(os.path.join(args.out, 'earth-cities.js'), 'w', encoding='utf-8') as f:
        f.write('// Generated by scripts/build_earth_data.py -- do not edit.\n')
        f.write('// City names and positions from GeoNames (CC BY 4.0) via geonamescache.\n')
        f.write('// [name, lat, lon, population (thousands), country, capital, gridX, gridY]\n')
        f.write('export const EARTH_CITIES = [\n')
        for r in rows:
            f.write('  ' + json.dumps(r, ensure_ascii=False) + ',\n')
        f.write('];\n')
    short = {'CD': 'DR Congo', 'CG': 'Congo', 'CF': 'Central African Rep.', 'BA': 'Bosnia',
             'DO': 'Dominican Rep.', 'AE': 'UAE', 'VC': 'St Vincent', 'KN': 'St Kitts',
             'AG': 'Antigua', 'ST': 'Sao Tome', 'TT': 'Trinidad', 'PG': 'Papua New Guinea',
             'GQ': 'Eq. Guinea', 'SB': 'Solomon Islands', 'MK': 'North Macedonia', 'XK': 'Kosovo',
             'PS': 'Palestine', 'TL': 'Timor-Leste', 'FM': 'Micronesia', 'MH': 'Marshall Islands'}
    with open(os.path.join(args.out, 'earth-countries.js'), 'w', encoding='utf-8') as f:
        f.write('// Generated by scripts/build_earth_data.py -- do not edit.\n')
        f.write('// [iso, name, population (millions), continent] -- GeoNames via geonamescache.\n')
        f.write('export const EARTH_COUNTRIES = [\n')
        for cc in codes[1:]:
            info = gn_countries.get(cc, {})
            name = short.get(cc, info.get('name', cc))
            f.write('  ' + json.dumps([cc, name, round(info.get('population', 1e6) / 1e6, 2),
                                       info.get('continentcode', '')], ensure_ascii=False) + ',\n')
        f.write('];\n')
    missing = [cc for cc in codes[1:] if code_index[cc] not in present]
    print('countries', len(codes) - 1, 'not on grid:', missing)
    print('land cells', int(land.sum()), 'biome counts',
          {k: int((biome == k).sum()) for k in range(12)})

    if args.preview:
        os.makedirs(args.preview, exist_ok=True)
        pal = np.array([[30, 70, 140], [235, 242, 247], [150, 160, 140], [55, 100, 75], [60, 130, 55],
                        [150, 190, 85], [175, 170, 95], [225, 205, 140], [195, 180, 90], [30, 110, 40],
                        [80, 130, 110], [140, 130, 120]], np.uint8)
        im = pal[biome]
        shade = np.clip(1 + (elev - np.roll(elev, 1, axis=0)) / 900.0, 0.7, 1.3)
        im = np.clip(im * np.where(land, shade, 1)[..., None], 0, 255).astype(np.uint8)
        ocean = water & (elev < -200)
        im[ocean] = [20, 50, 110]
        Image.fromarray(im).save(os.path.join(args.preview, 'biomes.png'))
        rng = np.random.default_rng(1)
        cp = rng.integers(40, 255, (256, 3)).astype(np.uint8)
        cp[0] = [20, 30, 60]
        Image.fromarray(cp[country]).save(os.path.join(args.preview, 'countries.png'))
        Image.fromarray(lights.astype(np.uint8)).save(os.path.join(args.preview, 'lights.png'))


if __name__ == '__main__':
    main()
