import { escapeHTML as e, fetchJSONWithTimeout } from './app-utils.js';
import { choiceList, control, input, mountFinanceList, select } from './campaign-finance-list.js';
import {
  businessId, campaignContributions, campaignFundingMix, campaignRows, campaignStats, candidateDatasets, elections2027, expires2023,
  financeBase as base, financeOrganisationHref, financeOrganisationId, financePartyCode, financeTitle, helsinkiDate, memberCampaign,
  normalized, partyBusinessIds, partyDatasets, partyFinanceBase, partyFinanceYears, partyFundingRows, partyReports, trackerGuidance, trackerRows
} from './campaign-finance-data.js';

const snapshotUrl = './data/campaign-finance.json';
const registryUrl = 'https://public.api.avoimuusrekisteri.fi/open-data-activity-notification/diary-number/';
const text = lang => (fi, sv, en) => lang === 'en' ? en : lang === 'sv' ? sv : fi;

let snapshotPromise;
const loadSnapshot = () => snapshotPromise ||= fetchJSONWithTimeout(snapshotUrl, { cache: 'no-store' }).catch(error => {
  snapshotPromise = null;
  throw error;
});

function copyFor(lang) {
  const L = text(lang);
  const locale = { fi: 'fi-FI', sv: 'sv-FI', en: 'en-IE' }[lang] || 'fi-FI';
  const euros = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, minimumFractionDigits: 0 });
  const numbers = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Europe/Helsinki' });
  return {
    L,
    money: cents => Number.isFinite(cents) ? euros.format(cents / 100) : '—',
    number: numbers.format,
    share: value => Number.isFinite(value) ? percent.format(value) : '—',
    date: value => value ? dates.format(new Date(value)) : '—',
    expense: L('Kampanjakulut', 'Kampanjkostnader', 'Campaign spending'),
    funding: L('Kampanjarahoitus', 'Kampanjfinansiering', 'Campaign funding'),
    party: L('Puolue', 'Parti', 'Party'),
    district: L('Vaalipiiri', 'Valkrets', 'Constituency'),
    source: L('Avaa VTV:n ilmoitus', 'Öppna revisionsverkets anmälan', 'Open VTV disclosure'),
    showMore: L('Näytä lisää', 'Visa fler', 'Show more'),
    noRows: L('Ei hakua vastaavia tietoja.', 'Inga uppgifter matchar sökningen.', 'No matching records.')
  };
}

const external = (url, label) => `<a href="${e(url)}" target="_blank" rel="noreferrer">${e(label)} ↗</a>`;
const metric = (label, value) => `<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`;
const sortName = (a, b) => a.name.localeCompare(b.name, 'fi');
const amountColumn = (key, label, money) => ({ key, label, direction: 'desc', render: row => e(money(row[key])) });
const numberColumn = (key, label, number) => ({
  key, label, direction: 'desc', render: row => e(row[key] == null ? '—' : number(row[key]))
});

function categories(L) {
  return {
    own: L('Omat varat', 'Egna medel', 'Own funds'),
    loans: L('Lainat', 'Lån', 'Loans'),
    individuals: L('Yksityishenkilöiden tuki', 'Stöd från privatpersoner', 'Individual contributions'),
    companies: L('Yritysten tuki', 'Stöd från företag', 'Company contributions'),
    party: L('Puolueen tuki', 'Stöd från partiet', 'Party contributions'),
    partyAssociations: L('Puolueyhdistysten tuki', 'Stöd från partiföreningar', 'Party association contributions'),
    other: L('Muu', 'Övrigt', 'Other'),
    transferred: L('Siitä välitettyä tukea', 'Varav förmedlat stöd', 'Of which transferred'),
    press: L('Lehtimainonta', 'Tidningsreklam', 'Newspaper and magazine advertising'),
    radio: L('Radio', 'Radio', 'Radio'),
    television: L('Televisio', 'Television', 'Television'),
    online: L('Tietoverkot', 'Datanät', 'Online advertising'),
    otherMedia: L('Muut viestintävälineet', 'Övriga medier', 'Other media'),
    outdoor: L('Ulkomainonta', 'Utomhusreklam', 'Outdoor advertising'),
    print: L('Painettu aineisto', 'Tryckt material', 'Printed material'),
    design: L('Mainonnan suunnittelu', 'Reklamplanering', 'Advertising design'),
    events: L('Vaalitilaisuudet', 'Valmöten', 'Campaign events'),
    fundraising: L('Vastikeellisen tuen hankinta', 'Insamling av stöd mot vederlag', 'Costs of fundraising for consideration')
  };
}

function breakdown(record, ui) {
  const { L, money, expense, funding } = ui;
  const labels = categories(L);
  const list = amounts => Object.entries(amounts).filter(([, cents]) => cents !== null)
    .map(([key, cents]) => metric(labels[key], money(cents))).join('');
  return `<div class="finance-breakdown">
    <div><strong>${funding}</strong><dl>${list(record.fundingSources)}</dl></div>
    <div><strong>${expense}</strong><dl>${list(record.expensesByType)}</dl></div>
  </div>`;
}

function filingDetails(row, ui, showSource = true) {
  const { L, date, source } = ui;
  const dates = [
    row.filed && `${L('Saapunut', 'Inkommen', 'Filed')} ${date(row.filed)}`,
    row.amended && `${L('Täydennetty', 'Kompletterad', 'Amended')} ${date(row.amended)}`
  ].filter(Boolean);
  if (showSource) dates.push(external(row.source, source));
  return `<details class="finance-details"><summary>${L('Ilmoituksen erittely', 'Specifikation', 'Disclosure breakdown')}</summary>
    ${breakdown(row, ui)}
    ${dates.length ? `<p class="finance-meta">${dates.join(' · ')}</p>` : ''}
  </details>`;
}

function candidateDonors(snapshot) {
  const contributions = campaignContributions(snapshot);
  if (!Array.isArray(contributions)) return null;
  const byCandidate = new Map();
  for (const row of contributions) {
    if (!byCandidate.has(row.candidateKey)) byCandidate.set(row.candidateKey, []);
    byCandidate.get(row.candidateKey).push(row);
  }
  for (const rows of byCandidate.values()) rows.sort((a, b) => b.amount - a.amount || sortName(a, b));
  return byCandidate;
}

