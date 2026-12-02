import { escapeHTML as e, fetchJSONWithTimeout, localized } from './app-utils.js';
import { election2027Nav } from './election-navigation.js';
import { mountElectionDistrictMap } from './election-district-map.js';
import { MODEL_PARTIES, MODEL_VERSION, electionBaseline, rebalanceShares, simulateElection } from './election-simulator.js';

const words = {
  polls: ['Puoluekannatus', 'Partistöd', 'Opinion polls'],
  simulator: ['Vaalisimulaattori', 'Valsimulator', 'Election simulator'],
  official: ['Vuoden 2023 tulokset', 'Valresultatet 2023', '2023 election results'],
  pollsLead: ['Seuraa puolueiden kannatusta Suomessa ja kokeile, millaisen eduskunnan kyselytulos tuottaisi.', 'Följ partiernas stöd i Finland och pröva vilken riksdag en mätning skulle ge.', 'Follow Finnish party support and explore what a poll could mean for the next Parliament.'],
  simulatorLead: ['Muuta puolueiden kannatusta ja katso, miten eduskunnan 200 paikkaa jakautuisivat vuoden 2027 vaalipiireissä.', 'Ändra partiernas stöd och se hur riksdagens 200 mandat skulle fördelas i 2027 års valkretsar.', 'Change party support and see how Parliament’s 200 seats would be allocated across the 2027 constituencies.'],
  loading: ['Ladataan vaalitietoja…', 'Laddar valuppgifter…', 'Loading election data…'],
  loadError: ['Vaalitietojen lataaminen epäonnistui.', 'Valuppgifterna kunde inte laddas.', 'Election data could not be loaded.'],
  retry: ['Yritä uudelleen', 'Försök igen', 'Try again'],
  headingTrend: ['Kannatuksen kehitys', 'Partistöd över tid', 'Party support over time'],
  party: ['Puolue', 'Parti', 'Party'],
  share: ['Kannatus', 'Stöd', 'Vote share'],
  poll: ['Valitse kysely', 'Välj mätning', 'Select a poll'],
  pollster: ['Tutkimuslaitos', 'Undersökningsföretag', 'Pollster'],
  publisher: ['Julkaisija', 'Utgivare', 'Publisher'],
  published: ['Julkaistu', 'Publicerad', 'Published'],
  fieldwork: ['Tiedonkeruu', 'Datainsamling', 'Fieldwork'],
  sample: ['Haastateltuja', 'Intervjuade', 'Respondents'],
  decided: ['Puoluekannan kertoneita', 'Uppgav parti', 'Named a party'],
  margin: ['Virhemarginaali enimmillään', 'Största angivna felmarginal', 'Maximum reported margin of error'],
  mode: ['Tiedonkeruutapa', 'Insamlingsmetod', 'Survey mode'],
  population: ['Kohderyhmä', 'Målgrupp', 'Survey population'],
  mainlandAdults: ['Manner-Suomen 18 vuotta täyttäneet asukkaat', 'Invånare som fyllt 18 år i Fastlandsfinland', 'Mainland Finland residents aged 18 or over'],
  unitPp: ['prosenttiyks.', 'procentenh.', 'pp'],
  viewData: ['Näytä kuvaajan taulukko', 'Visa diagrammets tabell', 'View chart data'],
  trendNote: ['Pisteet on sijoitettu tiedonkeruujaksojen keskikohtiin. Viivat yhdistävät saman julkaisijan kyselyt.', 'Punkterna ligger i mitten av perioderna för datainsamling. Linjerna förbinder mätningar från samma utgivare.', 'Dots mark the midpoint of each poll’s fieldwork. Lines connect polls from the same publisher.'],
  trendSelect: ['Valitse kysely kuvaajasta tai luettelosta.', 'Välj en mätning i diagrammet eller i listan.', 'Choose a poll from the chart or the list.'],
  methodology: ['Kyselyjen menetelmä', 'Mätningarnas metod', 'Polling methodology'],
  pollDetails: ['Kyselyn tulokset', 'Mätningens resultat', 'Poll results'],
  simulate: ['Simuloi tällä kyselyllä', 'Simulera med mätningen', 'Simulate this poll'],
  original: ['Alkuperäinen julkaisu', 'Originalpublikation', 'Original publication'],
  report: ['Tutkimusraportti', 'Undersökningsrapport', 'Survey report'],
  laterReport: ['Tulos myöhemmässä raportissa', 'Resultat i en senare rapport', 'Result in a later report'],
  publishedShares: ['Kannatusluvut esitetään sellaisina kuin ne on julkaistu.', 'Stödtalen visas som de publicerades.', 'Vote shares are shown as published.'],
  noPolls: ['Kyselyjä ei ole vielä julkaistu täällä.', 'Inga mätningar har ännu publicerats här.', 'No polls have been published here yet.'],
  pollUnavailable: ['Kyselyaineisto ei ole tällä hetkellä saatavilla.', 'Mätdata är för närvarande otillgängliga.', 'Polling data are currently unavailable.'],
  inputTitle: ['Muokkaa kannatusta', 'Ändra partistödet', 'Adjust vote shares'],
  baseline: ['Lähtötiedot', 'Utgångspunkt', 'Starting point'],
  baseline2023: ['Vuoden 2023 äänet', 'Rösterna 2023', '2023 vote shares'],
  savedPoll: ['Jaetun skenaarion kysely', 'Det delade scenariots mätning', 'Poll from the shared scenario'],
  missingPoll: ['Linkissä valittua kyselyä ei löytynyt.', 'Mätningen som länken anger kunde inte hittas.', 'The poll selected in the link could not be found.'],
  reset: ['Palauta lähtöluvut', 'Återställ utgångsvärden', 'Reset to starting shares'],
  total: ['Yhteensä', 'Totalt', 'Total'],
  inputNote: ['Kun muutat yhtä prosenttilukua, muut kannatusluvut skaalautuvat suhteessa aiempiin arvoihinsa.', 'När du ändrar ett procenttal skalas övriga andelar i förhållande till sina tidigare värden.', 'When you change one percentage, the remaining shares adjust proportionally.'],
  invalidShare: ['Anna luku väliltä 0–100, enintään kaksi desimaalia. Vähintään yhdellä nimetyllä puolueella on oltava kannatusta.', 'Ange ett tal mellan 0 och 100 med högst två decimaler. Minst ett namngivet parti måste ha stöd.', 'Enter a number from 0 to 100 with up to two decimal places. At least one named party must have support.'],
  resultHeading: ['Paikkajako', 'Mandatfördelning', 'Seat allocation'],
  workspace: ['Vaalisimulaattorin näkymät', 'Valsimulatorns vyer', 'Simulator views'],
  mapView: ['Kartta', 'Karta', 'Map'],
  resultsView: ['Paikat', 'Mandat', 'Seats'],
  adjustView: ['Muokkaa', 'Ändra', 'Adjust'],
  districtView: ['Vaalipiiri', 'Valkrets', 'District'],
  shareView: ['Jaa', 'Dela', 'Share'],
  resultType: ['Skenaario', 'Scenario', 'Scenario'],
  normalized: ['Kyselyn luvut on skaalattu yhteensä sataan prosenttiin.', 'Mätningens andelar har skalats till sammanlagt hundra procent.', 'The published poll shares are scaled to total 100%.'],
  seats: ['Paikat', 'Mandat', 'Seats'],
  comparison: ['Vertailukohde', 'Jämförelse', 'Compare with'],
  comparisonSeats: ['Vertailu', 'Jämförelse', 'Comparison'],
  comparison2023: ['Vuoden 2023 äänet vuoden 2027 paikkajaolla', 'Rösterna 2023 med mandatfördelningen 2027', '2023 votes with 2027 seat distribution'],
  seatDifference: ['Ero', 'Skillnad', 'Change'],
  aland: ['Ahvenanmaa', 'Åland', 'Åland'],
  alandNote: ['Ahvenanmaa valitsee yhden edustajan omassa vaalissaan.', 'Åland väljer en egen ledamot.', 'Åland elects one representative in its own constituency.'],
  districtHeading: ['Kuka saa vaalipiirin viimeisen paikan?', 'Vem får valkretsens sista mandat?', 'Who wins the final seat in each district?'],
  districtResults: ['Vaalipiirin paikat', 'Valkretsens mandat', 'Constituency seats'],
  districtShare: ['Mallinnettu kannatus', 'Modellerat väljarstöd', 'Modeled vote share'],
  districtSelect: ['Vaalipiiri', 'Valkrets', 'Constituency'],
  lastSeat: ['Viimeinen paikka', 'Sista mandatet', 'Last seat awarded'],
  nextSeat: ['Ensimmäinen ilman paikkaa', 'Första utan mandat', 'First seat missed'],
  quotient: ['Vertausluku', 'Jämförelsetal', 'D’Hondt quotient'],
  districtNote: ['Paikat täytetään vertauslukujen järjestyksessä. Seuraava vertausluku jää paikkarajan alle.', 'Mandaten tillsätts enligt jämförelsetalen. Det följande jämförelsetalet ligger under gränsen.', 'Seats are filled in order of quotient. The next quotient falls below the cutoff.'],
  cutoffTie: ['Vertausluvut ovat tasan. Skenaariossa järjestyksen ratkaisee puoluekoodi, vaaleissa arvonta.', 'Jämförelsetalen är lika. Scenariot använder partikoden för att avgöra ordningen. I valet avgörs den genom lottning.', 'The quotients are equal. The scenario uses party codes to break the tie. The official election uses a draw.'],
  officialCutoff: ['Vuoden 2023 aineisto sisältää valittujen ehdokkaiden vertausluvut.', 'Underlaget för 2023 innehåller jämförelsetalen för de invalda kandidaterna.', 'The 2023 dataset includes quotients for elected candidates.'],
  districtSeats: ['Paikkajako vaalipiirissä', 'Mandatfördelning i valkretsen', 'Seats in this constituency'],
  fitError: ['Näillä kannatusluvuilla paikkajakoa ei voitu laskea.', 'Mandatfördelningen kunde inte beräknas för dessa andelar.', 'The seat allocation could not be calculated from these shares.'],
  shareHeading: ['Jaa skenaario', 'Dela scenariot', 'Share the scenario'],
  copy: ['Kopioi linkki', 'Kopiera länken', 'Copy link'],
  copied: ['Linkki kopioitu.', 'Länken kopierades.', 'Link copied.'],
  copyManual: ['Linkki on valittu. Kopioi se selaimen toiminnolla.', 'Länken är markerad. Kopiera den med webbläsarens funktion.', 'The link is selected. Use your browser to copy it.'],
  badSaved: ['Jaettua skenaariota ei voitu avata. Näytetään lähtöluvut.', 'Det delade scenariot kunde inte öppnas. Utgångsvärdena visas.', 'The shared scenario could not be opened. Showing the starting shares.'],
  methodHeading: ['Miten simulaatio toimii?', 'Hur fungerar simuleringen?', 'How the scenario is calculated'],
  methodModel: ['Malli jakaa valtakunnallisen kannatuksen vaalipiireihin vuoden 2023 alueellisen kannatuksen ja äänimäärien pohjalta. Vaalipiirien kannatus on mallinnettu oletus.', 'Modellen fördelar det nationella stödet över valkretsarna utifrån det regionala stödet och antalet röster 2023. Stödet per valkrets är ett modellantagande.', 'The model distributes nationwide shares across constituencies using the 2023 geography of party support and turnout. Constituency shares are model estimates.'],
  methodSeats: ['Paikat jaetaan d’Hondtin menetelmällä Manner-Suomen vaalipiireissä. Ahvenanmaan yksi paikka käsitellään erikseen. Muut on usean ryhmän yhteinen kannatusluku, joten sille ei jaeta paikkoja.', 'Mandaten fördelas med d’Hondts metod i fastlandets valkretsar. Ålands enda mandat hanteras separat. Övriga är en sammanslagen kategori och tilldelas inga mandat.', 'Mainland seats are allocated by constituency using D’Hondt. Åland’s single seat is handled separately. Other combines several groups, so it is ineligible for seats.'],
  methodLimits: ['Paikkajako lasketaan puolueille. Malli olettaa, että nimetyt puolueet asettavat omat ehdokaslistansa kaikissa Manner-Suomen vaalipiireissä.', 'Mandatfördelningen räknas per parti. Modellen antar att de namngivna partierna ställer upp med egna listor i fastlandets alla valkretsar.', 'The model allocates seats to parties and assumes each named party runs its own list in every mainland constituency.'],
  rulesLink: ['Vaalipiirien paikat 2027', 'Mandat per valkrets 2027', '2027 seats by constituency'],
  modelVersion: ['Malliversio', 'Modellversion', 'Model version']
};

