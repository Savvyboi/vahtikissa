import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexAdNotices, invalidAdRange, selectAdNotices } from '../political-ads-results.js';

const notices = indexAdNotices([
  { id: 'a', sponsorName: 'Ammattiliitto Ääni', payerName: 'Oma yhdistys', publisherSlug: 'one', channels: ['radio'], mediaBrands: ['Radio A'],
    purpose: 'Työturvallisuus', startDate: '2026-10-10', endDate: '2026-10-20', fundingType: 'private',
    publisherSpendCents: 500, adSpendCents: 5000, totalCampaignSpendCents: 9800 },
  { id: 'b', sponsorName: 'Toinen toimija', publisherSlug: 'two', channels: ['print'], mediaBrands: ['Lehti A'],
    purpose: 'Kansalaisaloite', publishedDate: '2026-12-01', adSpendCents: 2000, totalCampaignSpendCents: 45000, creativeUrl: 'https://example.test/ad' },
  { id: 'c', sponsorName: 'Kolmas toimija', publisherSlug: 'one', channels: ['radio', 'tv'], mediaBrands: ['Radio A'],
    startDate: '2026-11-01', endDate: '2026-11-09', publisherSpendCents: 0, totalCampaignSpendCents: 6400 }
], slug => ({ one: 'Lähde 1', two: 'Lähde 2' })[slug]);

const results = filters => selectAdNotices(notices, filters, 'fi').map(row => row.notice.id);

test('notice filters combine source, outlet, actor, purpose, date overlap and spend scope', () => {
  assert.deepEqual(results({ publisher: 'one', outlet: 'Radio A', channel: 'radio', actor: 'yhdistys', topic: 'työturvallisuus',
    from: '2026-10-20', to: '2026-10-25', funding: 'private', scope: 'ad', min: '50,00', max: '50' }), ['a']);
  assert.deepEqual(results({ q: 'ääni radio', scope: 'publisher', min: '50' }), []);
  assert.deepEqual(results({ creative: 'yes', origin: 'unknown' }), ['b']);
  assert.deepEqual(results({ dateby: 'published', from: '2026-11-30', to: '2026-12-01' }), ['b']);
  assert.deepEqual(results({ from: '2026-11-30', to: '2026-12-01' }), []);
  assert.deepEqual(results({ scope: 'publisher', max: '0' }), ['c']);
});

test('sorting separates spend types and uses publication dates only for the publication order', () => {
  assert.deepEqual(results({ sort: 'ad-asc' }), ['b', 'a', 'c']);
  assert.deepEqual(results({ sort: 'publisher-desc' }), ['a', 'c', 'b']);
  assert.deepEqual(results({ sort: 'campaign-desc' }), ['b', 'a', 'c']);
  assert.deepEqual(results({ sort: 'date-desc' }), ['c', 'a', 'b']);
  assert.deepEqual(results({ sort: 'published-desc' }), ['b', 'a', 'c']);
});

test('invalid ranges are distinguished from valid decimal amounts', () => {
  assert.equal(invalidAdRange({ from: '2026-11-01', to: '2026-10-01' }), 'date');
  assert.equal(invalidAdRange({ min: '1,50', max: '1.49' }), 'spend');
  assert.equal(invalidAdRange({ min: '1e2' }), 'spend');
  assert.equal(invalidAdRange({ min: '1,50', max: '2' }), '');
});