function donorBadge(row, L) {
  const id = financeOrganisationId(row);
  const hearing = row.hearing && /^https:\/\/api\.eduskunta\.fi\/api\/v1\/asiakirjat\/edktunnus\/EDK-\d{4}-AK-\d+\/pdf$/u.test(row.hearing.url)
    ? `<small>${external(row.hearing.url, L('Lausunto edustajan valiokunnalle', 'Utlåtande till ledamotens utskott', 'Statement to the MP’s committee') + ' · ' + row.hearing.committee + ' · ' + row.hearing.date)}</small>` : '';
  if (!id || !row.lobbying?.registered) return hearing;
  const contact = row.lobbying.contactCount || row.lobbying.contacts?.length;
  const examples = (row.lobbying.contacts || []).map(({ diaryNumber, target }) =>
    external(registryUrl + encodeURIComponent(diaryNumber),
      (target === 'mp' ? L('Edustaja', 'Ledamot', 'MP') : L('Eduskuntaryhmä', 'Riksdagsgrupp', 'Parliamentary group')) + ' · ' + diaryNumber));
  return `<a class="finance-overlap-badge" href="#/organisaatio/${encodeURIComponent(id)}">${L('Avoimuusrekisterin ilmoitukset', 'Anmälningar i öppenhetsregistret', 'Transparency Register disclosures')} <span aria-hidden="true">→</span></a>
    ${hearing}${contact ? `<details class="finance-details"><summary>${L('Edustajaan tai eduskuntaryhmään liittyviä aiheita', 'Ämnen som rör ledamoten eller riksdagsgruppen', 'Topics related to the MP or parliamentary group')} (${e(contact)})</summary>
      <small>${L('Esimerkkejä rekisteristä', 'Exempel ur registret', 'Examples from the register')}</small>
      ${[...new Set(examples)].join('<br>')}</details>` : ''}`;
}

function donorName(row, L) {
  const id = financeOrganisationId(row);
  const name = id ? `<a href="${financeOrganisationHref(id)}">${e(row.name)}</a>` : e(row.name);
  return `${name}${row.transferred ? ` <small>${L('Välitetty tuki', 'Förmedlat stöd', 'Transferred contribution')}</small>` : ''}${donorBadge(row, L)}`;
}

function donorList(rows, ui) {
  const { L, money } = ui;
  return `<ul class="finance-donors" role="list">${rows.map(row => `<li>
    <span>${donorName(row, L)}</span>
    <strong>${e(money(row.amount))}</strong>
  </li>`).join('')}</ul>`;
}

function donorContents(rows, ui) {
  const { L } = ui;
  if (!rows) return `<p>${L('Tukijatietoja ei voitu ladata.', 'Uppgifterna om stödgivare kunde inte laddas.', 'Donor details are unavailable.')}</p>`;
  if (!rows.length) return `<p>${L('Ilmoituksessa ei ole nimettyjä tukijoita.', 'Anmälan innehåller inga namngivna stödgivare.', 'The disclosure lists no named donors.')}</p>`;
  return donorList(rows, ui);
}

function donorDetails(rows, ui) {
  const label = ui.L('Näytä tukijat', 'Visa stödgivare', 'Show donors');
  return `<details class="finance-details finance-donor-details"><summary>${label}${rows ? ` (${ui.number(rows.length)})` : ''}</summary>
    ${donorContents(rows, ui)}
  </details>`;
}

function profileDonors(rows, ui, coverage) {
  const { L, money, date } = ui;
  const title = L('Ilmoituksessa nimetyt tukijat', 'Namngivna stödgivare', 'Donors named in the disclosure');
  const hasOverlap = coverage?.from && coverage?.through && rows?.some(row => row.lobbying?.registered);
  return `<div class="finance-profile-donors"><h3>${title}</h3>
    ${rows?.length ? `<div class="finance-donor-table"><table aria-label="${e(title)}">
      <thead><tr><th scope="col">${L('Tukija', 'Stödgivare', 'Donor')}</th>
      <th scope="col">${L('Ilmoitettu tuki', 'Anmält stöd', 'Disclosed amount')}</th></tr></thead>
      <tbody>${rows.map(row => `<tr><th scope="row">${donorName(row, L)}</th><td>${e(money(row.amount))}</td></tr>`).join('')}</tbody>
      </table></div>` : donorContents(rows, ui)}
    ${hasOverlap ? `<p class="finance-meta">${L('Lobbausilmoitusten ajanjakso', 'Lobbyanmälningarnas period', 'Lobbying disclosure period')} ${e(date(coverage.from))} – ${e(date(coverage.through))}.</p>` : ''}
  </div>`;
}

function fundingMix(record, ui) {
  const { L, money } = ui;
  const labels = {
    own: L('Omat varat', 'Egna medel', 'Own funds'),
    party: L('Puolueen ja puolueyhdistysten tuki', 'Stöd från partiet och partiföreningar', 'Party and party association contributions'),
    external: L('Muu ulkopuolinen tuki', 'Övrigt externt stöd', 'Other external contributions'),
    loans: L('Lainat', 'Lån', 'Loans')
  };
  const items = campaignFundingMix(record);
  if (!items.some(item => item.amount !== null)) return '';
  return `<div class="finance-mix"><h3>${L('Rahoituksen erittely', 'Finansieringens fördelning', 'Funding breakdown')}</h3>
    ${items.some(item => item.share > 0) ? `<div class="finance-mix-bar" aria-hidden="true">
      ${items.filter(item => item.share > 0).map(item =>
        `<span class="finance-mix-${item.key}" style="flex-grow:${item.share}"></span>`).join('')}</div>` : ''}
    <dl>${items.map(item => `<div><dt><span class="finance-mix-${item.key}" aria-hidden="true"></span>${labels[item.key]}</dt>
      <dd>${e(money(item.amount))}</dd></div>`).join('')}</dl></div>`;
}

