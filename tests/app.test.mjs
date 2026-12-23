import test from 'node:test';
import assert from 'node:assert/strict';
import { filterItems, percent, routeFromHash, hydrateBallots, pageSlice, choiceLabel, localized, localizedSearchFields, memberMatchesQuery, parliamentMatterUrl, isLongSpeech, filterBallots, voteOutcome, filterVotes, filterAndSortMembers, paginationItems, searchSpeeches, voteAlternatives, brandName, legislationStatusKey, legislationMatterType, legislationStatusTone, legislationPhase, filterAndSortLegislation, speechParagraphs, filterSpeechesBySpeaker, fetchJSONWithTimeout, policyTopicKeys, buildSpeechAnalytics } from '../app-utils.js';
import { serializeCSV, serializeJSON } from '../data-tools.js';
import { formatDate, policyTopicLabel, policyTopicOptions } from '../app-utils.js';
import { matterTypeNames, statuses, legislationSteps, legislationStepNotes } from '../legislation-labels.js';
import { readFile } from 'node:fs/promises';

const source = async file => readFile(new URL(`../${file}`, import.meta.url), 'utf8');

test('topics and legislative controls have complete Finnish, Swedish and English labels', () => {
  for (const lang of ['fi', 'sv', 'en']) {
    const options = policyTopicOptions(lang);
    assert.deepEqual(options.map(item => item.key), policyTopicOptions('fi').map(item => item.key));
    for (const { key, label } of options) {
      assert.equal(policyTopicLabel(key, lang), label);
      assert.ok(label);
      if (lang !== 'fi') assert.notEqual(label, policyTopicLabel(key, 'fi'), key);
    }
    for (const labels of Object.values(matterTypeNames)) assert.ok(labels[lang]);
    assert.deepEqual(Object.keys(statuses[lang]).sort(), Object.keys(statuses.fi).sort());
    assert.equal(legislationSteps[lang].length, 7);
    assert.equal(legislationStepNotes[lang].length, 7);
  }
  assert.equal(matterTypeNames.HE.en, 'Government proposal');
  assert.equal(statuses.en.ongoing, 'In progress');
});

test('calendar dates keep their stated day and timestamps use Helsinki time', () => {
  assert.equal(formatDate('2026-11-24', 'en-GB'), '24 November 2026');
  assert.equal(formatDate('2026-11-24T22:30:00Z', 'en-GB'), '25 November 2026');
});

test('vote ballot filters expose one voting choice at a time', () => {
  const ballots = [{ choice: 'yes' }, { choice: 'no' }, { choice: 'yes' }, { choice: 'absent' }];
  assert.deepEqual(filterBallots(ballots, 'yes'), [ballots[0], ballots[2]]);
  assert.equal(filterBallots(ballots, 'all').length, 4);
});

test('paged filtered results retain their active filter', () => {
  const speeches = [{ party: 'kok' }, { party: 'sd' }, { party: 'kok' }];
  const filtered = filterItems(speeches, 'kok', ['party']);
  assert.deepEqual(pageSlice(filtered, 1, 1), [speeches[0]]);
  assert.deepEqual(pageSlice(filtered, 2, 1), [speeches[2]]);
});

test('vote comparison reports counts without inferring an official outcome', () => {
  assert.equal(voteOutcome({ yes: 101, no: 90 }), 'moreYes');
  assert.equal(voteOutcome({ yes: 80, no: 90 }), 'moreNo');
  assert.equal(voteOutcome({ yes: 90, no: 90 }), 'tie');
});


test('filterItems searches Finnish text case-insensitively', () => {
  const items = [{ title: 'Julkisen talouden suunnitelma', party: 'kok' }, { title: 'Kalastuslaki', party: 'kesk' }];
  assert.equal(filterItems(items, 'TALOUDEN').length, 1);
});

test('percent handles an empty denominator safely', () => {
  assert.equal(percent(0, 0), 0);
  assert.equal(percent(1, 4), 25);
});

test('hash parser supports details and defaults to overview', () => {
  assert.deepEqual(routeFromHash('#/members/123'), { page: 'members', id: '123' });
  assert.deepEqual(routeFromHash(''), { page: 'overview', id: null });
  assert.deepEqual(routeFromHash('#content'), { page: 'overview', id: null });
});

test('hydrateBallots joins packed ballots with MP names', () => {
  const ballots = [['2026-72-2', '1504', 'kok', 'yes']];
  const members = [{ id: '1504', firstName: 'Pauli', lastName: 'Aalto-Setälä', party: 'kok' }];
  assert.deepEqual(hydrateBallots(ballots, members), [{
    voteId: '2026-72-2', mpId: '1504', party: 'kok', choice: 'yes',
    firstName: 'Pauli', lastName: 'Aalto-Setälä'
  }]);
});

