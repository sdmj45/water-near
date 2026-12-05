// Pure logic: normalise two sources and merge. No IO.
export const PARIS = { s: 48.815, n: 48.902, w: 2.224, e: 2.47 };
export const MERGE_RADIUS_M = 40;

export const inParis = (lon, lat) => lat >= PARIS.s && lat <= PARIS.n && lon >= PARIS.w && lon <= PARIS.e;

export function distance(a, b) {
  const rad = Math.PI / 180;
  const dy = (b.lat - a.lat) * rad;
  const dx = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return 6371000 * Math.hypot(dx, dy);
}

const nn = (v) => (v === '' || v === undefined ? null : v);

// Eau de Paris "fontaines-a-boire" feature.properties -> point
export function normaliseEdp(p) {
  const lon = p.geo_point_2d?.lon, lat = p.geo_point_2d?.lat;
  if (typeof lon !== 'number' || typeof lat !== 'number') return null;
  const no = p.no_voirie_impair || p.no_voirie_pair;
  return {
    id: `edp:${p.gid}`,
    lon, lat,
    type: 'fountain',
    model: nn(p.modele),
    address: [no, p.voie, p.commune].filter(Boolean).join(' ') || null,
    available: p.dispo === 'OUI' ? true : p.dispo === 'NON' ? false : null,
    outage: p.dispo === 'NON' ? { reason: nn(p.motif_ind), from: nn(p.debut_ind), to: nn(p.fin_ind) } : null,
    fee: null, wheelchair: null, bottle: null, hours: null, seasonal: null,
    name: null, operator: null, checked: null, indoor: null,
    sources: ['edp'],
  };
}

// Eau de Paris is the backbone; each EDP point takes at most one OSM point within the radius
// (greedy, closest pairs first). Unmatched OSM points are kept. Position and availability come from EDP.
export function merge(edp, osm, radius = MERGE_RADIUS_M) {
  const pairs = [];
  const dLat = (radius / 111000) * 1.01;
  edp.forEach((a, i) => osm.forEach((b, j) => {
    if (Math.abs(a.lat - b.lat) > dLat) return;
    const d = distance(a, b);
    if (d <= radius) pairs.push([d, i, j]);
  }));
  pairs.sort((x, y) => x[0] - y[0]);
  const usedE = new Set(), usedO = new Set(), match = new Map();
  for (const [, i, j] of pairs) {
    if (usedE.has(i) || usedO.has(j)) continue;
    usedE.add(i); usedO.add(j); match.set(i, j);
  }
  const out = edp.map((a, i) => {
    if (!match.has(i)) return a;
    const b = osm[match.get(i)];
    const m = { ...a, sources: ['edp', 'osm'], osmId: b.osmId };
    for (const k of ['fee', 'wheelchair', 'bottle', 'hours', 'seasonal', 'name', 'operator', 'checked', 'indoor']) m[k] = b[k];
    return m;
  });
  osm.forEach((b, j) => { if (!usedO.has(j)) out.push(b); });
  return out;
}
