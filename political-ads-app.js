import { escapeHTML as e, fetchJSONWithTimeout, formatDate } from './app-utils.js';
import { helsinkiDate } from './campaign-finance-data.js';
import { pushRoute } from './navigation.js';
import { adActorType, adSpendFields, defaultAdsSort, defaultAdsSpend, indexAdNotices, invalidAdRange, selectAdNotices } from './political-ads-results.js';

const pageSize = 20;
const filterKeys = ['q', 'funder', 'publisher', 'channel', 'outlet', 'actor', 'topic', 'funding', 'origin', 'creative', 'dateby', 'from', 'to', 'scope', 'min', 'max', 'sort'];
const defaultFilters = { dateby: 'run', scope: defaultAdsSpend, sort: defaultAdsSort };

function copyFor(lang) {
  const L = (fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;
  const locale = { fi: 'fi-FI', sv: 'sv-FI', en: 'en-IE' }[lang] || 'fi-FI';
  const euros = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 });
  const number = new Intl.NumberFormat(locale).format;
  const count = new Intl.PluralRules(locale);
  const unknown = L('Ei ilmoitettu', 'Inte angivet', 'Unreported');

  return {
    title: L('Poliittinen mainonta', 'Politisk reklam', 'Political advertising'),
    intro: L(
      'Katso, kuka rahoittaa poliittista mainontaa, missä mainoksia on julkaistu ja mitä kuluja julkaisijat ilmoittavat.',
      'Se vem som finansierar politisk reklam, var annonserna har publicerats och vilka kostnader utgivarna uppger.',
      'See who sponsors political ads, where they appear, and how much publishers report.'
    ),
    search: L('Hae ilmoituksia', 'Sök meddelanden', 'Search notices'),
    searchHint: L('Rahoittaja, aihe tai media', 'Sponsor, ämne eller medium', 'Sponsor, topic or outlet'),
    filters: L('Rajaukset', 'Filter', 'Filters'),
    sort: L('Järjestä', 'Sortera', 'Sort by'),
    sortGroups: [L('Ajankohta', 'Tidpunkt', 'Dates'), L('Mainonnan kulut', 'Annonskostnader', 'Spending'), L('Nimi', 'Namn', 'Names')],
    sortOrders: [
      [
        ['date-desc', L('Uusin mainonta', 'Nyaste annonser', 'Newest ads')],
        ['date-asc', L('Vanhin mainonta', 'Äldsta annonser', 'Oldest ads')],
        ['published-desc', L('Ilmoituksen julkaisu · uusin ensin', 'Meddelandets publicering · nyast först', 'Notice publication · newest first')],
        ['published-asc', L('Ilmoituksen julkaisu · vanhin ensin', 'Meddelandets publicering · äldst först', 'Notice publication · oldest first')]
      ],
      [
        ['ad-desc', L('Mainoskulu · suurin ensin', 'Annonskostnad · störst först', 'Total ad spend · highest first')],
        ['ad-asc', L('Mainoskulu · pienin ensin', 'Annonskostnad · minst först', 'Total ad spend · lowest first')],
        ['publisher-desc', L('Julkaisijakohtainen kulu · suurin ensin', 'Kostnad hos utgivaren · störst först', 'Publisher spend · highest first')],
        ['publisher-asc', L('Julkaisijakohtainen kulu · pienin ensin', 'Kostnad hos utgivaren · minst först', 'Publisher spend · lowest first')],
        ['campaign-desc', L('Kampanjakulu · suurin ensin', 'Kampanjkostnad · störst först', 'Campaign spend · highest first')],
        ['campaign-asc', L('Kampanjakulu · pienin ensin', 'Kampanjkostnad · minst först', 'Campaign spend · lowest first')]
      ],
      [
        ['name-asc', L('Ilmoituksessa nimetty toimija · A–Ö', 'Angiven aktör · A–Ö', 'Named actor · A–Z')],
        ['name-desc', L('Ilmoituksessa nimetty toimija · Ö–A', 'Angiven aktör · Ö–A', 'Named actor · Z–A')],
        ['source-asc', L('Lähde · A–Ö', 'Källa · A–Ö', 'Source · A–Z')],
        ['source-desc', L('Lähde · Ö–A', 'Källa · Ö–A', 'Source · Z–A')],
        ['topic-asc', L('Aihe · A–Ö', 'Ämne · A–Ö', 'Topic · A–Z')],
        ['topic-desc', L('Aihe · Ö–A', 'Ämne · Ö–A', 'Topic · Z–A')]
      ]
    ],
    funder: L('Rahoittajan tai maksajan tyyppi', 'Typ av sponsor eller betalare', 'Sponsor or payer type'),
    quickFunder: L('Toimijatyyppi', 'Aktörstyp', 'Actor type'),
    funders: L('Kaikki tyypit', 'Alla typer', 'All types'),
    funderHint: L('Jos ilmoitus nimeää erillisen maksajan, suodatin käyttää maksajaa.', 'Filtret använder betalaren om en separat betalare anges.', 'The filter uses the payer when the notice names a separate payer.'),
    actorTypes: {
      politician: L('Ehdokas tai poliitikko', 'Kandidat eller politiker', 'Candidate or politician'),
      party: L('Puolue tai puoluejärjestö', 'Parti eller partiorganisation', 'Party or party organisation'),
      'parliamentary-group': L('Eduskunta- tai parlamenttiryhmä', 'Riksdags- eller parlamentsgrupp', 'Parliamentary group'),
      union: L('Ammattijärjestö', 'Facklig organisation', 'Trade union or federation'),
      organisation: L('Muu organisaatio', 'Annan organisation', 'Other organisation'),
      unclassified: L('Luokittelematon', 'Oklassificerad', 'Unclassified')
    },
    actorSource: L('Luokittelun lähde', 'Källa för klassificering', 'Classification source'),
    sourceFilter: L('Lähde', 'Källa', 'Source'),
    sourceFilters: L('Kaikki lähteet', 'Alla källor', 'All sources'),
    channel: L('Kanava', 'Kanal', 'Channel'),
    channels: L('Kaikki kanavat', 'Alla kanaler', 'All channels'),
    outlet: L('Media', 'Medium', 'Outlet'),
    actor: L('Rahoittaja, maksaja tai mainostaja', 'Sponsor, betalare eller annonsör', 'Sponsor, payer or advertiser'),
    topic: L('Kampanja tai aihe', 'Kampanj eller ämne', 'Campaign or topic'),
    all: L('Kaikki', 'Alla', 'Any'),
    originalAd: L('Alkuperäinen mainos', 'Originalannons', 'Original ad'),
    withCreative: L('Linkki saatavilla', 'Länk finns', 'Link available'),
    withoutCreative: L('Ei linkkiä', 'Länk saknas', 'Link unavailable'),
    period: L('Mainonnan ajankohta', 'Annonseringsperiod', 'Ad dates'),
    publicationDate: L('Ilmoituksen julkaisupäivä', 'Meddelandets publiceringsdatum', 'Notice publication date'),
    dateRange: L('Ajanjakso', 'Tidsperiod', 'Date range'),
    dateBy: L('Rajaa päivämäärän mukaan', 'Avgränsa efter datumtyp', 'Filter by date type'),
    spendRange: L('Kulujen rajaus', 'Kostnadsintervall', 'Spend range'),
    spendScope: L('Kululaji', 'Typ av kostnad', 'Spend type'),
    spendScopes: {
      ad: L('Mainoksen kokonaiskulu', 'Hela annonsens kostnad', 'Total ad spend'),
      publisher: L('Julkaisijakohtainen kulu', 'Kostnad hos utgivaren', 'Publisher spend'),
      campaign: L('Koko kampanjan kulu', 'Hela kampanjens kostnad', 'Campaign-wide spend')
    },
    min: L('Vähintään (€)', 'Minst (€)', 'At least (€)'),
    max: L('Enintään (€)', 'Högst (€)', 'At most (€)'),
    invalidSpend: L('Anna euromäärät ja varmista, että vähimmäissumma on enintään enimmäissumma.', 'Ange belopp i euro och se till att minimibeloppet är högst maximibeloppet.', 'Enter valid euro amounts and make sure the minimum is at most the maximum.'),
    from: L('Alkaen', 'Från', 'From'),
    to: L('Asti', 'Till', 'To'),
    scheduled: L('Suunniteltu', 'Planerad', 'Scheduled'),
    invalidDates: L('Valitse alkamispäivä, joka on sama tai aiempi kuin päättymispäivä.', 'Välj ett startdatum som infaller senast på slutdatumet.', 'Choose a start date on or before the end date.'),
    clear: L('Tyhjennä rajaukset', 'Rensa filter', 'Clear filters'),
    loading: L('Ladataan ilmoituksia…', 'Laddar meddelanden…', 'Loading notices…'),
    error: L('Ilmoitusten lataaminen epäonnistui.', 'Meddelandena kunde inte laddas.', 'Could not load the notices.'),
    retry: L('Yritä uudelleen', 'Försök igen', 'Try again'),
    results: L('Avoimuusilmoitukset', 'Transparensmeddelanden', 'Transparency notices'),
    noMatches: L('Yksikään ilmoitus ei vastaa hakuasi.', 'Inga meddelanden matchar din sökning.', 'No notices match your search.'),
    empty: L('Avoimuusilmoituksia ei ole vielä saatavilla.', 'Det finns ännu inga transparensmeddelanden.', 'No transparency notices are available yet.'),
    more: L('Näytä lisää ilmoituksia', 'Visa fler meddelanden', 'Show more notices'),
    resultCount: value => `${number(value)} ${count.select(value) === 'one' ? L('ilmoitus', 'meddelande', 'notice') : L('ilmoitusta', 'meddelanden', 'notices')}`,
    unknown,
    publisherSpend: L('Julkaisijakohtainen mainoskulu', 'Annonskostnad hos utgivaren', 'Reported publisher spend'),
    adSpend: L('Mainoksen ilmoitettu kokonaiskulu', 'Uppgiven kostnad för hela annonsen', 'Reported total ad spend'),
    campaignSpend: L('Koko kampanjan ilmoitettu kulu', 'Uppgiven kostnad för hela kampanjen', 'Reported campaign-wide spend'),
    campaignNote: L('Sama kampanjasumma voi näkyä useassa ilmoituksessa.', 'Samma kampanjbelopp kan visas i flera meddelanden.', 'The same campaign total can appear in several notices.'),
    noticeDetails: L('Ilmoituksen tiedot', 'Meddelandets uppgifter', 'Notice details'),
    adDetails: L('Mainos ja julkaisu', 'Annons och publicering', 'Ad and placement'),
    actorDetails: L('Toimijat', 'Aktörer', 'Actors'),
    fundingDetails: L('Rahoitus', 'Finansiering', 'Funding'),
    closeDetails: L('Takaisin ilmoituksiin', 'Tillbaka till meddelanden', 'Back to notices'),
    previous: L('Edellinen', 'Föregående', 'Previous'),
    next: L('Seuraava', 'Nästa', 'Next'),
    position: (index, total) => `${number(index)} / ${number(total)}`,
    missingSelection: L('Valitse ilmoitus listasta.', 'Välj ett meddelande i listan.', 'Choose a notice from the list.'),
    advertiser: L('Mainostaja', 'Annonsör', 'Advertiser'),
    sponsor: L('Rahoittaja', 'Sponsor', 'Sponsor'),
    payer: L('Maksaja', 'Betalare', 'Payer'),
    controllingEntity: L('Määräysvaltaa käyttävä taho', 'Kontrollerande enhet', 'Controlling entity'),
    businessId: L('Y-tunnus', 'FO-nummer', 'Business ID'),
    fundingType: L('Rahoituksen tyyppi', 'Typ av finansiering', 'Funding type'),
    fundingOrigin: L('Rahoituksen alkuperä', 'Finansieringens ursprung', 'Funding origin'),
    purpose: L('Mainonnan tarkoitus', 'Reklamens syfte', 'Purpose'),
    mediaContext: L('Julkaisutiedot', 'Publiceringsuppgifter', 'Publication details'),
    summaryFunding: L('Tarkemmat rahoitustiedot lähteessä', 'Fullständiga finansieringsuppgifter i källan', 'Full funding details at source'),
    source: L('Avaa lähde', 'Öppna källan', 'Open source'),
    sourceFor: name => L(`Avaa ilmoituksen lähde, ${name}`, `Öppna källan för ${name}`, `Open source for ${name}`),
    creative: L('Katso mainos', 'Se annonsen', 'View ad'),
    creativeFor: name => L(`Katso mainos, ${name}`, `Se annonsen för ${name}`, `View ad for ${name}`),
    published: L('Ilmoitus julkaistu', 'Meddelandet publicerades', 'Notice published'),
    coverage: L('Lähteet ja kattavuus', 'Källor och täckning', 'Sources and coverage'),
    financeTracker: L('Viralliset vaalirahoitusilmoitukset (VTV)', 'Officiella valfinansieringsanmälningar', 'Official campaign finance disclosures (VTV)'),
    detailsCoverage: (full, total) => L(`Tarkat tiedot ${number(full)}/${number(total)} ilmoituksesta`, `Fullständiga uppgifter för ${number(full)}/${number(total)} meddelanden`, `Full details for ${number(full)} of ${number(total)} notices`),
    coverageNote: L('Näkymä kattaa vain mukaan otetut lähteet.', 'Vyn omfattar de källor som ingår i insamlingen.', 'The register covers the sources collected so far.'),
    snapshotDate: value => L(`Aineisto päivitetty ${value}`, `Data uppdaterade ${value}`, `Data updated ${value}`),
    status: {
      ok: L('Tarkistettu', 'Kontrollerad', 'Checked'),
      partial: L('Osittain tarkistettu', 'Delvis kontrollerad', 'Partly checked'),
      manual: L('Lisätty käsin', 'Tillagd manuellt', 'Added manually'),
      error: L('Tarkistus epäonnistui', 'Kontrollen misslyckades', 'Check failed'),
      'not-configured': L('Ei vielä mukana', 'Ingår ännu inte', 'Not yet included')
    },
    funding: {
      public: L('Julkinen', 'Offentlig', 'Public'),
      private: L('Yksityinen', 'Privat', 'Private'),
      mixed: L('Julkinen ja yksityinen', 'Offentlig och privat', 'Public and private')
    },
    origin: {
      EU: L('EU:n sisältä', 'Inom EU', 'Within the EU'),
      'non-EU': L('EU:n ulkopuolelta', 'Utanför EU', 'Outside the EU'),
      mixed: L('EU:n sisältä ja ulkopuolelta', 'Inom och utanför EU', 'Within and outside the EU')
    },
    channelNames: {
      print: L('Painettu media', 'Tryckta medier', 'Print'),
      digital: L('Verkko', 'Webb', 'Online'),
      tv: L('Televisio', 'Tv', 'Television'),
      radio: L('Radio', 'Radio', 'Radio'),
      audio: L('Äänimedia', 'Ljudmedier', 'Audio'),
      ooh: L('Ulkomainonta', 'Utomhusreklam', 'Outdoor'),
      dooh: L('Digitaalinen ulkomainonta', 'Digital utomhusreklam', 'Digital outdoor'),
      other: L('Muu kanava', 'Annan kanal', 'Other channel')
    },
    date: value => formatDate(value, locale),
    money: cents => Number.isSafeInteger(cents) ? euros.format(cents / 100) : unknown
  };
}

