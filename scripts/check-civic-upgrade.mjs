import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { setTimeout as sleep } from 'node:timers/promises';

const port = '4289';
const url = process.env.BROWSER_TEST_URL || 'http://127.0.0.1:' + port;
const server = process.env.BROWSER_TEST_URL ? null : spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), env: { ...process.env, PORT: port }, windowsHide: true
});
let browser;
try {
  let ready = false;
  for (let i=0; i<1200; i++) {
    try { if ((await fetch(url)).ok) { ready = true; break; } } catch { /* Wait for the local server. */ }
    await sleep(250);
  }
  assert.ok(ready, "The preview server starts after the data build");
  browser = await chromium.launch({ headless:true });
  const page = await browser.newPage({ viewport:{ width:1280, height:920 }, reducedMotion:'reduce' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', r => { if (r.url().startsWith(url) && r.status() >= 400) errors.push(r.url()); });
  await page.route('https://fonts.**', route => route.abort());
  const first = selector => page.locator(selector).first();
  const click = selector => first(selector).click();
  const open = async (path, selector) => {
    await page.goto(url + '/#/' + path);
    await first(selector).waitFor();
  };
  const audit = async () => {
    if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({path:'node_modules/axe-core/axe.min.js'});
    const failures = await page.evaluate(async () => {
      const result = await axe.run(document, {runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']});
      return result.violations.map(v => [v.id,v.nodes.slice(0,3).map(n => [n.target,n.failureSummary])]);
    });
    assert.deepEqual(failures, [], page.url() + ' · ' + await page.locator('.theme-select').inputValue() + ' ' + JSON.stringify(failures));
  };
  for (const [path, selector] of [
    ['tools/promise-indice?mp=947','[data-promise-member]'], ['tools/budget-game','[data-game-year]'],
    ['games/budget-challenge','[data-goal]'], ['tools/vote-match','[data-quiz-star]'], ['relationships','[data-bar]']
  ]) {
    await open(path, selector);
    for (const theme of ['light','dark','art','art-dark','contrast','dusk','brutalist','brutalist-dark','system']) {
      await page.selectOption('.theme-select', theme);
      await audit();
    }
    await page.selectOption('.theme-select','art');
    await page.setViewportSize({width:360,height:800});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, path);
    await audit();
    await click('.civic-method-trigger');
    await first('.civic-method:popover-open').waitFor();
    assert.equal(await page.locator('.civic-method a[href*="avoimuusrekisteri.fi"]').count() >= 1,true);
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:1280,height:920});
    if (path.includes('promise-indice')) {
      assert.equal(new URL(page.url()).hash,'#/tools/promise-index?mp=947');
      assert.equal(await page.locator(selector).inputValue(),'947');
    }
    console.log(path, 'passed theme and drawer checks');
  }

  await open('tools/vote-match','[data-quiz-star]');
  const total = await page.locator('.vm-progress progress').evaluate(node => node.max);
  for (let i=0; i<total; i++) {
    if (i===1) await click('[data-quiz-star]');
    await page.check('[name=vote-match-answer][value=yes]');
    if (i<total-1) await click('[data-quiz-next]');
  }
  await click('[data-quiz-score]');
  await first('.vm-alert').waitFor();
  assert.equal(await page.locator('.vm-map [data-compare^="members/"]').count(),200);
  await click('.vm-ranking');
  assert.equal(await page.locator('.vm-breakdown[open] li').count(),total);
  await audit();
  await click('.vm-alert[href*="2024-133-28"]');
  await first('.pledge-card[open]').waitFor();
  assert.equal(await page.locator('.pledge-card').count(),1);
  assert.match(await first('.pledge-card').innerText(),/RKP/);
  await click('[data-reset]');
  await click('[data-mode="delivery"]');
  await click('[data-broken]');
  assert.ok(await page.locator('.pledge-card .p-broken').count());
  await open('tools/promise-indices?mp=947','[data-promise-member]');
  assert.equal(new URL(page.url()).hash,'#/tools/promise-index?mp=947');
  await click('[data-mode="alignment"]');
  await click('[data-party="vas"][data-topic="education"]');
  await click('.pledge-card > summary');
  assert.ok(await page.locator('.pledge-card a[href^="#/budget/"]').count());
  await audit();
  console.log('Vote, party alert, aliases, evidence and heatmap passed');

  await page.goto('about:blank');
  await page.route('**/data/parliament/core.json', route => route.abort(), {times:1});
  await open('games/budget-challenge','[data-goal]');
  for (const code of ['288931','110101']) await click('[data-goal="'+code+'"]');
  await click('[data-next]');
  await click('[data-policy="110401"]');
  await click('[data-policy="311077"]');
  await click('.bc-shock[open] button');
  await click('[data-policy="322040"]');
  await audit();
  await click('[data-next]');
  await click('[data-retry-votes]');
  await first('[data-votes] .civic-source').waitFor();
  assert.ok(await page.locator('[data-votes] a[href^="#/votes/"]').count());
  assert.equal(await page.locator('.bc-result[data-ok=false]').count(),0);
  await click('a.bc-primary');
  await first('[data-game-delta]').waitFor();
  assert.match(await first('[data-game-delta]').innerText(),/0[,.]68/);
  await click('.sb-small summary');
  await click('[data-select-tile="21"]');
  assert.ok((await first('[data-focus]').inputValue()).startsWith('21'));
  const spending = await first('[data-game-spending]').innerText();
  await click('[data-strict]');
  await first('[data-inspector] input[type=range]').press('ArrowRight');
  assert.equal(await first('[data-game-spending]').innerText(),spending);
  await click('[data-unit="3"]');
  await page.fill('[data-gross]','4111');
  assert.ok(!page.url().includes('4111'));
  // Simulate denied clipboard access. Test the actual link, without personal tax inputs.
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {value:undefined}));
  await click('[data-copy-budget-link]');
  const shared = new URL(await first('[data-link]').inputValue());
  assert.equal(shared.origin, new URL(url).origin);
  assert.match(shared.hash, /^#\/tools\/budget-game\?year=\d{4}&d=/);
  assert.ok(!shared.href.includes('4111'));
  const download = page.waitForEvent('download');
  await click('[data-download]');
  assert.match((await download).suggestedFilename(),/\.png$/);
  await click('[data-unit="0"]');
  await click('[data-preset="zero"]');
  assert.match(await first('[data-game-balance]').innerText(),/^0 /);
  assert.deepEqual(errors,[]);
  console.log('Challenge, simulation, Hamilton lock, receipt and balance passed');
} finally {
  await browser?.close();
  server?.kill();
}
