import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { classifyAdFunding } from '../scripts/political-ads-actors.mjs';
import { euRepositoryAdapter } from '../scripts/political-ads-eu.mjs';
import { dateRangeFinnish } from '../scripts/political-ads-normalize.mjs';
import { adapters } from '../scripts/political-ads-sources.mjs';
import { importPoliticalAds, politicalAdsBody, stagedPoliticalAds, publishPoliticalAds, syncPoliticalAds, updateSource } from '../scripts/sync-political-ads.mjs';

const html = await readFile(new URL('./fixtures/alma-political-ads.html', import.meta.url), 'utf8');
const alma = adapters.find(adapter => adapter.source.slug === 'alma');
const firstCheck = '2026-12-03T15:00:00.000Z';
const laterCheck = '2026-12-04T15:00:00.000Z';
const parse = body => alma.fetchNotices(async () => body);

test('funding classification uses a named payer and leaves unverified identities unclassified', () => {
  const sponsorName = 'Kansallinen Kokoomus R.P.';
  const verified = classifyAdFunding({ sponsorName });
  assert.equal(verified.role, 'sponsor');
  assert.equal(verified.type, 'party');
  assert.equal(verified.evidenceUrl, 'https://vaalit.fi/rekisteroidyt-puolueet');
  const separatelyPaid = classifyAdFunding({ sponsorName, payerName: '  Insinööriliitto  IL ry  ' });
  assert.equal(separatelyPaid.role, 'payer');
  assert.equal(separatelyPaid.type, 'union');
  assert.deepEqual(classifyAdFunding({ sponsorName, payerName: 'Kokoomuksen tukijat' }), {
    role: 'payer', type: 'unclassified', evidenceUrl: null
  });
  assert.equal(classifyAdFunding({ sponsorName: 'TEKin Vasemmisto' }).type, 'unclassified');
  assert.equal(classifyAdFunding({ sponsorName: 'Kokoomuksen eduskuntaryhmä' }).type, 'parliamentary-group');
  assert.equal(classifyAdFunding({ sponsorName: 'Perussuomalaiset rp' }).type, 'party');
  assert.equal(classifyAdFunding({ sponsorName: 'Example candidate', reportedSponsorType: 'politician' }).type, 'politician');
  assert.equal(classifyAdFunding({ sponsorName: 'Example candidate', reportedSponsorType: 'politician', payerName: 'Unknown payer' }).type, 'unclassified');
  assert.deepEqual(classifyAdFunding({ sponsorName, sponsorDisclosed: false }), {
    role: 'advertiser', type: 'unclassified', evidenceUrl: null
  });
});

test('Alma maps published roles and both amounts, with stable IDs for rows sharing a registry URL', async () => {
  const notices = (await parse(html)).map(alma.parseNotice);
  const [tech, kokoomus, ...union] = notices;
  assert.deepEqual(tech.mediaBrands, ['Tekniikka & Talous']);
  assert.equal(tech.sponsorName, 'TEKin Vasemmisto');
  assert.equal(tech.advertiserName, 'Tekniikan Akateemiset');
  assert.equal(tech.payerName, null);
  assert.equal(tech.businessId, null);
  assert.deepEqual(tech.channels, []);
  assert.equal(kokoomus.totalCampaignSpendCents, null);
  assert.equal(kokoomus.publisherSpendCents, 397085);
  assert.equal(kokoomus.fundingType, 'mixed');
  assert.equal(kokoomus.fundingOrigin, 'EU');
  assert.deepEqual(union.map(notice => notice.totalCampaignSpendCents), [1800000, 1800000, 1800000]);
  assert.deepEqual(union.map(notice => notice.publisherSpendCents), [100000, 346035, 100000]);
  assert.equal(new Set(notices.map(notice => notice.id)).size, 5);
  assert.deepEqual(new Set(notices.map(notice => notice.noticeUrl)), new Set([alma.source.url]));
});

test('refresh identifies spend edits, preserves first-seen time and rejects conflicting duplicate keys', async () => {
  const original = await parse(html);
  const first = updateSource(alma, null, original, firstCheck);
  const rows = await parse(html.replace('3460,35', '3&nbsp;500,20 €'));
  const next = updateSource(alma, first, [...rows, rows[3]], laterCheck);
  assert.deepEqual(next.changes, [{ id: first.records[3].notice.id, fields: ['publisherSpendCents'] }]);
  assert.equal(next.records.length, 5);
  assert.equal(next.records[3].firstSeenAt, firstCheck);
  assert.equal(next.records[3].lastSeenAt, laterCheck);
  assert.equal(next.records[3].notice.publisherSpendCents, 350020);
  assert.throws(() => updateSource(alma, first, [...rows, original[3]], laterCheck), /Ambiguous publisher record/u);
});