function externalLink(value, label, title = label) {
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) {
      return `<a href="${e(url.href)}"${title === label ? '' : ` aria-label="${e(title)}"`}>${e(label)}</a>`;
    }
  } catch {
    // Missing or malformed source URLs have no visible link.
  }
  return '';
}

const metric = (label, value) => `<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`;
const displayOption = (options, key) => Object.hasOwn(options, key) ? options[key] : key;
const noticeTopic = notice => notice.electionOrProcess || notice.campaignName || notice.purpose;
const actorLabel = (notice, copy) => displayOption(copy.actorTypes, adActorType(notice));

function adDates({ startDate, endDate, publishedDate }, copy, today) {
  const time = value => `<time datetime="${e(value)}">${e(copy.date(value))}</time>`;
  const period = startDate && endDate
    ? startDate === endDate ? time(startDate) : `${time(startDate)} – ${time(endDate)}`
    : startDate ? `${copy.from} ${time(startDate)}` : endDate ? `${copy.to} ${time(endDate)}` : '';
  if (!period && publishedDate) return `${e(copy.published)} ${time(publishedDate)}`;
  return startDate > today ? `${e(copy.scheduled)} ${period}` : period;
}

function noticeCard({ notice, source }, copy, today, scope) {
  const { sponsorName, payerName, channels, mediaBrands, publisherSpendCents } = notice;
  const topic = noticeTopic(notice);
  const media = [...new Set([source, ...mediaBrands, ...channels.map(key => displayOption(copy.channelNames, key))])].filter(Boolean).join(' · ');
  const dates = adDates(notice, copy, today);
  const separatePayer = payerName && payerName !== sponsorName;
  const role = notice.sponsorDisclosed === false && !payerName ? copy.advertiser
    : separatePayer || notice.sponsorDisclosed === false ? copy.payer : copy.sponsor;
  const spendType = scope || (Number.isSafeInteger(publisherSpendCents) ? 'publisher' : 'ad');
  const amount = notice[adSpendFields[spendType]];
  const costLabel = { publisher: copy.publisherSpend, ad: copy.adSpend, campaign: copy.campaignSpend }[spendType];
  const missingCost = scope ? `${costLabel} · ${copy.unknown}` : notice.detailLevel === 'summary' ? copy.summaryFunding : copy.unknown;
  return `<li><button type="button" class="ads-notice" data-ads-notice="${e(notice.id)}">
    <span class="ads-notice-name">${e(sponsorName)}</span>
    <span class="ads-meta ads-funding-actor">${e(role)}${separatePayer ? `: ${e(payerName)}` : ''} · ${e(actorLabel(notice, copy))}</span>
    ${topic ? `<span class="ads-topic">${e(topic)}</span>` : ''}
    ${media ? `<span class="ads-meta">${e(media)}</span>` : ''}
    ${dates ? `<span class="ads-meta">${dates}</span>` : ''}
    ${Number.isSafeInteger(amount) ? `<span class="ads-notice-cost"><strong>${e(copy.money(amount))}</strong><span>${e(costLabel)}</span></span>`
      : `<span class="ads-meta">${e(missingCost)}</span>`}
    <span class="ads-row-arrow" aria-hidden="true">›</span>
  </button></li>`;
}

