import { escapeHTML as escape, fetchJSONWithTimeout, localized } from './app-utils.js';
import { buildPromiseIndices, reviewedVoteIds } from './promise-indices.js';

const partyLabel = { kok: { fi: 'Kokoomus', sv: 'Samlingspartiet', en: 'National Coalition Party' }, ps: { fi: 'Perussuomalaiset', sv: 'Sannfinländarna', en: 'Finns Party' }, rkp: { fi: 'RKP', sv: 'SFP', en: 'Swedish People’s Party' }, kd: { fi: 'Kristillisdemokraatit', sv: 'Kristdemokraterna', en: 'Christian Democrats' } };
const href = (page, id) => '#/' + page + '/' + encodeURIComponent(id);

function source(url, label) {
  if (!/^https:\/\//.test(url || '')) return '';
  return `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)} ↗</a>`;
}

export async function mountPromiseIndices(root, { lang = 'fi', data, current = () => true, loadVoteDetail, draft = {}, retry }) {
  const L = (fi, sv, en) => ({ fi, sv, en })[lang] || fi;
  const text = value => escape(localized(value, lang));
  const percent = new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 1 });
  const strings = {
    title: L('Lupaukset ja äänestykset', 'Löften och omröstningar', 'Promises and votes'),
    intro: L('Tarkista, miten vuoden 2023 vaalikonevastaukset, kansanedustajien äänet ja hallituspuolueiden ohjelmalupaukset liittyvät toisiinsa.', 'Jämför svar i valkompassen 2023, riksdagsledamöternas röster och regeringspartiernas vallöften.', 'Compare 2023 election questionnaire answers, parliamentary votes and governing parties’ campaign commitments.'),
    scope: L('Rajattu otos. Jokainen yhteys on tarkistettu erikseen ja perusteltu lähteillä.', 'Begränsat urval. Varje koppling har granskats separat och motiveras med källor.', 'Limited sample. Each match was reviewed individually and is explained with sources.'),
    loading: L('Vertailevia tietoja ladataan…', 'Jämförelsedata laddas…', 'Loading comparison data…'),
    method: L('Miten indeksit lasketaan?', 'Hur beräknas indexen?', 'How are the indices calculated?'),
    promise: L('Lupausindeksi', 'Löftesindex', 'Promise index'),
    consistency: L('Johdonmukaisuusindeksi', 'Konsekvensindex', 'Consistency index'),
    noScore: L('Ei vertailukelpoisia havaintoja', 'Inga jämförbara observationer', 'No comparable observations'),
    member: L('Kansanedustaja', 'Riksdagsledamot', 'MP'),
    memberSection: L('Kansanedustajien vastaukset ja äänet', 'Ledamöternas svar och röster', 'MP answers and votes'),
    partySection: L('Hallituspuolueiden lupaukset', 'Regeringspartiernas löften', 'Governing parties’ promises'),
    campaign: L('Vaalilupaus', 'Vallöfte', 'Campaign commitment'),
    programme: L('Hallitusohjelma', 'Regeringsprogram', 'Government programme'),
    delivery: L('Toteutumisnäyttö', 'Belägg för genomförande', 'Delivery evidence'),
    answer: L('Vaalikonevastaus', 'Valkompassvar', 'Questionnaire answer'),
    actual: L('Kirjattu ääni', 'Registrerad röst', 'Recorded vote'),
    vote: L('Äänestys', 'Omröstning', 'Vote'),
    original: L('Alkuperäinen lähde', 'Originalkälla', 'Original source'),
    yes: L('Jaa', 'Ja', 'Yes'),
    no: L('Ei', 'Nej', 'No'),
    abstain: L('Tyhjää', 'Blankt', 'Abstained'),
    absent: L('Poissa', 'Frånvarande', 'Absent'),
    missing: L('Ei tietoa', 'Uppgift saknas', 'Unavailable'),
    matches: L('Sama suunta', 'Samma riktning', 'Same direction'),
    differs: L('Eri suunta', 'Olika riktning', 'Different direction'),
    excluded: L('Vertailun ulkopuolella', 'Ingår ej i jämförelsen', 'Excluded from comparison'),
    missingAnswer: L('Vastaus puuttuu', 'Svar saknas', 'No answer'),
    missingBallot: L('Kelvollinen jaa- tai ei-ääni puuttuu', 'Giltig ja- eller nej-röst saknas', 'No eligible yes or no vote'),
    unavailableBallot: L('Äänestysaineisto ei ole saatavilla', 'Omröstningsuppgifter saknas', 'Ballot data unavailable'),
    included: L('Mukana', 'Ingår', 'Included'),
    enacted: L('Voimassa', 'I kraft', 'In force'),
    partial: L('Osittain', 'Delvis', 'Partial'),
    unverified: L('Ei varmennettua näyttöä', 'Verifierat belägg saknas', 'No verified evidence')
  };
  const choices = [
    '',
    L('Täysin eri mieltä', 'Helt av annan åsikt', 'Strongly disagree'),
    L('Jokseenkin eri mieltä', 'Delvis av annan åsikt', 'Somewhat disagree'),
    '',
    L('Jokseenkin samaa mieltä', 'Delvis av samma åsikt', 'Somewhat agree'),
    L('Täysin samaa mieltä', 'Helt av samma åsikt', 'Strongly agree')
  ];
  const method = `<details class="promise-method"><summary>${strings.method}</summary>
    <dl><dt>${strings.promise}</dt><dd>${L('Samaan suuntaan annetut äänet / vertailukelpoiset vastaus–äänestysparit. Ylen neljässä vastausvaihtoehdossa koodit 1 ja 2 ilmaisevat eri mieltä ja 4 ja 5 samaa mieltä. Kunkin kysymyksen odotettu äänestyssuunta perustuu äänestyksen vaihtoehtoihin. Puuttuvat vastaukset, tyhjät, poissaolot ja puuttuvat äänet rajataan pois.', 'Röster i samma riktning / jämförbara svars- och röstpar. Yles fyra svarsalternativ använder koderna 1 och 2 för oenighet och 4 och 5 för enighet. Förväntad röstriktning utgår från omröstningens alternativ. Uteblivna svar, blanka röster, frånvaro och saknade röster utesluts.', 'Votes in the same direction / eligible answer–vote pairs. Yle’s four response options use codes 1 and 2 for disagreement and 4 and 5 for agreement. Each expected vote follows the actual ballot alternatives. Missing answers, abstentions, absences and missing ballots are excluded.')}</dd>
    <dt>${strings.consistency}</dt><dd>${L('Samaan suuntaan annetut äänestysparit / vertailukelpoiset äänestysparit. Molemmissa äänestyksissä tarvitaan jaa- tai ei-ääni. Vertailu koskee alla nimettyjä, samaa politiikkatoimea koskevia päätöksiä.', 'Omröstningspar i samma riktning / jämförbara omröstningspar. Båda kräver en ja- eller nej-röst. Endast de angivna besluten om samma slags åtgärd ingår.', 'Vote pairs in the same policy direction / eligible vote pairs. Both ballots must be yes or no. The index covers the specifically listed decisions on the same type of policy.')}</dd>
    <dt>${strings.partySection}</dt><dd>${L('Vaaliohjelman kohta, hallitusohjelman vastaava kirjaus ja toteutumisnäyttö esitetään rinnakkain. Luokitukset koskevat valittuja toimia. Voimassa oleva laki on näyttöä säädöksestä. Sen vaikutukset tarvitsevat erillistä näyttöä.', 'Vallöfte, förankring i regeringsprogrammet och belägg för genomförande visas sida vid sida. Klassificeringen gäller de valda åtgärderna. En lag i kraft belägger lagstiftningen. Dess effekter kräver egna belägg.', 'Campaign commitments, corresponding programme entries and delivery evidence appear side by side. Classifications apply to the selected actions. A law in force establishes enactment. Its real-world effects require separate evidence.')}</dd></dl>
    <p>${L('Vastaukset ovat Ylen vuoden 2023 vaalikoneen julkisilta ehdokassivuilta. Vaalipiiri, ehdokasnumero ja nimi yhdistettiin vaalitulokseen. Nimi yhdistettiin eduskunnan henkilötunnisteeseen vain yksiselitteisellä osumalla.', 'Svaren hämtades från Yles publika kandidatsidor för valkompassen 2023. Valkrets, kandidatnummer och namn länkades till valresultatet. Endast entydiga namnträffar länkades till riksdagens person-ID.', 'The answers come from the public candidate records in Yle’s 2023 election questionnaire. Constituency, candidate number and name were matched to the election result. Only unambiguous name matches were linked to Parliament’s member IDs.')} ${source('https://vaalit.yle.fi/tulospalvelu/', L('Ylen vaaliarkisto', 'Yles valarkiv', 'Yle election archive'))}</p></details>`;

  root.innerHTML = `<div class="page promise-page">
    <header class="page-head"><div><h1>${strings.title}</h1><p class="lead">${strings.intro}</p></div></header>
    <p class="promise-scope">${strings.scope}</p>${method}
    <div data-promise-content aria-busy="true"><p role="status">${strings.loading}</p></div>
  </div>`;
  const content = root.querySelector('[data-promise-content]');
  const retryComparison = retry || (() => mountPromiseIndices(root, { lang, data, current, loadVoteDetail, draft }));
  const retryLabel = L('Yritä uudelleen', 'Försök igen', 'Try again');
  try {
    const [evidence, answers] = await Promise.all([
      fetchJSONWithTimeout('./data/promise-evidence.json'), fetchJSONWithTimeout('./data/promise-answers.json')
    ]);
    if (!current()) return;
    if (evidence.schemaVersion !== 1 || answers.schemaVersion !== 1) throw new Error('Unsupported evidence version');
    const voteIds = reviewedVoteIds(evidence);
    const voteSet = new Set(data.votes.map(vote => vote.id));
    const results = await Promise.allSettled(voteIds.filter(id => voteSet.has(id)).map(async id => {
      const { ballots } = await loadVoteDetail(id);
      if (!Array.isArray(ballots) || !ballots.length || ballots.some(ballot => ballot.voteId !== id)) {
        throw new Error('Missing or unrelated ballots for ' + id);
      }
      return [id, ballots];
    }));
    if (!current()) return;
    const ballots = new Map(results.filter(result => result.status === 'fulfilled').map(result => result.value));
    const rows = buildPromiseIndices(evidence, answers, data, ballots).sort((a, b) =>
      a.member.lastName.localeCompare(b.member.lastName, lang) || a.member.firstName.localeCompare(b.member.firstName, lang));
    const memberName = member => `${member.firstName} ${member.lastName}`;
    const memberOptions = rows.map(row => `<option value="${escape(row.member.id)}">${escape(memberName(row.member))} · ${escape(row.member.party?.toUpperCase())}</option>`).join('');
    const answerCount = answers.entries.filter(candidate => Object.keys(candidate.answers).length > 0).length;
    const coverage = L(
      `${answerCount}/${answers.elected} vuoden 2023 vaaleissa valitulla edustajalla on vähintään yksi tähän otokseen kuuluva vastaus.`,
      `${answerCount}/${answers.elected} ledamöter valda 2023 har minst ett svar i urvalet.`,
      `${answerCount}/${answers.elected} MPs elected in 2023 have at least one answer in this sample.`
    );
    const incomplete = ballots.size !== voteIds.length;
    content.innerHTML = `
      <section class="promise-section" aria-labelledby="promise-members-title">
        <h2 id="promise-members-title">${strings.memberSection}</h2><p>${escape(coverage)} ${source(answers.licenceSource, answers.attribution + ' · ' + answers.licence)}</p>
        ${incomplete ? `<p role="status">${L('Osa äänestyksistä puuttuu tämänhetkisestä aineistosta.', 'Vissa omröstningar saknas i det aktuella materialet.', 'Some vote records are unavailable in the current snapshot.')}</p>
          <button type="button" class="button" data-promise-retry>${retryLabel}</button>` : ''}
        <label class="promise-picker"><span>${strings.member}</span><select data-promise-member>${memberOptions}</select></label>
        <div data-promise-result aria-live="polite"></div>
      </section>
      <section class="promise-section" aria-labelledby="promise-parties-title">
        <h2 id="promise-parties-title">${strings.partySection}</h2>
        <p>${L('Valitut esimerkit vuoden 2023 vaaliohjelmista ja Orpon hallituksen ohjelmasta.', 'Valda exempel ur valprogrammen 2023 och Orpos regeringsprogram.', 'Selected examples from 2023 campaign platforms and the Orpo government programme.')}</p>
        <div class="promise-party-list">${evidence.partyPromises.map(item => renderParty(item, evidence, strings, text, voteSet)).join('')}</div>
      </section>`;
    const picker = content.querySelector('[data-promise-member]');
    const result = content.querySelector('[data-promise-result]');
    const draw = () => {
      const row = rows.find(item => String(item.member.id) === picker.value);
      result.innerHTML = row ? renderMember(row, { L, strings, text, percent, choices, answers, memberName }) : '';
    };
    const requested = new URLSearchParams(location.hash.split('?')[1]).get('mp');
    const initial = rows.find(row => String(row.member.id) === (draft.member || requested)) || rows.find(row => row.promise.compared && row.consistency.compared);
    if (initial) picker.value = initial.member.id;
    picker.addEventListener('change', () => { draft.member = picker.value; draw(); });
    content.querySelector('[data-promise-retry]')?.addEventListener('click', retryComparison, { once: true });
    draw();
  } catch {
    if (!current()) return;
    content.innerHTML = `<p role="alert">${L('Vertailuaineistoa ei voitu ladata.', 'Jämförelsedata kunde inte laddas.', 'Could not load comparison data.')}</p><button type="button" class="button" data-promise-retry>${retryLabel}</button>`;
    content.querySelector('[data-promise-retry]').addEventListener('click', retryComparison, { once: true });
  } finally {
    if (content.isConnected) content.setAttribute('aria-busy', 'false');
  }
}

