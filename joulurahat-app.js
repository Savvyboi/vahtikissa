import { escapeHTML as e, fetchJSONWithTimeout } from './app-utils.js';
import { expenseNames } from './budget-utils.js';
import { bindExportButtons, exportButtons } from './data-tools.js';
import { preserveFocus } from './collection-tools.js';
import { indexJoulurahat, readSelection, selectionHash, compareJoulurahat } from './joulurahat.js';

let index;
const PAGE_SIZE = 8;
const star = `<svg aria-hidden="true" focusable="false" viewBox="-50 -50 100 100">
  ${Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45})">
    <path d="M0 -47 L9 -24 L0 -10 L-9 -24 Z" fill="currentColor"/>
    <path d="M0 -40 L0 -17" stroke="var(--paper)" stroke-width="2"/>
    <circle cx="15" cy="-36" r="2.5" fill="var(--jr-gold)"/>
  </g>`).join('')}
  <circle r="6" fill="var(--jr-gold)"/>
</svg>`;

export async function renderJoulurahat(root, { lang, view, params, current, retry }) {
  const L = (fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;
  const title = L('Eduskunnan joulurahat', 'Riksdagens julklappspengar', 'Parliament’s Christmas allocations');
  const back = `<a class="jr-back" href="#/budget">← ${L('Valtion budjetti', 'Statsbudgeten', 'State budget')}</a>`;
  const wrapper = `${view === 'simple' ? 'easy-page' : 'page'} jr-page`;
  if (!index) {
    root.innerHTML = `<div class="${wrapper}">${back}<h1>${title}</h1><p role="status">${L('Haetaan tietoja…', 'Hämtar uppgifter…', 'Loading allocations…')}</p></div>`;
    try {
      index = indexJoulurahat(await fetchJSONWithTimeout('./data/joulurahat.json'));
    } catch {
      if (!current()) return;
      root.innerHTML = `<div class="${wrapper}">${back}<section class="load-error" role="alert">
        <h1>${title}</h1><p>${L('Joulurahoja ei voitu ladata.', 'Det gick inte att läsa in anslagen.', 'The allocations could not be loaded.')}</p>
        <button type="button">${L('Yritä uudelleen', 'Försök igen', 'Try again')}</button></section></div>`;
      root.querySelector('.load-error button').onclick = retry;
      return;
    }
  }
  if (!current()) return;
  const state = readSelection(index, params);
  const number = new Intl.NumberFormat(L('fi-FI', 'sv-FI', 'en-GB'), { maximumFractionDigits: 1 });
  const money = n => `${number.format(n)} €`;
  const signed = n => n > 0 ? `+${money(n)}` : money(n);
  const decimal = n => n && Math.abs(n) < .05 ? `${n < 0 ? '&gt;−' : '&lt;'}${number.format(.1)}` : number.format(n);
  const percentChange = n => `${n >= .05 ? '+' : ''}${decimal(n)}`;
  const branchName = code => L(...expenseNames[code]);
  const allBranches = L('Kaikki hallinnonalat', 'Alla förvaltningsområden', 'All branches');
  const allYears = L('Kaikki vuodet', 'Alla år', 'All years');
  const reset = L('Tyhjennä rajaukset', 'Rensa filter', 'Clear filters');
  const source = entry => `<a href="${e(entry.url)}" target="_blank" rel="noreferrer" lang="fi">${e(entry.report)} ↗</a>`;
  const option = (value, label, active) => `<option value="${value}"${value === active ? ' selected' : ''}>${e(label)}</option>`;
  const yearSelect = (key, label) => `<label>${label}<select data-jr-field="${key}">
    ${[...index.years].reverse().map(({ year }) => option(year, year, state[key])).join('')}</select></label>`;
  let page = 1;

  root.innerHTML = `<div class="${wrapper}">
    <header class="jr-heading">
      <div>${back}<h1>${title}</h1>
        <p>${L('Joulukuussa valtiovarainvaliokunta ehdottaa lisäyksiä seuraavan vuoden budjettiin. Tutki, mihin rahaa on ehdotettu. Luvut eivät kerro toteutuneista maksuista.',
          'I december föreslår finansutskottet tillägg till nästa års budget. Utforska vad utskottet har föreslagit. Beloppen visar inte faktiska utbetalningar.',
          'Each December, the Finance Committee proposes additions to the following year’s budget. Explore where the money would go. Actual payments may differ.')}</p>
      </div>${star}
    </header>
    <div class="jr-controls">
      ${yearSelect('year', L('Budjettivuosi', 'Budgetår', 'Budget year'))}
      ${yearSelect('compare', L('Vertaa vuoteen', 'Jämför med', 'Compare with'))}
      <label>${L('Hallinnonala', 'Förvaltningsområde', 'Branch')}
        <select data-jr-field="branch">${option('', allBranches, state.branch)}${index.branches.map(code => option(code, branchName(code), state.branch)).join('')}</select>
      </label>
      <label>${L('Hae kohdetta, paikkaa tai momenttia', 'Sök ändamål, ort eller moment', 'Find a project, place or budget item')}
        <input type="search" data-jr-field="q" maxlength="150" value="${e(state.q)}" placeholder="${L('Esim. Kajaani, 4H tai 31.10.20', 'T.ex. Kajaani, 4H eller 31.10.20', 'E.g. Kajaani, 4H or 31.10.20')}">
      </label>
    </div>
    <div class="jr-actions">
      <button class="jr-jump jr-text" type="button" data-jr-jump>${L('Siirry kohteisiin', 'Gå till ändamålen', 'Jump to allocations')} ↓</button>
      <div class="jr-active"></div>
    </div>
    <section class="jr-overview" aria-label="${L('Joulurahat vuosittain', 'Anslag per år', 'Annual amounts')}">
      <div class="jr-summary" role="status" aria-atomic="true"></div>
      <div class="jr-history"></div>
    </section>
    <div class="jr-panels">
      <section class="jr-breakdown" aria-labelledby="jr-breakdown-heading"></section>
      <section class="jr-records" aria-labelledby="jr-records-heading"></section>
    </div>
    <details class="jr-method">
      <summary>${L('Lähteet ja laskentatapa', 'Källor och beräkningar', 'Sources and methodology')}</summary>
      <p>${L('Joulurahat eli joululahjarahat on koottu eduskunnan valtiovarainvaliokunnan talousarviomietinnöistä. Vuosi tarkoittaa budjettivuotta. Luvut ovat nimellisiä euroja. Älä lisää niitä budjetin menoihin uudelleen.',
        'Julklappspengarna har sammanställts ur riksdagens finansutskotts budgetbetänkanden. Året avser budgetåret. Beloppen anges i nominella euro. Lägg inte till dem en gång till i budgetens utgifter.',
        'Joulurahat are compiled from the Finnish Parliament’s Finance Committee reports. Years refer to budget years. Amounts are in nominal euros. Adding them to the annual budget again would double count them.')}</p>
      <p>${L('Mukana ovat mietinnöistä tunnistetut kohdennetut lisäykset. Pelkät siirrot ja tekniset muutokset on rajattu pois. Yksi rivi voi kattaa useita kohteita. Erittelyt ja momenttien nimet vaihtelevat vuosittain, joten rivimäärä ei kerro saajien määrää.',
        'Vi har samlat riktade tillägg och uteslutit rena överföringar och tekniska ändringar. En rad kan omfatta flera ändamål. Indelningen och momentens namn varierar mellan åren. Antalet rader är inte antalet mottagare.',
        'The figures cover earmarked additions identified in the reports. Transfers and technical adjustments are excluded. Rows can cover several projects. Item names and detail vary by year, so row counts cannot be used to count recipients.')}</p>
      <p>${L('Vuonna 2021 momentin 35.10.52 retkeilykohteiden erittely jää 100 000 euroa ilmoitetusta summasta. Erotus näkyy omana rivinään. Prosenttimuutosta ei lasketa, jos vertailusumma on nolla.',
        'För 2021 är de specificerade friluftsprojekten under moment 35.10.52 sammanlagt 100 000 euro lägre än delbeloppet. Skillnaden visas på en separat rad. Procentuell förändring visas bara om jämförelsebeloppet är större än noll.',
        'In 2021 the recreation projects under 35.10.52 add up to €100,000 less than their stated subtotal. The difference appears separately. Percentage changes require a nonzero comparison amount.')}</p>
      <ul>${index.years.map(entry => `<li>${entry.year} · ${source(entry)}</li>`).join('')}</ul>
    </details>
  </div>`;
  const container = root.querySelector('.jr-page');
  const field = key => container.querySelector(`[data-jr-field="${key}"]`);

  function drawOverview({ selected, comparison, annual, change }) {
    const filtered = state.q.trim() || state.branch;
    const max = Math.max(1, ...annual.map(y => y.amount));
    const scale = max >= 1e6 ? 1e6 : 1000;
    const unit = scale === 1e6 ? L('milj. €', 'mn €', '€m') : L('tuhatta €', 'tusen €', '€k');
    container.querySelector('.jr-summary').innerHTML = `
      <span class="jr-kicker">${filtered ? L('Rajattu summa', 'Filtrerat belopp', 'Filtered total') : L('Ehdotettu yhteensä', 'Föreslaget totalt', 'Total proposed')} · ${selected.year}</span>
      <strong>${money(selected.amount)}</strong>
      <div class="jr-delta">${signed(selected.amount - comparison.amount)}${change === null ? '' : ` <b>${percentChange(change)} %</b>`}</div>
      <div>${comparison.year} · ${money(comparison.amount)}</div>
      <div class="jr-meta">${selected.rows.length} ${L('riviä', 'rader', 'rows')}${filtered ? ` · ${decimal(100 * selected.amount / selected.total)} % ${L('vuoden joulurahoista', 'av årets julklappspengar', 'of annual allocations')}` : ''}</div>`;
    container.querySelector('.jr-history').innerHTML = `
      <div class="jr-chart-title"><span>${L('Valitse vuosi palkista', 'Välj år med staplarna', 'Select a bar to change year')}</span><span>${unit}</span></div>
      <div class="jr-years" style="--years:${annual.length}">${annual.map(({ year, amount }) => {
        const compare = year === comparison.year;
        const description = `${year} · ${money(amount)}${compare ? ' · ' + L('Vertailuvuosi', 'Jämförelseår', 'Comparison year') : ''}`;
        return `<button type="button" class="${compare ? 'jr-baseline' : ''}" aria-pressed="${year === selected.year}"
          data-jr-year="${year}" title="${description}" aria-label="${description}">
          <span class="jr-column" style="--size:${amount / max}"><span>${decimal(amount / scale)}</span></span>
          <span>${year}</span></button>`;
      }).join('')}</div>`;
  }

  function drawBreakdown({ ranked, selected, comparison }) {
    const branch = state.branch;
    const max = Math.max(...ranked.flatMap(g => [g.selected, g.comparison])) || 1;
    const points = L('%-yks.', 'procentenheter', 'pp');
    const heading = branch ? branchName(branch) : L('Hallinnonalat', 'Förvaltningsområden', 'By branch');
    const bar = (year, amount) => `<span class="jr-bar">
        <span class="sr-only">${year} </span><span class="jr-track" aria-hidden="true"><i style="width:${amount / max * 100}%"></i></span>
        <span>${state.shares ? decimal(amount) + ' %' : money(amount)}</span></span>`;
    const up = branch ? `<button type="button" class="jr-text" data-jr-up>← ${state.item
      ? L('Kaikki momentit', 'Alla moment', 'All budget items') : allBranches}</button>` : '';
    const help = branch ? L('Valitse momentti nähdäksesi sen kohteet.', 'Välj ett moment för att se ändamålen.', 'Choose an item to see its projects.')
      : L('Valitse hallinnonala nähdäksesi momentit.', 'Välj ett område för att se momenten.', 'Select a branch to see its budget items.');
    container.querySelector('.jr-breakdown').innerHTML = `${up}
      <div class="jr-list-head">
        <h2 tabindex="-1" id="jr-breakdown-heading">${heading}</h2>
        <select data-jr-field="measure" aria-label="${L('Vertailun mittari', 'Jämförelsemått', 'Comparison measure')}">
          ${option('euros', L('Euroa', 'Euro', 'Euros'), state.shares ? '' : 'euros')}
          ${option('share', L('Osuus (%)', 'Andel (%)', 'Share (%)'), state.shares ? 'share' : '')}
        </select>
      </div>
      <p class="jr-hint">${state.item ? e(state.item) : help}</p>
      ${state.shares ? `<p class="jr-hint">${L('Osuus koko vuoden joulurahoista. Muutos prosenttiyksikköinä.', 'Andel av årets alla julklappspengar. Förändring i procentenheter.', 'Share of all allocations that year. Change in percentage points.')}</p>` : ''}
      <div class="jr-legend"><span>${selected.year}</span><span>${comparison.year}</span><b>${L('Muutos','Förändring','Change')}</b></div>
      ${ranked.map(group => {
        const label = branch ? `<span lang="fi">${group.key} · ${e(group.name)}</span>` : branchName(group.key);
        const difference = group.selected - group.comparison;
        const delta = state.shares ? `${percentChange(difference)} ${points}` : signed(difference);
        const content = `<span class="jr-pair-label"><strong>${label}</strong>
          <span><span class="sr-only">${L('Muutos','Förändring','Change')} </span>${delta}</span></span>
          ${bar(selected.year, group.selected)}${bar(comparison.year, group.comparison)}`;
        return state.item ? `<div class="jr-pair">${content}</div>`
          : `<button type="button" class="jr-pair" data-jr-group="${group.key}">${content}</button>`;
      }).join('') || `<p>${L('Ei osumia näinä vuosina.', 'Inga träffar dessa år.', 'No matches in these two years.')}</p>`}
      <div class="jr-sources">${[selected, comparison].map(y => `<span>${y.year} · ${source(y)}</span>`).join('')}</div>`;
  }

  function drawRecords({ selected, comparison, results, annual }) {
    const records = container.querySelector('.jr-records');
    const pages = Math.ceil(results.length / PAGE_SIZE);
    const listYears = [['year', selected.year], ['compare', comparison.year], ['all', allYears]];
    const hits = annual.some(y => y.rows.length);
    records.innerHTML = `<div class="jr-list-head">
      <h2 id="jr-records-heading" tabindex="-1">${L('Kohteet', 'Ändamål', 'Allocations')} <span>(${results.length})</span></h2>
      <select aria-label="${L('Järjestä kohteet', 'Sortera ändamål', 'Sort allocations')}" data-jr-field="sort">
        ${option('desc', L('Suurin ensin', 'Störst först', 'Largest first'), state.sort)}
        ${option('asc', L('Pienin ensin', 'Minst först', 'Smallest first'), state.sort)}
        ${option('name', 'A–Ö', state.sort)}
      </select></div>
      <div class="jr-tabs" role="group" aria-label="${L('Kohteiden vuodet','År för ändamålen','Allocation years')}">
        ${listYears.map(([key, label]) => `<button type="button" data-jr-list="${key}" aria-pressed="${state.list === key}">${label}</button>`).join('')}
      </div>
      ${lang === 'fi' ? '' : `<p class="jr-hint">${L('', 'Sök med finska namn eller momentnummer.', 'Use Finnish names or item codes to search.')}</p>`}
      ${results.length ? `<ol class="jr-list" start="${(page - 1) * PAGE_SIZE + 1}">${results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(row => {
        const item = `${row.code} · ${e(row.name)}`;
        return `<li><div class="jr-target">
            <span lang="fi">${e(row.target)}</span><strong>${money(row.amount)}</strong></div>
          ${row.unitemised ? `<p class="jr-hint">${L('Erittelemätön osuus', 'Ospecificerad andel', 'Unitemised difference')}</p>` : ''}
          <div class="jr-detail"><span>${row.year}</span>
            ${row.budget ? `<a href="${row.budget}" lang="fi">${item} →</a>` : `<span lang="fi">${item}</span>`}
            ${state.list === 'all' ? source(row) : ''}
          </div></li>`;
      }).join('')}</ol>
      ${pages > 1 ? `<div class="jr-pager">
        <button type="button" data-jr-step="-1" ${page === 1 ? 'disabled' : ''}>← ${L('Edellinen', 'Föregående', 'Previous')}</button>
        <span>${page} / ${pages}</span>
        <button type="button" data-jr-step="1" ${page === pages ? 'disabled' : ''}>${L('Seuraava', 'Nästa', 'Next')} →</button>
      </div>` : ''}
      ${exportButtons('joulurahat', lang)}` :
      `<p>${hits ? L('Ei osumia valittuna vuonna. Kokeile kaikkia vuosia.', 'Inga träffar det valda året. Prova alla år.', 'No matches this year. Try all years.')
        : L('Ei osumia. Kokeile toista hakusanaa.', 'Inga träffar. Prova ett annat sökord.', 'No results. Try another search.')}</p>
        <button type="button" class="jr-text" data-jr-clear>${reset}</button>`}`;
    bindExportButtons(records, 'joulurahat', () => results.map(({ search, ...row }) => row),
      `vahtikissa-joulurahat-${state.list === 'all' ? 'all' : state[state.list]}`);
  }

  function draw() {
    const data = compareJoulurahat(index, state);
    field('year').value = state.year;
    field('compare').value = state.compare;
    field('branch').value = state.branch;
    if (field('q').value !== state.q) field('q').value = state.q;
    container.querySelector('.jr-active').innerHTML = state.q || state.branch
      ? `${state.item ? `<b>${state.item}</b>` : ''}<button type="button" class="jr-text" data-jr-clear>${reset} ×</button>` : '';
    drawOverview(data);
    drawBreakdown(data);
    drawRecords(data);
  }

  function focusOn(selector, block = 'nearest') {
    const target = container.querySelector(selector);
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block });
  }

  function update(patch, focus) {
    Object.assign(state, patch);
    page = 1;
    const hash = selectionHash(state);
    history.replaceState(history.state, '', hash);
    root.dataset.route = hash;
    if (focus) {
      draw();
      focusOn(focus);
    } else preserveFocus(container, draw);
  }

  function selectYear(key, value) {
    const other = key === 'year' ? 'compare' : 'year';
    update({ [key]: value, [other]: value === state[other] ? state[key] : state[other], list: 'year' });
  }

  container.oninput = ({ target }) => {
    if (target === field('q')) update({ q: target.value });
  };
  container.onchange = ({ target }) => {
    const key = target.dataset.jrField;
    if (key === 'year' || key === 'compare') selectYear(key, Number(target.value));
    if (key === 'branch') update({ branch: target.value, item: '' });
    if (key === 'measure') update({ shares: target.value === 'share' });
    if (key === 'sort') update({ sort: target.value });
  };
  container.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    const heading = '#jr-breakdown-heading';
    if ('jrJump' in d) focusOn('#jr-records-heading', 'start');
    if (d.jrYear) selectYear('year', Number(d.jrYear));
    if (d.jrList) update({ list: d.jrList });
    if (d.jrGroup) update(state.branch ? { item: d.jrGroup } : { branch: d.jrGroup }, heading);
    if ('jrUp' in d) update(state.item ? { item: '' } : { branch: '' }, heading);
    if ('jrClear' in d) update({ q: '', branch: '', item: '' }, '[data-jr-field="q"]');
    if (d.jrStep) {
      page += Number(d.jrStep);
      drawRecords(compareJoulurahat(index, state));
      focusOn('#jr-records-heading');
    }
  };
  draw();
}