const translations = lang => (key) => words[key][{ fi: 0, sv: 1, en: 2 }[lang] ?? 0];
const localeFor = lang => ({ fi: 'fi-FI', sv: 'sv-FI', en: 'en-GB' })[lang] || 'fi-FI';
const byCode = Object.fromEntries(MODEL_PARTIES.map(party => [party.code, party]));
const abbreviations = { '01': 'SDP', '02': 'PS', '03': 'KOK', '04': 'KESK', '05': 'VIHR', '06': 'VAS', '07': 'RKP', '08': 'KD', '09': 'LIIKE' };
const swedishAbbreviations = { '02': 'SAF', '03': 'SAML', '04': 'CENT', '05': 'GRÖNA', '06': 'VF', '07': 'SFP', '09': 'NU' };
const namedParties = MODEL_PARTIES.filter(party => party.code !== 'other');
let pollsRequest;
let electionRequest;
function readPolls() {
  return pollsRequest ??= fetchJSONWithTimeout('./data/election-polls.json', { cache: 'no-cache' })
    .then(({ polls, methodologyUrl }) => {
      if (!Array.isArray(polls)) throw new TypeError('Invalid poll snapshot');
      return { polls: [...polls].sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt))), methodologyUrl };
    })
    .catch(error => {
      pollsRequest = null;
      throw error;
    });
}

