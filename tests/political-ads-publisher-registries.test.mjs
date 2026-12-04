import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hillaAdapter } from '../scripts/political-ads-hilla.mjs';
import { sanomaAdapter } from '../scripts/political-ads-sanoma.mjs';

const hillaNotice = {
  number: '238', status: 'published', publishedAt: '2026-05-12',
  advertiser: { name: 'RENEW EUROPE GROUP, MEP Elsi Katainen', email: 'not-for-snapshot@example.invalid' },
  payer: { name: 'Renew Europe Group' },
  campaign: {
    name: 'Meppilehti 2026 - MEP Elsi Katainen', purpose: 'EU-lainsäädäntöön vaikuttaminen', related: 'EU-lainsäädäntö',
    startDate: '2026-05-29', endDate: '2026-05-29', mediaChannels: 'Seuraavissa sanomalehdissä: Kainuun Sanomat ja Savon Sanomat'
  },
  financing: { totalAmount: '52 119,53 €', campaignAmount: '55 119,53 €', fundingType: 'Public', origin: 'EU' },
  submitter: { email: 'private-submitter@example.invalid' }
};

test('Hilla paginates anonymous published notices and keeps ad-wide spend separate', async () => {
  const rows = await hillaAdapter.fetchNotices(async (value, { format }) => {
    const url = new URL(value);
    assert.equal(format, 'json');
    assert.equal(url.pathname, '/api/ilmoitukset');
    assert.equal(url.searchParams.get('status'), 'published');
    const offset = Number(url.searchParams.get('offset'));
    assert(offset < 2);
    return { data: [{ ...hillaNotice, number: `${238 + offset}` }], pagination: { offset, returned: 1, total: 2 } };
  });
  assert.equal(rows.length, 2);
  assert.doesNotMatch(JSON.stringify(rows), /example\.invalid/u);
  const notice = hillaAdapter.parseNotice(rows[0]);
  assert.equal(notice.noticeUrl, 'https://avoimuusilmoitus.hillagroup.fi/POL_238');
  assert.equal(notice.payerName, 'Renew Europe Group');
  assert.equal(notice.startDate, '2026-05-29');
  assert.equal(notice.adSpendCents, 5211953);
  assert.equal(notice.totalCampaignSpendCents, 5511953);
  assert.equal(notice.publisherSpendCents, null);
  assert.deepEqual(notice.channels, ['print']);
});

function sanomaSummary(index) {
  return {
    Id: `3ab33535-87f9-443a-0dbf-${String(index).padStart(12, '0')}`,
    AdNameOrIdentifier: 'Kaukajärven kaavoitus', PublishedDate: '2026-12-03', TargetMedias: 'Aamulehti',
    IsMediaPrint: true, Advertisers: [{ Name: 'Keskustan Tampereen kunnallisjärjestö ry' }], Payers: []
  };
}

function sanomaDetail(summary) {
  return {
    ...summary, Purpose: 'Yleisökeskustelu', StartDate: '2026-12-07', EndDate: '2026-12-07',
    TotalAmount: 550.2, CampaignTotalAmount: null, FundingType: 'Yksityinen rahoittaja', FundingOrigin: 'EU:n sisäpuolelta',
    Advertisers: [{ ...summary.Advertisers[0], AdvertiserType: 'Party', BusinessId: '1104850-9', EmailPublic: 'not-for-snapshot@example.invalid' }]
  };
}

test('Sanoma keeps all listing summaries, limits detail reads and rotates the next batch', async () => {
  const documents = Array.from({ length: 14 }, (_, index) => sanomaSummary(index));
  const queried = [];
  const readPage = async (value, { format }) => {
    assert.equal(format, 'json');
    const url = new URL(value);
    if (url.pathname === '/api/AdRegistrations/public') {
      const page = Number(url.searchParams.get('page'));
      assert(page <= 2);
      return { items: documents.slice((page - 1) * 7, page * 7), page, pageSize: 7, total: documents.length };
    }
    const index = documents.findIndex(document => url.pathname.endsWith(`/${document.Id}`));
    assert(index >= 0);
    queried.push(index);
    if (index === 6) throw new Error('Temporary detail outage');
    return sanomaDetail(documents[index]);
  };
  const first = await sanomaAdapter.fetchNotices(readPage);
  assert.deepEqual(queried, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(first.length, documents.length);
  assert.doesNotMatch(JSON.stringify(first), /example\.invalid/u);
  const detail = sanomaAdapter.parseNotice(first[0]);
  assert.equal(detail.noticeUrl, `https://avoimuusrekisteri.sanoma.fi/published?id=${documents[0].Id}`);
  assert.equal(detail.adSpendCents, 55020);
  assert.equal(detail.publisherSpendCents, null);
  assert.equal(detail.reportedSponsorType, 'party');
  assert.equal(detail.businessId, '1104850-9');
  assert.equal(detail.detailLevel, 'full');

  const summary = sanomaAdapter.parseNotice(first[6]);
  assert.equal(summary.detailLevel, 'summary');
  assert.equal(summary.publishedDate, '2026-12-03');
  assert.equal(summary.startDate, null);
  assert.equal(summary.adSpendCents, null);

  queried.length = 0;
  const refreshed = await sanomaAdapter.fetchNotices(readPage, {
    previous: { records: first.map(row => ({ notice: sanomaAdapter.parseNotice(row) })) }
  });
  assert.deepEqual(queried.slice(0, 9), [0, 1, 2, 3, 4, 10, 11, 12, 13]);
  assert.equal(sanomaAdapter.parseNotice(refreshed[8]).detailLevel, 'full');
  assert.equal(sanomaAdapter.parseNotice(refreshed[13]).detailLevel, 'full');
});