function candidateView(host, snapshot, ui, params, members, view) {
  const { L, money, number, expense, funding } = ui;
  const rows = campaignRows(snapshot).toSorted(sortName);
  if (!rows.length) {
    const message = helsinkiDate() >= expires2023
      ? L('Vuoden 2023 ilmoitusten julkaisuaika on päättynyt.', 'Publiceringstiden för anmälningarna från 2023 har löpt ut.', 'The publication period for the 2023 filings has ended.')
      : L('Vuoden 2023 ilmoitusaineisto ei ole saatavilla.', 'Materialet för 2023 är inte tillgängligt.', 'The 2023 filings are currently unavailable.');
    host.innerHTML = `<p>${message}</p><p>${external(candidateDatasets, 'VTV')}</p>`;
    return;
  }

  const all = L('Kaikki', 'Alla', 'All');
  const title = L('Ehdokkaiden ilmoitukset', 'Kandidaternas anmälningar', 'Candidate disclosures');
  const elected = L('Valittu', 'Invald', 'Elected');
  const alternate = L('Varaedustaja', 'Ersättare', 'Alternate');
  const stateLabel = L('Vaalitulos', 'Valresultat', 'Election outcome');
  const votes = L('Ääniä', 'Röster', 'Votes');
  const donorIndex = candidateDonors(snapshot);
  const selected = rows.find(row => row.key === params.get('candidate'));
  const party = params.get('party')?.toUpperCase();
  const sourceStatus = snapshot.sources?.candidates;
  const retrievedAt = sourceStatus ? sourceStatus.updatedAt : snapshot.generatedAt;
  const retainedNote = sourceStatus?.state === 'retained'
    ? L('Näytetään viimeksi saatavilla ollut aineisto.', 'Det senast tillgängliga materialet visas.', 'Showing the last available data.') : '';
  host.innerHTML = `
    <p>${L('Mukana ovat eduskuntavaaleissa 2023 valitut ja varaedustajat. Luvut perustuvat heidän VTV:lle antamiinsa ilmoituksiin.', 'Uppgifterna avser valda kandidater och ersättare i riksdagsvalet 2023 och bygger på deras anmälningar till revisionsverket.', 'The figures come from disclosures filed by elected candidates and alternates in the 2023 parliamentary election.')}</p>
    ${snapshot.candidateCoverage?.sitting > 0 ? `<p class="finance-meta">${L(
      'Vuoden 2023 ilmoitus on yhdistetty edustajaan', 'En anmälan från 2023 har kopplats till ledamoten för', 'A 2023 disclosure was matched for'
    )} ${number(snapshot.candidateCoverage.matched)} / ${number(snapshot.candidateCoverage.sitting)} ${L(
      'nykyisestä kansanedustajasta.', 'av de nuvarande riksdagsledamöterna.', 'of the current MPs.'
    )}${snapshot.candidateCoverage.matched < snapshot.candidateCoverage.sitting ? ` ${L(
      'VTV julkaisee ilmoitukset eduskuntavaaleissa valituilta ja tulosta vahvistettaessa varaedustajiksi määrätyiltä. Myöhemmin eduskuntaan nousseella ei välttämättä ole vuoden 2023 ilmoitusta.',
      'VTV publicerar anmälningar från invalda och ersättare som utsågs när valresultatet fastställdes. En person som kom in i riksdagen senare har inte nödvändigtvis en anmälan från 2023.',
      'VTV publishes filings from MPs elected and alternates designated when the result was confirmed. Someone who entered Parliament later may not have a 2023 filing.'
    )} <a href="https://www.vaalirahoitusvalvonta.fi/fi/index/vaalirahoitus/vaalirahoitusilmoitus/ilmoitusvelvolliset.html" target="_blank" rel="noreferrer">${L('Ilmoitusvelvolliset', 'Anmälningsskyldiga', 'Who must file')} ↗</a>` : ''}</p>` : ''}
    <dl class="finance-metrics finance-overview" data-finance-overview></dl>
    <div data-candidate-list></div>
    <p class="finance-meta">${external(candidateDatasets, L('VTV:n tietoaineistot', 'Revisionsverkets data', 'VTV datasets'))}
      ${retrievedAt ? ` · ${L('Aineisto haettu', 'Data hämtade', 'Data retrieved')} ${ui.date(retrievedAt)}` : ''}${retainedNote ? ` · ${retainedNote}` : ''}</p>`;
  const overview = host.querySelector('[data-finance-overview]');
  const mpByCandidate = new Map();
  for (const member of members) {
    const record = memberCampaign(rows, member);
    if (record) mpByCandidate.set(record.key, member.id);
  }
  const candidateName = row => {
    const member = mpByCandidate.get(row.key);
    return member ? `<a href="#/members/${encodeURIComponent(member)}">${e(row.name)}</a>` : e(row.name);
  };
  const actions = row => donorDetails(donorIndex ? donorIndex.get(row.key) || [] : null, ui) + filingDetails(row, ui);
  const result = row => row.resultId ? elected : alternate;
  const voteCount = row => row.votes === null ? '—' : number(row.votes);
  const card = row => `<article class="finance-record"><h3>${candidateName(row)}</h3>
    <p class="finance-meta">${e(row.party)} · ${e(row.district)} · ${result(row)}</p>
    <dl class="finance-metrics">${metric(expense, money(row.expenses))}${metric(funding, money(row.funding))}
      ${row.votes !== null ? metric(votes, voteCount(row)) : ''}</dl>
    ${actions(row)}</article>`;
  mountFinanceList(host.querySelector('[data-candidate-list]'), ui, {
    id: 'finance', title, view, card, defaultSort: 'expenses', resultLabel: L('ilmoitusta', 'anmälningar', 'filings'),
    note: L('Tukijalista näyttää VTV:n aineistossa nimetyt tukijat.', 'Listan visar stödgivare som namnges i revisionsverkets material.', 'Donor lists show the names disclosed in VTV’s dataset.'),
    columns: [
      { key: 'name', label: L('Ehdokas', 'Kandidat', 'Candidate'), render: row => `<strong>${candidateName(row)}</strong><p class="finance-meta">${result(row)}</p>${actions(row)}` },
      { key: 'party', label: ui.party }, { key: 'district', label: ui.district },
      amountColumn('expenses', expense, money), amountColumn('funding', funding, money), numberColumn('votes', votes, number)
    ],
    filters: `
      ${control('finance-search', L('Hae ehdokasta', 'Sök kandidat', 'Find a candidate'), input('finance-search', selected?.name))}
      ${control('finance-party', ui.party, select('finance-party', [['', all], ...choiceList(rows.map(row => row.party))], party))}
      ${control('finance-district', ui.district, select('finance-district', [['', all], ...choiceList(rows.map(row => row.district))]))}
      ${control('finance-outcome', stateLabel, select('finance-outcome', [['', all], ['elected', elected], ['alternate', alternate]]))}`,
    rows: ({ 'finance-search': name, 'finance-party': party, 'finance-district': district, 'finance-outcome': outcome }) => {
      const query = normalized(name);
      return rows.filter(row => (!party || row.party === party) && (!district || row.district === district)
        && (!outcome || (outcome === 'elected') === Boolean(row.resultId)) && normalized(row.name).includes(query));
    },
    onFilter: shown => {
      const totals = campaignStats(shown);
      overview.innerHTML = metric(L('Kulujen mediaani', 'Median för utgifter', 'Median spending'), money(totals.medianExpenses)) +
        metric(L('Omien varojen osuus', 'Andel egna medel', 'Own-funds share'), ui.share(totals.ownShare));
    }
  });
}

