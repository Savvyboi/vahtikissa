import { openFilterPanels } from './browser-filter-checks.mjs';
import assert from 'node:assert/strict';
import { followPrimaryNavigation, openPrimaryNavigationFor } from './browser-navigation-checks.mjs';

export async function checkUI(page, navigate, data) {
  let fields = 0, links = 0;
  const valid = {
    votes:new Set(data.votes.map(item=>item.id)), members:new Set(data.members.map(item=>item.id)),
    parties:new Set(data.parties.map(item=>item.code)), sessions:new Set(data.sessions.map(item=>item.id)),
    legislation:new Set(data.legislation.map(item=>item.id)),
    tools:new Set(['vote-match','reports','downloads','promise-index','budget-game']),
    games:new Set(['triathlon','political-quiz','weekly-quiz','budget-challenge'])
  };
  const routes = ['overview','votes','members','parties','programmes','sessions','speeches','legislation','stories','budget','elections','influence','about','tools','games',
    `members/${data.members[0].id}`,`votes/${encodeURIComponent(data.votes[0].id)}`,`parties/${data.parties[0].code}`,`sessions/${data.sessions[0].id}`,`legislation/${encodeURIComponent(data.legislation.find(item=>item.voteIds.length).id)}`];
  async function inspectFields() {
    // Open each filter panel so the fields are exercised through visible controls.
    for (const summary of await page.locator('main details > summary').all()) {
      if (await summary.isVisible() && !await summary.evaluate(e=>e.parentElement.open)) await summary.click();
    }
    const controls = await page.locator('main input:not([type="checkbox"]), main select').evaluateAll(elements=>elements.map(element=>{
      const collection=element.closest('[data-collection]');
      const facet=element.closest('[data-facet]');
      const attrs=[...element.attributes].filter(a=>a.name.startsWith('data-')).map(a=>`[${a.name}="${CSS.escape(a.value)}"]`).join('');
      const selector=element.id?`#${CSS.escape(element.id)}`:`${collection?`[data-collection="${collection.dataset.collection}"] `:''}${facet?`[data-facet="${facet.dataset.facet}"] `:''}${element.tagName.toLowerCase()}${attrs}`;
      return {selector,type:element.type,value:element.value,options:element.tagName==='SELECT'?[...element.options].filter(o=>!o.disabled).map(o=>o.value):null};
    }));
    for(const control of controls) {
      const input=page.locator('main').locator(control.selector).first();
      if(!await input.count()||!await input.isVisible())continue;
      if(control.options) {
        // All sorting choices; a representative choice for long data-driven lists.
        const options=control.options.length<=15?control.options:control.options.slice(0,2);
        for(const value of options){await input.selectOption(value);assert.equal(await input.inputValue(),value);fields++;}
        if(await input.count())await input.selectOption(control.value);
      } else {
        const value=control.type==='date'?'2024-01-01':control.type==='number'?'0':'zzzz-no-matching-record';
        await input.fill(value); if(['date','number'].includes(control.type))await input.press('Tab');
        assert.equal(await input.inputValue(),value); fields++;
        await input.fill(control.value); if(['date','number'].includes(control.type))await input.press('Tab');
      }
    }
    for(const facet of await page.locator('main [data-facet]').all()) {
      const include=facet.locator('[data-selection="include"]').first(),exclude=facet.locator('[data-selection="exclude"]').first();
      if(!await include.count()||!await include.isVisible())continue;
      await include.check();assert.equal(await include.isChecked(),true);
      await exclude.check();assert.equal(await include.isChecked(),false);assert.equal(await exclude.isChecked(),true);
      await exclude.uncheck();fields+=2;
    }
    for(const clear of await page.locator('main [data-tool-clear]').all())await clear.click();
    const hrefs=await page.locator('a[href]').evaluateAll(elements=>elements.map(e=>e.getAttribute('href')));
    for(const link of hrefs){
      assert.ok(link && !/^javascript:/i.test(link));links++;
      if(!link.startsWith('#/'))continue;
      const [route,...parts]=link.slice(2).split('?')[0].split('/');
      assert.ok([...routes.map(item=>item.split('/')[0]),'speeches','following','meps','relationships','analyysi','valiokunnat','muutosloki','rahoitus','eu-asiat','valmistelussa','organisaatio','perustuslaki','kansalaisaloitteet'].includes(route),`Unknown route ${link}`);
      if(parts.length&&valid[route])assert.ok(valid[route].has(decodeURIComponent(parts.join('/'))),`Missing route target ${link}`);
    }
  }
  for(const route of routes){await navigate(route);await inspectFields();console.log(`Fields and route targets passed: ${route}`);}
  for(const tab of ['parties','candidates']){await navigate('elections');await page.locator(`[data-election-tab="${tab}"]`).click();await inspectFields();}
  for(const tab of ['gifts','interests','lobbying']){await navigate('influence');await page.locator(`[data-influence-tab="${tab}"]`).click();await inspectFields();}

  // Every member image must decode, including lazy images below the viewport.
  await navigate('members');await openFilterPanels(page);await page.locator('[data-member-query]').fill('');
  if(!await page.locator('[data-member-party]').isVisible())await page.locator('[data-member-party]').evaluate(e=>e.closest('details').open=true);
  await page.locator('[data-member-party]').selectOption('all');
  assert.equal(await page.locator('.member-portrait').count(),data.members.length);
  const broken=await page.locator('.member-portrait').evaluateAll(async elements=>{
    return (await Promise.all(elements.map(async img=>{img.loading='eager';try{await img.decode();return img.naturalWidth?null:img.src}catch{return img.src}}))).filter(Boolean);
  });
  assert.deepEqual(broken,[]);

  await checkPrimaryNavigation(page);
  await page.setViewportSize({width:1440,height:1000});
  assert.ok(await page.locator('.search-button').isVisible());
  assert.match(await page.locator('.search-button').getAttribute('aria-keyshortcuts'), /Control\+k/);
  assert.ok(await page.locator('.search-button kbd').isVisible());
  await page.keyboard.press('Control+k');
  await page.locator('#global-search').fill(data.members[0].lastName);
  await page.locator('.search-results a').first().waitFor();
  await page.locator('.search-results a').first().click();
  assert.equal(await page.locator('.search-panel').isVisible(),false);
  for(const theme of ['light','dark','contrast']){
    await page.locator('.theme-select').selectOption(theme);
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
    assert.ok((await page.locator('.theme-control').boundingBox()).width<=40);
  }
  await page.reload();await page.locator('main[aria-busy="false"] h1').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'contrast');
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  await page.locator('.theme-select').selectOption('light');await page.locator('.language-select').selectOption('fi');
  console.log(`${fields} filter interactions; ${links} rendered links; ${data.members.length} decoded portraits; all primary menu routes at 10 phone/tablet/desktop sizes in Finnish, Swedish and English passed.`);
}

