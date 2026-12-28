import { escapeHTML as e, fetchJSONWithTimeout, formatDate } from './app-utils.js';
import { expires2023, helsinkiDate } from './campaign-finance-data.js';

const sources = {
  avoimuusrekisteri: 'Avoimuusrekisteri', sidonnaisuudet: 'Sidonnaisuudet ja tulot',
  vaalirahoitus: 'Vaalirahoitus', puoluerahoitus: 'Puoluerahoitus'
};
const datasets = {
  lobbying: 'Lobbausaiheet', interests: 'Sidonnaisuudet ja tulot', campaign: 'Vaalirahoitus',
  receipts: 'Puolueiden tuet 2025–2026', loans: 'Puolueiden lainat 2025–2026'
};
const types = { ADDED: 'Lisätty', MODIFIED: 'Muokattu', REMOVED: 'Poistunut', LATE_FILING: 'Määräajan jälkeen' };
const fields = {
  categorySv: 'Ruotsinkielinen luokka', declared: 'Ilmoitettu', companyId: 'Organisaation tunnus',
  category: 'Luokka', description: 'Kuvaus', descriptionSv: 'Ruotsinkielinen kuvaus', actor: 'Ilmoittaja',
  topic: 'Aihe', customer: 'Asiakas', methods: 'Yhteydenpitotavat', otherMethod: 'Muu yhteydenpitotapa',
  targets: 'Kohteiden tunnukset', reported: 'Ilmoituspäivä', periodStart: 'Kauden alku', periodEnd: 'Kauden loppu',
  activityType: 'Toimintamuoto', filed: 'Saapumispäivä', amended: 'Muokkauspäivä', recipient: 'Saaja',
  count: 'Ilmoitusrivejä', funding: 'Rahoitus', expenses: 'Kulut', own: 'Omat varat', loans: 'Lainat',
  individuals: 'Yksityishenkilöt', companies: 'Yritykset', party: 'Puolue', partyAssociations: 'Puolueyhdistykset',
  other: 'Muu tuki', transferred: 'Välitetty tuki', receipts: 'Tuki',
  individual: 'Tuki yksityishenkilöiltä', organization: 'Tuki organisaatioilta'
};
const euros = new Intl.NumberFormat('fi-FI', { style: 'currency', currency: 'EUR' });
const monthFormat = new Intl.DateTimeFormat('fi-FI', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthLabel = month => monthFormat.format(new Date(month + '-01T00:00:00Z'));
const date = value => e(formatDate(value));
const deadlineSource = 'https://www.vaalirahoitusvalvonta.fi/material/sites/julkinenpalvelu/vaalirahoitus/vaalirahoituksen-eduskuntakertomukset/kg5jdozgg/VTV_EK2023_FI_K20-2023vp.pdf#page=18';

export function filterEvents(events, { source, type, query }, today = helsinkiDate()) {
  const search = query.trim().toLocaleLowerCase('fi');
  return events.filter(event => (today < expires2023 || event.source !== 'vaalirahoitus')
    && (!source || event.source === source) && (!type || event.event_type === type)
    && (!search || [event.entity_name, event.entity_id, event.reference, event.record_id,
      ...event.changes.flatMap(c=>c.field==='companyId' ? [c.before,c.after] : /^\d{7}-\d$/u.test(c.field) ? [c.field] : [])]
      .some(value => String(value || '').toLocaleLowerCase('fi').includes(search))));
}

function evidenceLink(event) {
  if (event.source === 'vaalirahoitus' && /^\d{6}$/u.test(event.record_id)) {
    const key = event.record_id;
    return `https://www.vaalirahoitusvalvonta.fi/fi/index/vaalirahoitus/ilmoituksetvaaleittain/eduskuntavaalit2023/${key.slice(0, 2)}/${key.slice(2)}/vaalirahoitusilmoitus.html`;
  }
  if (event.source === 'sidonnaisuudet') return '#/influence/' + encodeURIComponent(event.entity_id);
  if (event.source === 'avoimuusrekisteri') return '#/influence?tab=lobbying&actor=' + encodeURIComponent(event.entity_name);
  const year = encodeURIComponent(event.reference);
  if (event.dataset === 'receipts') {
    return '#/elections/funding/parties?year=' + year + '&recipient=' + encodeURIComponent(event.entity_id || event.entity_name);
  }
  return '#/rahoitus?year=' + year;
}

function fieldDiff({ field, before, after }) {
  if (field === 'deadline') return `<p><a href="${deadlineSource}">VTV:n määräpäivä</a> ${date(before)} · Saapunut ${date(after)}</p>`;
  const show = value => value == null || value === '' ? '—' : typeof value === 'boolean' ? (value ? 'Kyllä' : 'Ei')
    : e(typeof value === 'number' && field !== 'count' ? euros.format(value) : value);
  return `<div class="watch-diff"><strong>${e(fields[field] || field)}</strong>
    <del><span>Ennen</span> ${show(before)}</del><ins><span>Nyt</span> ${show(after)}</ins></div>`;
}

export function eventCard(event) {
  return `<li><time datetime="${e(event.detected_at)}">${date(event.detected_at)}</time>
    <article><div class="watch-meta"><strong>${e(types[event.event_type])}</strong> ${e(datasets[event.dataset])} · ${e(event.reference)}</div>
    <h2><a href="${e(evidenceLink(event))}">${e(event.entity_name)} ↗</a></h2>
    ${event.event_type === 'LATE_FILING' ? '' : `<p>${e(event.summary)}</p>`}
    ${event.changes.map(fieldDiff).join('')}</article></li>`;
}

const options = entries => Object.entries(entries).map(([key, label]) => `<option value="${e(key)}">${e(label)}</option>`).join('');
const getLog = name => fetchJSONWithTimeout('./data/diffs/changelog_' + name + '.json', { cache: 'no-store' });

export async function renderWatchdog(root, { current }) {
  const index = await getLog('latest');
  if (!current()) return;
  const months = index.months.filter(item => /^\d{4}-\d{2}$/u.test(item.month));
  root.innerHTML = `<div class="page watchdog" lang="fi">
    <header class="page-head"><div><div class="eyebrow">Julkiset ilmoitukset</div><h1>Muutosloki</h1>
      <p class="lead">Seuraa eduskunnan, avoimuusrekisterin ja VTV:n tietoihin tulleita muutoksia.</p></div>
      <div class="updated">Seuranta alkoi ${date(index.started)}</div></header>
    <details class="watch-coverage"><summary>Mitä verrataan?</summary>
      <p>Päivä kertoo, milloin Vahtikissa havaitsi muutoksen. Poistunut merkintä voi johtua myös lähteen tunnisteiden tai kattavuuden muutoksesta.</p>
      <p>Ensimmäinen aineisto toimii vertailupohjana. Vuoden 2023 vaalirahoitusilmoituksista näytetään myös alkuperäiset saapumispäivät, jotka ylittivät <a href="${deadlineSource}">VTV:n määräajan</a>. Myöhempi korjaus ei yksin merkitse myöhästymistä.</p>
      <p>Puoluerahoituksesta verrataan saajakohtaisia vuosisummia, tukea tukijatyypeittäin ja rivimääriä. Yksityisten tukijoiden nimiä ei arkistoida.</p>
      <ul>${index.coverage.map(item => `<li>${e(datasets[item.key])} · ${e(item.count)} riviä · ${date(item.observed)}</li>`).join('')}</ul>
    </details>
    <div class="watch-filters">
      <label>Hae nimellä tai tunnuksella<input type="search" data-watch-query></label>
      <label>Rekisteri<select data-watch-source><option value="">Kaikki rekisterit</option>${options(sources)}</select></label>
      <label>Muutos<select data-watch-type><option value="">Kaikki muutokset</option>${options(types)}</select></label>
      <label>Havaintokuukausi<select data-watch-month>${months.map(({ month }) => `<option value="${month}">${monthLabel(month)}</option>`).join('') || '<option value="">Ei havaintoja</option>'}</select></label>
    </div>
    <p role="status" data-watch-count></p><ol class="watch-timeline" data-watch-feed></ol>
    <button type="button" class="watch-more" hidden>Näytä lisää</button>
  </div>`;
  const find = name => root.querySelector('[data-watch-' + name + ']');
  const query = find('query'), source = find('source'), type = find('type'), month = find('month');
  const feed = find('feed'), count = find('count'), more = root.querySelector('.watch-more');
  const cache = new Map([[month.value, index.events]]);
  let limit = 30;
  function draw() {
    const events = cache.get(month.value);
    if (!events) return;
    const matches = filterEvents(events, { source: source.value, type: type.value, query: query.value });
    count.textContent = matches.length ? `${matches.length} havaintoa` : 'Ei havaintoja näillä rajauksilla.';
    feed.innerHTML = matches.slice(0, limit).map(eventCard).join('');
    more.hidden = limit >= matches.length;
  }
  for (const control of [query, source, type]) control.oninput = () => { limit = 30; draw(); };
  more.onclick = () => { limit += 30; draw(); feed.children[limit - 30]?.querySelector('a')?.focus(); };
  month.onchange = async () => {
    const selected = month.value;
    limit = 30;
    if (!cache.has(selected)) {
      count.textContent = 'Ladataan…';
      feed.replaceChildren();
      more.hidden = true;
      try {
        const page = await getLog(selected);
        if (page.month !== selected) throw new Error('Month mismatch');
        cache.set(selected, page.events);
      } catch {
        if (current() && selected === month.value) count.textContent = 'Kuukauden tietoja ei voitu ladata. Valitse kuukausi uudelleen.';
        return;
      }
    }
    if (current() && selected === month.value) draw();
  };
  draw();
}
