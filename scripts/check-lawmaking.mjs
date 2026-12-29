import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { checkIntegrations } from './check-integrations.mjs';
import { openFilterPanels } from './browser-filter-checks.mjs';

const port = process.env.LAWMAKING_TEST_PORT || '4272';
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
      // Start from the top so a preceding click cannot leave half a link beneath the sticky header.
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') });
      const findings = await page.evaluate(async () => {
        const result = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
        return result.violations.map(item => [item.id, item.nodes[0].target, item.nodes[0].failureSummary]);
      });
      assert.deepEqual(findings, [], page.url() + ' ' + JSON.stringify(findings));
    };
    const choose = (key, value) => find('[data-law="' + key + '"]').selectOption(value);
    const open = async route => {
      await find('.law-menu a[href="#/' + route + '"]').click();
      await find('main[data-route="#/' + route + '"][aria-busy="false"] [data-law-results]').waitFor();
      assert.ok((await page.title()).startsWith(await find('main h1').innerText()));
    };
    const matter = id => visit('legislation/' + encodeURIComponent(id));
    const pdf = '.law-card a[href^="https://api.eduskunta.fi/"][href$="/pdf"]';
    await visit('legislation');
    await openFilterPanels(page);
    const search = find(view==='simple'?'[data-easy-filter="query"]':'[data-legislation-filter]');
    await search.fill('HE 20/2023');
    await find('a.pill[href$="32022L2464"]').first().waitFor();
    await fits();
    await search.fill('');
    await open('perustuslaki');
    await choose('severity','CONSTITUTIONAL_CONFLICT');
    assert.equal(await find('.law-CONSTITUTIONAL_CONFLICT').count(), 20);
    await find('.law-more').click();
    assert.equal(await find('.law-card').count(), 40);
    await find('.law-card summary').first().click();
    await find('.law-card blockquote').first().waitFor();
    await find(pdf).first().waitFor();
    await audit();
    await open('eu-asiat');
    await choose('type','grand');
    await find('.law-card summary').first().click();
    await find(pdf).first().waitFor();
    await audit();
    await choose('type','HE');
    await find('[data-law=query]').fill('HE 2/2023 vp');
    await find('.law-card a[href^="https://eur-lex.europa.eu/"]').first().waitFor();
    await open('valiokunnat/asiantuntijat');
    await choose('committee','TaV');
    await find(pdf).first().waitFor();
    assert.match(await find('.law-stats').innerText(), /TaV/);
    const labels = await find('.law-card .law-pill').count();
    await choose('register','id');
    assert.equal(await find('.law-card').count(), labels);
    await choose('register','name');
    const matches = await find('.law-card').count();
    assert.ok(matches > 0);
    assert.equal(await find('.law-card a[href^="#/organisaatio/"]').count(), matches);
    assert.equal(await find('.law-card .law-pill').count(), 0);
    await audit();
    await open('kansalaisaloitteet');
    await choose('layout','table');
    await choose('sort','count');
    const counts = await find('.law-comparison tbody td:nth-child(2)').allTextContents();
    const support = counts.map(s => Number(s.replace(/\s/gu,'')));
    assert.ok(support.length > 20);
    assert.deepEqual(support, [...support].sort((a,b)=>b-a));
    await find('.law-comparison a[href^="https://yle.fi/"]').first().waitFor();
    await audit();
    await choose('layout','support');
    assert.ok(await find('.law-support tbody tr').count() >= 3);
    assert.match(await find('.law-support tbody').textContent(),/KAA 3\/2025 vp · EI/);
    assert.match(await find('.law-support tbody').textContent(),/KAA 6\/2023 vp · JAA/);
    await audit();
    await choose('layout','cards');
    await find('[data-law=query]').fill('KAA 3/2025 vp');
    await find('.law-card summary').click();
    assert.match(await find('.law-card caption').innerText(), /EI$/);
    await audit();
    await matter('KAA 3/2025 vp');
    await find('.law-card summary').click();
    await find('.law-scroll tbody tr').first().waitFor();
    await fits();
    await matter('U 23/2023 vp');
    await find('.law-card summary').first().waitFor();
    await fits();
    await matter('HE 2/2023 vp');
    await find('.law-card a[href^="https://eur-lex.europa.eu/"]').first().waitFor();
    await matter('HE 36/2025 vp');
    await find('.law-card .law-NO_REMARKS').waitFor();
    await find('details.law-experts > summary').click();
    await find('.law-experts ' + pdf).first().waitFor();
    await find('.law-experts .law-rank meter').first().waitFor();
    await find('.law-experts [data-law=query]').fill('ei osumia 423636');
    assert.equal(await find('.law-experts .law-card').count(), 0);
    await find('.law-experts [data-law=query]').fill('');
    await fits();
    await checkIntegrations({page,find,visit,matter,audit,fits,view});
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Lawmaking passed in ' + view + ' view at ' + width + 'px');
  }
} finally {
  await browser?.close();
  server?.kill();
}
