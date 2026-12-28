import { openFilterPanels } from './browser-filter-checks.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MODEL_PARTIES } from '../election-simulator.js';
export async function checkElection2027(page, navigate) {
  const { polls } = JSON.parse(await readFile(new URL('../data/election-polls.json', import.meta.url), 'utf8'));
  const tabs = page.locator('main .e27-nav a');
  const view = name => page.locator('[data-e27-nav="' + name + '"]');
  const map = page.locator('.e-map');
  async function checkTabs(active) {
    await page.locator('main .e27-nav [aria-current="page"][data-e27-nav="' + active + '"]').waitFor();
    assert.deepEqual(await tabs.evaluateAll(items => items.map(item => item.dataset.e27Nav)),
      ['simulator', 'polls', 'district', 'ads', '2023']);
    assert.ok((await Promise.all((await tabs.all()).map(tab => tab.isVisible()))).every(Boolean));
    assert.equal(await map.isVisible(), active === 'simulator');
  }
  const archive = page.locator('#main-navigation a[data-page="elections"]');
  await navigate('elections');
  assert.equal(await archive.getAttribute('aria-current'), 'page');
  await checkTabs('2023');
  await view('polls').click();
  const poll = page.locator('[data-e27-poll]');
  await poll.waitFor();
  await checkTabs('polls');
  assert.equal(await poll.inputValue(), polls[0].id);
  const parties = page.locator('[data-e27-party]');
  assert.equal(await parties.inputValue(), 'all');
  const legend = page.locator('[data-e27-trend-party]');
  assert.equal(await legend.count(), MODEL_PARTIES.length);
  await parties.selectOption('03');
  assert.equal(await legend.count(), 1);
  await parties.selectOption('all');
  assert.equal(await legend.count(), MODEL_PARTIES.length);
  assert.equal(await page.locator('.e27-trend-table thead th').count(), MODEL_PARTIES.length + 2);
  await page.locator('[data-e27-trend] canvas').click({ position: { x: 5, y: 30 } });
  assert.equal(await poll.inputValue(), polls.at(-1).id, 'Selecting a trend point updates the source card');
  await poll.selectOption(polls[1].id);
  const record = page.locator('[data-e27-poll-record]');
  assert.ok(await record.locator('a[href="' + polls[1].sourceUrl + '"]').count());
  await record.getByRole('link', { name: 'Simuloi tällä gallupilla' }).click();
  const startingPoint = page.locator('[data-e27-baseline]');
  await startingPoint.waitFor({ state: 'attached' });
  await checkTabs('simulator');
  assert.equal(await startingPoint.inputValue(), polls[1].id);
  assert.equal(await page.locator('.e27-chamber circle').count(), 200);
  const chairs = await page.locator('.e27-score .e27-score-party small').allTextContents();
  assert.equal(chairs.length, 9);
  assert.ok(chairs.every(name => name.trim()));
  assert.equal(await page.locator('.e27-score img').count(), 0);
  const publishedShares = polls[1].shares;
  const pollTotal = Object.values(publishedShares).reduce((sum, value) => sum + value, 0);
  const formattedSupport = new Intl.NumberFormat('fi-FI', { maximumFractionDigits: 2, useGrouping: false });
  const expected = MODEL_PARTIES.map(({ code }) => formattedSupport.format((publishedShares[code] ?? 0) * 100 / pollTotal));
  const shares = page.locator('[data-e27-share]');
  const values = () => shares.evaluateAll(inputs => inputs.map(input => input.value));
  assert.deepEqual(await values(), expected);
  assert.equal(await map.locator('[data-e-map-district]').count(), 13);
  assert.equal(await map.locator('[data-e-map-dots] circle').count(), 200);
  assert.ok(await map.locator('.e-map-marker-leader').count() >= 5);
  const mapTotals = await map.locator('.e-map-marker-total').allTextContents();
  assert.equal(mapTotals.length, 13);
  assert.equal(mapTotals.reduce((sum, seats) => sum + Number(seats), 0), 200);
  const markerOverlap = await map.locator('.e-map-marker-back').evaluateAll(markers => {
    const boxes = markers.map(marker => marker.getBoundingClientRect());
    return boxes.some((a, index) => boxes.slice(index + 1).some(b =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > .5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .5));
  });
  assert.equal(markerOverlap, false, 'District seat totals remain readable without overlapping markers');
  const laplandCard = await map.locator('[data-e-map-dots="130000"] rect').boundingBox();
  const mapBox = await map.locator('svg').boundingBox();
  const previousLaplandWidth = (43 / 732) * mapBox.height;
  assert.ok(laplandCard.width / previousLaplandWidth >= 1.4 && laplandCard.width / previousLaplandWidth <= 1.6);
  assert.equal(await page.getByRole('button', { name: 'Paikkamuutokset' }).count(), 0);
  const scope = page.locator('[data-e27-edit-scope]');
  await map.locator('[data-e-map-district="050000"]').press('Enter');
  await checkTabs('simulator');
  assert.equal(await scope.inputValue(), '050000');
  assert.ok(await page.locator('[data-e27-edit-aland]').isVisible());
  assert.equal(await page.locator('[data-e27-share="01"]').isVisible(), false);
  await scope.selectOption('');
  const selectedDistrict = page.locator('[data-e27-district]');

  const adjust = page.locator('[data-e27-map-panel="input"]');
  if (await adjust.isVisible()) {
    await adjust.click();
    assert.ok(await map.isVisible());
    assert.ok(await startingPoint.isVisible());
  }
  const share = page.locator('[data-e27-share="01"]');
  const score = page.locator('[data-e27-scoreboard]');
  const before = await score.textContent();
  await share.fill('31,555');
  await share.press('Enter');
  assert.match(await page.locator('[data-e27-input-status]').innerText(), /kaksi desimaalia/);
  assert.equal(await score.textContent(), before);
  await share.fill('31,5');
  await share.press('Enter');
  assert.notEqual(await score.textContent(), before);
  await page.locator('[data-e27-slider="01"]').press('ArrowRight');
  assert.equal(await share.inputValue(), '31,6');
  await page.locator('[data-e27-reset]').click();
  assert.equal(await score.textContent(), before);
  assert.deepEqual(await values(), expected);

  const other = page.locator('[data-e27-share="other"]');
  await other.fill('100');
  await other.press('Enter');
  assert.equal(await page.locator('[data-e27-score="other"] > strong').textContent(), '199');
  assert.equal(await page.locator('.e27-chamber circle[fill="#6f747b"]').count(), 199);
  assert.equal(await map.locator('[data-e-map-dots] circle[fill="#6f747b"]').count(), 199);
  assert.equal(await map.locator('[data-e-map-dots] circle').count(), 200);
  await page.locator('[data-e27-reset]').click();
  assert.deepEqual(await values(), expected);

  const nationalSeats = page.locator('[data-e27-score="01"] > strong');
  const beforeLocal = await nationalSeats.textContent();
  await map.locator('[data-e-map-district="130000"]').press('Enter');
  await checkTabs('simulator');
  assert.equal(await scope.inputValue(), '130000');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'e27-input-heading');
  const localStart = await share.inputValue();
  await share.fill('100');
  await share.press('Enter');
  assert.ok(Number(await nationalSeats.textContent()) > Number(beforeLocal), 'Making SDP win all Lapland seats increases its national total');
  assert.equal(await map.locator('[data-e-map-dots="130000"] circle[fill="#9a3948"]').count(), 6);
  await page.locator('[data-e27-reset-district]').click();
  assert.equal(await share.inputValue(), localStart);
  assert.equal(await nationalSeats.textContent(), beforeLocal);
  await share.fill('100');
  await share.press('Enter');
  await view('district').click();
  await selectedDistrict.waitFor();
  await checkTabs('district');
  assert.equal(await selectedDistrict.inputValue(), '130000');
  assert.equal(await page.locator('[data-e27-sensitivity], [data-e27-sensitivity-result]').count(), 0);
  const cutoff = page.locator('[data-e27-cutoff]');
  await cutoff.locator('summary').click();
  const officialCutoff = await cutoff.innerText();
  const comparison = page.locator('[data-e27-comparison]');
  await comparison.selectOption(polls[2].id);
  assert.notEqual(await cutoff.innerText(), officialCutoff);
  assert.ok(await cutoff.locator('details[open]').isVisible());

  const scenarioLink = new URL(await page.locator('[data-e27-link]').inputValue(), page.url());
  const [, query] = scenarioLink.hash.split('?');
  const params = new URLSearchParams(query);
  assert.ok(params.get('model'));
  assert.equal(params.get('view'), 'district');
  assert.equal(params.get('poll'), polls[1].id);
  assert.equal(params.get('district'), '130000');
  assert.match(params.get('districtShares'), /^130000:/);
  assert.equal(params.get('compare'), polls[2].id);
  assert.ok(params.get('compareShares'));
  await view('simulator').click();
  await map.waitFor();
  const edited = await score.textContent();
  await navigate(scenarioLink.hash.slice(2));
  await selectedDistrict.waitFor();
  await checkTabs('district');
  assert.equal(await selectedDistrict.inputValue(), '130000');
  assert.equal(await comparison.inputValue(), polls[2].id);
  await view('simulator').click();
  await map.waitFor();
  assert.equal(await score.textContent(), edited, 'Scenario link restores the edited seat allocation');
  assert.equal(await scope.inputValue(), '130000');
  assert.equal(await share.inputValue(), '100');
  await view('polls').click();
  await checkTabs('polls');
  await view('simulator').click();
  await map.waitFor();
  assert.equal(await score.textContent(), edited, 'Returning from polls keeps the current scenario');
  await map.locator('[data-e-map-dots="020000"]').click();
  await checkTabs('simulator');
  assert.equal(await scope.inputValue(), '020000', 'A coastal callout opens its constituency editor');
  await page.locator('[data-e27-reset]').click();
  await scope.selectOption('');
  assert.deepEqual(await values(), expected, 'Reset clears all constituency overrides and restores the poll');
  assert.equal(await score.textContent(), before);
  await view('2023').click();
  await checkTabs('2023');
}