function noticeDetail({ notice, source: sourceName }, copy, today) {
  const { sponsorName, advertiserName, payerName, controllingEntity, businessId, campaignName, purpose, electionOrProcess,
    mediaBrands, mediaContext, channels, publishedDate, adSpendCents, publisherSpendCents, totalCampaignSpendCents } = notice;
  const source = externalLink(notice.noticeUrl, copy.source, copy.sourceFor(sponsorName));
  const creative = externalLink(notice.creativeUrl, copy.creative, copy.creativeFor(sponsorName));
  const actorSource = externalLink(notice.fundingActor?.evidenceUrl, copy.actorSource);
  const costs = [[copy.publisherSpend, publisherSpendCents], [copy.adSpend, adSpendCents], [copy.campaignSpend, totalCampaignSpendCents]]
    .filter(([, amount]) => Number.isSafeInteger(amount)).map(([label, amount]) => metric(label, copy.money(amount))).join('');
  const head = noticeTopic(notice);
  const otherTopics = [...new Set([electionOrProcess, campaignName, purpose].filter(value => value && value !== head))].join(' · ');
  return `<article class="ads-detail-record">
    <header class="ads-detail-heading">
      <h3 tabindex="-1">${e(sponsorName)}</h3>
      ${head ? `<p>${e(head)}</p>` : ''}
      ${source || creative ? `<p class="ads-notice-source">${creative}${source}</p>` : ''}
    </header>
    <section class="ads-detail-section">
      <h4>${e(copy.adDetails)}</h4>
      <dl class="ads-details-grid">
        ${otherTopics ? metric(copy.topic, otherTopics) : ''}
        ${metric(copy.sourceFilter, sourceName)}
        ${mediaBrands.length ? metric(copy.outlet, mediaBrands.join(' · ')) : ''}
        ${channels.length ? metric(copy.channel, channels.map(key => displayOption(copy.channelNames, key)).join(' · ')) : ''}
        ${notice.startDate || notice.endDate ? `<div><dt>${e(copy.period)}</dt><dd>${adDates(notice, copy, today)}</dd></div>` : ''}
        ${publishedDate ? metric(copy.published, copy.date(publishedDate)) : ''}
        ${mediaContext ? metric(copy.mediaContext, mediaContext) : ''}
      </dl>
    </section>
    <section class="ads-detail-section">
      <h4>${e(copy.actorDetails)}</h4>
      <dl class="ads-details-grid">
        ${notice.sponsorDisclosed === false ? '' : metric(copy.sponsor, sponsorName)}
        ${payerName ? metric(copy.payer, payerName) : ''}
        ${advertiserName ? metric(copy.advertiser, advertiserName) : ''}
        ${controllingEntity ? metric(copy.controllingEntity, controllingEntity) : ''}
        ${businessId ? metric(copy.businessId, businessId) : ''}
        ${metric(copy.funder, actorLabel(notice, copy))}
      </dl>
      ${actorSource ? `<p class="ads-meta ads-actor-source">${actorSource}</p>` : ''}
    </section>
    <section class="ads-detail-section">
      <h4>${e(copy.fundingDetails)}</h4>
      ${costs ? `<dl class="ads-details-grid ads-detail-costs">${costs}</dl>` : `<p class="ads-meta">${e(notice.detailLevel === 'summary' ? copy.summaryFunding : copy.unknown)}</p>`}
      ${Number.isSafeInteger(totalCampaignSpendCents) ? `<p class="ads-meta">${e(copy.campaignNote)}</p>` : ''}
      ${notice.fundingType || notice.fundingOrigin ? `<dl class="ads-details-grid">
        ${notice.fundingType ? metric(copy.fundingType, copy.funding[notice.fundingType]) : ''}
        ${notice.fundingOrigin ? metric(copy.fundingOrigin, copy.origin[notice.fundingOrigin]) : ''}
      </dl>` : ''}
    </section>
  </article>`;
}

