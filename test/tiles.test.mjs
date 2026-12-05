import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTiles, tileKey } from '../pipeline/tiles.mjs';

const p = (lon, lat, extra = {}) => ({ id: `x:${lon}${lat}`, lon, lat, type: 'point', sources: ['osm'], fee: null, ...extra });

test('tileKey floors lon/lat, including negatives', () => {
  assert.equal(tileKey(2.35, 48.85), '2_48');
  assert.equal(tileKey(-1.5, 47.2), '-2_47');
});
test('buildTiles groups points, drops nulls, counts', () => {
  const { index, tiles } = buildTiles([p(2.3, 48.8), p(2.4, 48.9, { fee: 'no' }), p(5.1, 43.2)], 'T');
  assert.equal(index.counts.total, 3);
  assert.equal(index.counts.tiles, 2);
  assert.equal(index.tiles['2_48'].n, 2);
  const pts = tiles.get('2_48');
  assert.ok(!('fee' in pts[0]));
  assert.equal(pts[1].fee, 'no');
});
