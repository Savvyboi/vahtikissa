import { filterElectionCandidates } from './civic-utils.js';
import { fetchJSONWithTimeout } from './app-utils.js';
import { bindExportButtons, exportButtons } from './data-tools.js';
import { collectionState, applyCollection, numberBounds, facetOptions, mountCollectionTools, preserveFocus, collapseQuickFilters } from './collection-tools.js';

import { influenceLinks, influenceSelection, readInfluenceURL, syncInfluenceURL, influenceControls, bindInfluenceControls, influenceConfig, selectInfluence, memberNameLink, disclosureSource, influenceTargetLink, influenceText } from './influence-controls.js';
import { financeEntry } from './campaign-finance-data.js';
import { organizationLink } from './organization-data.js';
import { election2027Nav } from './election-navigation.js';

const cache = new Map();
const extraStates = new Map();
function extraState(key, sort, direction = 'desc') {
  if (!extraStates.has(key)) extraStates.set(key, collectionState(sort, direction));
  return extraStates.get(key);
}
function extraFacet(items, key, label, value, display = value => value, lang = 'fi') {
  return {key, label, value, options: facetOptions(items,value,display,lang)};
}
function attachExtra(root, key, state, config, lang, before, rerender) {
  const holder = document.createElement('div');
  root.querySelector(before).before(holder);
  collapseQuickFilters(root,lang);
  const quick = [...holder.parentElement.children].filter(node => node.matches('[data-filter-panel]') && (node.compareDocumentPosition(holder) & Node.DOCUMENT_POSITION_FOLLOWING)).at(-1);
  if (quick) quick.append(holder);
  const hasSearch=root.querySelector('.filters input[type="search"], [data-influence-common="query"]');
  mountCollectionTools(holder,key,state,hasSearch?{...config,search:undefined}:config,lang,()=>preserveFocus(root,rerender));
}
function setupViewButtons(root, selector, lang) {
  const buttons = [...root.querySelectorAll(selector)];
  const group = buttons[0]?.parentElement;
  if (!group) return;
  group.setAttribute('role','group');
  group.setAttribute('aria-label',lang==='en'?'Choose a view':lang==='sv'?'Välj vy':'Valitse näkymä');
  buttons.forEach(button=>{
    button.removeAttribute('role');
    button.setAttribute('aria-pressed',button.getAttribute('aria-selected'));
    button.removeAttribute('aria-selected');
    const action=button.onclick;
    button.onclick=event=>preserveFocus(root,()=>action(event));
  });
}
const electionState = { tab: 'parties', query: '', party: 'all', district: 'all' };
const influenceState = {
  tab: 'gifts', query: '', year: 'all', kind: 'all', mp: 'all', party: 'all', actor: 'all',
  method: 'all', category: 'all', excludedCategories: new Set(), categoryQuery: '', limit: 100
};
function resetInfluenceState(mp = 'all', tab = 'gifts') {
  Object.assign(influenceState, {
    tab, query: '', year: 'all', kind: 'all', mp, party: 'all', actor: 'all',
    method: 'all', category: 'all', excludedCategories: new Set(), categoryQuery: '',
    exclusionOpen: false, limit: 100
  });
  for (const tabKey of ['gifts', 'interests', 'lobbying']) extraStates.delete('influence-' + tabKey);
}
const colors = ['#003b70', '#6f2da8', '#287b70', '#b45309', '#8f3548', '#47682c', '#335c81', '#795548', '#5c5aa7', '#1d6b52', '#9a4d22', '#596273'];
const partyColors = { '03':'#245b87', '02':'#40577a', '01':'#9a3948', '04':'#2f6b52', '05':'#4b7044', '06':'#9a4055', '07':'#95601e', '08':'#5a5684', '09':'#356c70' };
const text = {
  fi: {
    budget:'Valtion budjetti', budgetLead:'Näe ensin kokonaisuus ja avaa sitten, mihin jokainen euro menee tai mistä se tulee.',
    elections:'Eduskuntavaalit 2023', electionLead:'Viralliset tulokset puolueittain, vaalipiireittäin ja valittuina kansanedustajina.',
    influence:'Sidonnaisuudet, lahjat ja lobbaus', influenceLead:'Hae kansanedustajien sidonnaisuus-, tulo- ja lahjailmoituksia sekä avoimuusrekisteriin ilmoitettuja yhteydenottoja.',
    updated:'Päivitetty', expense:'Menot', income:'Tulot', budgetMetric:'Talousarvio', actual:'Toteuma', search:'Hae nimellä tai tunnuksella…',
    compared:'edellisvuodesta', noData:'Ei tietoja valituilla rajauksilla.', officialTerms:'Yksityiskohtaiset budjettinimet ovat lähdeaineistossa suomeksi.',
    parties:'Puolueet', elected:'Valitut', votes:'ääntä', seats:'paikkaa', turnout:'Äänestysprosentti', voters:'Äänestäneitä', eligible:'Äänioikeutettuja', rejected:'Hylättyjä ääniä',
    wholeCountry:'Koko maa', district:'Vaalipiiri', party:'Puolue', candidateSearch:'Hae valittua nimellä…', candidate:'Valittu', comparison:'Vertausluku',
    gifts:'Lahjat', interests:'Sidonnaisuudet ja tulot', lobbying:'Lobbaus', contacts:'Yhteydenottoja', topics:'ilmoitettua aihetta', giftValue:'Ilmoitettu arvo', actors:'Ilmoittajaa', donor:'Antaja', recipient:'Vastaanottaja', value:'Arvo', useTime:'Käyttöaika',
    allYears:'Kaikki vuodet', allTargets:'Kaikki eduskuntakohteet', mps:'Kansanedustajat', assistants:'Avustajat', parliament:'Ryhmät ja eduskunta',
    actor:'Ilmoittaja', topic:'Aihe', target:'Kohde', methods:'Yhteydenpitotavat', period:'Ilmoituskausi', showMore:'Näytä lisää',
    sourceText:'Lähdetiedot ovat ilmoittajien itsensä toimittamia. Merkintä kertoo ilmoitetusta yhteydenotosta, ei sen vaikutuksesta päätöksiin.',
    oneCategory:'Yksi toimiala', excludeCategories:'Sulje pois toimialoja', clearFilters:'Tyhjennä rajaukset', allMps:'Kaikki kansanedustajat', allParties:'Kaikki puolueet', allActors:'Kaikki ilmoittajat', allMethods:'Kaikki yhteydenpitotavat',
    giftSourceText:'Lahjat ovat Eduskunnan avoimen datan julkaisemia kansanedustajien lahjailmoituksia. Tekstit näytetään virallisen lähteen muodossa.',
    interestSourceText:'Sidonnaisuus- ja tuloilmoitukset ovat kansanedustajien Eduskunnalle ilmoittamia tietoja. Myös “ei ilmoitettavaa” -merkinnät säilytetään, jotta rekisteri on tarkistettavissa edustajittain.'
  },
  sv: {
    budget:'Statsbudgeten', budgetLead:'Se först helheten och öppna sedan vart varje euro går eller varifrån den kommer.',
    elections:'Riksdagsvalet 2023', electionLead:'Officiella resultat per parti och valkrets samt alla invalda riksdagsledamöter.',
    influence:'Bindningar, gåvor och lobbning', influenceLead:'Sök ledamöternas bindnings-, inkomst- och gåvoanmälningar samt kontakter till riksdagen i öppenhetsregistret.',
    updated:'Uppdaterad', expense:'Utgifter', income:'Inkomster', budgetMetric:'Budget', actual:'Utfall', search:'Sök med namn eller kod…',
    compared:'från föregående år', noData:'Inga uppgifter med de valda avgränsningarna.', officialTerms:'Detaljerade budgetbenämningar finns endast på finska i källdatan.',
    parties:'Partier', elected:'Invalda', votes:'röster', seats:'mandat', turnout:'Valdeltagande', voters:'Väljare', eligible:'Röstberättigade', rejected:'Kasserade röster',
    wholeCountry:'Hela landet', district:'Valkrets', party:'Parti', candidateSearch:'Sök invald med namn…', candidate:'Invald', comparison:'Jämförelsetal',
    gifts:'Gåvor', interests:'Bindningar och inkomster', lobbying:'Lobbning', contacts:'Kontakter', topics:'anmälda ämnen', giftValue:'Anmält värde', actors:'Anmälare', donor:'Givare', recipient:'Mottagare', value:'Värde', useTime:'Användningstid',
    allYears:'Alla år', allTargets:'Alla riksdagsmål', mps:'Riksdagsledamöter', assistants:'Assistenter', parliament:'Grupper och riksdagen',
    actor:'Anmälare', topic:'Ämne', target:'Mål', methods:'Kontaktformer', period:'Anmälningsperiod', showMore:'Visa fler',
    sourceText:'Källuppgifterna har lämnats av anmälarna själva. En post visar en anmäld kontakt, inte dess inverkan på besluten.',
    oneCategory:'En bransch', excludeCategories:'Uteslut branscher', clearFilters:'Rensa avgränsningar', allMps:'Alla riksdagsledamöter', allParties:'Alla partier', allActors:'Alla anmälare', allMethods:'Alla kontaktformer',
    giftSourceText:'Gåvorna är ledamöternas gåvoanmälningar som publicerats i riksdagens öppna data. Texten visas i den officiella källans form.',
    interestSourceText:'Bindnings- och inkomstuppgifterna har anmälts av ledamöterna till riksdagen. Även poster med “inget att anmäla” bevaras för att registret ska kunna granskas per ledamot.'
  }
};

