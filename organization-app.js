import { escapeHTML as e, fetchJSONWithTimeout } from './app-utils.js';
import { candidateDatasets, expires2023, helsinkiDate } from './campaign-finance-data.js';
import { filingKey, findOrganizations } from './organization-data.js';
import { organizationDirectory } from './directory-search.js';

const money = new Intl.NumberFormat('fi-FI',{style:'currency',currency:'EUR'});
const euros = cents => Number.isSafeInteger(cents) ? money.format(cents/100) : '—';
const yearRange = sources => [...new Set(sources.map(s=>s.year))].sort().join(', ');
const source = (url,label) => /^https:\/\//u.test(url) ? `<a href="${e(url)}" target="_blank" rel="noreferrer">${e(label)} ↗</a>` : e(label);
const heading = name => `<header class="page-head"><div><a href="#/influence">Vaikuttaminen</a><h1>${e(name)}</h1></div></header>`;
const status = ['Rekisteröimätön','Rekisterissä','Poistettu rekisteristä','Ei rekisteröity perustaminen','Lakannut'];
export function chart(procurement, grants, sources) {
  const series = [
    ['org-buyer','Ostolaskut',new Map(procurement?.agencies)],
    ['org-grant','Avustukset',new Map(grants?.agencies)]
  ];
  const agencies = [...new Set(series.flatMap(([,,values])=>[...values.keys()]))];
  if (!agencies.length) return '';
  const magnitude = name => Math.max(...series.map(([,,values])=>Math.abs(values.get(name) || 0)));
  agencies.sort((a,b)=>magnitude(b)-magnitude(a) || a.localeCompare(b,'fi'));
  const peak = Math.max(1,magnitude(agencies[0]));
  return `<section class="org-chart"><h2>Suurimmat ostajat ja avustusten myöntäjät</h2>
    <p>Ostolaskut ${e(yearRange(sources.procurement))} · Avustukset ${e(yearRange(sources.grants))}.
    Kummastakin ryhmästä näytetään enintään kymmenen suurinta euromäärää itseisarvon mukaan. Punainen palkki kuvaa negatiivista nettosummaa.</p>
    <ol>${agencies.map(agency=>`<li><strong>${e(agency)}</strong>${series.map(([color,label,values])=>{
      if (!values.has(agency)) return '';
      const cents = values.get(agency);
      return `<div class="${color}"><span>${label}</span><strong>${euros(cents)}</strong>
        <meter aria-label="${e(agency)} · ${label}" aria-valuetext="${e(euros(cents))}" data-sign="${cents < 0 ? 'negative' : 'positive'}" min="0" max="${peak}" value="${Math.abs(cents)}"></meter></div>`;
    }).join('')}</li>`).join('')}</ol></section>`;
}
function flowsTable(procurement,grants,sources) {
  if (!procurement && !grants) return '';
  const years = [...new Set([...sources.procurement,...sources.grants].map(r=>r.year))].sort();
  return `<section class="org-years"><h2>Vuosittaiset summat</h2>
    <div role="region" aria-label="Vuosittaiset summat" tabindex="0"><table><thead><tr><th>Vuosi</th><th>Valtion ostolaskut</th><th>Myönnetyt avustukset</th></tr></thead>
    <tbody>${years.map(y=>`<tr><th scope="row">${e(y)}</th><td>${euros(procurement?.byYear[y])}</td><td>${euros(grants?.byYear[y])}</td></tr>`).join('')}</tbody></table></div></section>`;
}
function detail(item) {
  const {id,name,procurement,grants,lobbying,sources} = item;
  const campaign = sources.campaign && helsinkiDate()<expires2023;
  const last = sources.procurement.at(-1)?.end;
  const grantAsOf = sources.grants.at(-1)?.asOf;
  const filing = /^\d{7}-\d$/u.test(id);
  const registry = status[item.register_status];
  const cards = [
    ['Yhteydenotot',lobbying?.contacts.toLocaleString('fi-FI') || '—',sources.lobbying.join(' – ')],
    ['Valtion ostolaskut',euros(procurement?.cents),yearRange(sources.procurement)+(last?' · '+last+' asti':'')],
    ['Myönnetyt avustukset',euros(grants?.cents),yearRange(sources.grants)+(grantAsOf?' · haettu '+grantAsOf:'')],
    ['Suoraan ilmoitettu vaalituki',campaign ? euros(item.donationCents) : '—',campaign?`Eduskuntavaalit 2023 · välitetty tuki erikseen ${euros(item.donationTransferredCents)}`:'Ei aineistoa']
  ];
  return `${heading(name)}
    <p><a href="#/organisaatio">Kaikki organisaatiot</a> · ${filing?'Y-tunnus':'Rekisteritunnus'} ${e(id)}
    ${registry?' · Kaupparekisteri · '+registry:''}</p>
    ${item.industry_name ? '<p>'+e([item.industry_code,item.industry_name].filter(Boolean).join(' · '))+'</p>' : ''}
    <dl class="org-metrics">${cards.map(([label,value,coverage])=>`<div><dt>${label}</dt><dd>${e(value)}</dd><dd>${e(coverage)}</dd></div>`).join('')}</dl>
    <p class="org-note">Viiva tarkoittaa, ettei tunnuksella löytynyt summaa tai lähdetietoa. Ostolaskut kuvaavat laskutettuja ostoja. Avustukset ovat myöntöpäätöksiä. Välitetty vaalituki näkyy erikseen eikä sitä lisätä suoraan ilmoitettuun tukeen. Tiedot eivät osoita syy-yhteyttä vaikuttamisen ja julkisen rahoituksen välillä.</p>
    ${!item.covered?'<p>Organisaatio ei ole mukana valtion ostolaskujen ja avustusten vertailussa.</p>':''}
    ${flowsTable(procurement,grants,sources)}
    <div class="org-columns">${chart(procurement,grants,sources)}</div>
    ${lobbying ? `<div class="org-columns"><section><h2>Yleisimmät kohteet</h2><ol>${lobbying.targets.map(([who,n])=>`<li>${e(who)} · ${n}</li>`).join('')}</ol></section>
      <section><h2>Ilmoitettuja aiheita</h2><ul>${lobbying.topics.map(topic=>'<li>'+e(topic)+'</li>').join('')}</ul></section></div>` : ''}
    <section class="org-sources"><h2>Lähteet ja rajaukset</h2><ul>
      <li>${source('https://www.avoimuusrekisteri.fi/','Avoimuusrekisteri')} · ${e(sources.lobbying.join(' – '))}. Eduskuntaan liittyvät ilmoitukset. Sama aihe voi sisältää useita kohteita.</li>
      <li>Hansel · Tutkihankintoja.fi · valtion ostolaskut ${sources.procurement.map(s=>source(s.url,s.start+' – '+s.end)).join(' · ')}. Vain valtion aineistoon sisältyvät ostot, joissa toimittajan Y-tunnus on saatavilla.</li>
      <li>Valtiokonttori · Tutkiavustuksia.fi · ${sources.grants.map(s=>source(s.url,String(s.year))).join(' · ')}. Y-tunnusten kattavuus vaihtelee etenkin ennen vuotta 2025. Lähdeaineistosta on laskettu summat organisaatioittain ja vuosittain.</li>
      <li>${source(candidateDatasets,'VTV')} · vuoden 2023 eduskuntavaalien ehdokkaiden eritelty tuki.</li>
      <li>${source('https://avoindata.prh.fi/fi/ytj','PRH · YTJ')} · ${e(sources.registry)}. ${registry?'Kaupparekisterin tiedot.':'Ei rekisteriosumaa. Nimi on muusta lähdeaineistosta.'}</li>
    </ul></section>`;
}

