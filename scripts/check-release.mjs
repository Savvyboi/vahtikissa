import { selectSetting } from './browser-settings.mjs';
import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
const require=createRequire(import.meta.url);
const port=process.env.RELEASE_TEST_PORT||'4198',url=process.env.BROWSER_TEST_URL||`http://localhost:${port}`;
const server=process.env.BROWSER_TEST_URL?null:spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:port},stdio:'ignore',windowsHide:true});
const data=JSON.parse(await readFile(new URL('../data/parliament.json',import.meta.url),'utf8'));
let browser;
try {
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,100));}
  browser=await chromium.launch({headless:true,...(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{})});
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.stack||error.message));
  const ready=()=>page.locator('main[aria-busy="false"] h1').waitFor();
  const visit=async(route,view='full')=>{
    await page.goto(`${url}/?view=${view}#/${route}`);
    await page.waitForFunction(({route,view})=>{const main=document.querySelector('main');return main?.dataset.route==='#/'+route&&main.dataset.view===view&&main.getAttribute('aria-busy')==='false'&&main.querySelector('h1');},{route,view});
    assert.equal(await page.locator('.load-error').count(),0,view+' '+route+' loads successfully');
  };
  const audit=async label=>{
    await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    const violations=await page.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})));
    assert.deepEqual(violations,[],label);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,label+' overflow');
  };
  const themeSelect=page.locator('.theme-select');
  const activeTheme=()=>page.locator('html').getAttribute('data-theme');
  const recentTools=['tools','tools/vote-match','tools/reports','tools/downloads','tools/promise-index','tools/budget-game'];
  await page.emulateMedia({colorScheme:'dark'});
  const appURL=target=>target.pathname==='/app.js';
  const blockApp=route=>route.abort();
  await page.route(appURL,blockApp);
  await page.goto(url);
  assert.equal(await activeTheme(),'art-dark','Novus follows the device before the app loads');
  await page.unroute(appURL,blockApp);
  await visit('overview');
  assert.equal(await themeSelect.inputValue(),'system');
  assert.equal(await activeTheme(),'art-dark');
  assert.equal(await page.evaluate(()=>localStorage.getItem('vahtikissa-theme')),null,'The default does not store a fixed theme');
  await page.emulateMedia({colorScheme:'light'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='art');
  await audit('Light Novus system default');
  await selectSetting(page,'.theme-select','light');
  await page.emulateMedia({colorScheme:'dark'});
  await page.reload();
  await ready();
  assert.equal(await activeTheme(),'light','An explicit choice survives both a device change and reload');
  await selectSetting(page,'.theme-select','system');
  assert.equal(await activeTheme(),'art-dark','Selecting Automatic restores device matching');
  await page.reload();
  await ready();
  assert.equal(await themeSelect.inputValue(),'system','Selecting Automatic survives reload');
  await audit('Dark Novus system default');
  for (const [theme, scheme] of [['brutalist', 'light'], ['brutalist-dark', 'dark']]) {
    await selectSetting(page,'.theme-select',theme);
    await audit('Brutalism homepage / ' + scheme);
    assert.equal(await page.locator('html').evaluate(node => getComputedStyle(node).colorScheme), scheme);
    await page.setViewportSize({width:320,height:740});
    await audit('Brutalism homepage / 320px / ' + scheme);
    await page.setViewportSize({width:1440,height:1000});
    await page.route(appURL,blockApp);
    await page.reload();
    assert.equal(await activeTheme(),theme,'An explicit Brutalism choice applies before the app loads');
    await page.unroute(appURL,blockApp);
    await page.reload();
    await ready();
    assert.equal(await themeSelect.inputValue(),theme,'The picker retains the choice after reload');
    for (const [view, width] of [['full', 1440], ['simple', 320]]) {
      await page.setViewportSize({width,height:930});
      for (const route of recentTools) {
        await visit(route,view);
        assert.equal(await activeTheme(),theme,route+' uses the saved theme');
        const masthead=page.locator('main :is(.page-head,.participation-header)').first();
        assert.ok(await masthead.evaluate(node=>parseFloat(getComputedStyle(node).borderBlockStartWidth)>=4),route+' uses the Brutalism masthead');
        await audit(`${view} / ${width}px / ${theme} / ${route}`);
        if (width===320 && route==='tools/vote-match') {
          await page.addStyleTag({content:'.participation-question h2 { font-family: monospace !important; }'});
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'Long official vote titles fit wider fonts at 320px');
        }
      }
    }
    await page.setViewportSize({width:1440,height:1000});
    await visit('overview');
  }
  await page.evaluate(()=>localStorage.setItem('vahtikissa-theme','invalid-theme'));
  await page.reload();
  await ready();
  assert.equal(await themeSelect.inputValue(),'system','Unknown stored themes fall back to Automatic');
  await page.emulateMedia({colorScheme:'light'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='art');
  const unavailableAnalytics=route=>route.abort();
  await page.route('**/data/speech-analytics.json',unavailableAnalytics);
  await visit('speeches');
  await page.locator('#speech-list-heading').waitFor();
  await page.locator('[data-list] .speech').first().waitFor();
  await audit('Speech results retain heading order without analytics');
  await page.unroute('**/data/speech-analytics.json',unavailableAnalytics);
  const routes=['overview','votes','members','parties','sessions','speeches','legislation','budget','elections','influence','programmes',`members/${data.members[0].id}`,`sessions/${data.sessions[0].id}`,`parties/${data.parties[0].code}`];
  for(const view of ['full','simple']) {
    for(const route of routes) {
      await visit(route,view);
      const panels=page.locator('[data-filter-panel]');
      if(['votes','members','speeches','legislation','budget','elections','programmes'].includes(route))assert.ok(await panels.count(),`${view} ${route} has collapsed advanced controls`);
      if(route==='influence'){
        for(const selector of ['[data-influence-common="query"]','[data-influence-common="period"]','[data-influence-order]','[data-influence-min]'])assert.equal(await page.locator(selector).isVisible(),true,`${view} influence exposes common tasks`);
      }
      for(const panel of await panels.all()) {
        assert.equal(await panel.evaluate(p=>p.open),false,`${view} ${route} starts collapsed`);
        for(const control of await panel.locator('input:not([type="hidden"]), select').all())assert.equal(await control.isVisible(),false,`${view} ${route} hides fields`);
      }
    }
  }
  const debate=data.sessions.find(session=>!session.voteIds.length&&session.speechCount);
  assert.ok(debate,'Debate-only sessions must be present in the published snapshot');
  for(const view of ['full','simple']) {
    await visit('sessions/'+debate.id,view);
    const speechLinks=page.locator('.session-speeches a[href^="#/speeches/"]');
    assert.equal(await speechLinks.evaluateAll(links=>new Set(links.map(link=>link.hash)).size),view==='simple'?Math.min(20,debate.speechCount):debate.speechCount,'Session speeches remain accessible without votes');
    assert.equal(await page.locator('.data-freshness time').count(),3,'Refresh, vote and speech dates are distinct');
    const route=(await speechLinks.first().getAttribute('href')).slice(2);
    await visit(route,view);
    assert.ok(await page.locator(view==='simple'?'.easy-transcript':'.speech').count(),'A session speech opens successfully');
  }
  await mkdir(new URL('../.hermes-tmp.release/',import.meta.url),{recursive:true});
  for(const view of ['full','simple']) {
    await visit('members',view);
    const search=page.locator(view==='full'?'[data-member-query]':'[data-easy-filter="query"]');
    const panel=page.locator('details[data-filter-panel]').first(),summary=panel.locator(':scope > summary');
    if (view === 'full') assert.ok(await search.isVisible());
    await summary.focus();await page.keyboard.press('Space');
    assert.equal(await panel.evaluate(p=>p.open),true,'Space opens the disclosure');
    await search.fill('zzzz-no-matching-member');
    assert.equal(await search.evaluate(e=>e===document.activeElement),true,'Typing keeps focus');
    await summary.focus();await page.keyboard.press('Enter');
    assert.equal(await panel.evaluate(p=>p.open),false,'Enter closes the disclosure');
    assert.match(await summary.innerText(),/1/,'Active search remains visible when closed');
    await page.keyboard.press('Tab');
    assert.equal(await search.evaluate(e=>e===document.activeElement),false,'Tab skips collapsed search');
    await summary.click();await search.fill('');
    assert.equal(await search.inputValue(),'');
    await summary.click();
    // Tab can leave the page scrolled partway under the sticky header.
    // Measure both panel states from the same position after each layout change.
    const auditMembers=async label=>{
      await page.evaluate(async()=>{
        await document.fonts.ready;
        window.scrollTo({top:0,behavior:'instant'});
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      });
      if(view==='simple'){
        const links=await page.locator('.easy-breadcrumb a').evaluateAll(nodes=>{
          const headerBottom=document.querySelector('.site-header').getBoundingClientRect().bottom;
          return nodes.map(node=>{
            const {width,height,top}=node.getBoundingClientRect();
            return width>=24 && height>=44 && top>=headerBottom;
          });
        });
        assert.ok(links.length>=2 && links.every(Boolean),label+' breadcrumb targets clear the header');
      }
      await audit(label);
    };
    for(const theme of ['art','art-dark','brutalist','brutalist-dark','light','dark','contrast']) {
      await selectSetting(page,'.theme-select',theme);
      await auditMembers(`${view} / collapsed / ${theme}`);
      await summary.click();await auditMembers(`${view} / expanded / ${theme}`);await summary.click();
    }
    await selectSetting(page,'.theme-select','light');
    await page.setViewportSize({width:320,height:740});await auditMembers(`${view} / 320px / collapsed`);
    await page.screenshot({path:fileURLToPath(new URL(`../.hermes-tmp.release/${view}-members-mobile.png`,import.meta.url)),fullPage:false});
    await summary.click();await auditMembers(`${view} / 320px / expanded`);
    await page.setViewportSize({width:1440,height:1000});
  }
  // Views which rebuild their markup must retain both disclosure state and focus.
  for(const [route,selector,view] of [['budget','[data-budget-search]','full'],['programmes','[data-programme-query]','full'],['influence','[data-influence-common="query"]','full'],['budget','[data-easy-filter="query"]','simple'],['influence','[data-influence-common="query"]','simple']]) {
    await visit(route,view);
    const input=page.locator(selector).first(),panel=page.locator('details[data-filter-panel]').first();
    if(route!=='influence')await panel.locator(':scope > summary').click();
    await input.fill('zzzz');
    if(route!=='influence')assert.equal(await panel.evaluate(p=>p.open),true,route+' remains open');
    assert.equal(await input.evaluate(e=>e===document.activeElement),true,route+' keeps keyboard focus');
    await input.fill('');
  }
  await visit('votes');await page.screenshot({path:fileURLToPath(new URL('../.hermes-tmp.release/full-votes-desktop.png',import.meta.url)),fullPage:false});
  for(const malformed of ['%','%ZZ','%E0%A4%A']) {
    await visit('members/'+malformed);assert.equal(await page.locator('.load-error').count(),0,'Malformed links show a usable not-found page');
    await page.locator('.brand').first().click();await ready();assert.equal(await page.locator('main').getAttribute('data-route'),'#/overview');
  }
  for(const blocked of ['read','write']) {
    const blockedContext=await browser.newContext({colorScheme:'dark'});
    await blockedContext.addInitScript(mode=>{
      if(mode==='read')Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError');}});
      else Storage.prototype.setItem=function(){throw new DOMException('Full','QuotaExceededError');};
    },blocked);
    const blockedPage=await blockedContext.newPage();
    blockedPage.on('pageerror',error=>errors.push(error.message));
    await blockedPage.goto(`${url}/?view=full#/votes`);await blockedPage.locator('main[aria-busy="false"] h1').waitFor();
    assert.equal(await blockedPage.locator('html').getAttribute('data-theme'),'art-dark','The Novus default works with blocked storage');
    await selectSetting(blockedPage,'.language-select','sv');await selectSetting(blockedPage,'.theme-select','dark');
    await blockedPage.locator('.view-toggle').click();
    await blockedPage.waitForFunction(()=>document.querySelector('main')?.dataset.view==='simple'&&document.querySelector('main')?.getAttribute('aria-busy')==='false');
    assert.equal(await blockedPage.locator('html').getAttribute('lang'),'sv');
    assert.equal(await blockedPage.locator('html').getAttribute('data-theme'),'dark');
    await blockedContext.close();
  }
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('Release regressions passed: visible influence controls, collapsible advanced panels, keyboard control, active counts, rerender focus, themes, mobile, malformed URLs and blocked browser storage.');
} finally {await browser?.close();server?.kill();}