text.en={budget:'State budget',budgetLead:'Explore how public money is spent and where it comes from.',elections:'2023 parliamentary elections',electionLead:'Official results by party, constituency and elected MP.',influence:'Interests, gifts and lobbying',influenceLead:'Explore MPs’ declared interests, income and gifts, and lobbying contacts reported to the Transparency Register.',updated:'Updated',expense:'Spending',income:'Revenue',budgetMetric:'Budget',actual:'Actual',search:'Search by name or code…',compared:'from the previous year',noData:'No records match these filters.',officialTerms:'Detailed budget classifications are published in Finnish.',parties:'Parties',elected:'Elected candidates',votes:'votes',seats:'seats',turnout:'Turnout',voters:'Voters',eligible:'Eligible voters',rejected:'Rejected ballots',wholeCountry:'Whole country',district:'Constituency',party:'Party',candidateSearch:'Search elected candidates by name…',candidate:'Elected candidate',comparison:'Comparison figure',gifts:'Gifts',interests:'Interests and income',lobbying:'Lobbying',contacts:'Contacts',topics:'reported topics',giftValue:'Declared value',actors:'Reporting organisations',donor:'Donor',recipient:'Recipient',value:'Value',useTime:'Period of use',allYears:'All years',allTargets:'All parliamentary recipients',mps:'MPs',assistants:'Assistants',parliament:'Groups and Parliament',actor:'Reporting organisation',topic:'Topic',target:'Recipient',methods:'Contact methods',period:'Reporting period',showMore:'Show more',sourceText:'These records are self-reported. A declared contact does not establish its effect on decisions.',oneCategory:'One industry',excludeCategories:'Exclude industries',clearFilters:'Clear filters',allMps:'All MPs',allParties:'All parties',allActors:'All organisations',allMethods:'All contact methods',giftSourceText:'These are MPs’ gift disclosures published in parliamentary open data. The text retains the original source language.',interestSourceText:'MPs report their interests and income to Parliament. Records with nothing to declare are preserved so every MP can be checked.'};
const tr = (lang, key) => text[lang]?.[key] || text.fi[key] || key;
const localized = (value, lang) => value?.[lang] || value?.fi || value?.sv || '';
const formatNumber = (value, lang, digits = 0) => new Intl.NumberFormat(lang === 'en' ? 'en-GB' : lang === 'sv' ? 'sv-FI' : 'fi-FI', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(Number(value) || 0);
const formatMoney = (value, lang, compact = false) => {
  const amount = Number(value) || 0;
  if (compact && Math.abs(amount) >= 1e9) return `${formatNumber(amount / 1e9, lang, 1)} ${lang === 'en' ? 'billion €' : lang === 'sv' ? 'md €' : 'mrd. €'}`;
  if (compact && Math.abs(amount) >= 1e6) return `${formatNumber(amount / 1e6, lang, 1)} ${lang === 'en' ? 'million €' : lang === 'sv' ? 'mn €' : 'milj. €'}`;
  return new Intl.NumberFormat(lang === 'en' ? 'en-GB' : lang === 'sv' ? 'sv-FI' : 'fi-FI', { style: 'currency', currency: 'EUR', maximumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount);
};
const formatDate = (value, lang) => value ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang === 'sv' ? 'sv-FI' : 'fi-FI', { day:'numeric', month:'long', year:'numeric' }).format(new Date(value)) : '—';
const pct = (part, total) => total ? Math.max(0, Math.min(100, part / total * 100)) : 0;

async function load(path) {
  if (!cache.has(path)) cache.set(path, fetchJSONWithTimeout(path).catch(error => { cache.delete(path); throw error; }));
  return cache.get(path);
}

function loading(root, lang) {
  root.innerHTML = `<section class="loading"><span class="spinner" aria-hidden="true"></span><p>${lang === 'en' ? 'Loading open data…' : lang === 'sv' ? 'Öppna data laddas…' : 'Ladataan avointa dataa…'}</p></section>`;
}

function errorView(root, lang, escapeHTML, error, retry) {
  const timeout=error?.name==='TimeoutError';
  root.innerHTML = `<div class="page"><section class="load-error" role="alert"><span class="eyebrow">${lang === 'en' ? 'Loading error' : lang === 'sv' ? 'Laddningsfel' : 'Latausvirhe'}</span><h1>${lang === 'en' ? 'Could not load data' : lang === 'sv' ? 'Uppgifterna kunde inte laddas' : 'Tietoja ei voitu ladata'}</h1><p>${lang === 'en' ? (timeout?'Loading took too long. Check your connection and try again.':'Check your connection and try again.') : lang === 'sv' ? (timeout?'Laddningen tog för lång tid. Kontrollera anslutningen och försök igen.':'Kontrollera anslutningen och försök igen.') : (timeout?'Lataus kesti liian kauan. Tarkista verkkoyhteys ja yritä uudelleen.':'Tarkista verkkoyhteys ja yritä uudelleen.')}</p><details><summary>${lang === 'en' ? 'Technical details' : lang === 'sv' ? 'Tekniska detaljer' : 'Tekniset tiedot'}</summary><code>${escapeHTML(error?.message||'Unknown error')}</code></details><button type="button" data-retry>${lang === 'en' ? 'Try again' : lang === 'sv' ? 'Försök igen' : 'Yritä uudelleen'}</button></section></div>`;
  root.querySelector('[data-retry]').onclick=retry;
}

function pageHeader(lang, escapeHTML, kicker, title, lead, generatedAt) {
  return `<div class="page-head"><div><div class="eyebrow">${escapeHTML(kicker)}</div><h1>${escapeHTML(title)}</h1><p class="lead">${escapeHTML(lead)}</p></div><div class="updated">${tr(lang,'updated')} ${formatDate(generatedAt,lang)}</div></div>`;
}

function sourceNote(content, links = []) {
  return `<aside class="civic-note"><p>${content}</p><div class="source-links">${links.map(link => `<a href="${link.href}" target="_blank" rel="noreferrer">${link.label} ↗</a>`).join('')}</div></aside>`;
}

export { renderBudget } from './budget-app.js';

function electionStats(data,lang) {
  const stats=[['turnout',`${formatNumber(data.summary.turnout,lang,1)} %`],['voters',formatNumber(data.summary.voters,lang)],['eligible',formatNumber(data.summary.eligible,lang)],['seats',formatNumber(data.summary.seats,lang)]];
  return `<div class="civic-stat-grid">${stats.map(([key,value])=>`<div><span>${tr(lang,key)}</span><strong>${value}</strong></div>`).join('')}</div>`;
}

function electionPartyTable(parties, lang, escapeHTML, district) {
  const shareLabel = lang === 'en' ? 'Share of votes' : lang === 'sv' ? 'Andel av rösterna' : 'Osuus äänistä';
  const headers = [tr(lang, 'party'), shareLabel, tr(lang, 'votes'), tr(lang, 'seats')];
  return `<details class="election-data-table"><summary>${lang === 'en' ? 'Show results as a table' : lang === 'sv' ? 'Visa resultaten i tabell' : 'Näytä tulokset taulukkona'}</summary><div class="table-wrap"><table><caption>${escapeHTML(tr(lang, 'elections'))} · ${escapeHTML(district)}</caption><thead><tr>${headers.map(value => `<th scope="col">${escapeHTML(value)}</th>`).join('')}</tr></thead><tbody>${parties.map(party => `<tr><td data-label="${escapeHTML(headers[0])}">${escapeHTML(localized(party.name, lang))}</td><td data-label="${escapeHTML(headers[1])}">${formatNumber(party.share, lang, 1)} %</td><td data-label="${escapeHTML(headers[2])}">${formatNumber(party.votes, lang)}</td><td data-label="${escapeHTML(headers[3])}">${formatNumber(party.seats, lang)}</td></tr>`).join('')}</tbody></table></div></details>`;
}

function renderElectionContent(root,lang,escapeHTML,data) {
  const districtName = code => localized(data.districts.find(item=>item.code===code)?.name,lang);
  const selectedDistrict=electionState.district;
  const allPartyRows=(selectedDistrict==='all'?data.parties:data.districtResults.filter(item=>item.locationCode===selectedDistrict).map(item=>({code:item.partyCode,name:item.party,votes:item.votes,share:item.share,seats:data.candidates.filter(c=>c.districtCode===selectedDistrict&&c.partyCode===item.partyCode).length}))).sort((a,b)=>b.votes-a.votes);
  const extra=extraState(`election-${electionState.tab}`,'votes'),partiesTab=electionState.tab==='parties';
  const config={label:tr(lang,'elections'),search:item=>[item.name?.fi,item.name?.sv,item.name,item.party?.fi,item.party?.sv],sorts:[{key:'votes',label:tr(lang,'votes'),value:item=>item.votes},{key:'name',label:lang === 'en' ? 'Name' : lang==='sv'?'Namn':'Nimi',value:item=>typeof item.name==='string'?item.name:localized(item.name,lang)},partiesTab?{key:'seats',label:tr(lang,'seats'),value:item=>item.seats}:{key:'comparison',label:tr(lang,'comparison'),value:item=>item.comparison}],number:{label:tr(lang,'votes'),value:item=>item.votes},facets:[extraFacet(partiesTab?allPartyRows:data.candidates,'party',tr(lang,'party'),item=>item.partyCode||item.code,code=>localized(data.parties.find(item=>item.code===code)?.name,lang),lang),...(!partiesTab?[extraFacet(data.candidates,'district',tr(lang,'district'),item=>item.districtCode,districtName,lang)]:[])]};
  const partyRows=applyCollection(allPartyRows,extra,config,lang);
  const candidates=applyCollection(filterElectionCandidates(data.candidates,{query:electionState.query,party:electionState.party,district:electionState.district}),extra,config,lang);
  root.innerHTML=`<div class="page civic-page election-page">${election2027Nav(lang,'2023')}${pageHeader(lang,escapeHTML,lang === 'en' ? 'Statistics Finland · official statistics' : lang==='sv'?'Statistikcentralen · officiell statistik':'Tilastokeskus · virallinen tilasto',tr(lang,'elections'),tr(lang,'electionLead'),data.metadata.generatedAt)}${electionStats(data,lang)}
    <div class="finance-election-links"><div class="tab-list" role="tablist"><button role="tab" aria-selected="${electionState.tab==='parties'}" data-election-tab="parties">${tr(lang,'parties')}</button><button role="tab" aria-selected="${electionState.tab==='candidates'}" data-election-tab="candidates">${tr(lang,'elected')} <span>${data.candidates.length}</span></button></div>${financeEntry(lang)}</div>
    ${electionState.tab==='parties'?`<div class="civic-toolbar"><label class="filter-control"><span>${tr(lang,'district')}</span><select data-election-district><option value="all">${tr(lang,'wholeCountry')}</option>${data.districts.map(item=>`<option value="${item.code}" ${selectedDistrict===item.code?'selected':''}>${escapeHTML(localized(item.name,lang).replace(/^VP\d+\s*/,''))}</option>`).join('')}</select></label></div><div class="data-actions">${exportButtons('election',lang)}</div><p class="research-note" id="election-chart-note">${lang === 'en' ? 'The longest bar represents the largest vote share among the selected parties. The table below gives the exact results.' : lang==='sv'?'Staplarnas längd är relativ: den längsta stapeln motsvarar den största röstandelen bland de valda partierna. Exakta resultat finns också i tabellen nedan.':'Palkkien pituus on suhteellinen: pisin palkki vastaa valittujen puolueiden suurinta ääniosuutta. Tarkat tulokset ovat myös alla olevassa taulukossa.'}</p><div class="election-bars" role="list" aria-describedby="election-chart-note">${partyRows.map((party,index)=>`<div role="listitem" class="election-party" style="--party-color:${partyColors[party.code]||colors[index%colors.length]}"><div class="election-party-name"><span class="party-swatch" aria-hidden="true"></span><strong>${escapeHTML(localized(party.name,lang))}</strong><span>${party.seats} ${tr(lang,'seats')}</span></div><div class="election-party-result"><strong>${formatNumber(party.share,lang,1)} %</strong><span>${formatNumber(party.votes,lang)} ${tr(lang,'votes')}</span></div><div class="election-track" aria-hidden="true"><span style="width:${pct(party.share,Math.max(...partyRows.map(item=>item.share)))}%"></span></div></div>`).join('')}</div>${electionPartyTable(partyRows,lang,escapeHTML,selectedDistrict==='all'?tr(lang,'wholeCountry'):districtName(selectedDistrict).replace(/^VP\d+\s*/,''))}`:
    `<div class="filters election-filters"><input data-candidate-search type="search" aria-label="${escapeHTML(tr(lang,'candidateSearch'))}" value="${escapeHTML(electionState.query)}" placeholder="${escapeHTML(tr(lang,'candidateSearch'))}"><select data-candidate-party aria-label="${tr(lang,'party')}"><option value="all">${tr(lang,'parties')}</option>${data.parties.map(item=>`<option value="${item.code}" ${electionState.party===item.code?'selected':''}>${escapeHTML(localized(item.name,lang))}</option>`).join('')}</select><select data-candidate-district aria-label="${tr(lang,'district')}"><option value="all">${tr(lang,'wholeCountry')}</option>${data.districts.map(item=>`<option value="${item.code}" ${electionState.district===item.code?'selected':''}>${escapeHTML(localized(item.name,lang).replace(/^VP\d+\s*/,''))}</option>`).join('')}</select></div><div class="data-actions"><p class="filter-summary" role="status" aria-live="polite">${candidates.length} ${tr(lang,'elected').toLocaleLowerCase(lang)}</p>${exportButtons('election',lang)}</div><div class="candidate-grid">${candidates.map(candidate=>`<article class="candidate-card"><div class="avatar">${escapeHTML(candidate.name.split(/\s+/).slice(0,2).map(part=>part[0]).join(''))}</div><div><h2>${memberNameLink(candidate,data.memberRecords,candidate.name)}</h2><p><span class="pill">${escapeHTML(localized(candidate.party,lang))}</span> ${escapeHTML(localized(candidate.district,lang).replace(/^VP\d+\s*/,''))}</p><strong>${formatNumber(candidate.votes,lang)} ${tr(lang,'votes')}</strong><small>${tr(lang,'comparison')} ${formatNumber(candidate.comparison,lang,0)}</small></div></article>`).join('')}</div>`}
    ${sourceNote(`${lang === 'en' ? 'Election results are official statistics from Statistics Finland.' : lang==='sv'?'Valresultaten är Statistikcentralens officiella statistik.':'Vaalitulokset ovat Tilastokeskuksen virallista tilastoa.'}`,[{href:'https://pxdata.stat.fi/PxWeb/pxweb/fi/StatFin/StatFin__evaa/',label:lang === 'en' ? 'Statistics Finland databases' : lang==='sv'?'Statistikcentralens databaser':'Tilastokeskuksen tietokannat'}])}</div>`;
  root.querySelectorAll('[data-election-tab]').forEach(button=>button.onclick=()=>{electionState.tab=button.dataset.electionTab;electionState.query='';electionState.party='all';electionState.district='all';renderElectionContent(root,lang,escapeHTML,data)});
  attachExtra(root,'election',extra,config,lang,'.data-actions',()=>renderElectionContent(root,lang,escapeHTML,data));
  setupViewButtons(root,'[data-election-tab]',lang);
  bindExportButtons(root,'election',()=>electionState.tab==='parties'?partyRows.map(party=>({district:districtName(selectedDistrict)||tr(lang,'wholeCountry'),party:localized(party.name,lang),votes:party.votes,sharePercent:party.share,seats:party.seats})):candidates.map(candidate=>({name:candidate.name,party:localized(candidate.party,lang),district:localized(candidate.district,lang).replace(/^VP\d+\s*/,''),votes:candidate.votes,comparison:candidate.comparison})),`vahtikissa-vaalit-2023-${electionState.tab}`);
  const district=root.querySelector('[data-election-district]');if(district)district.onchange=event=>{electionState.district=event.target.value;renderElectionContent(root,lang,escapeHTML,data)};
  const query=root.querySelector('[data-candidate-search]');if(query)query.oninput=event=>{electionState.query=event.target.value;preserveFocus(root,()=>renderElectionContent(root,lang,escapeHTML,data))};
  const party=root.querySelector('[data-candidate-party]');if(party)party.onchange=event=>{electionState.party=event.target.value;renderElectionContent(root,lang,escapeHTML,data)};
  const candidateDistrict=root.querySelector('[data-candidate-district]');if(candidateDistrict)candidateDistrict.onchange=event=>{electionState.district=event.target.value;renderElectionContent(root,lang,escapeHTML,data)};
  root.querySelectorAll('[data-election-district], [data-candidate-party], [data-candidate-district]').forEach(control=>{const action=control.onchange;control.onchange=event=>preserveFocus(root,()=>action(event))});
}

export async function renderElections(root,lang,escapeHTML,members=[]) {
  const requested=location.hash;loading(root,lang);
  try { const data=await load('./data/elections-2023.json');data.memberRecords=members;if(location.hash===requested&&document.documentElement.lang===lang&&root.dataset.view!=='simple')renderElectionContent(root,lang,escapeHTML,data); }
  catch(error){ if(location.hash===requested&&document.documentElement.lang===lang&&root.dataset.view!=='simple')errorView(root,lang,escapeHTML,error,()=>renderElections(root,lang,escapeHTML,members)); }
}

const methodNames={fi:{meeting:'Tapaaminen',phone:'Puhelu',mail:'Sähköposti',social_media:'Sosiaalinen media',event:'Tilaisuus',online:'Verkkotapaaminen',other:'Muu'},sv:{meeting:'Möte',phone:'Telefonsamtal',mail:'E-post',social_media:'Sociala medier',event:'Evenemang',online:'Distansmöte',other:'Övrigt'},en:{meeting:'Meeting',phone:'Phone call',mail:'Email',social_media:'Social media',event:'Event',online:'Online meeting',other:'Other'}};
const influencePartyNames={kok:{fi:'Kokoomus',sv:'Samlingspartiet',en:'National Coalition Party'},ps:{fi:'Perussuomalaiset',sv:'Sannfinländarna',en:'Finns Party'},sd:{fi:'SDP',sv:'SDP',en:'Social Democratic Party'},kesk:{fi:'Keskusta',sv:'Centern',en:'Centre Party'},vihr:{fi:'Vihreät',sv:'De gröna',en:'Green League'},vas:{fi:'Vasemmistoliitto',sv:'Vänsterförbundet',en:'Left Alliance'},r:{fi:'RKP',sv:'SFP',en:'Swedish People’s Party'},kd:{fi:'Kristillisdemokraatit',sv:'Kristdemokraterna',en:'Christian Democrats'},liik:{fi:'Liike Nyt',sv:'Rörelse Nu',en:'Movement Now'},sit:{fi:'Sitoutumaton',sv:'Obunden',en:'Independent'}};
function methodName(method,lang){return methodNames[lang]?.[method]||methodNames.fi[method]||method.replaceAll('_',' ')}
function influencePartyName(party,lang){return influencePartyNames[party]?.[lang]||influencePartyNames[party]?.fi||String(party||'').toUpperCase()}

function oneTargetLabel(target,lang){const value=target?.[lang]||target?.fi||{};return [value.name,value.title,value.department||value.organization].filter(Boolean).join(' · ')}
function targetLabel(item,lang){
  const targets=item.targets||[item.target].filter(Boolean);
  const labels=targets.slice(0,3).map(target=>oneTargetLabel(target,lang)).filter(Boolean);
  if(targets.length>3)labels.push(lang==='en'?`+ ${targets.length-3} more`:lang==='sv'?`+ ${targets.length-3} andra`:`+ ${targets.length-3} muuta`);
  return labels.join('; ');
}

function primaryTargetKind(item){return item.targetKinds?.length===1?item.targetKinds[0]:item.targetKind||'all'}

function partyFromTarget(target,memberParties){
  const details=[target?.fi?.department,target?.sv?.department,target?.fi?.organization,target?.sv?.organization].filter(Boolean).join(' ').toLocaleLowerCase('fi');
  const named=memberParties.get(String(target?.mpId));
  if(named)return named;
  const patterns=[['kok',/kokoom|samlings/],['ps',/perussuom|sannfin/],['sd',/sosialidem|socialdem/],['kesk',/keskusta|centern/],['vihr',/vihre|gröna/],['vas',/vasemmist|vänster/],['r',/ruotsal|svenska folk/],['kd',/kristillis|kristdem/],['liik',/liike nyt|rörelse nu/]];
  return patterns.find(([,pattern])=>pattern.test(details))?.[0]||'';
}

function prepareInfluenceData(data,members=[]){
  if(data.__filtersPrepared)return;
  const targets=new Map((data.targets||[]).map(target=>[target.id,target]));
  const memberParties=new Map(members.map(member=>[String(member.id),member.party]));
  for(const item of data.lobbying||[]){
    if(!item.targets)item.targets=(item.targetIds||[]).map(id=>targets.get(id)).filter(Boolean);
    item.mpNames=[...new Set(item.targets.filter(target=>target.kind==='mp').map(target=>target.fi?.name||target.sv?.name).filter(Boolean))];
    item.targetParties=[...new Set(item.targets.map(target=>partyFromTarget(target,memberParties)).filter(Boolean))];
  }
  Object.defineProperty(data,'__filtersPrepared',{value:true});
}

function influenceOptions(values,selected,label,escapeHTML,lang){
  return `<option value="all">${escapeHTML(label)}</option>${values.map(value=>`<option value="${escapeHTML(value)}" ${String(selected)===String(value)?'selected':''}>${escapeHTML(value)}</option>`).join('')}`;
}

function renderInfluenceContent(root,lang,escapeHTML,data,{initial=false}={}){
  const L=influenceText(lang);
  const source=influenceState.tab==='gifts'?data.gifts:influenceState.tab==='interests'?(data.interests||[]):data.lobbying;
  const mpNames=[...new Set(source.flatMap(item=>item.mpNames||[item.mpName]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,lang));
  if(influenceState.mp!=='all'&&!mpNames.includes(influenceState.mp))mpNames.unshift(influenceState.mp);
  const parties=[...new Set(source.flatMap(item=>item.targetParties||[item.party]).filter(Boolean))].sort((a,b)=>influencePartyName(a,lang).localeCompare(influencePartyName(b,lang),lang));
  const categories=[...new Set(source.map(item=>item.industry).filter(Boolean))].sort((a,b)=>a.localeCompare(b,lang));
  const actors=[...new Set(source.map(item=>item.actor).filter(Boolean))].sort((a,b)=>a.localeCompare(b,lang));
  const methods=[...new Set(source.flatMap(item=>item.methods||[]))].sort((a,b)=>methodName(a,lang).localeCompare(methodName(b,lang),lang));
  const extra=extraState(`influence-${influenceState.tab}`,'date'),gift=influenceState.tab==='gifts',lobby=influenceState.tab==='lobbying';
  const config={label:tr(lang,'influence'),...influenceConfig(influenceState.tab,lang),visible:true,advancedOrder:true,
    facets:[extraFacet(source,'year',L('Ilmoitusvuosi lähteessä','Anmälningsår i källan','Declaration year in source'),item=>item.year||item.periodYear,undefined,lang),extraFacet(source,'party',tr(lang,'party'),item=>item.targetParties||item.party,code=>influencePartyName(code,lang),lang),extraFacet(source,'mp',L('Kansanedustaja','Ledamot','MP'),item=>item.mpNames||item.mpName,undefined,lang),...(gift?[extraFacet(source,'donor',tr(lang,'donor'),item=>item.donor,undefined,lang)]:lobby?[extraFacet(source,'industry',tr(lang,'oneCategory'),item=>item.industry,undefined,lang),extraFacet(source,'actor',tr(lang,'actor'),item=>item.actor,undefined,lang),extraFacet(source,'method',tr(lang,'methods'),item=>item.methods,method=>methodName(method,lang),lang),extraFacet(source,'kind',L('Kohdetyyppi','Måltyp','Target type'),item=>item.targetKinds,kind=>tr(lang,kind==='mp'?'mps':kind==='assistant'?'assistants':'parliament'),lang)]:[extraFacet(source,'type',L('Ilmoitustyyppi','Uppgiftstyp','Declaration type'),item=>item.type,type=>type==='income'?(L('Tulo','Inkomst','Income')):(L('Sidonnaisuus','Bindning','Interest')),lang),extraFacet(source,'declared',L('Tila','Status','Status'),item=>String(item.declared),value=>value==='true'?(L('Ilmoitettu tieto','Anmäld uppgift','Declared')):(L('Ei ilmoitettavaa','Inget att anmäla','Nothing to declare')),lang)])]
  };
  config.clearAll = true;
  if (config.number) Object.assign(config.number, numberBounds(source,config.number.value),
    gift ? { externalMin:true, step:0.01 } : {});
  config.facets = config.facets.filter(f => !['party','mp','actor','method','kind','industry'].includes(f.key)
    || extra.facets[f.key]?.include?.length || extra.facets[f.key]?.exclude?.length);
  const selectedMember = data.memberRecords.find(member=>String(member.id)===root.dataset.influenceRoute);
  const heading = selectedMember ? selectedMember.firstName + ' ' + selectedMember.lastName + ' · ' + tr(lang,'influence') : tr(lang,'influence');
  if(!initial)syncInfluenceURL(root,influenceState.tab,influenceState,extra);
  const filtered=selectInfluence(source,influenceState,extra,config,influenceState.tab,lang);
  const shown=filtered.slice(0,influenceState.limit);
  const hasFilters=influenceState.period!=='all'||extra.min!==''||extra.max!==''||extra.from||extra.to||Object.values(extra.facets).some(f=>f.include?.length||f.exclude?.length)||influenceState.query||['year','kind','mp','party','actor','method','category'].some(key=>influenceState[key]!=='all')||influenceState.excludedCategories.size;
  const kindLabel=lang==='fi' && gift ? (filtered.length===1?'lahja':'lahjaa') : influenceState.tab==='gifts'?tr(lang,'gifts'):influenceState.tab==='interests'?tr(lang,'interests'):tr(lang,'topics');

  root.innerHTML=`<div class="page civic-page influence-page">${pageHeader(lang,escapeHTML,L('Eduskunta ja avoimuusrekisteri','Riksdagen och öppenhetsregistret','Parliament and the Transparency Register'),heading,tr(lang,'influenceLead'),data.metadata.generatedAt)}
    ${influenceLinks(L)}
    <details class="influence-totals"><summary>${L('Aineiston yhteenveto','Sammanfattning av materialet','Dataset overview')}</summary><div class="civic-stat-grid influence-stats"><div><span>${tr(lang,'gifts')}</span><strong>${formatNumber(data.counts.gifts,lang)}</strong></div><div><span>${tr(lang,'interests')}</span><strong>${formatNumber(data.counts.interests||0,lang)}</strong></div><div><span>${tr(lang,'giftValue')}</span><strong>${formatMoney(data.counts.giftValue,lang,true)}</strong></div><div><span>${L('Ilmoitettuja vastaanottajamerkintöjä','Anmälda mottagarposter','Reported recipient entries')}</span><strong>${formatNumber(data.counts.lobbying,lang)}</strong></div><div><span>${tr(lang,'actors')}</span><strong>${formatNumber(data.counts.actors,lang)}</strong></div></div></details>
    <div class="tab-list" role="tablist"><button role="tab" aria-selected="${influenceState.tab==='gifts'}" data-influence-tab="gifts">${tr(lang,'gifts')}</button><button role="tab" aria-selected="${influenceState.tab==='interests'}" data-influence-tab="interests">${tr(lang,'interests')}</button><button role="tab" aria-selected="${influenceState.tab==='lobbying'}" data-influence-tab="lobbying">${tr(lang,'lobbying')}</button></div>
    <section class="influence-filter-panel" aria-label="${L('Rajaa tietoja','Avgränsa uppgifter','Filter records')}">${influenceControls(source,influenceState,extra,influenceState.tab,lang)}<details class="influence-extra"${influenceState.filtersOpen?' open':''} data-influence-extra><summary>${L('Edustaja, puolue ja muut rajaukset','Ledamot, parti och andra filter','MP, party and other filters')}</summary><div class="filters influence-filters" data-visible-controls><label class="filter-control"><span>${L('Kansanedustaja','Ledamot','MP')}</span><select data-influence-filter="mp">${influenceOptions(mpNames,influenceState.mp,tr(lang,'allMps'),escapeHTML,lang)}</select></label><label class="filter-control"><span>${tr(lang,'party')}</span><select data-influence-filter="party"><option value="all">${tr(lang,'allParties')}</option>${parties.map(party=>`<option value="${escapeHTML(party)}" ${influenceState.party===party?'selected':''}>${escapeHTML(influencePartyName(party,lang))}</option>`).join('')}</select></label>${influenceState.tab==='lobbying'?`<label class="filter-control"><span>${L('Kohdetyyppi','Måltyp','Target type')}</span><select data-influence-filter="kind"><option value="all">${tr(lang,'allTargets')}</option><option value="mp" ${influenceState.kind==='mp'?'selected':''}>${tr(lang,'mps')}</option><option value="assistant" ${influenceState.kind==='assistant'?'selected':''}>${tr(lang,'assistants')}</option><option value="parliament" ${influenceState.kind==='parliament'?'selected':''}>${tr(lang,'parliament')}</option></select></label><label class="filter-control"><span>${tr(lang,'oneCategory')}</span><select data-influence-filter="category">${influenceOptions(categories,influenceState.category,L('Kaikki toimialat','Alla branscher','All industries'),escapeHTML,lang)}</select></label><label class="filter-control"><span>${tr(lang,'actor')}</span><select data-influence-filter="actor">${influenceOptions(actors,influenceState.actor,tr(lang,'allActors'),escapeHTML,lang)}</select></label><label class="filter-control"><span>${tr(lang,'methods')}</span><select data-influence-filter="method"><option value="all">${tr(lang,'allMethods')}</option>${methods.map(method=>`<option value="${escapeHTML(method)}" ${influenceState.method===method?'selected':''}>${escapeHTML(methodName(method,lang))}</option>`).join('')}</select></label>`:''}</div>
    </details>${influenceState.tab==='lobbying'?`<details class="category-exclusions" ${influenceState.exclusionOpen?'open':''}><summary>${tr(lang,'excludeCategories')} <span>${influenceState.excludedCategories.size}</span></summary><div class="category-exclusion-body"><input data-category-search type="search" aria-label="${L('Hae toimialaa','Sök bransch','Search industries')}" value="${escapeHTML(influenceState.categoryQuery)}" placeholder="${escapeHTML(L('Hae toimialaa…','Sök bransch…','Search industries…'))}"><div class="category-checklist">${categories.map(category=>`<label data-category-label="${escapeHTML(category.toLocaleLowerCase('fi'))}"><input type="checkbox" data-exclude-category value="${escapeHTML(category)}" ${influenceState.excludedCategories.has(category)?'checked':''}><span>${escapeHTML(category)}</span></label>`).join('')}</div></div></details>`:''}
    <div class="filter-actions"><p class="filter-summary" role="status" aria-live="polite">${formatNumber(filtered.length,lang)} ${kindLabel.toLocaleLowerCase(lang)}</p><div>${exportButtons('influence',lang)}${hasFilters?`<button type="button" data-influence-clear>${tr(lang,'clearFilters')}</button>`:''}</div></div></section>
    <div class="influence-list">${shown.length?shown.map(item=>influenceState.tab==='gifts'?`<article class="influence-card gift-card"><div class="influence-card-head"><div><span class="eyebrow">${escapeHTML(item.donor||tr(lang,'donor'))}</span><h2>${memberNameLink(item,data.memberRecords)}</h2></div><strong>${item.amount==null?(L('Ei ilmoitettu','Ej angivet','Not reported')):formatMoney(item.amount,lang)}</strong></div><p>${escapeHTML(lang==='sv'?(item.descriptionSv||item.description):item.description)}</p><dl><div><dt>${tr(lang,'party')}</dt><dd><span class="party-label" data-party="${escapeHTML(item.party||'')}">${escapeHTML(influencePartyName(item.party,lang))}</span></dd></div><div><dt>${tr(lang,'useTime')}</dt><dd>${escapeHTML(item.used?.replace(/^(.*?)\s*-\s*\1$/u,'$1')||L('Ei ilmoitettu','Inte angett','Not declared'))}</dd></div><div><dt>${L('Ilmoituspäivä','Anmälningsdatum','Declaration date')}</dt><dd>${escapeHTML(item.reported||'—')}</dd></div></dl>${disclosureSource(item,data.metadata,lang)}</article>`:influenceState.tab==='interests'?`<article class="influence-card interest-card ${item.declared?'':'empty-declaration'}"><div class="influence-card-head"><div><span class="eyebrow">${escapeHTML(item.type==='income'?(L('Tuloilmoitus','Inkomstanmälan','Income declaration')):(L('Sidonnaisuusilmoitus','Bindningsanmälan','Declaration of interests')))}</span><h2>${memberNameLink(item,data.memberRecords)}</h2></div><span class="pill">${escapeHTML(String(item.year))}</span></div><h3>${escapeHTML(lang==='sv'?(item.categorySv||item.category):item.category)}</h3><p>${escapeHTML(lang==='sv'?(item.descriptionSv||item.description):item.description)}</p><dl><div><dt>${tr(lang,'party')}</dt><dd>${escapeHTML(influencePartyName(item.party,lang))}</dd></div><div><dt>${L('Ilmoitustyyppi','Uppgiftstyp','Declaration type')}</dt><dd>${item.type==='income'?(L('Tulo','Inkomst','Income')):(L('Sidonnaisuus','Bindning','Interest'))}</dd></div><div><dt>${L('Tila','Status','Status')}</dt><dd>${item.declared?(L('Ilmoitettu tieto','Anmäld uppgift','Declared')):(L('Ei ilmoitettavaa','Inget att anmäla','Nothing to declare'))}</dd></div></dl>${disclosureSource(item,data.metadata,lang)}</article>`:
    `<article class="influence-card lobby-card"><div class="influence-card-head"><div><span class="eyebrow">${escapeHTML(item.industry||(L('Toimialaa ei ilmoitettu','Bransch inte angiven','Industry not reported')))}</span><h2>${organizationLink(item,escapeHTML)}</h2></div><span class="pill">${primaryTargetKind(item)==='mp'?tr(lang,'mps'):primaryTargetKind(item)==='assistant'?tr(lang,'assistants'):primaryTargetKind(item)==='parliament'?tr(lang,'parliament'):tr(lang,'allTargets')}</span></div><p class="lobby-topic">${escapeHTML(item.topic||'—')}</p><dl><div><dt>${tr(lang,'target')}</dt><dd>${(item.targets||[]).slice(0,3).map(target=>influenceTargetLink(target,data.memberRecords,lang)).join('; ')||'—'}${item.targets?.length>3?`<details><summary>${L('Kaikki ilmoitetut vastaanottajat','Alla anmälda mottagare','All reported recipients')} (${item.targets.length})</summary><ul>${item.targets.map(target=>`<li>${influenceTargetLink(target,data.memberRecords,lang)}</li>`).join('')}</ul></details>`:''}</dd></div><div><dt>${tr(lang,'party')}</dt><dd>${item.targetParties?.length?item.targetParties.map(party=>`<span class="pill">${escapeHTML(influencePartyName(party,lang))}</span>`).join(' '):'—'}</dd></div><div><dt>${tr(lang,'methods')}</dt><dd class="method-list">${item.methods.map(method=>`<span>${escapeHTML(methodName(method,lang))}</span>`).join('')||'—'}</dd></div><div><dt>${L('Ilmoituskausi','Anmälningsperiod','Reporting period')}</dt><dd>${escapeHTML(formatDate(item.period.start,lang))}–${escapeHTML(formatDate(item.period.end,lang))}}</dd></div></dl>${disclosureSource(item,data.metadata,lang)}</article>`).join(''):`<div class="empty">${tr(lang,'noData')}</div>`}</div>
    ${shown.length<filtered.length?`<div class="load-more"><button data-influence-more>${tr(lang,'showMore')} <span>(${Math.min(100,filtered.length-shown.length)})</span></button><small>${shown.length} / ${filtered.length}</small></div>`:''}
    ${sourceNote(escapeHTML(influenceState.tab==='gifts'?tr(lang,'giftSourceText'):influenceState.tab==='interests'?tr(lang,'interestSourceText'):tr(lang,'sourceText')),[influenceState.tab==='lobbying'?{href:'https://www.avoimuusrekisteri.fi/',label:L('Avoimuusrekisteri','Öppenhetsregistret','Transparency Register')}:{href:'https://api.eduskunta.fi/',label:L('Eduskunnan avoin data','Riksdagens öppna data','Parliament open data')}])}</div>`;
  root.querySelectorAll('[data-influence-tab]').forEach(button=>button.onclick=()=>{const mp=influenceState.mp;influenceState.tab=button.dataset.influenceTab;Object.assign(influenceState,influenceSelection(mp),{excludedCategories:new Set(),categoryQuery:'',limit:100});Object.assign(extraState(`influence-${influenceState.tab}`,'date'),collectionState('date','desc'));renderInfluenceContent(root,lang,escapeHTML,data)});
  attachExtra(root,'influence',extra,config,lang,'.filter-actions',()=>{influenceState.limit=100;renderInfluenceContent(root,lang,escapeHTML,data)});
  setupViewButtons(root,'[data-influence-tab]',lang);
  bindExportButtons(root,'influence',()=>filtered.map(item=>influenceState.tab==='gifts'?{mp:item.mpName,party:item.party,year:item.year,reported:item.reported,donor:item.donor,description:lang==='sv'?(item.descriptionSv||item.description):item.description,amount:item.amount,used:item.used}:influenceState.tab==='interests'?{mp:item.mpName,party:item.party,year:item.year,type:item.type,category:lang==='sv'?(item.categorySv||item.category):item.category,description:lang==='sv'?(item.descriptionSv||item.description):item.description,declared:item.declared}:{actor:item.actor,industry:item.industry,topic:item.topic,targets:targetLabel(item,lang),parties:item.targetParties,methods:item.methods,periodStart:item.period?.start,periodEnd:item.period?.end}),`vahtikissa-${influenceState.tab}`);
  bindInfluenceControls(root,influenceState,extra,()=>{influenceState.limit=100;preserveFocus(root,()=>renderInfluenceContent(root,lang,escapeHTML,data))});
  const moreFilters=root.querySelector('[data-influence-extra]');moreFilters.ontoggle=()=>{influenceState.filtersOpen=moreFilters.open};
  root.querySelectorAll('[data-influence-filter]').forEach(select=>select.onchange=()=>{influenceState[select.dataset.influenceFilter]=select.value;if(select.dataset.influenceFilter==='category')influenceState.excludedCategories.delete(select.value);influenceState.limit=100;renderInfluenceContent(root,lang,escapeHTML,data)});
  const exclusions=root.querySelector('.category-exclusions');if(exclusions)exclusions.ontoggle=()=>{influenceState.exclusionOpen=exclusions.open};
  root.querySelectorAll('[data-exclude-category]').forEach(checkbox=>checkbox.onchange=()=>{checkbox.checked?influenceState.excludedCategories.add(checkbox.value):influenceState.excludedCategories.delete(checkbox.value);if(checkbox.checked&&influenceState.category===checkbox.value)influenceState.category='all';influenceState.exclusionOpen=true;influenceState.limit=100;renderInfluenceContent(root,lang,escapeHTML,data)});
  const categorySearch=root.querySelector('[data-category-search]');if(categorySearch)categorySearch.oninput=()=>{influenceState.categoryQuery=categorySearch.value;const normalized=categorySearch.value.trim().toLocaleLowerCase('fi');root.querySelectorAll('[data-category-label]').forEach(label=>label.hidden=Boolean(normalized&&!label.dataset.categoryLabel.includes(normalized)))};
  if(categorySearch&&influenceState.categoryQuery)categorySearch.dispatchEvent(new Event('input'));
  const clear=root.querySelector('[data-influence-clear]');if(clear)clear.onclick=()=>{Object.assign(influenceState,influenceSelection(),{excludedCategories:new Set(),categoryQuery:'',limit:100});Object.assign(extra,collectionState('date','desc'));renderInfluenceContent(root,lang,escapeHTML,data)};
  const more=root.querySelector('[data-influence-more]');if(more)more.onclick=()=>{influenceState.limit+=100;renderInfluenceContent(root,lang,escapeHTML,data)};
  root.querySelectorAll('[data-influence-filter], [data-exclude-category], [data-influence-more], [data-influence-clear]').forEach(control=>{const event=control.tagName==='BUTTON'?'onclick':'onchange',action=control[event];control[event]=e=>preserveFocus(root,()=>action(e))});
}

export async function renderInfluence(root,lang,escapeHTML,members=[],memberId=''){
  const requested=location.hash;
  if(!cache.has('./data/influence.json')) loading(root,lang);
  try{
    const data=await load('./data/influence.json');
    if(location.hash!==requested||document.documentElement.lang!==lang||root.dataset.view==='simple')return;
    prepareInfluenceData(data,members);data.memberRecords=members;
    const member=members.find(item=>String(item.id)===String(memberId));
    const selection=readInfluenceURL(requested,member?`${member.firstName||''} ${member.lastName||''}`.trim():'all');
    const routeId=String(memberId||''),enteringRoute=root.dataset.influenceRoute!==routeId||!root.querySelector('.influence-page');
    if(enteringRoute)resetInfluenceState(selection.state.mp,selection.tab);
    root.dataset.influenceRoute=routeId;
    Object.assign(influenceState,selection.state,{tab:selection.tab,excludedCategories:new Set(selection.state.excludedCategories),limit:100});
    Object.assign(extraState(`influence-${selection.tab}`,'date'),selection.extra);
    if(location.hash===requested&&document.documentElement.lang===lang&&root.dataset.view!=='simple')renderInfluenceContent(root,lang,escapeHTML,data,{initial:true});
  }catch(error){if(location.hash===requested&&document.documentElement.lang===lang&&root.dataset.view!=='simple')errorView(root,lang,escapeHTML,error,()=>renderInfluence(root,lang,escapeHTML,members,memberId))}
}