export async function checkJoulurahat(page, navigate) {
  await navigate('budget');
  await page.locator('.joulurahat-link').click();
  const field = key => page.locator(`[data-jr-field="${key}"]`);
  await field('year').waitFor();
  await field('year').selectOption('2027');
  await field('compare').selectOption('2026');
  const bar = page.locator('[data-jr-year="2026"]');
  await bar.focus();
  await page.keyboard.press('Enter');
  assert.equal(await bar.getAttribute('aria-pressed'), 'true');
  assert.equal(await field('compare').inputValue(), '2027');
  await page.locator('[data-jr-group="31"]').click();
  await field('measure').selectOption('share');
  await page.locator('[data-jr-group="31.10.20"]').click();
  assert.match(await page.locator('.jr-bar').first().innerText(), /%/u);
  await field('q').fill('asfaltointi');
  assert.equal(await field('q').evaluate(input => input === document.activeElement), true);
  await page.locator('[data-jr-list="all"]').click();
  await field('sort').selectOption('asc');
  const hash = new URL(page.url()).hash;
  assert.ok(hash.includes('item=31.10.20') && hash.includes('q=asfaltointi'));
  const download = page.waitForEvent('download');
  await page.locator('[data-export-key="joulurahat"][data-export-format="json"]').click();
  const rows = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.ok(rows.length > 8, 'Export includes results beyond the visible page');
  assert.ok(rows.every((r, i) => r.code === '31.10.20' && /asfaltointi/iu.test(r.target)
    && (!i || r.amount >= rows[i - 1].amount)));
  await page.locator('[data-jr-step="1"]').click();
  assert.equal(await page.locator('.jr-list').getAttribute('start'), '9');
  await navigate('budget');
  await navigate(hash.slice(2));
  assert.equal(await field('q').inputValue(), 'asfaltointi');
  assert.equal(await field('measure').inputValue(), 'share');
  await field('q').fill('zzzz-unmatched');
  assert.equal(await page.locator('.jr-list').count(), 0);
  await page.locator('.jr-records [data-jr-clear]').click();
  assert.equal(await field('branch').inputValue(), '');
  await page.locator('[data-jr-list="year"]').click();
  await page.locator('.jr-list a[href^="#/budget/"]').first().click();
  await page.locator('.budget-item-metrics').waitFor();
}

