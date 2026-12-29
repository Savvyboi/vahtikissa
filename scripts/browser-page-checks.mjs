import { selectSetting } from './browser-settings.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function checkHomeCalendar(browser, url) {
  const page = await browser.newPage({ serviceWorkers: 'block', timezoneId: 'America/New_York' });
  try {
    // Helsinki has crossed midnight. A later sitting must not replace today.
    const updatedAt = '2026-12-21T22:30:00Z';
    await page.clock.setFixedTime(new Date(updatedAt));
    const calendar = {
      updatedAt, from: '2026-12-01', until: '2027-02-01',
      events: ['2026-12-29', '2027-01-12', '2027-01-12'].map((date, index) =>
        ({ id: String(index), date, kind: 'plenary', title: { fi: 'Täysistunto' } }))
    };
    await page.route('**/data/parliament/overview.json', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...await response.json(), calendar } });
    });
    await page.route('**/data/home-calendar.json', route => route.fulfill({ json: calendar }));
    await page.goto(url + '/?view=full#/overview');
    const grid = page.getByRole('grid');
    await grid.waitFor();
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1);
    assert.equal(await grid.getByRole('columnheader').count(), 7);
    for (const name of ['maanantai', 'tiistai', 'keskiviikko', 'torstai', 'perjantai', 'lauantai', 'sunnuntai']) {
      assert.equal(await grid.getByRole('columnheader', { name, exact: true }).count(), 1);
    }
    assert.equal(await grid.getByRole('row').first().textContent(), 'ma ti ke to pe la su');
    const today = grid.getByRole('button', { name: /22\. joulukuuta 2026, 0 tapahtumaa/ });
    assert.equal(await today.getAttribute('aria-current'), 'date');
    assert.equal(await today.getAttribute('tabindex'), '0');
    assert.match(await page.locator('#home-calendar-selected').innerText(), /^Tänään/);
    const next = page.locator('[data-calendar-action="event"]');
    assert.equal(await next.innerText(), 'Seuraava tapahtuma → 29.12.');
    await today.press('ArrowDown');
    assert.equal(await next.innerText(), 'Seuraava tapahtuma → 12.1.2027');
    assert.equal(await page.getByRole('link', { name: /Eduskunnan virallinen kalenteri/ }).count(), 1);
    await next.click();
    assert.equal(await grid.locator('button:focus').getAttribute('data-calendar-day'), '2027-01-12');
    assert.equal(await page.locator('.home-calendar-event').count(), 2);
    assert.equal(await page.locator('.home-calendar a[href*="?week=2027-02"]').count(), 1);
  } finally { await page.close(); }
}