function trackerView(host, snapshot, ui, view, today = helsinkiDate()) {
  const { L, date, money, expense, funding } = ui;
  const tracker = snapshot?.tracker;
  const advance = L('Ennakkoilmoitus', 'Förhandsanmälan', 'Advance disclosure');
  const final = L('Varsinainen ilmoitus', 'Slutlig anmälan', 'Final disclosure');
  const all = L('Kaikki', 'Alla', 'All');
  const types = {
    advance: L('Vain ennakkoilmoitus', 'Enbart förhandsanmälan', 'Advance only'),
    final: L('Vain varsinainen ilmoitus', 'Enbart slutlig anmälan', 'Final only'),
    both: L('Molemmat ilmoitukset', 'Båda anmälningarna', 'Both disclosures')
  };
  const rows = trackerRows(tracker?.advances, tracker?.finals, today, tracker?.advanceAsOf).map(row => {
    const type = row.advance && row.final ? 'both' : row.final ? 'final' : 'advance';
    return { ...row, type, status: types[type], advanceExpenses: row.advance?.expenses, finalExpenses: row.final?.expenses,
      advanceFunding: row.advance?.funding, finalFunding: row.final?.funding };
  }).sort(sortName);
  const status = today < elections2027.advanceStart
    ? L('Vapaaehtoisten ennakkoilmoitusten tekeminen alkaa maaliskuussa.', 'Frivilliga förhandsanmälningar kan lämnas in från mars.', 'Voluntary advance disclosures open in March.')
    : today >= elections2027.expiresFrom
      ? L('Ilmoitusten julkaisuaika on päättynyt.', 'Publiceringstiden för anmälningarna har löpt ut.', 'The disclosure publication period has ended.')
      : L('Aineistossa ei vielä näy ilmoituksia.', 'Materialet innehåller ännu inga anmälningar.', 'No disclosures are available in this dataset yet.');
  host.innerHTML = `<p>${L('Ennakkoilmoitus voi sisältää suunniteltuja tai siihen mennessä toteutuneita summia. Vaaleissa valitut ja varaedustajat tekevät varsinaisen ilmoituksen.', 'En förhandsanmälan kan innehålla planerade belopp eller utfall hittills. Valda kandidater och ersättare lämnar in en slutlig anmälan.', 'An advance disclosure can contain planned figures or spending and funding to date. Elected candidates and alternates file the final disclosure.')}</p>
    <dl class="finance-metrics">
      ${metric(advance, date(elections2027.advanceStart) + ' – ' + date(elections2027.advanceEnd))}
      ${metric(L('Varsinaisen ilmoituksen määräpäivä', 'Sista dagen för slutlig anmälan', 'Final disclosure deadline'), date(elections2027.finalDeadline))}
    </dl>
    <p>${external(trackerGuidance, L('VTV:n ohje ja aikataulu', 'Revisionsverkets anvisningar och tidsplan', 'VTV guidance and schedule'))}</p>
    <div data-tracker-list></div>`;
  const sources = row => [[advance, row.advance], [final, row.final]].filter(([, disclosure]) => disclosure)
    .map(([label, disclosure]) => `<p class="finance-meta">${external(disclosure.source, label)}</p>`).join('');
  mountFinanceList(host.querySelector('[data-tracker-list]'), ui, {
    id: 'finance-tracker', view, title: L('Ehdokkaiden ilmoitukset 2027', 'Kandidaternas anmälningar 2027', '2027 candidate disclosures'),
    resultLabel: L('ehdokasta', 'kandidater', 'candidates'), emptyText: rows.length ? ui.noRows : status,
    columns: [
      { key: 'name', label: L('Ehdokas', 'Kandidat', 'Candidate'), render: row => `<strong>${e(row.name)}</strong>${sources(row)}` },
      { key: 'party', label: ui.party }, { key: 'district', label: ui.district },
      { key: 'status', label: L('Ilmoitukset', 'Anmälningar', 'Disclosures') },
      amountColumn('advanceExpenses', L('Ennakon kulut', 'Kostnader i förhandsanmälan', 'Advance spending'), money),
      amountColumn('advanceFunding', L('Ennakon rahoitus', 'Finansiering i förhandsanmälan', 'Advance funding'), money),
      amountColumn('finalExpenses', L('Varsinaiset kulut', 'Slutliga kostnader', 'Final spending'), money),
      amountColumn('finalFunding', L('Varsinainen rahoitus', 'Slutlig finansiering', 'Final funding'), money)
    ],
    filters: `
      ${control('finance-tracker-search', L('Hae ehdokasta', 'Sök kandidat', 'Find a candidate'), input('finance-tracker-search'))}
      ${control('finance-tracker-party', ui.party, select('finance-tracker-party', [['', all], ...choiceList(rows.map(row => row.party))]))}
      ${control('finance-tracker-district', ui.district, select('finance-tracker-district', [['', all], ...choiceList(rows.map(row => row.district))]))}
      ${control('finance-tracker-type', L('Ilmoitustyyppi', 'Typ av anmälan', 'Disclosure type'), select('finance-tracker-type', [['', all], ...Object.entries(types)]))}`,
    rows: ({ 'finance-tracker-search': name, 'finance-tracker-party': party, 'finance-tracker-district': district, 'finance-tracker-type': type }) => {
      const query = normalized(name);
      return rows.filter(row => (!party || row.party === party) && (!district || row.district === district)
        && (!type || row.type === type) && normalized(row.name).includes(query));
    },
    card: row => `<article class="finance-record"><h3>${e(row.name)}</h3><p class="finance-meta">${e(row.party)} · ${e(row.district)}</p>
      <div class="finance-breakdown">${[[advance, row.advance], [final, row.final]].map(([label, disclosure]) => `<div><h4>${label}</h4>
        ${disclosure ? `<dl>${metric(expense, money(disclosure.expenses))}${metric(funding, money(disclosure.funding))}</dl><p>${external(disclosure.source, ui.source)}</p>`
          : `<p>${L('Ilmoitus puuttuu aineistosta.', 'Anmälan saknas i materialet.', 'No filing in this dataset.')}</p>`}</div>`).join('')}</div></article>`
  });
}

const partyStatementsTitle = L => L('Puolueiden vaalikampanjat 2023', 'Partiernas valkampanjer 2023', 'Party campaigns in 2023');
const partyStatementsNote = L => L('Puolueiden valtakunnallisten organisaatioiden VTV:lle ilmoittamat kulut ja rahoitus.', 'Kostnader och finansiering som partiernas riksorganisationer har anmält till revisionsverket.', 'Spending and funding reported to VTV by the national party organisations.');
const partyStatementsSource = L => external(partyReports, L('VTV:n vaalikohtaiset raportit', 'Revisionsverkets valrapporter', 'VTV election reports'));

function partyStatementCard(row, ui) {
  const { money, expense, funding } = ui;
  return `<article class="finance-record"><h3>${e(row.name)}</h3>
    <dl class="finance-metrics">${metric(expense, money(row.expenses))}${metric(funding, money(row.funding))}</dl>
    <p>${external(row.source, ui.source)}</p></article>`;
}

function partyStatementsMarkup(statements, ui, titleFor) {
  const { L } = ui;
  return `<h2>${partyStatementsTitle(L)}</h2><p class="finance-meta">${partyStatementsNote(L)}</p>
    <div class="finance-list">${statements.map(row => partyStatementCard({ ...row, name: titleFor(row.party) }, ui)).join('')}</div>
    <p>${partyStatementsSource(L)}</p>`;
}

function partyStatementsView(host, statements, ui, view, titleFor) {
  const { L, expense, funding, money } = ui;
  const rows = statements.map(row => ({ ...row, name: titleFor(row.party) })).sort(sortName);
  host.innerHTML = `<div data-party-campaigns></div><p>${partyStatementsSource(L)}</p>`;
  mountFinanceList(host.querySelector('[data-party-campaigns]'), ui, {
    id: 'finance-statements', title: partyStatementsTitle(L), view, note: partyStatementsNote(L), defaultSort: 'expenses',
    resultLabel: L('puoluetta', 'partier', 'parties'), card: row => partyStatementCard(row, ui),
    columns: [
      { key: 'name', label: ui.party, render: row => `<strong>${e(row.name)}</strong><p class="finance-meta">${external(row.source, ui.source)}</p>` },
      amountColumn('expenses', expense, money), amountColumn('funding', funding, money)
    ],
    filters: control('finance-statements-party', ui.party, select('finance-statements-party',
      [['', L('Kaikki puolueet', 'Alla partier', 'All parties')], ...rows.map(row => [row.party, row.name])])),
    rows: ({ 'finance-statements-party': party }) => rows.filter(row => !party || row.party === party)
  });
}

