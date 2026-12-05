// Manual data measurement: IDF OSM drinking water vs Eau de Paris. Prints Markdown. No data is committed.
const B = 'https://data.iledefrance.fr/api/explore/v2.1/catalog/datasets';
const SRC = {
  osm: `${B}/points-d-eau-potable-en-ile-de-france-openstreetmap/exports/geojson`,
  edp: `${B}/fontaines-a-boire/exports/geojson`,
};
const PARIS = { s: 48.815, n: 48.902, w: 2.224, e: 2.47 }; // approx bbox of Paris intra-muros
const inParis = ([x, y]) => y >= PARIS.s && y <= PARIS.n && x >= PARIS.w && x <= PARIS.e;
const empty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
const rad = Math.PI / 180;
const dist = (a, b) => {
  const dy = (b[1] - a[1]) * rad, dx = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad);
  return 6371000 * Math.hypot(dx, dy);
};
const decimals = (n) => (String(n).split('.')[1] || '').length;
const pt = (f) => {
  const g = f.geometry;
  if (!g) return null;
  if (g.type === 'Point') return g.coordinates;
  const c = (g.type === 'MultiPoint' ? g.coordinates : g.coordinates.flat(2)) ;
  return Array.isArray(c[0]) ? c[0] : c;
};
const out = [];
const p = (s = '') => out.push(s);
const load = async (k) => {
  const r = await fetch(SRC[k]);
  if (!r.ok) throw new Error(`${k}: HTTP ${r.status}`);
  const j = await r.json();
  const feats = j.features.map((f) => ({ props: f.properties || {}, xy: pt(f) })).filter((f) => f.xy);
  return { total: j.features.length, feats };
};
const fill = (feats) => {
  const keys = new Set(feats.flatMap((f) => Object.keys(f.props)));
  return [...keys].map((k) => [k, feats.filter((f) => !empty(f.props[k])).length]).sort((a, b) => b[1] - a[1]);
};
const data = {};
for (const k of ['osm', 'edp']) {
  data[k] = await load(k);
  const all = data[k].feats, par = all.filter((f) => inParis(f.xy));
  p(`## ${k === 'osm' ? 'OSM IDF drinking water' : 'Eau de Paris fontaines-a-boire'}`);
  p(`- records: **${data[k].total}** (with coordinates ${all.length}); inside Paris bbox: **${par.length}**`);
  const dec = {};
  all.forEach((f) => { const d = Math.min(decimals(f.xy[0]), decimals(f.xy[1])); dec[d] = (dec[d] || 0) + 1; });
  p(`- coordinate decimals (min of lon/lat) histogram: ${JSON.stringify(dec)}`);
  const tp = {};
  par.forEach((f) => { const t = f.props.type_point ?? f.props.type_objet ?? f.props.type ?? '?'; tp[t] = (tp[t] || 0) + 1; });
  p(`- Paris by type: ${JSON.stringify(tp)}`);
  p(`\nField fill rate (Paris / all):\n\n| field | Paris | all |\n|---|---|---|`);
  const fa = Object.fromEntries(fill(all)), fp = Object.fromEntries(fill(par));
  for (const key of Object.keys(fa)) p(`| ${key} | ${par.length ? Math.round((100 * (fp[key] || 0)) / par.length) : 0}% | ${Math.round((100 * fa[key]) / all.length)}% |`);
  p(`\nSample (Paris, first): \`${JSON.stringify(par[0]?.props ?? {}).slice(0, 700)}\`\n`);
}
const osmP = data.osm.feats.filter((f) => inParis(f.xy)), edpP = data.edp.feats.filter((f) => inParis(f.xy));
p('## Overlap (Paris, nearest neighbour)');
const thr = [25, 50, 100];
const cnt = (A, Bs) => {
  const c = Object.fromEntries(thr.map((t) => [t, 0]));
  for (const a of A) { let m = Infinity; for (const b of Bs) m = Math.min(m, dist(a.xy, b.xy)); thr.forEach((t) => { if (m <= t) c[t]++; }); }
  return c;
};
const a = cnt(edpP, osmP), b = cnt(osmP, edpP);
p(`- Eau de Paris (${edpP.length}) with an OSM point within 25/50/100 m: ${thr.map((t) => `${a[t]}`).join(' / ')}`);
p(`- OSM (${osmP.length}) with an Eau de Paris point within 25/50/100 m: ${thr.map((t) => `${b[t]}`).join(' / ')}`);
console.log(out.join('\n'));
