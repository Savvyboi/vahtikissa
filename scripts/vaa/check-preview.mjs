import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createVaaPreviewServer } from './preview.mjs';

const server = createVaaPreviewServer({ built:process.argv.includes('--built') }).listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport:{ width:390, height:844 }, reducedMotion:'reduce' });
  page.setDefaultTimeout(5000);
  const errors = [], requests = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', req => requests.push(req.url()));
  await page.route('**/axe.min.js', r => r.fulfill({ path:fileURLToPath(import.meta.resolve('axe-core/axe.min.js')), contentType:'text/javascript' }));
  const first = s => page.locator(s).first();
  const click = s => first(s).click();
  const action = key => click('[data-action="' + key + '"]');
  const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url());
  const audit = async () => {
    await fits();
    if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ url:'/axe.min.js' });
    const violations = await page.evaluate(async () => (await axe.run(document, {
      runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']
    })).violations.map(v => [v.id,v.nodes[0].target,v.nodes[0].failureSummary]));
    assert.deepEqual(violations,[],page.url() + JSON.stringify(violations));
  };
  await page.goto(origin + '/vaalikone');
  await page.waitForSelector('html[data-theme=art] h1');
  assert.equal(await first('#vaa-theme').inputValue(), 'system');
  assert.equal(await first('.parliament img').evaluate(img => img.naturalWidth), 1200);
  assert.ok(await first('.brand-mark img').evaluate(img => img.naturalWidth > 0));
  await page.emulateMedia({ colorScheme:'dark' });
  await page.waitForSelector('html[data-theme=art-dark]');
  await page.emulateMedia({ colorScheme:'light' });
  await page.waitForSelector('html[data-theme=art]');
  await audit();
  await click('[data-route=votes]');
  await audit();
  const next = await first('[data-action=next]').boundingBox();
  assert.ok(next.y + next.height <= 844);
  await first('.vm-overview summary').press('Enter');
  assert.equal(await page.locator('.vm-overview a:visible').count(),2);
  await click('.settings summary');
  await page.selectOption('#vaa-theme','dusk');
  assert.equal(await first('html').getAttribute('data-theme'),'dusk');
  assert.equal(await page.evaluate(() => localStorage.getItem('vahtikissa-theme')),'dusk');
  assert.equal(await page.locator('.vm-overview[open]').count(),1);
  await page.selectOption('#vaa-theme','system');
  await click('.settings summary');
  await audit();
  await click('[name=double]');
  for (const value of [1,-1,0]) {
    await click('[name=answer][value="' + value + '"]');
    await action('next');
  }
  await action('review');
  assert.ok(!requests.some(r => r.includes('records.json')));
  await action('finish');
  await first('#division').waitFor();
  assert.equal(await page.locator('[name=division] option').count(),3);
  assert.equal(await page.locator('.chamber g').count(),199);
  assert.equal(await first('[name=division]').inputValue(),'0');
  await audit();
  await click('#groups .rank summary');
  await first('.evidence').waitFor();
  await click('.evidence button');
  await click('#pair summary');
  await page.selectOption('[name=group1]','kesk');
  await first('#pair .pair').waitFor();
  await click('#members > summary');
  await click('#members .rank summary');
  await first('#members .evidence').waitFor();
  await click('#division [data-edit]');
  assert.ok(await first('[name=double]').isChecked());
  await action('skip');
  assert.equal(await page.locator('.highlight').count(),0);
  await action('review');
  await click('[data-edit="0"]');
  await click('.option');
  await action('next');
  await action('finish');
  assert.equal(await page.locator('.highlight').count(),1);
  await click('#division [data-edit]');
  await click('[name=answer][value="-1"]');
  await action('cancelEdit');
  assert.equal(await page.locator('.highlight').count(),1);
  await click('#division [data-edit]');
  assert.ok(await first('[name=answer][value="1"]').isChecked());
  await action('cancelEdit');
  await click('[data-route=policies]');
  await audit();
  await action('start');
  const order = await page.locator('[name=answer]').evaluateAll(inputs => inputs.map(i => i.value));
  await click('.option');
  await click('[name=double]');
  await action('next');
  await action('prev');
  assert.deepEqual(await page.locator('[name=answer]').evaluateAll(inputs => inputs.map(i => i.value)),order);
  await action('next');
  await click('[value=none_of_these]');
  await action('next');
  await action('skip');
  assert.equal(await page.locator('a[href*=pohtiva]').count(),0);
  assert.ok(!requests.some(r => r.includes('reveal.js')));
  await action('finish');
  await first('.reveal').waitFor();
  assert.equal(await page.locator('.picked').count(),1);
  assert.equal(await page.locator('.reveal a').count(),9);
  await audit();
  await click('.reveal [data-edit]');
  await click('[value=none_of_these]');
  await action('next');
  assert.equal(await page.locator('meter').count(),0);
  await click('[data-route=votes]');
  assert.equal(await page.locator('.highlight').count(),1);
  await page.goBack();
  await first('.reveal').waitFor();
  await page.goForward();
  await first('#division').waitFor();
  await click('.reset summary');
  await action('reset');
  assert.equal(await page.locator('[name=answer]:checked').count(),0);
  assert.ok(await first('[data-action=next]').isDisabled());
  assert.ok(requests.every(r => r.startsWith(origin + '/')));
  assert.equal(await page.evaluate(() => location.hash),'');
  for (const path of ['teot','ohjelmat','menetelmat']) {
    const response = await page.goto(origin + '/vaalikone/' + path + '/');
    assert.equal(response.status(),200);
    if (process.argv.includes('--built')) {
      assert.equal(await page.locator('meta[name=robots][content*=noindex]').count(),0);
      assert.equal(await first('link[rel=canonical]').getAttribute('href'),'https://vahtikissa.fi/vaalikone/' + path + '/');
    } else {
      assert.equal(await first('meta[name=robots]').getAttribute('content'),'noindex, nofollow');
    }
    await first('h1').waitFor();
    assert.ok(await first('.parliament img').evaluate(img => img.naturalWidth > 0));
    await audit();
  }
  for (const [width, theme] of [
    [320,'forest'], [390,'contrast'], [1024,'dark'], [1280,'light'],
    [320,'brutalist-dark'], [390,'dusk'], [1024,'art-dark'], [1280,'brutalist']
  ]) {
    await page.setViewportSize({ width, height:844 });
    await page.goto(origin + '/vaalikone/teot?lang=sv&view=simple&theme=' + theme);
    assert.equal(await first('html').getAttribute('data-theme'), theme === 'forest' ? 'art' : theme);
    assert.equal(await first('.brand-mark img').getAttribute('src'), '/assets/cat-logo.svg' + (theme === 'contrast' ? '#contrast' : ''));
    assert.match(await first('.parliament img').getAttribute('alt'), /riksdagshuset/);
    await click('.vm-overview summary');
    await audit();
    for (let i=0; i<14; i++) {
      await fits();
      await click('.option');
      await action('next');
    }
    await action('finish');
    await first('#division').waitFor();
    assert.equal(await page.locator('[name=division] option').count(),14);
    await fits();
    await click('[data-route=policies]');
    await action('start');
    await audit();
    await click('.settings summary');
    await fits();
    await page.selectOption('#vaa-language','fi');
    assert.equal(await first('html').getAttribute('lang'),'fi');
    await click('.settings [data-route=methods]');
    await fits();
  }
  assert.ok(requests.every(r => r.startsWith(origin + '/')));
  assert.deepEqual(errors,[]);
  console.log('VAA preview passed in FI and SV across all eight palettes at 320, 390, 1024 and 1280 px.');
} finally {
  await browser.close();
  server.close();
}