function partyReceiptView(host, snapshot, ui, view, partyId = '', params) {
  const { L, money, number } = ui;
  const years = snapshot?.years || [];
  const initialYear = years.find(year => String(year) === params?.get('year')) || years[0];
  const receipts = snapshot?.receipts || [];
  const title = L('Vuosittaiset tuki-ilmoitukset', 'Årliga stödanmälningar', 'Annual contribution disclosures');
  const amountLabel = L('Ilmoitettu tuki', 'Anmält stöd', 'Disclosed contributions');
  const recordLabel = L('Tukirivejä', 'Stödrader', 'Contribution rows');
  const yearLabel = L('Tukivuosi', 'Stödår', 'Contribution year');
  const sourceLabel = L('Avaa lähdetiedosto', 'Öppna källfilen', 'Open source CSV');
  const note = partyId
    ? L('Tässä ovat puolueen valtakunnallisen organisaation ajantasaisissa ilmoituksissa näkyvät tuet.', 'Här visas stöd från riksorganisationens uppdaterade anmälningar.', 'These figures cover contributions in the national party organisation’s up-to-date disclosures.')
    : L('Hae ilmoitettuja tukia saajan mukaan. Mukana ovat puolueet, puolueyhdistykset ja lähiyhteisöt.', 'Sök anmälda stöd efter mottagare. Materialet omfattar partier, partiföreningar och närstående sammanslutningar.', 'Search disclosed contributions by recipient, including parties, party associations and affiliated entities.');
  host.innerHTML = `${years.length ? '<div data-annual-receipts></div>' : `<h2>${title}</h2><p>${L('Tukiaineisto ei ole saatavilla.', 'Stödmaterialet är inte tillgängligt.', 'The contributions dataset is unavailable.')}</p>`}
    <p>${external(partyDatasets, L('VTV:n vuositiedostot', 'Revisionsverkets årsfiler', 'VTV annual datasets'))}</p>`;
  if (!years.length) return;
  mountFinanceList(host.querySelector('[data-annual-receipts]'), ui, {
    id: 'finance-receipt', view, title, note, defaultSort: 'amount', resultLabel: L('vuosikohtaista tietuetta', 'årsvisa poster', 'annual records'),
    columns: [
      { key: 'recipient', label: L('Saaja', 'Mottagare', 'Recipient'), render: row => `<strong>${e(row.recipient)}</strong><p class="finance-meta">${external(row.source, sourceLabel)}</p>` },
      { key: 'year', label: yearLabel, direction: 'desc' }, amountColumn('amount', amountLabel, money), numberColumn('count', recordLabel, number)
    ],
    filters: `
      ${control('finance-receipt-year', yearLabel, select('finance-receipt-year', [['', L('Kaikki vuodet', 'Alla år', 'All years')], ...years.map(year => [year, year])], initialYear))}
      ${partyId ? '' : control('finance-receipt-search', L('Hae saajaa', 'Sök mottagare', 'Find a recipient'), input('finance-receipt-search', params?.get('recipient') || ''))}`,
    rows: ({ 'finance-receipt-year': year, 'finance-receipt-search': search }) => {
      const query = normalized(search);
      return receipts.filter(row => (!year || row.year === Number(year)) && (partyId ? row.id === partyId
        : normalized(row.recipient + ' ' + row.id).includes(query)));
    },
    card: row => `<article class="finance-record"><h3>${e(row.recipient)}</h3><p class="finance-meta">${e(row.year)}</p>
      <dl class="finance-metrics">${metric(amountLabel, money(row.amount))}${metric(recordLabel, number(row.count))}</dl>
      <p>${external(row.source, sourceLabel)}</p></article>`
  });
}

function partyFundingView(host, snapshot, ui, view, { partyId = '', year = '', titleFor } = {}) {
  const { L, money } = ui;
  const loanYears = snapshot?.loanYears || [...new Set((snapshot?.partyLoans || []).map(row => row.year))];
  const defaultYear = partyFinanceYears.find(value => String(value) === year)
    || partyFinanceYears.find(value => snapshot?.years?.includes(value) || loanYears.includes(value))
    || partyFinanceYears[0];
  const yearLabel = L('Vuosi', 'År', 'Year');
  const amountLabel = L('Ilmoitettu tuki', 'Anmält stöd', 'Disclosed contributions');
  const loanLabel = L('Ilmoitetut lainat', 'Anmälda lån', 'Disclosed loans');
  const types = {
    organization: L('Organisaatiot', 'Organisationer', 'Organisations'),
    individual: L('Yksityishenkilöt', 'Privatpersoner', 'Individuals')
  };
  host.innerHTML = `<div data-party-leaderboard></div>
    <p class="finance-meta" data-party-coverage aria-live="polite"></p>
    <p class="finance-meta">${external(partyDatasets, L('VTV:n vuositiedostot', 'Revisionsverkets årsfiler', 'VTV annual datasets'))}
      ${partyId ? '' : ` · <a href="#/muutosloki">${L('Aineistojen muutosloki', 'Ändringslogg för materialet', 'Dataset changelog')}</a>`}</p>`;
  const coverage = host.querySelector('[data-party-coverage]');
  const reportLinks = row => `<div class="finance-report-links">
    ${row.contributionSource ? external(row.contributionSource, L('Tukiaineisto', 'Stödmaterial', 'Contributions CSV')) : ''}
    ${row.loanSource ? external(row.loanSource, L('Laina-aineisto', 'Lånematerial', 'Loans CSV')) : ''}</div>`;
  const partyName = row => partyId ? e(row.name)
    : `<a href="#/parties/${encodeURIComponent(parliamentPartyCode(row.party))}">${e(row.name)}</a>`;
  const typeDetails = row => {
    if (!row.donorTypes || !Object.keys(types).some(key => row.donorTypes[key])) return '';
    return `<details class="finance-details finance-type-detail">
      <summary>${L('Tuki tukijatyypeittäin', 'Stöd per typ av stödgivare', 'Contributions by donor type')}</summary>
      <dl>${Object.entries(types).map(([key, title]) => metric(title, money(row.donorTypes[key]?.amount))).join('')}</dl></details>`;
  };
  mountFinanceList(host.querySelector('[data-party-leaderboard]'), ui, {
    id: partyId ? 'finance-party-profile' : 'finance-party-leaderboard',
    view, title: L('Tuki- ja lainailmoitukset', 'Stöd- och låneanmälningar', 'Contribution and loan disclosures'),
    resultLabel: L('puoluetta', 'partier', 'parties'), defaultSort: 'contributions',
    note: L('Vertailussa ovat eduskuntapuolueiden valtakunnallisten organisaatioiden ilmoitukset. Tukijatyypin rajaus koskee tukia. Lainat näkyvät erillään.',
      'Jämförelsen gäller riksdagspartiernas riksorganisationer. Givartypen begränsar stödet. Lånen visas separat.',
      'The comparison covers disclosures by the national organisations of parliamentary parties. The donor type filter applies to contributions. Loans are shown separately.'),
    columns: [
      { key: 'name', label: ui.party, render: row => `<strong>${partyName(row)}</strong>${reportLinks(row)}` },
      { ...amountColumn('contributions', amountLabel, money), render: row => e(money(row.contributions)) + typeDetails(row) },
      amountColumn('loans', loanLabel, money)
    ],
    filters: `
      ${control('finance-funding-year', yearLabel, select('finance-funding-year', partyFinanceYears.map(value => [value, value]), defaultYear))}
      ${control('finance-funding-donor', L('Tukijan tyyppi', 'Typ av stödgivare', 'Donor type'), select('finance-funding-donor', [
        ['', L('Kaikki tukijat', 'Alla stödgivare', 'All donors')], ...Object.entries(types)
      ]))}
      ${control('finance-funding-kind', L('Rajaa ilmoitustyypillä', 'Filtrera efter anmälningstyp', 'Filter by disclosure type'), select('finance-funding-kind', [
        ['', L('Kaikki ilmoitustyypit', 'Alla anmälningstyper', 'All disclosure types')],
        ['contributions', L('Tuki-ilmoituksia', 'Stödanmälningar', 'Has contribution disclosures')],
        ['loans', L('Lainailmoituksia', 'Låneanmälningar', 'Has loan disclosures')]
      ]))}`,
    sortForFilter: (id, value) => id === 'finance-funding-kind' ? value === 'loans' ? 'loans' : 'contributions' : '',
    rows: values => partyFundingRows(snapshot, {
      year: Number(values['finance-funding-year']), donorType: values['finance-funding-donor'],
      funding: values['finance-funding-kind'], partyId
    }).map(row => ({ ...row, name: titleFor?.(parliamentPartyCode(row.party)) || row.name })),
    onFilter: (_, values) => {
      const selectedYear = Number(values['finance-funding-year']);
      const messages = [];
      if (!snapshot?.years?.includes(selectedYear)) {
        messages.push(L('Vuoden tukiaineisto puuttuu.', 'Stödmaterial för året saknas.', 'Contribution data is unavailable for this year.'));
      } else if (values['finance-funding-donor'] && !snapshot.receipts?.some(row => row.year === selectedYear && row.byDonorType)) {
        messages.push(L('Vuoden tukijatyyppejä ei ole vielä eritelty.', 'Givartyper för året har ännu inte specificerats.', 'Donor types have not yet been itemised for this year.'));
      }
      if (!loanYears.includes(selectedYear)) {
        messages.push(L('Vuoden laina-aineisto puuttuu.', 'Lånematerial för året saknas.', 'Loan data is unavailable for this year.'));
      } else if (!snapshot?.partyLoans?.some(row => row.year === selectedYear)) {
        messages.push(L('Vuoden laina-aineistossa ei ole ilmoituksia.', 'Årets lånematerial innehåller inga anmälningar.', 'The loan dataset contains no disclosures for this year.'));
      }
      coverage.textContent = messages.join(' ');
      coverage.hidden = !messages.length;
    },
    card: row => `<article class="finance-record"><h3>${partyName(row)}</h3>
      <dl class="finance-metrics">${metric(amountLabel, money(row.contributions))}${metric(loanLabel, money(row.loans))}</dl>
      ${typeDetails(row)}${reportLinks(row)}</article>`
  });
}

