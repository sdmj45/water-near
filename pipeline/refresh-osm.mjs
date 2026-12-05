// One Overpass query for all of France (run manually, NOT on a schedule: OSM usage policy).
// Writes data/osm-france.json and prints statistics. Run: node pipeline/refresh-osm.mjs
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { REGIONS, normaliseOsmElement, regionQuery } from './osm.mjs';

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function query(q, attempts = 4) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const url = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'water-near-data/0.1 (one-off national refresh)' }, body: 'data=' + encodeURIComponent(q) });
      const text = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status} ${text.slice(0, 120).replace(/\s+/g, ' ')}`);
      const j = JSON.parse(text);
      if (!j.elements?.length) throw new Error('empty result ' + (j.remark || '').slice(0, 100));
      return j;
    } catch (e) { console.log('  retry', attempt, url, String(e).slice(0, 200)); await sleep(10000 * (attempt + 1)); }
  }
  throw new Error('Overpass failed');
}
const seen = new Map();
const failed = [];
const CACHE = 'data/osm-cache'; // per-region results survive failed runs (Overpass is flaky); removed after a complete run
async function fetchRegion(reg, attempts) {
  const file = `${CACHE}/${reg.name}.json`;
  let elements;
  if (existsSync(file)) { elements = JSON.parse(await readFile(file, 'utf8')); console.log(reg.name, 'from cache', elements.length); }
  else {
    elements = (await query(regionQuery(reg), attempts)).elements;
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, JSON.stringify(elements));
    await sleep(5000);
  }
  for (const el of elements) seen.set(`${el.type}/${el.id}`, el);
  console.log(reg.name, 'elements', elements.length, 'cumulative', seen.size);
}
for (const reg of REGIONS) { try { await fetchRegion(reg, 3); } catch { failed.push(reg); console.log('FAILED (will retry at the end):', reg.name); } }
const still = [];
for (const reg of failed) { await sleep(60000); try { await fetchRegion(reg, 6); } catch { still.push(reg.name); } }
if (still.length) { console.error('INCOMPLETE, rerun to continue from cache:', still.join()); process.exit(1); } // never publish partial data
const json = { elements: [...seen.values()] };
const pts = []; let dropped = 0;
for (const el of json.elements) { const p = normaliseOsmElement(el); p ? pts.push(p) : dropped++; }
const byType = {}, fill = {};
for (const p of pts) { byType[p.type] = (byType[p.type] || 0) + 1; for (const k of ['fee', 'wheelchair', 'bottle', 'hours', 'seasonal', 'operator', 'name', 'checked']) if (p[k] != null) fill[k] = (fill[k] || 0) + 1; }
const kinds = {}; for (const el of json.elements) kinds[el.type] = (kinds[el.type] || 0) + 1;
const CITIES = { paris: [48.815, 2.224, 48.902, 2.47], lyon: [45.70, 4.77, 45.81, 4.90], marseille: [43.20, 5.30, 43.40, 5.55], toulouse: [43.53, 1.35, 43.68, 1.52], nice: [43.65, 7.19, 43.76, 7.31], nantes: [47.18, -1.65, 47.28, -1.48], bordeaux: [44.80, -0.66, 44.90, -0.50], lille: [50.60, 3.00, 50.67, 3.13], strasbourg: [48.53, 7.70, 48.63, 7.80], montpellier: [43.57, 3.80, 43.65, 3.95], rennes: [48.08, -1.74, 48.14, -1.62], reims: [49.22, 4.00, 49.29, 4.10] };
const cities = Object.fromEntries(Object.entries(CITIES).map(([c, [s, w, n, e]]) => [c, pts.filter((p) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e).length]));
const lons = pts.map((p) => p.lon), lats = pts.map((p) => p.lat);
console.log(JSON.stringify({ total: pts.length, dropped, elementKinds: kinds, byType, fillRate: Object.fromEntries(Object.entries(fill).map(([k, v]) => [k, Math.round((100 * v) / pts.length) + '%'])), cities, bbox: [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)] }, null, 1));

await mkdir('data', { recursive: true });
const compact = pts.map((p) => { const o = {}; for (const [k, v] of Object.entries(p)) if (v != null) o[k] = v; o.lon = +p.lon.toFixed(6); o.lat = +p.lat.toFixed(6); return o; });
await writeFile('data/osm-france.json', JSON.stringify({ fetched: new Date().toISOString(), count: compact.length, points: compact }));
await rm(CACHE, { recursive: true, force: true });