test('snapshot preserves previous verified rows on a broken refresh and strips raw source state', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'vahtikissa-political-ads-'));
  try {
    await mkdir(join(directory, 'data'));
    const empty = JSON.parse(await politicalAdsBody(directory));
    assert.equal(empty.sources.find(source => source.slug === 'alma').status, 'not-configured');
    assert.deepEqual(empty.notices, []);
    const clean = await syncPoliticalAds({ directory, selectedAdapters: [alma], readPage: async () => html, now: () => new Date(firstCheck) });
    assert.equal(clean[0].count, 5);
    const failure = await syncPoliticalAds({ directory, selectedAdapters: [alma], readPage: async () => '<h1>Upstream error</h1>', now: () => new Date(laterCheck) });
    assert.match(failure[0].error, /notice table/u);
    const snapshot = JSON.parse(await politicalAdsBody(directory));
    assert.equal(snapshot.updatedAt, firstCheck);
    assert.deepEqual(snapshot.sources.find(source => source.slug === 'alma'), { ...alma.source, status: 'error', checkedAt: laterCheck, noticeCount: 5 });
    assert.equal(snapshot.notices.length, 5);
    assert.deepEqual(snapshot.notices.map(notice => notice.fundingActor.type), ['unclassified', 'party', 'union', 'union', 'union']);
    assert.equal(JSON.stringify(snapshot).includes('<tr>'), false);
    assert.equal(Object.hasOwn(snapshot.notices[0], 'contentHash'), false);
  } finally {
    // The test owns this one file and its temporary directory.
    await rm(join(directory, 'data', 'political-ads-source.json'), { force: true });
    await rmdir(join(directory, 'data'));
    await rmdir(directory);
  }
});

test('EU public search retains Finnish notices and separates ad costs from campaign costs', async () => {
  const finnish = '312247-202611-000001';
  const foreign = '312247-202611-000002';
  const details = {
    [finnish]: { identifier: finnish, title: 'Example notice', originalLanguage: 'SV', vote: { countryCode: 'FI', name: 'Riksdagsvalet' },
      sponsor: { transparencyNoticeEntity: { businessName: 'Example sponsor', email: 'private@example.test' } },
      publicationDate: '2026-11-23T11:31:36.000Z', intendedStartPublicationDate: '2026-11-21T02:00:00.000Z',
      linkUrl: 'https://example.test/original', offlineAd: false, funding: {
        politicalAdvertisementFundingDetail: { amount: 125, currency: { code: 'EUR' } },
        campaignFundingDetail: { amount: 900, currency: { code: 'EUR' } }
      } },
    [foreign]: { identifier: foreign, vote: { countryCode: 'ES' }, originalLanguage: 'SV' }
  };
  const rows = await euRepositoryAdapter.fetchNotices(async (url, options) => {
    if (url === euRepositoryAdapter.source.url) return '<html></html>';
    assert.equal(options.format, 'json');
    assert.equal(options.session.page, euRepositoryAdapter.source.url);
    if (url.endsWith('/search')) {
      assert.equal(options.jsonBody.pagination.page, 0);
      return { content: [{ identifier: finnish }, { identifier: foreign }], last: true };
    }
    return details[url.split('/').at(-2)];
  });
  assert.equal(rows.length, 1);
  const notice = euRepositoryAdapter.parseNotice(rows[0]);
  assert.deepEqual([notice.publisherSpendCents, notice.adSpendCents, notice.totalCampaignSpendCents], [null, 12500, 90000]);
  assert.equal(notice.publishedDate, '2026-11-23');
  assert.equal(notice.startDate, '2026-11-21');
  assert.equal(notice.creativeUrl, 'https://example.test/original');
  assert(!JSON.stringify(notice).includes('@'));
});

