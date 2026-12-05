import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, merge, normaliseEdp } from '../pipeline/merge.mjs';
import { normaliseOsmElement } from '../pipeline/osm.mjs';

const edp = (gid, lon, lat, extra = {}) => normaliseEdp({ gid, geo_point_2d: { lon, lat }, dispo: 'OUI', voie: 'RUE X', commune: 'PARIS 1ER ARRONDISSEMENT', ...extra });
const osm = (id, lon, lat, tags = {}) => normaliseOsmElement({ type: 'node', id, lat, lon, tags: { amenity: 'drinking_water', ...tags } });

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
  const out = merge([edp('1', 2.3, 48.85)], [osm(9, 2.3, 48.85015, { fee: 'no', wheelchair: 'yes' })]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].sources, ['edp', 'osm']);
  assert.equal(out[0].fee, 'no');
  assert.equal(out[0].lat, 48.85);
  assert.equal(out[0].available, true);
});
test('merge: far OSM point stays separate; each OSM point used once', () => {
  const out = merge([edp('1', 2.3, 48.85), edp('2', 2.3, 48.85002)], [osm(9, 2.3, 48.85001), osm(8, 2.31, 48.86)]);
  assert.equal(out.length, 3);
  assert.equal(out.filter((p) => p.sources.length === 2).length, 1);
});
test('normaliseOsmElement: types, blanks, exclusions, way centre', () => {
  assert.equal(osm(1, 2.3, 48.85, { bottle: 'yes' }).type, 'tap');
  assert.equal(osm(1, 2.3, 48.85, { fountain: 'bubbler' }).type, 'fountain');
  assert.equal(osm(1, 2.3, 48.85).type, 'point');
  assert.equal(osm(1, 2.3, 48.85, { fee: '' }).fee, null);
  assert.equal(osm(1, 2.3, 48.85, { drinking_water: 'no' }), null);
  assert.equal(osm(1, 2.3, 48.85, { access: 'private' }), null);
  const w = normaliseOsmElement({ type: 'way', id: 5, center: { lat: 1, lon: 2 }, tags: { amenity: 'fountain', drinking_water: 'yes' } });
  assert.deepEqual([w.lat, w.lon, w.type, w.id], [1, 2, 'fountain', 'osm:way/5']);
  assert.equal(normaliseOsmElement({ type: 'node', id: 1, tags: {} }), null);
});