function sourcesPanel(snapshot, copy) {
  if (!snapshot.sources.length && !snapshot.updatedAt) return '';
  const rows = snapshot.sources.map(source => {
    const showCount = Number.isSafeInteger(source.noticeCount) && (source.noticeCount > 0 || ['ok', 'partial'].includes(source.status));
    const status = [copy.status[source.status] || copy.unknown, showCount && copy.resultCount(source.noticeCount)].filter(Boolean).map(e).join(' · ');
    const checkedAt = source.checkedAt ? ` · <time datetime="${e(source.checkedAt)}">${e(copy.date(source.checkedAt))}</time>` : '';
    const details = source.detailCoverage ? copy.detailsCoverage(source.detailCoverage.full, source.detailCoverage.total) : '';
    return `<li><span>${externalLink(source.url, source.name) || e(source.name)}</span><span class="ads-meta">${status}${checkedAt}</span>${details ? `<span class="ads-meta ads-source-context">${e(details)}</span>` : ''}</li>`;
  });
  return `<details class="ads-coverage">
    <summary>${copy.coverage}</summary>
    <p class="ads-meta">${copy.coverageNote}${snapshot.updatedAt ? ` ${e(copy.snapshotDate(copy.date(snapshot.updatedAt)))}.` : ''}</p>
    <ul>${rows.join('')}</ul>
    <p class="ads-meta"><a href="#/elections/funding/2027">${e(copy.financeTracker)}</a></p>
  </details>`;
}


