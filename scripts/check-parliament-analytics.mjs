import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const port = process.env.ANALYTICS_TEST_PORT || '4268';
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
  const core = await (await fetch(url + '/data/parliament/core.json')).json();
  const minister = core.members.find(member => member.attendance.is_minister);
  const speaker = core.members.find(member => member.attendance.is_speaker);
  const night = core.votes.find(vote => vote.anomaly?.flags.includes('LATE_NIGHT'));
  browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}) });
  for (const [view, width] of [['full', 1440], ['simple', 390]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const ready = route => page.locator(`main[data-route="#/${route}"][aria-busy="false"] h1`).waitFor();
    const visit = async route => {
      await page.goto(`${url}/?view=${view}#/${route}`);
      await ready(route);
    };
    const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), page.url());
    await visit('members');
    if (view === 'full') {
      const sort = page.locator('[data-collection="members"] [data-tool="sort"]');
      await sort.evaluate(el => { for (let p = el.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true; });
      await sort.selectOption('participation');
      const rows = page.locator('[data-list] tbody tr');
      const officers = core.members.filter(m => m.attendance.is_minister || m.attendance.is_speaker);
      assert.equal(await rows.count(), core.members.length - officers.length);
      await page.locator('.attendance-filter input').check();
      assert.equal(await rows.count(), core.members.length);
      await visit('parties/' + minister.party);
      const partySort = page.locator('[data-collection="party-members"] [data-tool="sort"]');
      await partySort.evaluate(el => { for (let p = el.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true; });
      await partySort.selectOption('participation');
      const party = core.members.filter(m => m.party === minister.party);
      const partyRows = page.locator('main tbody tr');
      assert.equal(await partyRows.count(),party.filter(m=>!officers.includes(m)).length);
      await page.locator('.attendance-filter input').check();
      assert.equal(await partyRows.count(),party.length);
      await partyRows.locator('.attendance-role').first().waitFor();
      await visit('members');
    }
    await page.locator('[data-ideology-link]').click();
    await ready('analyysi/ideologia');
    await fits();
    assert.ok(await page.locator('[data-ideology-point]').count() > 0);
    await page.locator('[data-ideology-bloc]').selectOption('government');
    assert.ok(await page.locator('.ideology-point-hidden').count() > 0);
    await page.locator('[data-ideology-bloc]').selectOption('all');
    await page.locator('[data-ideology-search]').fill(minister.firstName + ' ' + minister.lastName);
    await page.locator('[data-ideology-select]').selectOption(minister.id);
    await page.locator('[data-ideology-detail] [data-ideology-member-link]').first().click();
    await ready('members/' + minister.id);
    await page.locator('.attendance-note').waitFor();
    if (view === 'full') {
      const summary = await page.locator('.member-metrics dd').first().innerText();
      assert.ok(summary.includes(minister.attendance.attendance_pct+'%'));
      assert.ok(summary.includes(String(minister.attendance.attendance_votes)));
    }
    await page.locator('[data-member-jump="member-analysis"]').click();
    await page.locator('.ideology-profile').waitFor();
    await page.locator('.rhetoric-profile .rhetoric-chart').first().waitFor();
    await page.locator('.rhetoric-comparison > summary').click();
    await page.locator('.rhetoric-month-table > summary').first().click();
    await fits();
    if (speaker) {
      await visit('members/' + speaker.id);
      assert.match(await page.locator('.attendance-note').innerText(), /Puhemies/i);
    }
    if (night) {
      await visit('votes/' + night.id);
      assert.match(await page.locator('.vote-flags').first().innerText(), /Yöäänestys/);
    }
    await fits();
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`Analytics passed in ${view} view at ${width}px`);
  }
} finally {
  await browser?.close();
  server?.kill();
}
