import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { campaignFundingMix, partyFundingRows } from '../campaign-finance-data.js';

const port = process.env.DISCLOSURES_TEST_PORT || '4271';
const url = process.env.BROWSER_TEST_URL || 'http://127.0.0.1:' + port;
const server = process.env.BROWSER_TEST_URL ? null : spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: port }, windowsHide: true, stdio: 'inherit'
});
let browser;
try {
  for (let attempt = 0; attempt < 120; attempt++) {
    try { if ((await fetch(url)).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  const load = async path => (await fetch(url + '/data/' + path + '.json')).json();
  const [finance, interests, log] = await Promise.all([
    load('campaign-finance'), load('finance/mp-interests'), load('diffs/changelog_latest')
  ]);
  const committee = interests.committees.find(c => c.members.some(seat => seat.overlapCount)) || interests.committees[0];
  assert.ok(committee);
  for (const candidate of finance.candidates) {
    if (candidate.funding == null || !candidate.fundingSources) continue;
    const total = campaignFundingMix(candidate).reduce((sum, item) => sum + (item.amount ?? 0), 0);
    assert.ok(Math.abs(total - candidate.funding) <= 1, 'Check funding categories for ' + candidate.key);
  }
  const donor = finance.contributions?.find(row => row.lobbying?.contactCount &&
    finance.candidates.some(candidate => candidate.key === row.candidateKey && candidate.mpId));
  browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}) });
  for (const [view, width] of [['full', 1440], ['simple', 390]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const find = selector => page.locator(selector);
    const visit = async route => {
      await page.goto(url + '/?view=' + view + '#/' + route);
      await find('main[data-route="#/' + route + '"][aria-busy="false"] h1').waitFor();
    };
    const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), page.url());
    const audit = async () => {
      await fits();
      await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') });
      const findings = await page.evaluate(async () => {
        const result = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
        return result.violations.map(item => [item.id, item.nodes[0].target, item.nodes[0].failureSummary]);
      });
      assert.deepEqual(findings, [], page.url() + ' ' + JSON.stringify(findings));
    };
    await visit('influence');
    await find('.le-influence-link a[href="#/valiokunnat"]').click();
    const selector = find('[data-committee-selector]');
    await selector.selectOption(committee.id);
    assert.equal(await find('[data-committee-roster] tbody tr').count(), committee.members.length);
    await audit();
    const linked = committee.members.filter(seat => seat.overlapCount);
    const links = find('[data-committee-roster] .interests-badge');
    assert.equal(await links.count(), linked.length);
    if (linked.length) {
      await links.first().click();
      await find('.interests-profile a[href$="/sidonnaisuudet"]').waitFor();
      assert.ok(await find('#member-interests[open]').isVisible());
      const badge = find('.interests-profile .interests-badge[href$="committee=' + committee.id + '"]');
      await badge.first().waitFor();
      await fits();
      await badge.first().click();
      await selector.waitFor();
      assert.equal(await selector.inputValue(), committee.id);
    }
    if (donor) {
      const member = finance.candidates.find(row => row.key === donor.candidateKey);
      await visit('members/' + member.mpId);
      await find('[data-member-jump="member-finance"]').click();
      await find('.finance-mix-bar').waitFor();
      assert.equal(await find('.finance-mix dd').count(), 4);
      const table = find('.finance-donor-table');
      await table.locator('summary').first().click();
      await table.locator('a[href*="avoimuusrekisteri.fi"]').first().waitFor();
      await table.locator('a[href*="/funding/organisations?org="]').first().waitFor();
      await fits();
      await table.locator('.finance-overlap-badge').first().click();
      await page.waitForURL(/#\/organisaatio\/\d{7}-\d/u);
      await find('main h1').waitFor();
      await fits();
    }
    await visit('rahoitus');
    assert.ok((await page.title()).startsWith(await find('main h1').innerText()));
    await audit();
    await find('#finance-funding-year').selectOption('2026');
    await find('#finance-funding-donor').selectOption('organization');
    await find('#finance-funding-kind').selectOption('loans');
    const rows = find('[data-party-leaderboard] ' + (view === 'simple' ? '.finance-record' : 'tbody tr'));
    assert.equal(await rows.count(), partyFundingRows(finance, { year: 2026, donorType: 'organization', funding: 'loans' }).length);
    await fits();
    await find('#finance-funding-year').selectOption('2025');
    assert.equal(await rows.count(), partyFundingRows(finance, { year: 2025, donorType: 'organization', funding: 'loans' }).length);
    await find('.finance-page a[href="#/muutosloki"]').click();
    await find('[data-watch-query]').waitFor();
    await audit();
    await find('[data-watch-query]').fill('No such entity 5872313');
    assert.equal(await find('[data-watch-feed] li').count(), 0);
    if (log.events.length) {
      const sample = log.events[0];
      await find('[data-watch-source]').selectOption(sample.source);
      await find('[data-watch-type]').selectOption(sample.event_type);
      await find('[data-watch-query]').fill(sample.entity_name);
      await find('[data-watch-feed] li').first().waitFor();
      await fits();
    }
    // Exercise monthly navigation and a field comparison even on a fresh
    // deployment whose real data may not yet have any changes.
    const receipt = finance.receipts.find(row => row.year === 2025 && row.id);
    if (receipt) {
      const event = {
        event_type: 'MODIFIED', source: 'puoluerahoitus', dataset: 'receipts',
        entity_id: receipt.id, entity_name: receipt.recipient, reference: '2025',
        summary: 'Test', detected_at: '2026-01-03T00:00:00Z',
        changes: [{ field: 'receipts', before: 12, after: 14 }]
      };
      await page.route('**/data/diffs/changelog_latest.json', route => route.fulfill({ json: {
        ...log, months: [{ month: '2026-02' }, { month: '2026-01' }], events: []
      } }));
      await page.route('**/data/diffs/changelog_2026-01.json', route =>
        route.fulfill({ json: { month: '2026-01', events: [event] } }));
      await page.reload();
      await find('[data-watch-month]').selectOption('2026-01');
      assert.match(await find('.watch-diff del').innerText(), /12/);
      assert.match(await find('.watch-diff ins').innerText(), /14/);
      await find('[data-watch-feed] h2 a').click();
      assert.equal(await find('#finance-receipt-year').inputValue(), '2025');
      assert.equal(await find('#finance-receipt-search').inputValue(), receipt.id);
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Disclosures passed in ' + view + ' view at ' + width + 'px' + (donor ? '' : ' (no linked campaign donors available)'));
  }
} finally {
  await browser?.close();
  server?.kill();
}