test('a zero-notice EU snapshot can be published, staged and refreshed again', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'vahtikissa-eu-ads-'));
  try {
    await mkdir(join(directory, 'data'));
    const options = { directory, selectedAdapters: [euRepositoryAdapter], now: () => new Date(firstCheck),
      readPage: async (url, options) => options.format === 'json' ? { content: [], last: true } : '' };
    const first = await publishPoliticalAds({ ...options, readPublished: async () => null });
    assert.equal(first.snapshot.updatedAt, null);
    assert.equal(first.snapshot.sources[0].status, 'ok');
    assert.deepEqual(first.snapshot.notices, []);
    const previous = JSON.parse(await stagedPoliticalAds(directory, true));
    const second = await publishPoliticalAds({ ...options, readPublished: async () => previous,
      readPage: async () => { throw new Error('offline'); } });
    assert.equal(second.snapshot.sources[0].status, 'error');
    assert.deepEqual(JSON.parse(await stagedPoliticalAds(directory, true)), second.snapshot);
  } finally {
    await rm(join(directory, 'data', 'political-ads.json'), { force: true });
    await rmdir(join(directory, 'data'));
    await rmdir(directory);
  }
});

test('scheduled builds publish new rows, retain a temporarily unavailable source and omit raw data', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'vahtikissa-published-ads-'));
  const publishedFile = join(directory, 'data', 'political-ads.json');
  const mtv = {
    source: { slug: 'mtv' },
    fetchNotices: async () => [{ privateContact: 'hidden@example.test' }],
    parseNotice: raw => ({ ...raw, id: 'mtv-example', publisherSlug: 'mtv', sponsorName: 'Example',
      noticeUrl: 'https://example.test/notice', channels: ['tv'], mediaBrands: [] })
  };
  try {
    await mkdir(join(directory, 'data'));
    const first = await publishPoliticalAds({ directory, selectedAdapters: [alma], readPublished: async () => null,
      readPage: async () => html, now: () => new Date(firstCheck) });
    const emptyAlma = { ...alma, fetchNotices: async () => [] };
    const second = await publishPoliticalAds({ directory, selectedAdapters: [emptyAlma, mtv], readPublished: async () => first.snapshot,
      now: () => new Date(laterCheck) });
    assert.match(second.results[0].error, /returned no notices/u);
    assert.equal(second.snapshot.notices.length, 6);
    assert.equal(second.snapshot.updatedAt, laterCheck);
    const published = await readFile(publishedFile, 'utf8');
    assert.equal(await stagedPoliticalAds(directory, true), published);
    assert.deepEqual(JSON.parse(published), second.snapshot);
    assert.doesNotMatch(published, /privateContact|hidden@example/u);
    await assert.rejects(readFile(join(directory, 'data', 'political-ads-source.json')), { code: 'ENOENT' });
    await assert.rejects(publishPoliticalAds({ directory, selectedAdapters: [], readPublished: async () => null }), /Invalid published/u);
    assert.equal(await readFile(publishedFile, 'utf8'), published);
    await writeFile(publishedFile, await politicalAdsBody(directory));
    await assert.rejects(stagedPoliticalAds(directory, true), /Invalid published political ads snapshot/u);
  } finally {
    await rm(publishedFile, { force: true });
    await rmdir(join(directory, 'data'));
    await rmdir(directory);
  }
});

test('local imports update reviewed notices and reject an invalid batch before writing', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'vahtikissa-political-ads-'));
  try {
    await mkdir(join(directory, 'data'));
    const notice = { publisherSlug: 'meks', noticeUrl: 'https://example.test/notice', payerName: 'Example payer', startDate: '2026-11-10', channels: ['print'] };
    await importPoliticalAds([notice], { directory, now: new Date(firstCheck) });
    const update = { ...notice, publisherSpendCents: 16000, totalCampaignSpendCents: 50000 };
    await importPoliticalAds([update], { directory, now: new Date(laterCheck) });
    const before = await politicalAdsBody(directory);
    const current = JSON.parse(before);
    assert.equal(current.notices.length, 1);
    assert.equal(current.notices[0].sponsorDisclosed, false);
    assert.equal(current.notices[0].publisherSpendCents, 16000);
    assert.equal(current.sources.find(source => source.slug === 'meks').status, 'manual');
    await assert.rejects(importPoliticalAds([update, { ...notice, noticeUrl: 'file:///notice' }], { directory }), /public notice URL/u);
    assert.equal(await politicalAdsBody(directory), before);
  } finally {
    await rm(join(directory, 'data', 'political-ads-source.json'), { force: true });
    await rmdir(join(directory, 'data'));
    await rmdir(directory);
  }
});

test('local notice dates retain both endpoints of a shortened Finnish range', () => {
  assert.deepEqual(dateRangeFinnish('7.-13.5.2026'), { startDate: '2026-05-07', endDate: '2026-05-13' });
  assert.deepEqual(dateRangeFinnish('28.10.–4.11.2026'), { startDate: '2026-10-28', endDate: '2026-11-04' });
});
