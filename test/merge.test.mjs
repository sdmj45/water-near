import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, merge, normaliseEdp, normaliseOsm } from '../pipeline/merge.mjs';

const edp = (gid, lon, lat, extra = {}) => normaliseEdp({ gid, geo_point_2d: { lon, lat }, dispo: 'OUI', voie: 'RUE X', commune: 'PARIS 1ER ARRONDISSEMENT', ...extra });
const osm = (id, lon, lat, extra = {}) => normaliseOsm({ osm_id: id, geo_point_2d: { lon, lat }, type_point: 'Fontaine', ...extra });

test('distance ~ 0.001 deg lat = 111 m', () => {
  assert.ok(Math.abs(distance({ lon: 2.3, lat: 48.85 }, { lon: 2.3, lat: 48.851 }) - 111.2) < 1);
});
test('normaliseEdp: availability and outage', () => {
  const p = edp('1', 2.3, 48.85, { dispo: 'NON', motif_ind: 'APP A REPARER' });
  assert.equal(p.available, false);
  assert.equal(p.outage.reason, 'APP A REPARER');
  assert.equal(p.fee, null);
});
test('merge: match within radius, EDP position/availability kept, OSM attributes taken', () => {
  const out = merge([edp('1', 2.3, 48.85)], [osm('node/9', 2.3, 48.85015, { fee: 'no', wheelchair: 'yes' })]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].sources, ['edp', 'osm']);
  assert.equal(out[0].fee, 'no');
  assert.equal(out[0].lat, 48.85);
  assert.equal(out[0].available, true);
});
test('merge: far OSM point stays separate; each OSM point used once', () => {
  const out = merge([edp('1', 2.3, 48.85), edp('2', 2.3, 48.85002)], [osm('node/9', 2.3, 48.85001), osm('node/8', 2.31, 48.86)]);
  assert.equal(out.length, 3);
  assert.equal(out.filter((p) => p.sources.length === 2).length, 1);
});
test('normaliseOsm: unknown type -> other, blanks -> null', () => {
  const p = osm('node/1', 2.3, 48.85, { type_point: 'Autre point d’eau', fee: '' });
  assert.equal(p.type, 'other');
  assert.equal(p.fee, null);
});