export async function renderOrganization(root,{current,route,params}) {
  const id = filingKey(route.id);
  if (id) {
    const row = await fetchJSONWithTimeout('./data/finance/org/'+id+'.json',{timeout:15000});
    if (row.id!==id) throw new Error('Organization ID mismatch');
    if (current()) root.innerHTML = '<div class="page org" lang="fi">'+detail(row)+'</div>';
    return;
  }
  const {rows} = await organizationDirectory();
  if (!current()) return;
  root.innerHTML = `<div class="page org" lang="fi">${heading('Organisaatiot')}
    <p>Hae ilmoittajia, vaalituen antajia ja valtion 500 suurinta toimittajaa.</p>
    <label>Nimi tai Y-tunnus<input type="search" data-org-search></label>
    <p role="status" data-org-count></p><ul class="org-results"></ul><button type="button" data-org-more>Näytä lisää</button></div>`;
  const input = root.querySelector('[data-org-search]'), list = root.querySelector('.org-results'), more = root.querySelector('[data-org-more]');
  input.value = params.get('q') || '';
  let limit = 30;
  function draw() {
    const found = findOrganizations(rows,input.value);
    root.querySelector('[data-org-count]').textContent = found.length+' tulosta';
    list.innerHTML = found.slice(0,limit).map(r=>`<li><a href="#/organisaatio/${e(r.id)}">${e(r.name)}</a> · ${e(r.id)}</li>`).join('');
    more.hidden = limit>=found.length;
  }
  input.oninput = ()=>{limit=30;draw();};
  more.onclick = ()=>{limit+=30;draw();list.children[limit-30]?.querySelector('a').focus();};
  draw();
}