function donationGroups(snapshot) {
  const candidates = new Map(campaignRows(snapshot).map(row => [row.key, row]));
  const organisations = new Map();
  for (const row of campaignContributions(snapshot) || []) {
    const candidate = candidates.get(row.candidateKey);
    const id = financeOrganisationId(row);
    if (!id || !candidate) continue;
    if (!organisations.has(id)) organisations.set(id, { id, name: row.name, cases: [] });
    organisations.get(id).cases.push({ ...row, candidate });
  }
  return organisations;
}

async function organisationView(host, snapshot, ui, params, view, current) {
  const { L, money, number } = ui;
  const organisations = donationGroups(snapshot);
  const selected = organisations.get(params.get('org'));
  const all = L('Kaikki', 'Alla', 'All');
  const amountLabel = L('Ilmoitettu kampanjatuki', 'Anmält kampanjstöd', 'Disclosed campaign contributions');
  const countLabel = L('Tukirivejä', 'Stödrader', 'Contribution rows');
  const organisationLink = row => `<a href="${financeOrganisationHref(row.id)}">${e(row.name)}</a>`;
  if (!selected) {
    host.innerHTML = `<p>${L('Vuoden 2023 ilmoituksissa erikseen nimetyt organisaatiot, joilla on Y-tunnus.', 'Organisationer med FO-nummer som anges separat i anmälningarna för 2023.', 'Organisations with Finnish Business IDs itemised in the 2023 candidate disclosures.')}</p>
      ${organisations.size ? '<div data-organisation-list></div>' : `<p>${ui.noRows}</p>`}
      <p>${external(candidateDatasets, 'VTV')}</p>`;
    if (!organisations.size) return;
    const rows = [...organisations.values()].sort(sortName);
    const identifier = L('Y-tunnus', 'FO-nummer', 'Business ID');
    const recipientParty = L('Saajan puolue', 'Mottagarens parti', 'Recipient party');
    mountFinanceList(host.querySelector('[data-organisation-list]'), ui, {
      id: 'finance-org', view, title: L('Tukea ilmoittaneet organisaatiot', 'Organisationer som gett stöd', 'Organisations named as donors'),
      resultLabel: L('organisaatiota', 'organisationer', 'organisations'),
      columns: [
        { key: 'name', label: L('Organisaatio', 'Organisation', 'Organisation'), render: organisationLink },
        { key: 'id', label: identifier }, amountColumn('amount', amountLabel, money), numberColumn('count', countLabel, number)
      ],
      filters: `
        ${control('finance-org-search', L('Hae nimellä tai Y-tunnuksella', 'Sök på namn eller FO-nummer', 'Search by name or Business ID'), input('finance-org-search'))}
        ${control('finance-org-party', recipientParty, select('finance-org-party',
          [['', all], ...choiceList(rows.flatMap(row => row.cases.map(record => record.candidate.party)))]))}`,
      rows: ({ 'finance-org-search': search, 'finance-org-party': party }) => {
        const query = normalized(search);
        return rows.filter(row => normalized(row.name + ' ' + row.id).includes(query)).flatMap(row => {
          const cases = party ? row.cases.filter(record => record.candidate.party === party) : row.cases;
          return cases.length ? [{ ...row, count: cases.length, amount: cases.reduce((total, record) => total + record.amount, 0) }] : [];
        });
      },
      card: row => `<article class="finance-record"><h3>${organisationLink(row)}</h3><p class="finance-meta">${e(row.id)}</p>
        <dl class="finance-metrics">${metric(amountLabel, money(row.amount))}${metric(countLabel, number(row.count))}</dl></article>`
    });
    return;
  }
  host.innerHTML = `<p><a href="${base}/organisations">${L('Kaikki organisaatiot', 'Alla organisationer', 'All organisations')}</a></p>
    <h2>${e(selected.name)}</h2><p class="finance-meta">${e(selected.id)}</p>
    <section data-organisation-contributions></section>
    <section class="finance-lobbying"><div data-finance-lobby><p role="status">${L('Ladataan lobbaustietoja…', 'Laddar uppgifter om lobbning…', 'Loading lobbying records…')}</p></div></section>`;
  const contributions = selected.cases.map(row => ({ ...row, name: row.candidate.name, party: row.candidate.party })).sort(sortName);
  const candidateLink = row => `<a href="${base}?candidate=${encodeURIComponent(row.candidateKey)}">${e(row.name)}</a>`;
  const sourceLink = row => `<p class="finance-meta">${external(row.candidate.source, ui.source)}</p>`;
  const transferred = L('Välitetty tuki', 'Förmedlat stöd', 'Transferred contribution');
  mountFinanceList(host.querySelector('[data-organisation-contributions]'), ui, {
    id: 'finance-org-contributions', view,
    title: L('Ilmoitettu kampanjatuki 2023', 'Anmält kampanjstöd 2023', 'Disclosed campaign contributions in 2023'),
    defaultSort: 'amount', resultLabel: L('tukiriviä', 'stödrader', 'contribution rows'),
    columns: [
      { key: 'name', label: L('Ehdokas', 'Kandidat', 'Candidate'), render: row => candidateLink(row) + sourceLink(row) },
      { key: 'party', label: ui.party },
      { ...amountColumn('amount', amountLabel, money), render: row => e(money(row.amount)) + (row.transferred ? `<p class="finance-meta">${transferred}</p>` : '') }
    ],
    filters: `
      ${control('finance-org-candidate', L('Hae ehdokasta', 'Sök kandidat', 'Find a candidate'), input('finance-org-candidate'))}
      ${control('finance-org-candidate-party', ui.party, select('finance-org-candidate-party', [['', all], ...choiceList(contributions.map(row => row.party))]))}`,
    rows: ({ 'finance-org-candidate': search, 'finance-org-candidate-party': party }) => {
      const query = normalized(search);
      return contributions.filter(row => (!party || row.party === party) && normalized(row.name).includes(query));
    },
    card: row => `<article class="finance-record"><h3>${candidateLink(row)}</h3><p class="finance-meta">${e(row.party)}</p>
      <p><strong>${money(row.amount)}</strong>${row.transferred ? ` · ${transferred}` : ''}</p>${sourceLink(row)}</article>`
  });
  const lobby = host.querySelector('[data-finance-lobby]');
  const lobbyTitle = L('Ilmoitettu lobbaus', 'Anmäld lobbning', 'Reported lobbying');
  try {
    const influence = await fetchJSONWithTimeout('./data/influence.json');
    if (!current()) return;
    const declarations = new Map();
    for (const row of influence.lobbying || []) {
      if (businessId(row.companyId) !== selected.id || !row.diaryNumber) continue;
      if (!declarations.has(row.diaryNumber)) declarations.set(row.diaryNumber, { ...row, topics: new Set() });
      declarations.get(row.diaryNumber).topics.add(row.topic);
    }
    if (!declarations.size) {
      lobby.innerHTML = `<h2>${lobbyTitle}</h2><p>${L('Tällä Y-tunnuksella ei löytynyt eduskuntaan liittyviä ilmoituksia sivuston lobbausaineistosta.', 'Inga anmälningar med detta FO-nummer hittades i webbplatsens material om lobbning riktad mot riksdagen.', 'No Parliament-related records with this Business ID were found in Vahtikissa’s lobbying data.')}</p>`;
      return;
    }
    const rows = [...declarations.values()].map(row => ({
      ...row, topics: [...row.topics].join(' · '), start: row.period?.start || null, end: row.period?.end || null
    }));
    const registerLink = row => external(registryUrl + encodeURIComponent(row.diaryNumber), L('Avaa ilmoitus', 'Öppna anmälan', 'Open register record'));
    mountFinanceList(lobby, ui, {
      id: 'finance-lobby', title: lobbyTitle, view, defaultSort: 'end', resultLabel: L('ilmoitusta', 'anmälningar', 'filings'),
      note: L('Rekisterien tiedot yhdistetään Y-tunnuksella.', 'Registeruppgifterna kopplas samman via FO-numret.', 'Records are linked across registers by Business ID.'),
      columns: [
        { key: 'topics', label: L('Aiheet', 'Ämnen', 'Topics'), render: row => `<p>${e(row.topics)}</p>${registerLink(row)}` },
        { key: 'start', label: L('Jakson alku', 'Periodens början', 'Period start'), direction: 'desc' },
        { key: 'end', label: L('Jakson loppu', 'Periodens slut', 'Period end'), direction: 'desc' }
      ],
      filters: control('finance-lobby-search', L('Hae aihetta tai diaarinumeroa', 'Sök ämne eller diarienummer', 'Find a topic or diary number'), input('finance-lobby-search')),
      rows: ({ 'finance-lobby-search': search }) => {
        const query = normalized(search);
        return rows.filter(row => normalized(row.topics + ' ' + row.diaryNumber).includes(query));
      },
      card: row => `<article class="finance-record"><p class="finance-meta">${e(row.start || '—')} – ${e(row.end || '—')}</p>
        <p>${e(row.topics)}</p><p>${registerLink(row)}</p></article>`
    });
  } catch {
    if (current()) lobby.innerHTML = `<h2>${lobbyTitle}</h2><p>${L('Lobbausaineistoa ei voitu ladata.', 'Lobbningens uppgifter kunde inte laddas.', 'Lobbying data could not be loaded.')}</p>`;
  }
}

