// Pure logic: split points into 1-degree tiles + an index with per-tile counts.
export const tileKey = (lon, lat) => `${Math.floor(lon)}_${Math.floor(lat)}`;

const compact = (p) => {
  const o = {};
  for (const [k, v] of Object.entries(p)) if (v != null) o[k] = v;
  o.lon = +p.lon.toFixed(6);
  o.lat = +p.lat.toFixed(6);
  return o;
};

export function buildTiles(points, generated = new Date().toISOString()) {
  const tiles = new Map();
  for (const p of points) {
    const k = tileKey(p.lon, p.lat);
    if (!tiles.has(k)) tiles.set(k, []);
    tiles.get(k).push(compact(p));
  }
  const idx = {};
  for (const [k, pts] of tiles) {
    idx[k] = { n: pts.length, lon: +(pts.reduce((s, p) => s + p.lon, 0) / pts.length).toFixed(4), lat: +(pts.reduce((s, p) => s + p.lat, 0) / pts.length).toFixed(4) };
  }
  return { index: { generated, counts: { total: points.length, merged: points.filter((p) => p.sources.length === 2).length, tiles: tiles.size }, tiles: idx }, tiles };
}
