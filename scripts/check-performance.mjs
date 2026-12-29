import { selectSetting } from './browser-settings.mjs';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { policyTopicKeys } from '../app-utils.js';
const require = createRequire(import.meta.url);
const port = process.env.PERFORMANCE_TEST_PORT || '4202';
const url = process.env.BROWSER_TEST_URL || `http://localhost:${port}`;
const server = process.env.BROWSER_TEST_URL ? null : spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: port }, stdio: 'ignore', windowsHide: true
});
const source = JSON.parse(await readFile(new URL('../data/parliament.json', import.meta.url), 'utf8'));
const sourceBytes = Buffer.byteLength(JSON.stringify(source));
let browser;
try {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(url)).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}) });
  await mkdir(new URL('../.hermes-tmp.performance/', import.meta.url), { recursive: true });
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce', colorScheme: 'light' });
    const page = await context.newPage(), requests = [], errors = [];
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    page.on('pageerror', error => errors.push(error.message));
    const cdp = await context.newCDPSession(page);
    if (viewport.width < 600) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      window.longTasks = [];
      new PerformanceObserver(list => longTasks.push(...list.getEntries().map(entry => entry.duration))).observe({ type: 'longtask', buffered: true });
    });
    for (const view of ['full', 'simple']) {
      requests.length = 0;
      await page.goto(`${url}/?view=${view}#/overview`);
      await page.locator('main[aria-busy="false"] h1').waitFor();
      const metrics = await page.evaluate(() => ({
        readyMs: Math.round(performance.now()),
        dataBytes: performance.getEntriesByType('resource').filter(entry => entry.name.includes('/data/')).reduce((total, entry) => total + entry.decodedBodySize, 0),
        scriptBytes: performance.getEntriesByType('resource').filter(entry => entry.initiatorType === 'script').reduce((total, entry) => total + entry.decodedBodySize, 0),
        blockingMs: Math.round(longTasks.reduce((total, duration) => total + Math.max(0, duration - 50), 0))
      }));
      assert.ok(metrics.dataBytes < sourceBytes * .15, `Home payload must stay below 15% of the complete snapshot: ${metrics.dataBytes}`);
      assert.ok(metrics.dataBytes < 70_000, `Both home views have a 70 KB data budget: ${metrics.dataBytes}`);
      assert.ok(requests.includes('/data/parliament/overview.json'));
      assert.ok(!requests.includes('/data/parliament/core.json'), 'Home must keep the full vote index lazy');
      assert.ok(!requests.includes('/data/home-calendar.json'), 'Home must keep full event details lazy');
      assert.ok(!requests.includes('/legislation-labels.js'), 'The homepage does not need legislative process labels');
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'art', 'Novus is the light system default');
      assert.ok(await page.evaluate(async () => (await document.fonts.load('700 36px "Barlow Condensed"', 'Vahtikissa')).some(face => face.status === 'loaded')), 'The default Novus display font loads');
      assert.ok(!requests.some(path => /parliament\.json|speech-search|speech-texts|\/parliament\/(speeches|member-|vote-)/.test(path)), 'The home page must not request complete or scoped detail collections');
      if (view === 'full') {
        assert.ok(metrics.scriptBytes < 230000, `Detailed home JavaScript budget: ${metrics.scriptBytes}`);
        assert.ok(!requests.some(path => /\/(simple-mode|simple-civic|civic-apps|programmes-app|member-insights|speech-research|reader|current-stories|about-project)\.js$/.test(path)), 'Page-specific modules must remain lazy');
      }
      assert.ok(!requests.some(path => /\/(simple-civic|member-insights|campaign-finance-app)\.js$/.test(path)), 'Both home views defer modules for civic and member pages');
      console.log(JSON.stringify({ viewport: viewport.width, view, ...metrics }));
      if (viewport.width < 600) {
        const artwork = await page.locator('.home-hero-art').boundingBox();
        assert.ok(artwork.width <= viewport.width * .7, 'The illustration stays compact in both mobile home views');
      }
      const arrow = page.locator('.back-to-top');
      assert.equal(await arrow.isVisible(), false, 'Arrow stays hidden at the top');
      for (const [lang, label] of [['fi', 'Takaisin ylös'], ['sv', 'Tillbaka till toppen'], ['en', 'Back to top']]) {
        await selectSetting(page,'.language-select',lang);
        await page.locator('main[aria-busy="false"] h1').waitFor();
        await page.evaluate(() => window.scrollTo({ top: 650, behavior: 'instant' }));
        await arrow.waitFor({ state: 'visible' });
        assert.equal(await arrow.getAttribute('aria-label'), label);
        const box = await arrow.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44, 'Arrow has a comfortable touch target');
        assert.ok(box.x >= 0 && box.x + box.width <= viewport.width, 'Arrow fits the viewport');
        const hash = new URL(page.url()).hash;
        await arrow.focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => scrollY === 0);
        assert.equal(new URL(page.url()).hash, hash, 'Back to top preserves the route');
        assert.equal(await page.locator('main').evaluate(element => element === document.activeElement), true, 'Keyboard focus returns to the content');
        await arrow.waitFor({ state: 'hidden' });
      }
      for (const theme of ['light', 'dark', 'art', 'art-dark', 'contrast']) {
        await selectSetting(page,'.theme-select',theme);
        await page.evaluate(() => window.scrollTo({ top: 650, behavior: 'instant' }));
        await arrow.waitFor({ state: 'visible' });
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const violations = await page.evaluate(async () => (await axe.run('.back-to-top')).violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })));
        assert.deepEqual(violations, [], `${view} ${theme} arrow accessibility`);
      }
      await page.screenshot({ path: fileURLToPath(new URL(`../.hermes-tmp.performance/arrow-${view}-${viewport.width}.png`, import.meta.url)) });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await arrow.click();
      await page.waitForFunction(() => scrollY === 0);
      await arrow.waitFor({ state: 'hidden' });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await selectSetting(page,'.theme-select','system');
      await selectSetting(page,'.language-select','fi');
      if (view === 'simple') {
        const topic = 'agriculture';
        const expected = [...source.votes].sort((a, b) => b.date.localeCompare(a.date))
          .filter(vote => policyTopicKeys(vote).includes(topic)).slice(0, 3)
          .map(vote => '#/votes/' + encodeURIComponent(vote.id));
        await page.locator('[data-easy-home-topic]').selectOption(topic);
        const links = await page.locator('[data-easy-latest] a[href^="#/votes/"]')
          .evaluateAll(items => items.map(link => link.getAttribute('href')));
        assert.deepEqual([...links].sort(), [...expected].sort(), 'Grouped topic previews retain every recent vote link');
        assert.ok(!requests.includes('/data/parliament/core.json'), 'Changing the home topic must stay local');
      }
    }
    for (const route of ['budget', 'budget/joulurahat']) {
      await page.goto('about:blank');
      requests.length = 0;
      await page.goto(`${url}/?view=full#/${route}`);
      await page.locator('main[aria-busy="false"] ' + (route === 'budget' ? '.joulurahat-link' : '.jr-list')).waitFor();
      if (route === 'budget') {
        assert.ok(!requests.includes('/data/joulurahat.json'), 'Budget keeps the allocations lazy');
      } else {
        assert.ok(!requests.some(path => /\/data\/(parliament\/core|budget)\.json$/.test(path)));
        const bytes = await page.evaluate(() => performance.getEntriesByType('resource')
          .filter(entry => entry.name.includes('/data/')).reduce((n, entry) => n + entry.decodedBodySize, 0));
        assert.ok(bytes < 400_000, `Joulurahat data payload: ${bytes}`);
      }
    }
    // Details must request their own small shard, without pulling all ballots/speech metadata.
    for (const route of [`votes/${encodeURIComponent(source.votes[0].id)}`, `members/${encodeURIComponent(source.members[0].id)}`]) {
      requests.length = 0;
      await page.goto(`${url}/?view=full#/${route}`);
      await page.locator('main[aria-busy="false"] h1').waitFor();
      assert.equal(await page.locator('.load-error').count(), 0);
      assert.ok(requests.some(path => /\/parliament\/(vote|member)-0\.json$/.test(path)), `${route} loads a scoped shard`);
      assert.ok(!requests.some(path => /parliament\.json$|\/parliament\/speeches\.json$/.test(path)), `${route} avoids the complete Parliament and speech files`);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  const recoveryContext = await browser.newContext({ acceptDownloads: true });
  const recovery = await recoveryContext.newPage();
  await recovery.goto(url + '/?view=full#/overview');
  await recovery.locator('main[aria-busy="false"] h1').waitFor();
  const filters = recovery.locator('[data-filter-panel="collection-overview-votes"]');
  await recovery.route('**/data/parliament/core.json*', route => route.abort('failed'), { times: 1 });
  await filters.locator('summary').first().press('Enter');
  const retryArchive = filters.getByRole('button', { name: 'Yritä uudelleen' });
  await retryArchive.waitFor();
  const archive = recovery.waitForResponse(response => new URL(response.url()).pathname === '/data/parliament/core.json');
  await retryArchive.click();
  assert.ok((await archive).ok());
  const query = filters.locator('[data-tool="query"]');
  await query.fill(source.votes.at(-1).document);
  await filters.locator(`a[href="#/votes/${encodeURIComponent(source.votes.at(-1).id)}"]`).first().waitFor();
  const shownVotes = await filters.locator('[data-home-vote] h3 a').evaluateAll(links =>
    links.map(link => decodeURIComponent(link.getAttribute('href').split('/').at(-1))));
  for (const format of ['json', 'csv']) {
    const downloaded = recovery.waitForEvent('download');
    await filters.locator(`[data-export-format="${format}"]`).click();
    const file = await downloaded;
    const data = await readFile(await file.path(), 'utf8');
    if (format === 'json') assert.deepEqual(JSON.parse(data).map(vote => vote.id), shownVotes);
    else {
      assert.match(data, /^\uFEFFid,date,document,/u);
      assert.ok(shownVotes.every(id => data.includes(id)), 'CSV exports the displayed vote identifiers');
    }
  }
  const failurePattern = '**/data/parliament/vote-0.json?*';
  await recovery.route(failurePattern, route => route.abort('failed'));
  const voteHash = '#/votes/' + encodeURIComponent(source.votes[0].id);
  await recovery.evaluate(hash => { location.hash = hash; }, voteHash);
  await recovery.locator('.load-error').waitFor();
  await recovery.goBack();
  await recovery.waitForFunction(() => document.querySelector('main')?.dataset.route === '#/overview' && !document.querySelector('.load-error'));
  await recovery.evaluate(hash => { location.hash = hash; }, voteHash);
  await recovery.locator('.load-error').waitFor();
  await recovery.unroute(failurePattern);
  await recovery.locator('[data-retry]').click();
  await recovery.locator('main[aria-busy="false"] .voter-list').waitFor();
  assert.equal(await recovery.locator('.load-error').count(), 0, 'Failed detail requests can retry');
  await recoveryContext.close();

  const layoutContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const homepage = await layoutContext.newPage();
  await homepage.addInitScript(() => {
    if (!localStorage.getItem('vahtikissa-theme')) localStorage.setItem('vahtikissa-theme', 'forest');
  });
  const editorialHome = homepage.locator('main[aria-busy="false"] .home-editorial-grid');
  await homepage.goto(url + '/?view=full#/overview');
  await editorialHome.waitFor();
  assert.equal(await homepage.locator('.theme-select').inputValue(), 'art');
  assert.equal(await homepage.evaluate(() => localStorage.getItem('vahtikissa-theme')), 'art');
  assert.equal(await homepage.locator('#main-navigation').evaluate(node => getComputedStyle(node).position), 'sticky');
  const font = await homepage.evaluate(async () => (await document.fonts.load('700 36px "Barlow Condensed"', 'Vahtikissa')).some(face => face.status === 'loaded'));
  assert.ok(font, 'Novus uses its bundled display font');
  const themeSelect = homepage.locator('.theme-select');
  const hero = homepage.locator('.home-hero');
  const artwork = hero.locator('.home-hero-art');
  const artworkSource = await artwork.locator('use').getAttribute('href');
  assert.match(artworkSource, /^assets\/home-parliament-night\.svg\?[^#]+#colonnade$/u);
  const waitForIllustration = () => homepage.waitForFunction(() => document.querySelector('.home-hero-art use')?.getBBox().width > 0);
  await waitForIllustration();
  const heroBackground = () => hero.evaluate(node => getComputedStyle(node).backgroundColor);
  const artworkColor = () => artwork.evaluate(node => getComputedStyle(node).color);
  const lightBackground = await heroBackground();
  const lightArtworkColor = await artworkColor();
  await selectSetting(homepage,'.theme-select','art-dark');
  await homepage.reload();
  await editorialHome.waitFor();
  assert.equal(await themeSelect.inputValue(), 'art-dark', 'Dark Novus persists on reload');
  assert.equal(await homepage.locator('html').evaluate(node => getComputedStyle(node).colorScheme), 'dark');
  assert.match(await hero.locator('h1').evaluate(node => getComputedStyle(node).fontFamily), /Barlow Condensed/);
  assert.notEqual(await heroBackground(), lightBackground, 'Dark Novus has its own hero background');
  assert.notEqual(await artworkColor(), lightArtworkColor, 'The illustration follows the theme palette');
  await waitForIllustration();
  await homepage.emulateMedia({ media: 'print' });
  assert.equal(await homepage.locator('html').evaluate(node => getComputedStyle(node).colorScheme), 'light');
  assert.equal(await artwork.isVisible(), true, 'The illustration is visible in print');
  await homepage.emulateMedia({ media: 'screen', forcedColors: 'active' });
  assert.equal(await artwork.isVisible(), true, 'The illustration is visible with forced colors');
  assert.notEqual(await hero.evaluate(node => getComputedStyle(node).color),
    await hero.evaluate(node => getComputedStyle(node).backgroundColor), 'The browser controls text and surface colors');
  await homepage.emulateMedia({ forcedColors: 'none' });
  for (const [language, label] of [['sv', 'Novus (mörk)'], ['en', 'Novus (dark)'], ['fi', 'Novus (tumma)']]) {
    await selectSetting(homepage,'.language-select',language);
    assert.equal(await themeSelect.locator('option:checked').textContent(), label);
  }
  for (const legacyLayout of ['editorial', 'decisions', 'briefing']) {
    await homepage.goto(url + '/?view=full#/overview?layout=' + legacyLayout);
    await editorialHome.waitFor();
    assert.equal(await homepage.locator('.home-featured-story + .home-votes').count(), 1);
    assert.equal(await homepage.locator('[data-home-layout-link]').count(), 0);
    assert.equal(await homepage.locator('.home-vote').first().locator('.home-vote-totals dd').count(), 4);
  }
  await homepage.locator('.home-featured-story h2 a').click();
  await homepage.locator('main[aria-busy="false"] .story-frame').waitFor();
  await homepage.goBack();
  await editorialHome.waitFor();
  await homepage.setViewportSize({ width: 320, height: 844 });
  assert.equal(await homepage.evaluate(() => document.documentElement.scrollWidth), 320);
  assert.equal(await homepage.locator('#main-navigation').isVisible(), false);
  await homepage.locator('.menu-button').click();
  assert.equal(await homepage.locator('#main-navigation').isVisible(), true);
  await layoutContext.close();
  console.log('Desktop/mobile payload budgets, scoped details, arrow labels, keyboard focus, reduced motion and theme accessibility passed.');
} finally { await browser?.close(); server?.kill(); }