/** Exercise the grouped sidebar and drawer independently of collection/filter checks. */
export async function checkPrimaryNavigation(page) {
  const primaryRoutes=['overview','following','meps','votes','sessions','legislation','stories','speeches','tools','games','members','parties','programmes','election2027','elections','campaign-finance','budget','influence','relationships'];
  const nav=page.locator('#main-navigation');
  const viewports=[{width:320,height:568},{width:375,height:667},{width:390,height:844},
    {width:844,height:390},{width:1024,height:768},{width:1180,height:820},
    {width:1280,height:800},{width:1400,height:900},{width:1440,height:1000},{width:1920,height:1080}];
  for(const language of ['fi','sv','en']) {
    await page.locator('.language-select').selectOption(language);
    assert.equal(await page.locator('html').getAttribute('lang'),language);
    for(const viewport of viewports) {
      await page.setViewportSize(viewport);
      // Resize can enqueue a media-query menu close. Let it finish before
      // opening the menu, so the assertion measures the stable viewport.
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const menu=page.locator('.menu-button'),mobile=await menu.isVisible();
      if (viewport.width <= 390) {
        const header = await page.locator('.site-header').evaluate(node => [...node.children].map(control => ({
          top: control.offsetTop, width: control.offsetWidth, height: control.offsetHeight
        })));
        assert.equal(new Set(header.map(control => control.top)).size, 2, language + ' header uses two rows');
        assert.ok(header.every(control => control.width >= 44 && control.height >= 44), language + ' mobile header touch targets');
      }
      if(mobile){
        await menu.focus();await page.keyboard.press('Enter');
        assert.equal(await menu.getAttribute('aria-expanded'),'true');
        assert.equal(await nav.locator('a').first().evaluate(element=>element===document.activeElement),true);
      }
      assert.deepEqual(await nav.locator('a[data-page]').evaluateAll(items=>items.map(item=>item.dataset.page)),
        primaryRoutes,'Every primary view has a direct menu link');
      assert.deepEqual(await nav.locator('details').evaluateAll(groups=>groups.map(group=>[group.dataset.navGroup,[...group.querySelectorAll('a')].map(link=>link.dataset.page)])),
        [['parliament',['votes','sessions','legislation','stories','speeches','tools','games']],['people',['members','parties','programmes','election2027','elections','campaign-finance']],['power',['budget','influence','relationships']]]);
      assert.equal(await nav.locator('a[data-page] small').count(),primaryRoutes.length,'Every page has a description');
      await page.waitForFunction(() => {
        const icons = [...document.querySelectorAll('#main-navigation .nav-item-icon')];
        const visible = icons.filter(icon => icon.getClientRects().length);
        return visible.length > 0 && visible.every(icon => icon.getBBox().width > 0);
      });
      const controls = await nav.locator('a[data-page]:visible, summary:visible').evaluateAll(items => items.map(control => {
        const icon = control.querySelector('.nav-item-icon');
        const copy = control.querySelector('.nav-item-copy');
        const { left, right, height } = control.getBoundingClientRect();
        return {
          label: copy?.textContent.trim(),
          left, right, height,
          iconFits: icon && copy && icon.getBoundingClientRect().right <= copy.getBoundingClientRect().left,
          iconIsDecorative: icon?.getAttribute('aria-hidden') === 'true' && icon.getAttribute('focusable') === 'false'
        };
      }));
      for (const { label, left, right, height, iconFits, iconIsDecorative } of controls) {
        const location = `${language} / ${viewport.width}px / ${label}`;
        assert.ok(left >= 0 && right <= viewport.width + 1 && height >= 44, `${location}: control fits and is touch sized`);
        assert.ok(iconFits && iconIsDecorative, `${location}: decorative icon fits beside its label`);
      }
      if(mobile){
        const category=nav.locator('[data-nav-group="power"]');
        const summary=category.locator('summary');
        const wasOpen=await category.evaluate(details=>details.open);
        await summary.focus();await page.keyboard.press('Space');
        assert.equal(await category.evaluate(details=>details.open),!wasOpen,'Space toggles a category');
        await page.keyboard.press('Escape');
        assert.equal(await menu.getAttribute('aria-expanded'),'false');
        assert.equal(await menu.evaluate(element=>element===document.activeElement),true);
        assert.equal(await nav.isVisible(),false);
      }
      await (await openPrimaryNavigationFor(page,'members')).focus();await page.keyboard.press('Enter');
      await page.waitForFunction(()=>document.querySelector('main')?.dataset.route==='#/members'&&document.querySelector('main')?.getAttribute('aria-busy')==='false');
      assert.equal(await page.locator('main').evaluate(element=>element===document.activeElement),true);
      assert.equal(await menu.getAttribute('aria-expanded'),'false');
      for(const route of primaryRoutes) {
        if(route==='votes'){
          await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
          assert.ok(await page.evaluate(()=>scrollY>0),'The previous long page can be scrolled');
        }
        await followPrimaryNavigation(page,route);
        assert.equal(await menu.getAttribute('aria-expanded'),'false');
        const selected=nav.locator(`[data-page="${route}"][aria-current="page"]`);
        assert.equal(await selected.count(),1);
        assert.equal(await page.locator('main').getAttribute('data-route'),await selected.getAttribute('href'));
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
        assert.equal(overflow,false,language+' / '+viewport.width+' / '+route+' horizontal overflow');
      }
      console.log(`Grouped menu passed: ${language} / ${viewport.width}x${viewport.height} / ${mobile?'drawer':'sidebar'}`);
    }
  }
}
