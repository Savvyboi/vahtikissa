import { selectSetting } from './browser-settings.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const url=process.env.BROWSER_TEST_URL||'http://localhost:4257';
const server=process.env.BROWSER_TEST_URL?null:spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4257'},stdio:'inherit',windowsHide:true});
let browser;
try {
  let ready = false;
  for(let i=0;i<1200;i++){
    try { if ((await fetch(url)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve=>setTimeout(resolve,300));
  }
  assert.ok(ready, "The preview server starts after the data build");
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='warning')console.warn(msg.text());});
  page.setDefaultTimeout(7500);
  const el=key=>page.locator('.nd '+key).first();
  const click=key=>el(key).click();
  const close=async()=>{await el('dialog[open] [data-content] h2').waitFor();await page.keyboard.press('Escape');};
  await page.goto(url+'/?view=full#/relationships');
  await el('[data-bar]').waitFor();
  assert.equal(await page.locator('.nd [data-mode]').count(),3);
  assert.equal(await page.locator('.nd canvas').count(),0);
  const sum=await el('.nd-summary').innerText();
  await click('[data-bar]');
  assert.notEqual(await el('.nd-summary').innerText(),sum);
  await click('[data-clear]');
  await click('[data-flow]');
  await click('.nd-flow summary');
  await click('[data-line]');
  await close();
  await click('[data-record]');
  await el('dialog .civic-source').waitFor();
  await close();
  await click('[data-story="0"]');
  assert.equal(await page.locator('.nd-ranking [data-bar]').count(),15);
  await click('[data-story="1"]');
  await el('[data-record]').waitFor();
  await click('[data-mode="1"]');
  await click('[data-cell]');
  await el('dialog .civic-source').waitFor();
  await close();
  const cells=await page.locator('[data-cell]').count();
  await el('input[type=range]').fill('90');
  assert.ok(await page.locator('[data-cell]').count()<cells);
  await click('[data-story="2"]');
  await click('[data-opposition]');
  await close();
  await click('[data-mode="2"]');
  for(const kind of ['m','p','c','o']){
    const option=await el('select option[value^="'+kind+'"]').getAttribute('value');
    await el('select').selectOption(option);
    await el('[data-hops]').selectOption('2');
    assert.ok(await page.locator('[data-node]').count()<=40);
    await click('[data-node]');
    await close();
  }
  await click('[data-story="3"]');
  await click('[data-mentions]');
  await el('dialog a[href^="#/speeches/"]').waitFor({state:'attached'});
  await close();
  for(const lang of ['sv','en']){
    await page.setViewportSize({width:360,height:800});
    await selectSetting(page,'.language-select',lang);
    await el('[data-bar]').waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  }
  assert.deepEqual(errors,[]);
  console.log('Network dashboard, stories, cross-filters, inspector, language and mobile checks passed.');
} finally {
  await browser?.close();
  server?.kill();
}
