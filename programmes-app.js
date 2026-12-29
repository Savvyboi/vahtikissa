import { programmeAITags, aiInsightsState, programmeSearchText } from './ai-insights-app.js';
import { foldFilterToolbars } from './filter-panels.js';
const english={'Ohjelmia ei voitu ladata':'The platforms could not be loaded','Tarkista verkkoyhteys ja yritä uudelleen.':'Check your connection and try again.','Yritä uudelleen':'Try again','Puolueohjelmat':'Party platforms','Puolueiden tavoitteet':'Party priorities','Mitä eduskuntapuolueet lupaavat? Tutustu vaali- ja periaateohjelmiin alkuperäisessä lähteessä.':'What do parliamentary parties promise? Read their election platforms and principles in the original source.','Tarkistettu':'Checked','Haku':'Search','Puolue tai ohjelma…':'Party or platform…','Ohjelmatyyppi':'Platform type','Kaikki ohjelmat':'All platforms','Ohjelman kieli':'Document language','Kaikki kielet':'All languages','Vaaliohjelma':'Election platform','Periaate- ja yleisohjelma':'Principles and general platform','Tavoiteohjelma':'Policy platform','edustajaa':'MPs','puoluetta':'parties','ohjelmaa':'platforms','Puolueen toiminta eduskunnassa':'Party activity in Parliament','Ei ohjelmia valituilla rajauksilla.':'No platforms match these filters.','Yhteiskuntatieteellinen tietoarkisto':'Finnish Social Science Data Archive'};
import { fetchJSONWithTimeout } from './app-utils.js';
let data;
const state = { query:'', type:'all', language:'all', party:'all' };
export async function renderProgrammes(root,lang,escapeHTML) {
  const requested=location.hash, L=(fi,sv,en)=>lang==='en'?(en||english[fi]||fi):lang==='sv'?sv:fi, e=escapeHTML;
  try {
    if(!data)data=await fetchJSONWithTimeout('./data/programmes.json');
    if(requested!==location.hash||document.documentElement.lang!==lang||root.dataset.view==='simple')return;
    state.party=new URLSearchParams(requested.split('?')[1]||'').get('party')||'all';
    const unavailable = state.party !== 'all' && !data.parties.some(p => p.code === state.party);
    if (unavailable) state.party = 'all';
    const index = new Map();
    for (const party of data.parties) {
      for (const programme of party.programmes) {
        index.set(programme.id, programmeSearchText(party, programme));
      }
    }
    draw(index, unavailable);
    root.setAttribute('aria-busy','false');
  } catch(error) {
    if(requested!==location.hash||document.documentElement.lang!==lang||root.dataset.view==='simple')return;
    root.setAttribute('aria-busy','false');
    root.innerHTML=`<div class="page"><section class="load-error" role="alert"><h1>${L('Ohjelmia ei voitu ladata','Programmen kunde inte laddas')}</h1><p>${L('Tarkista verkkoyhteys ja yritä uudelleen.','Kontrollera anslutningen och försök igen.')}</p><button data-programme-retry>${L('Yritä uudelleen','Försök igen')}</button></section></div>`;
    root.querySelector('[data-programme-retry]').onclick=()=>{root.setAttribute('aria-busy','true');renderProgrammes(root,lang,e)};
  }
  function draw(index, unavailable) {
    const typeNames={vaaliohjelma:L('Vaaliohjelma','Valprogram'),yleisohjelma:L('Periaate- ja yleisohjelma','Princip- och partiprogram'),tavoiteohjelma:L('Tavoiteohjelma','Målprogram')};
    root.innerHTML=`<div class="page programmes-page"><div class="page-head"><div><div class="eyebrow">${L('Puolueiden tavoitteet','Partiernas mål')} · 2023</div><h1>${L('Puolueohjelmat · vaalit 2023','Partiprogram · valet 2023','Party platforms · 2023 election')}</h1><p class="lead">${L('Mitä eduskuntapuolueet lupaavat? Tutustu vaali- ja periaateohjelmiin alkuperäisessä lähteessä.','Vad lovar riksdagspartierna? Läs val- och principprogrammen i originalkällan.')}</p></div><div class="updated">${L('Tarkistettu','Kontrollerad')} ${new Date(data.metadata.generatedAt).toLocaleDateString(lang==='sv'?'sv-FI':'fi-FI')}</div></div>
    <aside class="civic-note"><p>${L('Ohjelmat ovat Pohtivan Eduskuntavaalit 2023 -kokoelmasta. Mukana ovat vain nykyisessä eduskunnassa edustetut puolueet, joille kokoelmassa on ohjelmia. Ohjelman vuosi ja kieli näkyvät jokaisen linkin yhteydessä. Vanhempi ohjelma ei välttämättä kuvaa puolueen nykyisiä tavoitteita.','Programmen kommer från Pohtivas samling för riksdagsvalet 2023. Endast partier representerade i den nuvarande riksdagen med program i samlingen ingår. År och språk anges vid varje länk. Ett äldre program beskriver inte nödvändigtvis partiets nuvarande mål.','These documents belong to Pohtiva’s 2023 parliamentary election collection. They include older documents and are not presented as the latest platforms. Only currently represented parties with documents in the collection are included. Check each document’s year and language; older programmes may not describe current priorities.')}</p><div class="source-links"><a href="${e(data.metadata.source)}" target="_blank" rel="noreferrer">Pohtiva · ${L('Yhteiskuntatieteellinen tietoarkisto','Finlands samhällsvetenskapliga dataarkiv')} ↗</a></div></aside>
    ${unavailable ? `<p role="status">${L('Valitulle ryhmälle ei ole ohjelmia tässä kokoelmassa. Näytetään kaikki puolueet.', 'Den valda gruppen saknar program i samlingen. Alla partier visas.', 'The selected group has no platforms in this collection. Showing all parties.')}</p>` : ''}
    ${aiInsightsState().loadFailed ? `<p role="status">${L('Teemahaku ei ole käytettävissä. Haku kattaa puolueet ja ohjelmien otsikot.', 'Temasökningen är inte tillgänglig. Du kan söka efter partier och programrubriker.', 'Theme search is unavailable. You can search party names and platform titles.')}</p>` : ''}
    <div class="programme-filters"><label>${L('Puolue','Parti','Party')}<select data-programme-party><option value="all">${L('Kaikki puolueet','Alla partier','All parties')}</option>${data.parties.map(party=>`<option value="${e(party.code)}" ${party.code===state.party?'selected':''}>${e(party.name[lang]||party.name.fi)}</option>`).join('')}</select></label><label>${L('Haku','Sök')}<input data-programme-query type="search" value="${e(state.query)}" placeholder="${L('Puolue, ohjelma tai teema…','Parti, program eller tema…','Party, platform or theme…')}"></label><label>${L('Ohjelmatyyppi','Programtyp')}<select data-programme-type><option value="all">${L('Kaikki ohjelmat','Alla program')}</option>${Object.entries(typeNames).map(([k,v])=>`<option value="${k}" ${state.type===k?'selected':''}>${v}</option>`).join('')}</select></label><label>${L('Ohjelman kieli','Programmets språk')}<select data-programme-language>${[['all',L('Kaikki kielet','Alla språk')],['FI','Suomi'],['SV','Svenska'],['EN','English']].map(([k,v])=>`<option value="${k}" ${state.language===k?'selected':''}>${v}</option>`).join('')}</select></label></div>
    <div class="source-links"><a href="#/tools/promise-index">${L("Lupausindeksi","Löftesindex","Promise index")} →</a></div>
    <button class="programme-reset" type="button" data-programme-reset>${L('Tyhjennä rajaukset','Rensa filter','Clear filters')}</button>
    <p class="programme-count" role="status" aria-live="polite"></p>
    <div class="programme-grid"></div></div>`;
    foldFilterToolbars(root,lang);
    const update = () => {
      const query = state.query.trim().toLocaleLowerCase('fi');
      const parties = data.parties.filter(p => state.party === 'all' || p.code === state.party)
        .map(party => ({ ...party, programmes: party.programmes.filter(p =>
          (state.type === 'all' || p.type === state.type) &&
          (state.language === 'all' || p.language === state.language) &&
          index.get(p.id).includes(query)) })).filter(p => p.programmes.length);
      const total = parties.reduce((sum,p) => sum + p.programmes.length, 0);
      root.querySelector('.programme-count').textContent =
        `${parties.length} ${L(parties.length === 1 ? 'puolue' : 'puoluetta','partier','parties')} · ${total} ${L(total === 1 ? 'ohjelma' : 'ohjelmaa','program','platforms')}`;
      root.querySelector('.programme-grid').innerHTML = `
${parties.map(party=>`<section class="programme-card"><h2>${e(party.name[lang]||party.name.fi)}</h2><p>${e(party.code.toUpperCase())} · ${party.seats} ${L(party.seats===1?'edustaja':'edustajaa','ledamöter','MPs')}</p><ul>${party.programmes.map(p=>`<li><a href="${e(p.url)}" target="_blank" rel="noreferrer" lang="${p.language.toLowerCase()}">${e(p.title)} ↗</a><p>${p.year} · ${e(typeNames[p.type]||p.type)} · ${p.language} · ${L('Alkuperäinen lähde','Originalkälla','Original source')}: Pohtiva</p>${programmeAITags(p.id,lang)}</li>`).join('')}</ul><a class="party-link" href="#/parties/${party.code}">${L('Puolueen toiminta eduskunnassa','Partiets arbete i riksdagen')} →</a></section>`).join('')||`<p class="empty">${L('Ei ohjelmia valituilla rajauksilla.','Inga program med dessa avgränsningar.')}</p>`}`;
    };
    const syncParty = () => {
      const params = new URLSearchParams(location.hash.split('?')[1] || '');
      if (state.party === 'all') params.delete('party');
      else params.set('party', state.party);
      const hash = '#/programmes' + (params.size ? '?' + params : '');
      history.replaceState(history.state,'',hash);
      root.dataset.route = hash;
    };
    const fields = ['query','type','language','party'];
    for (const key of fields) {
      const control = root.querySelector(`[data-programme-${key}]`);
      control[key==='query' ? 'oninput' : 'onchange'] = event => {
        state[key] = event.target.value;
        if (key === 'party') syncParty();
        update();
      };
    }
    root.querySelector('[data-programme-reset]').onclick = () => {
      Object.assign(state, {query:'', type:'all', language:'all', party:'all'});
      for (const key of fields) root.querySelector(`[data-programme-${key}]`).value = state[key];
      syncParty();
      update();
    };
    update();
  }
}