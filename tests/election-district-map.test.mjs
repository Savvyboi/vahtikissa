import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const map = JSON.parse(readFileSync(new URL('../data/election-district-map.json', import.meta.url), 'utf8'));

function containsPoint(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, y0] = ring[j];
    const [x1, y1] = ring[i];
    if ((y0 > y) !== (y1 > y) && x < x0 + (x1 - x0) * (y - y0) / (y1 - y0)) inside = !inside;
  }
  return inside;
}

test('the official constituency snapshot covers all simulator districts, including Åland', () => {
  assert.deepEqual(map.districts.map(({ code }) => code), [
    '010000', '020000', '030000', '040000', '050000', '060000', '070000',
    '080000', '090000', '100000', '110000', '120000', '130000',
  ]);
  assert.equal(map.source.publisher, 'Statistics Finland');
  assert.equal(map.source.classificationYear, 2027);
  assert.equal(map.source.license, 'CC BY 4.0');
  assert.equal(map.source.crs, 'EPSG:3067');
  assert.match(map.districts.find(({ code }) => code === '050000').path, /Z.*Z/);
});

test('every projected constituency has closed rings and an interior label', () => {
  const [left, top, width, height] = map.viewBox.split(' ').map(Number);
  assert.ok(width > 0 && height > width);
  for (const { code, path, label } of map.districts) {
    assert.match(path, /^(?:M[\d., ]+Z)+$/, code);
    const rings = [...path.matchAll(/M([^Z]+)Z/g)].map(([, coordinates]) =>
      coordinates.split(' ').map(pair => pair.split(',').map(Number)));
    for (const ring of rings) {
      assert.ok(new Set(ring.map(point => point.join(','))).size >= 3, code);
      for (const [x, y] of ring) {
        assert.ok(x > left && x < left + width && y > top && y < top + height, code);
      }
    }
    assert.equal(rings.filter(ring => containsPoint(ring, label)).length % 2, 1, code);
  }
});