function readFilters(params) {
  return Object.fromEntries(filterKeys.map(key => [key, params.get(key) || defaultFilters[key] || '']));
}

function filterMarkup(notices, sourceFor, initial, copy, lang) {
  const option = ([value, label], selected) => `<option value="${e(value)}"${value === selected ? ' selected' : ''}>${e(label)}</option>`;
  function facet(name, label, values, names = value => value, all = copy.all) {
    const keys = [...new Set([...values, initial[name]].filter(Boolean))];
    const choices = keys.map(value => [value, names(value)]).sort((a, b) => a[1].localeCompare(b[1], lang));
    return `<label><span>${e(label)}</span><select name="${name}">${[['', all], ...choices].map(choice => option(choice, initial[name])).join('')}</select></label>`;
  }
  const input = (name, label, attributes = '') => `<label>${e(label)}<input name="${name}" value="${e(initial[name])}" ${attributes}></label>`;
  const orders = copy.sortOrders.map((options, i) => `<optgroup label="${e(copy.sortGroups[i])}">${options.map(choice => option(choice, initial.sort)).join('')}</optgroup>`).join('');
  const channelKeys = notices.flatMap(notice => notice.channels);
  const outlets = notices.flatMap(notice => notice.mediaBrands);
  return `<form class="ads-filters" role="search" aria-label="${e(copy.search)}">
    <div class="ads-search-fields">
      <label class="ads-search-field"><span>${e(copy.search)}</span><input name="q" type="search" value="${e(initial.q)}" placeholder="${e(copy.searchHint)}" maxlength="160"></label>
      <label class="ads-sort-field"><span>${e(copy.sort)}</span><select name="sort">${orders}</select></label>
      ${facet('publisher', copy.sourceFilter, notices.map(notice => notice.publisherSlug), sourceFor, copy.sourceFilters)}
      ${facet('funder', copy.quickFunder, Object.keys(copy.actorTypes), key => displayOption(copy.actorTypes, key), copy.funders)}
      <button class="ads-button ads-filter-toggle" type="button" aria-expanded="false" aria-controls="ads-filter-panel"><span data-ads-filter-label>${e(copy.filters)}</span><span class="ads-filter-chevron" aria-hidden="true"></span></button>
    </div>
    <div id="ads-filter-panel" class="ads-filter-panel" hidden>
      <div class="ads-facet-fields">
        ${channelKeys.length || initial.channel ? facet('channel', copy.channel, channelKeys, key => displayOption(copy.channelNames, key), copy.channels) : ''}
        ${outlets.length || initial.outlet ? facet('outlet', copy.outlet, outlets) : ''}
        ${input('actor', copy.actor, 'type="search" maxlength="160"')}
        ${input('topic', copy.topic, 'type="search" maxlength="160"')}
        ${facet('funding', copy.fundingType, [...Object.keys(copy.funding), 'unknown'], key => key === 'unknown' ? copy.unknown : displayOption(copy.funding, key))}
        ${facet('origin', copy.fundingOrigin, [...Object.keys(copy.origin), 'unknown'], key => key === 'unknown' ? copy.unknown : displayOption(copy.origin, key))}
        ${facet('creative', copy.originalAd, ['yes', 'no'], key => key === 'yes' ? copy.withCreative : copy.withoutCreative)}
      </div>
      <p class="ads-meta" id="ads-funder-hint">${e(copy.funderHint)}</p>
      <div class="ads-range-fields">
        <fieldset><legend>${e(copy.dateRange)}</legend>
          <label>${e(copy.dateBy)}<select name="dateby">${[['run', copy.period], ['published', copy.publicationDate]].map(choice => option(choice, initial.dateby)).join('')}</select></label>
          <div class="ads-range-pair">
          ${input('from', copy.from, 'type="date"')}${input('to', copy.to, 'type="date"')}
        </div><p class="ads-meta ads-date-error" id="ads-date-error" role="status" hidden></p></fieldset>
        <fieldset><legend>${e(copy.spendRange)}</legend>
          <label>${e(copy.spendScope)}<select name="scope">${Object.entries(copy.spendScopes).map(choice => option(choice, initial.scope)).join('')}</select></label>
          <div class="ads-range-pair">${input('min', copy.min, 'inputmode="decimal" maxlength="16"')}${input('max', copy.max, 'inputmode="decimal" maxlength="16"')}</div>
          <p class="ads-meta ads-date-error" id="ads-spend-error" role="status" hidden></p>
        </fieldset>
      </div>
    </div>
    <p class="ads-meta ads-active-filters" hidden></p>
  </form>`;
}