function renderParty(item, evidence, strings, text, voteSet) {
  const status = value => strings[value] || strings.unverified;
  const { campaign, programme, delivery } = item;
  const deliveryVote = voteSet.has(delivery.voteId) ? ` <a href="${href('votes', delivery.voteId)}">${strings.vote}</a>` : '';
  return `<article class="promise-card"><div class="promise-party-label">${text(partyLabel[item.party] || item.party)}</div><h3>${text(item.title)}</h3>
    <dl class="promise-columns">
      <div><dt>${strings.campaign}</dt><dd>${text(campaign.text)}<div>${source(campaign.url, strings.original)}</div></dd></div>
      <div><dt>${strings.programme} · ${status(programme.status)}</dt><dd>${text(programme.text)}<div>${source(programme.url || evidence.governmentUrl, strings.original)}</div></dd></div>
      <div><dt>${strings.delivery} · ${status(delivery.status)}</dt><dd>${text(delivery.text)}<div>${source(delivery.url, strings.original)}${deliveryVote}</div></dd></div>
    </dl></article>`;
}

function renderMember(row, { L, strings, text, percent, choices, answers, memberName }) {
  const { member, candidate, comparisons, pairs, promise, consistency } = row;
  const showMetric = (title, metric) => `<div class="promise-metric"><h3>${title}</h3>
    <strong>${metric.score === null ? '—' : percent.format(metric.score)}</strong>
    <span>${metric.compared ? `${metric.matching}/${metric.compared} ${L('samaan suuntaan', 'i samma riktning', 'in the same direction')}` : strings.noScore}</span></div>`;
  const scoreText = (match, message) => match === null ? message : match ? strings.matches : strings.differs;
  const choice = value => strings[value] || strings.missing;
  const voteLink = (vote, item) => vote ? `<a href="${href('votes', vote.id)}">${strings.vote} · ${escape(item.document)}</a>` : escape(item.document);
  const candidateLink = candidate && source(`${answers.source}/${candidate.districtId}/candidates/${candidate.candidateId}`, answers.attribution);

  return `<div class="promise-member-result"><p><a href="${href('members', member.id)}">${escape(memberName(member))}</a>${candidateLink ? ` · ${candidateLink}` : ''}</p>
    <div class="promise-metrics">${showMetric(strings.promise, promise)}${showMetric(strings.consistency, consistency)}</div>
    <h3>${L('Vaalikonevertailun perusteet', 'Underlag för valkompassjämförelsen', 'Evidence for the questionnaire comparison')}</h3>
    <ul class="promise-evidence-list">${comparisons.map(({ item, question, answer, expected, actual, available, vote, match }) => {
      const excluded = !available ? strings.unavailableBallot : !choices[answer] ? strings.missingAnswer : strings.missingBallot;
      return `<li><strong>${text(question?.text || strings.missing)}</strong>
        <p>${strings.answer} · ${choices[answer] || strings.missing}<br>
        ${strings.actual} · ${choice(actual)}${expected ? ` · ${L('Vertailusuunta', 'Förväntad röst', 'Expected vote')} ${choice(expected)}` : ''}</p>
        <p>${text(item.reason)}</p><p><strong>${scoreText(match, excluded)}</strong> · ${voteLink(vote, item)} · ${source(item.source, strings.original)}</p></li>`;
    }).join('')}</ul>
    <h3>${L('Johdonmukaisuusvertailun perusteet', 'Underlag för konsekvensjämförelsen', 'Evidence for the consistency comparison')}</h3>
    <ul class="promise-evidence-list">${pairs.map(({ pair, decisions, match }) => `<li><strong>${text(pair.name)}</strong>
      <p>${text(pair.reason)}</p><ul>${decisions.map(({ item, vote, actual }) => `<li>${voteLink(vote, item)} · ${choice(actual)} · ${source(item.source, strings.original)}</li>`).join('')}</ul>
      <p><strong>${scoreText(match, strings.excluded)}</strong></p></li>`).join('')}</ul></div>`;
}
