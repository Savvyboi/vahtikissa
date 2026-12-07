import { escapeHTML as e, fetchJSONWithTimeout, localized } from './app-utils.js';
import { election2027Nav, rememberElectionScenario } from './election-navigation.js';
import { mountElectionDistrictMap } from './election-district-map.js?v=2';
import { MODEL_PARTIES, MODEL_VERSION, electionBaseline, modeledPartyCode, rebalanceShares, simulateElection } from './election-simulator.js?v=2';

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
  allParties: ['Kaikki puolueet', 'Alla partier', 'All parties'],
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
  simulate: ['Simuloi tällä gallupilla', 'Simulera med mätningen', 'Simulate this poll'],
  original: ['Alkuperäinen julkaisu', 'Originalpublikation', 'Original publication'],
  report: ['Tutkimusraportti', 'Undersökningsrapport', 'Survey report'],
  laterReport: ['Tulos myöhemmässä raportissa', 'Resultat i en senare rapport', 'Result in a later report'],
  publishedShares: ['Kannatusluvut esitetään sellaisina kuin ne on julkaistu.', 'Stödtalen visas som de publicerades.', 'Vote shares are shown as published.'],
  noPolls: ['Kyselyjä ei ole vielä julkaistu täällä.', 'Inga mätningar har ännu publicerats här.', 'No polls have been published here yet.'],
  pollUnavailable: ['Kyselyaineisto ei ole tällä hetkellä saatavilla.', 'Mätdata är för närvarande otillgängliga.', 'Polling data are currently unavailable.'],
  inputTitle: ['Muokkaa kannatusta', 'Ändra partistödet', 'Adjust vote shares'],
  nationwide: ['Koko Manner-Suomi', 'Hela Fastlandsfinland', 'All mainland Finland'],
  scope: ['Kannatuksen alue', 'Område för väljarstöd', 'Area to edit'],
  resetDistrict: ['Palauta vaalipiirin luvut', 'Återställ valkretsens siffror', 'Reset constituency shares'],
  districtInputNote: ['Muutos koskee tätä vaalipiiriä ja vaikuttaa eduskunnan paikkajakoon.', 'Ändringen gäller den här valkretsen och påverkar riksdagens mandatfördelning.', 'Changes in this constituency affect the national seat totals.'],
  nationwideInputNote: ['Nämä ovat valtakunnalliset lähtöluvut. Vaalipiirimuutokset jäävät voimaan.', 'Det här är de nationella utgångsvärdena. Ändringar i valkretsarna gäller fortfarande.', 'These are the national starting shares. Constituency edits still apply.'],
  modelOverrides: ['Vaalipiirissä muokatut luvut korvaavat sen mallinnetun kannatuksen. Vaalipiirin äänimäärä pysyy samana.', 'Valkretsens redigerade andelar ersätter det modellerade stödet där. Antalet röster i valkretsen förblir detsamma.', 'Edited constituency shares replace that district’s modeled support. Its total votes stay fixed.'],
  baseline: ['Lähtötiedot', 'Utgångspunkt', 'Starting point'],
  baseline2023: ['Vuoden 2023 äänet', 'Rösterna 2023', '2023 vote shares'],
  savedPoll: ['Jaetun skenaarion kysely', 'Det delade scenariots mätning', 'Poll from the shared scenario'],
  missingPoll: ['Linkissä valittua kyselyä ei löytynyt.', 'Mätningen som länken anger kunde inte hittas.', 'The poll selected in the link could not be found.'],
  reset: ['Palauta lähtöluvut', 'Återställ utgångsvärden', 'Reset to starting shares'],
  resetShort: ['Palauta', 'Återställ', 'Reset'],
  total: ['Yhteensä', 'Totalt', 'Total'],
  inputNote: ['Muut osuudet muuttuvat samassa suhteessa.', 'Övriga andelar justeras proportionellt.', 'The other shares adjust proportionally.'],
  invalidShare: ['Anna luku väliltä 0–100, enintään kaksi desimaalia.', 'Ange ett tal mellan 0 och 100 med högst två decimaler.', 'Enter a number from 0 to 100 with up to two decimal places.'],
  resultHeading: ['Paikkajako', 'Mandatfördelning', 'Seat allocation'],
  parliament: ['Eduskunta', 'Riksdagen', 'Parliament'],
  details: ['Näytä paikkavertailu', 'Visa mandatjämförelsen', 'Show seat comparison'],
  partyChairs: ['Puolueiden puheenjohtajat', 'Partiledare', 'Party chairs'],
  portraits: ['Kuvat: Eduskunta', 'Bilder: Riksdagen', 'Portraits: Finnish Parliament'],
  mapUnavailable: ['Kartta ei ole tällä hetkellä saatavilla.', 'Kartan är för närvarande otillgänglig.', 'The map is currently unavailable.'],
  normalized: ['Kyselyn luvut on skaalattu yhteensä sataan prosenttiin.', 'Mätningens andelar har skalats till sammanlagt hundra procent.', 'The published poll shares are scaled to total 100%.'],
  seats: ['Paikat', 'Mandat', 'Seats'],
  seatTotal: ['paikkaa', 'mandat', 'seats'],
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
  badSaved: ['Kaikkia jaetun skenaarion lukuja ei voitu avata.', 'Alla värden i det delade scenariot kunde inte öppnas.', 'Some values from the shared scenario could not be opened.'],
  methodHeading: ['Miten simulaatio toimii?', 'Hur fungerar simuleringen?', 'How the scenario is calculated'],
  methodModel: ['Malli jakaa valtakunnallisen kannatuksen vaalipiireihin vuoden 2023 alueellisen kannatuksen ja äänimäärien pohjalta. Vaalipiirien kannatus on mallinnettu oletus.', 'Modellen fördelar det nationella stödet över valkretsarna utifrån det regionala stödet och antalet röster 2023. Stödet per valkrets är ett modellantagande.', 'The model distributes nationwide shares across constituencies using the 2023 geography of party support and turnout. Constituency shares are model estimates.'],
  methodSeats: ['Paikat jaetaan d’Hondtin menetelmällä Manner-Suomen vaalipiireissä. Ahvenanmaan yksi paikka käsitellään erikseen.', 'Mandaten fördelas med d’Hondts metod i fastlandets valkretsar. Ålands enda mandat hanteras separat.', 'Mainland seats are allocated by constituency using D’Hondt. Åland’s single seat is handled separately.'],
  methodOther: ['Muut-ryhmän kannatus jaetaan vaalipiirissä pienempien listojen kesken niiden vuoden 2023 ääniosuuksien suhteessa. Niiden saamat paikat lasketaan yhteen. Jos vaalipiirissä ei ollut näiden listojen ääniä vuonna 2023, malli käsittelee Muut-ryhmää yhtenä listana.', 'Stödet för Övriga fördelas inom varje valkrets mellan de mindre listorna i proportion till deras röstandelar 2023. Deras mandat räknas ihop. I en valkrets där sådana listor saknade röster 2023 behandlar modellen Övriga som en lista.', 'Within each constituency, Other’s support is split among smaller lists in proportion to their 2023 votes. The seats they win are shown together. Where those lists had no votes in 2023, the model treats Other as one list.'],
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
// Names verified against the Presidency and KD sources linked in the scoreboard.
const partyChairs = {
  '01': [1147, 'Antti Lindtman'], '02': [1392, 'Riikka Purra'], '03': [947, 'Petteri Orpo'],
  '04': [772, 'Antti Kaikkonen'], '05': [1411, 'Sofia Virta'], '06': [1485, 'Minja Koskela'],
  '07': [1306, 'Anders Adlercreutz'], '08': [778, 'Sari Essayah'], '09': [1328, 'Harry Harkimo']
};
const parliamentOrder = ['06', '05', '01', '04', '07', '08', '03', '09', '02', 'other', 'aland'];
const parliamentPositions = [24, 29, 33, 36, 38, 40].flatMap((seats, row) =>
  Array.from({ length: seats }, (_, index) => {
    const angle = Math.PI * index / (seats - 1);
    const radius = 57 + row * 17;
    return { angle, x: (150 - Math.cos(angle) * radius).toFixed(2), y: (147 - Math.sin(angle) * radius).toFixed(2) };
  })
).sort((a, b) => a.angle - b.angle);
let pollsRequest;
let electionRequest;
let mapRequest;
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

