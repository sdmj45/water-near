// Fetch both open datasets, merge, write web/data/points.json. Run: node pipeline/build-data.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { inParis, merge, normaliseEdp, normaliseOsm } from './merge.mjs';

const B = 'https://data.iledefrance.fr/api/explore/v2.1/catalog/datasets';
const URLS = {
  edp: `${B}/fontaines-a-boire/exports/geojson`,
  osm: `${B}/points-d-eau-potable-en-ile-de-france-openstreetmap/exports/geojson`,
};
const load = async (k, norm) => {
  const r = await fetch(URLS[k]);
  if (!r.ok) throw new Error(`${k}: HTTP ${r.status}`);
  const j = await r.json();
  return j.features.map((f) => norm(f.properties || {})).filter((p) => p && inParis(p.lon, p.lat));
};
const [edp, osm] = [await load('edp', normaliseEdp), await load('osm', normaliseOsm)];
if (edp.length < 500 || osm.length < 500) throw new Error(`suspiciously small input: edp=${edp.length} osm=${osm.length}`);
const points = merge(edp, osm).map((p) => ({ ...p, lon: +p.lon.toFixed(6), lat: +p.lat.toFixed(6) }));
const both = points.filter((p) => p.sources.length === 2).length;
const out = { generated: new Date().toISOString(), counts: { edp: edp.length, osm: osm.length, merged: both, total: points.length }, points };
await mkdir('web/data', { recursive: true });
await writeFile('web/data/points.json', JSON.stringify(out));
console.log(JSON.stringify(out.counts), 'unavailable:', points.filter((p) => p.available === false).length);