test('hydrateBallots gives a stable fallback for a missing MP record', () => {
  assert.deepEqual(hydrateBallots([['v1', '999', 'sit', 'absent']], []), [{
    voteId: 'v1', mpId: '999', party: 'sit', choice: 'absent',
    firstName: '', lastName: '', id: '999'
  }]);
});

test('pageSlice exposes all items through successive pages', () => {
  const items = Array.from({ length: 55 }, (_, id) => id);
  assert.deepEqual(pageSlice(items, 1, 25), items.slice(0, 25));
  assert.deepEqual(pageSlice(items, 3, 25), items.slice(50));
});

test('choice labels never expose internal English keys', () => {
  assert.equal(choiceLabel('yes', 'fi'), 'jaa');
  assert.equal(choiceLabel('yes', 'sv'), 'ja');
  assert.equal(choiceLabel('absent', 'sv'), 'frånvarande');
});

test('localized selects Swedish fields and falls back to Finnish', () => {
  assert.equal(localized({ fi: 'Laki', sv: 'Lag' }, 'sv'), 'Lag');
  assert.equal(localized({ fi: 'Laki', sv: '' }, 'sv'), 'Laki');
});

test('localized search includes both Finnish and Swedish variants', () => {
  assert.deepEqual(localizedSearchFields(['title', 'document']), ['title', 'titleSv', 'document', 'documentSv']);
});

test('member search matches party codes and localized party names', () => {
  const member = { firstName: 'Ada', lastName: 'Test', party: 'kok' };
  const names = { kok: { fi: 'Kansallinen Kokoomus', sv: 'Samlingspartiet', en: 'National Coalition Party' } };
  assert.equal(memberMatchesQuery(member, 'national coalition', names), true);
  assert.equal(memberMatchesQuery(member, 'kokoomus', names), true);
  assert.equal(memberMatchesQuery(member, 'samlingspartiet', names), true);
  assert.equal(memberMatchesQuery(member, 'kok', names), true);
  assert.equal(memberMatchesQuery(member, 'keskusta', names), false);
});

test('Parliament matter links use the current public route', () => {
  assert.equal(parliamentMatterUrl('HE 119/2024 vp'), 'https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/HE%20119%2F2024%20vp');
  assert.equal(parliamentMatterUrl(''), '');
});

test('only genuinely long speeches need a read-more control', () => {
  assert.equal(isLongSpeech('x'.repeat(181)), true);
  assert.equal(isLongSpeech('x'.repeat(180)), false);
});

test('vote list filters combine search, outcome, type and stage', () => {
  const votes = [
    { title: 'Talousarvio', stage: 'Budjetti', yes: 100, no: 80, isAmendment: true },
    { title: 'Kalastuslaki', stage: 'Toinen käsittely', yes: 70, no: 90, isAmendment: false },
    { title: 'Budgetförslag', titleSv: 'Miljöbudget', stage: 'Budjetti', yes: 80, no: 80, isAmendment: true }
  ];
  assert.deepEqual(filterVotes(votes, { query: 'miljö', outcome: 'tie', type: 'amendment', stage: 'Budjetti' }), [votes[2]]);
  assert.deepEqual(filterVotes(votes, { outcome: 'moreNo' }), [votes[1]]);
  assert.deepEqual(filterVotes(votes, { type: 'other' }), [votes[1]]);
});

test('member list filters by party and sorts by activity', () => {
  const members = [
    { firstName: 'Ada', lastName: 'Aalto', party: 'kok', stats: { participation: 82, speeches: 10 } },
    { firstName: 'Bo', lastName: 'Berg', party: 'sd', stats: { participation: 91, speeches: 30 } },
    { firstName: 'Cia', lastName: 'Carlsson', party: 'kok', stats: { participation: 96, speeches: 20 } }
  ];
  const names = { kok: { fi: 'Kansallinen Kokoomus', sv: 'Samlingspartiet' } };
  assert.deepEqual(filterAndSortMembers(members, { party: 'kok', sort: 'participation-desc' }, names), [members[2], members[0]]);
  assert.deepEqual(filterAndSortMembers(members, { query: 'samlings', sort: 'speeches-desc' }, names), [members[2], members[0]]);
  assert.deepEqual(filterAndSortMembers(members, { sort: 'name' }, names), members);
});