function detailControls(copy) {
  return `<div class="ads-detail-navigation">
    <button type="button" class="ads-button" data-ads-step="-1"><span aria-hidden="true">‹</span> ${e(copy.previous)}</button>
    <span class="ads-position" data-ads-position></span>
    <button type="button" class="ads-button" data-ads-step="1">${e(copy.next)} <span aria-hidden="true">›</span></button>
  </div>`;
}

function explorerMarkup(notices, sourceFor, initial, copy, lang) {
  return `${filterMarkup(notices, sourceFor, initial, copy, lang)}
  <div class="ads-results">
    <section class="ads-list-column" aria-labelledby="ads-results-heading">
      <div class="ads-results-heading">
        <div><h2 id="ads-results-heading">${e(copy.results)}</h2><p class="ads-meta" data-ads-count role="status"></p></div>
        <button type="button" class="ads-button ads-clear" data-ads-clear hidden>${e(copy.clear)}</button>
      </div>
      <p class="ads-empty" data-ads-empty hidden>${e(copy.noMatches)}</p>
      <ul class="ads-notices" role="list" aria-labelledby="ads-results-heading"></ul>
      <nav class="ads-pagination" aria-label="${e(copy.results)}" hidden>
        <button type="button" class="ads-button" data-ads-page="-1">${e(copy.previous)}</button>
        <span class="ads-position" data-ads-page-position></span>
        <button type="button" class="ads-button" data-ads-page="1">${e(copy.next)}</button>
      </nav>
    </section>
    <aside class="ads-reader" aria-label="${e(copy.noticeDetails)}">
      <div class="ads-reader-bar"><h2>${e(copy.noticeDetails)}</h2>${detailControls(copy)}</div>
      <div class="ads-detail-body" data-ads-detail></div>
    </aside>
  </div>
  <dialog class="ads-drawer" aria-labelledby="ads-drawer-title">
    <div class="ads-drawer-frame">
      <header class="ads-drawer-bar">
        <h2 class="sr-only" id="ads-drawer-title">${e(copy.noticeDetails)}</h2>
        <button type="button" class="ads-button ads-drawer-close" data-ads-dismiss autofocus><span aria-hidden="true">‹</span> ${e(copy.closeDetails)}</button>
        ${detailControls(copy)}
      </header>
      <div class="ads-detail-body" data-ads-detail></div>
    </div>
  </dialog>`;
}