function readElection() {
  return electionRequest ??= fetchJSONWithTimeout('./data/elections-2023.json').catch(error => {
    electionRequest = null;
    throw error;
  });
}

function formatting(lang) {
  const locale = localeFor(lang);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  return {
    number: value => Number.isFinite(value) ? number.format(value) : '—',
    percent: value => Number.isFinite(value) ? `${number.format(value)} %` : '—',
    signed: value => Number.isFinite(value) ? `${value > 0 ? '+' : ''}${number.format(value)}` : '—',
    date: value => value != null && Number.isFinite(new Date(value).getTime()) ? date.format(new Date(value)) : '—',
    editable: new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format
  };
}

function partyText(code, lang, short = false) {
  const name = localized(byCode[code]?.name, lang);
  if (!short) return name;
  return (lang === 'sv' ? swedishAbbreviations[code] : null) || abbreviations[code] || name;
}

function partyLabel(code, lang, short = false) {
  return `<span class="e27-party"><i aria-hidden="true" style="--e27-party:${e(byCode[code]?.color)}"></i>${e(partyText(code, lang, short))}</span>`;
}

function sourceLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return url.href;
  } catch { /* Missing or invalid source link. */ }
  return '';
}

function pollName(poll, fmt) {
  return `${poll.publisher} · ${fmt.date(poll.publishedAt)}`;
}

function midpoint(poll) {
  const start = Date.parse(poll.fieldworkStart);
  const end = Date.parse(poll.fieldworkEnd);
  return Number.isFinite(start) && Number.isFinite(end) ? (start + end) / 2 : Date.parse(poll.publishedAt);
}

function surveyMode(value, lang) {
  const types = {
    phone: ['Puhelinhaastattelut', 'Telefonintervjuer', 'Telephone interviews'],
    online: ['Verkkopaneeli', 'Webbpanel', 'Online panel'],
    mixed: ['Puhelinhaastattelut ja verkkopaneeli', 'Telefonintervjuer och webbpanel', 'Telephone interviews and online panel']
  };
  const key = value === 'Puhelinhaastattelut ja verkkopaneeli' ? 'mixed' : value;
  const label = types[key]?.[{ fi: 0, sv: 1, en: 2 }[lang] ?? 0];
  return label || localized(value, lang) || '—';
}

function pollRecord(poll, ui) {
  const { t, fmt, lang, href } = ui;
  const original = sourceLink(poll.sourceUrl);
  const report = sourceLink(poll.resultsUrl);
  const reportLabel = poll.resultsReportDate ? `${t('laterReport')} ${fmt.date(poll.resultsReportDate)}` : t('report');
  const data = [
    [t('pollster'), poll.pollster], [t('published'), fmt.date(poll.publishedAt)],
    [t('fieldwork'), `${fmt.date(poll.fieldworkStart)} – ${fmt.date(poll.fieldworkEnd)}`],
    [t('sample'), fmt.number(poll.sampleSize)], [t('decided'), fmt.number(poll.decidedSampleSize)],
    [t('margin'), Number.isFinite(poll.marginOfError) ? `±${fmt.number(poll.marginOfError)} ${t('unitPp')}` : '—'],
    [t('mode'), surveyMode(poll.mode, lang)]
  ];
  if (poll.population === 'mainland-finland-18-plus') data.push([t('population'), t('mainlandAdults')]);
  const parties = [...namedParties].sort((a, b) => (poll.shares[b.code] ?? -1) - (poll.shares[a.code] ?? -1));
  parties.push(byCode.other);
  return `<div class="e27-poll-source">
    <h3>${e(poll.publisher)}</h3>
    <dl class="e27-metadata">${data.map(([label, value]) => `<div><dt>${e(label)}</dt><dd>${e(value || '—')}</dd></div>`).join('')}</dl>
    <div class="e27-actions">
      <a class="e27-button e27-primary" href="${e(href('simulator', new URLSearchParams({ poll: poll.id })))}">${t('simulate')} <span aria-hidden="true">→</span></a>
      ${original ? `<a href="${e(original)}">${t('original')} <span aria-hidden="true">↗</span></a>` : ''}
      ${report ? `<a href="${e(report)}">${e(reportLabel)} <span aria-hidden="true">↗</span></a>` : ''}
    </div>
    <table class="e27-table e27-poll-table" aria-label="${t('pollDetails')}">
      <thead><tr><th scope="col">${t('party')}</th><th scope="col">${t('share')}</th></tr></thead>
      <tbody>${parties.map(({ code }) => `<tr><th scope="row">${partyLabel(code, lang)}</th><td>${fmt.percent(poll.shares[code])}</td></tr>`).join('')}</tbody>
    </table>
    <p class="e27-muted">${t('publishedShares')}</p>
  </div>`;
}