test('long speeches are split into readable paragraphs without losing words', () => {
  const text = `${'Ensimmäinen virke. '.repeat(30)}${'Toinen ajatus jatkuu. '.repeat(30)}`.trim();
  const paragraphs = speechParagraphs(text, 120);
  assert.ok(paragraphs.length > 2);
  assert.equal(paragraphs.join(' '), text);
  assert.ok(paragraphs.every(paragraph => paragraph.length <= 180));
});

test('speeches can be filtered independently by party and MP', () => {
  const speeches = [
    { id: 'a', party: 'kok', mpId: '1' },
    { id: 'b', party: 'kok', mpId: '2' },
    { id: 'c', party: 'sd', mpId: '3' }
  ];
  assert.deepEqual(filterSpeechesBySpeaker(speeches, { party: 'kok' }), speeches.slice(0, 2));
  assert.deepEqual(filterSpeechesBySpeaker(speeches, { mpId: '2' }), [speeches[1]]);
  assert.deepEqual(filterSpeechesBySpeaker(speeches, { party: 'sd', mpId: '3' }), [speeches[2]]);
});

test('policy topics filter votes, legislation and speeches consistently', () => {
  const health = { title: 'Hallituksen esitys lastensuojelulaiksi', committees: [{ id: 'STV01' }] };
  const defence = { title: 'Puolustusvoimien määrärahat', committees: [{ id: 'PUV01' }] };
  assert.deepEqual(policyTopicKeys(health), ['social-health']);
  assert.deepEqual(filterVotes([health, defence], { topic: 'defence' }), [defence]);
  assert.deepEqual(filterAndSortLegislation([health, defence], { committee: 'STV01' }), [health]);
  assert.deepEqual(filterSpeechesBySpeaker([{ ...health, party: 'sd' }, { ...defence, party: 'kok' }], { topic: 'social-health' }), [{ ...health, party: 'sd' }]);
});

test('speech analytics reports frequency, total words and average length by topic', () => {
  const analytics = buildSpeechAnalytics([
    { mpId: '1', firstName: 'Ada', lastName: 'Aalto', party: 'sd', agenda: 'Talousarvio', text: 'yksi kaksi kolme' },
    { mpId: '1', firstName: 'Ada', lastName: 'Aalto', party: 'sd', agenda: 'Verotus', text: 'neljä viisi' }
  ]);
  assert.deepEqual(analytics.topics.economy.members[0], { mpId: '1', firstName: 'Ada', lastName: 'Aalto', party: 'sd', speeches: 2, words: 5, averageWords: 3 });
});

test('CSV and JSON exports preserve structured values safely', () => {
  const rows = [{ name: 'Ada, Test', topics: ['Talous', 'Ympäristö'], votes: 12 }];
  assert.equal(serializeCSV(rows), 'name,topics,votes\r\n"Ada, Test","Talous; Ympäristö",12');
  assert.deepEqual(JSON.parse(serializeJSON(rows)), rows);
});

