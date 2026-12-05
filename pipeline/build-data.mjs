// Merge data/osm-france.json (national OSM) with live Eau de Paris data, write web/data tiles.
// Run: node pipeline/build-data.mjs
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { merge, normaliseEdp } from './merge.mjs';
import { buildTiles } from './tiles.mjs';

const EDP_URL = 'https://data.iledefrance.fr/api/explore/v2.1/catalog/datasets/fontaines-a-boire/exports/geojson';
const osm = JSON.parse(await readFile('data/osm-france.json', 'utf8')).points.map((p) => ({ model: null, address: null, available: null, outage: null, fee: null, wheelchair: null, bottle: null, hours: null, seasonal: null, name: null, operator: null, checked: null, indoor: null, ...p }));
let edp = [];
try {
  const r = await fetch(EDP_URL);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  edp = (await r.json()).features.map((f) => normaliseEdp(f.properties || {})).filter(Boolean);
} catch (e) {
  console.log('WARNING: Eau de Paris unavailable, building with OSM only:', String(e));
}
if (osm.length < 1000) throw new Error(`suspiciously small OSM input: ${osm.length}`);
const points = merge(edp, osm);
const { index, tiles } = buildTiles(points);
await rm('web/data', { recursive: true, force: true });
await mkdir('web/data/tiles', { recursive: true });
for (const [k, pts] of tiles) await writeFile(`web/data/tiles/${k}.json`, JSON.stringify(pts));
await writeFile('web/data/index.json', JSON.stringify(index));
console.log(JSON.stringify({ ...index.counts, edp: edp.length, osm: osm.length, unavailable: points.filter((p) => p.available === false).length }));