export async function checkPageRegressions(browser, url) {
  await checkHomeCalendar(browser, url);
  const data = JSON.parse(await readFile(new URL('../data/parliament.json', import.meta.url), 'utf8'));
  const member = data.members.find(item => item.lastName === 'Orpo');
  const vote = data.votes.find(item => item.document);
  assert.ok(member && vote, 'Search checks use real local MP and vote records');
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const ready = () => page.locator('main[aria-busy="false"] h1').waitFor();
  try {
    await page.route('**/data/speech-search.json', route => route.abort());
    await page.goto(url + '/?view=full#/overview');
    await ready();
    await selectSetting(page,'.language-select','en');
    await ready();
    await page.locator('.search-button').click();
    const input = page.locator('#global-search');
    await input.fill(member.lastName);
    await page.waitForFunction(() => document.querySelector('#search-status').textContent.includes('Speech search is unavailable'));
    assert.ok(await page.locator(`.search-results a[href="#/members/${member.id}"]`).isVisible(), 'MP results survive a failed speech index');
    await input.fill(vote.document);
    await page.waitForFunction(() => document.querySelector('#search-status').textContent.includes('Speech search is unavailable'));
    assert.ok(await page.locator(`.search-results a[href="#/votes/${encodeURIComponent(vote.id)}"]`).isVisible(), 'Vote results survive a failed speech index');
    await page.unroute('**/data/speech-search.json');
    await input.fill('ilmasto');
    await page.locator('.search-results a[href^="#/speeches/"]').first().waitFor();
    assert.doesNotMatch(await page.locator('#search-status').innerText(), /unavailable|Loading/, 'A later search retries the speech index successfully');
    await input.fill('');
    assert.equal(await page.locator('.search-results').innerText(), '', 'Clearing the query removes stale links immediately');
    assert.match(await page.locator('#search-status').innerText(), /Hae edustajia|Search MPs|Sök ledamöter/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.search-button').evaluate(element => element === document.activeElement), true);

    for (const language of ['fi', 'sv', 'en']) {
      await selectSetting(page,'.language-select',language);
      await ready();
      const cat = page.locator('footer .cat-character');
      assert.equal(await cat.count(), 1, 'The basket cat belongs to the shared footer');
      assert.equal(await page.locator('main .cat-character').count(), 0, 'The hero contains only its vote statistic');
      const link = page.locator('.footer-cat');
      assert.equal(await link.getAttribute('href'), 'assets/cat-character.svg');
      assert.match(await cat.getAttribute('alt'), language === 'en' ? /cat in a basket/ : language === 'sv' ? /katten/ : /kissa/);
    }
    await page.goto(url + '/?view=full#/speeches');
    await ready();
    assert.equal(await page.locator('[data-speech-match] option[value="phrase"]').textContent(), 'Exact phrase');
    assert.equal(await page.locator('.research-controls').getAttribute('aria-label'), 'Speech research tools');
    await page.goto(url + '/?view=full#/influence');
    await ready();
    await page.locator('[data-influence-filter="mp"]').waitFor({ state: 'attached' });
    assert.equal(await page.locator('label:has([data-influence-filter="mp"]) > span').textContent(), 'MP');
    await page.goto(url + '/?view=full#/legislation');
    await ready();
    assert.equal(await page.locator('[data-legislation-type] option[value="HE"]').textContent(), 'Government proposal (HE)');
    assert.equal(await page.locator('[data-legislation-status] option[value="__ongoing__"]').textContent(), 'In progress');
    assert.equal(await page.locator('[data-legislation-topic] option[value="economy"]').textContent(), 'Money and taxes');
    assert.match(await page.locator('[data-legislation-count]').textContent(), /legislative matters$/);
    await page.locator('[data-legislation-list] a.row-link').first().click();
    await page.locator('.legislation-detail').waitFor();
    assert.equal(await page.locator('.legislation-timeline').getAttribute('aria-label'), 'Typical stages of a bill');
    for (const view of ['full', 'simple']) {
      await page.goto(url + '/?view=' + view + '#/overview');
      await ready();
      for (const width of [320, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.locator('.footer-cat').scrollIntoViewIfNeeded();
        await page.locator('.footer-cat img').evaluate(image => image.decode());
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${view} / ${width}px footer fits the page`);
        assert.ok(await page.locator('footer .brand-name').isVisible(), 'The footer brand stays visible on small screens');
        const box = await page.locator('.footer-cat').boundingBox();
        assert.ok(box.width > 0 && box.x >= 0 && box.x + box.width <= width + 1, `${view} / ${width}px cat remains visible`);
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }

  // Delayed speech responses retain keyboard focus and cannot overwrite a cleared query.
  const delayedContext = await browser.newContext();
  const delayedPage = await delayedContext.newPage();
  let release, gate;
  const hold = () => { gate = new Promise(resolve => { release = resolve; }); };
  const settle = () => delayedPage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  hold();
  try {
    await delayedPage.route('**/data/speech-search.json', async route => { await gate; await route.abort(); });
    await delayedPage.goto(url + '/?view=full#/overview');
    await delayedPage.locator('main[aria-busy="false"] h1').waitFor();
    await delayedPage.locator('.search-button').click();
    const input = delayedPage.locator('#global-search');
    const waiting = delayedPage.waitForRequest(request => request.url().includes('/data/speech-search.json'));
    await input.fill(member.lastName);
    await waiting;
    const match = delayedPage.locator(`.search-results a[href="#/members/${member.id}"]`);
    assert.ok(await match.isVisible(), 'Local results appear while speech loading is stalled');
    await match.focus();
    const firstFailure = delayedPage.waitForEvent('requestfailed', request => request.url().includes('/data/speech-search.json'));
    release();
    await firstFailure;
    await settle();
    assert.equal(await match.evaluate(element => element === document.activeElement), true, 'An async result update preserves the focused search link');
    hold();
    const secondRequest = delayedPage.waitForRequest(request => request.url().includes('/data/speech-search.json'));
    await input.fill(vote.document);
    await secondRequest;
    await input.fill('');
    const secondFailure = delayedPage.waitForEvent('requestfailed', request => request.url().includes('/data/speech-search.json'));
    release();
    await secondFailure;
    await settle();
    assert.match(await delayedPage.locator('#search-status').innerText(), /Hae edustajia|Search MPs|Sök ledamöter/, 'Stale failures cannot overwrite a cleared query');
    assert.equal(await delayedPage.locator('.search-results').innerText(), '');
  } finally {
    release();
    await delayedContext.close();
  }
  console.log('Search recovery, immediate local matches, stale-request handling and the shared responsive footer passed.');
}

export async function checkProgrammeAndFinanceRecovery(browser, url) {
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('vahtikissa-lang', 'en'));
  const page = await context.newPage();
  const ready = () => page.locator('main[aria-busy="false"] h1').waitFor();
  try {
    const snapshot = JSON.parse(await readFile(new URL('../data/programmes.json', import.meta.url), 'utf8'));
    const code = snapshot.parties[0].code;
    for (const view of ['full', 'simple']) {
      const prefix = `${url}/?view=${view}#/programmes`;
      const select = page.locator(view === 'full' ? '[data-programme-party]' : '[data-easy-filter="party"]');
      const cards = page.locator(view === 'full' ? '.programme-card' : '.easy-card');
      await page.goto(`${prefix}?party=unknown-group`);
      await ready();
      assert.equal(await select.inputValue(), 'all');
      assert.equal(await cards.count(), snapshot.parties.length);
      await page.goto(`${prefix}?party=${code}`);
      await page.waitForFunction(code => document.querySelector('[data-programme-party], [data-easy-filter="party"]')?.value === code, code);
      assert.equal(await cards.count(), 1);
    }

    await page.clock.setFixedTime(new Date('2026-11-25T12:00:00Z'));
    let fail = true;
    await page.route('**/data/campaign-finance.json', route => fail ? route.abort() : route.fulfill({ json: {
      generatedAt: '2026-11-25T12:00:00Z',
      sources: { candidates: { updatedAt: '2026-11-01T12:00:00Z', state: 'retained' } },
      candidates: [{ key: '123456', name: 'Example Candidate', first: 'Example', last: 'Candidate',
        party: 'KOK', district: 'Example district', expenses: 1000, funding: 1000, votes: 10, resultId: '123456',
        expensesByType: {}, fundingSources: { own: 1000 }, source: 'https://www.vaalirahoitusvalvonta.fi/' }],
      contributions: []
    } }));
    await page.goto(`${url}/?view=simple#/elections/funding/2027`);
    await ready();
    const host = page.locator('[data-finance-content]');
    assert.match(await host.getByRole('alert').innerText(), /could not be loaded/);
    assert.equal(await host.locator('[data-finance-count]').count(), 0);

    await page.goto(`${url}/?view=simple#/elections/funding`);
    await ready();
    assert.match(await host.getByRole('alert').innerText(), /could not be loaded/);
    fail = false;
    await host.getByRole('button', { name: 'Try again' }).click();
    await host.getByRole('heading', { name: 'Example Candidate' }).waitFor();
    assert.equal(await host.getByRole('alert').count(), 0);
    assert.match(await host.innerText(), /Data retrieved 1 Nov 2026 · Showing the last available data/);
    assert.equal(await page.locator('.finance-page h1').evaluate(element => element === document.activeElement), true);
  } finally {
    await context.close();
  }
  console.log('Programme link recovery and campaign finance load errors, retry, and source dates passed.');
}
