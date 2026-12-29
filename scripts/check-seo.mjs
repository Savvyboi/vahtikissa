import { selectSetting } from './browser-settings.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { SITE_URL, siteMetadata } from '../seo.js';
import { openPrimaryNavigationFor } from './browser-navigation-checks.mjs';

const port = process.env.SEO_TEST_PORT || '4194';
const url = process.env.BROWSER_TEST_URL || `http://localhost:${port}`;
const server = process.env.BROWSER_TEST_URL ? null : spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: port }, stdio: 'ignore', windowsHide: true
});
let browser;

try {
  let started = false;
  for (let attempt = 0; attempt < 300 && (!server || server.exitCode === null); attempt++) {
    try { if ((await fetch(url)).ok) { started = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(started, 'The site server starts');
  browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}) });

  // Parse the served page with the browser's HTML parser, with no client rendering.
  const staticContext = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await staticContext.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.title(), siteMetadata().title);
    assert.equal(await page.locator('main.site-introduction, main .site-introduction').count(), 1);
    assert.ok(await page.locator('main h1').isVisible(), 'Crawlers and readers receive an actual homepage heading');
    assert.ok(await page.locator('main h2').count() >= 2, 'The initial page describes the service and its sources');
    assert.ok((await page.locator('main').innerText()).length > 400);
    assert.equal(await page.locator('h1').count(), 1, 'The non-JavaScript page has one primary heading');
    assert.equal(await page.locator('.site-introduction .loading').isVisible(), false, 'Loading UI is hidden when JavaScript is disabled');
    await mkdir(new URL('../.hermes-tmp.seo/', import.meta.url), { recursive: true });
    for (const [name, width, height] of [['mobile', 320, 740], ['desktop', 1440, 1000]]) {
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: fileURLToPath(new URL(`../.hermes-tmp.seo/homepage-no-javascript-${name}.png`, import.meta.url)), fullPage: true });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'Static homepage fits ' + name);
    }
    const structured = JSON.parse(await page.locator('#site-structured-data').textContent());
    assert.equal(structured['@context'], 'https://schema.org');
    const icons = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"]').evaluateAll(links => links.map(link => ({ url: link.href, type: link.type, rel: link.rel })));
    assert.ok(icons.some(icon => icon.type === 'image/svg+xml'), 'An SVG favicon is linked');
    assert.ok(icons.some(icon => icon.rel === 'apple-touch-icon'), 'An Apple touch icon is linked');
    assert.ok(icons.some(icon => /\.ico(?:\?|$)/.test(icon.url)), 'An ICO fallback is linked');
    for (const icon of icons) {
      const response = await page.request.get(icon.url);
      assert.equal(response.status(), 200, 'Favicon is served: ' + icon.url);
      assert.ok((await response.body()).length > 50);
      if (icon.type === 'image/svg+xml') assert.match(response.headers()['content-type'], /image\/svg\+xml/);
    }

    await page.setViewportSize({ width: 320, height: 740 });
    await page.getByRole('link', { name: 'kansanedustajia', exact: true }).click();
    await page.locator('main a[href^="/edustajat/"]').first().click();
    assert.ok(await page.getByRole('heading', { name: 'Toiminta seuranta-aineistossa' }).isVisible());
    assert.ok(await page.getByRole('link', { name: 'Eduskunnan kansanedustajatiedot' }).isVisible());
    await page.locator('.record-links').getByRole('link', { name: 'Lakiasiat' }).click();
    await page.locator('main a[href^="/esitykset/"]').first().click();
    assert.ok(await page.getByRole('heading', { name: 'Lähteet', exact: true }).isVisible());
    await page.locator('.record-links').getByRole('link', { name: 'Äänestykset' }).click();
    await page.locator('main a[href^="/aanestykset/"]').first().click();
    assert.ok(await page.getByRole('heading', { name: 'Mistä äänestettiin?' }).isVisible());
    assert.ok(await page.getByRole('heading', { name: 'Äänestystulos' }).isVisible());
    const rollCall = page.getByRole('table', { name: 'Kansanedustajien äänet' });
    assert.ok(await rollCall.isVisible());
    assert.ok(await rollCall.locator('tbody a[href^="/edustajat/"]').count() > 0);
    for (const [path, name] of [['/budjetti.html', 'Suomen valtion budjetti'], ['/vaalit-2023.html', 'Eduskuntavaalien 2023 tulokset']]) {
      await page.goto(new URL(path, url).href);
      assert.ok(await page.getByRole('heading', { level: 1, name }).isVisible());
      assert.ok(await page.getByRole('table').isVisible());
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, path + ' fits mobile viewports');
    }
    await page.goto(new URL('/lakiasiat.html', url).href);
    await page.getByRole('link', { name: 'English', exact: true }).click();
    await page.locator('main a[href^="/en/bills/"]').first().click();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.ok(await page.getByRole('heading', { name: 'Sources', exact: true }).isVisible());
    await page.getByRole('link', { name: 'Svenska', exact: true }).click();
    assert.equal(await page.locator('html').getAttribute('lang'), 'sv');
    assert.equal(await page.locator('h1').count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'Reference pages fit mobile viewports');
    await page.goto(new URL('/tietoa.html', url).href);
    for (const [lang, path, heading, directory] of [
      ['sv', '/sv/om.html', 'Officiella datakällor', '/sv/lagforslag.html'],
      ['en', '/en/about.html', 'Official data sources', '/en/bills.html'],
      ['fi', '/tietoa.html', 'Viralliset datalähteet', '/lakiasiat.html']
    ]) {
      await page.locator(`header a[hreflang="${lang}"]`).click();
      assert.equal(new URL(page.url()).pathname, path);
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      assert.equal(await page.locator('header [aria-current="page"]').getAttribute('hreflang'), lang);
      assert.ok(await page.getByRole('heading', { name: heading, exact: true }).isVisible());
      assert.ok(await page.locator(`footer a[href="${directory}"]`).isVisible());
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    }
    await page.getByRole('banner').locator('a[href="/"]').click();
    assert.ok(await page.locator('.site-introduction').isVisible());
  } finally { await staticContext.close(); }

  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
  try {
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let held, resolveHeld, requestTimeout;
    const requestHeld = new Promise((resolve, reject) => {
      resolveHeld = resolve;
      requestTimeout = setTimeout(() => reject(new Error('The app did not request its initial Parliament data')), 15000);
    });
    await page.route('**/data/parliament/overview.json', route => { held = route; resolveHeld(); });
    await page.goto(`${url}/#/overview`, { waitUntil: 'domcontentloaded' });
    await requestHeld.finally(() => clearTimeout(requestTimeout));
    assert.ok(held, 'The initial data request can be delayed');
    assert.equal(await page.locator('main.site-introduction, main .site-introduction').isVisible(), true, 'The crawlable introduction survives initial data loading');
    await held.continue();
    await page.unroute('**/data/parliament/overview.json');
    const ready = async route => {
      await page.waitForFunction(route => {
        const main = document.querySelector('main');
        return main?.getAttribute('aria-busy') === 'false' && main.dataset.route === route && main.querySelector('h1');
      }, route);
    };
    const metadata = async route => {
      await ready(route);
      const language = await page.locator('html').getAttribute('lang');
      const heading = (await page.locator('main h1').first().textContent()).trim();
      const [pageName, ...parts] = route.slice(2).split('/');
      const expected = siteMetadata(language, { page: pageName, id: parts.length ? decodeURIComponent(parts.join('/')) : null }, heading);
      assert.equal(await page.title(), expected.title);
      for (const [selector, value] of [
        ['meta[name="description"]', expected.description],
        ['meta[property="og:title"]', expected.title],
        ['meta[property="og:description"]', expected.description],
        ['meta[property="og:locale"]', expected.locale],
        ['meta[name="twitter:title"]', expected.title],
        ['meta[name="twitter:description"]', expected.description],
        ['meta[property="og:url"]', SITE_URL]
      ]) {
        assert.equal(await page.locator(selector).count(), 1, selector + ' is unique');
        assert.equal(await page.locator(selector).getAttribute('content'), value, selector + ' matches the current language and route');
      }
      assert.equal(await page.locator('link[rel="canonical"]').count(), 1);
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), SITE_URL);
    };
    const navigate = async pageName => (await openPrimaryNavigationFor(page,pageName)).click();
    await metadata('#/overview');
    await navigate('votes');
    await metadata('#/votes');
    for (const language of ['sv', 'en', 'fi']) {
      await selectSetting(page,'.language-select',language);
      await page.waitForFunction(language => document.documentElement.lang === language, language);
      await metadata('#/votes');
    }
    await navigate('members');
    await metadata('#/members');
    const detail = page.locator('main a[href^="#/members/"]').first();
    const detailRoute = await detail.getAttribute('href');
    await detail.click();
    await metadata(detailRoute);
    assert.ok((await page.title()).includes((await page.locator('main h1').textContent()).trim()));
    await page.goto(`${url}/?view=full#/votes`);
    await metadata('#/votes');
    for (const mode of ['full', 'simple']) {
      await page.goto(`${url}/?view=${mode}#/votes/2025-130-9`);
      const share = page.locator('.vote-share');
      await share.getByRole('button', { name: 'Kopioi linkki' }).click();
      await share.getByText('Linkki kopioitu.').waitFor();
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), SITE_URL + 'aanestykset/2025-130-9.html');
    }
    for (const [lang, path] of [['sv', '/sv/om.html'], ['en', '/en/about.html'], ['fi', '/tietoa.html']]) {
      await selectSetting(page,'.language-select',lang);
      assert.equal(await page.locator('.footer-records').getAttribute('href'), path);
    }
    for (const [theme, scheme] of [['brutalist', 'light'], ['brutalist-dark', 'dark']]) {
      await page.goto(url + '/#/overview');
      await ready('#/overview');
      await selectSetting(page,'.theme-select',theme);
      await page.locator('.footer-records').click();
      await page.waitForURL(new URL('/tietoa.html', url).href);
      for (const path of ['/tietoa.html', '/aanestykset/2025-130-9.html', '/budjetti.html', '/en/bills.html']) {
        await page.goto(new URL(path, url).href);
        assert.equal(await page.locator('html').getAttribute('data-theme'), theme, path + ' retains the theme');
        const appearance = await page.locator('main h1').evaluate(heading => {
          const style = getComputedStyle(heading);
          return { scheme: style.colorScheme, rule: parseFloat(style.borderBlockStartWidth) };
        });
        assert.equal(appearance.scheme, scheme, path + ' uses the saved palette');
        assert.ok(appearance.rule >= 4, path + ' renders the Brutalism heading');
      }
    }
    await page.evaluate(() => localStorage.removeItem('vahtikissa-theme'));
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'art-dark', 'Standalone pages use the device default');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'art');
    assert.deepEqual(errors, [], 'Metadata integration does not cause browser errors');
  } finally { await context.close(); }
  console.log('Static homepage and record pages, structured data, favicon delivery, localized route/detail metadata and canonical URL checks passed.');
} finally {
  await browser?.close();
  server?.kill();
}