const trendPlotPadding = 9;

function drawTrend(canvas, points, selectedId, palette, settings) {
  const { width, height } = canvas;
  const context = canvas.getContext('2d');
  if (!context) return;
  const inset = trendPlotPadding;
  const x = time => inset + (time - settings.first) * (width - 2 * inset) / settings.span;
  const y = share => height - inset - share * (height - 2 * inset) / settings.maximum;
  context.clearRect(0, 0, width, height);
  context.lineWidth = 2;
  context.strokeStyle = settings.line;
  for (const tick of settings.ticks) {
    context.beginPath();
    context.moveTo(inset, y(tick));
    context.lineTo(width - inset, y(tick));
    context.stroke();
  }
  palette.forEach((publisher, index) => {
    const style = settings.colors[index % settings.colors.length];
    const series = points.filter(point => point.publisher === publisher).sort((a, b) => a.time - b.time);
    if (!series.length) return;
    context.lineWidth = 4;
    context.lineJoin = 'round';
    context.strokeStyle = style;
    context.fillStyle = style;
    context.setLineDash(index % 2 ? [8, 8] : []);
    context.beginPath();
    series.forEach((point, index) => index ? context.lineTo(x(point.time), y(point.value)) : context.moveTo(x(point.time), y(point.value)));
    context.stroke();
    context.setLineDash([]);
    for (const point of series) {
      const active = point.id === selectedId;
      const radius = active ? 8 : 5;
      const left = x(point.time);
      const top = y(point.value);
      context.beginPath();
      if (index % 2) context.rect(left - radius, top - radius, radius * 2, radius * 2);
      else context.arc(left, top, radius, 0, Math.PI * 2);
      context.fill();
    }
  });
}

function mountPolls(host, snapshot, ui) {
  const { polls } = snapshot;
  const { t, fmt, lang, params } = ui;
  const methodology = sourceLink(snapshot.methodologyUrl);
  if (!polls.length) {
    host.innerHTML = `<p class="e27-panel">${t('noPolls')}</p>`;
    return;
  }

  host.innerHTML = `<div class="e27-grid e27-polls-grid">
    <section class="e27-panel e27-trend" aria-labelledby="e27-trend-heading">
      <h2 id="e27-trend-heading">${t('headingTrend')}</h2>
      <label class="e27-select">${t('party')}<select data-e27-party>
        ${MODEL_PARTIES.map(({ code }) => `<option value="${code}">${e(partyText(code, lang))}</option>`).join('')}
      </select></label>
      <div data-e27-trend></div>
      <p class="e27-muted">${t('trendNote')} ${t('trendSelect')}</p>
      ${methodology ? `<p class="e27-muted"><a href="${e(methodology)}">${t('methodology')} <span aria-hidden="true">↗</span></a></p>` : ''}
      <details class="e27-details"><summary>${t('viewData')}</summary><div data-e27-trend-data></div></details>
    </section>
    <section class="e27-panel" aria-labelledby="e27-poll-heading">
      <h2 id="e27-poll-heading">${t('pollDetails')}</h2>
      <label class="e27-select">${t('poll')}<select data-e27-poll>
        ${polls.map(poll => `<option value="${e(poll.id)}">${e(pollName(poll, fmt))}</option>`).join('')}
      </select></label>
      <div data-e27-poll-record></div>
    </section>
  </div>`;
  const partySelect = host.querySelector('[data-e27-party]');
  const pollSelect = host.querySelector('[data-e27-poll]');
  const plot = host.querySelector('[data-e27-trend]');
  const data = host.querySelector('[data-e27-trend-data]');
  const publishers = [...new Set(polls.map(poll => poll.publisher))];
  const times = polls.map(midpoint).filter(Number.isFinite);
  const first = Math.min(...times);
  const last = Math.max(...times);
  const span = last - first || 1;
  const initial = polls.find(poll => poll.id === params.get('poll')) || polls[0];
  const leadingParty = [...namedParties].sort((a, b) => (initial.shares[b.code] ?? 0) - (initial.shares[a.code] ?? 0))[0];
  pollSelect.value = initial.id;
  partySelect.value = leadingParty.code;

  function paintTrend() {
    const style = getComputedStyle(host);
    const colors = [style.getPropertyValue('--blue').trim() || '#003b70', style.getPropertyValue('--ink').trim() || '#172032'];
    const line = style.getPropertyValue('--line').trim() || '#d9d5cc';
    const code = partySelect.value;
    const points = polls.map(poll => ({
      id: poll.id, publisher: poll.publisher, time: midpoint(poll), value: poll.shares[code]
    })).filter(point => Number.isFinite(point.time) && Number.isFinite(point.value));
    const maximum = Math.max(5, Math.ceil(Math.max(...points.map(point => point.value)) / 5) * 5);
    const ticks = [maximum, maximum / 2, 0];
    plot.innerHTML = `<div class="e27-chart" aria-hidden="true">
      <div class="e27-chart-ticks">${ticks.map(tick => `<span>${fmt.percent(tick)}</span>`).join('')}</div>
      <div><canvas width="720" height="270"></canvas>
      <div class="e27-chart-dates"><span>${fmt.date(first)}</span><span>${first === last ? '' : fmt.date(last)}</span></div></div>
      <div class="e27-chart-key">${publishers.map(publisher => `<span><i></i>${e(publisher)}</span>`).join('')}</div>
    </div>`;
    const canvas = plot.querySelector('canvas');
    drawTrend(canvas, points, pollSelect.value, publishers, { first, span, maximum, ticks, colors, line });
    canvas.addEventListener('click', event => {
      const bounds = canvas.getBoundingClientRect();
      const plotPosition = (event.clientX - bounds.left) * canvas.width / bounds.width - trendPlotPadding;
      const time = first + plotPosition * span / (canvas.width - 2 * trendPlotPadding);
      const nearest = [...points].sort((a, b) => Math.abs(a.time - time) - Math.abs(b.time - time))[0];
      if (nearest && nearest.id !== pollSelect.value) {
        pollSelect.value = nearest.id;
        paintPoll();
      }
    });
    data.innerHTML = `<div class="e27-scroll"><table class="e27-table e27-trend-table" aria-label="${e(partyText(code, lang))}">
      <thead><tr><th scope="col">${t('fieldwork')}</th><th scope="col">${t('publisher')}</th><th scope="col">${t('share')}</th></tr></thead>
      <tbody>${polls.map(poll => `<tr${poll.id === pollSelect.value ? ' class="e27-highlight"' : ''}>
        <th scope="row">${fmt.date(poll.fieldworkStart)} – ${fmt.date(poll.fieldworkEnd)}</th><td>${e(poll.publisher)}</td><td>${fmt.percent(poll.shares[code])}</td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  }

  function paintPoll() {
    const poll = polls.find(item => item.id === pollSelect.value);
    host.querySelector('[data-e27-poll-record]').innerHTML = pollRecord(poll, ui);
    paintTrend();
  }

  partySelect.addEventListener('change', paintTrend);
  pollSelect.addEventListener('change', paintPoll);
  paintPoll();
  const observer = new MutationObserver(records => {
    if (!host.isConnected) observer.disconnect();
    else if (records.some(record => record.type === 'attributes')) paintTrend();
  });
  observer.observe(ui.root, { childList: true });
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
}