export async function checkNewPages(page,navigate) {
  await checkJoulurahat(page, navigate);
  const budget=JSON.parse(await readFile(new URL('../data/budget.json',import.meta.url),'utf8'));
  const programmes=JSON.parse(await readFile(new URL('../data/programmes.json',import.meta.url),'utf8'));
  const latest=budget.years.at(-1), type='expense';
  await navigate('budget');
  assert.ok(await page.locator('.budget-map-key li').count(),'The default budget route resolves to the latest year');
  await page.locator('[data-budget-metric="budget"]').click();
  await page.locator('[data-budget-view="map"]').click();
  await page.locator('[data-budget-search]').fill('');
  await page.locator('[data-budget-year]').selectOption(String(latest.year));
  const refine=page.locator('[data-budget-refine]');
  if(!await refine.evaluate(element=>element.open))await refine.locator(':scope > summary').click();
  await page.locator('[data-collection="budget"] [data-tool-clear]').click();
  async function checkVisibleBudgetNames(items,prefix) {
    assert.equal(await page.locator('.budget-map-key li').count(),items.length);
    for(const item of items) {
      const label=page.locator(`.budget-map-key a[href="${prefix}/${item.code}"] strong`);
      assert.equal((await label.innerText()).toLocaleLowerCase('fi'),item.name.fi.toLocaleLowerCase('fi'));
      assert.equal(await label.evaluate(element=>{const style=getComputedStyle(element);return style.textOverflow!=='ellipsis'&&style.webkitLineClamp==='none'}),true,'Full item names remain readable without hover');
    }
  }
  await checkVisibleBudgetNames(latest.expense,`#/budget/${latest.year}/${type}`);
  const compactHref=await page.locator('.budget-tile.compact').first().getAttribute('href');
  assert.ok(compactHref,'The fixture includes a tiny budget item');
  const compactName=page.locator(`.budget-map-key a[href="${compactHref}"]`);
  await compactName.focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('main').getAttribute('data-route'),compactHref);
  assert.equal(await page.locator('#budget-explorer-title').evaluate(element=>element===document.activeElement),true);
  await page.locator('.budget-back').first().click();
  const main=latest.expense.find(x=>x.children?.some(y=>y.children?.length));
  const chapter=main.children.find(x=>x.children?.length),moment=chapter.children[0];
  await page.locator(`a.budget-tile[href="#/budget/${latest.year}/${type}/${main.code}"]`).click();
  assert.equal(await page.locator('main').getAttribute('data-route'),`#/budget/${latest.year}/${type}/${main.code}`);
  assert.equal(await page.locator('#budget-explorer-title').evaluate(element=>element===document.activeElement),true);
  const localBack=page.locator('.budget-results-navigation:not(.budget-bottom-navigation) .budget-back');
  const backBox=await localBack.boundingBox(),mapBox=await page.locator('.budget-map-layout').boundingBox();
  assert.ok(backBox&&mapBox&&mapBox.y-(backBox.y+backBox.height)<80,'Back navigation is directly beside the budget chart');
  await checkVisibleBudgetNames(main.children,`#/budget/${latest.year}/${type}/${main.code}`);
  await page.locator('[data-budget-table] > summary').click();
  await page.locator(`.budget-detail-table a[href="#/budget/${latest.year}/${type}/${main.code}/${chapter.code}"]`).click();
  await page.locator('[data-budget-table] > summary').click();
  await page.locator(`.budget-detail-table a[href="#/budget/${latest.year}/${type}/${main.code}/${chapter.code}/${moment.code}"]`).click();
  assert.equal((await page.locator('.budget-explorer-head h2').innerText()).toLocaleLowerCase('fi'),moment.name.fi.toLocaleLowerCase('fi'));
  assert.match(await page.locator('.budget-explorer-head').innerText(),/tarkin taso/);
  assert.equal(await page.locator('.budget-item-metrics > div').count(),3);
  assert.equal(await page.locator('[data-budget-view], [data-budget-tools], [data-budget-compare]').count(),0,'Leaf items show their figures without irrelevant chart controls');
  assert.equal(await page.locator('[data-budget-refine][data-filter-panel="budget"]').count(),1,'Leaf search keeps the same disclosure as search results');
  await openFilterPanels(page);
  assert.ok(await page.locator('[data-budget-search]').isVisible());
  await page.locator('.budget-back').first().click();
  assert.equal(await page.locator('main').getAttribute('data-route'),`#/budget/${latest.year}/${type}/${main.code}/${chapter.code}`);
  await page.goBack();
  await page.waitForFunction(expected=>location.hash===expected&&document.querySelector('main')?.dataset.route===expected&&document.querySelector('main')?.getAttribute('aria-busy')==='false',`#/budget/${latest.year}/${type}/${main.code}/${chapter.code}/${moment.code}`);
  assert.match(page.url(),new RegExp(`${moment.code}$`));
  await navigate(`budget/${latest.year}/expense/missing`);assert.match(await page.locator('.empty').innerText(),/ei löytynyt/);
  await navigate('budget');await page.locator('[data-budget-year]').selectOption(String(latest.year));
  await page.locator('[data-budget-view="bars"]').click();assert.ok(await page.locator('.budget-bars a').count());assert.equal(await page.locator('.budget-treemap').count(),0);
  await page.locator('[data-budget-compare]').check();assert.equal(await page.locator('.budget-detail-table th').count(),4);
  await page.locator('[data-budget-metric="actual"]').click();
  if(latest.latestMonth!==budget.years.at(-2).latestMonth)assert.match(await page.locator('main').innerText(),/eri määrän kuukausia/);
  await page.locator('[data-budget-compare]').uncheck();await page.locator('[data-budget-metric="budget"]').click();await page.locator('[data-budget-view="map"]').click();
  await page.locator('[data-budget-view="table"]').click();
  assert.ok(await page.locator('.budget-detail-table').isVisible());
  const dotted=moment.code.match(/.{1,2}/g).join('.');
  await page.locator('[data-budget-search]').fill(dotted);
  assert.equal(await page.locator('.budget-detail-table tbody tr').count(),1);
  assert.equal(await page.locator('[data-budget-search]').evaluate(el=>el===document.activeElement),true);
  await page.locator('[data-budget-search-scope]').selectOption('level');
  assert.equal(await page.locator('.budget-detail-table tbody tr').count(),0);
  await page.locator('[data-budget-search-scope]').selectOption('all');
  assert.equal(await page.locator('.budget-detail-table tbody tr').count(),1);
  const budgetDownload=page.waitForEvent('download');
  await page.locator('[data-export-key="budget"][data-export-format="json"]').click();
  const result=JSON.parse(await readFile(await (await budgetDownload).path(),'utf8'));
  assert.equal(result[0].path,[main.code,chapter.code,moment.code].join('/'));
  assert.equal(result[0].budget,moment.budget);assert.equal(result[0].actualThroughMonth,latest.latestMonth);
  await page.locator('[data-budget-clear-search]').click();
  assert.equal(await page.locator('[data-budget-search]').inputValue(),'');
  assert.equal(await page.locator('[data-budget-search]').evaluate(element=>element===document.activeElement),true);
  await page.locator('[data-budget-search]').fill('zzzz-no-matching-budget-item');
  assert.ok(await page.locator('.empty').isVisible());
  await page.locator('[data-budget-reset]').first().click();
  assert.equal(await page.locator('[data-budget-search]').inputValue(),'');
  assert.equal(await page.locator('.budget-detail-table tbody tr').count(),latest.expense.length);
  await openFilterPanels(page);
  await page.locator('[data-budget-search]').fill(dotted);
  await page.locator('[data-budget-search]').press('Escape');
  assert.equal(await page.locator('[data-budget-search]').inputValue(),'');
  await page.locator('[data-budget-search]').fill(dotted);
  await page.setViewportSize({width:320,height:740});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.locator('.budget-detail-table a').click();
  assert.equal(await page.locator('.budget-item-metrics > div').count(),3);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await navigate('budget');await page.locator('[data-budget-view="map"]').click();
  await checkVisibleBudgetNames(latest.expense,`#/budget/${latest.year}/${type}`);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.setViewportSize({width:1440,height:1000});
  await navigate('programmes');assert.equal(await page.locator('.programme-card').count(),programmes.parties.length);
  await page.locator('[data-programme-language]').selectOption('SV');
  assert.equal(await page.locator('.programme-card li').count(),programmes.parties.flatMap(p=>p.programmes).filter(p=>p.language==='SV').length);
  await page.locator('[data-programme-query]').fill('zzzz-no-matching');assert.equal(await page.locator('.programme-card').count(),0);
  await page.locator('[data-programme-query]').fill('');await page.locator('[data-programme-language]').selectOption('all');
  await page.locator('[data-programme-type]').selectOption('vaaliohjelma');
  assert.equal(await page.locator('.programme-card li').count(),programmes.parties.flatMap(p=>p.programmes).filter(p=>p.type==='vaaliohjelma').length);
  await page.locator('[data-programme-type]').selectOption('all');
  console.log('Budget visible names, tiny-item keyboard navigation, nearby back control, all drill-down levels, history, search resets, bars, actual-period safeguards and programme filters passed.');
}