function mountExplorer(host, snapshot, copy, { lang, params, root, isCurrent }) {
  if (!snapshot.notices.length) {
    host.innerHTML = `<p class="ads-empty">${e(copy.empty)}</p>${sourcesPanel(snapshot, copy)}`;
    return;
  }
  const sourceNames = new Map(snapshot.sources.map(source => [source.slug, source.name]));
  const sourceFor = key => sourceNames.get(key) || key;
  const notices = indexAdNotices(snapshot.notices, sourceFor);
  host.innerHTML = explorerMarkup(snapshot.notices, sourceFor, readFilters(params), copy, lang) + sourcesPanel(snapshot, copy);

  const form = host.querySelector('form');
  const fields = filterKeys.map(key => form.elements.namedItem(key)).filter(Boolean);
  const filterToggle = form.querySelector('.ads-filter-toggle');
  const filterLabel = filterToggle.querySelector('[data-ads-filter-label]');
  const filterPanel = form.querySelector('.ads-filter-panel');
  const activeFilters = form.querySelector('.ads-active-filters');
  const list = host.querySelector('.ads-notices');
  const reader = host.querySelector('.ads-reader');
  const drawer = host.querySelector('.ads-drawer');
  const pager = host.querySelector('.ads-pagination');
  const narrow = matchMedia('(max-width: 860px)');
  const today = helsinkiDate();
  let matches = [];
  let currentPage = readPage(params);
  let selected = params.get('notice') || '';
  let drawerOpener = '';
  let lastFilters;
  let pendingURL;

  function readPage(values) {
    const page = Number(values.get('page'));
    return Number.isSafeInteger(page) && page >= 1 ? page - 1 : 0;
  }

  const readForm = () => Object.fromEntries(fields.map(field => [field.name, field.value.trim()]));
  const rowButton = id => list.querySelector(`[data-ads-notice="${CSS.escape(id)}"]`);
  const selectedIndex = () => selected ? matches.findIndex(row => row.notice.id === selected) : currentPage * pageSize;

  function writeURL(openDrawer = false) {
    clearTimeout(pendingURL);
    if (!isCurrent() || !host.isConnected) return;
    const values = new URLSearchParams(location.hash.split('?')[1]);
    for (const [key, value] of Object.entries({ ...readForm(), notice: selected, page: currentPage ? String(currentPage + 1) : '' })) {
      if (value && value !== defaultFilters[key]) values.set(key, value);
      else values.delete(key);
    }
    const query = values.toString();
    const hash = location.hash.split('?')[0] + (query ? `?${query}` : '');
    if (hash === location.hash) return;
    if (openDrawer) pushRoute(hash);
    history.replaceState({ ...history.state, adsDrawer: openDrawer || (selected && history.state?.adsDrawer) || false }, '', hash);
    root.dataset.route = hash;
  }

  function paintReader({ focusId = '', revealRow = false } = {}) {
    const index = selectedIndex();
    const row = matches[index];
    const showDrawer = Boolean(narrow.matches && selected && row);
    const pane = showDrawer ? drawer : reader;
    const content = pane.querySelector('[data-ads-detail]');
    for (const button of list.querySelectorAll('[data-ads-notice]')) {
      if (button.dataset.adsNotice === row?.notice.id && (!narrow.matches || showDrawer)) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    content.innerHTML = row ? noticeDetail(row, copy, today) : `<p class="ads-reader-empty">${e(copy.missingSelection)}</p>`;
    const record = row?.notice.id || '';
    if (pane === reader && record && content.dataset.notice !== record) content.firstElementChild.classList.add('ads-detail-enter');
    content.dataset.notice = record;
    content.scrollTop = 0;
    pane.querySelector('[data-ads-position]').textContent = row ? copy.position(index + 1, matches.length) : '';
    pane.querySelector('[data-ads-step="-1"]').disabled = !row || index === 0;
    pane.querySelector('[data-ads-step="1"]').disabled = !row || index === matches.length - 1;

    if (showDrawer && !drawer.open) drawer.showModal();
    if (!showDrawer && drawer.open) drawer.close();
    if (focusId) (rowButton(focusId) || list.querySelector('button') || fields[0]).focus({ preventScroll: true });
    if (revealRow && row && showDrawer) content.querySelector('h3')?.focus({ preventScroll: true });
    if (revealRow && row && !narrow.matches) rowButton(row.notice.id)?.scrollIntoView({ block: 'nearest' });
  }

  function paintPage(options) {
    const pages = Math.ceil(matches.length / pageSize);
    currentPage = Math.min(currentPage, Math.max(0, pages - 1));
    const sortKey = lastFilters.sort.split('-')[0];
    const scope = Object.hasOwn(adSpendFields, sortKey) ? sortKey : (lastFilters.min || lastFilters.max) ? lastFilters.scope : '';
    list.innerHTML = matches.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(row => noticeCard(row, copy, today, scope)).join('');
    pager.hidden = pages <= 1;
    pager.querySelector('[data-ads-page-position]').textContent = copy.position(currentPage + 1, pages);
    pager.querySelector('[data-ads-page="-1"]').disabled = currentPage === 0;
    pager.querySelector('[data-ads-page="1"]').disabled = currentPage + 1 >= pages;
    paintReader(options);
  }

  function updateRanges(invalid) {
    for (const [group, names, message] of [['date', ['from', 'to'], copy.invalidDates], ['spend', ['min', 'max'], copy.invalidSpend]]) {
      const error = form.querySelector(`#ads-${group}-error`);
      error.hidden = invalid !== group;
      error.textContent = invalid === group ? message : '';
      for (const name of names) {
        const field = form.elements.namedItem(name);
        if (error.hidden) {
          field.removeAttribute('aria-invalid');
          field.removeAttribute('aria-describedby');
        } else {
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', error.id);
        }
      }
    }
  }

  function draw() {
    const filters = readForm();
    lastFilters = filters;
    const invalid = invalidAdRange(filters);
    const active = fields.filter(field => field.value && !['q', 'sort', 'publisher', 'funder', 'scope', 'min', 'max', 'dateby', 'from', 'to'].includes(field.name))
      .map(field => field.selectedOptions?.[0]?.textContent || field.value);
    if (filters.from && filters.to) active.push(`${copy.date(filters.from)} – ${copy.date(filters.to)}`);
    else if (filters.from) active.push(`${copy.from} ${copy.date(filters.from)}`);
    else if (filters.to) active.push(`${copy.to} ${copy.date(filters.to)}`);
    if (filters.min && filters.max) active.push(`${copy.spendScopes[filters.scope]} · ${filters.min} – ${filters.max} €`);
    else if (filters.min) active.push(`${copy.spendScopes[filters.scope]} · ${copy.min} ${filters.min}`);
    else if (filters.max) active.push(`${copy.spendScopes[filters.scope]} · ${copy.max} ${filters.max}`);
    filterLabel.textContent = active.length ? `${copy.filters} (${active.length})` : copy.filters;
    const message = invalid === 'date' ? copy.invalidDates : invalid === 'spend' ? copy.invalidSpend : '';
    activeFilters.hidden = !active.length;
    activeFilters.textContent = message || active.join(' · ');
    updateRanges(invalid);
    matches = invalid ? [] : selectAdNotices(notices, filters, lang);
    const index = selected ? selectedIndex() : -1;
    if (index >= 0) currentPage = Math.floor(index / pageSize);
    else selected = '';
    host.querySelector('[data-ads-count]').textContent = invalid ? '' : copy.resultCount(matches.length);
    host.querySelector('[data-ads-empty]').hidden = Boolean(invalid || matches.length);
    host.querySelector('[data-ads-clear]').hidden = !(filters.q || filters.publisher || filters.funder || active.length);
    paintPage();
  }

  function update(debounce = false) {
    const filters = readForm();
    if (fields.some(field => filters[field.name] !== lastFilters[field.name])) {
      currentPage = 0;
      draw();
    }
    clearTimeout(pendingURL);
    if (debounce) pendingURL = setTimeout(writeURL, 180);
    else writeURL();
  }

  function showNotice(id, step = false) {
    const open = narrow.matches && !drawer.open;
    if (open) {
      drawerOpener = id;
      writeURL();
    }
    selected = id;
    const page = Math.floor(selectedIndex() / pageSize);
    const movedPage = currentPage !== page;
    currentPage = page;
    writeURL(open);
    if (movedPage) paintPage({ revealRow: step });
    else paintReader({ revealRow: step });
  }

  function dismiss() {
    if (history.state?.adsDrawer) {
      history.back();
      return;
    }
    const focusId = selected;
    selected = '';
    writeURL();
    paintReader({ focusId });
  }

  filterToggle.addEventListener('click', () => {
    filterPanel.hidden = !filterPanel.hidden;
    filterToggle.setAttribute('aria-expanded', String(!filterPanel.hidden));
  });
  form.elements.namedItem('funder').setAttribute('aria-describedby', 'ads-funder-hint');
  form.addEventListener('input', event => {
    if (event.target.type === 'search' && !event.isComposing) update(true);
  });
  form.addEventListener('change', () => update());
  form.addEventListener('submit', event => { event.preventDefault(); update(); });
  drawer.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  drawer.addEventListener('click', event => { if (event.target === drawer) dismiss(); });
  host.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-ads-clear')) {
      for (const field of fields) if (field.name !== 'sort') field.value = defaultFilters[field.name] || '';
      fields[0].focus();
      update();
    } else if (button.dataset.adsNotice) {
      showNotice(button.dataset.adsNotice);
    } else if (button.dataset.adsStep) {
      const next = matches[selectedIndex() + Number(button.dataset.adsStep)];
      if (next) showNotice(next.notice.id, true);
    } else if (button.dataset.adsPage) {
      selected = '';
      currentPage += Number(button.dataset.adsPage);
      paintPage({ focusId: matches[currentPage * pageSize]?.notice.id });
      list.querySelector('button')?.scrollIntoView({ block: 'nearest' });
      writeURL();
    } else if (button.hasAttribute('data-ads-dismiss')) dismiss();
  });

  const lifetime = new AbortController();
  const search = location.search;
  const observer = new MutationObserver(() => {
    if (!host.isConnected) {
      lifetime.abort();
      observer.disconnect();
      clearTimeout(pendingURL);
    }
  });
  observer.observe(root, { childList: true });
  narrow.addEventListener('change', () => paintReader(), { signal: lifetime.signal });
  host.addEventListener('ads-location-change', event => {
    if (!isCurrent() || search !== location.search) return;
    const values = new URLSearchParams(location.hash.split('?')[1]);
    const filters = readFilters(values);
    if (fields.some(field => lastFilters[field.name] !== filters[field.name])) return;
    const focusId = drawer.open && !values.has('notice') ? drawerOpener || selected : '';
    currentPage = readPage(values);
    selected = values.get('notice') || '';
    root.dataset.route = location.hash;
    paintPage({ focusId });
    event.preventDefault();
  });
  draw();
}

