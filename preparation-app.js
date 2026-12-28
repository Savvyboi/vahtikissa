import { snapshotTime } from './editorial.js';
import { escapeHTML as e, fetchJSONWithTimeout } from './app-utils.js';

const labels = {
  PREPARATION:'Valmistelussa',
  OPEN_FOR_COMMENT:'Avoinna palautteelle',
  SUBMITTED_TO_PARLIAMENT:'Eduskunnassa'
};
const localDay = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone:'Europe/Helsinki', year:'numeric', month:'2-digit', day:'2-digit'
}).format(new Date());
export function preparationDays(deadline, today = localDay()) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(deadline || '')) return null;
  const n = (Date.parse(deadline) - Date.parse(today)) / 86400000;
  return Number.isInteger(n) ? n : null;
}
export function openRequests(project, today = localDay()) {
  const records = project.consultations || (project.consultation ? [project.consultation] : []);
  return records.filter(c => {
    const days = preparationDays(c.deadline,today);
    return days !== null && days >= 0 && (!c.published || c.published <= today);
  });
}
export function openConsultation(project, today = localDay()) {
  return openRequests(project,today).length > 0;
}
const date = value => /^\d{4}-\d{2}-\d{2}$/u.test(value || '')
  ? value.split('-').reverse().join('.') : 'Ei ilmoitettu';
const safeHanke = url => /^https:\/\/valtioneuvosto\.fi\/hanke\?tunnus=[A-Z0-9%:/.]+$/iu.test(url || '');
const safeConsultation = url => /^https:\/\/uusi\.lausuntopalvelu\.fi\/fi\/proposals\/[\da-f-]{36}$/iu.test(url || '');
const link = (url, label) => `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} <span aria-hidden="true">↗</span></a>`;
function card(p, today, lang) {
  const requests = openRequests(p,today);
  const open = requests.length > 0;
  const status = open ? 'OPEN_FOR_COMMENT' : p.linked_he_id ? 'SUBMITTED_TO_PARLIAMENT' : 'PREPARATION';
  return `<article class="prep-card">
    <div class="prep-meta"><span class="prep-status ${open ? 'prep-open' : ''}">${e(labels[status])}</span>
      ${open && p.linked_he_id ? '<span class="prep-status">'+labels.SUBMITTED_TO_PARLIAMENT+'</span>' : ''}<span>${e(p.project_id)}</span></div>
    <h2>${e(p.title)}</h2>
    <p class="prep-ministry">${e(p.ministry)}${p.start_date ? ' · Alkanut ' + e(date(p.start_date)) : ''}</p>
    ${p.target_date ? `<p>Arvioitu päättyminen ${e(date(p.target_date))}</p>` : ''}
    ${p.summary ? `<details><summary>Hankkeen kuvaus</summary><p class="prep-description">${e(p.summary)}</p></details>` : ''}
    ${requests.filter(c=>safeConsultation(c.lausuntopalvelu_url)).map(c=>{
      const remaining = preparationDays(c.deadline,today);
      return `<div class="prep-deadline"><strong>Lausuntoaika päättyy ${e(date(c.deadline))}</strong>
      <span>${remaining === 0 ? 'Tänään' : remaining === 1 ? 'Huomiseen' : remaining + ' päivää jäljellä'}</span>
      ${link(c.lausuntopalvelu_url,'Anna lausunto Lausuntopalvelussa')}</div>`;
    }).join('')}
    <div class="prep-links">${safeHanke(p.hankeikkuna_url) ? link(p.hankeikkuna_url,'Hankeikkunan hanke') : ''} ${snapshotTime(lang, p)}
    ${/^HE \d+\/\d{4} vp$/u.test(p.linked_he_id || '') ? link('https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/' + encodeURIComponent(p.linked_he_id), p.linked_he_id) : ''}</div>
  </article>`;
}
let request;
function load() {
  return request ||= fetchJSONWithTimeout('./data/lawmaking/pre_parliament.json', {timeout:25000})
    .catch(error => { request = null; throw error; });
}

