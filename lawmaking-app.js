import { escapeHTML as e, fetchJSONWithTimeout, formatDate } from './app-utils.js';

import { organisationKey } from './campaign-finance-data.js';

const pages = {
  perustuslaki: ['Perustuslakivalio\u00adkunnan lausunnot', 'pevl_monitor'],
  'valiokunnat/asiantuntijat': ['Valiokuntien asiantuntijat', 'committee_experts'],
  kansalaisaloitteet: ['Kansalaisaloitteet', 'citizens_initiatives'],
  'eu-asiat': ['EU-asiat', 'eu_matters']
};
const labels = {
  CONSTITUTIONAL_CONFLICT: 'Ehto tai erityinen säätämisjärjestys', RECOMMENDED_CHANGES: 'Muutossuositus',
  NO_REMARKS: 'Tavallinen järjestys ilman ehtoa', UNCLASSIFIED: 'Ei luokiteltu'
};
const groups = {
  public: 'Valtio ja viranomaiset', research: 'Tutkimus ja korkeakoulut', municipal: 'Kunnat ja alueet',
  union: 'Palkansaajajärjestöt', business: 'Elinkeinoelämä', ngo: 'Muut järjestöt', individual: 'Henkilöt', unknown: 'Muu tai tunnistamaton'
};
const outcomes = { APPROVED:'Hyväksytty', REJECTED:'Hylätty', LAPSED:'Rauennut', IN_PROGRESS:'Käsittelyssä', OTHER:'Muu ratkaisu', UNLINKED:'Ei KAA-osumaa kaudella' };
const requests = new Map();
const load = name => {
  if (!requests.has(name)) requests.set(name, fetchJSONWithTimeout('./data/lawmaking/' + name + '.json', { timeout: 25000 })
    .catch(error => { requests.delete(name); throw error; }));
  return requests.get(name);
};
const num = n => Number(n).toLocaleString('fi-FI');
const date = d => e(formatDate(d));
const matches = (q, ...values) => values.join(' ').toLocaleLowerCase('fi').includes(q.trim().toLocaleLowerCase('fi'));
const share = (n,total) => total ? (100*n/total).toLocaleString('fi-FI',{ maximumFractionDigits: 1 }) + ' %' : '—';
const pdf = url => /^https:\/\/api\.eduskunta\.fi\/api\/v1\/asiakirjat\/edktunnus\/EDK-\d{4}-AK-\d+\/pdf$/u.test(url)
  ? `<a href="${e(url)}" target="_blank" rel="noreferrer">PDF ↗</a>` : '';
const matterLink = (id, local) => (local ? '#/legislation/' : 'https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/') + encodeURIComponent(id);
const title = (id, name, local) => `<h2><a href="${e(matterLink(id,local))}">${e(id)} · ${e(name)}</a></h2>`;
const menu = active => `<nav class="law-menu" lang="fi" aria-label="Lainsäädännön seuranta">
  <a href="#/valmistelussa">Valmistelussa</a>
  ${Object.entries(pages).map(([path, [text]]) => `<a href="#/${path}" ${path===active?'aria-current="page"':''}>${text}</a>`).join('')}</nav>`;