export async function renderPoliticalAds(root, { lang, params, isCurrent, view, navigation = '' }) {
  if (!isCurrent()) return;
  const copy = copyFor(lang);
  root.innerHTML = `<div class="${view === 'simple' ? 'easy-page' : 'page'} ads-page">
    ${navigation}
    <header class="ads-header"><h1>${copy.title}</h1><p>${copy.intro}</p></header>
    <div data-ads-content></div>
  </div>`;
  const host = root.querySelector('[data-ads-content]');

  async function load() {
    if (!isCurrent()) return;
    host.setAttribute('aria-busy', 'true');
    host.innerHTML = `<p class="ads-empty" role="status">${copy.loading}</p>`;
    try {
      const snapshot = await fetchJSONWithTimeout('./data/political-ads.json', { cache: 'no-cache' });
      if (snapshot?.version !== 1 || !Array.isArray(snapshot.sources) || !Array.isArray(snapshot.notices)) {
        throw new Error('Unsupported political ads snapshot');
      }
      if (!isCurrent()) return;
      mountExplorer(host, snapshot, copy, { lang, params, root, isCurrent });
    } catch {
      if (!isCurrent()) return;
      host.innerHTML = `<div class="ads-empty"><p role="alert">${copy.error}</p><button type="button" class="ads-button" data-ads-retry>${copy.retry}</button></div>`;
      host.querySelector('[data-ads-retry]').addEventListener('click', load);
    }
    host.setAttribute('aria-busy', 'false');
  }

  await load();
}
