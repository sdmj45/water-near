import { T } from './i18n.js';

const saved = localStorage.getItem('lang');
let lang = saved in T ? saved : (navigator.language || 'fr').startsWith('zh') ? 'zh-Hans' : (navigator.language || '').startsWith('en') ? 'en' : 'fr';
const state = { types: new Set(), avail: false, free: false, wheel: false };
const $ = (id) => document.getElementById(id);
const map = L.map('map').setView([48.8566, 2.3522], 13);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
const layer = L.layerGroup().addTo(map);
let data = { points: [], generated: '' };
let userMarker;

const icons = {};
// Water-drop pin with a white droplet inside; 30x38 hit area, anchored at the tip.
const dropIcon = (c) => icons[c] ||= L.divIcon({
  className: 'drop',
  iconSize: [30, 38],
  iconAnchor: [15, 37],
  html: `<svg viewBox="0 0 30 38" width="30" height="38" aria-hidden="true"><path d="M15 1C9 9 4 15 4 22a11 11 0 0 0 22 0C26 15 21 9 15 1z" fill="${c}" stroke="#fff" stroke-width="2"/><path d="M15 12c-3.5 4.5-6 7.5-6 10.5a6 6 0 0 0 12 0c0-3-2.5-6-6-10.5z" fill="#fff" fill-opacity=".9"/></svg>`,
});
const color = (p) => (p.available === false ? '#b3261e' : p.available === true ? '#0b5c8a' : '#6b8aa0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const yn = (v, t) => (v == null ? `<span class="na">${t.na}</span>` : v === 'yes' ? t.yes : v === 'no' ? t.no : v === 'limited' ? t.limited : esc(v));
const val = (v, t) => (v == null ? `<span class="na">${t.na}</span>` : esc(v));
const day = (s) => (s ? s.slice(0, 10) : null);

function visible(p) {
  if (!state.types.has(p.type)) return false;
  if (state.avail && p.available === false) return false;
  if (state.free && p.fee !== 'no') return false;
  if (state.wheel && p.wheelchair !== 'yes') return false;
  return true;
}

function render() {
  layer.clearLayers();
  let n = 0;
  for (const p of data.points) {
    if (!visible(p)) continue;
    n++;
    L.marker([p.lat, p.lon], { icon: dropIcon(color(p)), keyboard: false, riseOnHover: true })
      .on('click', () => showDetail(p)).addTo(layer);
  }
  $('count').textContent = T[lang].count(n, data.points.length);
}

function showDetail(p) {
  const t = T[lang];
  const av = p.available === true ? `<span class="ok">${t.availYes}</span>` : p.available === false ? `<span class="ko">${t.availNo}</span>` : `<span class="na">${t.availUnk}</span>`;
  let outage = '';
  if (p.outage) outage = `<dt>${t.reason}</dt><dd>${val(p.outage.reason, t)}</dd><dt>${t.from}</dt><dd>${val(day(p.outage.from), t)}</dd><dt>${t.until}</dt><dd>${val(day(p.outage.to), t)}</dd>`;
  const src = p.sources.map((s) => t[s]).join(' + ');
  const osm = p.osmId ? ` · <a href="https://www.openstreetmap.org/${esc(p.osmId)}" target="_blank" rel="noopener">${t.viewOsm}</a>` : '';
  $('detail').innerHTML = `<button class="x" aria-label="close">×</button>
    <h2>${p.name ? esc(p.name) : t.types[p.type] || t.unnamed}</h2>
    <dl><dt>${t.type}</dt><dd>${t.types[p.type]}</dd>
    <dt>${t.avail}</dt><dd>${av}</dd>${outage}
    <dt>${t.fee}</dt><dd>${yn(p.fee, t)}</dd>
    <dt>${t.wheel}</dt><dd>${yn(p.wheelchair, t)}</dd>
    <dt>${t.bottle}</dt><dd>${yn(p.bottle, t)}</dd>
    <dt>${t.hours}</dt><dd>${val(p.hours, t)}</dd>
    <dt>${t.seasonal}</dt><dd>${yn(p.seasonal, t)}</dd>
    <dt>${t.operator}</dt><dd>${val(p.operator, t)}</dd>
    <dt>${t.address}</dt><dd>${val(p.address, t)}</dd>
    <dt>${t.model}</dt><dd>${val(p.model, t)}</dd>
    <dt>${t.checked}</dt><dd>${val(p.checked, t)}</dd></dl>
    <div class="src">${t.source}: ${src}${osm}</div>`;
  $('detail').hidden = false;
  $('detail').querySelector('.x').onclick = () => ($('detail').hidden = true);
}

function drawChrome() {
  const t = T[lang];
  document.documentElement.lang = lang;
  document.title = t.title;
  $('t-title').textContent = t.title;
  $('locate').textContent = t.locate;
  $('lang').value = lang;
  const chk = (key, label, on) => `<label><input type="checkbox" data-k="${key}" ${on ? 'checked' : ''}> ${label}</label>`;
  $('filters').innerHTML = Object.keys(t.types).map((k) => chk(`type:${k}`, t.types[k], state.types.has(k))).join('')
    + `<span class="sep"></span>` + chk('avail', t.fAvail, state.avail) + chk('free', t.fFree, state.free) + chk('wheel', t.fWheel, state.wheel)
    + `<span id="count"></span>`;
  $('attrib').innerHTML = t.attrib(data.generated ? data.generated.slice(0, 10) : '—');
  if (!$('detail').hidden) $('detail').hidden = true;
}

$('filters').addEventListener('change', (e) => {
  const k = e.target.dataset.k, on = e.target.checked;
  if (k.startsWith('type:')) on ? state.types.add(k.slice(5)) : state.types.delete(k.slice(5));
  else state[k] = on;
  render();
});
$('lang').onchange = (e) => { lang = e.target.value; localStorage.setItem('lang', lang); drawChrome(); render(); };
$('locate').onclick = () => navigator.geolocation.getCurrentPosition((pos) => {
  const ll = [pos.coords.latitude, pos.coords.longitude];
  userMarker?.remove();
  userMarker = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 2, fillColor: '#e8710a', fillOpacity: 1 }).addTo(map);
  map.setView(ll, 16);
}, () => alert(T[lang].geoErr));

data = await (await fetch('data/points.json')).json();
for (const k of Object.keys(T.fr.types)) state.types.add(k);
drawChrome();
render();