function normalizePoll(shares) {
  const entries = MODEL_PARTIES.map(({ code }) => [code, shares[code] ?? 0]);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  return Object.fromEntries(entries.map(([code, value]) => [code, value * 100 / total]));
}

function parseSharedShares(params, key = 'shares') {
  if (params.get('model') !== MODEL_VERSION) return null;
  const entries = params.get(key)?.split(',') ?? [];
  if (entries.length !== MODEL_PARTIES.length) return null;
  const shares = entries.map(value => value.trim() ? Number(value) : NaN);
  if (shares.some(value => !Number.isFinite(value) || value < 0 || value > 100)) return null;
  if (Math.abs(shares.reduce((sum, value) => sum + value, 0) - 100) > 1e-6) return null;
  const result = Object.fromEntries(MODEL_PARTIES.map(({ code }, index) => [code, shares[index]]));
  return namedParties.some(({ code }) => result[code] > 0) ? result : null;
}

function districtName(district, lang) {
  return localized(district.name, lang).replace(/^VP\d+\s+/, '');
}

function officialComparison(election) {
  return {
    seats: Object.fromEntries(election.parties.map(party => [party.code, party.seats])),
    districts: election.districts.map(({ code }) => {
      const candidates = election.candidates.filter(candidate => candidate.districtCode === code);
      const last = [...candidates].sort((a, b) => a.comparison - b.comparison)[0];
      const parties = Object.fromEntries(namedParties.map(party =>
        [party.code, candidates.filter(candidate => candidate.partyCode === party.code).length]));
      return { code, parties, seats: candidates.length, last: last ? { code: byCode[last.partyCode] ? last.partyCode : 'other', quotient: last.comparison } : null };
    }),
    totalSeats: election.summary.seats
  };
}

function paintResult(result, comparison, shares, ui) {
  const { t, fmt, lang } = ui;
  const rows = [...namedParties].sort((a, b) => result.seats[b.code] - result.seats[a.code]);
  return `<div class="e27-seat-strip" aria-hidden="true">
    ${rows.filter(({ code }) => result.seats[code] > 0).map(({ code, color }) => `<span style="--e27-party:${e(color)};flex-grow:${result.seats[code]}"></span>`).join('')}
    <span class="e27-aland" style="flex-grow:${result.alandSeats}"></span>
  </div>
  <table class="e27-table e27-seat-table" aria-labelledby="e27-result-heading">
    <thead><tr><th scope="col">${t('party')}</th><th scope="col">${t('share')}</th><th scope="col">${t('seats')}</th><th scope="col">${t('comparisonSeats')}</th><th scope="col">${t('seatDifference')}</th></tr></thead>
    <tbody>${rows.map(({ code }) => {
    const reference = comparison.seats[code] ?? 0;
    return `<tr><th scope="row">${partyLabel(code, lang, true)}</th><td>${fmt.percent(shares[code])}</td><td><strong>${fmt.number(result.seats[code])}</strong></td><td>${fmt.number(reference)}</td><td>${fmt.signed(result.seats[code] - reference)}</td></tr>`;
  }).join('')}
      <tr><th scope="row">${e(partyText('other', lang))}</th><td>${fmt.percent(shares.other)}</td><td>0</td><td>0</td><td>0</td></tr>
      <tr><th scope="row">${t('aland')}</th><td>—</td><td><strong>${fmt.number(result.alandSeats)}</strong></td><td>1</td><td>0</td></tr>
    </tbody>
    <tfoot><tr><th scope="row">${t('total')}</th><td>100&nbsp;%</td><td><strong>${fmt.number(result.totalSeats)}</strong></td><td>${fmt.number(comparison.totalSeats)}</td><td>${fmt.signed(result.totalSeats - comparison.totalSeats)}</td></tr></tfoot>
  </table>`;
}

function cutoffCard(title, receipt, ui) {
  const { t, fmt, lang } = ui;
  return `<div class="e27-cutoff-item"><h3>${e(title)}</h3>
    ${receipt ? `${partyLabel(receipt.code, lang)}
      <p class="e27-quotient">${fmt.number(receipt.quotient)} <span>${t('quotient')}</span></p>
      ${Number.isFinite(receipt.divisor) ? `<p class="e27-muted">${fmt.number(receipt.votes)} ÷ ${fmt.number(receipt.divisor)}</p>` : ''}` : '<p>—</p>'}
  </div>`;
}