export async function renderPreparation(root, {route, params, current = () => true, lang} = {}) {
  root.innerHTML = '<div class="page preparation" lang="fi"><p role="status">Ladataan valmisteluhankkeita…</p></div>';
  let data;
  try { data = await load(); }
  catch {
    if (current()) root.innerHTML = '<div class="page preparation" lang="fi"><h1>Valmistelussa</h1><p role="alert">Hankkeita ei voitu ladata.</p><button type="button" data-prep-retry>Yritä uudelleen</button></div>';
    root.querySelector('[data-prep-retry]')?.addEventListener('click', () => renderPreparation(root,{route,params,current,lang}));
    return;
  }
  if (!current()) return;
  root.innerHTML = `<div class="page preparation" lang="fi">
    <header class="page-head"><div><a href="#/legislation">Lakiasiat</a><h1>Valmistelussa</h1></div><div class="updated">Aineisto ${e(date(data.date))}</div></header>
    <p>Seuraa ministeriöiden lainsäädäntöhankkeita ja löydä lausuntopyynnöt, joihin voit vastata.</p>
    <div class="prep-tabs" role="group" aria-label="Näkymä">
      <button type="button" data-prep-tab="open">Avoinna kansalaispalautteelle nyt</button>
      <button type="button" data-prep-tab="projects">Ministeriöiden hankkeet</button>
    </div>
    <div class="prep-filters"><label>Hae hanketta<input type="search" data-prep-search placeholder="Nimi tai hanketunnus"></label>
      <label data-prep-ministry-label>Ministeriö<select data-prep-ministry><option value="">Kaikki ministeriöt</option></select></label></div>
    <p role="status" data-prep-count></p><div data-prep-results></div><button hidden type="button" class="prep-more">Näytä lisää</button>
    <p class="prep-note">Lähteet ovat <a href="https://api.hankeikkuna.fi/api" target="_blank" rel="noopener noreferrer">Hankeikkuna</a> ja <a href="https://uusi.lausuntopalvelu.fi/fi/proposals" target="_blank" rel="noopener noreferrer">Lausuntopalvelu</a>. Hankkeet ovat Hankeikkunassa käynnissä olevia lainsäädäntöhankkeita, myös asetushankkeita. Lausuntopyynnöt yhdistetään hanketunnuksella tai asianumerolla. Määräajat tarkistetaan Suomen päivämäärän mukaan.</p>
  </div>`;
  const host = root.querySelector('.preparation');
  const search = host.querySelector('[data-prep-search]');
  const ministry = host.querySelector('[data-prep-ministry]');
  const ministryLabel = host.querySelector('[data-prep-ministry-label]');
  const result = host.querySelector('[data-prep-results]');
  const more = host.querySelector('.prep-more');
  const tabs = [...host.querySelectorAll('[data-prep-tab]')];
  for (const name of [...new Set(data.projects.map(p => p.ministry))].sort((a,b)=>a.localeCompare(b,'fi'))) {
    const option = document.createElement('option');
    option.value = name; option.textContent = name; ministry.append(option);
  }
  let tab = params?.get?.('tab') === 'projects' ? 'projects' : 'open';
  let limit = 20;
  const draw = () => {
    const today = localDay();
    for (const button of tabs) button.setAttribute('aria-pressed',String(button.dataset.prepTab === tab));
    ministryLabel.hidden = tab === 'open';
    const query = search.value.trim().toLocaleLowerCase('fi');
    const rows = data.projects.filter(p => (tab !== 'open' || openConsultation(p,today))
      && (tab !== 'projects' || !ministry.value || p.ministry === ministry.value)
      && (!query || [p.title,p.project_id,p.ministry,p.summary].join(' ').toLocaleLowerCase('fi').includes(query)));
    if (tab === 'open') rows.sort((a,b)=>openRequests(a,today)[0].deadline.localeCompare(openRequests(b,today)[0].deadline) || a.title.localeCompare(b.title,'fi'));
    host.querySelector('[data-prep-count]').textContent = rows.length.toLocaleString('fi-FI') + ' hanketta';
    result.innerHTML = rows.length ? rows.slice(0,limit).map(p=>card(p,today,lang)).join('') :
      '<p>Ei hankkeita tällä rajauksella.</p>';
    more.hidden = limit >= rows.length;
  };
  for (const button of tabs) button.onclick = () => { tab = button.dataset.prepTab; limit = 20; draw(); };
  search.oninput = ministry.onchange = () => { limit = 20; draw(); };
  more.onclick = () => { limit += 20; draw(); };
  draw();
}