const options = rows => Object.fromEntries([...new Set(rows.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fi')).map(x=>[x,x]));
function select(key, label, values, all = 'Kaikki') {
  return `<label>${label}<select data-law="${key}">${all ? `<option value="">${all}</option>` : ''}${Object.entries(values)
    .map(([k,v])=>`<option value="${e(k)}">${e(v)}</option>`).join('')}</select></label>`;
}
const filters = (more = '', placeholder = 'Hae nimellä tai tunnuksella') =>
  `<div class="law-filters"><label>${placeholder}<input type="search" data-law="query"></label>${more}</div>`;
const stats = values => `<dl class="law-stats">${values.map(([k,v])=>`<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>`;

function collection(host, controls, derive, render, params) {
  host.innerHTML = controls + '<div data-law-summary></div><p role="status" data-law-count></p><div data-law-results></div><button hidden class="law-more" type="button">Näytä lisää</button>';
  const inputs = [...host.querySelectorAll('[data-law]')];
  const more = host.querySelector('.law-more'), list = host.querySelector('[data-law-results]');
  let limit = 20;
  const draw = () => {
    const { rows, summary = '', table } = derive(Object.fromEntries(inputs.map(x=>[x.dataset.law,x.value])));
    host.querySelector('[data-law-summary]').innerHTML = summary;
    host.querySelector('[data-law-count]').textContent = rows.length ? num(rows.length) + ' tulosta' : 'Ei tuloksia näillä rajauksilla.';
    list.innerHTML = table && rows.length ? table(rows) : rows.slice(0,limit).map(render).join('');
    more.hidden = !!table || limit >= rows.length;
  };
  for (const input of inputs) {
    const value = params?.get(input.dataset.law);
    if (value && (input.tagName === 'INPUT' || [...input.options].some(o=>o.value===value))) input.value = value;
    input.oninput = () => { limit = 20; draw(); };
  }
  more.onclick = () => { limit += 20; draw(); list.children[limit-20]?.querySelector('a,summary')?.focus(); };
  draw();
}
const note = text => `<p class="law-note">${text}</p>`;
function ranked(items) {
  const counts = new Map();
  for (const item of items.filter(Boolean)) counts.set(item,(counts.get(item)||0)+1);
  return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'fi')).slice(0,5);
}
function ranking(label, items) {
  return rankList(label,ranked(items));
}
function rankList(label, rows) {
  return `<section><h2>${label}</h2>${rows.length ? `<ol>${rows.map(([name,total])=>
    `<li><span>${e(name)}</span><strong>${num(total)}</strong><meter aria-label="${e(name)}" min="0" max="${rows[0][1]}" value="${total}"></meter></li>`).join('')}</ol>` : '—'}</section>`;
}
function opinion(row, compact = false) {
  return `<article class="law-card"><div class="law-meta"><span class="law-pill law-${e(row.severity)}">${labels[row.severity]}</span>
    ${e(row.pevl_id)} · ${date(row.date)} · ${pdf(row.document_url)}</div>
    ${compact ? '' : title(row.he_id,row.he_title,row.local)}
    <p>${e(row.ministry)}${row.cited_sections.length ? ' · PL ' + e(row.cited_sections.join(', ')) : ''}</p>
    ${row.ponsi_excerpt ? `<details><summary>Valiokunnan päätösesitys</summary><blockquote>${e(row.ponsi_excerpt)}</blockquote>
      ${row.recommendation ? `<p>Perusteluista</p><blockquote>${e(row.recommendation)}</blockquote>` : ''}</details>` : ''}</article>`;
}
const warning = 'Luokitus perustuu lausunnon sanamuotoon. Ehto koskee esityksen käsittelyä lausuntohetkellä. Lakiehdotusta on voitu muuttaa sen jälkeen. Muutossuosituksia tunnistetaan myös perusteluista.';
function constitutional(host, data, params) {
  const all = data.assessments;
  host.innerHTML = note(warning + ' Mukana ovat hallituksen esityksiin liittyvät lausunnot. Luvut kertovat lausuntojen määrän.') + '<div></div>';
  collection(host.lastChild, filters(select('severity','Lausunnon sisältö',labels)+select('ministry','Ministeriö',options(all.map(x=>x.ministry)))+
    select('section','Perustuslain pykälä',options(all.flatMap(x=>x.cited_sections)))), f=>{
    const rows = all.filter(x=>(!f.severity||x.severity===f.severity) && (!f.ministry||x.ministry===f.ministry)
      && (!f.section||x.cited_sections.includes(f.section)) && matches(f.query,x.pevl_id,x.he_id,x.he_title,x.ministry,x.ponsi_excerpt));
    const red = rows.filter(x=>x.severity==='CONSTITUTIONAL_CONFLICT');
    return { rows, summary: `<div class="law-rank">${ranking('Ehtoja ja erityismenettelyjä',red.map(x=>x.ministry))}
      ${ranking('Viitatuimmat pykälät',rows.flatMap(x=>x.cited_sections))}</div>` };
  }, row=>opinion(row),params);
}
const registered = '<span class="law-pill">Avoimuusrekisterin Y-tunnus</span>';
const registryLink = id => id ? `<a href="#/organisaatio/${encodeURIComponent(id)}">${registered} ${e(id)}</a>` : '';
const nameMatchLink = id => id ? `<a href="#/organisaatio/${encodeURIComponent(id)}">Nimiosuma · ${e(id)}</a>` : '';
const method = 'Luvut koskevat julkaistuja kirjallisia lausuntoja. Y-tunnusosuma edellyttää samaa tunnusta lausunnossa ja rekisterissä. Nimiosuma perustuu yhtenäistettyyn nimeen, joka viittaa yhteen rekisterin Y-tunnukseen. Nimiosuma ei vahvista henkilöllisyyttä tai organisaatiota. Luokat perustuvat lausuntojen otsikoihin.';
const statementCount = n => num(n) + (n === 1 ? ' lausunto' : ' lausuntoa');
function experts(host,data,params) {
  const panels = data.byCommittee;
  host.innerHTML = note(method + ' Rekisteri ' + date(data.registerDate) + '. Rajattu pois ' + num(data.excluded.noPdf) + ' ilman PDF-liitettä ja ' + num(data.excluded.noCommittee) + ' ilman valiokuntatunnusta.') +
    '<p><a href="#/valiokunnat">Valiokuntien jäsenet ja sidonnaisuudet →</a></p><div></div>';
  collection(host.lastChild, filters(select('committee','Valiokunta',options(Object.keys(panels))) +
    select('category','Tahon tyyppi',Object.fromEntries(Object.entries(groups).filter(([key])=>key!=='individual')))+select('register','Avoimuusrekisteri',{yes:'Kaikki osumat',id:'Y-tunnusosuma',name:'Nimiosuma'}),'Hae organisaatiota'), f=>{
    const names = new Map();
    let total = 0, hits = 0, nameMatches = 0;
    for (const [id,panel] of Object.entries(panels)) {
      if (f.committee && f.committee!==id) continue;
      total += panel.total; hits += panel.registered; nameMatches += panel.nameMatches || 0;
      for (const row of panel.organizations) {
        const name = row.id || organisationKey(row.name);
        if (!names.has(name)) names.set(name,{ ...row, count:0 });
        names.get(name).count += row.count;
      }
    }
    const rows = [...names.values()].filter(r=>(!f.category||f.category===r.category)&&(!f.register || (f.register === 'id' ? r.id : f.register === 'name' ? r.registryNameId : r.id || r.registryNameId)) && matches(f.query,r.name,r.id,r.registryNameId))
      .sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'fi'));
    return { rows, summary:stats([[f.committee||'Kaikki valiokunnat',statementCount(total)],['Y-tunnusosumia',num(hits)],['Nimiosumia',num(nameMatches)],['Osuus lausunnoista',share(hits + nameMatches,total)]]) +
      note('Osuus lasketaan kaikista valittujen valiokuntien lausunnoista. Muut rajaukset koskevat organisaatiolistaa.') };
  }, r=>`<article class="law-card"><h2>${e(r.name)}</h2><p>${groups[r.category]} ${registryLink(r.id)}${nameMatchLink(r.registryNameId)}</p>
    <strong>${statementCount(r.count)}</strong> · Esimerkki ${pdf(r.example)}</article>`,params);
}
async function expertDetail(host,id) {
  const index = await load('committee_experts');
  const bill = index.byMatter[id];
  if (!bill) { host.textContent = 'Tähän asiaan ei löytynyt julkaistuja lausuntoja aineistosta.'; return; }
  const sources = await Promise.all(bill.years.map(y=>load('experts-'+y)));
  const all = sources.flatMap(source=>source.rows.filter(r=>r.matter_id===id)).sort((a,b)=>b.date.localeCompare(a.date));
  host.innerHTML = note(method) + '<div></div>';
  collection(host.lastChild,filters(select('committee','Valiokunta',options(all.map(r=>r.committee_code)))+select('category','Tahon tyyppi',groups),'Hae henkilöä tai tahoa'),f=>{
    const rows = all.filter(r=>(!f.committee||f.committee===r.committee_code)&&(!f.category||f.category===r.category)&&matches(f.query,r.label,r.y_tunnus));
    const hits = rows.filter(r=>r.is_registered_lobbyist).length;
    const nameMatches = rows.filter(r=>r.registryNameId).length;
    const counts = Object.entries(groups).map(([k,name])=>[name,rows.filter(r=>r.category===k).length]).filter(([,n])=>n);
    let topRows = rows.length===all.length ? bill.top_invited_orgs?.map(r=>[r.name,r.count]) : null;
    if (!topRows) {
      const names = new Map(), labels = [];
      for (const r of rows) {
        if (!r.organization) continue;
        const key = r.y_tunnus || organisationKey(r.organization);
        if (!names.has(key)) names.set(key,r.organization);
        labels.push(names.get(key));
      }
      topRows = ranked(labels);
    }
    const top = topRows.length ? '<div class="law-rank">'+rankList('Eniten lausuntoja',topRows)+'</div>' : '';
    return { rows, summary: note('Y-tunnusosumia '+hits+' · Nimiosumia '+nameMatches+' · '+share(hits + nameMatches,rows.length))+
      `<div class="law-bar" aria-hidden="true">${counts.map(([,n])=>`<span style="flex:${n}"></span>`).join('')}</div>
      <ul class="law-key">${counts.map(([name,n])=>`<li>${name} ${n}</li>`).join('')}</ul>` + top };
  },r=>`<article class="law-card"><strong>${e(r.label)}</strong> ${registryLink(r.y_tunnus)}${nameMatchLink(r.registryNameId)}
    <p>${e(r.subcommittee||r.committee_code)} · ${date(r.date)} · ${groups[r.category]} · ${pdf(r.statement_url)}</p></article>`);
}
const ministryLabel = row => row.ministry || 'Ministeriö ei tiedossa';
function euCard(row,links,compact=false) {
  const id = row.he_id || row.matter_id;
  const refs = row.eu_references.map(ref=>links[ref]?.startsWith('https://eur-lex.europa.eu/')
    ? `<a href="${e(links[ref])}">${e(ref)} ↗</a>` : e(ref));
  return `<article class="law-card"><div class="law-meta"><span class="law-pill">${row.he_id ? (row.eu_origin ? 'EU-tausta · täytäntöönpanoviite' : 'EU-tausta · säädösviite') : row.grand_committee ? 'Suuri valiokunta' : 'EU-asia'}</span>
    ${e(ministryLabel(row))} · ${date(row.date)}</div>${compact?'':title(id,row.title||row.he_title,row.local)}
    ${row.evidence ? `<blockquote>${e(row.evidence)}</blockquote>` : ''}
    ${row.reference_note ? note(e(row.reference_note)) : ''}
    <p>${refs.slice(0,4).join(' · ') || e(row.keywords?.join(', ') || '')}</p>
    ${refs.length>4 ? `<details><summary>Muut säädösviitteet (${refs.length-4})</summary><p>${refs.slice(4).join(' · ')}</p></details>` : ''}
    ${(row.decisions||[]).map(d=>`<details><summary>${e(d.id)} · ${date(d.date)}</summary><blockquote>${e(d.text)}</blockquote>${pdf(d.url)}</details>`).join('')}</article>`;
}
function europe(host,data,params) {
  const all = [...data.cases,...data.tags].sort((a,b)=>b.date.localeCompare(a.date));
  host.innerHTML = note('Mukana ovat U- ja E-asiat sekä hallituksen esitykset, joissa on EU-säädösviite tai täytäntöönpanoon liittyvä maininta. Pelkkä viite ei osoita täytäntöönpanoa. Suuren valiokunnan kannasta näytetään päätösesitys, kun se on saatavilla.')+'<div></div>';
  collection(host.lastChild,filters(select('type','Asia',{U:'U-kirjelmä',E:'E-selvitys',HE:'Hallituksen esitys',origin:'Täytäntöönpanoviite',grand:'Suuren valiokunnan lausunto tai mietintö'})+
    select('ministry','Ministeriö',options(all.map(ministryLabel)))+select('year','Vuosi',options(all.map(x=>x.date?.slice(0,4))))), f=>{
    const rows = all.filter(x=>(!f.type || (f.type==='grand'?x.decisions?.length:f.type==='origin'?x.eu_origin:(x.type||'HE')===f.type)) &&
      (!f.ministry||ministryLabel(x)===f.ministry)&&(!f.year||x.date.startsWith(f.year))&&matches(f.query,x.title,x.he_title,x.he_id,x.matter_id,...x.eu_references));
    return { rows };
  },r=>euCard(r,data.links),params);
}
const elapsed = n => n==null ? '—' : num(n)+' pv';
function threshold(row, compact = false) {
  if (!row.reached) return '—';
  const href = row.threshold_url || 'https://www.kansalaisaloite.fi/api/v1/supports-by-date/' + encodeURIComponent(row.initiative_id);
  const source = row.threshold_url ? 'Yle' : 'Päivätilasto';
  return `${compact?'':date(row.reached)+' · '}${elapsed(row.days_to_50k)} <a href="${e(href)}">${source} ↗</a>`;
}
function initiativeCard(row,compact=false) {
  const vote = row.party_vote_breakdown;
  return `<article class="law-card"><div class="law-meta"><span class="law-pill">${outcomes[row.outcome||'UNLINKED']}</span>
    ${num(row.support_count)} kannatusilmoitusta · <a href="https://www.kansalaisaloite.fi/fi/aloite/${encodeURIComponent(row.initiative_id)}">Kansalaisaloite.fi ↗</a></div>
    ${compact?'':row.kaa_id?title(row.kaa_id,row.title,row.local):`<h2>${e(row.title)}</h2>`}
    <p>Keräys alkoi ${date(row.launched_date)} · 50 000 kannattajaa ${threshold(row)}</p>
    ${row.kaa_id ? `<p>Jätetty ${date(row.sent_to_parliament_date)} · Valiokunnassa ${elapsed(row.days_in_committee)} · Eduskunnassa ${elapsed(row.total_parliament_days)}
      ${row.decided_date ? ' · Päättynyt '+date(row.decided_date):''}</p>`:''}
    ${vote ? `<details><summary>Ratkaiseva äänestys ryhmittäin</summary>
      <p><a href="#/votes/${encodeURIComponent(row.vote_id)}">${e(row.question)}</a></p>
      <div class="law-scroll" tabindex="0" role="region" aria-label="Äänet eduskuntaryhmittäin"><table><caption>Aloitteen puolesta äänestettiin ${row.support_choice==='ei'?'EI':'JAA'}</caption>
      <thead><tr><th>Ryhmä</th><th>Jaa</th><th>Ei</th><th>Tyhjä</th><th>Poissa</th></tr></thead><tbody>
      ${Object.entries(vote).map(([party,r])=>`<tr><th scope="row">${e(party.toUpperCase())}</th><td>${r.jaa}</td><td>${r.ei}</td><td>${r.tyhjaa}</td><td>${r.poissa}</td></tr>`).join('')}
      </tbody></table></div></details>`:''}</article>`;
}
function initiativeTable(rows) {
  return `<div class="law-scroll law-comparison" tabindex="0" role="region" aria-label="Kansalaisaloitteiden vertailu">
    <table><caption>Kansalaisaloitteiden kannatus ja käsittelyajat</caption>
      <thead><tr><th>Aloite</th><th>Kannatus</th><th>Aika 50 000:een</th><th>Valiokunnassa</th><th>Eduskunnassa</th><th>Päätös</th></tr></thead>
      <tbody>${rows.map(r=>{
        const href = r.kaa_id ? matterLink(r.kaa_id,r.local) : 'https://www.kansalaisaloite.fi/fi/aloite/' + encodeURIComponent(r.initiative_id);
        return `<tr><th scope="row"><a href="${e(href)}">${e(r.title)}</a>${r.kaa_id?'<br>'+e(r.kaa_id):''}</th>
          <td>${num(r.support_count)}</td><td>${threshold(r,true)}</td><td>${elapsed(r.days_in_committee)}</td>
          <td>${elapsed(r.total_parliament_days)}</td><td>${outcomes[r.outcome||'UNLINKED']}</td></tr>`;
      }).join('')}</tbody></table></div>`;
}
function supportMatrix(rows) {
  const parties = [...new Set(rows.flatMap(r=>Object.keys(r.party_vote_breakdown)))].sort();
  return `<div class="law-scroll law-support" tabindex="0" role="region" aria-label="Eduskuntaryhmien kannatus">
    <table><caption>Aloitteen puolesta annetut äänet / kaikki jaa- ja ei-äänet. Tyhjät ja poissaolot eivät sisälly lukuihin.</caption>
      <thead><tr><th scope="col">Ratkaiseva äänestys</th>${parties.map(p=>`<th scope="col">${e(p.toUpperCase())}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r=>`<tr><th scope="row"><a href="#/votes/${encodeURIComponent(r.vote_id)}">${e(r.kaa_id)}</a> · ${r.support_choice==='ei'?'EI':'JAA'}<br>${e(r.title)}</th>
        ${parties.map(p=>{
          const record = r.party_vote_breakdown[p];
          const total = record && record.jaa + record.ei;
          return `<td>${total ? record[r.support_choice]+' / '+total : '—'}</td>`;
        }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function initiatives(host,data,params) {
  const active = data.rows.filter(r=>r.kaa_id || r.launched_date>='2023-01-01');
  host.innerHTML = stats([['Vähintään 50 000',active.length],['Eduskuntaan',active.filter(r=>r.kaa_id).length],
    ['Valiokuntaan',active.filter(r=>r.committee_start).length],['Hyväksytty',active.filter(r=>r.outcome==='APPROVED').length],
    ['Hylätty',active.filter(r=>r.outcome==='REJECTED').length],['Rauennut',active.filter(r=>r.outcome==='LAPSED').length]])+
    note('Mukana ovat vaalikauden KAA-asiat ja vuodesta 2023 alkaneet keräykset. Kesto on kulunut aika kalenteripäivinä, keskeneräisissä asioissa aineiston päivään asti. Viiva tarkoittaa, ettei ajankohtaa voitu todentaa. Äänitaulukko näytetään vain, jos äänestys koski suoraan aloitteen hyväksymistä tai hylkäämistä.') + '<div></div>';
  collection(host.lastChild,filters(select('outcome','Päätös',outcomes)+select('sort','Järjestä',{sent:'Eduskunnassa uusimmat',count:'Eniten kannatusta',fast:'Nopeimmin 50 000',committee:'Pisimpään valiokunnassa'},'')+
    select('layout','Näytä',{cards:'Aloitteet ja äänestykset',table:'Vertailutaulukko',support:'Kannatus ryhmittäin'},'')),f=>{
    const rows = active.filter(r=>(!f.outcome||f.outcome===(r.outcome||'UNLINKED'))&&matches(f.query,r.title,r.kaa_id,r.initiative_id));
    rows.sort((a,b)=>f.sort==='fast'?(a.days_to_50k??Infinity)-(b.days_to_50k??Infinity):
      f.sort==='count'?b.support_count-a.support_count:f.sort==='committee'?(b.days_in_committee??-1)-(a.days_in_committee??-1):
      (b.sent_to_parliament_date||'').localeCompare(a.sent_to_parliament_date||''));
    if (f.layout==='support') return {rows:rows.filter(r=>r.party_vote_breakdown),table:supportMatrix};
    return {rows,table:f.layout==='table'?initiativeTable:null};
  },r=>initiativeCard(r),params);
}
export async function renderLaw(root,{route,current,params}) {
  const path = route.page==='valiokunnat' ? 'valiokunnat/asiantuntijat' : route.page;
  const [name,file] = pages[path];
  const data = await load(file);
  if (!current()) return;
  root.innerHTML = `<div class="page law" lang="fi"><header class="page-head"><div><a href="#/legislation">Lakiasiat</a><h1>${name}</h1></div>
    <div class="updated">Aineisto ${date(data.date)}</div></header>${menu(path)}<div data-law-host></div></div>`;
  ({perustuslaki:constitutional,'valiokunnat/asiantuntijat':experts,'eu-asiat':europe,kansalaisaloitteet:initiatives})[path](root.querySelector('[data-law-host]'),data,params);
}

export function mountLawDetail(root,id) {
  const anchor = root.querySelector('.page-head,.easy-hero');
  if (!anchor || root.querySelector('.law-menu')) return;
  const { scrollX: left, scrollY: top } = window;
  anchor.insertAdjacentHTML('afterend',menu('') + (id ? '' :
    '<details class="law law-comparisons" lang="fi"><summary>Lakimuutokset · valitut vertailut</summary><ul></ul></details>'));
  window.scrollTo({ left, top, behavior: 'instant' });
  if (!id) {
    const comparisons = root.querySelector('.law-comparisons');
    comparisons.ontoggle = async () => {
      const list = comparisons.querySelector('ul');
      if (!comparisons.open || list.hasChildNodes()) return;
      list.innerHTML = '<li>Ladataan vertailuja…</li>';
      try {
        const index = await load('diffs/index');
        const bills = await Promise.all(Object.entries(index).map(async ([matter,file])=>{
          if (!/^he-\d+-\d{4}-vp\.json$/u.test(file)) throw new Error('Invalid comparison');
          const record = await load('diffs/' + file.slice(0,-5));
          if (record.matter!==matter) throw new Error('Matter mismatch');
          const names = [...new Set(record.sections.map(s=>s.statute_name))].join(', ');
          return `<li><a href="${e(matterLink(matter,true))}">${e(matter)} · ${e(names)}</a></li>`;
        }));
        list.innerHTML = bills.join('');
      } catch {
        list.innerHTML = '<li>Vertailuja ei voitu ladata.</li>';
      }
    };
    return;
  }
  const panel = document.createElement('div');
  panel.className = 'law';
  panel.lang = 'fi';
  root.querySelector('.law-menu').after(panel);
  const related = document.createElement('div');
  panel.append(related);
  panel.insertAdjacentHTML('beforeend','<details class="law-experts"><summary>Asiantuntijat</summary><div></div></details>');
  const details = panel.lastChild;
  if (id.startsWith('HE ')) {
    const diff = document.createElement('details');
    diff.className = 'law-changes';
    diff.innerHTML = '<summary>Lakimuutokset</summary><div></div>';
    import('./law-diffs.js').then(m=>m.mountLawDiff(diff.lastChild,id))
      .then(available=>{if(available) panel.append(diff);})
      .catch(()=>{diff.textContent='Lakimuutoksia ei voitu ladata.';panel.append(diff);});
  }
  window.scrollTo({ left, top, behavior: 'instant' });
  details.ontoggle = async () => {
    const host = details.lastChild;
    if (!details.open || host.hasChildNodes()) return;
    host.textContent = 'Ladataan lausuntoja…';
    try { await expertDetail(host,id); }
    catch { host.innerHTML = '<p role="alert">Lausuntoja ei voitu ladata.</p>'; }
  };
  const display = async () => {
    if (id.startsWith('HE ')) {
      const data = await load('pevl_monitor');
      const statements = data.assessments.filter(r=>r.he_id===id);
      related.innerHTML = statements.length ? statements.map(r=>opinion(r,true)).join('')+note(warning) :
        note('<span class="law-pill">PeVL · Ei lausuntoa aineistossa</span> ' + date(data.date) + '.');
    }
    if (/^(HE|U|E) /u.test(id)) {
      const eu = await load('eu_matters');
      const item = eu.tags.find(r=>r.he_id===id) || eu.cases.find(r=>r.matter_id===id);
      if (item) related.insertAdjacentHTML('beforeend',euCard(item,eu.links,true));
    }
    if (id.startsWith('KAA ')) {
      const row = (await load('citizens_initiatives')).rows.find(r=>r.kaa_id===id);
      if (row) related.innerHTML = initiativeCard(row,true);
    }
  };
  display().catch(()=>related.insertAdjacentHTML('beforeend','<p role="alert">Kaikkia seurantatietoja ei voitu ladata.</p>'));
}