function paintDistrict(district, reference, referenceLabel, isOfficial, ui) {
  const { t, lang, fmt } = ui;
  const votes = Object.values(district.votes).reduce((sum, partyVotes) => sum + partyVotes, 0);
  const parties = [...namedParties].sort((a, b) => district.votes[b.code] - district.votes[a.code]);
  return `<table class="e27-table e27-seat-table" aria-label="${t('districtSeats')}">
      <thead><tr><th scope="col">${t('party')}</th><th scope="col">${t('districtShare')}</th><th scope="col">${t('seats')}</th><th scope="col">${t('seatDifference')}</th></tr></thead>
      <tbody>${parties.map(({ code }) => `<tr>
        <th scope="row">${partyLabel(code, lang, true)}</th><td>${fmt.percent(votes > 0 ? district.votes[code] / votes * 100 : 0)}</td>
        <td><strong>${fmt.number(district.parties[code])}</strong></td><td>${fmt.signed(district.parties[code] - reference.parties[code])}</td>
      </tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">${t('total')}</th><td>—</td><td><strong>${fmt.number(district.seats)}</strong></td><td>${fmt.signed(district.seats - reference.seats)}</td></tr></tfoot>
    </table>
  <details class="e27-details">
    <summary>${t('districtHeading')}</summary>
    <div class="e27-cutoff">
      ${cutoffCard(t('lastSeat'), district.last, ui)}
      ${cutoffCard(t('nextSeat'), district.next, ui)}
    </div>
    <p class="e27-muted">${t(district.cutoffTie ? 'cutoffTie' : 'districtNote')}</p>
    <h3 class="e27-cutoff-reference">${e(referenceLabel)}</h3>
    <div class="e27-cutoff">
      ${cutoffCard(t('lastSeat'), reference.last, ui)}
      ${isOfficial ? `<p class="e27-muted">${t('officialCutoff')}</p>` : cutoffCard(t('nextSeat'), reference.next, ui)}
    </div>
    ${reference.cutoffTie ? `<p class="e27-muted">${t('cutoffTie')}</p>` : ''}
  </details>`;
}

function serializedShares(shares) {
  return MODEL_PARTIES.map(({ code }) => shares[code]).join(',');
}

function scenarioLink(href, base, shares, district, compare, compareShares) {
  const query = new URLSearchParams({
    model: MODEL_VERSION,
    shares: serializedShares(shares),
    district,
    compare
  });
  if (base !== '2023') query.set('poll', base);
  if (compare !== '2023' && compareShares) query.set('compareShares', serializedShares(compareShares));
  return new URL(href('simulator', query), location.href).href;
}

function mountSimulator(host, election, polls, pollFailure, geometry, ui) {
  const { t, fmt, lang, params, href } = ui;
  const original = electionBaseline(election);
  const baseChoices = new Map(polls.map(poll => [poll.id, normalizePoll(poll.shares)]));
  baseChoices.set('2023', original);
  const requested = params.get('poll');
  const saved = parseSharedShares(params);
  const missingPoll = requested && !baseChoices.has(requested);
  if (saved && missingPoll) baseChoices.set(requested, saved);
  let base = baseChoices.has(requested) ? requested : '2023';
  let shares = saved || baseChoices.get(base);
  let result;
  let invalidSaved = params.has('shares') && !saved;
  try {
    result = simulateElection(election, shares);
  } catch (error) {
    if (!saved) throw error;
    if (missingPoll) base = '2023';
    shares = baseChoices.get(base);
    result = simulateElection(election, shares);
    invalidSaved = true;
  }
  const requestedDistrict = params.get('district');
  const hasRequestedDistrict = requestedDistrict === '050000' || result.districts.some(district => district.code === requestedDistrict);
  const initialDistrict = hasRequestedDistrict ? requestedDistrict : result.districts[0].code;
  const official = officialComparison(election);
  const knownReference = new Map([['2027', { label: t('comparison2023'), shares: original }]]);
  for (const poll of polls) {
    knownReference.set(poll.id, { label: pollName(poll, fmt), shares: baseChoices.get(poll.id) });
  }
  const requestedReference = params.get('compare');
  const savedReference = parseSharedShares(params, 'compareShares');
  if (requestedReference && !['2023', '2027'].includes(requestedReference) && savedReference) {
    const label = knownReference.get(requestedReference)?.label || t('savedPoll');
    knownReference.set(requestedReference, { label, shares: savedReference });
  }
  let compare = knownReference.has(requestedReference) ? requestedReference : '2023';
  let comparison = official;
  if (compare !== '2023') {
    try {
      comparison = simulateElection(election, knownReference.get(compare).shares);
    } catch {
      compare = '2023';
    }
  }

  host.innerHTML = `${pollFailure ? `<p class="e27-notice" role="status">${t('pollUnavailable')}</p>` : ''}
    ${missingPoll ? `<p class="e27-notice" role="status">${t('missingPoll')}</p>` : ''}
    ${invalidSaved ? `<p class="e27-notice" role="status">${t('badSaved')}</p>` : ''}
    <div class="e27-workspace" data-e27-workspace>
      <div class="e27-workspace-bar">
        <label class="e27-select">${t('baseline')}<select data-e27-baseline>
          <option value="2023">${t('baseline2023')}</option>
          ${polls.map(poll => `<option value="${e(poll.id)}">${e(pollName(poll, fmt))}</option>`).join('')}
          ${missingPoll && saved && !invalidSaved ? `<option value="${e(requested)}">${t('savedPoll')}</option>` : ''}
        </select></label>
        <label class="e27-select">${t('comparison')}<select data-e27-comparison>
          <option value="2023">${t('official')}</option>
          ${[...knownReference].map(([key, { label }]) => `<option value="${e(key)}">${e(label)}</option>`).join('')}
        </select></label>
      </div>
      <p data-e27-comparison-status class="e27-muted e27-status" role="status"></p>
      <div class="e27-workspace-views" role="group" aria-label="${t('workspace')}">
        <button type="button" data-e27-view="map" aria-controls="e27-workspace-map" aria-pressed="false" hidden>${t('mapView')}</button>
        <button type="button" data-e27-view="seats" aria-controls="e27-workspace-seats" aria-pressed="true">${t('resultsView')}</button>
        <button type="button" data-e27-view="district" aria-controls="e27-workspace-district" aria-pressed="false">${t('districtView')}</button>
        <button type="button" data-e27-view="adjust" aria-controls="e27-workspace-adjust" aria-pressed="false">${t('adjustView')}</button>
        <button type="button" data-e27-view="share" aria-controls="e27-workspace-share" aria-pressed="false">${t('shareView')}</button>
      </div>
      <div class="e27-workspace-map-tools" data-e27-map-tools hidden></div>
      <div class="e27-workspace-layout">
        <div id="e27-workspace-map" data-e27-map hidden></div>
        <div class="e27-workspace-side" data-e27-side>
          <section id="e27-workspace-seats" class="e27-panel e27-result" data-e27-result data-e27-pane="seats" aria-labelledby="e27-result-heading">
            <div class="e27-result-head"><h2 id="e27-result-heading">${t('resultHeading')}</h2><span class="e27-tag">${t('resultType')}</span></div>
            <div data-e27-seat-results></div>
          </section>
          <section id="e27-workspace-district" class="e27-panel e27-district" data-e27-pane="district" aria-labelledby="e27-district-heading" hidden>
            <h2 id="e27-district-heading">${t('districtResults')}</h2>
            <label class="e27-select">${t('districtSelect')}<select data-e27-district>
              ${result.districts.map(district => `<option value="${e(district.code)}">${e(districtName(district, lang))} (${fmt.number(district.seats)})</option>`).join('')}
              <option value="050000">${t('aland')} (1)</option>
            </select></label>
            <div data-e27-cutoff aria-live="polite"></div>
          </section>
          <section id="e27-workspace-adjust" class="e27-panel" data-e27-pane="adjust" aria-labelledby="e27-input-heading" hidden>
            <h2 id="e27-input-heading">${t('inputTitle')}</h2>
            <p data-e27-baseline-source class="e27-muted"></p>
            <p id="e27-input-note" class="e27-muted">${t('inputNote')}</p>
            <div class="e27-input-list">
              ${MODEL_PARTIES.map(({ code }) => `<label class="e27-input-row">
                ${partyLabel(code, lang)}
                <span class="e27-percent-input"><input type="text" inputmode="decimal" autocomplete="off" maxlength="24" data-e27-share="${code}" aria-describedby="e27-input-note"><span aria-hidden="true">%</span></span>
              </label>`).join('')}
            </div>
            <div class="e27-actions e27-input-actions">
              <button type="button" class="e27-button" data-e27-reset>${t('reset')}</button>
              <strong>${t('total')} <span data-e27-total></span></strong>
            </div>
            <p data-e27-input-status class="e27-muted e27-status" role="status"></p>
          </section>
          <section id="e27-workspace-share" class="e27-panel e27-share" data-e27-pane="share" aria-labelledby="e27-share-heading" hidden>
            <h2 id="e27-share-heading">${t('shareHeading')}</h2>
            <div class="e27-share-controls">
              <input data-e27-link type="text" readonly aria-label="${t('shareHeading')}">
              <button type="button" class="e27-button e27-primary" data-e27-copy>${t('copy')}</button>
            </div>
            <p data-e27-copy-status class="e27-muted e27-status" role="status"></p>
          </section>
        </div>
      </div>
    </div>
    <details class="e27-panel e27-details">
      <summary>${t('methodHeading')}</summary>
      <div class="e27-method-copy">
        <p>${t('methodModel')}</p>
        <p>${t('methodSeats')}</p>
        <p>${t('methodLimits')}</p>
        <p><a href="https://valtioneuvosto.fi/-/1410853/eduskuntavaalit-kustakin-vaalipiirista-valittavien-kansanedustajien-maarat-nyt-selvilla-">${t('rulesLink')} <span aria-hidden="true">↗</span></a> · ${t('modelVersion')} <code>${e(MODEL_VERSION)}</code></p>
      </div>
    </details>`;
  const baseline = host.querySelector('[data-e27-baseline]');
  const baselineSource = host.querySelector('[data-e27-baseline-source]');
  const inputs = [...host.querySelectorAll('[data-e27-share]')];
  const district = host.querySelector('[data-e27-district]');
  const comparisonSelect = host.querySelector('[data-e27-comparison]');
  const resultOutput = host.querySelector('[data-e27-seat-results]');
  const link = host.querySelector('[data-e27-link]');
  const inputStatus = host.querySelector('[data-e27-input-status]');
  const copyStatus = host.querySelector('[data-e27-copy-status]');
  const comparisonStatus = host.querySelector('[data-e27-comparison-status]');
  const workspace = host.querySelector('[data-e27-workspace]');
  const side = host.querySelector('[data-e27-side]');
  const mapSlot = host.querySelector('[data-e27-map]');
  const mapTools = host.querySelector('[data-e27-map-tools]');
  const viewButtons = [...host.querySelectorAll('[data-e27-view]')];
  const panes = [...host.querySelectorAll('[data-e27-pane]')];
  const narrow = matchMedia('(max-width: 860px)');
  const map = mountElectionDistrictMap(mapSlot, geometry, { lang, fmt, districtName, latestPoll: polls[0]?.id, onPreset: setBaseline, controlsHost: mapTools, onSelect: code => {
    district.value = code;
    showView('district');
    paintCutoff();
    paintShareLink();
    if (narrow.matches) {
      viewButtons.find(button => button.dataset.e27View === 'district').focus({ preventScroll: true });
      if (workspace.getBoundingClientRect().top < 0) workspace.scrollIntoView({ block: 'start' });
    }
  } });
  workspace.classList.toggle('e27-has-map', Boolean(map));
  let activeView = hasRequestedDistrict ? 'district' : narrow.matches && map ? 'map' : 'seats';

  function showView(requestedView) {
    const mapAvailable = narrow.matches && Boolean(map);
    activeView = requestedView === 'map' && !mapAvailable ? 'seats' : requestedView;
    workspace.dataset.e27WorkspaceView = activeView;
    mapSlot.hidden = !map || (mapAvailable && activeView !== 'map');
    mapTools.hidden = mapSlot.hidden;
    side.hidden = activeView === 'map';
    panes.forEach(pane => { pane.hidden = pane.dataset.e27Pane !== activeView; });
    viewButtons.forEach(button => {
      button.hidden = button.dataset.e27View === 'map' && !mapAvailable;
      button.setAttribute('aria-pressed', String(button.dataset.e27View === activeView));
    });
  }

  if (map) {
    const resize = () => showView(activeView);
    narrow.addEventListener('change', resize);
    const observer = new MutationObserver(() => {
      if (host.isConnected) return;
      narrow.removeEventListener('change', resize);
      observer.disconnect();
    });
    observer.observe(ui.root, { childList: true });
  }
  viewButtons.forEach(button => button.addEventListener('click', () => showView(button.dataset.e27View)));
  showView(activeView);
  baseline.value = base;
  comparisonSelect.value = compare;
  district.value = initialDistrict;

  function paintShareLink() {
    link.value = scenarioLink(href, base, shares, district.value, compare, knownReference.get(compare)?.shares);
    copyStatus.textContent = '';
  }

  function paintCutoff() {
    map?.update({ result, comparison, selected: district.value, base });
    const cutoff = host.querySelector('[data-e27-cutoff]');
    const wasOpen = cutoff.querySelector('details')?.open;
    if (district.value === '050000') {
      cutoff.innerHTML = `<p>${t('alandNote')}</p>`;
      return;
    }
    const selected = result.districts.find(entry => entry.code === district.value);
    const reference = comparison.districts.find(entry => entry.code === district.value);
    const referenceLabel = knownReference.get(compare)?.label || t('official');
    cutoff.innerHTML = paintDistrict(selected, reference, referenceLabel, compare === '2023', ui);
    if (wasOpen) cutoff.querySelector('details').open = true;
  }

  function paintComparison() {
    resultOutput.innerHTML = paintResult(result, comparison, shares, ui);
    paintCutoff();
    paintShareLink();
  }

  function paint() {
    const poll = polls.find(record => record.id === base);
    const original = sourceLink(poll?.sourceUrl);
    baselineSource.hidden = !poll;
    baselineSource.innerHTML = poll ? `${t('normalized')} ${original ? `<a href="${e(original)}">${t('original')} <span aria-hidden="true">↗</span></a>` : ''}` : '';
    inputs.forEach(input => { input.value = fmt.editable(shares[input.dataset.e27Share]); });
    host.querySelector('[data-e27-total]').textContent = fmt.percent(100);
    paintComparison();
  }

  function apply(nextShares) {
    const nextResult = simulateElection(election, nextShares);
    shares = nextShares;
    result = nextResult;
    inputStatus.textContent = '';
    paint();
  }

  function setBaseline(value) {
    const previous = base;
    base = value;
    baseline.value = base;
    try {
      apply(baseChoices.get(base));
    } catch {
      base = previous;
      baseline.value = base;
      inputStatus.textContent = t('fitError');
    }
  }
  baseline.addEventListener('change', () => setBaseline(baseline.value));
  comparisonSelect.addEventListener('change', () => {
    const next = comparisonSelect.value;
    comparisonStatus.textContent = '';
    try {
      comparison = next === '2023' ? official : simulateElection(election, knownReference.get(next).shares);
      compare = next;
      paintComparison();
    } catch {
      comparisonSelect.value = compare;
      comparisonStatus.textContent = t('fitError');
    }
  });
  host.querySelector('[data-e27-reset]').addEventListener('click', () => apply(baseChoices.get(base)));
  inputs.forEach(input => {
    const update = () => {
      const value = input.value.trim().replace(',', '.');
      const code = input.dataset.e27Share;
      if (input.value === fmt.editable(shares[code])) return;
      let updated;
      try {
        if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) throw new RangeError();
        updated = rebalanceShares(shares, code, Number(value));
      } catch {
        input.value = fmt.editable(shares[code]);
        inputStatus.textContent = t('invalidShare');
        return;
      }
      try {
        apply(updated);
      } catch {
        input.value = fmt.editable(shares[code]);
        inputStatus.textContent = t('fitError');
      }
    };
    input.addEventListener('change', update);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        update();
      }
    });
  });
  district.addEventListener('change', () => {
    paintCutoff();
    paintShareLink();
  });
  host.querySelector('[data-e27-copy]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      copyStatus.textContent = t('copied');
    } catch {
      if (!ui.isCurrent()) return;
      link.focus();
      link.select();
      copyStatus.textContent = t('copyManual');
    }
  });
  paint();
}

export async function renderElection2027(root, { lang, page, params, href, isCurrent, view }) {
  if (!isCurrent()) return;
  const t = translations(lang);
  const ui = { t, fmt: formatting(lang), lang, params, href, isCurrent, root };
  root.innerHTML = `<div class="${view === 'simple' ? 'easy-page' : 'page'} e27-page${page === 'simulator' ? ' e27-map-page' : ''}">
    ${election2027Nav(lang, page)}
    <header class="e27-header"><h1>${t(page)}</h1><p>${t(page === 'polls' ? 'pollsLead' : 'simulatorLead')}</p></header>
    <div data-e27-content aria-busy="true"><p role="status">${t('loading')}</p></div>
  </div>`;
  const host = root.querySelector('[data-e27-content]');

  async function load() {
    if (!isCurrent()) return;
    host.setAttribute('aria-busy', 'true');
    host.innerHTML = `<p role="status">${t('loading')}</p>`;
    try {
      if (page === 'polls') {
        const snapshot = await readPolls();
        if (!isCurrent()) return;
        mountPolls(host, snapshot, ui);
      } else {
        const [election, pollSnapshot, geometry] = await Promise.all([
          readElection(),
          readPolls().then(snapshot => ({ polls: snapshot.polls, failed: false }), () => ({ polls: [], failed: true })),
          fetchJSONWithTimeout('./data/election-district-map.json', { cache: 'no-cache', timeout: 3500 }).catch(() => null)
        ]);
        if (!isCurrent()) return;
        mountSimulator(host, election, pollSnapshot.polls, pollSnapshot.failed, geometry, ui);
      }
    } catch {
      if (!isCurrent()) return;
      host.innerHTML = `<div class="e27-panel"><p role="alert">${t('loadError')}</p>
        <button type="button" class="e27-button" data-e27-retry>${t('retry')}</button></div>`;
      host.querySelector('[data-e27-retry]').addEventListener('click', load);
    }
    host.setAttribute('aria-busy', 'false');
  }

  await load();
}