test('numbered pagination keeps first, neighbours and last page accessible', () => {
  assert.deepEqual(paginationItems(1, 10), [1, 2, 3, 'ellipsis', 10]);
  assert.deepEqual(paginationItems(5, 10), [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
  assert.deepEqual(paginationItems(10, 10), [1, 'ellipsis', 8, 9, 10]);
});

test('speech search includes complete loaded text and metadata', () => {
  const speeches = [
    { id: 'a', firstName: 'Ada', agenda: 'Talous' },
    { id: 'b', firstName: 'Bo', agendaSv: 'Miljö' }
  ];
  assert.deepEqual(searchSpeeches(speeches, 'hemlig fras', { b: 'En hemlig fras i hela anförandet' }), [speeches[1]]);
  assert.deepEqual(searchSpeeches(speeches, 'talous', {}), [speeches[0]]);
});

test('legislation can be searched, filtered by decision status and sorted by votes or date', () => {
  const matters = [
    { document: 'HE 1/2024 vp', title: 'Vanhempi laki', titleSv: 'Äldre lag', latestDate: '2024-02-01', decision: 'Hyväksytty', voteIds: ['a', 'b'] },
    { document: 'HE 2/2024 vp', title: 'Uudempi laki', latestDate: '2024-03-01', decision: '', voteIds: [] },
    { document: 'HE 3/2024 vp', title: 'Hylättävä laki', latestDate: '2024-01-01', decision: 'Hylätty', voteIds: ['c'] }
  ];
  assert.equal(legislationStatusKey(matters[1]), '__pending__');
  assert.deepEqual(filterAndSortLegislation(matters, { query: 'äldre' }), [matters[0]]);
  assert.deepEqual(filterAndSortLegislation(matters, { status: 'Hyväksytty' }), [matters[0]]);
  assert.deepEqual(filterAndSortLegislation(matters, { status: '__pending__' }), [matters[1]]);
  assert.deepEqual(filterAndSortLegislation(matters, { sort: 'votes-desc' }), [matters[0], matters[2], matters[1]]);
  assert.deepEqual(filterAndSortLegislation(matters, { sort: 'date-asc' }), [matters[2], matters[0], matters[1]]);
  assert.deepEqual(matters.map(item => item.document), ['HE 1/2024 vp', 'HE 2/2024 vp', 'HE 3/2024 vp']);
});

test('legislation exposes proposal types, grouped status colors and process phases', () => {
  const committee = { document:'HE 1/2026 vp', decision:'', stages:['Asiantuntijakuuleminen'] };
  const swedishCommittee = { document:'RP 1/2026 rd', decision:'', stages:['Utfrågning av sakkunniga i delegationen'] };
  const changed = { document:'HE 2/2026 vp', decision:'Hyväksytty muutettuna', stages:['Toinen käsittely'] };
  assert.equal(legislationMatterType(committee), 'HE');
  assert.equal(legislationStatusTone(committee), 'ongoing');
  assert.equal(legislationPhase(committee), 2);
  assert.equal(legislationPhase(swedishCommittee), 2);
  assert.equal(legislationStatusTone(changed), 'changed');
  assert.equal(legislationPhase(changed), 6);
  assert.deepEqual(filterAndSortLegislation([committee,changed], { type:'HE', status:'__changed__' }), [changed]);
});

test('vote alternatives parse exact JA and NEJ choices', () => {
  assert.deepEqual(voteAlternatives('Valiokuntaan lähettäminen: puhemiesneuvoston ehdotus JAA / Suna Kymäläisen ehdotus EI'), {
    yes: 'puhemiesneuvoston ehdotus', no: 'Suna Kymäläisen ehdotus'
  });
  assert.deepEqual(voteAlternatives('Remiss: förslag A JA / förslag B NEJ', 'sv'), { yes: 'förslag A', no: 'förslag B' });
  assert.deepEqual(voteAlternatives('Lakiehdotusten hyväksyminen JA / hylkääminen EI'), {
    yes: 'Lakiehdotusten hyväksyminen', no: 'hylkääminen'
  });
  assert.deepEqual(voteAlternatives('A JA / B NEJ', 'fi'), { yes: '', no: '' });
});

test('brand is localized to Vaktkatt in Swedish', () => {
  assert.equal(brandName('fi'), 'Vahtikissa');
  assert.equal(brandName('sv'), 'Vaktkatt');
});

test('app uses a nonmodal search panel and paginates every speech list', async () => {
  const [html, app] = await Promise.all([source('index.html'), source('app.js')]);
  assert.match(html, /class="search-panel"/);
  assert.doesNotMatch(html, /<dialog[^>]*search-dialog/);
  assert.match(app, /speech-search\.json/);
  assert.doesNotMatch(app, /loadAllSpeechTexts/);
  assert.match(app, /pagination\('speeches'/);
  assert.match(app, /pagination\('memberSpeeches'/);
  assert.match(app, /bindSpeechToggles/);
  assert.match(app, /href:href\('speeches',item\.id\)/);
});

test('search button exposes a label and command-key shortcut', async () => {
  const html = await source('index.html');
  assert.match(html, /class="search-button"[^>]*aria-keyshortcuts="Control\+k Meta\+k"/);
  assert.match(html, /<span data-search-label>Hae<\/span>/);
  assert.match(html, /<kbd aria-hidden="true">Ctrl K<\/kbd>/);
});

test('speech typography and legislation controls remain readable and discoverable', async () => {
  const [app, css] = await Promise.all([source('app.js'), source('styles.css')]);
  assert.match(app, /data-speech-party/);
  assert.match(app, /data-speech-member/);
  assert.match(app, /speechParagraphs/);
  assert.match(app, /data-legislation-status/);
  assert.match(app, /addTools\(root\.querySelector\('\[data-legislation-count\]'\),'legislation'/);
  assert.match(app, /pagination\('legislation'/);
  assert.match(css, /\.speech blockquote\{[^}]*max-width:68ch[^}]*line-height:1\.8/);
  assert.match(css, /\.speech-text\.collapsed\{[^}]*max-height:calc\(1\.8em\*4\)/);
});

test('member speech page resets when navigating to another member', async () => {
  const app = await source('app.js');
  assert.match(
    app,
    /function memberDetail\(m,[^)]*\)\{if\(!m\)return notFound\(\);if\(activeMemberId!==m\.id\)\{state\.memberSpeeches=1;state\.memberVotes=1\}activeMemberId=m\.id;/
  );
});

test('speech search ignores async results after leaving the page', async () => {
  const app = await source('app.js');
  assert.match(app, /if\(!input\.isConnected\|\|request!==searchVersion\)return;/);
});

test('search index can retry after a failed request', async () => {
  const app = await source('app.js');
  assert.match(app, /speechSearchPromise=null;throw error/);
});

test('mobile speech metadata wraps instead of causing horizontal overflow', async () => {
  const css = await source('styles.css');
  assert.match(css, /\.speech \.date\{white-space:normal;overflow-wrap:anywhere\}/);
});

test('open-data attribution lives in the footer, not page headers', async () => {
  const [html, app] = await Promise.all([source('index.html'), source('app.js')]);
  assert.match(html, /footer-open-data/);
  assert.doesNotMatch(app, /parliament:'Suomen eduskunta · avoin data'/);
  assert.doesNotMatch(app, /parliament:'Finlands riksdag · öppna data'/);
});

test('JSON loading has an explicit timeout and accepts a successful response', async () => {
  const value = await fetchJSONWithTimeout('/data.json', {
    timeout: 50,
    fetchImpl: async () => ({ ok: true, json: async () => ({ ready: true }) })
  });
  assert.deepEqual(value, { ready: true });

  await assert.rejects(fetchJSONWithTimeout('/slow.json', {
    timeout: 5,
    fetchImpl: (url, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  }), error => error.name === 'TimeoutError');
});

test('JSON loading times out even when fetch ignores cancellation', { timeout: 1000 }, async () => {
  let requestSignal;
  await assert.rejects(fetchJSONWithTimeout('/stalled-fetch.json', {
    timeout: 5,
    fetchImpl: (url, { signal }) => {
      requestSignal = signal;
      return new Promise(() => {});
    }
  }), error => error.name === 'TimeoutError');
  assert.equal(requestSignal.aborted, true);
});

test('JSON loading timeout includes a stalled response body', { timeout: 1000 }, async () => {
  let bodyStarted = false;
  await assert.rejects(fetchJSONWithTimeout('/stalled-body.json', {
    timeout: 5,
    fetchImpl: async () => ({
      ok: true,
      json: () => {
        bodyStarted = true;
        return new Promise(() => {});
      }
    })
  }), error => error.name === 'TimeoutError');
  assert.equal(bodyStarted, true);
});

test('critical accessibility, metadata and recovery affordances are present', async () => {
  const [html, app, civic] = await Promise.all([source('index.html'), source('app.js'), source('civic-apps.js')]);
  assert.match(html, /href="#content"/);
  assert.match(html, /<main id="content"/);
  assert.doesNotMatch(html, /about:invalid/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:description"/);
  assert.match(html, /property="og:image"/);
  assert.match(html, /<noscript><section class="noscript-notice">/);
  assert.match(html, /id="route-status"[^>]*aria-live="polite"/);
  assert.match(app, /data-retry/);
  assert.match(civic, /data-retry/);
});

test('transparency footer, methodology and display themes are exposed', async () => {
  const [html, css, { renderAbout }] = await Promise.all([
    source('index.html'), source('styles.css'), import('../about-project.js')
  ]);
  const about = renderAbout({ ui: fi => fi, t: key => key, header: () => '', e: String });
  assert.match(html, /class="footer-updated"/);
  assert.match(html, /class="footer-repository"/);
  assert.match(html, /class="theme-select"/);
  assert.match(about, /Osallistumisprosentti =/);
  assert.match(about, /äänestyspari/);
  assert.match(about, /Ryhmälinja/);
  assert.match(css, /data-theme="dark"/);
  assert.match(css, /data-theme="contrast"/);
});

test('member searches match a displayed full name with Finnish case and spacing', () => {
  const member = { firstName: 'Petteri', lastName: 'Orpo', party: 'kok' };
  assert.equal(memberMatchesQuery(member, 'Petteri Orpo'), true);
  assert.equal(memberMatchesQuery(member, '  PETTERI   ORPO  '), true);
  assert.equal(memberMatchesQuery(member, 'teri or'), true);
  assert.equal(memberMatchesQuery(member, 'Petteri Other'), false);
  assert.deepEqual(filterAndSortMembers([member], { query: 'Petteri Orpo' }), [member]);
  assert.equal(memberMatchesQuery({ firstName: 'Aino-Kaisa', lastName: 'Ääkkönen' }, 'aino-kaisa ääkkönen'), true);
});