export async function renderCampaignFinance(root, { lang, view, route, current, members, titleFor }) {
  const ui = copyFor(lang), { L } = ui;
  const isPartyLeaderboard = route.page === 'rahoitus';
  const paths = [
    ['', L('Ehdokkaat 2023', 'Kandidater 2023', '2023 candidates')],
    ['/2027', L('Seuranta 2027', 'Uppföljning 2027', '2027 tracker')],
    ['/organisations', L('Tukijat ja lobbaus', 'Stödgivare och lobbning', 'Organisations and lobbying')],
    ['/parties', L('Puolueiden ilmoitukset', 'Partiernas anmälningar', 'Party disclosures')],
    [partyFinanceBase, L('Puoluerahoitus 2025–2026', 'Partifinansiering 2025–2026', 'Party funding 2025–2026')]
  ];
  const section = isPartyLeaderboard ? partyFinanceBase : route.id.slice('funding'.length);
  const selected = paths.find(([path]) => path === section) || paths[0];
  const params = new URLSearchParams(location.hash.split('?')[1]);
  root.innerHTML = `<div class="${view === 'simple' ? 'easy-page' : 'page'} finance-page">
    <header class="page-head"><div><a href="#/elections">${L('Eduskuntavaalien 2023 tulokset', 'Resultat i riksdagsvalet 2023', '2023 election results')}</a>
    <h1 tabindex="-1">${selected[0] ? selected[1] : financeTitle(lang)}</h1></div></header>
    <nav class="finance-tabs" aria-label="${financeTitle(lang)}">${paths.map(([path, label]) => `<a href="${path === partyFinanceBase ? path : base + path}"${path === selected[0] ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
    <div data-finance-content aria-busy="true"><p role="status">${L('Ladataan…', 'Laddar…', 'Loading…')}</p></div>
  </div>`;
  const host = root.querySelector('[data-finance-content]');
  async function paint() {
    host.setAttribute('aria-busy', 'true');
    const retry = host.querySelector('[data-finance-retry]');
    if (retry) retry.disabled = true;
    let snapshot;
    try {
      snapshot = await loadSnapshot();
    } catch {
      if (!current()) return;
      const source = selected[0] === '/2027' ? trackerGuidance : isPartyLeaderboard || selected[0] === '/parties' ? partyDatasets : candidateDatasets;
      host.innerHTML = `<p role="alert">${L('Vaalirahoitusaineistoa ei voitu ladata.', 'Valfinansieringsmaterialet kunde inte laddas.', 'The campaign finance data could not be loaded.')}</p>
        <button type="button" class="finance-more" data-finance-retry>${L('Yritä uudelleen', 'Försök igen', 'Try again')}</button>
        <p>${external(source, 'VTV')}</p>`;
      const nextRetry = host.querySelector('[data-finance-retry]');
      nextRetry.onclick = paint;
      host.setAttribute('aria-busy', 'false');
      if (retry) nextRetry.focus({ preventScroll: true });
      return;
    }
    if (!current()) return;
    if (isPartyLeaderboard) partyFundingView(host, snapshot, ui, view, { year: params.get('year'), titleFor });
    else if (selected[0] === '/2027') trackerView(host, snapshot, ui, view);
    else if (selected[0] === '/organisations') await organisationView(host, snapshot, ui, params, view, current);
    else if (selected[0] === '/parties') {
      host.innerHTML = '<section data-party-receipts></section><section data-party-statements></section>';
      partyReceiptView(host.querySelector('[data-party-receipts]'), snapshot, ui, view, '', params);
      partyStatementsView(host.querySelector('[data-party-statements]'), snapshot?.statements || [], ui, view, code => partyLabel(code, titleFor));
    } else candidateView(host, snapshot, ui, params, members, view);
    if (!current()) return;
    const sourceKeys = isPartyLeaderboard ? [snapshot?.sources?.recentAnnual ? 'recentAnnual' : 'annual', 'loans'] : selected[0] === '/parties' ? ['annual', 'statements']
      : selected[0] === '/2027' ? ['advance', 'final'] : ['candidates'];
    for (const key of sourceKeys) {
      const source = snapshot?.sources?.[key];
      if (!source) continue;
      const message = source.state === 'retained'
        ? L('Lähteen päivitys epäonnistui. Näytetään viimeksi vahvistettu aineisto', 'Källan kunde inte uppdateras. Senast verifierade material visas', 'The source refresh failed. Showing the last verified data')
        : source.state === 'unavailable'
          ? L('Lähde ei ole saatavilla', 'Källan är inte tillgänglig', 'The source is unavailable')
          : source.state === 'current'
            ? L('Lähde tarkistettu', 'Källan kontrollerad', 'Source checked')
            : '';
      const dataset = isPartyLeaderboard ? (key === 'loans' ? L('Lainat', 'Lån', 'Loans') : L('Tuet', 'Stöd', 'Contributions')) + ' · ' : '';
      if (message) host.insertAdjacentHTML('beforeend', `<p class="finance-meta">${e(dataset + message)}${source.updatedAt ? ' · ' + e(ui.date(source.updatedAt)) : ''}.</p>`);
    }
    host.setAttribute('aria-busy', 'false');
    if (retry) host.closest('.finance-page').querySelector('h1').focus({ preventScroll: true });
  }
  await paint();
}

const parliamentPartyCode = code => ({ sdp: 'sd', rkp: 'r', liike: 'liik' })[code] || code;
const partyLabel = (code, titleFor) => titleFor(parliamentPartyCode(code));

export function mountFinanceProfile(root, { route, lang, members, current, titleFor }) {
  const ui = copyFor(lang), { L, expense, funding, money } = ui;
  const isMember = route.page === 'members';
  const member = isMember ? members.find(row => String(row.id) === route.id) : null;
  const party = isMember ? '' : financePartyCode(route.id);
  const partyId = partyBusinessIds[party];
  const target = isMember ? root.querySelector('.member-sidebar .member-insights,.easy-member-profile + .member-tabs') : root.querySelector('.programme-entry');
  if (!target || (isMember && !member) || (!isMember && !partyId)) return;
  const host = document.createElement('section');
  host.className = 'finance-profile finance-record';
  host.id = isMember ? 'member-finance' : 'party-finance';
  host.tabIndex = -1;
  const profileTitle = isMember ? financeTitle(lang) : L('Puoluerahoitus', 'Partifinansiering', 'Party funding');
  host.innerHTML = `<h2>${profileTitle}</h2><p><a class="finance-entry" href="${isMember ? base : partyFinanceBase}">${profileTitle} →</a></p>`;
  if (target.matches('.member-insights')) target.before(host);
  else target.after(host);
  loadSnapshot().then(snapshot => {
    if (!current() || !host.isConnected) return;
    if (member) {
      const record = memberCampaign(campaignRows(snapshot), member);
      if (!record) {
        if (campaignRows(snapshot).length) host.insertAdjacentHTML('beforeend', `<p class="finance-meta">${L(
          'Vuoden 2023 aineistosta ei löytynyt tähän edustajaan yhdistettyä ilmoitusta.',
          'Ingen anmälan i materialet för 2023 har kopplats till ledamoten.',
          'No disclosure in the 2023 dataset was matched to this MP.'
        )}</p>`);
        return;
      }
      const donors = candidateDonors(snapshot);
      host.innerHTML = `<h2>${profileTitle}</h2><p class="finance-meta">${L('Eduskuntavaalit', 'Riksdagsvalet', 'Parliamentary election')} ${record.year}</p>
        <dl class="finance-metrics">${metric(expense, money(record.expenses))}${metric(funding, money(record.funding))}</dl>
        ${fundingMix(record, ui)}
        ${profileDonors(donors ? donors.get(record.key) || [] : null, ui, snapshot.lobbyingCoverage)}
        ${filingDetails(record, ui, false)}
        <p>${external(record.source, ui.source)}</p>
        <p><a href="${base}?candidate=${encodeURIComponent(record.key)}">${L('Tarkastele vaalirahoitusta', 'Utforska valfinansiering', 'Explore campaign finance')}</a></p>`;
      return;
    }
    host.innerHTML = `<h2>${L('Puoluerahoitus', 'Partifinansiering', 'Party funding')}</h2>
      <details class="finance-details"><summary>${L('Tuet ja lainat 2025–2026', 'Stöd och lån 2025–2026', 'Contributions and loans 2025–2026')}</summary><div data-party-funding></div></details>
      <details class="finance-details"><summary>${L('Vuosittainen tuki', 'Årligt stöd', 'Annual contributions')}</summary><div data-party-receipts></div></details>
      <details class="finance-details"><summary>${L('Vaalikampanja 2023', 'Valkampanjen 2023', '2023 party campaign')}</summary>
        ${partyStatementsMarkup((snapshot.statements || []).filter(row => row.party === party), ui, () => titleFor(route.id))}
      </details>
      <p><a href="${partyFinanceBase}">${L('Vertaa puolueiden tukia ja lainoja', 'Jämför partiernas stöd och lån', 'Compare party contributions and loans')}</a></p>`;
    partyFundingView(host.querySelector('[data-party-funding]'), snapshot, ui, 'simple', { partyId, titleFor });
    partyReceiptView(host.querySelector('[data-party-receipts]'), snapshot, ui, 'simple', partyId);
  }).catch(() => { /* The profile retains its link to the finance view and its source links. */ });
}