export async function checkQuizFocus(page, navigate) {
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 390 });
  const originalSize = await page.evaluate(() => {
    const root = document.documentElement;
    const size = root.style.fontSize;
    root.style.fontSize = '150%';
    return size;
  });
  try {
    await navigate('games/political-quiz');
    const quiz = page.locator('.game-quiz');
    async function checkFocus(step) {
      const visible = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const target = document.activeElement;
        if (!target.closest('.game-quiz')) return true;
        const header = document.querySelector('.site-header');
        return target.getBoundingClientRect().top + 1 >= header.getBoundingClientRect().bottom;
      });
      assert(visible, `Quiz focus stays below the header at 320 × 390: ${step}`);
    }
    for (let question = 1; question <= 24; question++) {
      await quiz.locator('.game-option').last().click();
      await quiz.locator('button[type="submit"]').click();
      await checkFocus(`feedback ${question}`);
      await page.keyboard.press('Tab');
      await checkFocus(`source ${question}`);
      await page.keyboard.press('Shift+Tab');
      await quiz.locator('[data-quiz-next]').click();
      await checkFocus(`after question ${question}`);
      for (let tab = 0; tab < 3; tab++) {
        await page.keyboard.press('Tab');
        await checkFocus(`Tab ${tab + 1} after question ${question}`);
      }
    }
    await quiz.locator('[data-quiz-restart]').click();
  } finally {
    await page.evaluate(size => { document.documentElement.style.fontSize = size; }, originalSize);
    await page.setViewportSize(viewport);
  }
  console.log('Quiz feedback, links and controls stay visible with the keyboard on a short mobile screen.');
}
