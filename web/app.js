import { T } from './i18n.js';

const saved = localStorage.getItem('lang');
let lang = saved in T ? saved : (navigator.language || 'fr').startsWith('zh') ? 'zh-Hans' : (navigator.language || '').startsWith('en') ? 'en' : 'fr';
const state = { types: new Set(), avail: false, free: false, wheel: false };
const $ = (id) => document.getElementById(id);
const map = L.map('map').setView([48.8566, 2.3522], 13);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
const MIN_ZOOM = 9;
const cluster = L.markerClusterGroup({ chunkedLoading: true, maxClusterRadius: 55, showCoverageOnHover: false, disableClusteringAtZoom: 18 }).addTo(map);
const bubbles = L.layerGroup().addTo(map);
let data = { generated: '', counts: { total: 0 }, tiles: {} };
const loaded = new Map(); // tile key -> points
const loading = new Map();
var userMarker;

const icons = {};
// Tap (faucet) icon on a round badge, 34x34 hit area, centred on the point.
const dropIcon = (c) => icons[c] ||= L.divIcon({
  className: 'drop',
  iconSize: [34, 34],
  iconAnchor: [17, 17],
  html: `<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="${c}" stroke="#fff" stroke-width="2"/><g fill="#fff"><rect x="11" y="7" width="8" height="2.4" rx="1.2"/><rect x="14" y="9" width="2.4" height="4"/><rect x="8" y="12.5" width="16" height="4.5" rx="2"/><rect x="20" y="15" width="4.5" height="5" rx="1.5"/><path d="M22.2 22.2c-1.3 1.7-2 2.8-2 3.6a2 2 0 0 0 4 0c0-.8-.7-1.9-2-3.6z"/></g></svg>`,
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

const markerFor = (p) => L.marker([p.lat, p.lon], { icon: dropIcon(color(p)), keyboard: false, riseOnHover: true }).on('click', () => showDetail(p));

function render() { // rebuild all markers (filters changed)
  cluster.clearLayers();
  let n = 0;
  const ms = [];
  for (const pts of loaded.values()) for (const p of pts) if (visible(p)) { ms.push(markerFor(p)); n++; }
  cluster.addLayers(ms);
  updateCount(n);
}
function updateCount(n) {
  const el = $('count');
  if (!el) return;
  el.textContent = map.getZoom() < MIN_ZOOM ? T[lang].zoomHint : T[lang].count(n ?? cluster.getLayers().length, data.counts.total);
}
function drawBubbles() {
  bubbles.clearLayers();
  if (map.getZoom() >= MIN_ZOOM) return;
  for (const [k, t] of Object.entries(data.tiles)) {
    const size = 34 + Math.min(26, Math.log10(t.n) * 8);
    L.marker([t.lat, t.lon], { keyboard: false, icon: L.divIcon({ className: 'bubble', iconSize: [size, size], html: `<span style="width:${size}px;height:${size}px;line-height:${size}px">${t.n}</span>` }) })
      .on('click', () => map.setView([t.lat, t.lon], MIN_ZOOM + 1)).addTo(bubbles);
  }
}
async function loadTile(k) {
  if (loaded.has(k)) return;
  if (!loading.has(k)) loading.set(k, fetch(`data/tiles/${k}.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []));
  const pts = await loading.get(k);
  loading.delete(k);
  if (loaded.has(k)) return;
  loaded.set(k, pts);
  cluster.addLayers(pts.filter(visible).map(markerFor));
}
async function refreshView() {
  drawBubbles();
  if (map.getZoom() < MIN_ZOOM) { cluster.clearLayers(); loaded.clear(); updateCount(); return; }
  const b = map.getBounds();
  const keys = [];
  for (let x = Math.floor(b.getWest()); x <= Math.floor(b.getEast()); x++) for (let y = Math.floor(b.getSouth()); y <= Math.floor(b.getNorth()); y++) if (data.tiles[`${x}_${y}`]) keys.push(`${x}_${y}`);
  if (!cluster.getLayers().length && loaded.size) render();
  await Promise.all(keys.map(loadTile));
  updateCount();
}

const rad = Math.PI / 180;
function distBearing(from, p) {
  const dy = (p.lat - from.lat) * rad, dx = (p.lon - from.lon) * rad * Math.cos(((p.lat + from.lat) / 2) * rad);
  const m = 6371000 * Math.hypot(dx, dy);
  const b = ((Math.atan2(dx, dy) / rad) + 360) % 360;
  return { m, b };
}
let current = null;

function row(label, html) {
  return html == null ? '' : `<dt>${label}</dt><dd>${html}</dd>`;
}
const has = (v) => v != null;
const yesNo = (v, t) => (v === 'yes' ? t.yes : v === 'no' ? t.no : v === 'limited' ? t.limited : esc(v));

function showDetail(p) {
  current = p;
  const t = T[lang];
  const av = p.available === true ? `<span class="ok">${t.availYes}</span>` : p.available === false ? `<span class="ko">${t.availNo}</span>` : null;
  const o = p.outage;
  const rows = [
    row(t.type, t.types[p.type]),
    row(t.avail, av),
    o && row(t.reason, has(o.reason) ? esc(o.reason) : null),
    o && row(t.from, has(o.from) ? esc(day(o.from)) : null),
    o && row(t.until, has(o.to) ? esc(day(o.to)) : null),
    row(t.fee, has(p.fee) ? yesNo(p.fee, t) : null),
    row(t.wheel, has(p.wheelchair) ? yesNo(p.wheelchair, t) : null),
    row(t.bottle, has(p.bottle) ? yesNo(p.bottle, t) : null),
    row(t.hours, has(p.hours) ? esc(p.hours) : null),
    row(t.seasonal, has(p.seasonal) ? yesNo(p.seasonal, t) : null),
    row(t.operator, has(p.operator) ? esc(p.operator) : null),
    row(t.address, has(p.address) ? esc(p.address) : null),
    row(t.model, has(p.model) ? esc(p.model) : null),
    row(t.checked, has(p.checked) ? esc(p.checked) : null),
  ].filter(Boolean).join('');
  let where = '';
  if (userPos) {
    const { m, b } = distBearing(userPos, p);
    const rot = Math.round(b - (heading ?? 0));
    where = `<div class="where"><span class="arrow" style="transform:rotate(${rot}deg)">➤</span><b>${t.away(m)}</b> · ${t.walk(m)}${heading == null ? ` <small>(${t.northUp})</small>` : ''}</div>`;
  }
  const ll = `${p.lat},${p.lon}`;
  const links = `<div class="links">
    <a href="https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=walking" target="_blank" rel="noopener">🧭 ${t.navigate} · ${t.googleMaps}</a>
    <a href="https://maps.apple.com/?daddr=${ll}&dirflg=w" target="_blank" rel="noopener">🧭 ${t.navigate} · ${t.appleMaps}</a>
    <a href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${ll}" target="_blank" rel="noopener">👁 ${t.streetView}</a></div>`;
  const src = p.sources.map((s) => t[s]).join(' + ');
  const osm = p.osmId ? ` · <a href="https://www.openstreetmap.org/${esc(p.osmId)}" target="_blank" rel="noopener">${t.viewOsm}</a>` : '';
  $('detail').innerHTML = `<button class="x" aria-label="close">×</button>
    <h2>${p.name ? esc(p.name) : t.types[p.type] || t.unnamed}</h2>${where}${links}
    <dl>${rows}</dl>
    <div class="src">${t.source}: ${src}${osm}</div>
    <details class="fb"><summary>${t.fbTitle}</summary>
      <select id="fb-kind">${Object.entries(t.fbKinds).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
      <button id="fb-send" type="button">${t.fbSend}</button>
      <p id="fb-msg" role="status"></p><small>${t.fbPrivacy}</small></details>`;
  $('detail').hidden = false;
  $('fb-send').onclick = async () => {
    $('fb-send').disabled = true;
    try {
      const r = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pointId: p.id, kind: $('fb-kind').value }) });
      $('fb-msg').textContent = r.ok ? t.fbThanks : t.fbErr;
    } catch { $('fb-msg').textContent = t.fbErr; }
    $('fb-send').disabled = false;
  };
  $('detail').querySelector('.x').onclick = () => { $('detail').hidden = true; current = null; };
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
$('lang').onchange = (e) => { lang = e.target.value; localStorage.setItem('lang', lang); drawChrome(); render(); updateCount(); drawBubbles(); };
let userPos = null, heading = null, watchId = null, accCircle, firstFix = true;
const meIcon = L.divIcon({
  className: 'me', iconSize: [34, 34], iconAnchor: [17, 17],
  html: '<div class="me-arrow"><svg viewBox="0 0 34 34" width="34" height="34"><path d="M17 1 L26 18 L17 14 L8 18 Z" fill="#e8710a" stroke="#fff" stroke-width="1.5"/></svg></div><div class="me-dot"></div>',
});
function setHeading(h) {
  heading = h;
  const el = userMarker?.getElement()?.querySelector('.me-arrow');
  if (el) { el.style.opacity = h == null ? 0 : 1; el.style.transform = `rotate(${h ?? 0}deg)`; }
  if (current) showDetail(current);
}
function onFix(pos) {
  userPos = { lat: pos.coords.latitude, lon: pos.coords.longitude };
  const ll = [userPos.lat, userPos.lon];
  if (!userMarker) userMarker = L.marker(ll, { icon: meIcon, interactive: false, zIndexOffset: 1000 }).addTo(map);
  else userMarker.setLatLng(ll);
  accCircle ? accCircle.setLatLng(ll).setRadius(pos.coords.accuracy) : (accCircle = L.circle(ll, { radius: pos.coords.accuracy, color: '#e8710a', weight: 1, fillOpacity: 0.08, interactive: false }).addTo(map));
  if (pos.coords.heading != null && !Number.isNaN(pos.coords.heading)) setHeading(pos.coords.heading);
  if (firstFix) { firstFix = false; map.setView(ll, 16); $('locate').textContent = T[lang].locate; }
  else if (current) showDetail(current);
}
function onOrient(e) {
  const h = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? (360 - e.alpha) % 360 : null);
  if (h != null) setHeading(h);
}
$('locate').onclick = async () => {
  if (watchId != null) { // already tracking: recentre
    if (userPos) map.setView([userPos.lat, userPos.lon], 16);
    return;
  }
  try { if (typeof DeviceOrientationEvent?.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch {}
  window.addEventListener('deviceorientationabsolute', onOrient);
  window.addEventListener('deviceorientation', onOrient);
  $('locate').textContent = T[lang].locating;
  watchId = navigator.geolocation.watchPosition(onFix, () => { alert(T[lang].geoErr); watchId = null; firstFix = true; $('locate').textContent = T[lang].locate; }, { enableHighAccuracy: true, maximumAge: 5000 });
};

const idx = await (await fetch('data/index.json')).json();
data = { generated: idx.generated, counts: idx.counts, tiles: idx.tiles };
for (const k of Object.keys(T.fr.types)) state.types.add(k);
drawChrome();
map.on('moveend', refreshView);
await refreshView();