function readMap() {
  return mapRequest ??= fetchJSONWithTimeout('./data/election-district-map.json', { cache: 'no-cache', timeout: 3500 })
    .catch(() => { mapRequest = null; return null; });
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
      <a class="e27-button e27-primary" href="${e(href('simulator', new URLSearchParams({ poll: poll.id, view: 'map' })))}">${t('simulate')} <span aria-hidden="true">→</span></a>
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

function drawTrend(canvas, series, selectedPoll, settings) {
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
  const selectedX = x(midpoint(selectedPoll));
  context.beginPath();
  context.moveTo(selectedX, inset);
  context.lineTo(selectedX, height - inset);
  context.stroke();
  for (const { color, points, publisherIndex } of series) {
    context.lineWidth = series.length > 1 ? 3 : 4;
    context.lineJoin = 'round';
    context.strokeStyle = color;
    context.fillStyle = color;
    context.setLineDash(publisherIndex ? [8, 8] : []);
    context.beginPath();
    points.forEach((point, index) => index ? context.lineTo(x(point.time), y(point.value)) : context.moveTo(x(point.time), y(point.value)));
    context.stroke();
    context.setLineDash([]);
    for (const point of points) {
      const active = point.id === selectedPoll.id;
      const radius = active ? 6.5 : 3.5;
      const left = x(point.time);
      const top = y(point.value);
      context.beginPath();
      if (publisherIndex) context.rect(left - radius, top - radius, radius * 2, radius * 2);
      else context.arc(left, top, radius, 0, Math.PI * 2);
      context.fill();
    }
  }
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
        <option value="all">${t('allParties')}</option>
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
  const chronological = [...polls].sort((a, b) => midpoint(a) - midpoint(b));
  const byPublisher = new Map([...new Set(polls.map(poll => poll.publisher))].map(publisher =>
    [publisher, chronological.filter(poll => poll.publisher === publisher)]));
  const times = polls.map(midpoint).filter(Number.isFinite);
  const first = Math.min(...times);
  const last = Math.max(...times);
  const span = last - first || 1;
  const initial = polls.find(poll => poll.id === params.get('poll')) || polls[0];
  pollSelect.value = initial.id;

  function paintTrend() {
    const style = getComputedStyle(host);
    const line = style.getPropertyValue('--line').trim() || '#d9d5cc';
    const code = partySelect.value;
    const dark = style.colorScheme === 'dark';
    const parties = (code === 'all' ? MODEL_PARTIES : [byCode[code]]).map(party => ({
      ...party, color: dark ? `color-mix(in srgb, ${party.color} 70%, white)` : party.color
    }));
    const selected = polls.find(poll => poll.id === pollSelect.value);
    const series = parties.flatMap(({ code, color }) => [...byPublisher.values()].map((records, publisherIndex) => ({
      color, publisherIndex, points: records.map(poll => ({ id: poll.id, time: midpoint(poll), value: poll.shares[code] }))
        .filter(point => Number.isFinite(point.time) && Number.isFinite(point.value))
    })));
    const maximum = Math.max(5, Math.ceil(Math.max(...series.flatMap(({ points }) => points.map(point => point.value))) / 5) * 5);
    const ticks = [maximum, maximum / 2, 0];
    plot.innerHTML = `<div class="e27-chart" aria-hidden="true">
      <div class="e27-chart-ticks">${ticks.map(tick => `<span>${fmt.percent(tick)}</span>`).join('')}</div>
      <div><canvas width="720" height="270"></canvas>
      <div class="e27-chart-dates"><span>${fmt.date(first)}</span><span>${first === last ? '' : fmt.date(last)}</span></div></div>
    </div>
    <ul class="e27-chart-key" role="list">
      ${parties.map(({ code, color }) => `<li data-e27-trend-party="${code}" style="--e27-party:${e(color)}"><i aria-hidden="true"></i>${e(partyText(code, lang, true))} <strong>${fmt.percent(selected.shares[code])}</strong></li>`).join('')}
    </ul>`;
    const canvas = plot.querySelector('canvas');
    drawTrend(canvas, series, selected, { first, span, maximum, ticks, line });
    canvas.addEventListener('click', event => {
      const bounds = canvas.getBoundingClientRect();
      const plotPosition = (event.clientX - bounds.left) * canvas.width / bounds.width - trendPlotPadding;
      const time = first + plotPosition * span / (canvas.width - 2 * trendPlotPadding);
      const nearest = chronological.reduce((best, poll) => Math.abs(midpoint(poll) - time) < Math.abs(midpoint(best) - time) ? poll : best);
      if (nearest && nearest.id !== pollSelect.value) {
        pollSelect.value = nearest.id;
        paintPoll();
      }
    });
    data.innerHTML = `<div class="e27-scroll" role="region" aria-label="${t('viewData')}" tabindex="0"><table class="e27-table e27-trend-table" aria-label="${t('headingTrend')}">
      <thead><tr><th scope="col">${t('fieldwork')}</th><th scope="col">${t('publisher')}</th>${parties.map(({ code }) => `<th scope="col">${e(partyText(code, lang, true))}</th>`).join('')}</tr></thead>
      <tbody>${polls.map(poll => `<tr${poll.id === pollSelect.value ? ' class="e27-highlight"' : ''}>
        <th scope="row">${fmt.date(poll.fieldworkStart)} – ${fmt.date(poll.fieldworkEnd)}</th><td>${e(poll.publisher)}</td>${parties.map(({ code }) => `<td>${fmt.percent(poll.shares[code])}</td>`).join('')}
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

function parseShareList(value) {
  const entries = value?.split(',') ?? [];
  if (entries.length !== MODEL_PARTIES.length) return null;
  const shares = entries.map(value => value.trim() ? Number(value) : NaN);
  if (shares.some(value => !Number.isFinite(value) || value < 0 || value > 100)) return null;
  if (Math.abs(shares.reduce((sum, value) => sum + value, 0) - 100) > 1e-6) return null;
  return Object.fromEntries(MODEL_PARTIES.map(({ code }, index) => [code, shares[index]]));
}

function supportsScenarioModel(params) {
  const version = params.get('model');
  return version === MODEL_VERSION || version === 'fi-parliament-1';
}

function parseSharedShares(params, key = 'shares') {
  return supportsScenarioModel(params) ? parseShareList(params.get(key)) : null;
}

function parseDistrictShares(params) {
  if (!params.has('districtShares')) return {};
  if (!supportsScenarioModel(params)) return null;
  const districts = {};
  for (const entry of params.get('districtShares').split(';')) {
    const [code, values, extra] = entry.split(':');
    const shares = parseShareList(values);
    if (extra !== undefined || !/^(?:0[1-46-9]|1[0-3])0000$/.test(code) || Object.hasOwn(districts, code) || !shares) return null;
    districts[code] = shares;
  }
  return districts;
}

function districtName(district, lang) {
  return localized(district.name, lang).replace(/^VP\d+\s+/, '');
}

function officialComparison(election) {
  const districts = election.districts.map(({ code }) => {
    const candidates = election.candidates.filter(candidate => candidate.districtCode === code);
    const last = [...candidates].sort((a, b) => a.comparison - b.comparison)[0];
    const parties = Object.fromEntries(MODEL_PARTIES.map(party => [party.code, 0]));
    for (const candidate of candidates) parties[modeledPartyCode(candidate.partyCode)] += 1;
    return { code, parties, seats: candidates.length, last: last ? { code: modeledPartyCode(last.partyCode), quotient: last.comparison } : null };
  });
  const mainland = districts.filter(district => district.code !== '050000');
  return {
    seats: Object.fromEntries(MODEL_PARTIES.map(({ code }) => [code, mainland.reduce((sum, district) => sum + district.parties[code], 0)])),
    districts,
    totalSeats: election.summary.seats
  };
}

function paintParliament(result, shares, ui) {
  const { t, fmt, lang } = ui;
  const colors = parliamentOrder.flatMap(code => Array(code === 'aland' ? result.alandSeats : result.seats[code]).fill(byCode[code]?.color || '#517285'));
  const rows = [...namedParties].sort((a, b) => result.seats[b.code] - result.seats[a.code] || shares[b.code] - shares[a.code]);
  return `<svg class="e27-chamber" viewBox="0 0 300 154" aria-hidden="true">
    ${parliamentPositions.map(({ x, y }, i) => `<circle cx="${x}" cy="${y}" r="3.9" fill="${e(colors[i])}"/>`).join('')}
  </svg>
  <div class="e27-score-head"><span>${t('party')}</span><span>${t('share')}</span><span>${t('seats')}</span></div>
  <ul class="e27-score" role="list">
  ${rows.map(({ code, color }) => {
    const [id, chair] = partyChairs[code];
    return `<li data-e27-score="${code}" style="--e27-party:${e(color)}">
      <span class="e27-score-party"><img src="assets/members/${id}.webp" width="32" height="32" alt="" decoding="async">
        <span><strong>${e(partyText(code, lang, true))}</strong><small>${e(chair)}</small></span></span>
      <span>${fmt.percent(shares[code])}</span><strong>${fmt.number(result.seats[code])}</strong>
    </li>`;
  }).join('')}
    <li><span>${t('aland')}</span><span>—</span><strong>${fmt.number(result.alandSeats)}</strong></li>
    <li data-e27-score="other">${partyLabel('other', lang)}<span>${fmt.percent(shares.other)}</span><strong>${fmt.number(result.seats.other)}</strong></li>
  </ul>`;
}

function paintResult(result, comparison, shares, ui) {
  const { t, fmt, lang } = ui;
  const rows = [...MODEL_PARTIES].sort((a, b) => result.seats[b.code] - result.seats[a.code]);
  return `<table class="e27-table e27-seat-table" aria-label="${t('resultHeading')}">
    <thead><tr><th scope="col">${t('party')}</th><th scope="col">${t('share')}</th><th scope="col">${t('seats')}</th><th scope="col">${t('comparisonSeats')}</th><th scope="col">${t('seatDifference')}</th></tr></thead>
    <tbody>${rows.map(({ code }) => {
    const reference = comparison.seats[code] ?? 0;
    return `<tr><th scope="row">${partyLabel(code, lang, true)}</th><td>${fmt.percent(shares[code])}</td><td><strong>${fmt.number(result.seats[code])}</strong></td><td>${fmt.number(reference)}</td><td>${fmt.signed(result.seats[code] - reference)}</td></tr>`;
  }).join('')}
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
  const parties = [...MODEL_PARTIES].sort((a, b) => district.votes[b.code] - district.votes[a.code]);
  return `<table class="e27-table e27-seat-table" aria-label="${t('districtSeats')}">
      <thead><tr><th scope="col">${t('party')}</th><th scope="col">${t('districtShare')}</th><th scope="col">${t('seats')}</th><th scope="col">${t('seatDifference')}</th></tr></thead>
      <tbody>${parties.map(({ code }) => `<tr>
        <th scope="row">${partyLabel(code, lang, true)}</th><td>${fmt.percent(district.shares[code])}</td>
        <td><strong>${fmt.number(district.parties[code])}</strong></td><td>${fmt.signed(district.parties[code] - (reference.parties[code] ?? 0))}</td>
      </tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">${t('total')}</th><td>${fmt.percent(100)}</td><td><strong>${fmt.number(district.seats)}</strong></td><td>${fmt.signed(district.seats - reference.seats)}</td></tr></tfoot>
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

function scenarioLink(href, { base, shares, district, districtShares, edit, compare, compareShares, view }) {
  const query = new URLSearchParams({
    model: MODEL_VERSION,
    shares: serializedShares(shares),
    district,
    compare,
    view
  });
  if (base !== '2023') query.set('poll', base);
  if (edit) query.set('edit', edit);
  if (Object.keys(districtShares).length) {
    query.set('districtShares', Object.entries(districtShares).map(([code, localShares]) => `${code}:${serializedShares(localShares)}`).join(';'));
  }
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
  const savedDistricts = parseDistrictShares(params);
  const missingPoll = requested && !baseChoices.has(requested);
  if (saved && missingPoll) baseChoices.set(requested, saved);
  let base = baseChoices.has(requested) ? requested : '2023';
  let shares = saved || baseChoices.get(base);
  let districtShares = savedDistricts ?? {};
  let result;
  let invalidSaved = (params.has('shares') && !saved) || !savedDistricts;
  try {
    result = simulateElection(election, shares, { districtShares });
  } catch (error) {
    if (!saved && !Object.keys(districtShares).length) throw error;
    if (missingPoll) base = '2023';
    shares = baseChoices.get(base);
    districtShares = {};
    result = simulateElection(election, shares);
    invalidSaved = true;
  }
  const requestedDistrict = params.get('district');
  const hasRequestedDistrict = requestedDistrict === '050000' || result.districts.some(district => district.code === requestedDistrict);
  const initialDistrict = hasRequestedDistrict ? requestedDistrict : result.districts[0].code;
  const requestedEdit = params.get('edit');
  let edit = requestedEdit === '050000' || result.districts.some(district => district.code === requestedEdit) ? requestedEdit : '';
  const districtView = params.get('view') === 'district' || (!params.has('view') && hasRequestedDistrict);
  const activeView = districtView ? 'district' : 'map';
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
    <div class="e27-board" data-e27-map-pane data-e27-inspector="${edit ? 'input' : 'results'}"${districtView ? ' hidden' : ''}>
      <div class="e27-board-map">
        <div class="e27-map-tools">
          <button type="button" class="e27-button" data-e27-reset aria-label="${t('reset')}" title="${t('reset')}"><span>${t('reset')}</span><span>${t('resetShort')}</span></button>
        </div>
        <div data-e27-map></div>
      </div>
      <div class="e27-map-inspector" role="group" aria-label="${t('resultHeading')}">
        <button type="button" class="e27-button" data-e27-map-panel="input" aria-controls="e27-map-input" aria-pressed="${Boolean(edit)}">${t('inputTitle')}</button>
        <button type="button" class="e27-button" data-e27-map-panel="results" aria-controls="e27-map-result" aria-pressed="${!edit}">${t('parliament')}</button>
      </div>
      <section class="e27-panel e27-board-input" id="e27-map-input" aria-labelledby="e27-input-heading">
        <h2 id="e27-input-heading" tabindex="-1">${t('inputTitle')}</h2>
        <label class="e27-select">${t('scope')}<select data-e27-edit-scope>
          <option value="">${t('nationwide')}</option>
          ${result.districts.map(district => `<option value="${e(district.code)}">${e(districtName(district, lang))}</option>`).join('')}
          <option value="050000">${t('aland')}</option>
        </select></label>
        <label class="e27-select" data-e27-baseline-control>${t('baseline')}<select data-e27-baseline>
          <option value="2023">${t('baseline2023')}</option>
          ${polls.map(poll => `<option value="${e(poll.id)}">${e(pollName(poll, fmt))}</option>`).join('')}
          ${missingPoll && saved && !invalidSaved ? `<option value="${e(requested)}">${t('savedPoll')}</option>` : ''}
        </select></label>
        <p data-e27-baseline-source class="e27-muted" hidden></p>
        <p id="e27-input-note" class="e27-muted">${t('inputNote')}</p>
        <p data-e27-edit-aland class="e27-muted" hidden>${t('alandNote')}</p>
        <p data-e27-input-status class="e27-muted e27-status" role="status"></p>
        <div class="e27-input-list" data-e27-input-list>
          ${MODEL_PARTIES.map(({ code, color }) => `<div class="e27-input-row" style="--e27-party:${e(color)}">
            <label id="e27-share-label-${code}" for="e27-share-${code}">${partyLabel(code, lang)}</label>
            <span class="e27-percent-input"><input id="e27-share-${code}" type="text" inputmode="decimal" autocomplete="off" maxlength="6" data-e27-share="${code}" aria-describedby="e27-input-note"><span aria-hidden="true">%</span></span>
            <input type="range" min="0" max="100" step="0.1" data-e27-slider="${code}" aria-labelledby="e27-share-label-${code}">
          </div>`).join('')}
        </div>
        <button type="button" class="e27-button e27-reset-district" data-e27-reset-district hidden>${t('resetDistrict')}</button>
      </section>
      <section class="e27-panel e27-board-result" id="e27-map-result" data-e27-result aria-labelledby="e27-result-heading">
        <div class="e27-result-head"><h2 id="e27-result-heading">${t('parliament')}</h2><strong data-e27-parliament-total></strong></div>
        <div data-e27-scoreboard></div>
        <p class="e27-muted e27-chairs-credit"><a href="https://www.presidentti.fi/en/president-stubb-meets-with-parliamentary-party-chairs-5/">${t('partyChairs')}</a> · <a href="https://www.kd.fi/puoluejohto/">KD</a> · ${t('portraits')}</p>
        <details class="e27-details">
          <summary>${t('details')}</summary>
          <div data-e27-map-comparison></div>
          <div data-e27-seat-results></div>
        </details>
      </section>
    </div>
    <section class="e27-panel e27-district e27-district-view" data-e27-district-pane aria-labelledby="e27-district-heading"${districtView ? '' : ' hidden'}>
      <h2 id="e27-district-heading">${t('districtResults')}</h2>
      <div class="e27-district-filters">
        <label class="e27-select">${t('districtSelect')}<select data-e27-district>
          ${result.districts.map(district => `<option value="${e(district.code)}">${e(districtName(district, lang))} (${fmt.number(district.seats)})</option>`).join('')}
          <option value="050000">${t('aland')} (1)</option>
        </select></label>
        <div data-e27-district-comparison></div>
      </div>
      <div data-e27-cutoff aria-live="polite"></div>
    </section>
    <template data-e27-comparison-content>
      <label class="e27-select">${t('comparison')}<select data-e27-comparison>
        <option value="2023">${t('official')}</option>
        ${[...knownReference].map(([key, { label }]) => `<option value="${e(key)}">${e(label)}</option>`).join('')}
      </select></label>
      <p data-e27-comparison-status class="e27-muted e27-status" role="status"></p>
    </template>
    <details class="e27-panel e27-details">
      <summary>${t('shareHeading')}</summary>
      <div class="e27-share-controls">
        <input data-e27-link type="text" readonly aria-label="${t('shareHeading')}">
        <button type="button" class="e27-button e27-primary" data-e27-copy>${t('copy')}</button>
      </div>
      <p data-e27-copy-status class="e27-muted e27-status" role="status"></p>
    </details>
    <details class="e27-panel e27-details">
      <summary>${t('methodHeading')}</summary>
      <div class="e27-method-copy">
        <p>${t('methodModel')}</p>
        <p>${t('modelOverrides')}</p>
        <p>${t('methodSeats')}</p>
        <p>${t('methodOther')}</p>
        <p>${t('methodLimits')}</p>
        <p><a href="https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2026/968">${t('rulesLink')} <span aria-hidden="true">↗</span></a> · ${t('modelVersion')} <code>${e(MODEL_VERSION)}</code></p>
      </div>
    </details>`;
  const comparisonTemplate = host.querySelector('[data-e27-comparison-content]');
  host.querySelector(`[data-e27-${districtView ? 'district' : 'map'}-comparison]`).append(comparisonTemplate.content);
  comparisonTemplate.remove();
  const baseline = host.querySelector('[data-e27-baseline]');
  const baselineSource = host.querySelector('[data-e27-baseline-source]');
  const scope = host.querySelector('[data-e27-edit-scope]');
  const resetDistrict = host.querySelector('[data-e27-reset-district]');
  const inputs = [...host.querySelectorAll('[data-e27-share]')];
  const sliders = [...host.querySelectorAll('[data-e27-slider]')];
  const district = host.querySelector('[data-e27-district]');
  const comparisonSelect = host.querySelector('[data-e27-comparison]');
  const resultOutput = host.querySelector('[data-e27-seat-results]');
  const scoreboard = host.querySelector('[data-e27-scoreboard]');
  const link = host.querySelector('[data-e27-link]');
  const inputStatus = host.querySelector('[data-e27-input-status]');
  const copyStatus = host.querySelector('[data-e27-copy-status]');
  const comparisonStatus = host.querySelector('[data-e27-comparison-status]');
  const mapNav = ui.root.querySelector('[data-e27-nav="simulator"]');
  const districtNav = ui.root.querySelector('[data-e27-nav="district"]');
  const activeNav = districtView ? districtNav : mapNav;
  ui.root.querySelector('.e27-nav [aria-current]')?.removeAttribute('aria-current');
  activeNav.setAttribute('aria-current', 'page');
  let map;
  if (!districtView) {
    const mapSlot = host.querySelector('[data-e27-map]');
    const board = host.querySelector('[data-e27-map-pane]');
    const panels = [...board.querySelectorAll('[data-e27-map-panel]')];
    const inspector = panel => {
      board.dataset.e27Inspector = panel;
      panels.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.e27MapPanel === panel)));
    };
    map = mountElectionDistrictMap(mapSlot, geometry, {
      lang, fmt, districtName,
      onSelect: code => {
        inspector('input');
        selectScope(code);
        const heading = host.querySelector('#e27-input-heading');
        heading.focus({ preventScroll: true });
        const top = heading.getBoundingClientRect().top;
        const siteHeader = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
        if (top < siteHeader || top > window.innerHeight - 110) heading.scrollIntoView({ block: 'start' });
      }
    });
    if (!map) mapSlot.innerHTML = `<p class="e27-notice" role="status">${t('mapUnavailable')}</p>`;
    panels.forEach(button => button.addEventListener('click', () => inspector(button.dataset.e27MapPanel)));
  }
  baseline.value = base;
  comparisonSelect.value = compare;
  district.value = initialDistrict;

  function linkFor(view) {
    return scenarioLink(href, {
      base, shares, district: district.value, districtShares, edit, compare, compareShares: knownReference.get(compare)?.shares, view
    });
  }

  function paintShareLink() {
    link.value = linkFor(activeView);
    const mapHref = new URL(linkFor('map')).hash;
    const districtHref = new URL(linkFor('district')).hash;
    mapNav.setAttribute('href', mapHref);
    districtNav.setAttribute('href', districtHref);
    rememberElectionScenario(mapHref, districtHref);
    copyStatus.textContent = '';
  }

  function paintCutoff() {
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
    if (districtView) {
      paintCutoff();
    } else {
      resultOutput.innerHTML = paintResult(result, comparison, result.shares, ui);
      map?.update({ result, selected: edit });
    }
    paintShareLink();
  }

  function editorShares() {
    return districtShares[edit] || result.districts.find(entry => entry.code === edit)?.shares || shares;
  }

  function paintEditor() {
    const poll = polls.find(record => record.id === base);
    const original = sourceLink(poll?.sourceUrl);
    const aland = edit === '050000';
    const controls = editorShares();
    scope.value = edit;
    baselineSource.hidden = !poll || Boolean(edit);
    host.querySelector('[data-e27-baseline-control]').hidden = Boolean(edit);
    host.querySelector('[data-e27-edit-aland]').hidden = !aland;
    host.querySelector('[data-e27-input-list]').hidden = aland;
    const note = host.querySelector('#e27-input-note');
    note.hidden = aland;
    const scopeNote = edit ? t('districtInputNote') : Object.keys(districtShares).length ? t('nationwideInputNote') : '';
    note.textContent = [scopeNote, t('inputNote')].filter(Boolean).join(' ');
    resetDistrict.hidden = !edit || aland;
    resetDistrict.disabled = !Object.hasOwn(districtShares, edit);
    baselineSource.innerHTML = poll ? `${t('normalized')} ${original ? `<a href="${e(original)}">${t('original')} <span aria-hidden="true">↗</span></a>` : ''}` : '';
    inputs.forEach(input => { input.value = fmt.editable(controls[input.dataset.e27Share]); });
    sliders.forEach(slider => {
      slider.value = controls[slider.dataset.e27Slider];
      slider.style.setProperty('--e27-share-value', `${slider.value}%`);
    });
  }

  function selectScope(code) {
    edit = code;
    if (edit) district.value = edit;
    inputStatus.textContent = '';
    paintEditor();
    map?.update({ result, selected: edit });
    paintShareLink();
  }

  function paint() {
    paintEditor();
    if (!districtView) {
      host.querySelector('[data-e27-parliament-total]').textContent = `${fmt.number(result.totalSeats)} ${t('seatTotal')}`;
      scoreboard.innerHTML = paintParliament(result, result.shares, ui);
    }
    paintComparison();
  }

  function apply(nextShares, nextDistricts = districtShares) {
    const nextResult = simulateElection(election, nextShares, { districtShares: nextDistricts });
    shares = nextShares;
    districtShares = nextDistricts;
    result = nextResult;
    inputStatus.textContent = '';
    paint();
  }

  function setBaseline(value) {
    const previous = base;
    base = value;
    baseline.value = base;
    try {
      apply(baseChoices.get(base), {});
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
  host.querySelector('[data-e27-reset]').addEventListener('click', () => apply(baseChoices.get(base), {}));
  resetDistrict.addEventListener('click', () => {
    const nextDistricts = { ...districtShares };
    delete nextDistricts[edit];
    apply(shares, nextDistricts);
  });
  scope.addEventListener('change', () => selectScope(scope.value));
  function setShare(input, rawValue) {
    const value = rawValue.trim().replace(',', '.');
    const code = input.dataset.e27Share;
    const currentShares = editorShares();
    let updated;
    try {
      if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) throw new RangeError();
      updated = rebalanceShares(currentShares, code, Number(value));
    } catch {
      paintEditor();
      inputStatus.textContent = t('invalidShare');
      return;
    }
    try {
      if (edit) apply(shares, { ...districtShares, [edit]: updated });
      else apply(updated);
    } catch {
      paintEditor();
      inputStatus.textContent = t('fitError');
    }
  }
  inputs.forEach(input => {
    const update = () => {
      if (input.value !== fmt.editable(editorShares()[input.dataset.e27Share])) setShare(input, input.value);
    };
    input.addEventListener('change', update);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        update();
      }
    });
  });
  sliders.forEach(slider => {
    const input = host.querySelector(`[data-e27-share="${slider.dataset.e27Slider}"]`);
    slider.addEventListener('input', () => {
      input.value = fmt.editable(Number(slider.value));
      slider.style.setProperty('--e27-share-value', `${slider.value}%`);
    });
    slider.addEventListener('change', () => setShare(input, slider.value));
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
  root.innerHTML = `<div class="${view === 'simple' ? 'easy-page' : 'page'} e27-page ${page === 'simulator' ? 'e27-map-page' : 'e27-poll-page'}">
    ${election2027Nav(lang, page === 'simulator' && params.get('view') === 'district' ? 'district' : page)}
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
          params.get('view') === 'district' ? null : readMap()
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
