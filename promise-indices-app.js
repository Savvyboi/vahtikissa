import { escapeHTML as escape, fetchJSONWithTimeout, localized } from './app-utils.js';
import { buildPromiseIndices, reviewedVoteIds } from './promise-indices.js';
import { methodology, sourceChip } from './civic-ui.js';
import { decisionsFor, pledges } from './pledge-data.js';
import { mountTracker, pledgeRows } from './pledge-tracker.js';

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
    title: L('Lupausindeksi', 'Löftesindex', 'Promise index'),
    intro: L('Miten vuoden 2023 vaalilupaukset näkyvät laeissa ja äänestyksissä?', 'Vad blev det av vallöftena 2023 i lagar och omröstningar?', 'How did the 2023 campaign promises translate into laws and votes?'),
    scope: L('Rajattu otos vuoden 2023 vaaliohjelmista ja kampanja-aineistosta. Tulokset koskevat vain alla olevia lupauksia.', 'Begränsat urval av valprogram och kampanjmaterial 2023. Resultaten gäller endast löftena nedan.', 'A limited sample of 2023 manifestos and campaign material. Results cover only the pledges below.'),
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
    <p>${L('Vastaukset ovat Ylen vuoden 2023 vaalikoneen julkisilta ehdokassivuilta. Henkilölinkit tarkistetaan vaalipiirin, ehdokasnumeron ja eduskunnan henkilötunnisteen perusteella.', 'Svaren hämtades från Yles publika kandidatsidor för valkompassen 2023. Personkopplingarna kontrolleras med valkrets, kandidatnummer och riksdagens person-ID.', 'The answers come from the public candidate records in Yle’s 2023 election questionnaire. Each link requires a verified constituency, candidate number and Parliament person ID.')} ${source('https://vaalit.yle.fi/tulospalvelu/', L('Ylen vaaliarkisto', 'Yles valarkiv', 'Yle election archive'))}</p></details>`;

  const formula = L(
    'Toteutusaste = kokonaan toteutuneet / arvioitavissa olevat hallituspuolueiden lupaukset. Osittainen toteutus ei ole täysi toteutus. Etenevä tarkoittaa käsittelyssä olevaa hanketta, viivästynyt aikataulusta jäänyttä hanketta. Päätös eri suuntaan tarkoittaa, että päätös tai äänestys poikkeaa lupauksesta. Epäselvät tapaukset rajataan pois.',
    'Genomförande = helt uppfyllda löften / bedömbara regeringslöften. Delvis uppfyllda räknas inte som hela. Pågår betyder aktiv behandling, försenat betyder efter tidplanen. Beslut i annan riktning innebär att beslutet eller omröstningen avviker från löftet. Oklara fall utesluts.',
    'Enactment = fully delivered pledges / assessable coalition pledges. Partial means that some measures have taken effect. In progress means active consideration. A delay refers to the stated timetable. A decision in a different direction means a decision or vote that differs from the pledge. Unverifiable cases are excluded.');
  const votingRule = L(
    'Äänestysosuus = linjassa olevat / vertailukelpoiset lupaukset. Jaa- tai ei-enemmistö lasketaan äänestyshetken ryhmästä. Kaikkien liitettyjen päätösten on vastattava lupausta. Yksi eri suuntaan äänestänyt enemmistö riittää poikkeamaan. Muuten tasapeli tai puuttuva tieto estää vertailun. Tyhjät ja poissaolot eivät vaikuta.',
    'Röstsamstämmighet = löften i linje / jämförbara löften. Gruppens ja- eller nej-majoritet vid omröstningen måste följa löftet i alla kopplade beslut. En enda motsatt majoritet ger en avvikelse. Annars utesluts lika röstetal och saknade uppgifter. Blanka och frånvaro räknas inte.',
    'Voting alignment = aligned pledges / comparable pledges. Each linked decision needs a yes or no majority in the group at the time of the vote. A single majority voting in a different direction counts as a difference. Otherwise ties or missing records exclude the pledge. Absences and abstentions are ignored.');
  root.innerHTML = `<div class="page promise-page">
    <header class="page-head"><div><h1>${strings.title}</h1><p class="lead">${strings.intro}</p></div>
      ${methodology(lang, `<p>${formula}</p><p>${votingRule}</p>${method}`, data.metadata.generatedAt, true)}</header>
    <p class="promise-scope">${strings.scope}</p>
    <div data-promise-content aria-busy="true"><p role="status">${strings.loading}</p></div>
  </div>`;
  const content = root.querySelector('[data-promise-content]');
  const retryComparison = retry || (() => mountPromiseIndices(root, { lang, data, current, loadVoteDetail, draft }));
  const retryLabel = L('Yritä uudelleen', 'Försök igen', 'Try again');
  try {
    const [evidence, answers, budget] = await Promise.all([
      fetchJSONWithTimeout('./data/promise-evidence.json'), fetchJSONWithTimeout('./data/promise-answers.json'),
      fetchJSONWithTimeout('./data/budget.json').catch(() => null)
    ]);
    if (!current()) return;
    if (evidence.schemaVersion !== 1 || answers.schemaVersion !== 1) throw new Error('Unsupported evidence version');
    const voteIds = [...new Set([...reviewedVoteIds(evidence), ...pledges.flatMap(decisionsFor).map(d => d.voteId).filter(Boolean)])];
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
    const coverage = answerCount ? L(
      `${answerCount}/${answers.elected} vuoden 2023 vaaleissa valitulla edustajalla on vähintään yksi tähän otokseen kuuluva vastaus.`,
      `${answerCount}/${answers.elected} ledamöter valda 2023 har minst ett svar i urvalet.`,
      `${answerCount}/${answers.elected} MPs elected in 2023 have at least one answer in this sample.`
    ) : L('Ehdokkaiden henkilötunnisteiden tarkistus on kesken.', 'Kontrollen av kandidaternas person-ID pågår.', 'Candidate identities are awaiting verification.');
    const incomplete = ballots.size !== voteIds.length || !budget;
    content.innerHTML = `
      ${incomplete ? `<p role="status">${L('Osa lähdeaineistosta puuttuu. Puuttuvat tiedot on jätetty vertailun ulkopuolelle.', 'Delar av källmaterialet saknas och har utelämnats.', 'Some sources are unavailable. Missing evidence is excluded.')}</p>
        <button type="button" class="button" data-promise-retry>${retryLabel}</button>` : ''}
      <div class="pledge-tracker"></div>
      <section class="promise-section" aria-labelledby="promise-members-title">
        <h2 id="promise-members-title">${strings.memberSection}</h2><p>${escape(coverage)} ${answerCount ? source(answers.licenceSource, answers.attribution) : ''}</p>
        <label class="promise-picker"><span>${strings.member}</span><select data-promise-member>${memberOptions}</select></label>
        <div data-promise-result aria-live="polite"></div>
      </section>`;
    mountTracker(content.querySelector('.pledge-tracker'), {
      rows: pledgeRows(evidence, data.votes, ballots), lang, L, strings, budget, evidence, draft
    });
    const picker = content.querySelector('[data-promise-member]');
    const result = content.querySelector('[data-promise-result]');
    const draw = () => {
      const row = rows.find(item => String(item.member.id) === picker.value);
      result.innerHTML = row ? renderMember(row, { lang, L, strings, text, percent, choices, answers, memberName }) : '';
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

function renderMember(row, { lang, L, strings, text, percent, choices, answers, memberName }) {
  const { member, candidate, comparisons, pairs, promise, consistency } = row;
  const showMetric = (title, metric) => `<div class="promise-metric"><h3>${title}</h3>
    <strong>${metric.score === null ? '—' : percent.format(metric.score)}</strong>
    <span>${metric.compared ? `${metric.matching}/${metric.compared} ${L('samaan suuntaan', 'i samma riktning', 'in the same direction')}` : strings.noScore}</span></div>`;
  const scoreText = (match, message) => match === null ? message : match ? strings.matches : strings.differs;
  const choice = value => strings[value] || strings.missing;
  const voteLink = (vote, item) => vote ? `<a href="${href('votes', vote.id)}">${strings.vote} · ${escape(item.document)}</a>` : escape(item.document);
  const candidateLink = candidate && source(`${answers.source}/${candidate.districtId}/candidates/${candidate.candidateId}`, answers.attribution);

  return `<div class="promise-member-result"><p><a href="${href('members', member.id)}">${escape(memberName(member))}</a>${candidateLink ? ` · ${candidateLink}` : ''}</p>
    <div class="promise-metrics">${candidate ? showMetric(strings.promise, promise) : ''}${showMetric(strings.consistency, consistency)}</div>
    ${candidate ? `<h3>${L('Vaalikonevertailun perusteet', 'Underlag för valkompassjämförelsen', 'Evidence for the questionnaire comparison')}</h3>
    <ul class="promise-evidence-list">${comparisons.map(({ item, question, answer, expected, actual, available, vote, match }) => {
      const excluded = !available ? strings.unavailableBallot : !choices[answer] ? strings.missingAnswer : strings.missingBallot;
      return `<li><strong>${text(question?.text || strings.missing)}</strong>
        <p>${strings.answer} · ${choices[answer] || strings.missing}<br>
        ${strings.actual} · ${choice(actual)}${expected ? ` · ${L('Vertailusuunta', 'Förväntad röst', 'Expected vote')} ${choice(expected)}` : ''}</p>
        <p>${text(item.reason)}</p><strong>${scoreText(match, excluded)}</strong>${sourceChip(lang, voteLink(vote, item) + ' · ' + source(item.source, strings.original))}</li>`;
    }).join('')}</ul>
    ` : ''}<h3>${L('Johdonmukaisuusvertailun perusteet', 'Underlag för konsekvensjämförelsen', 'Evidence for the consistency comparison')}</h3>
    <ul class="promise-evidence-list">${pairs.map(({ pair, decisions, match }) => `<li><strong>${text(pair.name)}</strong>
      <p>${text(pair.reason)}</p><ul>${decisions.map(({ item, vote, actual }) => `<li>${escape(vote?.date?.slice(0,10) || '')} · ${choice(actual)}${sourceChip(lang, voteLink(vote, item) + ' · ' + source(item.source, strings.original))}</li>`).join('')}</ul>
      <p><strong>${scoreText(match, strings.excluded)}</strong></p></li>`).join('')}</ul></div>`;
}
